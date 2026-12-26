package com.wllbr.smacc

import android.annotation.SuppressLint
import android.graphics.Color
import android.graphics.Typeface
import android.net.Uri
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.TextView
import androidx.activity.OnBackPressedCallback
import androidx.appcompat.app.AppCompatActivity
import org.json.JSONObject

/**
 * Build 24: fill a new customer from two free public pages, shown inside the app over the customer form.
 * Owner 26/12/2026: "use the tax payer look up to fill up the name using the vat number and the free short address
 * method", then "cant we use the free national address map instead?".
 *  - kind "zatca": ZATCA's VAT registration check. assets/app/look.js picks «الرقم الضريبي» and types the number; the person
 *    presses its «إرســال» (terms box ticked for them from build 25); the answer is read and offered.
 *  - kind "naddr": the National Address map with the short address in its own search link (no key, no sign-in); the
 *    address card is read.
 * Only those two sites open here (other links are ignored). deliver(json): the reading the person accepted with «استخدم»,
 * or "" = closed without one.
 * Build 25, quiet = true (owner on the PC add-on 26/12/2026: "I DONT WANT A WEBSITE POPUP EVERYTIME I ENTER THE CR AND NATIONAL
 * ADDRESS IT SHOULD FILL AUTOMATICALLY", ZATCA's terms ticked by default and «إرسال» pressed by itself; then "Fix the phone app"):
 * no screen. The WebView sits behind the app (like the print page), takes no focus or touches, look.js quiet() ticks the terms
 * and presses «إرسال» once (press() says yes once) unless ZATCA's robot check is on, and the answer comes back by itself:
 * a reading, or { none: true, why: none | robot | fail | slow }. 45 s at most.
 */
class WebLook(
    private val act: AppCompatActivity,
    private val kind: String,
    private val q: String,
    private val quiet: Boolean,
    private val deliver: (String) -> Unit
) {
    companion object {
        private val Q_RX = Regex("^[A-Za-z0-9]{4,20}$")
        fun allowed(host: String?): Boolean {
            val h = (host ?: "").lowercase()
            return h == "zatca.gov.sa" || h.endsWith(".zatca.gov.sa") || h == "maps.address.gov.sa"
        }
    }

    private val ar = act.resources.configuration.locales[0].language == "ar"
    private fun L(a: String, e: String) = if (ar) a else e
    private fun dp(v: Float) = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, act.resources.displayMetrics).toInt()

    private var root: FrameLayout? = null
    private var web: WebView? = null
    private var back: OnBackPressedCallback? = null
    private var sent = false
    @Volatile private var pressed = false
    private val slow = Runnable { close(JSONObject().put("kind", kind).put("q", q).put("none", true).put("why", "slow").toString()) }
    var open = false; private set
    private val js: String by lazy { try { act.assets.open("app/look.js").bufferedReader(Charsets.UTF_8).use { it.readText() } } catch (e: Exception) { "" } }

    private fun startUrl(): String = if (kind == "zatca") "https://zatca.gov.sa/ar/eServices/Pages/TaxpayerLookup.aspx"
        else "https://maps.address.gov.sa/?search=$q&component=$q&lang=ar"

    @SuppressLint("SetJavaScriptEnabled")
    fun start(): Boolean {
        if (open || !Q_RX.matches(q) || (kind != "zatca" && kind != "naddr") || js.isEmpty()) return false
        open = true
        if (quiet) return startQuiet()
        val host = act.findViewById<ViewGroup>(android.R.id.content)
        val fr = FrameLayout(act)
        fr.setBackgroundColor(Color.WHITE)
        fr.isClickable = true
        val col = LinearLayout(act)
        col.orientation = LinearLayout.VERTICAL
        val bar = LinearLayout(act)
        bar.orientation = LinearLayout.HORIZONTAL
        bar.gravity = Gravity.CENTER_VERTICAL
        bar.setBackgroundColor(Color.parseColor("#1565c0"))
        bar.setPadding(dp(14f), dp(10f), dp(6f), dp(10f))
        bar.layoutDirection = if (ar) View.LAYOUT_DIRECTION_RTL else View.LAYOUT_DIRECTION_LTR
        val title = TextView(act)
        title.text = if (kind == "zatca") L("الاسم من هيئة الزكاة والضريبة والجمارك", "Name from ZATCA") else L("العنوان من خريطة العنوان الوطني", "Address from the National Address map")
        title.setTextColor(Color.WHITE)
        title.setTypeface(title.typeface, Typeface.BOLD)
        title.setTextSize(TypedValue.COMPLEX_UNIT_SP, 16f)
        title.maxLines = 1
        val x = TextView(act)
        x.text = "✕"
        x.setTextColor(Color.WHITE)
        x.setTextSize(TypedValue.COMPLEX_UNIT_SP, 22f)
        x.gravity = Gravity.CENTER
        x.contentDescription = L("إغلاق", "Close")
        x.setOnClickListener { close() }
        bar.addView(title, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
        bar.addView(x, LinearLayout.LayoutParams(dp(48f), dp(40f)))
        val prog = ProgressBar(act, null, android.R.attr.progressBarStyleHorizontal)
        prog.isIndeterminate = true
        val w = WebView(act)
        w.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            loadWithOverviewMode = true
            useWideViewPort = true
            setSupportZoom(true)
            builtInZoomControls = true
            displayZoomControls = false
            setSupportMultipleWindows(false)
            javaScriptCanOpenWindowsAutomatically = false
            setGeolocationEnabled(false)
        }
        android.webkit.CookieManager.getInstance().setAcceptThirdPartyCookies(w, true)   // ZATCA's Google check runs in a frame
        w.addJavascriptInterface(Hook(), "ZodLookApp")
        w.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                if (!request.isForMainFrame) return false
                val u = request.url
                return !(u.scheme == "https" && allowed(u.host))   // only the two public pages
            }
            override fun onPageStarted(view: WebView, url: String?, favicon: android.graphics.Bitmap?) { prog.visibility = View.VISIBLE }
            override fun onPageFinished(view: WebView, url: String?) {
                prog.visibility = View.GONE
                if (!open || !allowed(Uri.parse(url ?: "").host)) return
                val lang = if (ar) "ar" else "en"
                view.evaluateJavascript(js + "\n;window.ZodLookPage&&window.ZodLookPage.run(${JSONObject.quote(kind)},${JSONObject.quote(q)}," +
                    "function(r){ZodLookApp.done(JSON.stringify(r))},function(){ZodLookApp.close()},${JSONObject.quote(lang)},true);", null)   // terms ticked (build 25)
            }
        }
        w.webChromeClient = WebChromeClient()
        col.addView(bar, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT))
        col.addView(prog, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(4f)))
        col.addView(w, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f))
        fr.addView(col, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
        host.addView(fr, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
        root = fr
        web = w
        back = object : OnBackPressedCallback(true) { override fun handleOnBackPressed() { close() } }.also { act.onBackPressedDispatcher.addCallback(act, it) }
        w.loadUrl(startUrl())
        return true
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun startQuiet(): Boolean {
        val host = act.findViewById<ViewGroup>(android.R.id.content)
        val fr = FrameLayout(act)
        fr.descendantFocusability = ViewGroup.FOCUS_BLOCK_DESCENDANTS
        fr.importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS
        val w = WebView(act)
        w.isFocusable = false
        w.isFocusableInTouchMode = false
        w.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            setSupportMultipleWindows(false)
            javaScriptCanOpenWindowsAutomatically = false
            setGeolocationEnabled(false)
        }
        android.webkit.CookieManager.getInstance().setAcceptThirdPartyCookies(w, true)
        w.addJavascriptInterface(Hook(), "ZodLookApp")
        w.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                if (!request.isForMainFrame) return false
                val u = request.url
                return !(u.scheme == "https" && allowed(u.host))
            }
            override fun onPageFinished(view: WebView, url: String?) {
                if (!open || !allowed(Uri.parse(url ?: "").host)) return
                view.evaluateJavascript(js + "\n;window.ZodLookPage&&window.ZodLookPage.quiet(${JSONObject.quote(kind)},${JSONObject.quote(q)}," +
                    "function(r){ZodLookApp.done(JSON.stringify(r))},function(){return ZodLookApp.press()});", null)
            }
        }
        w.webChromeClient = WebChromeClient()
        fr.addView(w, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
        host.addView(fr, 0, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))   // behind the app
        root = fr
        web = w
        fr.postDelayed(slow, 45_000)
        w.loadUrl(startUrl())
        return true
    }

    /** closes it without telling the app (a newer lookup of the same kind took its place) */
    fun drop() { sent = true; close() }

    /** closes the window; tells the app ("" = nothing chosen) unless a reading was already sent */
    fun close(json: String = "") {
        if (!open) return
        open = false
        root?.removeCallbacks(slow)
        back?.remove()
        back = null
        web?.let { w ->
            w.stopLoading()
            w.removeJavascriptInterface("ZodLookApp")
            (w.parent as? ViewGroup)?.removeView(w)
            w.destroy()
        }
        web = null
        root?.let { (it.parent as? ViewGroup)?.removeView(it) }
        root = null
        if (!sent) { sent = true; deliver(json) }
    }

    private inner class Hook {
        @JavascriptInterface
        fun done(json: String) {
            val clean = try { JSONObject(json.take(4000)).toString() } catch (e: Exception) { return }
            act.runOnUiThread { close(clean) }
        }
        @JavascriptInterface
        fun close() { act.runOnUiThread { this@WebLook.close() } }
        /** quiet: may look.js press ZATCA's «إرسال»? yes once per lookup */
        @JavascriptInterface
        @Synchronized
        fun press(): Boolean { if (!quiet || pressed) return false; pressed = true; return true }
    }
}
