/* ZOD SMACC for iPhone - what Android's MainActivity does, done in Safari by a user script (the Userscripts add-on).
   - https://<smacc host>/zod-app/ : SMACC has no such page (it answers "404"); the script puts the app's own
     screens there (the same index.html, app.css, form.js and app.js as the Android app), so they are on SMACC's
     address and use Safari's own SMACC login.
   - window.ZodAndroid: the phone's part for those screens: camera scan, Excel file, print, version.
   - SMACC's own pages: a small "ZOD" button back to the app, the way back after signing in on SMACC's page, and a
     print button on SMACC's print page.
   The login is NOT kept by this script: Safari's own password manager fills it in. */
function zodShell(ZOD) {
  'use strict';
  var HOME = '/zod-app/', path = location.pathname.toLowerCase();
  if (window.top !== window || window.__zodIphone) return;
  window.__zodIphone = ZOD.version;
  var now = function () { return Date.now(); };
  function ses(k, v) { try { if (v === undefined) return sessionStorage.getItem(k); if (v === null) sessionStorage.removeItem(k); else sessionStorage.setItem(k, v); } catch (e) { /* ignore */ } return null; }
  function isAr() { try { return JSON.parse(localStorage.getItem('zodapp|settings') || '{}').lang !== 'en'; } catch (e) { return true; } }
  function whenBody(fn) { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn, { once: true }); else fn(); }

  if (path === '/zod-app' || path.indexOf(HOME) === 0) startApp();
  else if (/\/printreport\.aspx$/.test(path)) printTab();
  else if (/\.aspx$/.test(path) || path === '/') smaccPage();

  /* ---------- SMACC's own pages ---------- */
  function smaccPage() {
    whenBody(function () {
      var p = document.querySelector('input[type=password]'), out = /login/.test(path) || (p && p.offsetParent !== null);
      // sent here by the app to sign in (a code by SMS, a picture code): signed in now, back to the app
      var sent = Number(ses('zodapp|expect') || 0);
      if (sent && !out) {
        ses('zodapp|expect', null);
        if (now() - sent < 15 * 60000) { location.replace(HOME); return; }
      }
      var b = document.createElement('a');
      b.href = HOME;
      b.id = 'zod-iphone-home';
      b.textContent = 'ZOD';
      b.setAttribute('aria-label', isAr() ? 'فتح تطبيق ZOD' : 'Open the ZOD app');
      b.style.cssText = 'position:fixed;left:12px;bottom:calc(16px + env(safe-area-inset-bottom));z-index:2147483000;width:54px;height:54px;border-radius:50%;' +
        'background:#1565c0;color:#fff;font:700 15px/54px -apple-system,sans-serif;text-align:center;text-decoration:none;box-shadow:0 2px 8px rgba(0,0,0,.35)';
      document.body.appendChild(b);
    });
  }

  /* ---------- SMACC's print of a document, in its own tab ----------
     iPhones print (and make a PDF: print → share) only what is on the screen, so the print opens in a tab of its
     own. SMACC takes up to a minute to draw it; then iPhone's print screen opens. */
  function printTab() {
    var ar = isAr(), print0 = window.print.bind(window), asked = false, t0 = now();
    window.print = function () { ready(); };   // SMACC's page may ask by itself
    function ready() { if (asked) return; asked = true; bar.className = 'ok'; say.textContent = ar ? 'جاهز' : 'Ready'; go.disabled = false; setTimeout(print0, 600); }
    var bar = document.createElement('div'), say = document.createElement('span'), go = document.createElement('button'), back = document.createElement('button'), st = document.createElement('style');
    bar.id = 'zod-print'; bar.dir = ar ? 'rtl' : 'ltr';
    st.textContent = '#zod-print{position:sticky;top:0;left:0;right:0;z-index:2147483000;display:flex;gap:8px;align-items:center;padding:calc(8px + env(safe-area-inset-top)) 12px 8px;background:#1565c0;color:#fff;font:600 16px -apple-system,sans-serif}' +
      '#zod-print span{flex:1}#zod-print button{border:0;border-radius:10px;padding:10px 14px;font:inherit;background:#fff;color:#1565c0}#zod-print button:disabled{opacity:.5}@media print{#zod-print{display:none!important}}';
    say.textContent = ar ? 'جارٍ تجهيز الطباعة من SMACC…' : 'SMACC is getting the print ready…';
    go.textContent = ar ? 'طباعة / PDF' : 'Print / PDF'; go.type = back.type = 'button'; go.disabled = true;
    back.textContent = ar ? 'رجوع' : 'Back';
    go.addEventListener('click', function () { print0(); });
    back.addEventListener('click', function () { window.close(); setTimeout(function () { location.href = HOME; }, 300); });
    bar.appendChild(back); bar.appendChild(say); bar.appendChild(go);
    whenBody(function () {
      (document.head || document.documentElement).appendChild(st);
      document.body.insertBefore(bar, document.body.firstChild);
      (function look() {   // the report is on the page: as the Android app checks it
        if (asked) return;
        var m = document.getElementById('HdivMain'), n = document.readyState !== 'complete' ? 0 : m ? (m.innerText || '').trim().length : -((document.body.innerText || '').length);
        if (n > 20) { setTimeout(ready, 1500); return; }
        if (n < -200 && now() - t0 > 25000) { ready(); return; }
        if (now() - t0 > 120000) { say.textContent = ar ? 'لم تجهز الطباعة من SMACC. أغلق وحاول مرة أخرى.' : 'SMACC did not finish the print. Close and try again.'; go.disabled = false; return; }
        setTimeout(look, 1000);
      })();
    });
  }

  /* ---------- the phone's storage ----------
     Safari keeps only about 5 MB of localStorage for a site (half as many letters), and on iOS 16 going over it
     emptied everything (WebKit bug 245479). So the big lists (customers) go to the phone's database only, and the
     counts and waiting barcodes/pictures go to both: if one is lost, the other brings them back. The app's code
     does not know: it uses localStorage as before. */
  var BIG = /^zodapp\|(cidx|cbm)$/, KEEP = /^zodapp\|(count\||counts$|bcq$|imq$)/, MEM = Object.create(null), db = null, real = null;
  var LIMIT = 900000;   // letters of counts and queues in localStorage; above it: the database only
  function openDb() {   // Safari can drop the connection while the phone is in the background: opened again by put()
    return new Promise(function (res, rej) {
      var q = indexedDB.open('zodapp', 1);
      q.onupgradeneeded = function () { q.result.createObjectStore('kv'); };
      q.onerror = function () { rej(q.error); };
      q.onsuccess = function () {
        var d = q.result;
        d.onversionchange = function () { d.close(); if (db === d) db = null; };
        d.onclose = function () { if (db === d) db = null; };
        res(d);
      };
    });
  }
  function put(k, v, again) {
    var fail = function () {   // once more on a new connection, with what the app has now
      if (again) return;
      again = true;
      openDb().then(function (d) { db = d; put(k, k in MEM ? MEM[k] : null, true); }, function () { /* the other copy is there */ });
    };
    try {
      var t = db.transaction('kv', 'readwrite'), s = t.objectStore('kv');
      t.onabort = fail;
      if (v === null) s.delete(k); else s.put(v, k);
    } catch (e) { fail(); }
  }
  function newer(a, b) {   // two copies of a count: the one touched last
    var t = function (x) { try { return Number((JSON.parse(x) || {}).at) || 0; } catch (e) { return 0; } };
    return t(b) > t(a) ? b : a;
  }
  function openStore() {
    return new Promise(function (res) {
      var done = false, fin = function () { if (!done) { done = true; res(); } };
      setTimeout(fin, 2500);   // no database (private tab): localStorage alone
      try {
        openDb().then(function (d) {
          if (done) return;
          db = d;
          var c = db.transaction('kv').objectStore('kv').openCursor();
          c.onerror = fin;
          c.onsuccess = function () {
            var r = c.result;
            if (!r) { fin(); return; }
            var k = String(r.key), v = r.value, ls = null;
            if (typeof v === 'string') {
              if (BIG.test(k)) MEM[k] = v;
              else if (KEEP.test(k)) { try { ls = localStorage.getItem(k); } catch (e) { ls = null; } MEM[k] = ls == null ? v : /\|count\|/.test(k) ? newer(ls, v) : ls; }
            }
            r.continue();
          };
        }).catch(fin);
      } catch (e) { fin(); }
    });
  }
  function takeStorage() {
    if (!db) return;
    var P = Storage.prototype, L = window.localStorage;
    real = { get: P.getItem, set: P.setItem, del: P.removeItem };
    Object.keys(L).forEach(function (k) {   // counts made before the database had them
      if ((KEEP.test(k) || BIG.test(k)) && !(k in MEM)) { MEM[k] = real.get.call(L, k); put(k, MEM[k]); }
      if (BIG.test(k)) real.del.call(L, k);
    });
    P.getItem = function (k) { k = String(k); return this === L && k in MEM ? MEM[k] : real.get.call(this, k); };
    P.removeItem = function (k) {
      k = String(k);
      if (this === L && (BIG.test(k) || KEEP.test(k))) { delete MEM[k]; put(k, null); }
      return real.del.call(this, k);
    };
    P.setItem = function (k, v) {
      k = String(k); v = String(v);
      if (this !== L || !(BIG.test(k) || KEEP.test(k))) return real.set.call(this, k, v);
      MEM[k] = v;
      put(k, v);
      if (BIG.test(k)) return undefined;
      var n = 0;
      for (var x in MEM) if (KEEP.test(x)) n += MEM[x].length;
      if (n > LIMIT && /\|count\||imq$/.test(k)) { real.del.call(L, k); return undefined; }
      try { real.set.call(L, k, v); } catch (e) { try { real.del.call(L, k); } catch (e2) { /* ignore */ } }   // full: the database has it
      return undefined;
    };
    window.addEventListener('storage', function (e) {   // changed in another tab
      if (e.storageArea === L && e.key && KEEP.test(e.key) && e.newValue != null) MEM[e.key] = e.newValue;
    });
    try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().then(function () {}, function () {}); } catch (e) { /* ignore */ }
  }

  /* ---------- what the app's screens call ---------- */
  var lang = 'ar';
  function saveAs(f) {   // without the share list: Safari's own download
    var a = document.createElement('a'), u = URL.createObjectURL(f);
    a.href = u; a.download = f.name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(u); }, 60000);
  }
  function shareOut(f) {
    if (navigator.canShare && navigator.canShare({ files: [f] })) {
      navigator.share({ files: [f] }).catch(function (e) { if (!e || e.name !== 'AbortError') saveAs(f); });
    } else saveAs(f);
    return true;
  }
  var BRIDGE = {
    iphone: true,
    version: function () { return ZOD.version + ' iPhone'; },
    setLang: function (l) { lang = l; },
    expectLogin: function () { ses('zodapp|expect', String(now())); },
    scan: function () { ZOD.scan.open({ lang: lang, done: function (code) { if (window.__scanned) window.__scanned(code); } }); },
    scanX: function (opts) {   // build 24: the app's own reader with the nonstop switch (see scan.js)
      var o = {}; try { o = JSON.parse(opts) || {}; } catch (e) { o = {}; }
      ZOD.scan.open({ lang: lang, title: o.title, more: !!o.more, done: function (code, more) {
        if (window.__scanned2) window.__scanned2(code, !!more); else if (window.__scanned) window.__scanned(code);
      } });
    },
    scanNote: function (text) { ZOD.scan.note(text); },
    scanStop: function () { ZOD.scan.close(); },
    saveFile: function (name, mime, text) {   // iPhone's share list: Files, WhatsApp, email…
      return shareOut(new File([text], name, { type: mime }));
    },
    saveFile64: function (name, mime, data) {   // a file that is not text (a stock count as .xlsx with pictures)
      var b = atob(data), u = new Uint8Array(b.length);
      for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
      return shareOut(new File([u], name, { type: mime }));
    },
    printPage: function (p) {
      if (String(p).indexOf('/Inventory/PrintReport.aspx?') !== 0) return;
      if (!window.open(p, '_blank')) location.href = p;
      setTimeout(function () { if (window.__printState) window.__printState('tab'); }, 400);
    }
  };

  /* ---------- the app ---------- */
  function keyboard() {   // the keyboard covers the page on iPhones: the screens end above it
    var vv = window.visualViewport, h = document.documentElement;
    if (!vv) return;
    var fit = function () {
      var k = vv.scale > 1.05 ? 0 : Math.round(window.innerHeight - vv.height);
      if (k < 90) k = 0;
      h.style.setProperty('--kb', k + 'px');
      h.classList.toggle('kb', k > 0);
      if (k && (vv.offsetTop > 0 || window.scrollY > 0)) window.scrollTo(0, 0);
    };
    vv.addEventListener('resize', fit);
    window.addEventListener('focusout', function () { setTimeout(function () { if (window.scrollY > 0) window.scrollTo(0, 0); }, 100); });
  }
  function startApp() {
    document.documentElement.style.visibility = 'hidden';   // not SMACC's "404"
    whenBody(function () {
      openStore().then(function () {
        takeStorage();
        var h = document.documentElement;
        while (h.attributes.length) h.removeAttribute(h.attributes[0].name);
        h.className = 'ios';
        h.lang = 'ar'; h.dir = 'rtl';
        document.head.innerHTML = ZOD.head;
        document.body.removeAttribute('style');
        document.body.innerHTML = ZOD.body;
        var st = document.createElement('style');
        st.textContent = ZOD.css;
        document.head.appendChild(st);
        window.ZodAndroid = BRIDGE;
        // SMACC's hidden pages: on the screen but behind the app and unseen; Safari slows down frames outside it
        window.ZOD_FRAME = 'position:fixed;left:0;top:0;width:100vw;height:100vh;border:0;opacity:0;z-index:-1;pointer-events:none';
        keyboard();
        try { ZOD.run(); } catch (e) {
          document.body.textContent = 'ZOD SMACC: ' + ((e && e.message) || e);
        }
      });
    });
  }
}
