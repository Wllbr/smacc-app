/* ZOD SMACC for iPhone - barcode scanner. Safari has no barcode reader of its own, so this reads the camera's
   picture itself: EAN-13, UPC-A, EAN-8, Code 128 and Code 39 (the codes on products and shelf labels; no QR).
   No outside library. ZodScan.decode(gray, w, h) is the reader; ZodScan.open({...}) the camera screen. */
var ZodScan = (function () {
  'use strict';

  /* ---------- one line of the picture → the widths of its dark and light stripes ---------- */
  /* Highs and lows along the line (a stripe = one high or low that stands out by at least `th`); the border of
     two stripes is where the line crosses half way between them, to a fraction of a pixel. Half way between
     neighbours, not one level for the whole line: shadows and shine do not matter. */
  function stripes(v, n, part) {
    var lo = 255, hi = 0, i;
    for (i = 0; i < n; i++) { if (v[i] < lo) lo = v[i]; if (v[i] > hi) hi = v[i]; }
    if (hi - lo < 30) return null;
    var th = Math.max(8, (hi - lo) * part);
    var pos = [], val = [], up = 0, mx = v[0], mn = v[0], px = 0, pn = 0;   // up: 1 going up (looking for a high), -1 down
    for (i = 1; i < n; i++) {
      var x = v[i];
      if (up >= 0 && x > mx) { mx = x; px = i; }
      if (up <= 0 && x < mn) { mn = x; pn = i; }
      if (up >= 0 && x < mx - th) { pos.push(px); val.push(mx); up = -1; mn = x; pn = i; } else if (up <= 0 && x > mn + th) { pos.push(pn); val.push(mn); up = 1; mx = x; px = i; }
    }
    if (up > 0) { pos.push(px); val.push(mx); } else if (up < 0) { pos.push(pn); val.push(mn); }
    if (pos.length < 20) return null;
    var edge = [];
    for (i = 0; i + 1 < pos.length; i++) {
      var m = (val[i] + val[i + 1]) / 2, a = pos[i], b = pos[i + 1], down = val[i] > val[i + 1], k = a;
      while (k < b && (down ? v[k + 1] > m : v[k + 1] < m)) k++;
      var d = v[k + 1] - v[k];
      edge.push(k + (d ? (m - v[k]) / d : 0.5));
    }
    // w[j] = stripe j's width; the first stripe is dark when val[1] is a low
    var w = [edge[0] + 1], dark0 = val[0] < val[1];
    for (i = 0; i + 1 < edge.length; i++) w.push(edge[i + 1] - edge[i]);
    w.push(n - edge[edge.length - 1]);
    return { w: w, dark0: dark0 };
  }

  /* ---------- EAN-13 / UPC-A / EAN-8 ---------- */
  var DIG = [[3, 2, 1, 1], [2, 2, 2, 1], [2, 1, 2, 2], [1, 4, 1, 1], [1, 1, 3, 2], [1, 2, 3, 1], [1, 1, 1, 4], [1, 3, 1, 2], [1, 2, 1, 3], [3, 1, 1, 2]];
  var PAR = { LLLLLL: 0, LLGLGG: 1, LLGGLG: 2, LLGGGL: 3, LGLLGG: 4, LGGLLG: 5, LGGGLL: 6, LGLGLG: 7, LGLGGL: 8, LGGLGL: 9 };
  function eanOk(s) {
    var t = 0;
    for (var i = s.length - 2, k = 3; i >= 0; i--, k = 4 - k) t += k * Number(s[i]);
    return (10 - t % 10) % 10 === Number(s[s.length - 1]);
  }
  // the digit of four stripes (first one dark or light), widths in modules; g: also the mirrored set
  function digit(w, i, M, bias, firstDark, g) {
    var s = w[i] + w[i + 1] + w[i + 2] + w[i + 3];
    if (Math.abs(s / M - 7) > 1.5) return null;
    var x = [], best = null, be = 9, j, d, e;
    for (j = 0; j < 4; j++) x.push(w[i + j] / s * 7 - ((j % 2 === 0) === firstDark ? bias : -bias));
    for (d = 0; d < 10; d++) {
      var p = DIG[d];
      e = Math.abs(x[0] - p[0]) + Math.abs(x[1] - p[1]) + Math.abs(x[2] - p[2]) + Math.abs(x[3] - p[3]);
      if (e < be) { be = e; best = { d: d, g: false }; }
      if (g) {
        e = Math.abs(x[0] - p[3]) + Math.abs(x[1] - p[2]) + Math.abs(x[2] - p[1]) + Math.abs(x[3] - p[0]);
        if (e < be) { be = e; best = { d: d, g: true }; }
      }
    }
    return be < 1.7 ? best : null;
  }
  function ean(w, i, half) {   // half: 6 digits a side (EAN-13) or 4 (EAN-8)
    var n = 3 + half * 4 + 5 + half * 4 + 3, mods = half === 6 ? 95 : 67;
    if (i + n > w.length) return '';
    var sum = 0, j;
    for (j = 0; j < n; j++) sum += w[i + j];
    var M = sum / mods, mid = i + 3 + half * 4, end = i + n - 3;
    if (i > 0 && w[i - 1] < 4 * M) return '';                        // the white margin before…
    if (i + n < w.length && w[i + n] < 4 * M) return '';             // …and after
    var g1 = w[i] + w[i + 1] + w[i + 2], g3 = w[end] + w[end + 1] + w[end + 2], g2 = 0;
    for (j = 0; j < 5; j++) g2 += w[mid + j];
    if (Math.abs(g1 / M - 3) > 1.3 || Math.abs(g3 / M - 3) > 1.3 || Math.abs(g2 / M - 5) > 1.6) return '';
    // how much wider dark stripes look than light ones (ink, blur), from the guard lines (all one module wide)
    var dk = (w[i] + w[i + 2] + w[mid + 1] + w[mid + 3] + w[end] + w[end + 2]) / 6, lt = (w[i + 1] + w[mid] + w[mid + 2] + w[mid + 4] + w[end + 1]) / 5;
    var bias = Math.max(-0.45, Math.min(0.45, (dk - lt) / 2 / M));
    var s = '', par = '', r;
    for (j = 0; j < half; j++) {
      r = digit(w, i + 3 + j * 4, M, bias, false, half === 6);
      if (!r) return '';
      s += r.d; par += r.g ? 'G' : 'L';
    }
    for (j = 0; j < half; j++) {
      r = digit(w, mid + 5 + j * 4, M, bias, true, false);
      if (!r) return '';
      s += r.d;
    }
    if (half === 6) {
      var f = PAR[par];
      if (f === undefined) return '';
      s = f + s;
    }
    if (!eanOk(s)) return '';
    return half === 6 && s[0] === '0' ? s.slice(1) : s;   // UPC-A: its 12 digits, as Android's scanner gives it
  }

  /* ---------- Code 128 ---------- */
  var C128 = ('212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 221312 231212 112232 122132 122231 113222 123122 123221 223211 221132 ' +
    '221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 212123 212321 232121 111323 131123 131321 112313 132113 132311 211313 ' +
    '231113 231311 112133 112331 132131 113123 113321 133121 313121 211331 231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 ' +
    '314111 221411 431111 111224 111422 121124 121421 141122 141221 112214 112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 ' +
    '111242 121142 121241 114212 124112 124211 411212 421112 421211 212141 214121 412121 111143 111341 131141 114113 114311 411113 411311 113141 ' +
    '114131 311141 411131 211412 211214 211232').split(' ').map(function (s) { return s.split('').map(Number); });
  function sym128(w, i, bias, from, to) {
    var s = 0, j, c, e, best = -1, be = 9, x = [];
    for (j = 0; j < 6; j++) s += w[i + j];
    for (j = 0; j < 6; j++) x.push(w[i + j] / s * 11 - (j % 2 ? -bias : bias));
    for (c = from; c <= to; c++) {
      var p = C128[c];
      e = 0;
      for (j = 0; j < 6 && e < be; j++) e += Math.abs(x[j] - p[j]);
      if (e < be) { be = e; best = c; }
    }
    return be < 2.2 ? best : -1;
  }
  function code128(w, i) {
    if (i + 25 > w.length) return '';
    var s = 0, j;
    for (j = 0; j < 6; j++) s += w[i + j];
    var M = s / 11;
    if (i > 0 && w[i - 1] < 4 * M) return '';
    // dark stripes of every symbol add up to an even number of modules: start codes 4 dark + 7 light… read the bias from that
    var st = sym128(w, i, 0, 103, 105);
    if (st < 0) return '';
    var p = C128[st], bias = Math.max(-0.4, Math.min(0.4, ((w[i] + w[i + 2] + w[i + 4]) / s * 11 - (p[0] + p[2] + p[4])) / 3));
    var codes = [st], k = i + 6;
    while (k + 7 <= w.length) {
      var t = 0;
      for (j = 0; j < 6; j++) t += w[k + j];
      var r = t / M;
      // the stop sign: 2331112 (13 modules, 7 stripes), then white
      var z = t + w[k + 6];
      if (Math.abs(z / M - 13) < 2.5 && (k + 7 >= w.length || w[k + 7] > 3.5 * M)) {
        var q = [2, 3, 3, 1, 1, 1, 2], e = 0;
        for (j = 0; j < 7; j++) e += Math.abs(w[k + j] / z * 13 - (j % 2 ? -bias : bias) - q[j]);
        if (e < 2.6) { var out = text128(codes); if (out) return out; }   // the check digit fits: the end (else it only looked like it)
      }
      if (Math.abs(r - 11) > 2) return '';
      var c = sym128(w, k, bias, 0, 102);
      if (c < 0) return '';
      codes.push(c);
      M = M * 0.6 + t / 11 * 0.4;   // the code may be seen at an angle: follow its size
      k += 6;
      if (codes.length > 60) return '';
    }
    return '';
  }
  function text128(all) {   // start, data…, check digit → the text ('' = the check digit does not fit)
    if (all.length < 3) return '';
    var codes = all.slice(0, -1), chk = all[all.length - 1], sum = codes[0], j;
    for (j = 1; j < codes.length; j++) sum += j * codes[j];
    if (sum % 103 !== chk) return '';
    var set = 'ABC'[codes[0] - 103], out = '', shift = '';
    for (j = 1; j < codes.length; j++) {
      var v = codes[j], cur = shift || set;
      shift = '';
      if (cur === 'C') {
        if (v < 100) out += (v < 10 ? '0' : '') + v; else if (v === 100) set = 'B'; else if (v === 101) set = 'A';
        continue;
      }
      if (v < 64) out += String.fromCharCode(v + 32);
      else if (v < 96) { if (cur === 'B') out += String.fromCharCode(v + 32); else out += String.fromCharCode(v - 64); } else if (v === 98) shift = cur === 'A' ? 'B' : 'A';
      else if (v === 99) set = 'C';
      else if (v === 100 && cur === 'A') set = 'B';
      else if (v === 101 && cur === 'B') set = 'A';
    }
    return /^[\x20-\x7e]{2,}$/.test(out) ? out : '';
  }

  /* ---------- Code 39 ---------- */
  var C39 = {};
  ('0nnnwwnwnn 1wnnwnnnnw 2nnwwnnnnw 3wnwwnnnnn 4nnnwwnnnw 5wnnwwnnnn 6nnwwwnnnn 7nnnwnnwnw 8wnnwnnwnn 9nnwwnnwnn Awnnnnwnnw Bnnwnnwnnw Cwnwnnwnnn Dnnnnwwnnw Ewnnnwwnnn Fnnwnwwnnn ' +
    'Gnnnnnwwnw Hwnnnnwwnn Innwnnwwnn Jnnnnwwwnn Kwnnnnnnww Lnnwnnnnww Mwnwnnnnwn Nnnnnwnnww Ownnnwnnwn Pnnwnwnnwn Qnnnnnnwww Rwnnnnnwwn Snnwnnnwwn Tnnnnwnwwn Uwwnnnnnnw Vnwwnnnnnw ' +
    'Wwwwnnnnnn Xnwnnwnnnw Ywwnnwnnnn Znwwnwnnnn -nwnnnnwnw .wwnnnnwnn $nwnwnwnnn /nwnwnnnwn +nwnnnwnwn %nnnwnwnwn *nwnnwnwnn').split(' ').forEach(function (s) { C39[s.slice(1)] = s[0]; });
  C39.nwwnnnwnn = ' ';
  function sym39(w, i) {
    var a = [], j;
    for (j = 0; j < 9; j++) a.push(w[i + j]);
    var b = a.slice().sort(function (x, y) { return x - y; });
    if (b[6] < b[5] * 1.35 || b[5] > b[0] * 2.6) return '';   // three wide, six narrow, clearly apart
    var t = (b[5] + b[6]) / 2, s = '';
    for (j = 0; j < 9; j++) s += a[j] > t ? 'w' : 'n';
    return C39[s] || '';
  }
  function code39(w, i) {
    if (i + 29 > w.length || sym39(w, i) !== '*') return '';
    var sz = 0, j, out = '', k = i + 10;
    for (j = 0; j < 9; j++) sz += w[i + j];
    if (i > 0 && w[i - 1] < sz * 0.35) return '';
    while (k + 9 <= w.length) {
      var c = sym39(w, k), s2 = 0;
      for (j = 0; j < 9; j++) s2 += w[k + j];
      if (!c || Math.abs(s2 / sz - 1) > 0.35 || w[k - 1] > sz * 0.35) return '';
      if (c === '*') return out.length >= 4 && (k + 9 >= w.length || w[k + 9] > sz * 0.3) ? out : '';
      out += c;
      k += 10;
      if (out.length > 48) return '';
    }
    return '';
  }

  function readStripes(S) {   // → [code, kind] or null
    var w = S.w, i, r;
    for (i = S.dark0 ? 0 : 1; i + 20 < w.length; i += 2) {
      if ((r = ean(w, i, 6))) return [r, 'ean'];
      if ((r = code128(w, i))) return [r, '128'];
      if ((r = ean(w, i, 4))) return [r, 'ean8'];
      if ((r = code39(w, i))) return [r, '39'];
    }
    return null;
  }
  function readLine(v, n, part) {
    var S = stripes(v, n, part);
    if (!S) return null;
    var r = readStripes(S);
    if (r) return r;
    // upside down: the same stripes from the other end
    var even = S.w.length % 2 === 0;
    return readStripes({ w: S.w.reverse(), dark0: even ? !S.dark0 : S.dark0 });
  }

  /* gray picture → { code: [votes, kind] } from a number of lines across (and, with `down`, along) it */
  function decode(g, W, H, lines, down) {
    var out = {}, N = down ? H : W, K = down ? W : H, v = new Float32Array(N), step = K / (lines + 1), l, i;
    for (l = 1; l <= lines; l++) {
      var c = Math.max(1, Math.min(K - 2, Math.round(l * step)));
      for (i = 0; i < N; i++) {   // three lines next to each other together: less camera noise
        v[i] = down ? (g[i * W + c - 1] + g[i * W + c] + g[i * W + c + 1]) / 3 : (g[(c - 1) * W + i] + g[c * W + i] + g[(c + 1) * W + i]) / 3;
      }
      var r = readLine(v, N, l % 3 === 0 ? 0.07 : 0.13);
      if (r) { if (!out[r[0]]) out[r[0]] = [0, r[1]]; out[r[0]][0]++; }
    }
    return out;
  }

  /* ---------- the camera screen ---------- */
  var T = {
    ar: { hint: 'ضع الباركود داخل الإطار', close: 'إلغاء', light: 'الإضاءة', lens: 'تبديل العدسة', wait: 'جارٍ فتح الكاميرا…',
      more: 'مسح متواصل', moreOn: 'الكاميرا تبقى مفتوحة للصنف التالي', moreOff: 'تُغلق الكاميرا بعد كل مسح', idle: 'أُغلقت الكاميرا لتوفير البطارية',
      no: 'لم يُسمح بالكاميرا. من زر الصفحة بجانب العنوان في Safari: إعدادات الموقع ← الكاميرا ← السماح، ثم حاول مرة أخرى.', none: 'تعذر فتح الكاميرا: ' },
    en: { hint: 'Put the barcode inside the frame', close: 'Cancel', light: 'Light', lens: 'Switch lens', wait: 'Opening the camera…',
      more: 'Nonstop scanning', moreOn: 'The camera stays open for the next item', moreOff: 'The camera closes after each scan', idle: 'Camera closed to save the battery',
      no: 'The camera is not allowed. From the page button next to the address in Safari: Website Settings → Camera → Allow, then try again.', none: 'Could not open the camera: ' }
  };
  var LENS = 'zodapp|iphone|lens', MORE = 'zodapp|iphone|more', stream = null, keepT = 0, box = null, run = 0, audio = null;
  function drop() { clearTimeout(keepT); if (stream) stream.getTracks().forEach(function (t) { t.stop(); }); stream = null; }
  document.addEventListener('visibilitychange', function () { if (document.hidden) { drop(); if (box) box.__end(''); } });
  function lens(v) { try { if (v === undefined) return localStorage.getItem(LENS) || ''; localStorage.setItem(LENS, v); } catch (e) { /* ignore */ } return ''; }
  function camera() {   // kept open for a few seconds between two scans: the next one starts at once
    clearTimeout(keepT);
    if (stream && stream.getVideoTracks().some(function (t) { return t.readyState === 'live'; })) return Promise.resolve(stream);
    var md = navigator.mediaDevices;
    if (!md || !md.getUserMedia) return Promise.reject(new Error('no camera'));
    var size = { width: { ideal: 3840 }, height: { ideal: 2160 } }, id = lens();
    var ask = function (v) { for (var k in size) v[k] = size[k]; return md.getUserMedia({ audio: false, video: v }); };
    var any = function () { return ask({ facingMode: { ideal: 'environment' } }); };
    return (id ? ask({ deviceId: { exact: id } }).catch(function (e) { if (e && e.name === 'NotAllowedError') throw e; lens(''); return any(); }) : any())
      .then(function (s) { stream = s; return s; });
  }
  function beep() {
    try {
      if (!audio) return;
      var o = audio.createOscillator(), g = audio.createGain();
      o.frequency.value = 1500; g.gain.value = 0.15;
      o.connect(g); g.connect(audio.destination);
      o.start(); o.stop(audio.currentTime + 0.09);
    } catch (e) { /* no sound */ }
  }
  function mk(tag, cls, text) { var e = document.createElement(tag); e.className = cls; if (text) e.textContent = text; return e; }
  function flash(x) { var d = mk('div', 'zscan-t', x); document.body.appendChild(d); setTimeout(function () { d.remove(); }, 3500); }
  function moreOn(v) { try { if (v === undefined) return localStorage.getItem(MORE) === '1'; localStorage.setItem(MORE, v ? '1' : '0'); } catch (e) { /* ignore */ } return false; }
  /* o: { lang, title, more, done(code, more) } - done('', false) when closed without a barcode.
     Build 24: o.more = the screen may keep the camera open (the «مسح متواصل» switch, off unless turned on; saved on this
     iPhone): each number comes as done(code, true), the same number again only after it left the frame or 2.5 s,
     60 s without a number closes it. */
  function open(o) {
    if (box) box.__end('');
    var t = T[o.lang === 'en' ? 'en' : 'ar'], my = ++run, over = false, nonstop = !!o.more && moreOn(), lastC = '', lastT = 0, lastSeen = 0, idleT = 0;
    try { audio = audio || new (window.AudioContext || window.webkitAudioContext)(); if (audio.resume) audio.resume(); } catch (e) { audio = null; }
    box = mk('div', 'zscan');
    box.dir = o.lang === 'en' ? 'ltr' : 'rtl';
    var video = mk('video', 'zscan-v'), frame = mk('div', 'zscan-f'), msg = mk('div', 'zscan-m', t.wait), bar = mk('div', 'zscan-b');
    video.muted = true; video.autoplay = true; video.setAttribute('playsinline', ''); video.setAttribute('muted', '');
    var bClose = mk('button', 'zscan-x', t.close), bLight = mk('button', '', t.light), bLens = mk('button', '', t.lens);
    bLight.style.display = bLens.style.display = 'none';
    [bLens, bLight, bClose].forEach(function (b) { b.type = 'button'; bar.appendChild(b); });
    [video, frame, msg, bar].forEach(function (e) { box.appendChild(e); });
    var note = mk('div', 'zscan-n');
    box.appendChild(note);
    if (o.more) {
      var sw = mk('label', 'zscan-s'), cb = document.createElement('input'), st = mk('span', '', t.more), sub = mk('small', '', nonstop ? t.moreOn : t.moreOff);
      cb.type = 'checkbox'; cb.checked = nonstop;
      cb.addEventListener('change', function () { nonstop = cb.checked; moreOn(nonstop); sub.textContent = nonstop ? t.moreOn : t.moreOff; idle(); });
      st.appendChild(sub); sw.appendChild(cb); sw.appendChild(st);
      box.appendChild(sw);
    }
    function idle() { clearTimeout(idleT); if (nonstop) idleT = setTimeout(function () { if (!over) { end(''); flash(t.idle); } }, 60000); }
    document.body.appendChild(box);
    function end(code) {
      if (over) return;
      over = true;
      run++;
      clearTimeout(idleT);
      video.srcObject = null;
      if (box) box.remove();
      box = null;
      clearTimeout(keepT);
      keepT = setTimeout(drop, 20000);
      o.done(code, false);
    }
    box.__end = end;
    box.__note = function (x) { note.textContent = String(x || ''); note.style.display = x ? '' : 'none'; };
    box.__note('');
    bClose.addEventListener('click', function () { end(''); });
    var cv = document.createElement('canvas'), cx = cv.getContext('2d', { willReadFrequently: true }), zoom = 1, n = 0, seen = {};
    function look() {
      if (my !== run) return;
      var vw = video.videoWidth, vh = video.videoHeight;
      if (vw && vh && video.readyState >= 2) {
        // the part of the picture inside the frame on the screen
        var B = box.getBoundingClientRect(), F = frame.getBoundingClientRect();
        zoom = Math.min(vw, vh) >= 1400 ? 1.6 : 1.25;
        video.style.transform = 'scale(' + zoom + ')';
        var sc = Math.max(B.width / vw, B.height / vh) * zoom;
        var rw = Math.min(vw, F.width / sc), rh = Math.min(vh, F.height / sc), f = Math.min(1, 1400 / rw);
        var W = Math.round(rw * f), H = Math.round(rh * f);
        if (W > 60 && H > 30) {
          if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
          cx.drawImage(video, (vw - rw) / 2, (vh - rh) / 2, rw, rh, 0, 0, W, H);
          var d = cx.getImageData(0, 0, W, H).data, g = new Uint8Array(W * H);
          for (var i = 0, p = 0; i < g.length; i++, p += 4) g[i] = (d[p] * 77 + d[p + 1] * 150 + d[p + 2] * 29) >> 8;
          var got = decode(g, W, H, 21, ++n % 3 === 0), now = Date.now();
          for (var c in got) {
            if (!/^[A-Za-z0-9\/-]{3,40}$/.test(c)) continue;   // what SMACC takes as a barcode
            if (c === lastC) { lastSeen = now; continue; }   // nonstop: the number just taken, still in the frame
            var s = seen[c] || (seen[c] = { v: 0, f: 0 }); s.v += got[c][0]; s.f++; s.t = now; s.k = got[c][1];
          }
          if (lastC && now - lastSeen > 700 && now - lastT > 600) lastC = '';   // it left the frame: the same item may be scanned again
          if (lastC && now - lastT > 2500) lastC = '';
          for (var c2 in seen) {
            if (now - seen[c2].t > 1500) { delete seen[c2]; continue; }
            // the same number on enough lines (a short or check-less code: more, and in two pictures)
            var q = seen[c2], need = q.k === 'ean' || q.k === '128' ? 3 : 6;
            if (q.v >= need && (need === 3 || q.f > 1) && !Object.keys(seen).some(function (z) { return z !== c2 && seen[z].v * 3 > q.v; })) {
              beep();
              if (nonstop) {
                lastC = c2; lastT = lastSeen = now; seen = {};
                frame.classList.add('ok'); setTimeout(function () { frame.classList.remove('ok'); }, 350);
                try { if (navigator.vibrate) navigator.vibrate(40); } catch (e) { /* none on iPhone */ }
                idle();
                o.done(c2, true);
                break;
              }
              frame.classList.add('ok'); end(c2); return;
            }
          }
        }
      }
      setTimeout(look, 40);
    }
    function start() {
      camera().then(function (s) {
        if (my !== run) return;
        video.srcObject = s;
        var pl = video.play();
        if (pl && pl.catch) pl.catch(function () { /* autoplay attribute does it */ });
        msg.textContent = o.title || t.hint;
        idle();
        var tr = s.getVideoTracks()[0], cap = {};
        try { cap = tr.getCapabilities ? tr.getCapabilities() : {}; } catch (e) { cap = {}; }
        if (cap.torch) {
          bLight.style.display = '';
          bLight.onclick = function () { var on = !bLight.classList.contains('on'); tr.applyConstraints({ advanced: [{ torch: on }] }).then(function () { bLight.classList.toggle('on', on); }, function () { bLight.style.display = 'none'; }); };
        }
        if (navigator.mediaDevices.enumerateDevices) {
          navigator.mediaDevices.enumerateDevices().then(function (a) {   // phones with more than one back lens (near focus differs)
            var back = a.filter(function (x) { return x.kind === 'videoinput' && x.deviceId && !/front|facetime|أمام/i.test(x.label || ''); });
            if (my !== run || back.length < 2) return;
            bLens.style.display = '';
            bLens.onclick = function () {
              var cur = '';
              try { cur = tr.getSettings().deviceId || ''; } catch (e) { cur = ''; }
              var k = back.map(function (x) { return x.deviceId; }).indexOf(cur);
              lens(back[(k + 1) % back.length].deviceId);
              video.srcObject = null;
              drop();
              msg.textContent = t.wait;
              start();
            };
          }, function () { /* no list */ });
        }
      }, function (e) {
        if (my !== run) return;
        msg.textContent = e && e.name === 'NotAllowedError' ? t.no : t.none + String((e && (e.message || e.name)) || '');
        msg.classList.add('bad');
      });
    }
    start();
    look();
  }
  function note(x) { if (box && box.__note) box.__note(x); }
  function close() { if (box) box.__end(''); }
  return { decode: decode, open: open, stop: drop, note: note, close: close, _128: C128 };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = ZodScan;
