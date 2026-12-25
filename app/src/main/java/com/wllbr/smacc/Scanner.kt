package com.wllbr.smacc

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF
import android.media.AudioManager
import android.media.ToneGenerator
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.util.Size
import android.util.TypedValue
import android.view.Gravity
import android.view.HapticFeedbackConstants
import android.view.MotionEvent
import android.view.View
import android.view.ViewGroup
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast
import androidx.activity.OnBackPressedCallback
import androidx.appcompat.app.AppCompatActivity
import androidx.appcompat.widget.SwitchCompat
import androidx.camera.core.Camera
import androidx.camera.core.CameraSelector
import androidx.camera.core.FocusMeteringAction
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.ImageProxy
import androidx.camera.core.Preview
import androidx.camera.core.resolutionselector.AspectRatioStrategy
import androidx.camera.core.resolutionselector.ResolutionSelector
import androidx.camera.core.resolutionselector.ResolutionStrategy
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.core.content.ContextCompat
import com.google.mlkit.vision.barcode.BarcodeScanner
import com.google.mlkit.vision.barcode.BarcodeScannerOptions
import com.google.mlkit.vision.barcode.BarcodeScanning
import com.google.mlkit.vision.barcode.common.Barcode
import com.google.mlkit.vision.common.InputImage
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors

/**
 * The app's own barcode reader (build 24). Owner 25/12/2026: "it doesnt scan properly its too quick and sometime i have
 * to scan twice ... cause it choose wrong numbers". Google's scanner took the first number of any barcode type from one
 * frame. Here (CameraX + ML Kit on the phone):
 *  - only a barcode inside the box on the screen counts (other labels on the box are left alone),
 *  - only product barcode types (EAN-13, EAN-8, UPC-A, UPC-E, Code 128, Code 39), with the check digit checked,
 *  - a number is taken only after the same number was read in 3 frames,
 *  - the same piece is not taken twice: the barcode has to leave the box first (or wait 2.5 s).
 * "Nonstop" keeps the camera open for the next item; owner: "That will drain the battery if the camera is always on so
 * make that as an option to toggle when need it". It is a switch on this screen (kept for next time), and the camera
 * closes by itself after 60 s without a read.
 * deliver(code, more): more = true while the camera stays open; ("", false) = closed without a read (or nonstop ended).
 */
class Scanner(
    private val act: AppCompatActivity,
    private val title: String,
    private val allowMore: Boolean,
    private val deliver: (String, Boolean) -> Unit,
    private val failed: () -> Unit
) {
    companion object {
        private const val NEED = 3            // frames with the same number
        private const val IDLE_MS = 60_000L   // nonstop: closes after this long without a read
        private const val SAME_MS = 2_500L    // the same number again without leaving the box
        private const val GONE_FRAMES = 4     // frames without the last number = it left the box
        private val TEXT_RX = Regex("^[A-Za-z0-9/-]{3,40}$")   // the app's own barcode rule (app.js bcValid)
    }

    private val main = Handler(Looper.getMainLooper())
    private val prefs = act.getSharedPreferences("zod", Context.MODE_PRIVATE)
    private val ar = act.resources.configuration.locales[0].language == "ar"
    private fun L(a: String, e: String) = if (ar) a else e
    private fun dp(v: Float) = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, act.resources.displayMetrics)

    private var root: FrameLayout? = null
    private lateinit var preview: PreviewView
    private lateinit var aim: AimView
    private lateinit var status: TextView
    private lateinit var note: TextView
    private lateinit var torch: TextView
    private val dots = mutableListOf<View>()
    private var provider: ProcessCameraProvider? = null
    private var camera: Camera? = null
    private var exec: ExecutorService? = null
    private var reader: BarcodeScanner? = null
    private var back: OnBackPressedCallback? = null
    private var tone: ToneGenerator? = null

    var open = false; private set
    private var more = false          // nonstop switch
    private var sentAny = false
    private var busy = false          // a frame is being read
    private var cand = ""
    private var hits = 0
    private var candAt = 0L
    private var lastTaken = ""
    private var lastAt = 0L
    private var missed = 0
    private var torchOn = false
    private val idle = Runnable { if (open && more) { toast(L("أُغلقت الكاميرا لتوفير البطارية", "Camera closed to save battery")); close(true) } }

    fun start() {
        if (open) return
        open = true
        more = allowMore && prefs.getBoolean("scan_more", false)
        try { build() } catch (e: Exception) { open = false; root?.let { (it.parent as? ViewGroup)?.removeView(it) }; root = null; failed(); return }
        back = object : OnBackPressedCallback(true) { override fun handleOnBackPressed() { close(true) } }.also { act.onBackPressedDispatcher.addCallback(act, it) }
        try { tone = ToneGenerator(AudioManager.STREAM_NOTIFICATION, 70) } catch (e: Exception) { tone = null }
        val opts = BarcodeScannerOptions.Builder().setBarcodeFormats(
            Barcode.FORMAT_EAN_13, Barcode.FORMAT_EAN_8, Barcode.FORMAT_UPC_A, Barcode.FORMAT_UPC_E,
            Barcode.FORMAT_CODE_128, Barcode.FORMAT_CODE_39
        ).build()
        reader = BarcodeScanning.getClient(opts)
        exec = Executors.newSingleThreadExecutor()
        val fut = ProcessCameraProvider.getInstance(act)
        fut.addListener({
            if (!open) return@addListener
            try {
                val p = fut.get()
                provider = p
                val rs = ResolutionSelector.Builder()
                    .setAspectRatioStrategy(AspectRatioStrategy.RATIO_16_9_FALLBACK_AUTO_STRATEGY)
                    .setResolutionStrategy(ResolutionStrategy(Size(1280, 720), ResolutionStrategy.FALLBACK_RULE_CLOSEST_HIGHER_THEN_LOWER))
                    .build()
                val pv = Preview.Builder().setResolutionSelector(rs).build().also { it.setSurfaceProvider(preview.surfaceProvider) }
                val an = ImageAnalysis.Builder().setResolutionSelector(rs)
                    .setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST).build()
                an.setAnalyzer(exec!!) { img -> analyze(img) }
                p.unbindAll()
                val cam = p.bindToLifecycle(act, CameraSelector.DEFAULT_BACK_CAMERA, pv, an)
                camera = cam
                torch.visibility = if (cam.cameraInfo.hasFlashUnit()) View.VISIBLE else View.GONE
            } catch (e: Exception) {
                close(false)
                failed()
            }
        }, ContextCompat.getMainExecutor(act))
        if (more) bumpIdle()
    }

    /** a short line from the page under the reader (the item just counted) */
    fun say(text: String) { if (open) { note.text = text; note.visibility = if (text.isBlank()) View.GONE else View.VISIBLE } }

    fun close(tell: Boolean) {
        if (!open) return
        open = false
        main.removeCallbacks(idle)
        try { provider?.unbindAll() } catch (e: Exception) { /* ignore */ }
        provider = null; camera = null
        try { exec?.shutdown() } catch (e: Exception) { /* ignore */ }
        exec = null
        try { reader?.close() } catch (e: Exception) { /* ignore */ }
        reader = null
        try { tone?.release() } catch (e: Exception) { /* ignore */ }
        tone = null
        back?.remove(); back = null
        root?.let { (it.parent as? ViewGroup)?.removeView(it) }
        root = null
        if (tell) deliver("", false)   // the page's scan wait ends (nothing more comes)
    }

    // ------------------------------------------------------------------ reading frames

    @SuppressLint("UnsafeOptInUsageError")
    @androidx.annotation.OptIn(markerClass = [androidx.camera.core.ExperimentalGetImage::class])
    private fun analyze(p: ImageProxy) {
        val img = p.image
        val r = reader
        if (img == null || r == null || !open || busy) { p.close(); return }
        busy = true
        val rot = p.imageInfo.rotationDegrees
        val w = if (rot % 180 == 0) p.width else p.height
        val h = if (rot % 180 == 0) p.height else p.width
        r.process(InputImage.fromMediaImage(img, rot))
            .addOnSuccessListener(ContextCompat.getMainExecutor(act)) { list -> frame(list, w, h) }
            .addOnCompleteListener(ContextCompat.getMainExecutor(act)) { busy = false; p.close() }
    }

    /** the barcode whose middle is inside the box (the box drawn on the screen, mapped onto the camera picture) */
    private fun pick(list: List<Barcode>, w: Int, h: Int): Barcode? {
        val vw = preview.width.toFloat(); val vh = preview.height.toFloat()
        if (vw <= 0f || vh <= 0f || w <= 0 || h <= 0) return null
        val sc = maxOf(vw / w, vh / h)   // PreviewView FILL_CENTER
        val ox = (vw - w * sc) / 2f; val oy = (vh - h * sc) / 2f
        val box = aim.box()
        val padX = box.width() * 0.08f; val padY = box.height() * 0.35f
        val zone = RectF(box.left - padX, box.top - padY, box.right + padX, box.bottom + padY)
        var best: Barcode? = null; var bestD = Float.MAX_VALUE
        for (b in list) {
            val bb = b.boundingBox ?: continue
            val cx = bb.exactCenterX() * sc + ox; val cy = bb.exactCenterY() * sc + oy
            if (!zone.contains(cx, cy)) continue
            val d = Math.abs(cx - box.centerX()) + Math.abs(cy - box.centerY())
            if (d < bestD) { bestD = d; best = b }
        }
        return best
    }

    private fun valid(v: String, format: Int): Boolean {
        if (!TEXT_RX.matches(v)) return false
        return when (format) {
            Barcode.FORMAT_EAN_13, Barcode.FORMAT_EAN_8, Barcode.FORMAT_UPC_A -> checkDigit(v)
            Barcode.FORMAT_UPC_E -> v.length == 8 && v.all { it.isDigit() }
            else -> true
        }
    }

    private fun checkDigit(v: String): Boolean {
        if (!(v.length == 8 || v.length == 12 || v.length == 13) || !v.all { it.isDigit() }) return false
        var sum = 0
        val body = v.dropLast(1).reversed()
        for (i in body.indices) sum += (body[i] - '0') * (if (i % 2 == 0) 3 else 1)
        return (10 - sum % 10) % 10 == (v.last() - '0')
    }

    private fun frame(list: List<Barcode>, w: Int, h: Int) {
        if (!open) return
        val now = SystemClock.elapsedRealtime()
        val b = pick(list, w, h)
        val v = b?.rawValue?.trim()?.takeIf { valid(it, b.format) }
        if (v != lastTaken) missed++
        if (v == null) {
            if (hits > 0 && now - candAt > 800) { cand = ""; hits = 0; paintDots() }
            return
        }
        if (v == lastTaken && lastTaken.isNotEmpty()) {
            val left = missed >= GONE_FRAMES
            missed = 0
            if (!left && now - lastAt < SAME_MS) return   // still the same piece in front of the camera
        }
        if (v == cand) hits++ else { cand = v; hits = 1 }
        candAt = now
        paintDots()
        if (hits >= NEED) take(v, now)
    }

    private fun take(v: String, now: Long) {
        lastTaken = v; lastAt = now; missed = 0; cand = ""; hits = 0
        try { tone?.startTone(ToneGenerator.TONE_PROP_BEEP, 120) } catch (e: Exception) { /* ignore */ }
        root?.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP)
        status.text = v
        paintDots(true)
        if (more) {
            sentAny = true
            bumpIdle()
            deliver(v, true)
        } else {
            close(false)
            deliver(v, false)
        }
    }

    private fun bumpIdle() { main.removeCallbacks(idle); main.postDelayed(idle, IDLE_MS) }

    private fun paintDots(done: Boolean = false) {
        dots.forEachIndexed { i, d ->
            d.setBackgroundColor(if (done) Color.parseColor("#97C459") else if (i < hits) Color.parseColor("#EF9F27") else Color.parseColor("#5E5E5E"))
        }
        if (done) main.postDelayed({ if (open && hits == 0) dots.forEach { it.setBackgroundColor(Color.parseColor("#5E5E5E")) } }, 450)
    }

    private fun toast(t: String) { Toast.makeText(act, t, Toast.LENGTH_SHORT).show() }

    // ------------------------------------------------------------------ the screen

    @SuppressLint("ClickableViewAccessibility")
    private fun build() {
        val host = act.findViewById<ViewGroup>(android.R.id.content)
        val fr = FrameLayout(act).apply {
            setBackgroundColor(Color.BLACK)
            isClickable = true; isFocusable = true
            elevation = dp(30f)
            layoutParams = FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
        }
        preview = PreviewView(act).apply {
            scaleType = PreviewView.ScaleType.FILL_CENTER
            implementationMode = PreviewView.ImplementationMode.COMPATIBLE
            layoutParams = FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
        }
        preview.setOnTouchListener { v, e ->   // tap to focus (a barcode held close)
            if (e.action == MotionEvent.ACTION_UP) {
                camera?.let { c ->
                    try { c.cameraControl.startFocusAndMetering(FocusMeteringAction.Builder(preview.meteringPointFactory.createPoint(e.x, e.y)).build()) } catch (x: Exception) { /* ignore */ }
                }
                v.performClick()
            }
            true
        }
        aim = AimView(act)
        fr.addView(preview)
        fr.addView(aim, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))

        // top: close, title, light
        val top = LinearLayout(act).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(dp(8f).toInt(), dp(10f).toInt(), dp(8f).toInt(), dp(10f).toInt())
            setBackgroundColor(Color.parseColor("#99000000"))
        }
        val x = bigButton("✕") { close(true) }
        val t = TextView(act).apply {
            text = title; setTextColor(Color.WHITE); textSize = 15f; gravity = Gravity.CENTER
            maxLines = 1
        }
        torch = bigButton(L("ضوء", "Light")) {
            torchOn = !torchOn
            try { camera?.cameraControl?.enableTorch(torchOn) } catch (e: Exception) { torchOn = false }
            it.setBackgroundColor(if (torchOn) Color.parseColor("#EF9F27") else Color.TRANSPARENT)
        }
        top.addView(x, LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT))
        top.addView(t, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
        top.addView(torch, LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT))
        fr.addView(top, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.TOP))

        // bottom: what to do / the number read, the 3 marks, the item, the nonstop switch
        val bottom = LinearLayout(act).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER_HORIZONTAL
            setPadding(dp(16f).toInt(), dp(12f).toInt(), dp(16f).toInt(), dp(16f).toInt())
            setBackgroundColor(Color.parseColor("#B3000000"))
        }
        status = TextView(act).apply {
            text = L("ضع الباركود داخل المربع", "Put the barcode inside the box")
            setTextColor(Color.WHITE); textSize = 16f; gravity = Gravity.CENTER
        }
        val dotRow = LinearLayout(act).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER }
        repeat(NEED) {
            val d = View(act).apply { setBackgroundColor(Color.parseColor("#5E5E5E")) }
            dots.add(d)
            dotRow.addView(d, LinearLayout.LayoutParams(dp(30f).toInt(), dp(6f).toInt()).apply { setMargins(dp(4f).toInt(), dp(8f).toInt(), dp(4f).toInt(), dp(4f).toInt()) })
        }
        note = TextView(act).apply { setTextColor(Color.parseColor("#C0DD97")); textSize = 14f; gravity = Gravity.CENTER; visibility = View.GONE; maxLines = 2 }
        bottom.addView(status)
        bottom.addView(dotRow)
        bottom.addView(note)
        if (allowMore) {
            val sw = SwitchCompat(act).apply {
                text = L("مسح متواصل (الكاميرا تبقى مفتوحة)", "Nonstop (camera stays open)")
                setTextColor(Color.WHITE); textSize = 14f
                isChecked = more
                setPadding(0, dp(8f).toInt(), 0, 0)
                setOnCheckedChangeListener { _, on ->
                    more = on
                    prefs.edit().putBoolean("scan_more", on).apply()
                    if (on) bumpIdle() else main.removeCallbacks(idle)
                }
            }
            bottom.addView(sw)
        }
        fr.addView(bottom, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.BOTTOM))
        host.addView(fr)
        root = fr
    }

    private fun bigButton(label: String, onTap: (View) -> Unit): TextView = TextView(act).apply {
        text = label; setTextColor(Color.WHITE); textSize = 17f; gravity = Gravity.CENTER
        minWidth = dp(48f).toInt(); minHeight = dp(44f).toInt()
        setPadding(dp(12f).toInt(), 0, dp(12f).toInt(), 0)
        isClickable = true; isFocusable = true
        setOnClickListener { onTap(it) }
    }

    /** the box: dark around it, a white frame, a red line across */
    private class AimView(ctx: Context) : View(ctx) {
        private val dim = Paint().apply { color = Color.parseColor("#80000000") }
        private val frame = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.WHITE; style = Paint.Style.STROKE; strokeWidth = 5f }
        private val line = Paint().apply { color = Color.parseColor("#E24B4A"); strokeWidth = 4f }
        private val r = RectF()
        private val path = Path()
        fun box(): RectF {
            val w = width.toFloat(); val h = height.toFloat()
            val bw = w * 0.8f; val bh = minOf(bw * 0.42f, h * 0.3f)
            val cx = w / 2f; val cy = h * 0.44f
            r.set(cx - bw / 2f, cy - bh / 2f, cx + bw / 2f, cy + bh / 2f)
            return r
        }
        override fun onDraw(c: Canvas) {
            val b = RectF(box())
            path.reset()
            path.fillType = Path.FillType.EVEN_ODD
            path.addRect(0f, 0f, width.toFloat(), height.toFloat(), Path.Direction.CW)
            path.addRoundRect(b, 18f, 18f, Path.Direction.CW)
            c.drawPath(path, dim)
            c.drawRoundRect(b, 18f, 18f, frame)
            c.drawLine(b.left + 14f, b.centerY(), b.right - 14f, b.centerY(), line)
        }
    }
}
