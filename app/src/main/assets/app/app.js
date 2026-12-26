/* ZOD SMACC - the app's own screens. Served by the app at https://<your smacc host>/zod-app/, so the
   calls below go to SMACC with the phone's own login, exactly as SMACC's pages make them.
   The calls here only READ from SMACC (and sign in). New documents and returns are put together on the
   app's own screens, and SMACC's own page for that document (opened out of sight, form.js) fills them in,
   works out prices, stock, VAT and totals, and saves them with its own Save button. Editing a saved
   document still opens SMACC's own screen. */
(function () {
  'use strict';
  var APP = window.ZodAndroid || null;   // the phone's part: Android (MainActivity) or iPhone (iphone/shell.js, fewer functions)
  var IOS = !!(APP && APP.iphone);
  var $ = function (id) { return document.getElementById(id); };
  var view = $('view'), titleEl = $('title'), backBtn = $('back'), actBtn = $('act'), tabsEl = $('tabs'), menuBtn = $('menu'), drawerEl = $('drawer');

  /* ---------- settings ---------- */
  var S = { lang: '', dark: false, acc: '#1565c0', fs: 15, wh: '' };
  try { var sv = JSON.parse(localStorage.getItem('zodapp|settings') || '{}'); for (var k in sv) S[k] = sv[k]; } catch (e) { /* defaults */ }
  function saveS() { try { localStorage.setItem('zodapp|settings', JSON.stringify(S)); } catch (e) { /* ignore */ } }
  // Arabic first: most of the staff use Arabic (owner, 23/11/2026). Done once, also on phones set up before
  // (they got English from the phone's language); English stays in Settings.
  if (!S.ar1) { S.lang = 'ar'; S.ar1 = 1; saveS(); }
  function L(ar, en) { return S.lang === 'ar' ? ar : en; }
  function soft(hex, dark) {   // a light (or dark) tint of the accent colour
    var n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255, t = dark ? 0.22 : 0.12, base = dark ? 20 : 255;
    var m = function (c) { return Math.round(base + (c - base) * t); };
    return 'rgb(' + m(r) + ',' + m(g) + ',' + m(b) + ')';
  }
  function applyS() {
    var h = document.documentElement;
    h.lang = S.lang; h.dir = S.lang === 'ar' ? 'rtl' : 'ltr';
    h.classList.toggle('dark', !!S.dark);
    h.style.setProperty('--acc', S.acc);
    h.style.setProperty('--acc-soft', soft(S.acc, S.dark));
    h.style.setProperty('--fs', S.fs + 'px');
    try { if (APP && APP.setLang) APP.setLang(S.lang); } catch (e) { /* older app */ }   // Android's own buttons and messages too
  }

  /* ---------- helpers ---------- */
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function add(p) { for (var i = 1; i < arguments.length; i++) if (arguments[i]) p.appendChild(arguments[i]); return p; }
  function ltr(text, cls) { var b = el('bdi', cls, text); return b; }
  function money(n) { n = Number(n) || 0; return n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function qty(n) { n = Number(n) || 0; return n.toLocaleString('en-US', { maximumFractionDigits: 3 }); }
  function dateOf(s) { s = String(s || ''); return /^\d{8}$/.test(s) ? s.slice(6) + '/' + s.slice(4, 6) + '/' + s.slice(0, 4) : s; }
  function dmy(d) { var p = function (x) { return (x < 10 ? '0' : '') + x; }; return p(d.getDate()) + '/' + p(d.getMonth() + 1) + '/' + d.getFullYear(); }
  function latin(s) { return String(s).replace(/[٠-٩]/g, function (c) { return '٠١٢٣٤٥٦٧٨٩'.indexOf(c); }).replace(/[۰-۹]/g, function (c) { return '۰۱۲۳۴۵۶۷۸۹'.indexOf(c); }); }
  function q(s) { return String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'"); }
  function b64(s) { return btoa(unescape(encodeURIComponent(s))); }
  var toastT = 0;
  function toast(msg, ms) { var t = $('toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(function () { t.classList.remove('on'); }, ms || 2600); }
  function icon(d) { var NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path'); s.setAttribute('viewBox', '0 0 24 24'); p.setAttribute('d', d); s.appendChild(p); return s; }
  var IC = {
    home: 'M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8z',
    doc: 'M14 2H6c-1.1 0-2 .9-2 2v16c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V8l-6-6zm2 16H8v-2h8v2zm0-4H8v-2h8v2zm-3-5V3.5L18.5 9H13z',
    box: 'M20 2H4c-1 0-2 .9-2 2v3c0 .7.4 1.3 1 1.7V20c0 1.1 1.1 2 2 2h14c.9 0 2-.9 2-2V8.7c.6-.4 1-1 1-1.7V4c0-1.1-1-2-2-2zm-5 12H9v-2h6v2zm5-7H4V4h16v3z',
    person: 'M12 12c2.2 0 4-1.8 4-4s-1.8-4-4-4-4 1.8-4 4 1.8 4 4 4zm0 2c-2.7 0-8 1.3-8 4v2h16v-2c0-2.7-5.3-4-8-4z',
    gear: 'M19.4 13c0-.3.1-.6.1-1s0-.7-.1-1l2.1-1.6c.2-.2.2-.4.1-.6l-2-3.5c-.1-.2-.4-.3-.6-.2l-2.5 1c-.5-.4-1.1-.7-1.7-1l-.4-2.600c0-.2-.2-.4-.5-.4h-4c-.2 0-.4.2-.5.4l-.4 2.600c-.6.3-1.200.6-1.700 1l-2.500-1c-.2-.1-.5 0-.6.2l-2 3.500c-.1.2-.1.5.1.6L4.600 11c0 .3-.1.6-.1 1s0 .7.1 1l-2.100 1.600c-.2.2-.2.4-.1.6l2 3.500c.1.2.4.3.6.2l2.500-1c.5.4 1.100.7 1.700 1l.4 2.600c0 .2.2.4.5.4h4c.2 0 .4-.2.5-.4l.4-2.600c.6-.3 1.200-.6 1.700-1l2.500 1c.2.1.5 0 .6-.2l2-3.500c.1-.2.1-.5-.1-.6L19.400 13zM12 15.500c-1.900 0-3.500-1.600-3.500-3.500s1.600-3.500 3.500-3.500 3.500 1.600 3.500 3.500-1.600 3.500-3.500 3.500z',
    back: 'M20 11H7.8l5.600-5.600L12 4l-8 8 8 8 1.400-1.400L7.800 13H20v-2z',
    plus: 'M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z',
    undo: 'M12.500 8c-2.600 0-5 1-6.900 2.600L2 7v9h9l-3.600-3.600c1.400-1.200 3.200-1.900 5.100-1.900 3.500 0 6.500 2.300 7.600 5.500l2.400-.8C21 11 17.100 8 12.500 8z',
    cart: 'M7 18c-1.100 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zM1 2v2h2l3.600 7.600-1.400 2.400c-.1.300-.2.600-.2 1 0 1.100.9 2 2 2h12v-2H7.400c-.1 0-.2-.1-.2-.2v-.1L8.100 13h7.400c.8 0 1.400-.4 1.700-1l3.600-6.500c.1-.1.2-.300.2-.5 0-.6-.4-1-1-1H5.200l-.9-2H1zm16 16c-1.100 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2z',
    swap: 'M7 11l-4 4 4 4v-3h7v-2H7v-3zm14-2l-4-4v3h-7v2h7v3l4-4z',
    chart: 'M5 9.200h3V19H5zM10.600 5h2.800v14h-2.800zm5.600 8H19v6h-2.800z',
    quote: 'M19 3H5c-1.100 0-2 .9-2 2v14c0 1.100.9 2 2 2h14c1.100 0 2-.9 2-2V5c0-1.100-.9-2-2-2zm-2 14H7v-2h10v2zm0-4H7v-2h10v2zm0-4H7V7h10v2z',
    refresh: 'M17.600 6.400C16.200 4.900 14.200 4 12 4c-4.400 0-8 3.600-8 8s3.600 8 8 8c3.700 0 6.800-2.600 7.700-6h-2.100c-.8 2.300-3 4-5.600 4-3.300 0-6-2.700-6-6s2.700-6 6-6c1.700 0 3.100.7 4.200 1.800L13 11h7V4l-2.400 2.400z',
    addp: 'M15 12c2.2 0 4-1.8 4-4s-1.8-4-4-4-4 1.8-4 4 1.8 4 4 4zm-9-2V7H4v3H1v2h3v3h2v-3h3v-2H6zm9 4c-2.7 0-8 1.3-8 4v2h16v-2c0-2.7-5.3-4-8-4z',
    count: 'M19 3h-4.2c-.4-1.2-1.5-2-2.8-2s-2.4.8-2.8 2H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm-7 0c.6 0 1 .4 1 1s-.4 1-1 1-1-.4-1-1 .4-1 1-1zm-2 14l-4-4 1.4-1.4 2.6 2.6 6.6-6.6L18 9l-8 8z',
    scan: 'M3 5h2v14H3zm3 0h1v14H6zm2 0h3v14H8zm4 0h1v14h-1zm3 0h2v14h-2zm3 0h1v14h-1zm2 0h1v14h-1z',
    level: 'M3 13h2v-2H3v2zm0 4h2v-2H3v2zm0-8h2V7H3v2zm4 4h14v-2H7v2zm0 4h14v-2H7v2zM7 7v2h14V7H7z',
    menu: 'M3 18h18v-2H3v2zm0-5h18v-2H3v2zm0-7v2h18V6H3z',
    more: 'M6 10c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm12 0c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm-6 0c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2z',
    tune: 'M3 17v2h6v-2H3zM3 5v2h10V5H3zm10 16v-2h8v-2h-8v-2h-2v6h2zM7 9v2H3v2h4v2h2V9H7zm14 4v-2H11v2h10zm-6-4h2V7h4V5h-4V3h-2v6z'
  };

  /* ---------- SMACC calls (one at a time: SMACC answers one request per login at a time) ---------- */
  function AuthError() { this.auth = true; }
  /* One call at a time, but not first come first served: what the user just tapped goes first; background work
     (the customer copy, CR numbers, costs in a list, keep-alive) only goes when nothing the user waits for is in
     line. Before build 12 a tap could wait behind several background calls ("the app lags, sometimes nothing"). */
  var QF = [], QB = [], qBusy = false;
  function queue(run, bg) {
    return new Promise(function (res, rej) {
      (bg ? QB : QF).push({ run: run, res: res, rej: rej });
      pump();
    });
  }
  function pump() {
    if (qBusy) return;
    var j = QF.shift() || QB.shift();
    if (!j) return;
    qBusy = true;
    var p;
    try { p = Promise.resolve(j.run()); } catch (e) { p = Promise.reject(e); }
    // the next call a moment later: a screen's follow-up call (made when this answer arrives) goes before background work
    p.then(j.res, j.rej).then(function () { qBusy = false; setTimeout(pump, 0); });
  }
  var JSON_H = { 'Content-Type': 'application/json; charset=utf-8', 'X-Requested-With': 'XMLHttpRequest' };
  /* Signed out, SMACC answers its calls with HTTP 500 "The ConnectionString property has not been initialized"
     (seen 23/11/2026). For any other failure SMACC's own pages ask Login.aspx/CheckLoggedInUserSessionStatus
     (ErrorLogAndCheckUserLoggedInStatus, same message and stack trace) and go to the login page on 'true'. */
  var SIGNED_OUT = /ConnectionString property has not been initialized/i;
  function signedOut(text) {
    if (SIGNED_OUT.test(text)) return Promise.resolve(true);
    var msg = '', stack = '';
    if (text) {
      if (text.indexOf('StackTrace') > -1) {
        try { var o = JSON.parse(text); msg = o.ExceptionType + ' || ' + o.Message; stack = o.StackTrace; } catch (e) { msg = text.slice(0, 500); stack = location.href; }
      } else { msg = text.substring(text.indexOf('HttpException') + 1).slice(0, 500); stack = location.href; }
    }
    return fetch('/Login.aspx/CheckLoggedInUserSessionStatus', {
      method: 'POST', credentials: 'include', headers: JSON_H,
      body: "{ 'message' : '" + escape(msg) + "', 'stackTrace' : '" + escape(stack) + "'}"
    }).then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) { return !!j && (j.d === 'true' || j.d === true); }, function () { return false; });
  }
  function smaccMsg(text) { try { return String(JSON.parse(text).Message || '').slice(0, 200); } catch (e) { return ''; } }
  function post(url, body, bg) {   // bg: background work, goes after anything the user waits for
    var run = function () {
      return fetch(url, {
        method: 'POST', credentials: 'include', redirect: 'follow',
        headers: JSON_H,
        body: body || ''
      }).then(function (r) {
        var ct = r.headers.get('content-type') || '';
        if (r.status === 401 || r.status === 403 || (r.ok && ct.indexOf('json') < 0)) throw new AuthError();
        if (!r.ok) {
          return r.text().then(function (t) {
            return signedOut(t).then(function (out) {
              if (out) throw new AuthError();
              throw new Error('HTTP ' + r.status + (smaccMsg(t) ? ': ' + smaccMsg(t) : ''));
            });
          });
        }
        return r.json();
      }).then(function (j) {
        var d = j ? j.d : null;
        if (typeof d === 'string' && /^\s*[\[{]/.test(d)) { try { return JSON.parse(d); } catch (e) { return d; } }
        return d;
      });
    };
    return queue(run, bg);
  }
  function ws(fn, body, bg) { return post('/WebServices/CommonWebService.asmx/' + fn, body, bg); }
  function listCall(url, field, text, size, page, bg) {
    return post(url + '/LoadPageListing', "{ 'CurrentPage' : '" + page + "', 'RecordsPerPage' : '" + size +
      "' ,'DDLSearchSelectedValue' : '" + field + "', 'SearchText' : '" + q(text) + "' }", bg).then(function (o) {
      o = o || {};
      return { rows: Array.isArray(o.pageList) ? o.pageList : [], total: Number(o.totalRecords) || 0 };
    });
  }
  function table(o) { return o && Array.isArray(o.Table) ? o.Table : (Array.isArray(o) ? o : []); }

  /* ---------- navigation ---------- */
  var depth = 0, gen = 0, onAct = null;
  function go(route) { depth++; location.hash = '#/' + route; }
  function setBar(title, canBack, actIcon, actFn) {
    titleEl.textContent = title;
    backBtn.textContent = ''; actBtn.textContent = ''; menuBtn.textContent = '';
    if (canBack) backBtn.appendChild(icon(IC.back));
    else if (!document.body.classList.contains('login')) menuBtn.appendChild(icon(IC.menu));   // build 24: the side menu
    if (actIcon) actBtn.appendChild(icon(actIcon));
    onAct = actFn || null;
  }
  backBtn.addEventListener('click', function () { window.__appBack(); });
  menuBtn.addEventListener('click', function () { openDrawer(); });
  actBtn.addEventListener('click', function () { if (onAct) onAct(); });
  window.__appBack = function () {   // also the phone's back button; false = leave the app
    if (document.body.classList.contains('drawer')) { closeDrawer(); return true; }
    if (document.body.classList.contains('sheet')) {
      if (typeof sheetLock === 'function') sheetLock(); else if (!sheetLock) closeSheet();
      return true;
    }
    var r = route();
    if (r[0] === 'home') return false;
    if (depth > 0) { depth--; history.back(); } else location.replace('#/home');
    return true;
  };
  function route() { return (location.hash.replace(/^#\/?/, '') || 'home').split('/').map(decodeURIComponent); }
  var TABS = [['home', IC.home, 'الرئيسية', 'Home'], ['docs/si', IC.doc, 'الفواتير', 'Invoices'], ['items', IC.box, 'الأصناف', 'Items'],
    ['customers', IC.person, 'العملاء', 'Customers'], ['more', IC.more, 'المزيد', 'More']];
  /* Build 24 (owner 25/12/2026: "make it easy to access other stuff like a sideswipe"): «المزيد» opens the side menu with every
     section this phone may open (settings are there too); a sideways swipe on a main screen goes to the next / previous tab,
     and on the first tab it opens the side menu. */
  var swipeTo = 0;
  function tabRoutes() {   // the main tabs shown on this phone, in order (without «المزيد»)
    var a = [];
    TABS.forEach(function (t) {
      var to = t[0];
      if (to === 'more') return;
      if (to === 'docs/si') { var k = firstDocs(); if (!k) return; to = 'docs/' + k; }   // the documents this phone may open
      else if (!routeOk(to.split('/'))) return;
      a.push([to, t]);
    });
    return a;
  }
  function tabOf(cur) { var a = tabRoutes(); for (var i = 0; i < a.length; i++) if (cur === a[i][0] || (a[i][0].indexOf('docs/') === 0 && cur.indexOf('docs/') === 0)) return i; return -1; }
  function drawTabs(cur) {
    tabsEl.textContent = '';
    tabRoutes().forEach(function (x) {
      var to = x[0], t = x[1];
      var b = add(el('button', cur === to || (t[0] === 'docs/si' && cur.indexOf('doc') === 0) ? 'on' : ''), icon(t[1]), el('span', null, L(t[2], t[3])));
      b.addEventListener('click', function () { if (route().join('/') !== to) { depth = 0; location.replace('#/' + to); } });
      tabsEl.appendChild(b);
    });
    var m = add(el('button', document.body.classList.contains('drawer') || cur === 'settings' ? 'on' : ''), icon(IC.more), el('span', null, L('المزيد', 'More')));
    m.addEventListener('click', openDrawer);
    tabsEl.appendChild(m);
  }
  function menuList() {   // every section this phone may open (the owner's parts on the dashboard + SMACC's rights), in groups
    var nc = function () { newCustSheet({}, function (c) { custSheet(c); }); };
    return [
      [L('البيع', 'Sales'), [
        feat('si') && [IC.plus, 'فاتورة مبيعات جديدة', 'New sales invoice', 'new/si', 'main'],
        can('salesreturnpage') && [IC.undo, 'مرتجع مبيعات جديد', 'New sales return', 'new/sr'],
        feat('si') && [IC.doc, 'فواتير المبيعات', 'Sales invoices', 'docs/si'],
        can('salesreturnpage') && [IC.undo, 'مرتجعات المبيعات', 'Sales returns', 'docs/sr'],
        can('salesquotationpage') && [IC.quote, 'عروض الأسعار', 'Quotations', 'docs/sq']]],
      [L('المخزون', 'Stock'), [
        feat('items') && [IC.box, 'الأصناف والأسعار', 'Items & prices', 'items'],
        feat('inv') && [IC.count, 'جرد المخزون', 'Stock count', 'inv'],
        can('stocktransferpage') && [IC.swap, 'تحويل مخزون جديد', 'New stock transfer', 'new/st'],
        can('stocktransferpage') && [IC.swap, 'تحويلات المخزون', 'Stock transfers', 'docs/st'],
        can('stockadjustmentpage') && [IC.tune, 'تسويات المخزون', 'Stock adjustments', 'adj'],
        can('itemcardopeningstockpage') && [IC.level, 'مخزون أول المدة', 'Opening stock', 'new/os']]],
      [L('المشتريات', 'Purchases'), [
        can('purchaseinvoicepage') && [IC.cart, 'فواتير المشتريات', 'Purchases', 'docs/pi'],
        can('purchasereturnpage') && [IC.undo, 'مرتجعات المشتريات', 'Purchase returns', 'docs/pr']]],
      [L('العملاء والتقارير', 'Customers and reports'), [
        feat('cust') && [IC.person, 'العملاء', 'Customers', 'customers'],
        feat('cust') && [IC.addp, 'عميل جديد', 'New customer', nc],
        feat('rep') && [IC.chart, 'التقارير', 'Reports', 'reports']]]
    ].map(function (g) { return [g[0], g[1].filter(Boolean)]; }).filter(function (g) { return g[1].length; });
  }
  function menuGo(to, tab) {   // tab: like a bottom tab (no way back to the screen before)
    if (typeof to === 'function') { to(); return; }
    if (route().join('/') === to) return;
    if (tab) { depth = 0; location.replace('#/' + to); } else go(to);
  }
  function openDrawer() {
    if (document.body.classList.contains('login')) return;
    closeSheet();
    drawDrawer();
    document.body.classList.add('drawer');
    drawTabs(route().join('/'));
  }
  function closeDrawer() { if (!document.body.classList.contains('drawer')) return; document.body.classList.remove('drawer'); drawTabs(route().join('/')); }
  function drawDrawer() {
    drawerEl.textContent = '';
    var cur = route().join('/'), who = '';
    try { who = localStorage.getItem('zodapp|counter') || ''; } catch (e) { who = ''; }
    var item = function (ic, text, to, sub) {
      var b = add(el('button', 'ditem' + (cur === to ? ' on' : '')), icon(ic), add(el('span', 'grow'), document.createTextNode(text), sub ? el('small', 'muted', sub) : null));
      b.addEventListener('click', function () { closeDrawer(); setTimeout(function () { menuGo(to, true); }, 10); });
      return b;
    };
    add(drawerEl, add(el('div', 'dhead'), el('div', 'brand', 'ZOD SMACC'), (who || loginName()) ? el('div', 'small', [who, loginName() ? L('دخول ', 'login ') + loginName() : ''].filter(Boolean).join(' · ')) : null));
    var list = el('div', 'dlist');
    list.appendChild(item(IC.home, L('الرئيسية', 'Home'), 'home'));
    menuList().forEach(function (g) {
      list.appendChild(el('div', 'dsec', g[0]));
      g[1].forEach(function (x) { list.appendChild(item(x[0], L(x[1], x[2]), x[3])); });
    });
    list.appendChild(el('div', 'dsec', L('التطبيق', 'App')));
    list.appendChild(item(IC.gear, L('الإعدادات', 'Settings'), 'settings'));
    add(drawerEl, list, el('div', 'dfoot muted small', 'ZOD SMACC ' + appVer()));
  }
  $('drawer-bg').addEventListener('click', closeDrawer);
  (function () {   // sideways swipes: next / previous main tab; on the first tab, or a swipe on the side menu, the menu
    var sx = 0, sy = 0, st = 0, on = false;
    var start = function (e) {
      on = false;
      if (e.touches.length !== 1 || document.body.classList.contains('sheet') || document.body.classList.contains('login')) return;
      var t = e.target;
      if (t && t.closest && t.closest('input, textarea, select, .chips, .noswipe, .bars')) return;   // boxes and rows that scroll sideways keep their own swipes
      sx = e.touches[0].clientX; sy = e.touches[0].clientY; st = Date.now(); on = true;
    };
    var end = function (inDrawer) {
      return function (e) {
        if (!on) return;
        on = false;
        var t = e.changedTouches[0], dx = t.clientX - sx, dy = t.clientY - sy;
        if (Date.now() - st > 700 || Math.abs(dx) < 70 || Math.abs(dy) > Math.abs(dx) * 0.6) return;
        var rtl = document.documentElement.dir === 'rtl', next = rtl ? dx > 0 : dx < 0;   // RTL: the tabs run from the right, the next one is to the left
        if (inDrawer) { if (next) closeDrawer(); return; }   // the menu slid back to its side
        var cur = route().join('/'), i = tabOf(cur), a = tabRoutes();
        if (i < 0) return;   // only on the main screens
        if (!next && i === 0) { openDrawer(); return; }
        var j = next ? i + 1 : i - 1;
        if (j >= a.length) { openDrawer(); return; }
        swipeTo = next ? 1 : -1;
        depth = 0; location.replace('#/' + a[j][0]);
      };
    };
    view.addEventListener('touchstart', start, { passive: true });
    view.addEventListener('touchend', end(false), { passive: true });
    drawerEl.addEventListener('touchstart', start, { passive: true });
    drawerEl.addEventListener('touchend', end(true), { passive: true });
  })();
  function render() {
    closeSheet();
    document.body.classList.remove('drawer');
    LK.cur = lockOf();
    if (LK.cur) { showLock(); return; }   // build 22: not approved, stopped or past its end date at the hub
    document.body.classList.remove('login');
    var r = route(), my = ++gen;
    LK.fsig = JSON.stringify(featOff());
    if (!routeOk(r)) {   // a part the owner closed on this phone (also when it was closed while it was open)
      toast(L('أغلق المدير هذا القسم على هذا الجوال', 'The manager closed this section on this phone'), 4000);
      history.replaceState(null, '', '#/home'); depth = 0; r = ['home'];
    }
    view.textContent = ''; view.scrollTop = 0;
    view.classList.remove('slide-n', 'slide-p');
    if (swipeTo) { void view.offsetWidth; view.classList.add(swipeTo > 0 ? 'slide-n' : 'slide-p'); swipeTo = 0; }
    drawTabs(r.join('/'));
    var alive = function () { return my === gen; };
    onLocks = null;
    leaveForm(r);   // SMACC's hidden page for a new document lives on that screen (the sales invoice's is kept ready)
    try {
      if (r[0] === 'new') screenNew(r[1], r[2], alive);
      else if (r[0] === 'docs') screenDocs(r[1] || 'si', alive);
      else if (r[0] === 'doc' && r[2]) screenDoc(r[1], r[2], alive);
      else if (r[0] === 'inv') { if (r[1] === 'c' && r[2]) screenCount(r[2], alive); else if (r[1] === 'd' && r[2]) screenDiff(r[2], alive); else if (r[1] === 'l' && r[2]) screenLeft(r[2], alive); else screenInv(alive); }
      else if (r[0] === 'adj') screenAdj(alive);
      else if (r[0] === 'items') screenItems(alive);
      else if (r[0] === 'customers') screenCustomers(alive);
      else if (r[0] === 'reports') screenReports(alive);
      else if (r[0] === 'settings') screenSettings(alive);
      else screenHome(alive);
    } catch (e) { showError(e); }
  }
  window.addEventListener('hashchange', render);

  function spinner() { return el('div', 'spin'); }
  function smacc(url) {   // SMACC's own screen (the app shows it with a Home button to come back)
    location.href = url;
  }
  function showError(e, retry) {
    if (e && e.auth) { showLogin(); return; }
    view.textContent = '';
    var c = add(el('div', 'center'), el('div', null, L('تعذر الاتصال بـ SMACC', 'Could not reach SMACC')), el('div', 'small', String((e && e.message) || '')));
    var b = el('button', 'btn', L('إعادة المحاولة', 'Try again'));
    b.addEventListener('click', retry || render);
    add(view, add(c, b));
  }
  /* ---------- sign in (the app's own screen) ----------
     The number and password typed here are put into SMACC's own login page, loaded out of sight on the
     same address, and SMACC's own login button is pressed: SMACC does the login exactly as on its page.
     "Remember" hands them to the app, which keeps them encrypted on this phone (Android keystore) and,
     next time, gives them back only to this screen (window.__appFill) to sign in by itself. */
  var signRun = 0, autoWait = 0, lastUser = '';
  function smaccLoginPage() {   // fallback for what the app can't answer itself (a code by SMS, a picture code)
    try { if (APP) APP.expectLogin(); } catch (e) { /* ignore */ }
    location.href = '/Login.aspx';
  }
  function showLogin(msg) {
    if (lockOf()) { render(); return; }   // the lock comes first
    gen++;
    closeSheet();
    document.body.classList.add('login');
    setBar('ZOD SMACC', false);
    view.textContent = '';
    var auto = false;
    try { auto = !!(APP && typeof APP.autoFill === 'function' && APP.autoLogin() === 'on' && APP.hasLogin()); } catch (e) { auto = false; }
    var last = Number(sessionStorage.getItem('zodapp|autoTry') || 0);
    if (!msg && auto && Date.now() - last > 60000) {
      sessionStorage.setItem('zodapp|autoTry', String(Date.now()));
      add(view, add(el('div', 'center'), spinner(), el('div', null, L('جارٍ تسجيل الدخول…', 'Signing in…'))));
      var asked = false;
      try { asked = !!APP.autoFill(); } catch (e) { asked = false; }
      if (asked) {
        clearTimeout(autoWait);
        autoWait = setTimeout(function () { loginForm(L('تعذر تسجيل الدخول التلقائي', 'Automatic sign-in did not work')); }, 8000);
        return;
      }
    }
    loginForm(msg);
  }
  window.__appFill = function (u, p) {   // the app hands the saved login back (only to this screen)
    clearTimeout(autoWait);
    if (!document.body.classList.contains('login') || LK.cur) return;
    signIn(String(u || ''), String(p || ''), true, true);
  };
  function loginForm(msg, other) {
    clearTimeout(autoWait);
    document.body.classList.add('login');
    setBar('ZOD SMACC', false);
    view.textContent = '';
    var f = el('form', 'card signin');
    f.setAttribute('autocomplete', 'on');
    var mk = function (type, name, ph, ac) {
      var i = el('input');
      i.type = type; i.name = name; i.placeholder = ph; i.autocomplete = ac;
      i.setAttribute('autocapitalize', 'off'); i.spellcheck = false;
      return i;
    };
    var u = mk('text', 'username', L('رقم الدخول', 'Login ID'), 'username'), p = mk('password', 'password', L('كلمة المرور', 'Password'), 'current-password');
    u.dir = 'ltr'; p.dir = 'ltr';
    try { u.value = lastUser || localStorage.getItem('zodapp|user') || ''; } catch (e) { u.value = lastUser; }
    var eye = el('button', 'eye', L('إظهار', 'Show'));
    eye.type = 'button';
    eye.addEventListener('click', function () { var on = p.type === 'password'; p.type = on ? 'text' : 'password'; eye.textContent = on ? L('إخفاء', 'Hide') : L('إظهار', 'Show'); });
    var err = el('div', 'err', msg || '');
    err.setAttribute('role', 'alert');
    if (!msg) err.style.display = 'none';
    add(f, el('div', 'brand', 'ZOD SMACC'), el('div', 'muted small', L('سجّل الدخول بحساب SMACC', 'Sign in with your SMACC account')),
      el('label', null, L('رقم الدخول', 'Login ID')), u,
      el('label', null, L('كلمة المرور', 'Password')), add(el('div', 'pw'), p, eye), err);
    var remember = null;
    if (APP && !IOS) {   // iPhone: Safari's own password manager keeps the login
      var on = true;
      try { on = APP.autoLogin() !== 'off'; } catch (e) { on = true; }
      remember = el('button', 'sw' + (on ? ' on' : ''));
      remember.type = 'button';
      remember.addEventListener('click', function () { remember.classList.toggle('on'); });
      add(f, add(el('div', 'set'), add(el('div', 'grow'), el('div', null, L('تسجيل الدخول تلقائياً', 'Sign in automatically')),
        el('div', 'muted small', L('يُحفظ مشفّراً على هذا الجوال فقط', 'Kept encrypted on this phone only'))), remember));
    }
    var go1 = el('button', 'btn', L('تسجيل الدخول', 'Sign in'));
    go1.type = 'submit';
    f.appendChild(go1);
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var user = latin(u.value).trim();
      if (!user || !p.value) { err.textContent = L('اكتب رقم الدخول وكلمة المرور', 'Type your login ID and password'); err.style.display = ''; return; }
      signIn(user, p.value, false, !!(remember && remember.classList.contains('on')));
    });
    add(view, f);
    if (other) {
      var ob = el('button', 'btn ghost', L('فتح صفحة الدخول في SMACC', 'Open SMACC\'s sign-in page'));
      ob.addEventListener('click', smaccLoginPage);
      view.appendChild(ob);
    }
    setTimeout(function () { (u.value ? p : u).focus(); }, 150);
  }
  function signIn(user, pass, auto, remember) {
    var my = ++signRun, stage = 0, poll = 0, timer = 0;
    if (!auto) lastUser = user;
    gen++;
    view.textContent = '';
    add(view, add(el('div', 'center'), spinner(), el('div', null, L('جارٍ تسجيل الدخول…', 'Signing in…'))));
    var old = document.getElementById('zod-login-frame');
    if (old) old.remove();
    var fr = document.createElement('iframe');
    fr.id = 'zod-login-frame';
    fr.setAttribute('aria-hidden', 'true');
    fr.tabIndex = -1;
    fr.style.cssText = window.ZOD_FRAME || 'position:fixed;left:-10000px;top:0;width:400px;height:700px;border:0;visibility:hidden;pointer-events:none';
    var drop = function () { try { fr.src = 'about:blank'; } catch (e) { /* ignore */ } fr.remove(); };
    var finish = function (ok, why, other) {
      if (my !== signRun || stage === 9) return;
      stage = 9;
      clearInterval(poll); clearTimeout(timer);
      setTimeout(drop, 0);
      if (!ok) { pass = ''; loginForm(why, other); return; }
      newUser(user);
      try { localStorage.setItem('zodapp|user', user); } catch (e) { /* ignore */ }
      sessionStorage.removeItem('zodapp|autoTry');
      if (APP && !IOS && !auto) {
        try { if (remember) APP.signedIn(user, pass); else if (APP.autoLogin() === 'on') APP.setAutoLogin(false); } catch (e) { /* older app */ }
      }
      pass = '';
      render();
    };
    var off = function (w) { try { return w.location.pathname.toLowerCase().indexOf('/login.aspx') < 0 && w.location.href !== 'about:blank'; } catch (e) { return false; } };
    fr.addEventListener('load', function () {
      if (my !== signRun || stage === 9) return;
      var w, d;
      try { w = fr.contentWindow; d = fr.contentDocument; } catch (e) { finish(false, L('تعذر فتح صفحة الدخول', 'Could not open the sign-in page'), true); return; }
      if (!w || !d || w.location.href === 'about:blank') return;
      if (off(w)) { finish(true); return; }   // SMACC moved on from its login page: signed in
      var id = d.getElementById('txtLoginID'), pw = d.getElementById('txtPassword'), btn = d.getElementById('btnLogin');
      if (stage === 0) {
        if (!id || !pw || !btn) { finish(false, L('صفحة الدخول في SMACC تغيّرت', 'SMACC\'s sign-in page has changed'), true); return; }
        stage = 1;
        var set = function (e, v) {
          Object.getOwnPropertyDescriptor(w.HTMLInputElement.prototype, 'value').set.call(e, v);
          ['input', 'change'].forEach(function (t) { e.dispatchEvent(new w.Event(t, { bubbles: true })); });
        };
        set(id, user);
        set(pw, pass);
        btn.click();   // SMACC's own button: its check, then its form is sent
        poll = setInterval(function () {
          if (off(fr.contentWindow)) { finish(true); return; }
          var dd = null;
          try { dd = fr.contentDocument; } catch (e) { dd = null; }
          var m = dd && dd.querySelector('.modal.in:not([id*="Loading"])');   // a question from SMACC without leaving the page (code by SMS…)
          if (m) finish(false, (m.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 200) || L('يطلب SMACC تحققاً إضافياً', 'SMACC asks for an extra check'), true);
        }, 150);
        return;
      }
      // the login page came back: not signed in. Show SMACC's own message.
      var vis = function (e) { if (!e) return false; var s = w.getComputedStyle(e); return s.display !== 'none' && s.visibility !== 'hidden'; };
      var cap = d.getElementById('captchadiv'), modal = d.querySelector('.modal.in:not([id*="Loading"])');
      var lb = d.getElementById('lbMessage'), say = lb && vis(d.getElementById('divErrorMsg')) ? (lb.textContent || '').trim() : '';
      if ((cap && vis(cap)) || modal) {
        finish(false, (say || (modal && (modal.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 200)) || L('يطلب SMACC تحققاً إضافياً', 'SMACC asks for an extra check')), true);
        return;
      }
      finish(false, say || L('لم يتم تسجيل الدخول. تأكد من رقم الدخول وكلمة المرور', 'Not signed in. Check your login ID and password'), !say);
    });
    timer = setTimeout(function () { finish(false, L('انتهى الوقت، حاول مرة أخرى', 'Timed out, try again'), true); }, 45000);
    fr.src = '/Login.aspx';
    document.body.appendChild(fr);
  }

  /* ---------- sheet ---------- */
  var sheetBody = $('sheet-body');
  function openSheet(build) { scanHold(); sheetBody.textContent = ''; document.body.classList.add('sheet'); build(sheetBody); sheetBody.scrollTop = 0; }   // open first: work started while building checks that the sheet is open
  function closeSheet() { sheetLock = false; document.body.classList.remove('sheet'); }
  $('sheet-bg').addEventListener('click', function () { if (typeof sheetLock === 'function') sheetLock(); else if (!sheetLock) closeSheet(); });
  function kv(p, k, v, isLtr) {
    if (v == null || String(v).trim() === '') return;
    var r = el('div', 'kv'), s = el('span');
    if (v instanceof Node) s.appendChild(v); else if (isLtr) s.appendChild(ltr(String(v))); else s.textContent = String(v);
    add(p, add(r, el('span', null, k), s));
  }

  /* ---------- home ---------- */
  var CH = { sales: '408', sret: '409', pur: '403', pret: '404' };
  function footer(from, to) {
    return post('/Default.aspx/Select_Graph_FooterValues', "{'startDate' : '" + from + "','endDate' : '" + to + "','chartID' : '403,404,408,409'}").then(function (rows) {
      var o = {};
      (Array.isArray(rows) ? rows : []).forEach(function (r) { o[String(r.ChartID)] = r; });
      return o;
    });
  }
  function screenHome(alive) {
    setBar('ZOD SMACC', false, IC.refresh, render);
    var stats = el('div', 'stats');
    var today = dmy(new Date());
    add(stats, spinner());
    add(view, stats);
    footer(today, today).then(function (f) {
      if (!alive()) return;
      stats.textContent = '';
      var s = f[CH.sales] || {}, r = f[CH.sret] || {}, p = f[CH.pur] || {};
      var stat = function (cls, label, value, sub) {
        var d = add(el('div', 'stat ' + cls), el('span', 'muted small', label), add(el('b'), ltr(value)));
        if (sub) d.appendChild(el('span', 'muted small', sub));
        return d;
      };
      add(stats,
        stat('big', L('مبيعات اليوم', 'Sales today'), money(s.Field2), qty(s.Field1) + ' ' + L('فاتورة', 'invoices')),
        stat('', L('مرتجعات اليوم', 'Returns today'), money(r.Field2), qty(r.Field1) + ' ' + L('مستند', 'docs')),
        stat('', L('مشتريات اليوم', 'Purchases today'), money(p.Field2), qty(p.Field1) + ' ' + L('فاتورة', 'invoices')));
      homeBg();
    }, function (e) { if (!alive()) return; if (e && e.auth) showLogin(); else stats.textContent = ''; });

    // build 24: a message from the owner (dashboard → settings), until it is closed here or its end time
    var hb = hubMe(), hm0 = hb.msg;
    if (hm0 && hm0.t && hb.msgSeen !== hm0.id && !(hm0.to && hubNow(hb) > hm0.to)) {
      var mb = add(el('div', 'note warn hubmsg'), add(el('div', 'row'), el('b', 'grow', L('رسالة من الإدارة', 'Message from the office')),
        (function () { var x = el('button', 'chip', '✕'); x.type = 'button'; x.addEventListener('click', function () { var h2 = hubMe(); h2.msgSeen = hm0.id; hubKeep(h2); mb.remove(); }); return x; })()),
        el('div', 'pre', hm0.t));
      view.insertBefore(mb, view.firstChild);
    }
    // the sections in groups (the same list as the side menu), bigger buttons
    var tile = function (x) {
      var b = add(el('button', 'tile' + (x[4] ? ' ' + x[4] : '')), add(el('i'), icon(x[0])), el('span', null, L(x[1], x[2])));
      b.addEventListener('click', function () { menuGo(x[3]); });
      return b;
    };
    menuList().forEach(function (g) {
      add(view, el('h2', null, g[0]));
      var tiles = el('div', 'tiles');
      g[1].forEach(function (x) { tiles.appendChild(tile(x)); });
      add(view, tiles);
    });
    var hint = el('div', 'muted small center swipehint', L('اسحب يميناً أو يساراً للتنقل بين الأقسام، أو اضغط «المزيد».', 'Swipe left or right to move between sections, or tap "More".'));
    add(view, hint);
  }

  /* ---------- document lists ---------- */
  /* rec: what SMACC adds after 'rowIndex' in <page>/LoadRec (the document's header) for that page;
     det: the call and field name SMACC uses for the document's item lines. Both exactly as SMACC's own
     pages send them when a saved document is opened (seen 23/11/2026, view only). */
  var PAY_S = { 1: ['نقدي', 'Cash'], 2: ['أجل', 'Credit'], 3: ['البنك', 'Bank'], 4: ['الشبكة', 'Card'], 6: ['الدفع عند الاستلام', 'Cash on delivery'], 7: ['الدفع الالكتروني', 'Online payment'] };
  var PAY_P = { 1: ['نقدي', 'Cash'], 2: ['أجل', 'Credit'], 3: ['البنك', 'Bank'] };
  var PAY_R = { 1: ['نقدي', 'Cash'], 2: ['على الحساب', 'On account'] };
  var DOCS = {
    si: { url: '/Inventory/SalesInvoicePage.aspx', no: 'InvoiceNumber', date: 'InvoiceDate', who: 'CustomerName', ar: 'فواتير المبيعات', en: 'Sales invoices', one: ['فاتورة مبيعات', 'Sales invoice'],
      print: '403003', open: true, ret: '/Inventory/SalesReturnPage.aspx', add: '#zod-new', rec: '', det: ['LoadInvoiceDetails', 'orderNumber'], pay: PAY_S, cat: true },
    sr: { url: '/Inventory/SalesReturnPage.aspx', no: 'DocumentNumber', date: 'DocumentDate', who: 'CustomerName', ar: 'مرتجعات المبيعات', en: 'Sales returns', one: ['مرتجع مبيعات', 'Sales return'],
      print: '403004', open: true, ref: 'InvoiceNumber', refKind: 'si', rec: '', det: ['LoadReturnDetails', 'documentNumber'], pay: PAY_R },
    sq: { url: '/Inventory/SalesQuotationPage.aspx', no: 'QuotationNumber', date: 'QuotationDate', who: 'CustomerName', ar: 'عروض الأسعار', en: 'Quotations', one: ['عرض سعر', 'Quotation'],
      print: '403001', rec: ", 'isProcessTypeCall' : 'false', 'warehouseCode' : '', 'salesmanCode' : '', 'quotationDate' : ''", det: ['LoadQuotationDetails', 'key'], cat: true },
    pi: { url: '/Inventory/PurchaseInvoicePage.aspx', no: 'InvoiceNumber', date: 'InvoiceDate', who: 'SupplierName', ar: 'فواتير المشتريات', en: 'Purchase invoices', one: ['فاتورة مشتريات', 'Purchase invoice'],
      open: true, ret: '/Inventory/PurchaseReturnPage.aspx', rec: ", 'invoiceDate' : ''", det: ['LoadInvoiceDetails', 'orderNumber'], pay: PAY_P },
    pr: { url: '/Inventory/PurchaseReturnPage.aspx', no: 'DocumentNumber', date: 'DocumentDate', who: 'SupplierName', ar: 'مرتجعات المشتريات', en: 'Purchase returns', one: ['مرتجع مشتريات', 'Purchase return'],
      open: true, ref: 'InvoiceNumber', refKind: 'pi', rec: '', det: ['LoadReturnDetails', 'documentNumber'], pay: { 1: PAY_R[1] } },
    st: { url: '/Inventory/StockTransferPage.aspx', no: 'DocumentNumber', date: 'DocumentDate', who: '', ar: 'تحويل المخزون', en: 'Stock transfers', one: ['تحويل مخزون', 'Stock transfer'],
      transfer: true, rec: '', det: ['LoadItemDetails', 'key'] }
  };
  function pageKey(url) { return String(url || '').split('/').pop().replace(/\.aspx$/i, '').toLowerCase(); }   // '/Inventory/StockTransferPage.aspx' → 'stocktransferpage' (SMACC's menu link)
  var PAGE = 20, DOC_SHAPE = /^[A-Za-z]*-?\d+(-\d+)?$/;
  function screenDocs(kind, alive) {
    var mine = Object.keys(DOCS).filter(function (k) { return can(pageKey(DOCS[k].url)); });
    if (!mine.length) mine = [feat('si') ? 'si' : kind];
    if (mine.indexOf(kind) < 0) kind = mine[0];
    var D = DOCS[kind];
    setBar(L(D.ar, D.en), true, IC.plus, function () { go('new/' + kind); });
    var chips = el('div', 'chips');
    mine.forEach(function (k) {
      var c = el('button', 'chip' + (DOCS[k] === D ? ' on' : ''), L(DOCS[k].ar, DOCS[k].en));
      c.addEventListener('click', function () { if (DOCS[k] !== D) location.replace('#/docs/' + k); });
      chips.appendChild(c);
    });
    var sbox = el('div', 'search'), inp = el('input');
    inp.type = 'search';
    inp.placeholder = D.who ? L('رقم المستند أو الاسم', 'Document number or name') : L('رقم المستند', 'Document number');
    add(view, add(sbox, inp), chips);
    var list = el('div'), more = el('button', 'btn ghost', L('عرض الأقدم', 'Show older')), info = el('div', 'center small');
    more.style.display = 'none';
    add(view, list, more, info);
    var next = 0, run = 0;

    function card(r) {
      var c = el('button', 'card tap');
      c.style.cssText = 'display:block;width:100%;text-align:start';
      var who = D.transfer ? (String(r.WarehouseNameFrom || '') + ' ← ' + String(r.WarehouseNameTo || '')) : String(r[D.who] || '').trim();
      var amount = D.transfer ? r.GrandAmount : (Number(r.NetAmount) || Number(r.GrandAmount) || 0);
      add(c, add(el('div', 'row'), add(el('div', 'grow clip'), ltr(String(r[D.no] || ''), 'pill')), add(el('div', 'amt'), ltr(money(amount)))),
        el('div', 'clip', who || L('بدون اسم', 'No name')),
        add(el('div', 'row muted small'), ltr(dateOf(r[D.date])), el('span', 'grow clip', D.transfer ? (qty(r.NoOfItems) + ' ' + L('صنف', 'items')) : String(r.WarehouseName || ''))));
      c.addEventListener('click', function () { if (r[D.no]) go('doc/' + kind + '/' + encodeURIComponent(String(r[D.no]))); });
      return c;
    }
    function put(rows) { rows.slice().reverse().forEach(function (r) { list.appendChild(card(r)); }); }
    function fail(e) { if (!alive()) return; if (e && e.auth) { showLogin(); return; } info.textContent = L('تعذر التحميل', 'Could not load') + ' · ' + ((e && e.message) || ''); }
    function latest() {
      var my = ++run;
      list.textContent = ''; info.textContent = ''; more.style.display = 'none';
      list.appendChild(spinner());
      listCall(D.url, '0', '', 1, 1).then(function (first) {
        if (!alive() || my !== run) return null;
        var pages = Math.ceil(first.total / PAGE);
        if (!pages) { list.textContent = ''; info.textContent = L('لا توجد مستندات', 'No documents'); return null; }
        return listCall(D.url, '0', '', PAGE, pages).then(function (r) {
          if (!alive() || my !== run) return;
          list.textContent = '';
          put(r.rows);
          next = pages - 1;
          more.style.display = next > 0 ? '' : 'none';
          if (r.rows.length < 8 && next > 0) older();
        });
      }).catch(fail);
    }
    function older() {
      if (next < 1) return;
      var my = run, p = next;
      next = 0; more.style.display = 'none';
      listCall(D.url, '0', '', PAGE, p).then(function (r) {
        if (!alive() || my !== run) return;
        put(r.rows);
        next = p - 1;
        more.style.display = next > 0 ? '' : 'none';
      }).catch(fail);
    }
    function search(text) {
      var my = ++run;
      list.textContent = ''; info.textContent = ''; more.style.display = 'none';
      list.appendChild(spinner());
      var t = latin(text).trim(), byNo = DOC_SHAPE.test(t) || !D.who;
      listCall(D.url, byNo ? D.no : D.who, byNo ? t.toUpperCase() : t, 50, 1).then(function (r) {
        if (!alive() || my !== run) return;
        list.textContent = '';
        put(r.rows);
        if (!r.rows.length) info.textContent = L('لا توجد نتائج', 'No results');
        else if (r.total > r.rows.length) info.textContent = L('أول ', 'First ') + r.rows.length + L(' من ', ' of ') + r.total;
      }).catch(fail);
    }
    more.addEventListener('click', older);
    var tm = 0;
    inp.addEventListener('input', function () {
      clearTimeout(tm);
      tm = setTimeout(function () { var t = inp.value.trim(); if (t) search(t); else latest(); }, 500);
    });
    latest();
  }
  /* ---------- one document: header, item lines and totals (the app's own screen) ---------- */
  function num(v) { return Number(v) || 0; }
  function screenDoc(kind, no, alive) {
    if (!DOCS[kind]) kind = 'si';
    var D = DOCS[kind], head = null;
    setBar(L(D.one[0], D.one[1]), true, IC.refresh, render);
    var box = el('div');
    add(view, box);
    box.appendChild(spinner());
    post(D.url + '/LoadRec', "{ 'key' : '" + q(no) + "', 'rowIndex' : '0'" + D.rec + "}").then(function (h) {
      if (!h || typeof h !== 'object' || String(h[D.no] || '').toUpperCase() !== no.toUpperCase()) throw new Error(L('المستند غير موجود', 'Document not found'));
      head = h;
      return post(D.url + '/' + D.det[0], "{ '" + D.det[1] + "' : '" + q(no) + "'}");
    }).then(function (lines) {
      if (!alive()) return;
      box.textContent = '';
      drawDoc(box, kind, head, Array.isArray(lines) ? lines : table(lines));
    }).catch(function (e) {
      if (!alive()) return;
      if (e && e.auth) { showLogin(); return; }
      box.textContent = '';
      var c = add(el('div', 'center'), el('div', null, L('تعذر فتح المستند', 'Could not open the document')), el('div', 'small', String((e && e.message) || '')));
      var b = el('button', 'btn', L('إعادة المحاولة', 'Try again'));
      b.addEventListener('click', render);
      add(box, add(c, b));
    });
  }
  function drawDoc(box, kind, h, lines) {
    var D = DOCS[kind], no = String(h[D.no]);
    lines = lines.filter(function (x) { return x && (x.ItemCode || x.ItemName); })
      .sort(function (a, b) { return num(a.SerialNumber) - num(b.SerialNumber); });
    var lineTotal = function (x) { return num(x.NetAmount) || num(x.GrandAmount) || num(x.Amount); };
    var net = D.transfer ? (num(h.GrandAmount) || lines.reduce(function (s, x) { return s + lineTotal(x); }, 0)) : num(h.NetAmount);

    var top = el('div', 'card');
    add(top, add(el('div', 'row'), add(el('div', 'grow clip'), ltr(no, 'pill')), add(el('div', 'amt'), ltr(money(net)))));
    if (D.cat && (h.TaxCategoryCode === '1' || h.TaxCategoryCode === '2' || h.TaxCategoryCode === 1 || h.TaxCategoryCode === 2)) {
      top.appendChild(el('div', 'muted small', String(h.TaxCategoryCode) === '1' ? L('فاتورة ضريبية', 'Tax invoice') : L('فاتورة مبسطة', 'Simplified invoice')));
    }
    kv(top, L('التاريخ', 'Date'), dateOf(h[D.date]), true);
    if (kind === 'sq') kv(top, L('صالح حتى', 'Valid until'), dateOf(h.QuotationDateValidUpto), true);
    if (D.who) {
      var name = String(h[D.who] || '').trim();
      if (name && D.who === 'CustomerName' && h.CustomerCode) {
        var a = el('a', null, name);
        a.href = 'javascript:void 0';
        a.addEventListener('click', function () { custSheet({ CustomerCode: h.CustomerCode, CustomerName: name }); });
        kv(top, L('العميل', 'Customer'), a);
      } else kv(top, D.who === 'SupplierName' ? L('المورد', 'Supplier') : L('العميل', 'Customer'), name);
      kv(top, L('الرقم الضريبي', 'VAT number'), h.BuyerVATNumber || h.CustomerVAT || h.VATNumber, true);
      if (D.who === 'CustomerName') kv(top, h.BuyerIDText || L('السجل التجاري / الهوية', 'CR / ID'), h.BuyerIDValue, true);
      if (h.Phone1) { var ph = el('a'); ph.href = 'tel:' + String(h.Phone1).replace(/[^\d+]/g, ''); ph.appendChild(ltr(String(h.Phone1))); kv(top, L('الجوال', 'Phone'), ph); }
    }
    if (D.transfer) { kv(top, L('من', 'From'), h.WarehouseNameFrom); kv(top, L('إلى', 'To'), h.WarehouseNameTo); }
    else kv(top, L('الفرع', 'Branch'), h.WarehouseName);
    kv(top, L('البائع', 'Salesman'), h.SalesmanName);
    var pay = D.pay && D.pay[h.PaymentType];
    if (pay) kv(top, L('طريقة الدفع', 'Payment'), L(pay[0], pay[1]));
    if (D.ref && h[D.ref]) {
      var ra = el('a');
      ra.href = 'javascript:void 0';
      ra.appendChild(ltr(String(h[D.ref])));
      ra.addEventListener('click', function () { go('doc/' + D.refKind + '/' + encodeURIComponent(String(h[D.ref]))); });
      kv(top, L('الفاتورة الأصلية', 'Original invoice'), ra);
    }
    kv(top, L('رقم المرجع', 'Reference'), h.ReferenceNumber, true);
    kv(top, L('ملاحظات', 'Notes'), h.Instructions);
    kv(top, L('أعدّه', 'Prepared by'), String(h.PreparedBy || '').replace(/\s+/g, ' ').trim());
    add(box, top);

    add(box, el('h2', null, L('الأصناف', 'Items') + ' (' + lines.length + ')'));
    var lc = el('div', 'card lines');
    if (!lines.length) lc.appendChild(el('div', 'muted small', L('لا توجد أصناف', 'No items')));
    lines.forEach(function (x) {
      var unit = String(x.UnitName || '').trim();
      var sub = add(el('div', 'row muted small'), ltr(String(x.ItemCode || '')), el('span', 'grow'),
        add(el('span'), ltr(qty(x.Quantity)), document.createTextNode(' '), unit ? el('span', null, unit) : null, document.createTextNode(' × '), ltr(money(x.Price))));
      var extra = [];
      if (num(x.DiscountAmount)) extra.push(L('خصم ', 'Discount ') + money(x.DiscountAmount));
      if (num(x.Tax1Amount)) extra.push(L('ضريبة ', 'VAT ') + money(x.Tax1Amount));
      add(lc, add(el('div', 'line'),
        add(el('div', 'row'), el('div', 'grow', String(x.ItemName || x.ItemCode || '').trim()), add(el('div', 'amt'), ltr(money(lineTotal(x))))),
        sub, extra.length ? el('div', 'muted small', extra.join(' · ')) : null));
    });
    add(box, lc);

    var tc = el('div', 'card');
    if (D.transfer) {
      kv(tc, L('عدد الأصناف', 'Items'), qty(h.TotalItems || h.NoOfItems || lines.length), true);
      kv(tc, L('الكمية', 'Quantity'), qty(h.TotalQuantity), true);
      kv(tc, L('القيمة', 'Value'), money(net), true);
    } else {
      var before = lines.reduce(function (s, x) { return s + (num(x.ItemAmountBeforeDiscount) || num(x.Amount)); }, 0);
      var disc = num(h.ItemDiscountTotal) + num(h.GlobalDiscountAmount);
      var vat = num(h.ItemTax1Total) + num(h.GlobalTax1Amount);
      var noVat = num(h.AmountBeforeTax) || lines.reduce(function (s, x) { return s + (num(x.ItemAmountBeforeTax) || num(x.Amount)); }, 0);
      if (disc) { kv(tc, L('المجموع قبل الخصم', 'Before discount'), money(before), true); kv(tc, L('الخصم', 'Discount'), money(disc), true); }
      kv(tc, L('قبل الضريبة', 'Before VAT'), money(noVat), true);
      kv(tc, L('الضريبة', 'VAT'), money(vat), true);
      kv(tc, L('الصافي', 'Net'), add(el('b'), ltr(money(net))));
      if (num(h.RoundOffDifference) && num(h.RoundOffAmount)) kv(tc, L('بعد التقريب', 'After rounding'), money(h.RoundOffAmount), true);
      if (num(h.AdvanceAmount)) kv(tc, L('المبلغ المقدم', 'Paid in advance'), money(h.AdvanceAmount), true);
    }
    add(box, el('h2', null, L('الإجمالي', 'Totals')), tc);

    var btn = function (cls, text, fn) { var b = el('button', 'btn ' + cls, text); b.addEventListener('click', fn); box.appendChild(b); };
    if (D.print) printRow(box, kind, no);
    if (kind === 'sq' && can('salesquotationpage') && can('salesinvoicepage') && lines.length) btn('', L('تحويل إلى فاتورة مبيعات', 'Turn into a sales invoice'), function () { quoteToInvoice(h, lines); });
    if (D.ret && feat(kind === 'si' ? 'sr' : 'pr')) btn('ghost', L('عمل مرتجع', 'Make a return'), function () { go('new/' + (kind === 'si' ? 'sr' : 'pr') + '/' + encodeURIComponent(no)); });
    if (D.open && !IOS) btn('ghost', L('تعديل في SMACC', 'Edit in SMACC'), function () { smacc(D.url + '#zod-open=' + encodeURIComponent(no)); });
  }
  /* A quotation → a new sales invoice in the app: customer, branch, salesperson, invoice type and the items with
     the quotation's quantities, prices and discounts. It then goes through the usual review and SMACC's own Save
     (the sales invoice path), so a seller's stock limit applies. The invoice is NOT linked to the quotation inside
     SMACC (SMACC's own "from a quotation" step was never recorded); its notes say which quotation it came from. */
  function quoteToInvoice(h, lines) {
    var no = String(h.QuotationNumber || '').trim(), cur = loadDraft('si');
    function make() {
      toast(L('جارٍ التجهيز…', 'Getting it ready…'), 1500);
      var safe = function (p) { return p.then(null, function () { return []; }); };
      Promise.all([safe(codeList('INV_WarehouseNames', '0')), safe(codeList('INV_SalesmanNames', ''))]).then(function (r) {
        var byName = function (a, n) { n = String(n || '').trim(); return n ? (a || []).filter(function (x) { return x.name === n; })[0] || null : null; };
        var last = lastOf('si'), whName = String(h.WarehouseName || '').trim();
        var wh = String(h.WarehouseCode || '').trim() || (byName(r[0], whName) || {}).code || '';
        var sm = String(h.SalesmanCode || '').trim() || (byName(r[1], h.SalesmanName) || {}).code || '';
        var code = String(h.CustomerCode || '').trim(), cat = String(h.TaxCategoryCode == null ? '' : h.TaxCategoryCode);
        var dr = {
          kind: 'si', lines: [], sm: sm || last.sm || '', wh: wh || last.wh || '', whName: wh ? whName : last.whName || '', to: '', pay: last.pay || '1',
          cat: cat === '1' || cat === '2' ? cat : '', notes: 'عرض سعر رقم ' + no, ref: '', fromQuote: no,
          cust: code && code !== '2' ? { code: code, name: String(h.CustomerName || '').trim(), vat: String(h.BuyerVATNumber || h.CustomerVAT || h.VATNumber || '').trim() } : { code: '2', name: 'نقدي', vat: '' }
        };
        lines.forEach(function (x) {
          var c = String(x.ItemCode || '').trim(), n = num(x.Quantity);
          if (!c || !(n > 0)) return;
          dr.lines.push({ code: c, name: String(x.ItemName || c).trim(), qty: n, listPrice: num(x.Price), price: num(x.Price), disc: num(x.DiscountAmount), stock: null, cost: null, qunit: String(x.UnitName || '').trim() });
        });
        if (!dr.lines.length) { toast(L('لا توجد أصناف في عرض السعر', 'The quotation has no items')); return; }
        saveDraft(dr);
        go('new/si');
      });
    }
    if (!(cur && Array.isArray(cur.lines) && cur.lines.length)) { make(); return; }
    openSheet(function (p) {   // an invoice being made in the app is not thrown away without asking
      add(p, el('h3', null, L('فاتورة لم تكتمل', 'An unfinished invoice')),
        note('warn', L('في التطبيق فاتورة مبيعات لم تُحفظ (', 'The app has a sales invoice not saved yet (') + cur.lines.length + L(' صنف). التحويل يستبدلها بعرض السعر.', ' items). Turning the quotation into an invoice replaces it.')),
        btnOf('', L('استبدالها بعرض السعر', 'Replace it with the quotation'), function () { closeSheet(); make(); }),
        btnOf('ghost', L('فتح الفاتورة الحالية', 'Open the current invoice'), function () { closeSheet(); go('new/si'); }));
    });
  }
  /* Print and Share PDF: the phone loads SMACC's own print of the document in a page the user never sees, then
     opens Android's print screen (Print) or makes the PDF itself and opens Android's share list (Share PDF:
     WhatsApp, email…). It reports back through __printState. The quotation's print is SMACC's report 403001
     (SalesQuotationPage: printPath 'PrintReport.aspx', printPageID '403001'; record_number =
     btoa(encodeURIComponent(number)), as SMACC's toolbar TTB.js builds it; checked 01/12/2026). */
  var printBusy = 0, printBtn = null;
  function canSharePdf() { try { return !!(APP && typeof APP.sharePdf === 'function'); } catch (e) { return false; } }
  function printRow(box, kind, no) {
    var D = DOCS[kind];
    var pr = el('button', 'btn', L('طباعة', 'Print'));
    pr.addEventListener('click', function () { printDoc(D.print, no, '', pr); });
    if (!canSharePdf()) { pr.textContent = L('طباعة / PDF', 'Print / PDF'); box.appendChild(pr); return; }
    var sh = el('button', 'btn', L('مشاركة PDF', 'Share PDF'));
    sh.addEventListener('click', function () { printDoc(D.print, no, D.one[0] + ' ' + no, sh); });
    add(box, add(el('div', 'row2'), pr, sh));
  }
  function printDone() {
    printBusy = 0;
    if (printBtn) { printBtn.disabled = false; printBtn.classList.remove('wait'); if (printBtn.__text) printBtn.textContent = printBtn.__text; }
    printBtn = null;
  }
  window.__printState = function (st) {
    printDone();
    if (st === 'ready') toast(L('اختر الطابعة أو «حفظ كـ PDF»', 'Pick a printer or "Save as PDF"'));
    else if (st === 'pdf' || st === 'tab') { /* Android's share list is open; iPhone: the print is in its own tab */ }
    else if (st === 'pdfprint') toast(L('تعذر إنشاء الملف مباشرة: اختر «حفظ كـ PDF» ثم شاركه', 'Could not make the file directly: pick "Save as PDF", then share it'), 6000);
    else if (st === 'login') { toast(L('انتهت الجلسة، سجّل الدخول ثم حاول مرة أخرى', 'Signed out: sign in, then try again'), 5000); showLogin(); }
    else toast(L('لم تجهز الطباعة من SMACC، حاول مرة أخرى', 'SMACC did not finish the print, try again'), 5000);
  };
  function printDoc(pageId, no, pdfName, btn) {   // pdfName: share the PDF (file name) instead of printing
    var path = '/Inventory/PrintReport.aspx?page_id=' + pageId + '&record_number=' + encodeURIComponent(btoa(encodeURIComponent(no)));
    if (APP && typeof APP.printPage === 'function') {
      if (printBusy && Date.now() - printBusy < 120000) { toast(L('جارٍ التجهيز… انتظر قليلاً', 'Still getting it ready… a moment'), 3000); return; }
      try {
        if (pdfName) APP.sharePdf(path, pdfName); else APP.printPage(path);
        var my = printBusy = Date.now();
        setTimeout(function () { if (printBusy === my) printDone(); }, 125000);   // no answer from the phone: the button works again
        if (btn) { printBtn = btn; btn.__text = btn.textContent; btn.textContent = L('جارٍ التجهيز…', 'Getting it ready…'); btn.disabled = true; btn.classList.add('wait'); }
        return;
      } catch (e) { /* older app: SMACC's page */ }
    }
    smacc(path);
  }

  /* ---------- items: price, cost, stock ---------- */
  function screenItems(alive) {
    setBar(L('الأصناف والأسعار', 'Items & prices'), true);
    var wh = S.wh || lockFor('si').wh || '';
    var inp = el('input'), list = el('div'), hint = L('اكتب اسم الصنف أو رمزه، أو امسح الباركود', 'Type an item name or code, or scan the barcode'), info = el('div', 'center small', hint);
    inp.type = 'search'; inp.placeholder = L('اسم الصنف أو الرمز أو الباركود', 'Item name, code or barcode'); inp.setAttribute('enterkeyhint', 'search');
    var run = 0, tm = 0;
    // a scanned barcode SMACC does not know: the next item opened gets it and is linked by itself
    var pend = '', pendBox = el('div'), bcLine = el('button', 'linkish small');
    bcLine.type = 'button';
    bcLine.addEventListener('click', function () { bcListSheet(null); });
    function setPend(t) {
      pend = t || '';
      pendBox.textContent = '';
      if (!pend) return;
      add(pendBox, add(el('div', 'note warn'), document.createTextNode(L('الباركود ', 'Barcode ')), ltr(pend),
        document.createTextNode(L(' غير موجود على أي صنف. اكتب اسم الصنف واختره لربط هذا الباركود به.', ' is not on any item. Type the item\'s name and pick it: the barcode is linked to it by itself.'))),
        btnOf('ghost', L('إلغاء الربط', 'Cancel linking'), function () { setPend(''); inp.focus(); }));
    }
    function drawBcLine() {   // links waiting, not saved, or saved in the last 12 hours
      var a = BCQ.filter(function (x) { return x.st !== 'ok' || x.at > Date.now() - 12 * 3600000; });
      bcLine.style.display = a.length ? '' : 'none';
      if (!a.length) return;
      bcLine.textContent = bcParts(a);
    }
    drawBcLine();
    bcWatch(drawBcLine, alive);
    if (canLink()) bcRun();   // links left from before
    function openIt(it) { var lk = pend; setPend(''); itemSheet(it, lk); }
    add(view, add(el('div', 'search row'), inp, canScan() ? scanBtn(function (code) { if (code && alive()) { inp.value = latin(code).trim(); search(inp.value, true, true); } }) : null), bcLine, pendBox, list, info);
    function search(t, exact, cam) {
      var my = ++run, its = exact ? bcItems(bcKey(t)) : [];
      if (its.length === 1) { list.textContent = ''; info.textContent = ''; openIt(its[0]); return; }   // linked here, maybe not in SMACC yet
      if (its.length) { list.textContent = ''; info.textContent = ''; list.appendChild(bcTwo(its, openIt)); return; }
      list.textContent = ''; info.textContent = '';
      list.appendChild(spinner());
      itemSearch(t, wh).then(function (rows) {
        if (!alive() || my !== run) return;
        list.textContent = '';
        if (exact) {
          var up = t.toUpperCase(), hit = rows.filter(function (r) { return r.code.toUpperCase() === up; })[0] || (rows.length === 1 ? rows[0] : null);
          if (hit) rows = [hit];
        }
        // an unknown barcode (from the camera, or 8-14 digits from a barcode reader): link it to the item picked next
        if (!rows.length && exact && canLink() && feat('bc') && bcValid(bcKey(t)) && (cam || /^\d{8,14}$/.test(bcKey(t)))) { setPend(bcKey(t)); inp.value = ''; buzz(250); inp.focus(); return; }
        if (!rows.length) { info.textContent = L('لا توجد أصناف', 'No items found'); return; }
        var shown = rows.slice(0, 60), cards = shown.map(function (it) {
          var c = itemRow(it, wh);
          c.addEventListener('click', function () { openIt(it); });
          list.appendChild(c);
          return c;
        });
        fillCosts(shown, cards, function () { return alive() && my === run; });
        if (exact && shown.length === 1) openIt(shown[0]);
        if (rows.length > 60) info.textContent = L('أول 60 صنف، اكتب أكثر للتحديد', 'First 60 items; type more to narrow down');
        if (!wh) info.textContent = (info.textContent ? info.textContent + ' · ' : '') + L('اختر فرعاً في الإعدادات ليظهر مخزونه هنا', 'Pick a branch in Settings to see its stock here');
      }).catch(function (e) { if (!alive() || my !== run) return; if (e && e.auth) showLogin(); else { list.textContent = ''; info.textContent = L('تعذر البحث', 'Search failed'); } });
    }
    inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); clearTimeout(tm); var t = latin(inp.value).trim(); if (t) search(t, true); } });
    inp.addEventListener('input', function () {
      clearTimeout(tm);
      var t = latin(inp.value).trim();
      if (t.length < 2) { run++; list.textContent = ''; info.textContent = hint; return; }
      tm = setTimeout(function () { search(t, false); }, 350);
    });
    setTimeout(function () { inp.focus(); }, 100);
  }
  function itemSheet(it, link) {   // link: a scanned barcode SMACC did not know, offered for this item
    openSheet(function (p) {
      add(p, itemTitle(it), add(el('div', 'muted small'), ltr(it.code)));
      var c = el('div', 'card'), st = el('div', 'card'), bcWrap = el('div');
      c.appendChild(spinner());
      if (link && canLink() && feat('bc')) add(p, linkTop(it, link, ''), bcWrap);   // the barcode first: that is what the user came for
      picBox(p, it);
      var hideSt = countOpen();   // blind stock count going on: no stock
      add(p, c, el('h2', null, L('المخزون في كل فرع', 'Stock in each branch')), st);
      if (hideSt) st.textContent = L('المخزون مخفي أثناء الجرد', 'Stock is hidden during the stock count');
      if (!link) p.appendChild(bcWrap);
      barcodeBox(bcWrap, it, '').onOther = function (o) { itemSheet(o); };
      var code = "'" + q(it.code) + "'";
      ws('SelectItemCardUnitString', "{ 'itemCode' : " + code + ",'unitType' : '1' }").then(function (o) {
        var u = table(o)[0] || {};
        c.textContent = '';
        var prices = String(u.PriceChannelDetails || '').split(';').map(function (x) { return x.split('|'); }).filter(function (a) { return a.length >= 3; });
        var retail = it.price;
        prices.forEach(function (a) { if (a[0] === '1') retail = Number(a[2]); });
        kv(c, L('الوحدة', 'Unit'), u.UnitName);
        prices.forEach(function (a) { kv(c, a[1], money(a[2]), true); });
        if (!prices.length) kv(c, L('السعر', 'Price'), money(it.price), true);
        kv(c, L('سعر التجزئة مع الضريبة 15%', 'Retail with 15% VAT'), money(retail * 1.15), true);
        var cost = Number(u.AverageCost) || Number(u.CostPrice) || 0;
        if (costOk()) {
          kv(c, L('التكلفة', 'Cost'), money(cost), true);
          if (cost && retail < cost) c.appendChild(el('div', 'pill bad', L('السعر أقل من التكلفة', 'Price is below cost')));
        }
      }).catch(function () { c.textContent = L('تعذر تحميل السعر', 'Could not load the price'); }).then(function () {
        return hideSt ? null : ws('SelectItemCardCurrentStockInAllWarehouses', "{ 'itemCode' : " + code + "}");
      }).then(function (rows) {
        if (hideSt) return;
        st.textContent = '';
        var total = 0;
        (Array.isArray(rows) ? rows : table(rows)).forEach(function (r) {
          var n = Number(r.CurrentQuantity) || 0;
          total += n;
          kv(st, String(r.WarehouseName || r.WarehouseCode || ''), add(el('span', 'pill ' + (n > 0 ? 'ok' : n < 0 ? 'bad' : 'zero')), ltr(qty(n))));
        });
        kv(st, L('المجموع', 'Total'), qty(total), true);
      }).catch(function () { st.textContent = L('تعذر تحميل المخزون', 'Could not load stock'); });
    });
  }

  /* ---------- customers: search by name, code, mobile, VAT number and CR ----------
     SMACC's own customer list searches 'Name', 'CustomerCode', 'Phone1' and 'VATNumber' (the options of its
     search box; "contains", about 0.2 s; checked 23/11/2026). The CR number and the second mobile have no
     search in SMACC, so the app also keeps a light copy of the list on this phone (code, name, mobiles, VAT,
     CR, stopped: about 1 MB for 14,500 customers), fetched 500 at a time while the app is idle, all again
     once a week; new customers (the end of SMACC's list, which is in code order) every time the app opens.
     Most CR numbers are in the customer's ZATCA "other buyer ID", which SMACC's list does not carry: those
     are learnt from every customer record the app opens. Ported from the PC add-on (cust.js). */
  var CUST = '/Inventory/CustomersPage.aspx', CIDX_KEY = 'zodapp|cidx', CBM_KEY = 'zodapp|cbm';
  var CX = null, CBM = null, cxBusy = false, tailAt = 0;
  var userAt = Date.now();
  ['touchstart', 'touchmove', 'touchend', 'scroll', 'input', 'keydown'].forEach(function (t) { document.addEventListener(t, function () { userAt = Date.now(); }, { capture: true, passive: true }); });
  // background work only after 6 s without a touch (2.5 s before build 12: it started while people were still reading and tapping)
  // and none at all on the stock count screens (build 16, owner: "it lags sometimes make sure its smooth when
  // counting"): the customer copy, CR cards and the invoice page warm-up made the next scan wait for SMACC
  function idle() { return !document.hidden && Date.now() - userAt > 6000 && !(mk && mk.F.saving) && !document.body.classList.contains('login') && !counting(); }
  function counting() { var r = route(); return r[0] === 'inv' || (r[0] === 'new' && r[1] === 'sa'); }
  function digitsOf(s) { return latin(s).replace(/\D/g, ''); }
  function junk(d) { var seen = {}, n = 0; for (var i = 0; i < d.length; i++) if (!seen[d[i]]) { seen[d[i]] = 1; n++; } return n <= 2; }
  /* SMACC keeps mobiles as "966-0501234567": the same mobile is 0501234567, 501234567 or 00966501234567 */
  function phoneKey(s) {
    var d = digitsOf(s).replace(/^00/, '');
    if (d.indexOf('966') === 0 && d.length > 9) d = d.slice(3);
    d = d.replace(/^0+/, '');
    return d.length >= 7 && !junk(d) ? d : '';
  }
  function normName(s) {
    return latin(s).toLowerCase()
      .replace(/[ً-ٰـ]/g, '')
      .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
      .replace(/[^0-9a-zء-يکگی]+/g, ' ')
      .trim();
  }
  function showPhone(s) { return String(s || '').trim().replace(/^\+?966-/, ''); }
  function cxClean(v) { return String(v == null ? '' : v).replace(/[\x1e\x1f\r\n\t]+/g, ' ').trim(); }
  function cxCompact(r) {
    return [cxClean(r.CustomerCode), cxClean(r.CustomerName), cxClean(r.Phone1), cxClean(r.Phone2), cxClean(r.VATNumber),
      cxClean(r.CCRNumber), r.StopDealing === true || String(r.StopDealing).toLowerCase() === 'true' ? '1' : ''];
  }
  function cxRow(f) {
    var r = { c: f[0], n: f[1] || '', p1: f[2] || '', p2: f[3] || '', v: f[4] || '', r: f[5] || '', s: f[6] === '1' };
    var b = CBM && CBM[r.c];
    r.bt = b ? b[0] : ''; r.b = b ? b[1] : '';
    r.nn = normName(r.n);
    r.pd = digitsOf(r.p1) + ' ' + digitsOf(r.p2);
    r.k1 = phoneKey(r.p1); r.k2 = phoneKey(r.p2);
    r.vd = digitsOf(r.v);
    r.rd = digitsOf(r.r) + ' ' + digitsOf(r.b);
    r.nd = (latin(r.n).match(/\d{7,}/g) || []).join(' ');   // a mobile written in the name
    return r;
  }
  /* Making the kept copy ready (about 14,500 customers) takes the phone half a second or more. cxWarm does it a
     little at a time between frames, so the screen never stops for it; cxLoad finishes it at once only when a
     search needs it before that. */
  var cxPend = null;   // { l: lines of the kept copy, i: how many are rows already }
  function cxRead() {   // the kept copy read (not yet made into rows); false = none yet
    if (!CBM) { try { CBM = JSON.parse(localStorage.getItem(CBM_KEY) || '{}') || {}; } catch (e) { CBM = {}; } }
    if (CX) return true;
    var st = null;
    try { st = JSON.parse(localStorage.getItem(CIDX_KEY) || 'null'); } catch (e) { st = null; }
    if (!st || st.v !== 1) return false;
    CX = { t: st.t || 0, total: st.total || 0, done: !!st.done, page: st.page || 0, size: st.size || 500, rows: [], at: {} };
    cxPend = { l: String(st.data || '').split('\x1e'), i: 0 };
    return true;
  }
  function cxRows(P, n) {   // the next n lines of the kept copy into rows
    var end = Math.min(P.l.length, P.i + n);
    cxPut(P.l.slice(P.i, end).filter(Boolean).map(function (l) { return l.split('\x1f'); }));
    P.i = end;
    if (P.i >= P.l.length && cxPend === P) cxPend = null;
  }
  function cxLoad() {   // the copy kept on this phone (null = none yet)
    if (!cxRead()) return null;
    if (cxPend) cxRows(cxPend, cxPend.l.length);
    return CX;
  }
  var cxWarming = false;
  function cxWarm() {
    if (cxWarming || !cxRead() || !cxPend) return;
    cxWarming = true;
    var ric = window.requestIdleCallback || function (fn) { return setTimeout(function () { fn({ timeRemaining: function () { return 8; } }); }, 30); };
    (function step(dl) {
      var P = cxPend;
      if (P) {
        var end = Date.now() + Math.max(3, Math.min(10, dl.timeRemaining()));
        while (cxPend === P && Date.now() < end) cxRows(P, 150);
      }
      if (cxPend) ric(step, { timeout: 2000 }); else cxWarming = false;
    })({ timeRemaining: function () { return 6; } });
  }
  function cxPut(list) {
    list.forEach(function (f) {
      if (!f[0]) return;
      var r = cxRow(f);
      if (CX.at[f[0]] !== undefined) CX.rows[CX.at[f[0]]] = r; else { CX.at[f[0]] = CX.rows.length; CX.rows.push(r); }
    });
  }
  /* Writing the kept copy (about 1 MB) stops the screen for a moment: it is written a few seconds later, while
     nobody touches the screen, and at once when the app goes behind another one. */
  var cxSaveT = 0, cxDirty = false, cbmDirty = false;
  function cxSave() { if (CX) { cxDirty = true; cxSaveLater(5000); } }
  function crKeep() { if (CBM) { cbmDirty = true; cxSaveLater(5000); } }
  function cxSaveLater(ms) { if (!cxSaveT) cxSaveT = setTimeout(function () { cxSaveT = 0; cxFlush(false); }, ms); }
  function cxFlush(now) {
    if (!now && !document.hidden && Date.now() - userAt < 4000) { cxSaveLater(4000); return; }
    clearTimeout(cxSaveT); cxSaveT = 0;
    if (cbmDirty && CBM) { cbmDirty = false; try { localStorage.setItem(CBM_KEY, JSON.stringify(CBM)); } catch (x) { /* ignore */ } }
    if (cxDirty && CX && !cxPend) {
      cxDirty = false;
      var data = CX.rows.map(function (r) { return [r.c, r.n, r.p1, r.p2, r.v, r.r, r.s ? '1' : ''].join('\x1f'); }).join('\x1e');
      try { localStorage.setItem(CIDX_KEY, JSON.stringify({ v: 1, t: CX.t, total: CX.total, done: CX.done, page: CX.page, size: CX.size, data: data })); } catch (e) { /* phone storage full: kept for this run */ }
    }
  }
  /* a customer record SMACC sent (CustomersPage LoadRec): its ZATCA buyer ID (most CR numbers are there) and
     its name / mobiles / VAT if they changed */
  function cxLearn(rec) {
    var code = cxClean(rec && rec.CustomerCode);
    if (!code) return;
    cxRead();   // not cxLoad: opening a customer must not wait for the whole copy to be made ready
    var t = String(rec.OtherBuyerID == null ? '' : rec.OtherBuyerID).trim().toUpperCase(), v = cxClean(rec.BuyerIDValue);
    var e = !t || t === '0' || !v ? ['', ''] : [t, v];   // ['', ''] = card read, no buyer ID
    if (JSON.stringify(CBM[code] || null) !== JSON.stringify(e)) { CBM[code] = e; crKeep(); }
    if (CX && !cxPend) { cxPut([cxCompact(rec)]); cxSave(); }
  }
  /* CR numbers: SMACC's list has them for very few customers; most are only on the customer's card (LoadRec:
     OtherBuyerID 'CRN' + BuyerIDValue). While the app is idle, the cards of customers with a VAT number are read
     one at a time, slowly (as the PC add-on does), and kept on the phone. */
  var crT = 0, crBusy = false, crFail = 0, crN = 0;
  function crLater(ms) { clearTimeout(crT); crT = setTimeout(crStep, ms); }
  function crNext(c) { for (var i = 0; i < c.rows.length; i++) { var r = c.rows[i]; if (r.v && !CBM[r.c]) return r; } return null; }
  function crCount() {   // [read, to read] of the customers with a VAT number
    var c = cxLoad(); if (!c) return [0, 0];
    var a = 0, b = 0;
    c.rows.forEach(function (r) { if (r.v) { b++; if (CBM[r.c]) a++; } });
    return [a, b];
  }
  function crStep() {
    crT = 0;
    if (crBusy || document.body.classList.contains('login')) return;
    if (cxPend) { cxWarm(); crLater(3000); return; }   // the kept copy is being made ready
    var c = cxLoad();
    if (!c || !c.done) { crLater(60000); return; }
    if (!idle() || cxBusy) { crLater(4000); return; }
    var r = crNext(c);
    if (!r) { crKeep(); return; }   // all read
    crBusy = true;
    post(CUST + '/LoadRec', "{ 'key' : '" + q(r.c) + "'}", true).then(function (o) {
      crBusy = false; crFail = 0;
      o = (Array.isArray(o) ? o[0] : o) || {};
      var t = String(o.OtherBuyerID == null ? '' : o.OtherBuyerID).trim().toUpperCase(), v = cxClean(o.BuyerIDValue);
      var e = cxClean(o.CustomerCode) !== r.c || !t || t === '0' || !v ? ['', ''] : [t, v];
      CBM[r.c] = e;
      r.bt = e[0]; r.b = e[1]; r.rd = digitsOf(r.r) + ' ' + digitsOf(r.b);
      if (++crN % 25 === 0) crKeep();
      crLater(Date.now() - userAt > 30000 ? 400 : 1500);   // fast only when the app has been left alone
    }, function (e) {
      crBusy = false;
      crKeep();
      if (e && e.auth) return;
      crLater(Math.min(600000, 30000 * ++crFail));
    });
  }
  document.addEventListener('visibilitychange', function () { if (document.hidden) cxFlush(true); });
  var cxT = 0;
  function cxLater(ms) { clearTimeout(cxT); cxT = setTimeout(function () { cxT = 0; cxStep(); }, ms); }
  function cxStep() {   // one page of SMACC's customer list, while the app is idle
    if (cxBusy || document.body.classList.contains('login')) return;
    if (cxPend) { cxWarm(); cxLater(3000); return; }   // the kept copy is being made ready
    var c = cxLoad();
    if (!c) c = CX = { t: 0, total: 0, done: false, page: 0, size: 200, rows: [], at: {} };
    if (c.done && Date.now() - c.t > 7 * 864e5) { c.done = false; c.page = 0; }   // weekly: all again (the old copy is used meanwhile)
    if (c.done) { cxTail(false); return; }
    if (!idle()) { cxLater(3000); return; }
    if (!c.page) c.size = 200;   // a new run: 200 a call (500 held SMACC for seconds; a tap had to wait for it)
    cxBusy = true;
    var p = c.page + 1;
    listCall(CUST, '0', '', c.size, p, true).then(function (x) {
      cxBusy = false;
      c.total = x.total;
      cxPut(x.rows.map(cxCompact));
      c.page = p;
      if (!x.rows.length || p >= Math.ceil(x.total / c.size)) { c.done = true; c.t = Date.now(); }
      cxSave();
      if (!c.done) cxLater(1500); else if (!crT && !crBusy) crLater(5000);
    }, function (e) { cxBusy = false; if (!(e && e.auth)) cxLater(60000); });
  }
  function cxTail(force) {   // new customers: the end of SMACC's list
    if (!CX || !CX.done || cxBusy) return Promise.resolve();
    if (!force && Date.now() - tailAt < 60000) return Promise.resolve();
    tailAt = Date.now();
    cxBusy = true;
    return listCall(CUST, '0', '', 1, 1, true).then(function (r) {
      if (r.total <= CX.total) { CX.total = r.total; return null; }
      var size = 100, from = Math.floor(CX.total / size) + 1, to = Math.ceil(r.total / size);
      if (to - from > 10) { CX.done = false; CX.page = 0; return null; }
      var p = from;
      return (function next() {
        if (p > to) { CX.total = r.total; cxSave(); return null; }
        return listCall(CUST, '0', '', size, p++, true).then(function (x) { cxPut(x.rows.map(cxCompact)); return next(); });
      })();
    }).catch(function () { /* next time */ }).then(function () { cxBusy = false; });
  }
  function custOfRow(r) { return { code: r.c, name: r.n, p1: r.p1, p2: r.p2, vat: r.v, cr: r.r || (r.bt === 'CRN' ? r.b : ''), id: r.b && r.bt !== 'CRN' ? r.b : '', stop: r.s }; }
  function custOf(x) {   // a row of SMACC's customer list as the app shows it
    var code = cxClean(x.CustomerCode), b = CBM && CBM[code];
    return { code: code, name: cxClean(x.CustomerName), p1: cxClean(x.Phone1), p2: cxClean(x.Phone2), vat: cxClean(x.VATNumber),
      cr: cxClean(x.CCRNumber) || (b && b[0] === 'CRN' ? b[1] : ''), id: b && b[0] !== 'CRN' ? b[1] : '',
      stop: x.StopDealing === true || String(x.StopDealing).toLowerCase() === 'true' };
  }
  /* digits: code, mobile, VAT, CR; anything else: the name (every word typed, in any order, أ/ا ة/ه ى/ي alike) */
  function cxSearch(term, max) {
    var c = cxLoad();
    if (!c || !c.rows.length) return null;
    var raw = latin(term).trim(), dq = raw.replace(/[\s\-+().\/]/g, ''), found = [], rows = c.rows;
    var put = function (i, rank, hit) { found.push({ i: i, rank: rank, hit: hit }); };
    if (/^\d+$/.test(dq)) {
      var qk = dq.length >= 9 ? phoneKey(dq) : '';
      for (var i = 0; i < rows.length; i++) {
        var r = rows[i];
        if (r.c === dq) put(i, 0, 'c');
        else if (qk && (r.k1 === qk || r.k2 === qk)) put(i, 1, 'p');
        else if (dq.length >= 5 && r.vd === dq) put(i, 1, 'v');
        else if (dq.length >= 5 && (' ' + r.rd + ' ').indexOf(' ' + dq + ' ') >= 0) put(i, 1, 'r');
        else if (dq.length <= 6 && r.c.indexOf(dq) >= 0) put(i, 2, 'c');
        else if (dq.length >= 4) {
          if (r.pd.indexOf(dq) >= 0 || (qk && (r.k1 + ' ' + r.k2).indexOf(qk) >= 0)) put(i, 3, 'p');
          else if (r.vd.indexOf(dq) >= 0) put(i, 4, 'v');
          else if (r.rd.indexOf(dq) >= 0) put(i, 4, 'r');
          else if (r.nd && (r.nd.indexOf(dq) >= 0 || (qk && r.nd.indexOf(qk) >= 0))) put(i, 3, 'n');
        }
      }
    } else {
      var toks = normName(raw).split(' ').filter(Boolean);
      if (!toks.length) return { items: [], total: 0 };
      var whole = toks.join(' ');
      for (var j = 0; j < rows.length; j++) {
        var nn = rows[j].nn, ok = true;
        for (var k = 0; k < toks.length && ok; k++) ok = nn.indexOf(toks[k]) >= 0;
        if (ok) put(j, nn === whole ? 0 : nn.indexOf(whole) === 0 ? 1 : (' ' + nn).indexOf(' ' + toks[0]) >= 0 ? 2 : 3, 'n');
      }
    }
    found.sort(function (a, b) { return a.rank - b.rank || (Number(rows[a.i].c) || 0) - (Number(rows[b.i].c) || 0); });
    return { total: found.length, items: found.slice(0, max || 30).map(function (f) { var o = custOfRow(rows[f.i]); o.hit = f.hit; return o; }) };
  }
  function custServer(term) {   // SMACC's own searches
    var raw = latin(term).trim(), dq = raw.replace(/[\s\-+().\/]/g, ''), field = 'Name', text = raw, hit = 'n';
    if (/^\d+$/.test(dq)) {
      if (dq.length <= 6) { field = 'CustomerCode'; text = dq; hit = 'c'; }
      else if (/^3\d{9,}$/.test(dq)) { field = 'VATNumber'; text = dq; hit = 'v'; }
      else { field = 'Phone1'; text = phoneKey(dq) || dq.replace(/^0+/, ''); hit = 'p'; }
    }
    return listCall(CUST, field, text, 30, 1).then(function (r) {
      return { total: r.total, items: r.rows.map(function (x) { var o = custOf(x); o.hit = hit; return o; }) };
    });
  }
  function findCustomers(term) {
    var local = cxSearch(term, 30);
    if (local && CX.done && local.total) return Promise.resolve(local);
    return custServer(term).then(function (s) {
      if (!local || !local.items.length) return s;
      var seen = {}, items = [];
      local.items.concat(s.items).forEach(function (x) { if (!seen[x.code]) { seen[x.code] = 1; items.push(x); } });
      return { total: Math.max(s.total, local.total, items.length), items: items };
    }, function (e) { if (local && local.items.length && !(e && e.auth)) return local; throw e; });
  }
  function custCard(x, onTap) {
    var c = el('button', 'card tap');
    c.style.cssText = 'display:block;width:100%;text-align:start';
    var meta = el('div', 'muted small cmeta');
    var bit = function (label, v, hit) { if (v) meta.appendChild(add(el('span', hit ? 'hit' : ''), document.createTextNode(label), ltr(v))); };
    bit(L('جوال ', 'Mobile '), [showPhone(x.p1), showPhone(x.p2)].filter(Boolean).join(' / '), x.hit === 'p');
    bit(L('ضريبي ', 'VAT '), x.vat, x.hit === 'v');
    bit(L('سجل ', 'CR '), x.cr, x.hit === 'r');
    if (x.id) bit(L('هوية ', 'ID '), x.id, x.hit === 'r');
    add(c, add(el('div', 'row'), el('div', 'grow', x.name), x.stop ? el('span', 'pill bad', L('موقوف', 'Stopped')) : null, ltr(x.code, 'pill')),
      meta.childNodes.length ? meta : null);
    c.addEventListener('click', onTap);
    return c;
  }
  /* the search box and its results (customers screen and the invoice's customer) */
  function custFinder(inp, list, info, onPick, isLive) {
    var run = 0, tm = 0;
    var hint = L('اكتب الاسم أو الجوال أو الرقم الضريبي أو السجل التجاري أو الرمز', 'Type a name, mobile, VAT number, CR or code');
    info.textContent = hint;
    function search(t) {
      var my = ++run;
      list.textContent = ''; info.textContent = '';
      list.appendChild(spinner());
      findCustomers(t).then(function (r) {
        if (!isLive() || my !== run) return;
        list.textContent = '';
        r.items.forEach(function (x) { list.appendChild(custCard(x, function () { onPick(x); })); });
        var dq = latin(t).replace(/[\s\-+().\/]/g, '');
        if (!r.items.length) info.textContent = L('لا يوجد عملاء', 'No customers found');
        else if (r.total > r.items.length) info.textContent = L('أول ', 'First ') + r.items.length + L(' من ', ' of ') + r.total;
        var crc = /^\d{10}$/.test(dq) && !/^0?5/.test(dq) && CX && CX.done ? crCount() : null;
        if (crc && !r.items.length && crc[0] < crc[1]) info.textContent += '\n' + L('أرقام السجل التجاري تُقرأ من بطاقات العملاء في SMACC أثناء فتح التطبيق: ', 'CR numbers are read from the customer cards in SMACC while the app is open: ') + Math.round(crc[0] / Math.max(1, crc[1]) * 100) + '%';
        if (/^\d{8,12}$/.test(dq) && (!CX || !CX.done)) {
          var pct = CX && CX.total ? Math.round(CX.rows.length / CX.total * 100) : 0;
          info.textContent = (info.textContent ? info.textContent + '\n' : '') + L('البحث بالسجل التجاري والجوال الثاني يكتمل بعد تحميل قائمة العملاء على الجوال (', 'Search by CR and second mobile is complete once the customer list is on the phone (') + pct + '%)';
        }
      }).catch(function (e) {
        if (!isLive() || my !== run) return;
        list.textContent = '';
        if (e && e.auth) { closeSheet(); showLogin(); } else info.textContent = L('تعذر البحث', 'Search failed');
      });
    }
    inp.addEventListener('input', function () {
      clearTimeout(tm);
      var t = latin(inp.value).trim();
      if (!t) { run++; list.textContent = ''; info.textContent = hint; return; }
      tm = setTimeout(function () { search(t); }, cxLoad() && CX.done ? 200 : 450);
    });
  }
  function screenCustomers(alive) {
    setBar(L('العملاء', 'Customers'), true, IC.addp, function () { newCustSheet({}, function (c) { custSheet(c); }); });
    var sbox = el('div', 'search'), inp = el('input'), list = el('div'), info = el('div', 'center small pre');
    inp.type = 'search'; inp.placeholder = L('الاسم، الجوال، الرقم الضريبي، السجل، الرمز', 'Name, mobile, VAT no., CR, code');
    var nb = el('button', 'btn ghost', '+ ' + L('عميل جديد', 'New customer'));
    nb.addEventListener('click', function () { newCustSheet({ text: inp.value }, function (c) { custSheet(c); }); });
    add(view, add(sbox, inp), list, info, nb);
    custFinder(inp, list, info, function (x) { custSheet(x); }, alive);
    setTimeout(function () { inp.focus(); }, 100);
  }
  function custSheet(x) {
    var code = String(x.code || x.CustomerCode || ''), name = String(x.name || x.CustomerName || '').trim();
    openSheet(function (p) {
      add(p, el('h3', null, name));
      var c = el('div', 'card');
      c.appendChild(spinner());
      add(p, c);
      var nb = el('button', 'btn', L('فاتورة جديدة لهذا العميل', 'New invoice for this customer'));
      nb.addEventListener('click', function () { closeSheet(); go('new/si/' + encodeURIComponent(code)); });
      if (feat('si')) add(p, nb);
      var hist = el('div');
      add(p, el('h2', null, L('المشتريات السابقة', 'Previous purchases')), hist);
      post(CUST + '/LoadRec', "{ 'key' : '" + q(code) + "'}").then(function (o) {
        o = (Array.isArray(o) ? o[0] : o) || {};
        cxLearn(o);
        c.textContent = '';
        kv(c, L('الرمز', 'Code'), o.CustomerCode || code, true);
        [o.Phone1, o.Phone2].forEach(function (ph) {
          if (!ph) return;
          var a = el('a'); a.href = 'tel:' + String(ph).replace(/[^\d+]/g, ''); a.appendChild(ltr(showPhone(ph)));
          kv(c, L('الجوال', 'Mobile'), a);
        });
        kv(c, L('الرقم الضريبي', 'VAT number'), o.VATNumber, true);
        kv(c, o.BuyerIDText || L('السجل التجاري / الهوية', 'CR / ID'), o.BuyerIDValue || o.CCRNumber, true);
        kv(c, L('الرصيد الحالي', 'Current balance'), money(o.CurrentBalance), true);
        if (Number(o.CreditLimit)) kv(c, L('حد الائتمان', 'Credit limit'), money(o.CreditLimit), true);
        if (Number(o.CreditDays)) kv(c, L('أيام الائتمان', 'Credit days'), o.CreditDays, true);
        kv(c, L('العنوان', 'Address'), [o.City, o.District, o.StreetName, o.BuildingNumber].filter(Boolean).join(' · '));
        kv(c, L('البائع', 'Salesman'), o.SalesmanName);
        if (o.StopDealing) c.appendChild(el('div', 'pill bad', L('موقوف التعامل', 'Dealing stopped')));
      }).catch(function (e) { if (e && e.auth) { closeSheet(); showLogin(); return; } c.textContent = L('تعذر تحميل بيانات العميل', 'Could not load the customer'); });
      custHistory(hist, code, name);
    });
  }
  /* a customer's invoices and returns: SMACC's lists search by customer name ("contains"), so the newest 100
     matches are read and only this customer's code is kept; then, on request, the items of the newest ten
     invoices (LoadInvoiceDetails, as SMACC's own invoice page loads them) */
  function custHistory(box, code, name) {
    if (code === '2' || !name) { box.appendChild(el('div', 'muted small', L('العميل النقدي ليس له سجل خاص', 'The cash customer has no history of its own'))); return; }
    box.appendChild(spinner());
    var partial = false;
    /* from the end of the list (newest) backwards, 50 at a time, until 30 of this customer's or 4 pages */
    var newest = function (url) {
      return listCall(url, 'CustomerName', name, 1, 1).then(function (f) {
        var pages = Math.ceil(f.total / 50), got = [], p = pages;
        if (!pages) return [];
        return (function next() {
          if (p < 1 || got.length >= 30) return got;
          if (pages - p >= 4) { partial = true; return got; }
          return listCall(url, 'CustomerName', name, 50, p--).then(function (a) {
            got = got.concat(a.rows.filter(function (r) { return String(r.CustomerCode || '').trim() === code; }).reverse());
            return next();
          });
        })();
      });
    };
    var inv = [];
    newest(DOCS.si.url).then(function (a) { inv = a; return newest(DOCS.sr.url); }).then(function (ret) {
      if (!box.isConnected) return;
      box.textContent = '';
      if (!inv.length && !ret.length) { box.appendChild(el('div', 'muted small', L('لا توجد فواتير حديثة لهذا العميل', 'No recent invoices for this customer'))); return; }
      var sum = inv.reduce(function (s, r) { return s + (Number(r.NetAmount) || 0); }, 0), rsum = ret.reduce(function (s, r) { return s + (Number(r.NetAmount) || Number(r.GrandAmount) || 0); }, 0);
      var tc = el('div', 'card');
      kv(tc, L('عدد الفواتير', 'Invoices'), qty(inv.length) + (partial || inv.length >= 30 ? '+' : ''), true);
      kv(tc, partial || inv.length >= 30 ? L('مشتريات آخر ', 'Bought, last ') + inv.length + L(' فاتورة', ' invoices') : L('إجمالي المشتريات', 'Total bought'), money(sum), true);
      if (ret.length) kv(tc, L('المرتجعات', 'Returns'), money(rsum) + ' (' + ret.length + ')', true);
      if (inv[0]) kv(tc, L('آخر شراء', 'Last purchase'), dateOf(inv[0].InvoiceDate), true);
      box.appendChild(tc);
      var ib = el('button', 'btn ghost', L('الأصناف التي اشتراها', 'Items this customer bought'));
      var items = el('div');
      ib.addEventListener('click', function () { ib.remove(); custItems(items, inv.slice(0, 10)); });
      add(box, ib, items);
      var lc = el('div', 'card lines');
      inv.slice(0, 30).forEach(function (r) {
        var line = add(el('div', 'line tap'),
          add(el('div', 'row'), add(el('div', 'grow'), ltr(String(r.InvoiceNumber || ''), 'pill')), add(el('div', 'amt'), ltr(money(r.NetAmount)))),
          add(el('div', 'row muted small'), ltr(dateOf(r.InvoiceDate)), el('span', 'grow clip', String(r.WarehouseName || '')),
            Number(r.SalesInvoiceReturnCount) ? el('span', 'pill bad', L('عليها مرتجع', 'Has a return')) : null));
        line.addEventListener('click', function () { closeSheet(); go('doc/si/' + encodeURIComponent(String(r.InvoiceNumber))); });
        lc.appendChild(line);
      });
      add(box, el('h2', null, L('آخر الفواتير', 'Latest invoices')), lc);
      if (ret.length) {
        var rc = el('div', 'card lines');
        ret.slice(0, 10).forEach(function (r) {
          var line = add(el('div', 'line tap'), add(el('div', 'row'), add(el('div', 'grow'), ltr(String(r.DocumentNumber || ''), 'pill')), add(el('div', 'amt'), ltr(money(Number(r.NetAmount) || Number(r.GrandAmount))))),
            add(el('div', 'muted small'), ltr(dateOf(r.DocumentDate))));
          line.addEventListener('click', function () { closeSheet(); go('doc/sr/' + encodeURIComponent(String(r.DocumentNumber))); });
          rc.appendChild(line);
        });
        add(box, el('h2', null, L('آخر المرتجعات', 'Latest returns')), rc);
      }
    }).catch(function (e) {
      if (!box.isConnected) return;
      box.textContent = '';
      if (e && e.auth) { closeSheet(); showLogin(); return; }
      box.appendChild(el('div', 'muted small', L('تعذر تحميل المشتريات', 'Could not load the purchases')));
    });
  }
  function custItems(box, inv) {
    var line = el('div', 'muted small');
    add(box, spinner(), line);
    var agg = {}, i = 0;
    (function next() {
      if (!box.isConnected) return;
      if (i >= inv.length) { draw(); return; }
      var r = inv[i++];
      line.textContent = L('فاتورة ', 'Invoice ') + i + L(' من ', ' of ') + inv.length;
      post(DOCS.si.url + '/LoadInvoiceDetails', "{ 'orderNumber' : '" + q(r.InvoiceNumber) + "'}").then(function (rows) {
        (Array.isArray(rows) ? rows : table(rows)).forEach(function (x) {
          var k = String(x.ItemCode || '').trim();
          if (!k) return;
          var a = agg[k] || (agg[k] = { code: k, name: String(x.ItemName || '').trim(), qty: 0, times: 0, price: Number(x.Price) || 0, date: r.InvoiceDate });
          a.qty += Number(x.Quantity) || 0;
          a.times++;
        });
      }, function () { /* that invoice is skipped */ }).then(next);
    })();
    function draw() {
      box.textContent = '';
      var list = Object.keys(agg).map(function (k) { return agg[k]; }).sort(function (a, b) { return b.times - a.times || b.qty - a.qty; });
      if (!list.length) { box.appendChild(el('div', 'muted small', L('لا توجد أصناف', 'No items'))); return; }
      var lc = el('div', 'card lines');
      list.forEach(function (a) {
        var ln = add(el('div', 'line tap'), add(el('div', 'row'), el('div', 'grow', a.name), add(el('span', 'amt'), ltr(qty(a.qty)))),
          add(el('div', 'row muted small'), ltr(a.code), el('span', 'grow'), add(el('span'), document.createTextNode(L('آخر سعر ', 'Last price ')), ltr(money(a.price))),
            el('span', null, ' · ' + a.times + L(' مرة', ' times'))));
        ln.addEventListener('click', function () { itemSheet({ code: a.code, name: a.name, price: a.price }); });
        lc.appendChild(ln);
      });
      add(box, el('h2', null, L('الأصناف في آخر ', 'Items in the last ') + inv.length + L(' فواتير', ' invoices')), lc);
    }
  }

  /* ---------- a new customer ----------
     Made with SMACC's own customer window of the sales invoice page (form.js newCustomer), the window used on
     the PC to add a customer while invoicing: SMACC gives the code, checks the VAT number and the national
     address, and makes the customer's account. SMACC does not stop a second customer with the same VAT
     number (its setting is off), so the app looks for the same mobile / VAT / CR / name first. */
  /* ---------- build 24: a new customer's name from ZATCA's VAT check, the address from the National Address map ----------
     Owner 26/12/2026: "use the tax payer look up to fill up the name using the vat number and the free short address method",
     then "cant we use the free national address map instead?". Both are free public pages (no key). The page opens over the
     app (Android: WebLook.kt; iPhone: a new tab, read by the user script), look.js reads it and the person presses «استخدم».
     Build 25 (owner on the PC add-on 26/12/2026: "I DONT WANT A WEBSITE POPUP EVERYTIME I ENTER THE CR AND NATIONAL ADDRESS IT
     SHOULD FILL AUTOMATICALLY", ZATCA's terms ticked by default, «إرسال» pressed by itself; then "Fix the phone app"): a whole VAT
     number, a 10-digit CR (VAT box empty) or a short address starts the lookup by itself with no screen (lookQuiet: Android
     WebLook quiet behind the app; iPhone: the map in a hidden frame, ZATCA only from the button because Safari opens a tab only
     on a tap). A lookup that started by itself fills only empty boxes and offers «ضعه» for a different value; the buttons
     replace. ZATCA's robot check switched on = no pressing by itself: the person opens ZATCA's page from the link. */
  var LOOK_URL = {
    zatca: function () { return 'https://zatca.gov.sa/ar/eServices/Pages/TaxpayerLookup.aspx'; },
    naddr: function (q) { return 'https://maps.address.gov.sa/?search=' + q + '&component=' + q + '&lang=ar'; }
  };
  var lookCbs = {};
  window.__zodLook = function (r, kind) {
    r = r && typeof r === 'object' ? r : null;
    kind = (r && r.kind) || kind;
    var ks = kind ? [kind] : Object.keys(lookCbs);   // (older answers carried no kind)
    ks.forEach(function (k) { var cb = lookCbs[k]; delete lookCbs[k]; if (cb) cb(r); });
  };
  window.addEventListener('message', function (e) {   // iPhone: the tab with the public page answers
    if (!/^https:\/\/(zatca\.gov\.sa|maps\.address\.gov\.sa)$/.test(e.origin) || !e.data || typeof e.data !== 'object' || !e.data.zodLook) return;
    window.__zodLook(e.data.zodLook);
  });
  var lookFr = {};
  function lookQuiet(kind, q, cb) {
    var mine = function (r) { if (lookCbs[kind] === mine) delete lookCbs[kind]; if (lookFr[kind]) { lookFr[kind].remove(); delete lookFr[kind]; } clearTimeout(mine.t); cb(r && r.kind === kind && r.q === q ? r : { kind: kind, q: q, none: true, why: 'closed' }); };
    if (APP && APP.lookQuiet && !IOS) { lookCbs[kind] = mine; APP.lookQuiet(kind, q); return true; }
    if (IOS && kind === 'naddr') {   // the map allows frames; the user script reads it inside the frame and answers with postMessage
      lookCbs[kind] = mine;
      if (lookFr[kind]) lookFr[kind].remove();
      var fr = el('iframe');
      fr.name = 'zodlook:' + q;
      fr.setAttribute('aria-hidden', 'true');
      fr.tabIndex = -1;
      fr.style.cssText = 'position:fixed;left:0;top:0;width:390px;height:700px;opacity:0;pointer-events:none;z-index:-1;border:0';
      fr.src = LOOK_URL.naddr(q);
      document.body.appendChild(fr);
      lookFr[kind] = fr;
      mine.t = setTimeout(function () { if (lookCbs[kind] === mine) mine({ kind: kind, q: q, none: true, why: 'slow' }); }, 25000);
      return true;
    }
    return false;   // iPhone ZATCA (a tab needs a tap) or an Android app older than build 25
  }
  function lookQuietOk(kind) { return !!((APP && APP.lookQuiet && !IOS) || (IOS && kind === 'naddr')); }
  function lookOpen(kind, q, cb) {
    lookCbs[kind] = function (r) { cb(r && r.kind === kind && r.q === q ? r : null); };
    if (APP && APP.lookOpen && !IOS) { APP.lookOpen(kind, q); return; }
    /* iPhone (the user script sends the reading back), or an Android app older than build 24 (the page only) */
    if (!window.open(LOOK_URL[kind](q) + '#zodlook=' + q, '_blank')) toast(L('اسمح بفتح النوافذ ثم حاول مرة أخرى', 'Allow pop-ups, then try again'), 4000);
    else if (IOS) toast(L('إذا لم تُملأ البيانات تلقائياً: اسمح لإضافة Userscripts بالعمل على هذا الموقع.', 'If nothing is filled in: allow the Userscripts add-on on that site.'), 5000);
  }
  function shortAddr(v) { return latin(v || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); }
  var cleanTxt = function (v, n) { return String(v == null ? '' : v).replace(/[<>\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n || 100); };

  function newCustSheet(pre, done, msg) {
    openSheet(function (p) {
      var f = {}, t = latin(pre.text || '').trim();
      if (t && !pre.name && !pre.phone) { if (/^[\d\s+\-]+$/.test(t)) pre.phone = t; else pre.name = t; }
      var mkIn = function (key, label, isNum) {
        var i = el('input');
        i.type = isNum ? 'tel' : 'text';
        if (isNum) { i.inputMode = 'numeric'; i.dir = 'ltr'; }
        i.value = pre[key] || '';
        f[key] = i;
        return field(label, i);
      };
      add(p, el('h3', null, L('عميل جديد', 'New customer')));
      if (msg) p.appendChild(note('bad', msg));
      var zBtn = el('button', 'btn ghost', '🔎 ' + L('الاسم والرقم الضريبي من هيئة الزكاة (بالسجل)', 'Name and VAT number from ZATCA (by CR)'));
      zBtn.type = 'button';
      zBtn.className += ' look-z';
      add(p, mkIn('name', L('اسم العميل *', 'Customer name *')), mkIn('phone', L('الجوال *', 'Mobile *'), true),
        mkIn('vat', L('الرقم الضريبي (15 رقماً)', 'VAT number (15 digits)'), true), mkIn('cr', L('السجل التجاري', 'CR number'), true), zBtn);
      /* owner 26/12/2026: "cr search gets us the vat number and the name isnt that better?" → ZATCA's search by the unified CR number
         (الرقم الموحد للسجل التجاري, 10 digits) when no VAT number is typed; by the VAT number when it is (the name only) */
      var zMsg = el('div', 'muted small look-zs'), lastZ = '', zTimer = 0;
      p.appendChild(zMsg);
      var zWant = function () {   // the number ZATCA can be asked about now: a whole VAT number, else a 10-digit CR while the VAT box is empty
        var v = latin(f.vat.value).replace(/[^\d]/g, ''), cr = latin(f.cr.value).replace(/[^\d]/g, '');
        if (/^3\d{13}3$/.test(v)) return v;
        if (!v && /^\d{10}$/.test(cr)) return cr;
        return '';
      };
      var say = function (box, text, link, fn) {
        box.textContent = text || '';
        if (link) { var a = el('a', 'look-do', link); a.href = 'javascript:void 0'; a.style.cssText = 'margin-inline-start:8px;font-weight:700'; a.addEventListener('click', function (e) { e.preventDefault(); fn(); }); box.appendChild(a); }
      };
      var zManual = function (q) {   // ZATCA's page in front of the person (Android over the app, iPhone a tab that fills itself and closes)
        lookOpen('zatca', q, function (r) { if (r && r.name) zPut(r, true, q); else if (r && r.why === 'none') zWhy(r, q); });
      };
      var zWhy = function (r, q) {
        if (r.why === 'none') return say(zMsg, L('هيئة الزكاة: «لم يتم استرجاع البيانات» للرقم ', 'ZATCA: no data for ') + q + (q.length === 10 && q.charAt(0) !== '7' ? L('. بحث الهيئة بالرقم الموحد للسجل (يبدأ بـ 7).', '. ZATCA searches by the unified CR number (starts with 7).') : L('. تأكد من الرقم.', '. Check the number.')));
        if (r.why === 'robot') return say(zMsg, L('صفحة الهيئة تطلب التحقق الآن، فلا يُضغط «إرسال» تلقائياً.', 'ZATCA\'s page asks for a check now, so «إرسال» is not pressed by itself.'), L('افتح صفحة الهيئة', 'Open ZATCA\'s page'), function () { zManual(q); });
        if (r.why === 'tap') return say(zMsg, '', '🔎 ' + L('اضغط هنا لجلب الاسم من هيئة الزكاة', 'Tap here for the name from ZATCA'), function () { zManual(q); });
        say(zMsg, L('لم يصل رد هيئة الزكاة.', 'No answer from ZATCA.'), L('حاول مرة أخرى', 'Try again'), function () { zGo(q, true); });
      };
      /* r from ZATCA; hand = the button (replace, say what was there), else fill only empty boxes and offer the rest */
      var zPut = function (r, hand, q) {
        var nm = cleanTxt(r.name, 150), vat = String(r.vat || '').replace(/[^\d]/g, ''), said = [], offer = [];
        var oldN = f.name.value.trim(), oldV = latin(f.vat.value).replace(/[^\d]/g, '');
        if (nm && nm !== oldN) { if (hand || !oldN) { f.name.value = nm; said.push(L('الاسم', 'name') + (oldN ? L(' (كان: ', ' (was: ') + oldN + ')' : '')); } else offer.push(['name', nm]); }
        if (/^3\d{13}3$/.test(vat) && vat !== oldV) { if (hand || !oldV) { f.vat.value = vat; showAddr(); said.push(L('الرقم الضريبي ', 'VAT number ') + vat + (oldV ? L(' (كان: ', ' (was: ') + oldV + ')' : '')); } else offer.push(['vat', vat]); }
        lastZ = zWant() || lastZ;
        if (offer.length) {
          return say(zMsg, (said.length ? '✓ ' + said.join(L(' و', ' and ')) + ' — ' : '') + L('لدى الهيئة: ', 'ZATCA has: ') + offer.map(function (o) { return o[1]; }).join(' — '), L('ضعه', 'Use it'), function () {
            offer.forEach(function (o) { f[o[0]].value = o[1]; });
            showAddr();
            say(zMsg, '✓ ' + L('وُضع من هيئة الزكاة', 'Put from ZATCA'));
          });
        }
        say(zMsg, said.length ? '✓ ' + L('وُضع من هيئة الزكاة: ', 'Put from ZATCA: ') + said.join(L(' و', ' and ')) : '✓ ' + L('مطابق لهيئة الزكاة', 'Matches ZATCA'));
      };
      var zGo = function (q, hand) {
        lastZ = q;
        say(zMsg, L('جارٍ جلب الاسم', 'Getting the name') + (q.length === 10 ? L(' والرقم الضريبي', ' and VAT number') : '') + L(' من هيئة الزكاة لـ ', ' from ZATCA for ') + q + '…');
        var ok = lookQuiet('zatca', q, function (r) {
          if (zWant() && zWant() !== q) return;   // the number changed meanwhile
          if (r.name) zPut(r, hand, q); else zWhy(r, q);
        });
        if (!ok) { if (hand) { say(zMsg, ''); zManual(q); } else zWhy({ why: 'tap' }, q); }
      };
      var zType = function () {
        clearTimeout(zTimer);
        var q = zWant();
        if (!q) { lastZ = ''; return; }
        if (q === lastZ) return;
        zTimer = setTimeout(function () { if (zWant() === q && q !== lastZ) zGo(q, false); }, 700);
      };
      f.vat.addEventListener('input', zType); f.cr.addEventListener('input', zType);
      zBtn.addEventListener('click', function () {
        var v = latin(f.vat.value).replace(/[^\d]/g, ''), cr = latin(f.cr.value).replace(/[^\d]/g, ''), q = '';
        if (/^3\d{13}3$/.test(v)) q = v;
        else if (/^\d{10}$/.test(cr)) q = cr;
        else if (v) { toast(L('الرقم الضريبي 15 رقماً يبدأ وينتهي بـ 3', 'The VAT number is 15 digits starting and ending with 3'), 3500); f.vat.focus(); return; }
        else { toast(L('اكتب السجل التجاري (الرقم الموحد، 10 أرقام) أو الرقم الضريبي أولاً', 'Type the CR (unified number, 10 digits) or the VAT number first'), 3500); f.cr.focus(); return; }
        if (q === cr && cr.charAt(0) !== '7') toast(L('بحث الهيئة بالرقم الموحد للسجل (يبدأ بـ 7). إذا لم تجده: اكتب الرقم الموحد.', 'ZATCA searches by the unified CR number (starts with 7). If not found, type that number.'), 5000);
        if (IOS) { say(zMsg, ''); return zManual(q); }   // a tap: the tab fills itself, presses «إرسال» and closes
        zGo(q, true);
      });
      var addr = el('div');
      var sa = el('input');
      sa.type = 'text'; sa.dir = 'ltr'; sa.maxLength = 12; sa.autocapitalize = 'characters'; sa.placeholder = 'JCZB2194'; sa.className = 'look-sa';
      var saBtn = el('button', 'btn ghost', '📍 ' + L('املأ العنوان من خريطة العنوان الوطني', 'Fill from the National Address map'));
      saBtn.type = 'button';
      saBtn.className += ' look-n';
      var nMsg = el('div', 'muted small look-ns'), lastN = '', nTimer = 0;
      var A_KEYS = [['city'], ['district'], ['street'], ['building', 1], ['addNo', 1], ['postal', 1]];
      var nVal = function (a, k) { var v = a[k[0]]; return k[1] ? String(v || '').replace(/[^\d]/g, '') : cleanTxt(v, 60); };
      var nManual = function (v) { lookOpen('naddr', v, function (r) { if (r && r.addr) nPut(r, true); }); };
      /* hand = the button: every part replaced; else only empty boxes, and «ضعه» for parts that differ */
      var nPut = function (r, hand) {
        var a = r.addr, put = 0, diff = [];
        A_KEYS.forEach(function (k) {
          var v = nVal(a, k), box = f[k[0]], old = k[1] ? latin(box.value).replace(/[^\d]/g, '') : box.value.trim();
          if (!v || v === old) return;
          if (hand || !old) { box.value = v; put++; } else diff.push(k);
        });
        if (diff.length) {
          return say(nMsg, (put ? '✓ ' + L('وُضع ما كان فارغاً. ', 'Empty boxes filled. ') : '') + L('الخريطة تقول غير ذلك في: ', 'The map differs in: ') + diff.map(function (k) { return nVal(a, k); }).join('، '), L('ضعه', 'Use it'), function () {
            diff.forEach(function (k) { f[k[0]].value = nVal(a, k); });
            say(nMsg, '✓ ' + L('وُضع العنوان من خريطة العنوان الوطني. راجعه قبل الحفظ.', 'Address put from the National Address map. Check it before saving.'));
          });
        }
        say(nMsg, put ? '✓ ' + L('وُضع العنوان من خريطة العنوان الوطني. راجعه قبل الحفظ.', 'Address put from the National Address map. Check it before saving.') : '✓ ' + L('مطابق لخريطة العنوان الوطني', 'Matches the National Address map'));
      };
      var nGo = function (v, hand) {
        lastN = v;
        say(nMsg, L('جارٍ جلب العنوان ', 'Getting the address ') + v + L(' من خريطة العنوان الوطني…', ' from the National Address map…'));
        var ok = lookQuiet('naddr', v, function (r) {
          if (shortAddr(sa.value) !== v) return;   // changed meanwhile
          if (r.addr) return nPut(r, hand);
          if (r.why === 'none') return say(nMsg, L('الخريطة لم تجد العنوان المختصر ', 'The map did not find the short address ') + v + L('. تأكد منه مع العميل.', '. Check it with the customer.'));
          say(nMsg, L('لم يصل رد الخريطة.', 'No answer from the map.'), L('افتح الخريطة', 'Open the map'), function () { nManual(v); });
        });
        if (!ok) { say(nMsg, ''); nManual(v); }
      };
      sa.addEventListener('input', function () {
        clearTimeout(nTimer);
        var v = shortAddr(sa.value);
        if (!/^[A-Z]{4}\d{4}$/.test(v)) { lastN = ''; return; }
        if (v === lastN || !lookQuietOk('naddr')) return;
        nTimer = setTimeout(function () { if (shortAddr(sa.value) === v && v !== lastN) nGo(v, false); }, 500);
      });
      saBtn.addEventListener('click', function () {
        var v = shortAddr(sa.value);
        if (!/^[A-Z]{4}\d{4}$/.test(v)) { toast(L('العنوان المختصر 4 حروف و4 أرقام، مثل JCZB2194', 'The short address is 4 letters and 4 digits, like JCZB2194'), 3500); sa.focus(); return; }
        sa.value = v;
        nGo(v, true);
      });
      add(addr, el('h2', null, L('العنوان الوطني (مطلوب للفاتورة الضريبية)', 'National address (needed for a tax invoice)')),
        field(L('العنوان المختصر (4 حروف و4 أرقام)', 'Short address (4 letters, 4 digits)'), sa), saBtn, nMsg,
        mkIn('city', L('المدينة', 'City')), mkIn('district', L('الحي', 'District')), mkIn('street', L('الشارع', 'Street')),
        add(el('div', 'row2'), mkIn('building', L('رقم المبنى', 'Building no.'), true), mkIn('addNo', L('الرقم الإضافي', 'Additional no.'), true)),
        mkIn('postal', L('الرمز البريدي (5 أرقام)', 'Postal code (5 digits)'), true));
      p.appendChild(addr);
      var tax = function () { return !!(latin(f.vat.value).trim() || latin(f.cr.value).trim()); };
      var showAddr = function () { addr.style.display = tax() ? '' : 'none'; };
      f.vat.addEventListener('input', showAddr); f.cr.addEventListener('input', showAddr); showAddr();
      var dup = el('div'), sv = el('button', 'btn', L('حفظ العميل في SMACC', 'Save the customer in SMACC'));
      add(p, dup, sv, el('div', 'muted small', L('يُنشأ من نافذة العميل في صفحة فاتورة المبيعات في SMACC، ويضع SMACC الرمز بنفسه.', 'Made with the customer window of SMACC\'s sales invoice page; SMACC gives the code.')));
      var checked = '';
      var read = function () {
        var c = {};
        Object.keys(f).forEach(function (k) { c[k] = (k === 'name' || k === 'city' || k === 'district' || k === 'street') ? f[k].value.trim() : latin(f[k].value).replace(/[^\d]/g, ''); });
        return c;
      };
      /* same mobile / VAT / CR, or the same name: shown before saving (a second tap saves anyway) */
      function dupCheck(c) {
        var tasks = [];
        if (c.phone) tasks.push(custServer(c.phone));
        if (c.vat) tasks.push(custServer(c.vat));
        if (c.name) tasks.push(listCall(CUST, 'Name', c.name, 10, 1).then(function (r) { return { items: r.rows.map(custOf).filter(function (x) { return normName(x.name) === normName(c.name); }) }; }));
        var local = [];
        [c.phone, c.vat, c.cr].forEach(function (v) { var s = v && cxSearch(v, 5); if (s) local = local.concat(s.items.filter(function (x) { return x.hit !== 'c'; })); });
        return Promise.all(tasks.map(function (t) { return t.catch(function () { return { items: [] }; }); })).then(function (all) {
          var seen = {}, out = [];
          all.reduce(function (a, r) { return a.concat(r.items); }, local).forEach(function (x) { if (!seen[x.code]) { seen[x.code] = 1; out.push(x); } });
          return out.slice(0, 6);
        });
      }
      sv.addEventListener('click', function () {
        var c = read();
        var miss = !c.name ? L('اكتب اسم العميل', 'Type the customer\'s name')
          : !c.phone || phoneKey(c.phone).length < 9 ? L('اكتب رقم جوال صحيحاً', 'Type a valid mobile number')
          : c.vat && !/^3\d{13}3$/.test(c.vat) ? L('الرقم الضريبي 15 رقماً يبدأ وينتهي بـ 3', 'The VAT number is 15 digits starting and ending with 3')
          : tax() && c.postal && !/^\d{5}$/.test(c.postal) ? L('الرمز البريدي 5 أرقام', 'The postal code is 5 digits') : '';
        if (miss) { toast(miss, 3500); return; }
        var key = JSON.stringify(c);
        if (checked === key) { saveNewCustomer(p, c, pre, done); return; }
        sv.disabled = true;
        dup.textContent = '';
        dup.appendChild(spinner());
        dupCheck(c).then(function (list) {
          sv.disabled = false;
          dup.textContent = '';
          checked = key;
          if (!list.length) { saveNewCustomer(p, c, pre, done); return; }
          dup.appendChild(note('warn', L('يوجد عملاء بنفس البيانات. اختر أحدهم، أو اضغط حفظ مرة أخرى لإنشاء عميل جديد.', 'Customers with the same details exist. Pick one, or tap save again to make a new customer.')));
          list.forEach(function (x) { dup.appendChild(custCard(x, function () { closeSheet(); done(x); })); });
        });
      });
      setTimeout(function () { (pre.name ? f.phone : f.name).focus(); }, 150);
    });
  }
  function saveNewCustomer(p, c, pre, done) {
    var F = formFor('si');
    if (!F) { toast(L('حدّث التطبيق: هذه الشاشة تحتاج إصداراً أحدث', 'Update the app: this screen needs a newer version'), 4000); return; }
    var keep = { text: '' };
    Object.keys(c).forEach(function (k) { keep[k] = c[k]; });
    busySheet(p, L('SMACC ينشئ العميل…', 'SMACC is creating the customer…'));
    var pre0 = mk && mk.F === F && mk.pre ? mk.pre.catch(function () { /* started again below */ }) : null;
    Promise.resolve(pre0).then(function () { return F.ready; }).then(function () { return F.newCustomer(c, (c.vat || c.cr) ? '1' : '2'); }).catch(function (e) {
      return { ok: false, auth: !!(e && e.auth), msg: (e && e.message) || '' };
    }).then(function (r) {
      sheetLock = false;
      if (r.ok && r.code) {
        cxTail(true);
        toast(L('أُنشئ العميل ', 'Customer created ') + r.code, 3500);
        closeSheet();
        done({ code: r.code, name: r.name || c.name, vat: r.vat || c.vat });
        return;
      }
      if (r.auth) { closeSheet(); showLogin(); return; }
      if (r.unsure) { newCustSheet(keep, done, L('لم يصل رد واضح من SMACC. ابحث عن العميل قبل المحاولة مرة أخرى. ', 'No clear answer from SMACC. Search for the customer before trying again. ') + fmsg(r.msg)); return; }
      newCustSheet(keep, done, L('لم يحفظ SMACC العميل: ', 'SMACC did not save the customer: ') + fmsg(r.msg));
    });
  }

  /* ---------- reports: sales, returns and purchases for a period ---------- */
  function screenReports(alive) {
    setBar(L('التقارير', 'Reports'), true);
    var now = new Date(), d0 = function (n) { var d = new Date(); d.setDate(d.getDate() - n); return d; };
    var RANGES = [['اليوم', 'Today', now, now], ['أمس', 'Yesterday', d0(1), d0(1)], ['7 أيام', '7 days', d0(6), now], ['30 يوماً', '30 days', d0(29), now],
      ['هذا الشهر', 'This month', new Date(now.getFullYear(), now.getMonth(), 1), now]];
    var chips = el('div', 'chips'), body = el('div'), cur = 2, run = 0;
    RANGES.forEach(function (r, i) {
      var c = el('button', 'chip' + (i === cur ? ' on' : ''), L(r[0], r[1]));
      c.addEventListener('click', function () { cur = i; Array.prototype.forEach.call(chips.children, function (x, j) { x.classList.toggle('on', j === i); }); load(); });
      chips.appendChild(c);
    });
    add(view, chips, body);
    function load() {
      var my = ++run, from = dmy(RANGES[cur][2]), to = dmy(RANGES[cur][3]);
      body.textContent = '';
      body.appendChild(spinner());
      var f;
      footer(from, to).then(function (x) {
        f = x;
        return post('/Default.aspx/GetChartData', "{ 'startDate' : '" + from + "','endDate' : '" + to + "','chartID' : '408','IsAmountType' : 'true'}");
      }).then(function (chart) {
        if (!alive() || my !== run) return;
        body.textContent = '';
        add(body, add(el('div', 'muted small'), ltr(from === to ? from : from + ' – ' + to)));
        var s = f[CH.sales] || {}, r = f[CH.sret] || {}, p = f[CH.pur] || {}, pr = f[CH.pret] || {};
        var block = function (title, rows) {
          var c = el('div', 'card');
          rows.forEach(function (x) { kv(c, x[0], x[1], true); });
          add(body, el('h2', null, title), c);
        };
        block(L('المبيعات', 'Sales'), [[L('عدد الفواتير', 'Invoices'), qty(s.Field1)], [L('إجمالي المبيعات', 'Total sales'), money(s.Field2)],
          [L('مبيعات نقدية', 'Cash sales'), money(s.Field3)], [L('مبيعات آجلة', 'Credit sales'), money(s.Field4)],
          [L('صافي بعد المرتجعات', 'Net after returns'), money((Number(s.Field2) || 0) - (Number(r.Field2) || 0))]]);
        var pts = (Array.isArray(chart) ? chart : []).filter(function (x) { return String(x.ChartID) === '408'; });
        if (pts.length > 1 && pts.length <= 31) {
          var max = Math.max.apply(null, pts.map(function (x) { return Number(x.Amount) || 0; })) || 1, bars = el('div', 'bars');
          pts.forEach(function (x) {
            var u = el('u'); u.style.height = Math.round((Number(x.Amount) || 0) / max * 100) + '%';
            bars.appendChild(add(el('div'), u, pts.length <= 10 ? ltr(String(x.Date).slice(0, 5)) : null));
          });
          add(body, el('h2', null, L('المبيعات اليومية', 'Sales by day')), add(el('div', 'card'), bars));
        }
        block(L('مرتجعات المبيعات', 'Sales returns'), [[L('عدد المستندات', 'Documents'), qty(r.Field1)], [L('مبلغ المرتجعات', 'Returned amount'), money(r.Field2)]]);
        block(L('المشتريات', 'Purchases'), [[L('عدد الفواتير', 'Invoices'), qty(p.Field1)], [L('إجمالي المشتريات', 'Total purchases'), money(p.Field2)],
          [L('مرتجعات المشتريات', 'Purchase returns'), money(pr.Field2)]]);
      }).catch(function (e) { if (!alive() || my !== run) return; if (e && e.auth) showLogin(); else { body.textContent = ''; add(body, el('div', 'center', L('تعذر تحميل التقرير', 'Could not load the report'))); } });
    }
    load();
  }

  /* ---------- settings ---------- */
  function screenSettings(alive) {
    setBar(L('الإعدادات', 'Settings'), true);
    var row = function (card, label, control, sub) {
      var l = add(el('div', 'grow'), el('div', null, label));
      if (sub) l.appendChild(el('div', 'muted small', sub));
      card.appendChild(add(el('div', 'set'), l, control));
    };
    var sw = function (on, fn) { var b = el('button', 'sw' + (on ? ' on' : '')); b.addEventListener('click', function () { var v = !b.classList.contains('on'); b.classList.toggle('on', v); fn(v); }); return b; };
    var sel = function (opts, val, fn) {
      var s = el('select');
      opts.forEach(function (o) { var x = el('option', null, o[1]); x.value = o[0]; s.appendChild(x); });
      s.value = val;
      s.addEventListener('change', function () { fn(s.value); });
      return s;
    };

    var look = el('div', 'card');
    row(look, L('اللغة', 'Language'), sel([['ar', 'العربية'], ['en', 'English']], S.lang, function (v) { S.lang = v; saveS(); applyS(); render(); }));
    var dots = el('div', 'dots');
    ['#1565c0', '#2e7d32', '#c62828', '#6a1b9a', '#00838f', '#37474f'].forEach(function (c) {
      var b = el('button', c === S.acc ? 'on' : ''); b.style.background = c;
      b.addEventListener('click', function () { S.acc = c; saveS(); applyS(); render(); });
      dots.appendChild(b);
    });
    row(look, L('اللون', 'Colour'), dots);
    row(look, L('الوضع الداكن', 'Dark mode'), sw(S.dark, function (v) { S.dark = v; saveS(); applyS(); }));
    row(look, L('حجم الخط', 'Text size'), sel([['13', L('صغير', 'Small')], ['15', L('عادي', 'Normal')], ['17', L('كبير', 'Large')], ['19', L('أكبر', 'Larger')]], String(S.fs), function (v) { S.fs = Number(v); saveS(); applyS(); }));
    add(view, el('h2', null, L('المظهر', 'Look')), look);

    var work = el('div', 'card'), whSel = sel([['', L('كل الفروع', 'All branches')]], '', function (v) { S.wh = v; saveS(); });
    var wl = lockFor('si');
    if (wl.whOff && wl.wh) { S.wh = wl.wh; work.appendChild(fixedRow(L('فرع البحث عن الأصناف', 'Branch for item search'), wl.whName || wl.wh)); }
    else row(work, L('فرع البحث عن الأصناف', 'Branch for item search'), whSel, L('يظهر مخزون هذا الفرع بجانب كل صنف', 'Shows this branch\'s stock next to each item'));
    if (feat('cost')) row(work, L('إظهار التكلفة', 'Show cost'), sw(S.cost !== false, function (v) { S.cost = v; saveS(); }), L('متوسط تكلفة الصنف بجانب السعر والمخزون عند البحث', 'The item\'s average cost next to its price and stock in searches'));
    row(work, L('تجهيز صفحة الفاتورة مسبقاً', 'Keep the invoice page ready'), sw(S.warm !== false, function (v) { S.warm = v; saveS(); if (!v && mk && route()[0] !== 'new') dropForm(); }),
      L('تفتح الفاتورة الجديدة وتُراجع أسرع (ذاكرة أكثر قليلاً)', 'New invoices open and review faster (a little more memory)'));
    var cl = cxLoad(), cxInfo = !cl ? L('لم تُحمَّل بعد', 'Not loaded yet') : cl.done ? qty(cl.rows.length) + L(' عميل · ', ' customers · ') + dmy(new Date(cl.t)) : Math.round(cl.rows.length / Math.max(1, cl.total) * 100) + '%';
    var cxBtn = el('button', 'pill', L('تحديث', 'Update'));
    cxBtn.addEventListener('click', function () { var c0 = cxLoad(); if (c0) { c0.done = false; c0.page = 0; cxSave(); } cxLater(100); toast(L('يُحدَّث في الخلفية', 'Updating in the background')); });
    var crc = cl && cl.done ? crCount() : null;
    if (crc && crc[1]) cxInfo += ' · ' + L('السجل التجاري ', 'CR numbers ') + Math.round(crc[0] / crc[1] * 100) + '%';
    row(work, L('قائمة العملاء على الجوال', 'Customer list on the phone'), cxBtn, cxInfo + ' · ' + L('للبحث بالسجل التجاري والجوال الثاني', 'for search by CR and second mobile'));
    add(view, el('h2', null, L('العمل', 'Work')), work);
    ws('AutoCompleteSearchCodeName', "{'table':'INV_WarehouseNames','key':'','isExact':'False','subSupport':'0','optionalParam':''}").then(function (d) {
      if (!alive()) return;
      (Array.isArray(d) ? d : []).forEach(function (s) {
        var a = String(s).split('<-|->'), o = el('option', null, a[1] || a[0]); o.value = a[0]; whSel.appendChild(o);
      });
      whSel.value = S.wh || '';
      if (whSel.value !== (S.wh || '')) whSel.value = '';
    }).catch(function () { /* the list stays "all branches" */ });

    add(view, el('h2', null, L('المكتب', 'The office')), hubCard());
    if (IOS) screenSettingsIos();
    if (APP && !IOS) {
      var acc = el('div', 'card'), has = false, on = false;
      try { has = !!APP.hasLogin(); on = APP.autoLogin() === 'on'; } catch (e) { /* older app */ }
      row(acc, L('تسجيل الدخول تلقائياً', 'Sign in automatically'), sw(on, function (v) { try { APP.setAutoLogin(v); } catch (e) { /* ignore */ }
        if (v && !has) toast(L('سيُحفظ الدخول بعد تسجيل دخولك القادم', 'Your login will be saved the next time you sign in')); }),
        has ? L('بيانات الدخول محفوظة مشفّرة على هذا الجوال فقط', 'Your login is saved, encrypted, on this phone only')
          : L('تُحفظ بيانات الدخول مشفّرة على هذا الجوال بعد أول تسجيل دخول', 'Saved, encrypted, on this phone after your next sign-in'));
      var forget = el('button', 'pill bad', L('حذف', 'Forget'));
      forget.addEventListener('click', function () { try { APP.forgetLogin(); } catch (e) { /* ignore */ } toast(L('حُذفت بيانات الدخول المحفوظة', 'Saved login removed')); render(); });
      if (has) row(acc, L('بيانات الدخول المحفوظة', 'Saved login'), forget);
      add(view, el('h2', null, L('الحساب', 'Account')), acc);

      var adv = el('div', 'card'), rec = false;
      try { rec = !!APP.recording(); } catch (e) { rec = false; }
      row(adv, L('تسجيل لـ Claude', 'Record for Claude'), sw(rec, function (v) { try { APP.setRecording(v); } catch (e) { /* ignore */ } }),
        L('يسجّل طلبات SMACC في ملف لتطوير التطبيق', 'Saves SMACC\'s requests to a file, to develop the app'));
      var full = el('button', 'pill', L('فتح', 'Open'));
      full.addEventListener('click', function () { smacc('/Default.aspx?type=1&showwizard=false'); });
      row(adv, L('موقع SMACC الكامل', 'Full SMACC site'), full);
      add(view, el('h2', null, L('متقدم', 'Advanced')), adv);
      var ver = '';
      try { ver = APP.version(); } catch (e) { ver = ''; }
      add(view, el('div', 'center small', 'ZOD SMACC ' + ver));
    }
  }

  function screenSettingsIos() {   // iPhone: the login is Safari's, the app is the page at /zod-app/
    var c = el('div', 'card'), full = el('button', 'pill', L('فتح', 'Open'));
    var line = function (t, sub, b) { add(c, add(el('div', 'set'), add(el('div', 'grow'), el('div', null, t), sub ? el('div', 'muted small', sub) : null), b || null)); };
    line(L('تسجيل الدخول', 'Sign-in'), L('يحفظه Safari في كلمات المرور على هذا الآيفون ويملؤه بـ Face ID', 'Safari keeps it in this iPhone\'s passwords and fills it in with Face ID'));
    full.addEventListener('click', function () { smacc('/Default.aspx?type=1&showwizard=false'); });
    line(L('موقع SMACC الكامل', 'Full SMACC site'), L('زر ZOD الأزرق يعيدك إلى التطبيق', 'The blue ZOD button brings you back to the app'), full);
    add(view, el('h2', null, L('الآيفون', 'iPhone')), c);
    var ver = '';
    try { ver = APP.version(); } catch (e) { ver = ''; }
    add(view, el('div', 'center small', 'ZOD SMACC ' + ver));
  }

  /* ---------- making documents: sales invoice, quotation, purchase, stock transfer, returns ----------
     The app's own screens put the document together. SMACC's own "new" page for it is opened out of sight
     (form.js) as soon as the screen opens; "Review" has SMACC fill it in (its lookups, prices, stock check,
     VAT and totals) and the review shows SMACC's own figures; "Save" presses SMACC's own Save button. */
  var PAY_SI = [['1', 'نقدي', 'Cash'], ['2', 'أجل', 'Credit'], ['3', 'البنك', 'Bank'], ['4', 'الشبكة', 'Card'], ['6', 'الدفع عند الاستلام', 'Cash on delivery'], ['7', 'الدفع الالكتروني', 'Online payment']];
  var PAY_PI = [['1', 'نقدي', 'Cash'], ['2', 'أجل', 'Credit'], ['3', 'البنك', 'Bank']];
  var MAKE = {
    si: { ar: 'فاتورة مبيعات جديدة', en: 'New sales invoice', who: 'cust', sm: true, pay: PAY_SI, cat: true, notes: true, vat: true },
    sq: { ar: 'عرض سعر جديد', en: 'New quotation', who: 'cust', sm: true, cat: true, notes: true, vat: true },
    pi: { ar: 'فاتورة مشتريات جديدة', en: 'New purchase invoice', who: 'sup', pay: PAY_PI, ref: true, notes: true, vat: true, cost: true },
    st: { ar: 'تحويل مخزون جديد', en: 'New stock transfer', transfer: true, ref: true, cost: true },
    sr: { ar: 'مرتجع مبيعات جديد', en: 'New sales return', ret: 'si' },
    pr: { ar: 'مرتجع مشتريات جديد', en: 'New purchase return', ret: 'pi' },
    sa: { ar: 'تسوية مخزون', en: 'Stock adjustment', adj: true },
    os: { ar: 'مخزون أول المدة', en: 'Opening stock', os: true }
  };
  var LISTS = {};
  function codeList(tbl, sub) {   // SMACC's full lists, the same call its boxes make when opened empty
    if (!LISTS[tbl]) {   // the copy kept on the phone at once (screens draw without waiting), SMACC's own list behind it
      var key = 'zodapp|list|' + tbl, kept = null;
      try { kept = JSON.parse(localStorage.getItem(key) || 'null'); } catch (e) { kept = null; }
      var fresh = ws('AutoCompleteSearchCodeName', "{'table':'" + tbl + "','key':'','isExact':'False','subSupport':'" + sub + "','optionalParam':''}", !!(kept && kept.length)).then(function (d) {
        var a = (Array.isArray(d) ? d : []).map(function (s) { var x = String(s).split('<-|->'); return { code: String(x[0] || '').trim(), name: String(x[1] || '').trim() }; })
          .filter(function (x) { return x.code; });
        if (a.length) { try { localStorage.setItem(key, JSON.stringify(a)); } catch (e) { /* ignore */ } }
        return a;
      });
      fresh.catch(function () { if (!(kept && kept.length)) delete LISTS[tbl]; });
      if (kept && kept.length) { LISTS[tbl] = Promise.resolve(kept); fresh.then(function (a) { if (a.length) LISTS[tbl] = Promise.resolve(a); }, noop); }
      else LISTS[tbl] = fresh;
    }
    return LISTS[tbl];
  }
  var mk = null;   // SMACC's page for the document being made: { kind, F }
  function formFor(kind) {
    if (!window.ZodForm) return null;
    // a page that saved is not used again (SMACC's own page moves on after a save), except opening stock (one item after another)
    if (mk && mk.kind === kind && !mk.F.closed && !mk.F.lost && !mk.F.auth && !mk.F.broken && (!mk.F.savedAt || kind === 'os')) return mk.F;
    dropForm();
    try { mk = { kind: kind, F: window.ZodForm.open(kind) }; } catch (e) { mk = null; return null; }
    var F = mk.F;
    F.ready.catch(function () { F.broken = true; });
    return F;
  }
  function dropForm() {   // a page still saving, or just saved, is closed only once SMACC has finished its own steps
    if (!mk) return;
    var F = mk.F, t0 = Date.now();
    mk = null;
    (function later() {
      if (F.saving && Date.now() - t0 < 200000) { setTimeout(later, 1000); return; }
      var wait = F.savedAt ? Math.max(0, 8000 - (Date.now() - F.savedAt)) : 0;
      setTimeout(function () { try { F.close(); } catch (e) { /* ignore */ } }, wait);
    })();
  }
  /* ---------- what this login may do (SMACC's own menu) and where SMACC holds it ----------
     Each employee signs in with their own SMACC login. SMACC's menu (#side-menu on its pages) lists only the
     screens that login may open: no StockTransferPage link = no transfers. SMACC also links some logins to one
     branch / salesman (its _linkedWarehouseCode / _linkedSalesmanCode) and locks those boxes on its pages: the
     app shows them fixed and never changes them. Both are read from SMACC's own pages (23/11/2026). */
  var PERMS = null, LOCKS = {}, onLocks = null;
  try { PERMS = JSON.parse(localStorage.getItem('zodapp|perms') || 'null'); } catch (e) { PERMS = null; }
  try { LOCKS = JSON.parse(localStorage.getItem('zodapp|locks') || '{}') || {}; } catch (e) { LOCKS = {}; }
  /* build 22: what the owner lets this phone use (the ZOD hub's dashboard; hubMe().f = the parts turned off, e.g.
     { cost: false, inv: false }). On top of SMACC's own rights: a part off here is hidden even when SMACC allows it. */
  var FEAT_AR = { si: ['فواتير المبيعات', 'Sales invoices'], sr: ['مرتجعات المبيعات', 'Sales returns'], sq: ['عروض الأسعار', 'Quotations'], pi: ['فواتير المشتريات', 'Purchases'],
    pr: ['مرتجعات المشتريات', 'Purchase returns'], st: ['تحويلات المخزون', 'Stock transfers'], inv: ['الجرد', 'Stock count'], adj: ['التسويات وأول المدة', 'Adjustments and opening stock'],
    items: ['الأصناف والأسعار', 'Items & prices'], cost: ['التكلفة والربح', 'Cost and profit'], cust: ['العملاء', 'Customers'], rep: ['التقارير', 'Reports'],
    pic: ['صور الأصناف', 'Item pictures'], bc: ['ربط الباركود', 'Barcode linking'] };
  var PAGE_F = { salesinvoicepage: 'si', salesreturnpage: 'sr', salesquotationpage: 'sq', purchaseinvoicepage: 'pi', purchasereturnpage: 'pr', stocktransferpage: 'st', stockadjustmentpage: 'adj', itemcardopeningstockpage: 'adj' };
  var FC = { raw: null, f: {} };
  function featOff() {   // read from the phone's hub record (kept small; parsed again only when it changed)
    var raw = null;
    try { raw = localStorage.getItem('zodapp|hub'); } catch (e) { raw = null; }
    if (raw !== FC.raw) {
      FC.raw = raw; FC.f = {};
      try { var f = (JSON.parse(raw || 'null') || {}).f; if (f && typeof f === 'object') FC.f = f; } catch (e) { /* none */ }
    }
    return FC.f;
  }
  function feat(k) { return featOff()[k] !== false; }
  /* Build 24: extra rights that are OFF unless the owner turns them on for this phone on the dashboard (hub `x`, only true
     kept): nm = change item names, bx = delete barcodes. */
  var XC = { raw: null, x: {} };
  function xOn(k) {
    var raw = null;
    try { raw = localStorage.getItem('zodapp|hub'); } catch (e) { raw = null; }
    if (raw !== XC.raw) { XC.raw = raw; XC.x = {}; try { var x = (JSON.parse(raw || 'null') || {}).x; if (x && typeof x === 'object') XC.x = x; } catch (e) { /* none */ } }
    return XC.x[k] === true;
  }
  function costOk() { return S.cost !== false && feat('cost'); }   // cost and profit shown (the phone's setting and the owner's)
  function can(page) {   // not known yet: shown, SMACC still decides
    var k = PAGE_F[page];
    if (k && !feat(k)) return false;
    return !PERMS || !PERMS.p || !!PERMS.p[page];
  }
  function routeOk(r) {   // may this phone open this screen (the owner's parts)
    var k = r[0] === 'new' ? (r[1] === 'sa' || r[1] === 'os' ? 'adj' : r[1]) : r[0] === 'docs' || r[0] === 'doc' ? r[1] || 'si'
      : { inv: 'inv', adj: 'adj', items: 'items', customers: 'cust', reports: 'rep' }[r[0]];
    return !k || !FEAT_AR[k] || feat(k);
  }
  function firstDocs() {   // the documents tab: the first list this phone may open (as before: sales invoices when none is known)
    var k = ['si', 'sr', 'sq', 'pi', 'pr', 'st'].filter(function (x) { return can(pageKey(DOCS[x].url)); })[0];
    return k || (feat('si') ? 'si' : '');
  }
  function setPerms(p) {
    var old = PERMS && PERMS.p ? Object.keys(PERMS.p).sort().join() : '', now = Object.keys(p).sort().join();
    PERMS = { t: Date.now(), p: p };
    try { localStorage.setItem('zodapp|perms', JSON.stringify(PERMS)); } catch (e) { /* ignore */ }
    return old !== now;
  }
  var permsBusy = null;
  function loadPerms(force) {
    if (!force && PERMS && Date.now() - PERMS.t < 4 * 3600e3) return Promise.resolve(false);
    if (permsBusy) return permsBusy;
    var run = function () {
      return fetch('/Default.aspx?type=1&showwizard=false', { credentials: 'include' }).then(function (r) {
        if (!r.ok || /login\.aspx/i.test(r.url)) return false;
        return r.text().then(function (html) {
          var doc = new DOMParser().parseFromString(html, 'text/html'), p = {}, n = 0;
          Array.prototype.forEach.call(doc.querySelectorAll('#side-menu a[href]'), function (a) {
            var m = /(\w+)\.aspx/i.exec(a.getAttribute('href') || '');
            if (m) { p[m[1].toLowerCase()] = 1; n++; }
          });
          return n >= 5 ? setPerms(p) : false;
        });
      });
    };
    permsBusy = queue(run, !force).catch(function () { return false; }).then(function (x) { permsBusy = null; return x; });
    return permsBusy;
  }
  function newUser(user) {   // another login on this phone: what the last one could do no longer counts
    var prev = '';
    try { prev = localStorage.getItem('zodapp|user') || ''; } catch (e) { prev = ''; }
    if (prev && prev.toLowerCase() === String(user).toLowerCase()) { if (PERMS) PERMS.t = 0; return; }
    PERMS = null; LOCKS = {}; LISTS = {};
    try {
      localStorage.removeItem('zodapp|perms'); localStorage.removeItem('zodapp|locks');
      Object.keys(localStorage).forEach(function (k) { if (k.indexOf('zodapp|list|') === 0) localStorage.removeItem(k); });
    } catch (e) { /* ignore */ }
  }
  function lockFor(kind) {
    var o = LOCKS[kind];
    if (!o && (kind === 'sa' || kind === 'os' || kind === 'cnt') && LOCKS.si && LOCKS.si.whOff) o = { wh: LOCKS.si.wh, whName: LOCKS.si.whName, whOff: true };
    return o || {};
  }
  function learnLocks(kind, F) {   // read from SMACC's page once it holds a new document
    var l = null;
    try { l = F.locks(); } catch (e) { l = null; }
    if (!l) return null;
    var wb = l.whBox || {}, tb = l.toBox || {}, sb = l.smBox || {};
    var o = {
      wh: wb.off ? (wb.val || l.wh) : l.wh, whName: (wb.off && l.whNameBox && l.whNameBox.val) || l.whName, whOff: !!(wb.off && (wb.val || l.wh)),
      to: tb.off ? tb.val : '', toOff: !!(tb.off && tb.val),
      sm: sb.off ? (sb.val || l.sm) : l.sm, smName: l.smName, smOff: !!(sb.off && (sb.val || l.sm)), t: Date.now()
    };
    LOCKS[kind] = o;
    try { localStorage.setItem('zodapp|locks', JSON.stringify(LOCKS)); } catch (e) { /* ignore */ }
    try { var pg = F.pages(); if (Object.keys(pg).length >= 5 && setPerms(pg) && route()[0] === 'home') render(); } catch (e) { /* ignore */ }
    if (onLocks) { try { onLocks(kind, o); } catch (e) { /* ignore */ } }
    return o;
  }
  /* SMACC's page for a document is opened and given a new, empty document ahead of time (while the screen
     is filled in, or already on the home screen for the sales invoice), so "Review" starts straight away */
  function preStart(kind, F) {
    if (!F || !mk || mk.F !== F || MAKE[kind] && (MAKE[kind].ret || MAKE[kind].os)) return null;
    mk.pre = (mk.pre || Promise.resolve()).catch(function () { /* again */ }).then(function () { return F.ready; })
      .then(function () { return F.start(true); }).then(function () { learnLocks(kind, F); return F; });
    mk.pre.catch(function () { /* the review starts it again and shows what went wrong */ });
    return mk.pre;
  }
  function leaveForm(r) {   // render(): SMACC's hidden page stays with its screen, or parked ready for the next invoice
    if (!mk) return;
    if (r[0] === 'new' && r[1] === mk.kind) return;
    var F = mk.F;
    if (S.warm !== false && mk.kind === 'si' && !F.saving && !F.savedAt && !F.closed && !F.lost && !F.auth && !F.broken) return;
    dropForm();
  }
  function warmSi() {
    if (S.warm === false || !window.ZodForm || mk || !can('salesinvoicepage')) return;
    if (document.hidden || document.body.classList.contains('login') || route()[0] === 'new') return;
    if (!idle()) { setTimeout(warmSi, 3000); return; }
    preStart('si', formFor('si'));
  }
  function homeBg() {   // after the home screen loaded (signed in): permissions, the customer list, the invoice page
    loadPerms(false).then(function (changed) { if (changed && route()[0] === 'home' && !document.body.classList.contains('sheet')) render(); });
    setTimeout(cxWarm, 1500);
    if (!cxT && !cxBusy) cxLater(6000);
    if (!crT && !crBusy) crLater(8000);
    setTimeout(warmSi, 3500);
  }

  /* SMACC's own messages from its hidden page are in English in form.js: the usual ones in Arabic */
  var FM = {
    'SMACC did not open its page': 'لم يفتح SMACC صفحته', 'SMACC page blocked': 'صفحة SMACC محجوبة',
    'SMACC page did not finish loading': 'لم تكتمل صفحة SMACC', 'signed out': 'انتهت الجلسة', 'closed': 'أُغلقت صفحة SMACC',
    'SMACC page changed': 'تغيّرت صفحة SMACC', 'SMACC did not open a new document': 'لم يفتح SMACC مستنداً جديداً',
    'no add-item button': 'لا يوجد زر إضافة صنف في SMACC', 'SMACC did not open its item window': 'لم يفتح SMACC نافذة الصنف',
    'item not found': 'الصنف غير موجود', 'SMACC did not accept the quantity': 'لم يقبل SMACC الكمية',
    'no OK button': 'لا يوجد زر موافق في SMACC', 'SMACC did not take the item': 'لم يقبل SMACC الصنف',
    'SMACC\'s invoice box is not open': 'خانة رقم الفاتورة في SMACC غير متاحة', 'SMACC\'s Save button is not there': 'زر الحفظ في SMACC غير موجود',
    'SMACC\'s save button is not there': 'زر الحفظ في SMACC غير موجود', 'not saved': 'لم يُحفظ', 'SMACC did not save': 'لم يحفظ SMACC',
    'no answer from SMACC': 'لم يصل رد من SMACC', 'SMACC\'s new customer button is not there': 'زر العميل الجديد في SMACC غير موجود',
    'SMACC did not open its customer window': 'لم يفتح SMACC نافذة العميل',
    'SMACC opened an existing customer instead of a new one': 'فتح SMACC عميلاً موجوداً بدل عميل جديد',
    'SMACC did not save the customer': 'لم يحفظ SMACC العميل', 'SMACC did not take the counted quantity': 'لم يقبل SMACC الكمية المعدودة',
    'no search button': 'لا يوجد زر بحث في SMACC', 'SMACC did not find the branch': 'لم يجد SMACC الفرع',
    'SMACC holds this login to another branch': 'SMACC يربط مستخدمك بفرع آخر',
    'SMACC did not open the item': 'لم يفتح SMACC الصنف', 'this is a category, not an item': 'هذه مجموعة وليست صنفاً',
    'the item has no unit': 'الصنف بلا وحدة', 'no edit button: this login may not change items': 'لا يوجد زر «تحديث»: مستخدمك لا يملك صلاحية تعديل الأصناف',
    'SMACC did not open the item for changes': 'لم يفتح SMACC الصنف للتعديل', 'SMACC\'s barcode button is not there': 'زر الباركود في SMACC غير موجود',
    'SMACC did not open its barcode window': 'لم يفتح SMACC نافذة الباركود', 'SMACC\'s add barcode button is not there': 'زر «إضافة باركود» في SMACC غير موجود',
    'SMACC did not add a barcode line': 'لم يضف SMACC سطر باركود', 'SMACC did not accept the barcode': 'لم يقبل SMACC الباركود',
    'SMACC did not keep the name': 'لم يقبل SMACC الاسم', 'SMACC did not keep the mobile number': 'لم يقبل SMACC رقم الجوال',
    'SMACC did not keep the VAT number': 'لم يقبل SMACC الرقم الضريبي', 'SMACC did not keep the CR number': 'لم يقبل SMACC رقم السجل التجاري',
    'SMACC\'s picture box is not there': 'مربع الصورة في SMACC غير موجود', 'could not put the picture in SMACC\'s box': 'تعذر وضع الصورة في مربع SMACC',
    'SMACC did not take the picture': 'لم يقبل SMACC الصورة', 'SMACC did not finish taking the picture': 'لم ينتهِ SMACC من أخذ الصورة',
    'the picture is over 10 KB': 'الصورة أكبر من 10 كيلوبايت', 'no picture': 'لا توجد صورة', 'not a picture': 'ليست صورة يمكن قراءتها',
    'could not make the picture small enough': 'تعذر تصغير الصورة بما يكفي', 'no answer from SMACC': 'لم يصل رد واضح من SMACC', 'not saved': 'لم يُحفظ'
  };
  function fmsg(s) {
    s = String(s || '');
    if (S.lang !== 'ar') return s;
    return s.split('\n').map(function (t) {
      var k = t.trim();
      if (FM[k]) return FM[k];
      if (/^SMACC error \d+$/.test(k)) return 'خطأ من SMACC ' + k.slice(12);
      return t;
    }).join('\n');
  }
  /* stock.js stopped the save: what is missing and where there is some. No numbers while a count is open (blind). */
  function minusMsg(m, blind, hint) {
    if (m.unread) return L('لم يُحفظ شيء: لم يرد SMACC على سؤال المخزون. حاول مرة أخرى، المحاولة الثانية خلال دقيقتين تمر بدون فحص.', 'Nothing was saved: SMACC did not answer the stock question. Try again: a second try within two minutes goes without the check.');
    return L('لم يُحفظ شيء: المخزون سيصبح سالباً.', 'Nothing was saved: the stock would go below zero.') + m.bad.map(function (b) {
      return '\n• ' + b.item + (b.name ? ' - ' + b.name : '') + ' (' + b.wh + ')' + (blind ? '' : L(': الموجود ', ': in stock ') + qty(b.now) + L('، المطلوب ', ', needed ') + qty(b.out) +
        (b.other.length ? L('. موجود في: ', '. Also in: ') + b.other.join(L('، ', ', ')) : ''));
    }).join('') + (hint || S.lang === 'ar' ? '\n' + (hint || m.hint) : '');
  }
  function btnOf(cls, text, fn) { var b = el('button', 'btn' + (cls ? ' ' + cls : ''), text); b.addEventListener('click', fn); return b; }
  function buzz(ms) { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) { /* ignore */ } }
  function noop() {}
  function whByCode(whs, code) { return whs.filter(function (x) { return x.code === code; })[0] || null; }
  function fixedRow(label, value) {   // a box SMACC keeps fixed for this login
    return add(el('div', 'set'), add(el('div', 'grow'), el('div', null, label)),
      add(el('span', 'fixed'), document.createTextNode(String(value || '')), el('div', 'muted small', L('محدد لمستخدمك في SMACC', 'Set for your user in SMACC'))));
  }

  /* camera barcode scan. Build 24: the app's own reader (APP.scanX, Android Scanner.kt / iPhone scan.js): only the barcode
     inside the box, product barcode types, check digit, the same number in 3 frames (owner 25/12/2026: "its too quick and
     sometime i have to scan twice ... cause it choose wrong numbers"). With `more` the reader may stay open for the next
     item (its «مسح متواصل» switch, off unless the user turns it on: "That will drain the battery if the camera is always
     on so make that as an option"); each number comes in window.__scanned2(code, true), ('', false) = closed.
     Older apps: Google's scanner (APP.scan), the result in window.__scanned. */
  var scanTo = null, scanMore = false;
  window.__scanned = function (code) { var f = scanTo; scanTo = null; scanMore = false; if (f) f(String(code || '')); };
  window.__scanned2 = function (code, more) {
    var f = scanTo;
    if (!more) { scanTo = null; scanMore = false; } else scanMore = true;
    if (f && (code || !more)) f(String(code || ''));
  };
  function canScan() { return !!(APP && (typeof APP.scanX === 'function' || typeof APP.scan === 'function')); }
  function scanNow(fn, more) {
    scanTo = fn; scanMore = false;
    try {
      if (typeof APP.scanX === 'function') APP.scanX(JSON.stringify({ title: L('امسح الباركود', 'Scan the barcode'), more: !!more }));
      else APP.scan();
    } catch (e) { scanTo = null; toast(L('حدّث التطبيق لاستخدام الكاميرا', 'Update the app to use the camera')); }
  }
  function scanSay(t) { if (scanMore && APP && typeof APP.scanNote === 'function') { try { APP.scanNote(String(t || '')); } catch (e) { /* ignore */ } } }   // a line under the reader
  function scanHold() {   // the next step needs the screen (a window, a list to pick from): the nonstop camera closes
    if (!scanMore) return;
    scanMore = false;
    if (APP && typeof APP.scanStop === 'function') { try { APP.scanStop(); } catch (e) { /* ignore */ } }
  }
  function scanBtn(fn, more) { var b = el('button', 'scan'); b.type = 'button'; b.setAttribute('aria-label', L('مسح الباركود', 'Scan a barcode')); b.appendChild(icon(IC.scan)); b.addEventListener('click', function () { scanNow(fn, more); }); return b; }

  /* ---------- items: SMACC's item search, cost and stock ---------- */
  var SR = {};
  function itemSearch(t, wh) {   // SMACC's item search with the branch's selling price and stock (kept 45 s)
    var k = (wh || '') + '|' + t.toLowerCase(), c = SR[k];
    if (c && Date.now() - c.t < 45000) return Promise.resolve(c.rows);
    return scnSearch(t, wh, false).then(function (rows) {
      SR[k] = { t: Date.now(), rows: rows };
      var ks = Object.keys(SR);
      if (ks.length > 40) delete SR[ks[0]];
      return rows;
    });
  }
  /* SMACC's own item search. It also finds an item by any barcode SMACC holds for it (the name then ends in
     " - <unit>"); exact = only an item code or barcode equal to t (checked on SMACC 23/11/2026). */
  function scnSearch(t, wh, exact, bg) {
    return ws('AutoCompleteSmartCodeNameSearch', "{'codeOrName':'" + btoa(encodeURIComponent(t)) + "','isExact':'" + (exact ? 'True' : 'False') + "','itemType':'1', 'onlyBaseItemCode':'False'," +
      "'isSizeColorParent':'False','isProductionCall':'False','appendSalesPriceAndStock':'true','warehouseCode':'" + q(wh || '') + "'}", bg).then(function (d) {
      return (Array.isArray(d) ? d : []).map(function (s) {
        var a = String(s).split('<-|->'), n = function (x) { return Number(String(x || '').replace(/^[\s|]+/, '')); };
        return { code: String(a[0] || '').trim(), name: String(a[1] || '').trim(), price: n(a[2]), stock: a.length > 3 ? n(a[3]) : null };
      }).filter(function (x) { return x.code; });
    });
  }
  var COSTS = {};
  function costOf(code) {   // average cost (SMACC's item card units call, as its item card loads it)
    var c = COSTS[code];
    if (c && Date.now() - c.t < 30 * 60000) return Promise.resolve(c.v);
    return ws('SelectItemCardUnitString', "{ 'itemCode' : '" + q(code) + "','unitType' : '1' }", true).then(function (o) {
      var u = table(o)[0] || {}, v = Number(u.AverageCost) || Number(u.CostPrice) || 0;
      COSTS[code] = { t: Date.now(), v: v };
      return v;
    });
  }
  function allStock(code, whs, bg) {   // { branch code: quantity } from SMACC's stock in every branch
    return ws('SelectItemCardCurrentStockInAllWarehouses', "{ 'itemCode' : '" + q(code) + "'}", bg).then(function (rows) {
      var m = {};
      (Array.isArray(rows) ? rows : table(rows)).forEach(function (r) {
        var c = String(r.WarehouseCode == null ? '' : r.WarehouseCode).trim();
        if (!c) { var nm = String(r.WarehouseName || '').trim(), f = (whs || []).filter(function (w) { return w.name === nm; })[0]; c = f ? f.code : nm; }
        m[c] = (m[c] || 0) + (Number(r.CurrentQuantity) || 0);
      });
      return m;
    });
  }
  function stockIn(code, wh, whName, bg) { return allStock(code, whName ? [{ code: wh, name: whName }] : [], bg).then(function (m) { return m[wh] || 0; }); }
  function stockPill(n) { return add(el('span', 'pill ' + (n > 0 ? 'ok' : n < 0 ? 'bad' : 'zero')), ltr(qty(n))); }
  function showCost(cs, it) {
    cs.textContent = '';
    if (!it.cost || !costOk()) return;
    add(cs, document.createTextNode(L('التكلفة ', 'Cost ')), ltr(money(it.cost)));
    cs.classList.toggle('bad', !!(it.price && it.price < it.cost));
  }
  /* Sellers can't sell more than the branch has (owner, 01/12/2026). A seller = a login SMACC holds to one
     salesperson or one branch (SMACC's own user setting, learnt from its invoice page). Other logins still see the
     red stock mark but may go over. */
  function capQty() { var l = lockFor('si'); return !!(l.smOff || l.whOff); }
  function overStock(ln) { return ln.stock != null && ln.qty > Math.max(0, ln.stock) + 1e-9; }
  function noStockMsg(n) {
    if (countOpen()) return L('أكثر من المخزون في الفرع', 'More than the stock in the branch');   // blind stock count going on
    return n > 0 ? L('المخزون في الفرع ', 'Stock in the branch: ') + qty(n) + L(' فقط', ' only') : L('لا يوجد مخزون من هذا الصنف في الفرع', 'None of this item in the branch');
  }
  /* profit of a sales line (owner: "the amount before VAT minus the cost is our profit"): price × quantity −
     discount − average cost × quantity. null when the price or the cost is not known (cost 0 = SMACC has none). */
  function profitOf(price, n, disc, cost) {
    if (price == null || !(cost > 0) || !(n > 0)) return null;
    return (Number(price) || 0) * n - (Number(disc) || 0) - cost * n;
  }
  function profitEl(pf, sale, tag) {   // tag given = the value of a totals row (its label says "profit")
    var pct = sale > 0 ? Math.round(pf / sale * 100) : null;
    return add(el(tag || 'div', 'small ' + (pf < 0 ? 'badc' : 'okc')), tag ? null : document.createTextNode(L('الربح ', 'Profit ')), ltr(money(pf)),
      pct != null ? document.createTextNode(' (') : null, pct != null ? ltr(pct + '%') : null, pct != null ? document.createTextNode(')') : null);
  }
  function itemRow(it, wh, extra) {
    var c = el('button', 'card tap'), cs = el('span', 'cost');
    c.style.cssText = 'display:block;width:100%;text-align:start';
    add(c, add(el('div', 'row'), el('div', 'grow', it.name), add(el('div', 'amt'), ltr(money(it.price)))),
      add(el('div', 'row muted small wrap'), ltr(it.code), cs, el('span', 'grow'), extra || null,
        it.stock == null || !wh || countOpen() ? null : add(el('span'), document.createTextNode(L('المخزون ', 'Stock ')), stockPill(it.stock))));
    c.__cost = cs;
    if (it.cost != null) showCost(cs, it);
    return c;
  }
  function fillCosts(rows, cards, live) {   // one at a time for the first rows, stopped by a new search
    if (!costOk()) return;
    var i = 0, n = Math.min(rows.length, 15);
    (function next() {
      if (i >= n || !live()) return;
      var it = rows[i], cs = cards[i] && cards[i].__cost;
      i++;
      if (it.cost != null) { if (cs) showCost(cs, it); next(); return; }
      costOf(it.code).then(function (v) { it.cost = v; if (live() && cs) showCost(cs, it); }, noop).then(next);
    })();
  }
  function freshNew(kind) { var h = '#/new/' + kind; if (location.hash === h) render(); else location.replace(h); }
  function draftKey(kind) { return 'zodapp|draft|' + kind; }
  function loadDraft(kind) { try { return JSON.parse(localStorage.getItem(draftKey(kind)) || 'null'); } catch (e) { return null; } }
  function saveDraft(dr) { try { localStorage.setItem(draftKey(dr.kind), JSON.stringify(dr)); } catch (e) { /* ignore */ } }
  function lastOf(kind) { try { return JSON.parse(localStorage.getItem('zodapp|last|' + kind) || '{}') || {}; } catch (e) { return {}; } }
  function field(label, input) { return add(el('label', 'fld'), el('span', null, label), input); }
  function selectEl(opts, val) {
    var s = el('select');
    opts.forEach(function (o) { var x = el('option', null, o[1]); x.value = o[0]; s.appendChild(x); });
    s.value = val;
    if (s.value !== String(val) && opts.length) s.value = opts[0][0];
    return s;
  }
  function pickRow(label, value, sub, fn) {
    var r = add(el('div', 'kv tap'), el('span', null, label), add(el('span'), document.createTextNode(value || L('اختر…', 'Choose…')), sub ? add(el('div', 'muted small'), ltr(sub)) : null));
    r.addEventListener('click', fn);
    return r;
  }
  function stepper(val, max, onChange) {
    var s = el('div', 'step'), minus = el('button', null, '−'), plus = el('button', null, '+'), v = el('b');
    v.appendChild(ltr(qty(val)));
    minus.disabled = val <= 0; plus.disabled = max != null && val >= max;
    minus.addEventListener('click', function (e) { e.stopPropagation(); onChange(Math.max(0, val - 1)); });
    plus.addEventListener('click', function (e) { e.stopPropagation(); onChange(max != null ? Math.min(max, val + 1) : val + 1); });
    return add(s, minus, v, plus);
  }
  function note(cls, text) { return el('div', 'note ' + cls, text); }
  function numIn(v, ph) { var i = el('input'); i.type = 'text'; i.inputMode = 'decimal'; i.dir = 'ltr'; i.value = v == null ? '' : String(v); if (ph) i.placeholder = ph; return i; }
  function readNum(i) { var t = latin(i.value).replace(/,/g, '').trim(); return t === '' ? null : Number(t); }
  /* while SMACC works on the document the sheet can't be swiped away: false = free, true = wait,
     a function = what the phone's back button / a tap outside does instead */
  var sheetLock = false;

  function pickCustomer(done) {
    cxTail(false);
    openSheet(function (p) {
      var inp = el('input'), list = el('div'), info = el('div', 'center small pre');
      inp.type = 'search'; inp.className = 'sinput'; inp.placeholder = L('الاسم، الجوال، الرقم الضريبي، السجل، الرمز', 'Name, mobile, VAT no., CR, code');
      var cash = btnOf('ghost', L('نقدي (بدون اسم)', 'Cash (walk-in)'), function () { closeSheet(); done({ code: '2', name: 'نقدي', vat: '' }); });
      var nb = btnOf('', '+ ' + L('عميل جديد', 'New customer'), function () { newCustSheet({ text: inp.value }, done); });
      add(p, el('h3', null, L('العميل', 'Customer')), inp, add(el('div', 'row2'), cash, nb), list, info);
      var isLive = function () { return document.body.classList.contains('sheet') && sheetBody.contains(list); };
      custFinder(inp, list, info, function (x) { chooseCust(x, done); }, isLive);
      setTimeout(function () { inp.focus(); }, 150);
    });
  }
  function chooseCust(x, done) {   // SMACC's record of the customer: its VAT number and "stopped" as SMACC has them now
    post(CUST + '/LoadRec', "{ 'key' : '" + q(x.code) + "'}").then(function (o) { o = (Array.isArray(o) ? o[0] : o) || {}; cxLearn(o); return o; }, function () { return {}; }).then(function (o) {
      closeSheet();
      done({ code: String(x.code), name: String(o.CustomerName || x.name || '').trim(), vat: String(o.VATNumber || x.vat || '').trim(), stop: !!(o.StopDealing || x.stop) });
    });
  }
  function pickSupplier(done) {
    openSheet(function (p) {
      var inp = el('input'), list = el('div'), info = el('div', 'center small');
      inp.type = 'search'; inp.className = 'sinput'; inp.placeholder = L('اسم المورد أو رمزه', 'Supplier name or code');
      add(p, el('h3', null, L('المورد', 'Supplier')), inp, list, info);
      var run = 0, tm = 0;
      function search(t) {
        var my = ++run;
        list.textContent = ''; info.textContent = ''; list.appendChild(spinner());
        ws('AutoCompleteSearchCodeName', "{'table':'INV_SuppliersNames','key':'" + (t ? btoa(encodeURIComponent(t)) : '') + "','isExact':'False','subSupport':'','optionalParam':''}").then(function (d) {
          if (my !== run) return;
          list.textContent = '';
          var rows = (Array.isArray(d) ? d : []).map(function (s) { var a = String(s).split('<-|->'); return { code: String(a[0] || '').trim(), name: String(a[1] || '').trim() }; }).filter(function (x) { return x.code; });
          if (!rows.length) info.textContent = L('لا يوجد موردون', 'No suppliers found');
          rows.forEach(function (x) {
            var c = el('button', 'card tap');
            c.style.cssText = 'display:block;width:100%;text-align:start';
            add(c, add(el('div', 'row'), el('div', 'grow', x.name), ltr(x.code, 'pill')));
            c.addEventListener('click', function () { closeSheet(); done({ code: x.code, name: x.name, vat: '' }); });
            list.appendChild(c);
          });
        }).catch(function (e) { if (my !== run) return; list.textContent = ''; if (e && e.auth) { closeSheet(); showLogin(); } else info.textContent = L('تعذر البحث', 'Search failed'); });
      }
      inp.addEventListener('input', function () { clearTimeout(tm); var t = latin(inp.value).trim(); tm = setTimeout(function () { search(t); }, 450); });
      search('');
      setTimeout(function () { inp.focus(); }, 150);
    });
  }
  /* items: SMACC's item search with this branch's price and stock, and each item's cost; the sheet stays open
     to add several. A barcode reader (types the code + Enter) or the camera adds the item straight away. */
  function pickItems(wh, onPick) {
    openSheet(function (p) {
      var inp = el('input'), list = el('div'), info = el('div', 'center small', L('اكتب اسم الصنف أو رمزه، أو امسح الباركود', 'Type an item name or code, or scan the barcode'));
      inp.type = 'search'; inp.className = 'sinput grow'; inp.placeholder = L('اسم الصنف أو الرمز أو الباركود', 'Item name, code or barcode'); inp.setAttribute('enterkeyhint', 'search');
      var run = 0, tm = 0;
      var sb = add(el('div', 'row'), inp, canScan() ? scanBtn(function (code) { if (code) search(latin(code).trim(), true); }, true) : null);
      add(p, el('h3', null, L('إضافة أصناف', 'Add items')), sb, list, info, btnOf('', L('تم', 'Done'), closeSheet));
      var live = function (my) { return function () { return my === run && document.body.classList.contains('sheet') && sheetBody.contains(list); }; };
      function pick(it, badge) {   // n = the quantity on the document now; 0 = not added (a seller, no stock left)
        var n = onPick(it);
        buzz(n ? 20 : 150);
        if (badge) { badge.textContent = n ? L('أضيف', 'Added') + (n > 1 ? ' ×' + n : '') : L('لا يكفي المخزون', 'Not enough stock'); badge.className = 'pill' + (n ? '' : ' bad'); badge.style.display = ''; }
        return n;
      }
      function search(t, exact) {
        var my = ++run;
        list.textContent = ''; info.textContent = ''; list.appendChild(spinner());
        itemSearch(t, wh).then(function (rows) {
          if (my !== run) return;
          list.textContent = '';
          if (exact) {
            var up = t.toUpperCase(), hit = rows.filter(function (r) { return r.code.toUpperCase() === up; })[0] || (rows.length === 1 ? rows[0] : null);
            if (hit) { var n = pick(hit, null); inp.value = ''; info.textContent = n ? '✓ ' + hit.name + (n > 1 ? ' ×' + n : '') : '✕ ' + hit.name + ': ' + L('لا يكفي المخزون', 'not enough stock'); scanSay(info.textContent); if (!scanMore) inp.focus(); return; }
          }
          scanHold();   // a list to pick from: the nonstop camera closes
          if (!rows.length) { info.textContent = L('لا توجد أصناف', 'No items found'); return; }
          var shown = rows.slice(0, 40), cards = shown.map(function (it) {
            var badge = el('span', 'pill', L('أضيف', 'Added'));
            badge.style.display = 'none';
            var c = itemRow(it, wh, badge);
            c.addEventListener('click', function () { pick(it, badge); });
            list.appendChild(c);
            return c;
          });
          fillCosts(shown, cards, live(my));
          if (rows.length > 40) info.textContent = L('أول 40 صنف، اكتب أكثر للتحديد', 'First 40 items; type more to narrow down');
        }).catch(function (e) { if (my !== run) return; list.textContent = ''; if (e && e.auth) { closeSheet(); showLogin(); } else info.textContent = L('تعذر البحث', 'Search failed'); });
      }
      inp.addEventListener('keydown', function (e) {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        clearTimeout(tm);
        var t = latin(inp.value).trim();
        if (t) search(t, true);
      });
      inp.addEventListener('input', function () {
        clearTimeout(tm);
        var t = latin(inp.value).trim();
        if (t.length < 2) { run++; list.textContent = ''; info.textContent = L('اكتب اسم الصنف أو رمزه، أو امسح الباركود', 'Type an item name or code, or scan the barcode'); return; }
        tm = setTimeout(function () { search(t, false); }, 320);
      });
      setTimeout(function () { inp.focus(); }, 150);
    });
  }

  function screenNew(kind, arg, alive) {
    var M = MAKE[kind];
    if (!M) { location.replace('#/home'); return; }
    var pg = { si: 'salesinvoicepage', sq: 'salesquotationpage', pi: 'purchaseinvoicepage', st: 'stocktransferpage', sr: 'salesreturnpage', pr: 'purchasereturnpage', sa: 'stockadjustmentpage', os: 'itemcardopeningstockpage' }[kind];
    if (!can(pg)) {   // SMACC's menu for this user has no such page: SMACC would refuse it anyway
      setBar(L(M.ar, M.en), true);
      add(view, note('bad', L('مستخدمك في SMACC لا يملك صلاحية هذه الصفحة. اطلبها من مدير النظام في SMACC.', "Your SMACC user has no access to this page. Ask your SMACC admin for it.")));
      return;
    }
    if (M.ret) { screenReturn(kind, arg, alive); return; }
    if (M.adj) { screenAdjSend(arg, alive); return; }
    if (M.os) { screenOs(alive); return; }
    setBar(L(M.ar, M.en), true);
    var last = lastOf(kind), dr = loadDraft(kind), lk = lockFor(kind), kept = !!(dr && Array.isArray(dr.lines) && dr.lines.length);
    if (!dr || !Array.isArray(dr.lines)) {
      dr = { kind: kind, lines: [], sm: last.sm || lk.sm || '', wh: last.wh || lk.wh || S.wh || '', whName: last.whName || '', to: last.to || '', pay: last.pay || '1', cat: '', notes: '', ref: '' };
      if (kind === 'si') dr.cust = { code: '2', name: 'نقدي', vat: '' };
    }
    // SMACC's page: already open and ready (kept from the home screen) = now; otherwise once this screen is drawn
    if (mk && mk.kind === kind) preStart(kind, formFor(kind));
    else setTimeout(function () { if (alive()) preStart(kind, formFor(kind)); }, 900);
    var whs = [], sms = [], stockOn = !M.cost || M.transfer;
    function save() { saveDraft(dr); }
    function catOf() { return dr.cat || (dr.cust && dr.cust.vat ? '1' : '2'); }
    function applyLocks() {   // what SMACC holds this login to wins over the draft
      lk = lockFor(kind);
      var ch = false;
      if (lk.whOff && lk.wh && dr.wh !== lk.wh) { dr.wh = lk.wh; dr.whName = lk.whName || ''; ch = true; }
      if (lk.toOff && lk.to && dr.to !== lk.to) { dr.to = lk.to; ch = true; }
      if (lk.smOff && lk.sm && dr.sm !== lk.sm) { dr.sm = lk.sm; ch = true; }
      if (dr.wh && !dr.whName) { var f = whByCode(whs, dr.wh); if (f) { dr.whName = f.name; ch = true; } }
      if (ch) save();
      return ch;
    }
    onLocks = function (k) { if (k === kind && alive() && applyLocks()) { soon(); refresh(); } };
    var pend = false;
    function soon() {   // redraw for something that came in the background, not under the user's typing
      if (!alive()) return;
      var a = document.activeElement;
      if (a && view.contains(a) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) {
        if (!pend) { pend = true; a.addEventListener('blur', function () { pend = false; setTimeout(draw, 0); }, { once: true }); }
        return;
      }
      draw();
    }
    var refRun = 0;
    function refresh() {   // the lines' stock in the branch, as SMACC has it now
      if (!stockOn || !dr.wh || !dr.lines.length) return;
      var my = ++refRun, wh = dr.wh, whName = dr.whName, i = 0;
      (function next() {
        if (!alive() || my !== refRun || dr.wh !== wh) return;
        if (i >= dr.lines.length) { save(); soon(); return; }
        var ln = dr.lines[i++];
        stockIn(ln.code, wh, whName).then(function (n) { ln.stock = n; }, noop).then(next);
      })();
    }
    function fillLineCosts() {   // the average cost (for cost and profit) of lines that came without it: a kept draft, a quotation
      if (M.who !== 'cust' || !costOk()) return;
      var todo = dr.lines.filter(function (ln) { return ln.cost == null; }), i = 0;
      if (!todo.length) return;
      (function next() {
        if (!alive()) return;
        if (i >= todo.length) { save(); soon(); return; }
        var ln = todo[i++];
        costOf(ln.code).then(function (v) { ln.cost = v; }, noop).then(next);
      })();
    }
    function draw() {
      if (!alive()) return;
      var y = view.scrollTop;
      view.textContent = '';
      if (kind === 'st' && dr.fromInv) {
        add(view, note('ok', L('تحويل لفاتورة المبيعات: بعد الحفظ ارجع إلى الفاتورة، ويتحدث المخزون فيها.', 'A transfer for the sales invoice: after saving, go back to the invoice and its stock is updated.')),
          btnOf('ghost', L('رجوع للفاتورة بدون تحويل', 'Back to the invoice without a transfer'), function () { go('new/si'); }));
      }
      if (kind === 'si' && dr.fromQuote) add(view, note('ok', L('من عرض السعر ', 'From quotation ') + dr.fromQuote + L('. راجع الأصناف والكميات ثم «مراجعة وحفظ».', '. Check the items and quantities, then "Review and save".')));
      var cap = kind === 'si' && capQty(), showPf = M.who === 'cust' && costOk();
      var h = el('div', 'card');
      if (M.who === 'cust') {
        add(h, pickRow(L('العميل', 'Customer'), dr.cust ? dr.cust.name : '', dr.cust ? dr.cust.code + (dr.cust.vat ? ' · ' + dr.cust.vat : '') : '', function () {
          pickCustomer(function (c) { dr.cust = c; dr.cat = ''; save(); draw(); if (c.stop) toast(L('هذا العميل موقوف التعامل', 'Dealing with this customer is stopped'), 4000); });
        }));
      }
      if (M.who === 'sup') {
        add(h, pickRow(L('المورد', 'Supplier'), dr.sup ? dr.sup.name : '', dr.sup ? dr.sup.code : '', function () {
          pickSupplier(function (s) { dr.sup = s; save(); draw(); });
        }));
      }
      var whOpts = [['', L('اختر…', 'Choose…')]].concat(whs.map(function (x) { return [x.code, x.name]; }));
      var setRow = function (label, control) { h.appendChild(add(el('div', 'set'), add(el('div', 'grow'), el('div', null, label)), control)); };
      var whLabel = M.transfer ? L('من فرع', 'From branch') : L('الفرع', 'Branch');
      if (lk.whOff && lk.wh) h.appendChild(fixedRow(whLabel, dr.whName || lk.whName || dr.wh));
      else {
        var whSel = selectEl(whOpts, dr.wh);
        whSel.addEventListener('change', function () {
          dr.wh = whSel.value;
          var f = whByCode(whs, dr.wh);
          dr.whName = f ? f.name : '';
          dr.lines.forEach(function (ln) { ln.stock = null; });
          save(); draw(); refresh();
        });
        setRow(whLabel, whSel);
      }
      if (M.transfer) {
        if (lk.toOff && lk.to) h.appendChild(fixedRow(L('إلى فرع', 'To branch'), (whByCode(whs, dr.to) || {}).name || dr.to));
        else {
          var toSel = selectEl(whOpts, dr.to);
          toSel.addEventListener('change', function () { dr.to = toSel.value; save(); });
          setRow(L('إلى فرع', 'To branch'), toSel);
        }
      }
      if (M.sm) {
        if (lk.smOff && lk.sm) h.appendChild(fixedRow(L('البائع', 'Salesman'), (whByCode(sms, dr.sm) || {}).name || lk.smName || dr.sm));
        else {
          var smSel = selectEl([['', L('اختر…', 'Choose…')]].concat(sms.map(function (x) { return [x.code, x.name]; })), dr.sm);
          smSel.addEventListener('change', function () { dr.sm = smSel.value; save(); });
          setRow(L('البائع', 'Salesman'), smSel);
        }
      }
      if (M.pay) {
        var paySel = selectEl(M.pay.map(function (x) { return [x[0], L(x[1], x[2])]; }), dr.pay);
        paySel.addEventListener('change', function () { dr.pay = paySel.value; save(); });
        setRow(L('طريقة الدفع', 'Payment'), paySel);
      }
      if (M.cat) {
        var catSel = selectEl([['1', L('فاتورة ضريبية', 'Tax invoice')], ['2', L('فاتورة مبسطة', 'Simplified invoice')]], catOf());
        catSel.addEventListener('change', function () { dr.cat = catSel.value; save(); });
        setRow(L('نوع الفاتورة', 'Invoice type'), catSel);
      }
      if (M.ref) {
        var ref = el('input'); ref.value = dr.ref || ''; ref.dir = 'ltr';
        ref.addEventListener('input', function () { dr.ref = ref.value; save(); });
        h.appendChild(field(kind === 'pi' ? L('رقم فاتورة المورد', 'Supplier\'s invoice number') : L('رقم المرجع', 'Reference'), ref));
      }
      if (M.notes) {
        var nt = el('textarea'); nt.value = dr.notes || '';
        nt.addEventListener('input', function () { dr.notes = nt.value; save(); });
        h.appendChild(field(L('ملاحظات', 'Notes'), nt));
      }
      add(view, h);

      add(view, el('h2', null, L('الأصناف', 'Items') + ' (' + dr.lines.length + ')'));
      var lc = el('div', 'card lines');
      if (!dr.lines.length) lc.appendChild(el('div', 'muted small', L('لا توجد أصناف بعد', 'No items yet')));
      var est = 0, unknown = false, short = 0, pfSum = 0, pfSale = 0, pfMiss = 0;
      dr.lines.forEach(function (ln, i) {
        // a purchase's price is SMACC's purchase price (shown in the review), not the selling price from the search
        var price = ln.price != null ? ln.price : M.cost ? null : ln.listPrice;
        if (price == null) unknown = true;
        else est += Math.max(0, (Number(price) || 0) * ln.qty - (Number(ln.disc) || 0));
        var line = el('div', 'line' + (ln.err ? ' err' : ''));
        var cs = el('span', 'cost');
        if (!M.cost && ln.cost) showCost(cs, { cost: ln.cost, price: price });
        var sub = add(el('div', 'row muted small wrap'), ltr(ln.code), cs, el('span', 'grow'),
          M.transfer ? null : price == null ? el('span', null, L('سعر SMACC', 'SMACC\'s price'))
            : add(el('span'), ltr(money(price)), ln.price != null && ln.price !== ln.listPrice ? document.createTextNode(' ✎') : null));
        add(line, add(el('div', 'row'), el('div', 'grow', ln.name), stepper(ln.qty, cap && ln.stock != null ? Math.max(0, ln.stock) : null, function (n) {
          if (n <= 0) { dr.lines.splice(i, 1); } else { ln.qty = n; ln.err = ''; }
          save(); draw();
        })), sub);
        if (Number(ln.disc)) line.appendChild(el('div', 'muted small', L('خصم ', 'Discount ') + money(ln.disc)));
        if (showPf && price != null) {
          var pf = profitOf(price, ln.qty, ln.disc, ln.cost), sale = (Number(price) || 0) * ln.qty - (Number(ln.disc) || 0);
          if (pf == null) pfMiss++;
          else { pfSum += pf; pfSale += sale; line.appendChild(profitEl(pf, sale)); }
        }
        if (stockOn && ln.stock != null) {
          var over = ln.qty > ln.stock;
          if (over) short++;
          if (countOpen()) {   // blind stock count going on: no stock figure
            if (over) line.appendChild(el('div', 'small badc', L('أكثر من المخزون', 'More than the stock') + (cap ? ': ' + L('خفّض الكمية', 'lower the quantity') : '')));
          } else line.appendChild(add(el('div', 'muted small'), document.createTextNode(L('المخزون في الفرع ', 'Stock in the branch ')), over ? add(el('span', 'pill bad'), ltr(qty(ln.stock))) : ltr(qty(ln.stock)),
            cap && over ? el('span', 'badc', ' · ' + L('أكثر من المخزون: خفّض الكمية', 'More than the stock: lower the quantity')) : null));
        }
        if (ln.err) line.appendChild(note('bad', ln.err));
        line.addEventListener('click', function () { editLine(i); });
        lc.appendChild(line);
      });
      add(view, lc);
      var addBtn = el('button', 'btn ghost', '+ ' + L('إضافة صنف', 'Add an item'));
      addBtn.addEventListener('click', function () {
        if (!dr.wh) { toast(L('اختر الفرع أولاً', 'Choose the branch first')); return; }
        pickItems(dr.wh, function (it) {
          var ex = dr.lines.filter(function (l) { return l.code === it.code; })[0];
          var have = it.stock != null ? it.stock : ex ? ex.stock : null;
          if (kind === 'si' && capQty() && have != null && (ex ? ex.qty : 0) + 1 > Math.max(0, have) + 1e-9) {
            if (ex && it.stock != null) { ex.stock = it.stock; save(); draw(); }
            toast(noStockMsg(have), 3000);
            return 0;
          }
          if (ex) { ex.qty += 1; ex.err = ''; if (it.stock != null) ex.stock = it.stock; }
          else {
            ex = { code: it.code, name: it.name, qty: 1, listPrice: it.price, price: null, disc: 0, stock: it.stock, cost: it.cost != null ? it.cost : null };
            dr.lines.push(ex);
            if (!M.cost && costOk() && it.cost == null) costOf(it.code).then(function (v) { ex.cost = v; save(); soon(); }, noop);
          }
          save(); draw();
          return ex.qty;
        });
      });
      add(view, addBtn);
      if (kind === 'si' && can('stocktransferpage')) {
        add(view, btnOf('ghost', L('تحويل مخزون لهذا الفرع', 'Transfer stock to this branch') + (short ? ' (' + short + ')' : ''), function () {
          if (!dr.wh) { toast(L('اختر الفرع أولاً', 'Choose the branch first')); return; }
          transferSheet(dr, whs);
        }));
      }
      if (dr.lines.length && !M.transfer && unknown) add(view, el('div', 'muted small', L('يضع SMACC سعر الشراء في المراجعة', 'SMACC puts in the purchase price in the review')));
      if (dr.lines.length && !M.transfer && !unknown) {
        var tc = el('div', 'card');
        if (M.vat) {
          kv(tc, L('قبل الضريبة (تقريبي)', 'Before VAT (estimate)'), money(est), true);
          kv(tc, L('الإجمالي مع الضريبة (تقريبي)', 'Total with VAT (estimate)'), add(el('b'), ltr(money(est * 1.15))));
        } else kv(tc, L('الإجمالي (تقريبي)', 'Total (estimate)'), money(est), true);
        if (showPf && pfSale) {
          kv(tc, L('الربح (قبل الضريبة ناقص متوسط التكلفة)', 'Profit (before VAT minus average cost)'), profitEl(pfSum, pfSale, 'b'));
          if (pfMiss) tc.appendChild(el('div', 'muted small', L('لم يُحسب ', 'Not counted: ') + pfMiss + L(' صنف بلا تكلفة معروفة', ' item(s) with no known cost')));
        }
        add(view, el('h2', null, L('الإجمالي', 'Totals')), tc, el('div', 'muted small', L('الأسعار والضريبة النهائية يحسبها SMACC في المراجعة', 'SMACC works out the final prices and VAT in the review')));
      }
      var go1 = el('button', 'btn', L('مراجعة وحفظ', 'Review and save'));
      go1.addEventListener('click', function () {
        var miss = !dr.lines.length ? L('أضف صنفاً واحداً على الأقل', 'Add at least one item')
          : M.who === 'cust' && !dr.cust ? L('اختر العميل', 'Choose the customer')
          : M.who === 'sup' && !dr.sup ? L('اختر المورد', 'Choose the supplier')
          : !dr.wh ? L('اختر الفرع', 'Choose the branch')
          : M.transfer && (!dr.to || dr.to === dr.wh) ? L('اختر فرعاً آخر للتحويل إليه', 'Choose another branch to transfer to')
          : M.sm && !dr.sm ? L('اختر البائع', 'Choose the salesman') : '';
        if (!miss && kind === 'si' && capQty()) {
          var ov = dr.lines.filter(overStock)[0];
          if (ov) miss = ov.name + ': ' + noStockMsg(ov.stock);
        }
        if (miss) { toast(miss, 3500); return; }
        if (!document.body.classList.contains('sheet')) reviewMake(kind, dr, { catOf: catOf, redraw: draw });
      });
      var clr = el('button', 'btn ghost', L('مسح والبدء من جديد', 'Clear and start again')), armed = 0;
      clr.addEventListener('click', function () {   // a second tap clears (no pop-up question)
        if (dr.lines.length && Date.now() - armed > 4000) { armed = Date.now(); clr.textContent = L('اضغط مرة أخرى للمسح', 'Tap again to clear'); return; }
        try { localStorage.removeItem(draftKey(kind)); } catch (e) { /* ignore */ }
        freshNew(kind);
      });
      add(view, go1, clr);
      view.scrollTop = y;
    }
    function editLine(i) {
      var ln = dr.lines[i];
      openSheet(function (p) {
        var qn = numIn(ln.qty), pr = numIn(ln.price != null ? ln.price : '', M.cost ? L('سعر SMACC', 'SMACC\'s price') : money(ln.listPrice)), dc = numIn(ln.disc || '');
        var lim = kind === 'si' && capQty() && ln.stock != null ? Math.max(0, ln.stock) : null;
        add(p, el('h3', null, ln.name), add(el('div', 'muted small'), ltr(ln.code)),
          field(L('الكمية', 'Quantity') + (lim != null && !countOpen() ? ' (' + L('المخزون ', 'stock ') + qty(lim) + ')' : ''), qn),
          M.transfer ? null : field((M.cost ? L('سعر الشراء قبل الضريبة', 'Purchase price before VAT') : L('السعر قبل الضريبة', 'Price before VAT')) +
            (M.cost ? '' : ' (' + L('فارغ = سعر SMACC', 'empty = SMACC\'s price') + ')'), pr),
          M.transfer ? null : field(L('مبلغ الخصم', 'Discount amount'), dc));
        var withVat = el('div', 'muted small'), pfBox = el('div');
        var upd = function () {
          var v = readNum(pr); v = v == null && !M.cost ? ln.listPrice : v;
          withVat.textContent = (M.vat && v != null ? L('السعر مع الضريبة: ', 'Price with VAT: ') + money(v * 1.15) : '') +
            (!M.cost && ln.cost && costOk() ? (M.vat && v != null ? ' · ' : '') + L('التكلفة: ', 'Cost: ') + money(ln.cost) + (v != null && v < ln.cost ? ' ⚠' : '') : '');
          // the profit as it is typed: (price × quantity − discount) − cost × quantity
          pfBox.textContent = '';
          if (M.who === 'cust' && costOk()) {
            var n = readNum(qn), dsc = readNum(dc) || 0;
            if (n == null) n = ln.qty;
            var pf = profitOf(v, n, dsc, ln.cost);
            if (pf != null) pfBox.appendChild(profitEl(pf, (Number(v) || 0) * n - dsc));
          }
        };
        if (!M.transfer) { add(p, withVat, pfBox); pr.addEventListener('input', upd); qn.addEventListener('input', upd); dc.addEventListener('input', upd); upd(); }
        var ok = el('button', 'btn', L('حفظ', 'Save')), del = el('button', 'btn ghost', L('حذف الصنف', 'Remove the item'));
        ok.addEventListener('click', function () {
          var n = readNum(qn), v = readNum(pr), dsc = readNum(dc);
          if (!(n > 0)) { toast(L('اكتب كمية صحيحة', 'Type a valid quantity')); return; }
          if (lim != null && n > lim + 1e-9) { toast(noStockMsg(lim), 3500); return; }
          if (v != null && !(v >= 0)) { toast(L('اكتب سعراً صحيحاً', 'Type a valid price')); return; }
          ln.qty = n; ln.price = v; ln.disc = dsc > 0 ? dsc : 0; ln.err = '';
          save(); closeSheet(); draw();
        });
        del.addEventListener('click', function () { dr.lines.splice(i, 1); save(); closeSheet(); draw(); });
        add(p, ok, del);
      });
    }
    view.appendChild(spinner());
    var lists = [codeList('INV_WarehouseNames', '0').then(function (a) { whs = a; }, function () { whs = []; })];
    if (M.sm) lists.push(codeList('INV_SalesmanNames', '').then(function (a) { sms = a; }, function () { sms = []; }));
    if (arg && M.who === 'cust') {
      lists.push(post(CUST + '/LoadRec', "{ 'key' : '" + q(arg) + "'}").then(function (o) {
        o = (Array.isArray(o) ? o[0] : o) || {};
        if (o.CustomerCode) { cxLearn(o); dr.cust = { code: String(o.CustomerCode), name: String(o.CustomerName || '').trim(), vat: String(o.VATNumber || '').trim(), stop: !!o.StopDealing }; dr.cat = ''; save(); }
      }, function () { /* keep the draft's customer */ }));
    }
    Promise.all(lists).then(function () {
      applyLocks();
      draw();
      if (kept) { refresh(); fillLineCosts(); }   // a draft from before: its stock may have changed since
    });
  }

  /* from the invoice: a stock transfer INTO the invoice's branch for what it is short of. The stock of each
     item in every branch is read first (SMACC's item card call) and the branch with most of it is suggested. */
  function transferSheet(dr, whs) {
    if (countOpen()) { toast(L('التحويل من الفاتورة يعرض المخزون، فهو متوقف أثناء الجرد', 'A transfer from the invoice shows stock, so it is off during the stock count'), 5000); return; }
    var stl = lockFor('st');
    var cur = loadDraft('st');
    var start = function (from, lines) {
      var st = { kind: 'st', lines: lines, sm: '', wh: from, whName: (whByCode(whs, from) || {}).name || '', to: dr.wh, pay: '1', cat: '', notes: '',
        ref: (dr.cust && dr.cust.code !== '2' ? dr.cust.name : L('فاتورة مبيعات', 'Sales invoice')).slice(0, 30), fromInv: 1 };
      saveDraft(st);
      closeSheet();
      go('new/st');
    };
    if (stl.whOff && stl.wh === dr.wh) {
      toast(L('SMACC يسمح لمستخدمك بالتحويل من فرعه فقط. اطلب التحويل من الفرع الآخر.', 'SMACC lets your user transfer only out of its own branch. Ask the other branch to transfer.'), 6000);
      return;
    }
    if (!dr.lines.length) { start(stl.whOff ? stl.wh : '', []); return; }
    openSheet(function (p) {
      add(p, el('h3', null, L('تحويل مخزون إلى ', 'Transfer stock to ') + (dr.whName || dr.wh)));
      var prog = el('div', 'muted small center-t'), box = el('div');
      box.appendChild(spinner());
      add(p, prog, box);
      var want = dr.lines.map(function (ln) { return ln.stock == null ? 0 : Math.max(0, Math.round((ln.qty - Math.max(0, ln.stock)) * 1000) / 1000); });
      var by = [], i = 0;
      var live = function () { return document.body.classList.contains('sheet') && p.contains(box); };
      (function next() {
        if (!live()) return;
        if (i >= dr.lines.length) { draw(); return; }
        prog.textContent = L('مخزون الفروع… ', 'Stock in the branches… ') + (i + 1) + ' / ' + dr.lines.length;
        var j = i;
        allStock(dr.lines[j].code, whs).then(function (m) { by[j] = m; }, function () { by[j] = {}; }).then(function () { i++; next(); });
      })();
      function draw() {
        prog.textContent = '';
        box.textContent = '';
        dr.lines.forEach(function (ln, j) { if (ln.stock == null && by[j]) want[j] = Math.max(0, Math.round((ln.qty - Math.max(0, by[j][dr.wh] || 0)) * 1000) / 1000); });
        var others = whs.filter(function (w) { return w.code !== dr.wh && (!stl.whOff || w.code === stl.wh); });
        var score = function (w) { return dr.lines.reduce(function (s, ln, j) { return s + Math.min(want[j] || 0, Math.max(0, (by[j] || {})[w.code] || 0)); }, 0); };
        others.sort(function (a, b) { return score(b) - score(a); });
        if (!others.length) { box.appendChild(note('bad', L('لا يوجد فرع آخر للتحويل منه', 'No other branch to transfer from'))); return; }
        var from = others[0].code;
        var sel = selectEl(others.map(function (w) { return [w.code, w.name]; }), from);
        var lc = el('div', 'card lines');
        sel.addEventListener('change', function () { from = sel.value; drawLines(); });
        function drawLines() {
          lc.textContent = '';
          dr.lines.forEach(function (ln, j) {
            var m = by[j] || {}, there = m[from];
            var elsewhere = others.filter(function (w) { return w.code !== from && (m[w.code] || 0) > 0; }).map(function (w) { return w.name + ' ' + qty(m[w.code]); }).join(' · ');
            add(lc, add(el('div', 'line'),
              add(el('div', 'row'), el('div', 'grow', ln.name), stepper(want[j], null, function (n) { want[j] = n; drawLines(); })),
              add(el('div', 'row muted small wrap'), ltr(ln.code), el('span', 'grow'),
                add(el('span'), document.createTextNode(L('هنا ', 'Here ')), ltr(qty(m[dr.wh] != null ? m[dr.wh] : ln.stock || 0)), document.createTextNode(' · ' + L('في فرع التحويل ', 'In the other branch ')),
                  there == null ? document.createTextNode('—') : (there < want[j] ? add(el('span', 'pill bad'), ltr(qty(there))) : ltr(qty(there))))),
              elsewhere ? el('div', 'muted small', L('متوفر أيضاً: ', 'Also in: ') + elsewhere) : null));
          });
        }
        add(box, field(L('من فرع', 'From branch'), sel), lc);
        drawLines();
        if (cur && cur.lines && cur.lines.length && !cur.fromInv) box.appendChild(note('warn', L('ستُستبدل مسودة التحويل الحالية (', 'This replaces the current transfer draft (') + cur.lines.length + L(' صنف)', ' items)')));
        box.appendChild(btnOf('', L('إنشاء التحويل', 'Make the transfer'), function () {
          var lines = [];
          dr.lines.forEach(function (ln, j) {
            if (want[j] > 0) lines.push({ code: ln.code, name: ln.name, qty: want[j], listPrice: ln.listPrice, price: null, disc: 0, stock: (by[j] || {})[from] != null ? by[j][from] : null });
          });
          if (!lines.length) { toast(L('اختر كمية صنف واحد على الأقل', 'Choose a quantity for at least one item')); return; }
          start(from, lines);
        }));
      }
    });
  }

  /* the review: SMACC fills in its page and works everything out; nothing is saved until "Save" */
  function busySheet(p, text, onCancel) {
    p.textContent = '';
    var line = el('div', 'muted small', '');
    add(p, add(el('div', 'center'), spinner(), el('div', null, text), line));
    sheetLock = onCancel || true;
    if (onCancel) {
      var c = el('button', 'btn ghost', L('إلغاء', 'Cancel'));
      c.addEventListener('click', onCancel);
      p.appendChild(c);
    }
    return line;
  }
  function failSheet(p, msg, back) {
    sheetLock = false;
    p.textContent = '';
    add(p, el('h3', null, L('لم يكتمل', 'Not finished')), note('bad', msg || L('حدث خطأ', 'Something went wrong')));
    var b = el('button', 'btn', L('رجوع', 'Back'));
    b.addEventListener('click', function () { closeSheet(); if (back) back(); });
    p.appendChild(b);
  }
  function headSteps(kind, dr, cat) {
    if (kind === 'si' || kind === 'sq') {
      var s = [{ sel: '#cpBulk_cpForm_SalesmanCode', val: dr.sm, op: 'blur' }, { sel: '#cpBulk_cpForm_CustomerCode', val: dr.cust.code, op: 'blur' },
        { sel: '#cpBulk_cpForm_WarehouseCode', val: dr.wh, op: 'blur' }];
      if (kind === 'si') s.push({ sel: '#PaymentType', val: dr.pay, op: 'change' });
      s.push({ sel: '#cpBulk_cpForm_TaxCategoryCode', val: cat, op: 'change' });
      if (dr.notes) s.push({ sel: '#cpBulk_cpForm_Instructions', val: dr.notes, op: 'type' });
      return s;
    }
    if (kind === 'pi') {
      var t = [{ sel: '#cpBulk_cpForm_SupplierCode', val: dr.sup.code, op: 'blur' }, { sel: '#cpBulk_cpForm_WarehouseName', val: dr.whName, op: 'blur' },
        { sel: '#PaymentType', val: dr.pay, op: 'change' }];
      if (dr.ref) t.push({ sel: '#cpBulk_cpForm_ReferenceNumber', val: dr.ref, op: 'type' });
      if (dr.notes) t.push({ sel: '#cpBulk_cpForm_Instructions', val: dr.notes, op: 'type' });
      return t;
    }
    var u = [{ sel: '#cpBulk_cpForm_WarehouseCodeFrom', val: dr.wh, op: 'blur' }, { sel: '#cpBulk_cpForm_WarehouseCodeTo', val: dr.to, op: 'blur' }];
    if (dr.ref) u.push({ sel: '#cpBulk_cpForm_ReferenceNumber', val: dr.ref, op: 'type' });
    return u;
  }
  function readHead(kind, F) {   // what SMACC put in its header boxes
    var rows = [], bad = [];
    var need = function (label, v) { v = String(v || '').trim(); rows.push([label, v]); if (!v) bad.push(label); };
    if (kind === 'si' || kind === 'sq') {
      need(L('العميل', 'Customer'), F.val('#cpBulk_cpForm_CustomerName'));
      need(L('الفرع', 'Branch'), F.val('#cpBulk_cpForm_WarehouseName'));
      need(L('البائع', 'Salesman'), F.val('#cpBulk_cpForm_SalesmanName'));
      if (kind === 'si') rows.push([L('طريقة الدفع', 'Payment'), F.text('#PaymentType')]);
      rows.push([L('نوع الفاتورة', 'Invoice type'), F.text('#cpBulk_cpForm_TaxCategoryCode')]);
    } else if (kind === 'pi') {
      need(L('المورد', 'Supplier'), F.val('#cpBulk_cpForm_SupplierName'));
      rows.push([L('الرقم الضريبي', 'VAT number'), F.val('#cpBulk_cpForm_VATNumber')]);
      need(L('الفرع', 'Branch'), F.val('#cpBulk_cpForm_WarehouseName'));
      rows.push([L('طريقة الدفع', 'Payment'), F.text('#PaymentType')]);
      rows.push([L('رقم فاتورة المورد', 'Supplier\'s invoice'), F.val('#cpBulk_cpForm_ReferenceNumber')]);
    } else {
      need(L('من فرع', 'From'), F.val('#cpBulk_cpForm_WarehouseNameFrom'));
      need(L('إلى فرع', 'To'), F.val('#cpBulk_cpForm_WarehouseNameTo'));
      rows.push([L('رقم المرجع', 'Reference'), F.val('#cpBulk_cpForm_ReferenceNumber')]);
    }
    return { rows: rows, bad: bad, warn: [] };
  }
  function notesBack(F, notes, head) {   // the notes as SMACC holds them (some pages may have no notes box)
    if (!String(notes || '').trim()) return;
    var v = String(F.val('#cpBulk_cpForm_Instructions') || '').trim();
    if (v) head.rows.push([L('ملاحظات', 'Notes'), v]);
    else head.warn.push(L('لم يقبل SMACC الملاحظات في هذه الشاشة، لن تُحفظ', 'SMACC did not take the notes on this screen; they won\'t be saved'));
  }
  function reviewMake(kind, dr, o) {
    var F = formFor(kind);
    if (!F) { toast(L('حدّث التطبيق: هذه الشاشة تحتاج إصداراً أحدث', 'Update the app: this screen needs a newer version'), 4000); return; }
    var back = function () { F.cancel().catch(function () { /* ignore */ }); o.redraw(); };
    var stopped = false;
    openSheet(function (p) {
      var line = busySheet(p, L('SMACC يجهّز المستند…', 'SMACC is preparing the document…'), function () {
        stopped = true; closeSheet(); back();   // stops after the item SMACC is on; nothing was saved
      });
      (async function () {
        line.textContent = L('فتح صفحة SMACC…', 'Opening SMACC\'s page…');
        if (mk && mk.F === F && mk.pre) await mk.pre.catch(noop);   // opened in advance: wait for it, then use it
        if (stopped) return;
        await F.start(true);
        if (stopped) return;
        var lk = learnLocks(kind, F) || {};
        if (lk.whOff && lk.wh) dr.wh = lk.wh;
        if (lk.smOff && lk.sm) dr.sm = lk.sm;
        line.textContent = L('البيانات الأساسية…', 'Header…');
        await F.fill(headSteps(kind, dr, o.catOf()));
        var head = readHead(kind, F), fails = 0, notes = [];
        notesBack(F, dr.notes, head);
        for (var i = 0; i < dr.lines.length; i++) {
          if (stopped) return;
          var ln = dr.lines[i];
          line.textContent = L('الصنف ', 'Item ') + (i + 1) + L(' من ', ' of ') + dr.lines.length + ' · ' + ln.name;
          var r = await F.item({ code: ln.code, qty: ln.qty, price: ln.price, disc: ln.disc });
          ln.err = r.ok ? '' : (fmsg(r.msg) || L('لم يقبله SMACC', 'SMACC did not accept it'));
          if (!r.ok) fails++;
          else {
            if (r.priceLocked) notes.push(ln.name + ': ' + L('SMACC لا يسمح بتغيير السعر، استُخدم سعره', 'SMACC does not allow changing the price; its price is used'));
            if (r.note) notes.push(ln.name + ': ' + fmsg(r.note));
          }
          if (r.stock != null) ln.stock = r.stock;
        }
        if (stopped) return;
        saveDraft(dr);
        head.warn = head.warn.concat(notes);
        showReview(p, kind, dr, F, head, fails, back);
      })().catch(function (e) {
        if (stopped) return;
        if (e && e.auth) { closeSheet(); showLogin(); return; }
        failSheet(p, L('تعذر تجهيز المستند في SMACC: ', 'SMACC could not prepare the document: ') + fmsg((e && e.message) || ''), back);
      });
    });
  }
  function totalsCard(kind, tot, lines) {
    var tc = el('div', 'card');
    if (MAKE[kind].transfer) {
      kv(tc, L('عدد الأصناف', 'Items'), qty(tot.count != null ? tot.count : lines.length), true);
      kv(tc, L('الكمية', 'Quantity'), qty(tot.qty != null ? tot.qty : lines.reduce(function (s, x) { return s + x.qty; }, 0)), true);
      if (tot.grand != null) kv(tc, L('القيمة', 'Value'), money(tot.grand), true);
      return tc;
    }
    var net = tot.net != null ? tot.net : tot.grand;
    if (tot.disc) kv(tc, L('الخصم', 'Discount'), money(tot.disc), true);
    if (tot.vat != null) kv(tc, L('قبل الضريبة', 'Before VAT'), money((net || 0) - tot.vat), true);
    if (tot.vat != null) kv(tc, L('الضريبة', 'VAT'), money(tot.vat), true);
    kv(tc, L('الصافي', 'Net'), add(el('b'), ltr(money(net))));
    if (tot.rounded != null && Math.abs(tot.rounded - net) > 0.001) kv(tc, L('بعد التقريب', 'After rounding'), money(tot.rounded), true);
    if (tot.toPay != null && Math.abs(tot.toPay - net) > 0.001) kv(tc, L('المطلوب دفعه', 'To pay'), money(tot.toPay), true);
    return tc;
  }
  function linesCard(kind, lines) {
    var lc = el('div', 'card lines');
    lines.forEach(function (x) {
      var extra = [];
      if (x.disc) extra.push(L('خصم ', 'Discount ') + money(x.disc));
      if (x.vat) extra.push(L('ضريبة ', 'VAT ') + money(x.vat));
      var total = x.total || (MAKE[kind].transfer ? x.price * x.qty : 0);
      add(lc, add(el('div', 'line'),
        add(el('div', 'row'), el('div', 'grow', x.name || x.code), add(el('div', 'amt'), ltr(money(total)))),
        add(el('div', 'row muted small'), ltr(x.code), el('span', 'grow'),
          add(el('span'), ltr(qty(x.qty)), document.createTextNode(' '), x.unit ? el('span', null, x.unit) : null, document.createTextNode(' × '), ltr(money(x.price)))),
        extra.length ? el('div', 'muted small', extra.join(' · ')) : null));
    });
    return lc;
  }
  function showReview(p, kind, dr, F, head, fails, back) {
    sheetLock = false;
    p.textContent = '';
    var lines = F.lines(), tot = F.totals(), D = DOCS[kind];
    add(p, el('h3', null, L('مراجعة ', 'Review: ') + L(D.one[0], D.one[1])), el('div', 'muted small', L('هذه أرقام SMACC نفسها. لم يُحفظ شيء بعد.', 'These are SMACC\'s own figures. Nothing is saved yet.')));
    var problems = [];
    head.bad.forEach(function (b) { problems.push(L('لم يقبل SMACC: ', 'SMACC did not accept: ') + b); });
    if (fails) problems.push(L('أصناف لم يقبلها SMACC: ', 'Items SMACC did not accept: ') + fails + L(' (انظر الأسباب في الشاشة)', ' (reasons on the screen)'));
    if (!lines.length) problems.push(L('لا توجد أصناف في SMACC', 'No items in SMACC'));
    if (!fails && lines.length !== dr.lines.length) problems.push(L('عدد الأصناف في SMACC لا يطابق', 'SMACC has a different number of items'));
    // a seller: SMACC's own stock for each item, as its item window showed it just now
    if (kind === 'si' && capQty()) dr.lines.forEach(function (ln) { if (overStock(ln)) problems.push(ln.name + ': ' + L('الكمية ', 'quantity ') + qty(ln.qty) + ' · ' + noStockMsg(ln.stock)); });
    var warn = (head.warn || []).slice();
    // from a quotation: the invoice takes each item in SMACC's usual unit, the quotation may have used another
    if (lines.length === dr.lines.length) lines.forEach(function (x, i) {
      var ln = dr.lines[i];
      if (ln && ln.qunit && x.unit && ln.code === x.code && ln.qunit !== x.unit) warn.push(ln.name + ': ' + L('الوحدة في عرض السعر «', 'the quotation\'s unit is «') + ln.qunit + L('» وفي الفاتورة «', '», the invoice\'s is «') + x.unit + L('». راجع الكمية.', '». Check the quantity.'));
    });
    var hc = el('div', 'card');
    head.rows.forEach(function (r) { kv(hc, r[0], r[1] || '—'); });
    add(p, hc);
    if (problems.length) p.appendChild(note('bad', problems.join('\n')));
    if (warn.length) p.appendChild(note('warn', warn.join('\n')));
    var tcard = totalsCard(kind, tot, lines);
    if ((kind === 'si' || kind === 'sq') && costOk() && tot.vat != null) {   // profit on SMACC's own figures
      var cost = 0, miss = 0, byCode = {};
      dr.lines.forEach(function (ln) { if (ln.cost > 0) byCode[ln.code] = ln.cost; });
      lines.forEach(function (x) { if (byCode[x.code]) cost += byCode[x.code] * x.qty; else miss++; });
      var before = (tot.net != null ? tot.net : tot.grand || 0) - tot.vat;
      if (lines.length && miss < lines.length) {
        kv(tcard, L('الربح (قبل الضريبة ناقص متوسط التكلفة)', 'Profit (before VAT minus average cost)'), profitEl(before - cost, before, 'b'));
        if (miss) tcard.appendChild(el('div', 'muted small', L('لم يُحسب ', 'Not counted: ') + miss + L(' صنف بلا تكلفة معروفة', ' item(s) with no known cost')));
      }
    }
    add(p, el('h2', null, L('الأصناف', 'Items') + ' (' + lines.length + ')'), linesCard(kind, lines), el('h2', null, L('الإجمالي', 'Totals')), tcard);
    var row = el('div', 'row2');
    var sv = el('button', 'btn', L('حفظ في SMACC', 'Save in SMACC')), bk = el('button', 'btn ghost', L('رجوع للتعديل', 'Back to edit'));
    if (problems.length) { sv.disabled = true; sv.style.opacity = '.45'; }
    bk.addEventListener('click', function () { closeSheet(); back(); });
    sv.addEventListener('click', function () { if (!problems.length) saveMade(p, kind, F, dr, tot, back); });
    add(p, add(row, bk, sv));
  }
  function saveMade(p, kind, F, dr, tot, back) {
    var saving = L('جارٍ الحفظ في SMACC…', 'Saving in SMACC…'), wait = L('لا تغلق التطبيق', 'Don\'t close the app');
    busySheet(p, saving).textContent = wait;
    Promise.resolve().then(function () {
      return F.save(function (qn, answer) {   // SMACC asks something in its own window: same question, same buttons
        sheetLock = true;
        p.textContent = '';
        add(p, el('h3', null, qn.title || 'SMACC'), note('warn', qn.text || ''));
        qn.buttons.forEach(function (b, i) {
          var x = el('button', i ? 'btn ghost' : 'btn', b);
          x.addEventListener('click', function () { busySheet(p, saving).textContent = wait; answer(i); });
          p.appendChild(x);
        });
      });
    }).catch(function (e) {
      return { ok: false, auth: !!(e && e.auth), unsure: false, msg: (e && e.message) || '' };
    }).then(function (r) {
      sheetLock = false;
      if (r.ok) { savedSheet(p, kind, r, dr, tot); return; }
      if (r.auth) { closeSheet(); dropForm(); showLogin(L('انتهت الجلسة. افتح القائمة وتأكد هل حُفظ المستند قبل الحفظ مرة أخرى.', 'Signed out. Open the list and check whether it was saved before saving again.')); return; }
      p.textContent = '';
      if (r.unsure) {
        dropForm();
        sheetLock = function () { closeSheet(); go('docs/' + kind); };
        add(p, el('h3', null, L('غير مؤكد', 'Not sure')), note('warn', L('لم يصل رد واضح من SMACC. افتح القائمة وتأكد هل حُفظ المستند قبل أن تحاول مرة أخرى.', 'SMACC gave no clear answer. Open the list and check whether it was saved before you try again.') + (r.msg ? '\n' + fmsg(r.msg) : '')));
        var lb = el('button', 'btn', L('فتح القائمة', 'Open the list'));
        lb.addEventListener('click', sheetLock);
        p.appendChild(lb);
        return;
      }
      add(p, el('h3', null, L('لم يُحفظ', 'Not saved')), note('bad', r.minus ? minusMsg(r.minus, countOpen()) : fmsg(r.msg || r.notes) || L('لم يحفظ SMACC المستند', 'SMACC did not save it')));
      var b = el('button', 'btn', L('رجوع للتعديل', 'Back to edit'));
      b.addEventListener('click', function () { closeSheet(); back(); });
      p.appendChild(b);
    });
  }
  function savedSheet(p, kind, r, dr, tot) {
    var D = DOCS[kind], no = r.no;
    try { localStorage.removeItem(draftKey(kind)); } catch (e) { /* ignore */ }
    try {
      if (dr && !MAKE[kind].ret) localStorage.setItem('zodapp|last|' + kind, JSON.stringify({ sm: dr.sm, wh: dr.wh, whName: dr.whName, to: dr.to, pay: dr.pay }));
    } catch (e) { /* ignore */ }
    // the screen under this sheet still shows what was just saved: leaving the sheet always starts a new one
    var leave = function (then) { return function () { closeSheet(); dropForm(); then(); }; };
    var again = leave(function () { freshNew(kind); });
    sheetLock = again;
    p.textContent = '';
    add(p, el('div', 'done-mark', '✓'), add(el('h3', 'center-t'), document.createTextNode(L('تم الحفظ: ', 'Saved: ')), ltr(no || '')));
    if (tot) { var net = tot.net != null ? tot.net : tot.grand; if (net != null) p.appendChild(add(el('div', 'center-t amt'), ltr(money(tot.rounded != null ? tot.rounded : net)))); }
    var warn = String(r.notes || '').split('\n').filter(function (t) { return t && !/تم الحفظ|بنجاح|success/i.test(t); }).join('\n');
    if (warn) p.appendChild(note('warn', warn));
    if (r.offline) p.appendChild(note('warn', L('حفظه SMACC بدون إرسال فوري للهيئة', 'SMACC saved it without sending it to ZATCA right away')));
    if (D.print && no) printRow(p, kind, no);
    if (kind === 'st' && dr && dr.fromInv) p.appendChild(btnOf('', L('رجوع للفاتورة', 'Back to the invoice'), leave(function () { go('new/si'); })));
    if (no) { var ob = el('button', 'btn ghost', L('فتح المستند', 'Open it')); ob.addEventListener('click', leave(function () { go('doc/' + kind + '/' + encodeURIComponent(no)); })); p.appendChild(ob); }
    var nb = el('button', 'btn ghost', L('مستند جديد', 'New one'));
    nb.addEventListener('click', again);
    p.appendChild(nb);
  }

  /* returns: the invoice is loaded by SMACC's own search (only what is left to return), then quantities */
  function screenReturn(kind, arg, alive) {
    var M = MAKE[kind];
    setBar(L(M.ar, M.en), true);
    var F = formFor(kind);
    if (!arg) {
      var c = el('div', 'card'), inp = el('input');
      inp.dir = 'ltr'; inp.placeholder = kind === 'sr' ? 'INV-110000' : '0002-1000';
      try { inp.value = sessionStorage.getItem('zodapp|retno|' + kind) || ''; } catch (e) { /* ignore */ }
      var b = el('button', 'btn', L('تحميل الفاتورة', 'Load the invoice'));
      var goNo = function () {
        var no = latin(inp.value).trim().toUpperCase();
        if (!no) { toast(L('اكتب رقم الفاتورة', 'Type the invoice number')); return; }
        try { sessionStorage.setItem('zodapp|retno|' + kind, no); } catch (e) { /* ignore */ }
        location.replace('#/new/' + kind + '/' + encodeURIComponent(no));
      };
      b.addEventListener('click', goNo);
      inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') goNo(); });
      add(c, field(L('رقم الفاتورة الأصلية', 'Original invoice number'), inp), b);
      add(view, c, el('div', 'muted small', L('أو افتح الفاتورة من القائمة واضغط «عمل مرتجع».', 'Or open the invoice from the list and tap "Make a return".')));
      setTimeout(function () { inp.focus(); }, 150);
      return;
    }
    if (!F) { add(view, note('bad', L('حدّث التطبيق: هذه الشاشة تحتاج إصداراً أحدث', 'Update the app: this screen needs a newer version'))); return; }
    var box = el('div');
    add(view, box);
    add(box, add(el('div', 'center'), spinner(), el('div', null, L('SMACC يحمّل الفاتورة ', 'SMACC is loading invoice ') + arg + '…')));
    F.start().then(function () { return F.loadInvoice(arg); }).then(function (r) {
      if (!alive()) return;
      box.textContent = '';
      if (!r.ok) {
        add(box, note('bad', (fmsg(r.msg) || L('لم تُحمَّل أصناف الفاتورة', 'The invoice\'s items did not load')) +
          (kind === 'sr' ? '\n' + L('تأكد من الرقم. لا يسمح SMACC بإرجاع فاتورة لم تُرسل بعد إلى هيئة الزكاة (غالباً فواتير اليوم)، ولا فاتورة أُرجعت بالكامل.',
            'Check the number. SMACC does not allow a return for an invoice not yet sent to ZATCA (often today\'s invoices), or one returned in full.') : '')));
        var ob = el('button', 'btn ghost', L('رقم آخر', 'Another number'));
        ob.addEventListener('click', function () { location.replace('#/new/' + kind); });
        box.appendChild(ob);
        return;
      }
      drawReturn(box, kind, arg, r, F, alive);
    }).catch(function (e) {
      if (!alive()) return;
      if (e && e.auth) { showLogin(); return; }
      box.textContent = '';
      add(box, note('bad', L('تعذر فتح صفحة المرتجع في SMACC: ', 'Could not open SMACC\'s return page: ') + ((e && e.message) || '')));
      var rb = el('button', 'btn', L('إعادة المحاولة', 'Try again'));
      rb.addEventListener('click', function () { dropForm(); render(); });
      box.appendChild(rb);
    });
  }
  function drawReturn(box, kind, no, r, F, alive) {
    var M = MAKE[kind], h = r.head;
    var qs = r.lines.map(function (l) { return l.avail > 0 ? l.avail : 0; });
    var reasons = (h.reasons || []).filter(function (o) { return o[0] && o[0] !== '0'; });
    var st = { reason: reasons.some(function (o) { return o[0] === '4'; }) ? '4' : (reasons[0] ? reasons[0][0] : ''), pay: h.pay, notes: '' };
    function draw() {
      if (!alive()) return;
      var y = view.scrollTop;
      box.textContent = '';
      var top = el('div', 'card');
      var a = add(el('span', 'link'), ltr(no));
      a.addEventListener('click', function () { go('doc/' + M.ret + '/' + encodeURIComponent(no)); });
      kv(top, L('الفاتورة', 'Invoice'), a);
      kv(top, kind === 'sr' ? L('العميل', 'Customer') : L('المورد', 'Supplier'), kind === 'sr' ? h.customer : h.supplier);
      kv(top, L('الرقم الضريبي', 'VAT number'), h.vat, true);
      kv(top, L('الفرع', 'Branch'), h.branch);
      kv(top, L('التاريخ', 'Date'), h.date, true);
      if (reasons.length) {
        var rs = selectEl(reasons, st.reason);
        rs.addEventListener('change', function () { st.reason = rs.value; });
        top.appendChild(field(L('سبب الإرجاع', 'Reason'), rs));
      }
      if ((h.payOptions || []).length) {
        var ps = selectEl(h.payOptions, st.pay);
        ps.addEventListener('change', function () { st.pay = ps.value; });
        top.appendChild(field(L('طريقة الدفع', 'Payment'), ps));
      }
      var nt = el('textarea'); nt.value = st.notes;
      nt.addEventListener('input', function () { st.notes = nt.value; });
      top.appendChild(field(L('ملاحظات', 'Notes'), nt));
      add(box, top);
      var allBtn = el('button', 'chip', L('إرجاع الكل', 'Return all')), noneBtn = el('button', 'chip', L('لا شيء', 'None'));
      allBtn.addEventListener('click', function () { qs = r.lines.map(function (l) { return l.avail > 0 ? l.avail : 0; }); draw(); });
      noneBtn.addEventListener('click', function () { qs = r.lines.map(function () { return 0; }); draw(); });
      add(box, add(el('div', 'row'), el('h2', 'grow', L('الأصناف', 'Items') + ' (' + r.lines.length + ')'), noneBtn, allBtn));
      var lc = el('div', 'card lines');
      r.lines.forEach(function (l, i) {
        var line = el('div', 'line');
        add(line, add(el('div', 'row'), el('div', 'grow', l.name || l.code),
          l.avail > 0 ? stepper(qs[i], l.avail, function (n) { qs[i] = n; draw(); }) : el('span', 'pill zero', L('أُرجع بالكامل', 'Fully returned'))),
          add(el('div', 'row muted small'), ltr(l.code), el('span', 'grow'),
            add(el('span'), document.createTextNode(L('المتاح ', 'Left ')), ltr(qty(l.avail || 0)), document.createTextNode(' · '), ltr(money(l.price)))));
        lc.appendChild(line);
      });
      add(box, lc);
      var go1 = el('button', 'btn', L('مراجعة وحفظ', 'Review and save'));
      go1.addEventListener('click', function () {
        if (!qs.some(function (x) { return x > 0; })) { toast(L('اختر كمية صنف واحد على الأقل', 'Choose a quantity for at least one item')); return; }
        if (!document.body.classList.contains('sheet')) reviewReturn(kind, F, qs, st, draw);
      });
      add(box, go1);
      view.scrollTop = y;
    }
    draw();
  }
  function reviewReturn(kind, F, qs, st, redraw) {
    openSheet(function (p) {
      var line = busySheet(p, L('SMACC يحسب المرتجع…', 'SMACC is working out the return…'));
      (async function () {
        var steps = [];
        if (st.reason) steps.push({ sel: '#cpBulk_cpForm_ReturnReason', val: st.reason, op: 'change' });
        if (st.pay) steps.push({ sel: '#PaymentType', val: st.pay, op: 'change' });
        if (st.notes) steps.push({ sel: '#cpBulk_cpForm_Instructions', val: st.notes, op: 'type' });
        await F.fill(steps);
        line.textContent = L('الكميات…', 'Quantities…');
        var lines = await F.setReturn(qs);
        var bad = [];
        lines.forEach(function (l, i) { if (Math.abs(l.qty - (qs[i] || 0)) > 0.00001) bad.push((l.name || l.code) + ': ' + qty(l.qty) + L(' بدل ', ' instead of ') + qty(qs[i] || 0)); });
        var used = lines.filter(function (l) { return l.qty > 0; });
        var head = { rows: [[L('سبب الإرجاع', 'Reason'), F.text('#cpBulk_cpForm_ReturnReason')], [L('طريقة الدفع', 'Payment'), F.text('#PaymentType')]].filter(function (x) { return x[1]; }), bad: [], warn: [] };
        notesBack(F, st.notes, head);
        if (bad.length) head.bad.push(L('كميات غيّرها SMACC: ', 'Quantities SMACC changed: ') + bad.join('، '));
        sheetLock = false;
        p.textContent = '';
        var D = DOCS[kind], tot = F.totals();
        add(p, el('h3', null, L('مراجعة ', 'Review: ') + L(D.one[0], D.one[1])), el('div', 'muted small', L('هذه أرقام SMACC نفسها. لم يُحفظ شيء بعد.', 'These are SMACC\'s own figures. Nothing is saved yet.')));
        var hc = el('div', 'card');
        head.rows.forEach(function (r) { kv(hc, r[0], r[1]); });
        if (head.rows.length) p.appendChild(hc);
        if (head.bad.length) p.appendChild(note('bad', head.bad.join('\n')));
        if (head.warn.length) p.appendChild(note('warn', head.warn.join('\n')));
        add(p, el('h2', null, L('الأصناف المرتجعة', 'Items returned') + ' (' + used.length + ')'), linesCard(kind, used), el('h2', null, L('الإجمالي', 'Totals')), totalsCard(kind, tot, used));
        var row = el('div', 'row2'), sv = el('button', 'btn', L('حفظ في SMACC', 'Save in SMACC')), bk = el('button', 'btn ghost', L('رجوع للتعديل', 'Back to edit'));
        if (head.bad.length || !used.length) { sv.disabled = true; sv.style.opacity = '.45'; }
        bk.addEventListener('click', function () { closeSheet(); redraw(); });
        sv.addEventListener('click', function () { if (!sv.disabled) saveMade(p, kind, F, null, tot, redraw); });
        add(p, add(row, bk, sv));
      })().catch(function (e) {
        if (e && e.auth) { closeSheet(); showLogin(); return; }
        failSheet(p, L('تعذر تجهيز المرتجع في SMACC: ', 'SMACC could not prepare the return: ') + ((e && e.message) || ''), redraw);
      });
    });
  }

  /* a customer's invoices: the invoices screen opens with the name already searched */
  var docs0 = screenDocs;
  screenDocs = function (kind, alive) {
    docs0(kind, alive);
    var f = sessionStorage.getItem('zodapp|find');
    if (!f) return;
    sessionStorage.removeItem('zodapp|find');
    var inp = view.querySelector('.search input');
    if (inp) { inp.value = f; inp.dispatchEvent(new Event('input')); }
  };

  /* ---------- barcodes for items (SMACC's "إضافة باركود" on the item card) ----------
     A barcode scanned for an item is linked at once, with no button (owner, 17/12/2026: "we just need the barcode
     added once scanned in the background no need to click link"): scanned in the item's window, or an unknown
     barcode scanned first and the item then picked by name. Each link waits in a queue on this phone and is put
     into SMACC one at a time with SMACC's own item card page (form.js icAddBarcode, out of sight), then read back
     from SMACC. SMACC's item search finds items by these barcodes, on every phone and on the PC.
     SMACC takes a barcode on one item only ("باركود يجب أن تكون فريدة", tried on its page 17/12/2026): a barcode
     that is on another item already is kept here as 'dup' with both items, for the office's file. A login that may
     not change items: 'office', only in the file.
     st: wait, busy, ok (had: it was there already), dup (oc, on: the other item), office, err. */
  var BCQ_KEY = 'zodapp|bcq', NOED_KEY = 'zodapp|noedit', BCQ = [], bcF = null, bcBusy = false, bcIdleT = 0, bcQuietT = 0, scanBusy = false, bcWatchers = [];
  try { BCQ = JSON.parse(localStorage.getItem(BCQ_KEY) || '[]') || []; } catch (e) { BCQ = []; }
  BCQ = BCQ.filter(function (x) { return x.st !== 'ok' || x.t > Date.now() - 10 * 864e5; });   // a whole branch's count stays, old ones go
  // the app stopped while it was being saved, or no clear answer: tried again (SMACC is read first)
  BCQ.forEach(function (x) { if (x.st === 'busy' || x.st === 'unsure') { x.st = 'wait'; x.msg = ''; } if (x.st === 'wait') { x.nt = 0; x.tries = 0; } delete x.undo; });
  function canLink() { return can('itemcardmasterpage'); }
  /* Build 24: item name changes and barcode deletes (owner 25/12/2026: "we should be able to edit names and delete wrong
     barcodes through the app"), one at a time with the barcode links on SMACC's own item card page (form.js icSetName,
     icDelBarcode). Only on phones the owner gave the right on the dashboard (xOn nm / bx) and logins SMACC lets change items.
     k = 'nm' (nw = the new name) or 'bx' (bc = the barcode to delete). */
  var NMQ_KEY = 'zodapp|nmq', NMQ = [];
  try { NMQ = JSON.parse(localStorage.getItem(NMQ_KEY) || '[]') || []; } catch (e) { NMQ = []; }
  NMQ.forEach(function (x) { if (x.st === 'busy') { x.st = 'unsure'; x.msg = ''; } });   // the app stopped in the middle: read again before anything
  function nmqChanged() { NMQ = NMQ.filter(function (x) { return x.st !== 'ok' || x.at > Date.now() - 3 * 864e5; }).slice(-100); try { localStorage.setItem(NMQ_KEY, JSON.stringify(NMQ)); } catch (e) { /* ignore */ } bcqChanged(); }
  function canName() { return canLink() && !noEdit() && xOn('nm'); }
  function canBcDel() { return canLink() && !noEdit() && xOn('bx'); }
  function nmJob(k, it, v) {   // queued; the same item + barcode / name again = the job already there
    var had = NMQ.filter(function (x) { return x.k === k && x.code === it.code && (x.st === 'wait' || x.st === 'busy') && (k === 'nm' || bcSame(x.bc, v)); })[0];
    if (had) { if (k === 'nm') had.nw = v; nmqChanged(); return had; }
    var j = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5), k: k, code: it.code, name: it.name, st: 'wait', t: Date.now() };
    if (k === 'nm') j.nw = v; else j.bc = v;
    NMQ.push(j);
    nmqChanged();
    bcRun();
    return j;
  }
  function nmNow(code) {   // a name changed from here: shown until SMACC's own search has it (a failed one for 10 min)
    var j = NMQ.filter(function (x) { return x.k === 'nm' && x.code === code; }).pop(), now = Date.now();
    return j && (j.st === 'ok' ? j.at > now - 1800000 : j.st === 'err' ? j.t > now - 600000 : true) ? j : null;
  }
  function itemTitle(it) {   // the item's name at the top of its window, with «تعديل الاسم» for phones the owner allowed (build 24)
    var w = el('div', 'ititle'), j0 = nmNow(it.code), h = el('h3', 'grow', j0 && j0.st !== 'err' ? j0.nw : it.name), head = add(el('div', 'row'), h), ed = el('div'), st = el('div');
    w.appendChild(head);
    if (canName()) {
      var pen = el('button', 'chip', L('✎ تعديل الاسم', '✎ Edit name'));
      pen.type = 'button';
      pen.addEventListener('click', function () {
        ed.textContent = '';
        var inp = el('input');
        inp.type = 'text'; inp.value = h.textContent; inp.maxLength = 250; inp.setAttribute('enterkeyhint', 'done');
        var save = function () {
          var v = inp.value.replace(/\s+/g, ' ').trim();
          if (!v) { inp.focus(); return; }
          ed.textContent = '';
          if (v === h.textContent) return;
          nmJob('nm', it, v); draw();
        };
        inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); save(); } });
        add(ed, field(L('الاسم الجديد في SMACC', 'New name in SMACC'), inp),
          add(el('div', 'row2'), btnOf('', L('حفظ في SMACC', 'Save in SMACC'), save), btnOf('ghost', L('إلغاء', 'Cancel'), function () { ed.textContent = ''; })));
        inp.focus(); inp.select();
      });
      head.appendChild(pen);
    }
    var draw = function () {
      var j = nmNow(it.code);
      st.textContent = '';
      if (!j) return;
      h.textContent = j.st === 'err' ? it.name : j.nw;
      add(st, add(el('div', 'row small'), document.createTextNode(L('الاسم الجديد: ', 'New name: ')), el('span', 'grow', j.nw), bcPill(j)));
      if (j.st === 'err' && j.msg) st.appendChild(el('div', 'small pre badc', j.msg));
    };
    draw();
    bcWatch(draw, function () { return w.isConnected; });
    add(w, ed, st);
    return w;
  }
  function bcCheckOk(v) {   // EAN-8, UPC-A, EAN-13, GTIN-14: the last digit checks the others, so a misread number fails (13 went into SMACC on 24-25/12)
    v = String(v || '');
    if (!/^\d+$/.test(v) || [8, 12, 13, 14].indexOf(v.length) < 0) return true;
    var sum = 0;
    for (var i = v.length - 2, k = 0; i >= 0; i--, k++) sum += (+v.charAt(i)) * (k % 2 ? 1 : 3);
    return (10 - sum % 10) % 10 === +v.charAt(v.length - 1);
  }
  function loginName() { try { return localStorage.getItem('zodapp|user') || ''; } catch (e) { return ''; } }
  function noEdit() {   // SMACC showed this login no edit button on the item card (asked again after 12 hours)
    try { var n = JSON.parse(localStorage.getItem(NOED_KEY) || 'null'); return !!n && n.u === loginName() && Date.now() - n.t < 12 * 3600000; } catch (e) { return false; }
  }
  function bcKey(t) { return latin(String(t == null ? '' : t)).trim(); }
  function bcValid(t) { return /^[A-Za-z0-9\/-]{3,40}$/.test(t); }
  function bcSame(a, b) { return String(a).toLowerCase() === String(b).toLowerCase(); }
  function bcqChanged() {
    try { localStorage.setItem(BCQ_KEY, JSON.stringify(BCQ.slice(-1500))); } catch (e) { /* ignore */ }
    bcWatchers = bcWatchers.filter(function (w) { if (!w.alive()) return false; try { w.fn(); } catch (e) { /* ignore */ } return true; });
  }
  function bcWatch(fn, alive) { bcWatchers.push({ fn: fn, alive: alive }); }
  function bcQueued(bc) { for (var i = BCQ.length - 1; i >= 0; i--) { var x = BCQ[i]; if (bcSame(x.bc, bc) && x.st !== 'err') return x; } return null; }
  function bcItems(bc) {   // the items this barcode was scanned for on this phone; two when SMACC has it on another one
    var a = [], put = function (code, name) { if (code && !a.some(function (y) { return y.code === code; })) a.push({ code: code, name: name || code }); };
    BCQ.forEach(function (x) {
      if (!bcSame(x.bc, bc) || x.st === 'err' || (x.st === 'dup' && x.t < Date.now() - 864e5)) return;
      if (x.st === 'ok' && x.at < Date.now() - 1800000) return;   // SMACC answers for it by now (the office may have moved it to another item)
      put(x.code, x.name);
      if (x.st === 'dup') put(x.oc, x.on);
    });
    return a;
  }
  function bcFor(cnt, code) { return BCQ.filter(function (y) { return y.cnt === cnt && y.code === code && !y.had; }); }   // scanned for an item during a count
  function itemBarcodes(code, bg) {   // the barcodes SMACC holds for an item (its item card's own call)
    return post('/Inventory/ItemCardMasterPage.aspx/GetItemCardCodesExtendedByItemCode', "{ 'itemCode' : '" + q(code) + "'}", bg).then(function (a) {
      return (Array.isArray(a) ? a : []).map(function (x) { return String(x.ItemCardCode || '').trim(); }).filter(Boolean);
    });
  }
  function bcWhere(j, rows) {   // SMACC's answer for a barcode → null (free), or where it is already
    var ex = j.cnt ? expOf(j.cnt) : null, al = (ex && ex.al) || {}, same = false, other = null;
    var like = function (a, b) { a = String(a || ''); b = String(b || ''); return !!a && !!b && (a === b || a.indexOf(b + ' - ') === 0 || b.indexOf(a + ' - ') === 0); };
    rows.forEach(function (r) {   // an item whose unit code is this barcode comes back with the barcode as its code
      var code = al[r.code] || r.code;
      if (code === j.code || (bcSame(r.code, j.bc) && like(r.name, j.name))) same = true;
      else if (!other) other = { code: code, name: r.name };
    });
    return same ? { ok: true, already: true } : other ? { ok: false, dup: true, oc: other.code, on: other.name } : null;
  }
  function bcDupText(x) {
    return x.on ? L('هذا الباركود موجود في SMACC على صنف آخر: ', 'SMACC has this barcode on another item: ') + x.on + (x.oc ? ' (' + x.oc + ')' : '') + L('. SMACC لا يقبله على صنفين، فسُجّل في ملف Excel ليصحّحه المكتب. أكمل العدّ.', '. SMACC takes a barcode on one item only, so it is noted in the Excel file for the office to check. Go on counting.')
      : L('هذا الباركود موجود في SMACC على صنف آخر. سُجّل في ملف Excel ليصحّحه المكتب. أكمل العدّ.', 'SMACC has this barcode on another item. It is noted in the Excel file for the office to check. Go on counting.');
  }
  function bcLink(it, raw, cnt, hold) {   // queued at once → { ok, already, msg, job }; hold: ms before it goes, with an undo
    var bc = bcKey(raw);
    if (!bcValid(bc)) return { ok: false, msg: L('باركود غير صالح: أرقام وحروف إنجليزية فقط، بدون مسافات', 'Not a valid barcode: digits and English letters only, no spaces') };
    if (!bcCheckOk(bc)) return { ok: false, msg: L('الرقم ', 'The number ') + bc + L(' غير صحيح (خطأ في القراءة). امسحه مرة أخرى.', ' is not right (a misread). Scan it again.') };
    if (bcSame(bc, it.code)) return { ok: true, already: true };   // the item's own code
    var had = BCQ.filter(function (x) { return bcSame(x.bc, bc) && x.code === it.code && x.st !== 'err' && (x.st !== 'dup' || !cnt || x.cnt === cnt); })[0];
    if (had) return { ok: true, already: had.st === 'ok', job: had };
    BCQ = BCQ.filter(function (x) { return !(bcSame(x.bc, bc) && x.code === it.code && x.st === 'err'); });
    var j = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5), bc: bc, code: it.code, name: it.name, cnt: cnt || '', st: cnt && (!canLink() || noEdit()) ? 'office' : 'wait', t: Date.now() };
    if (hold && j.st === 'wait') { j.nt = j.t + hold; j.undo = 1; }
    BCQ.push(j);
    bcqChanged();
    if (j.undo) bcWarm();   // SMACC's page opens during the undo time
    bcRun();
    return { ok: true, job: j };
  }
  function bcUndo(j) {   // picked the wrong item: only while it has not gone to SMACC yet
    if (j.st !== 'wait' && j.st !== 'office') return false;
    BCQ = BCQ.filter(function (x) { return x !== j; });
    bcqChanged();
    return true;
  }
  function bcDrop() { if (bcF && !bcBusy) { try { bcF.close(); } catch (e) { /* ignore */ } bcF = null; } }
  function scanFirst() {   // a scan being looked up goes before the background's questions (3 s at most)
    var t0 = Date.now();
    return new Promise(function (res) { (function look() { if (!scanBusy || Date.now() - t0 > 3000) res(); else setTimeout(look, 60); })(); });
  }
  function calm(ms) {   // a pause in the touches (0.9 s, no scan being looked up), at the latest after ms
    var t0 = Date.now();
    return new Promise(function (res) {
      (function look() {
        var now = Date.now();
        if (now - t0 >= ms || (!scanBusy && now - userAt >= 900)) res(); else setTimeout(look, 100);
      })();
    });
  }
  function bcOpen() {
    if (bcF && !(bcF.closed || bcF.lost || bcF.auth || bcF.broken)) return bcF;
    bcDrop();
    try { bcF = window.ZodForm.open('ic', { idle: scanFirst, quiet: calm }); var F = bcF; F.ready.catch(function () { F.broken = true; }); } catch (e) { bcF = null; }
    return bcF;
  }
  function bcLeave() { clearTimeout(bcIdleT); bcIdleT = setTimeout(bcDrop, counting() ? 900000 : 120000); }   // closed when not used (a count keeps it longer)
  function bcWarm() {   // a count opened: SMACC's item card page is made ready before the first barcode (its first opening is the slow part)
    if (bcBusy || !window.ZodForm || !canLink() || noEdit() || document.body.classList.contains('login')) return;
    bcOpen(); bcLeave();
  }
  function bcRun() {   // one at a time with SMACC's own item card page: barcode links first, then item pictures
    if (bcBusy || !window.ZodForm || document.body.classList.contains('login')) return;
    clearTimeout(bcQuietT);
    var now = Date.now(), waits = BCQ.filter(function (x) { return x.st === 'wait'; }), j = waits.filter(function (x) { return !(x.nt > now); })[0];
    var nj = j ? null : NMQ.filter(function (x) { return (x.st === 'wait' || x.st === 'unsure') && !(x.nt > now); })[0];
    var im = j || nj ? null : IMQ.filter(function (x) { return x.st === 'wait' && x.data; })[0], job = j || nj || im;
    if (!job) {
      bcLeave();
      waits = waits.concat(NMQ.filter(function (x) { return x.st === 'wait'; }));
      if (waits.length) bcQuietT = setTimeout(bcRun, Math.max(200, Math.min.apply(null, waits.map(function (x) { return x.nt || 0; })) - now + 20));
      return;
    }
    if (mk && mk.F && mk.F.saving) { bcQuietT = setTimeout(bcRun, 1000); return; }   // a document is being saved: after it
    // while counting: what SMACC's item card page needs is asked in the background without holding the screen (form.js
    // `ahead`); only its own steps hold it for a moment, and each of those waits for a pause in the touches (`calm`),
    // never longer than 5-10 s. (Build 16 waited for 4 quiet seconds with no limit: somebody counting without a
    // pause never got a barcode saved.) Pictures can wait.
    if (counting() && im && now - userAt < 4000) { bcQuietT = setTimeout(bcRun, 1500); return; }
    clearTimeout(bcIdleT);
    var kept = im ? imqChanged : nj ? nmqChanged : bcqChanged, F = null;
    bcBusy = true; job.st = 'busy'; job.msg = ''; delete job.undo; kept();
    Promise.resolve().then(function () {   // a barcode: is it in SMACC already?
      return j ? scnSearch(j.bc, '', true, true).then(function (rows) { return bcWhere(j, rows); }) : null;
    }).then(function (known) {
      if (known) return known;
      F = bcOpen();
      if (!F) throw new Error('SMACC did not open its page');
      if (im) return F.icSetImage(im.code, blobOf(im.data), { onAsk: function (qn, answer) { bcAsk({ code: im.code, name: im.name, bc: L('صورة الصنف', 'Item picture') }, qn, answer); } });
      if (nj) {
        var ask = function (qn, answer) { bcAsk({ code: nj.code, name: nj.name, bc: nj.k === 'nm' ? L('اسم الصنف', 'Item name') : nj.bc }, qn, answer); };
        if (nj.k === 'nm' && !F.icSetName) throw new Error('update the app');
        return nj.k === 'nm' ? F.icSetName(nj.code, nj.nw, { onAsk: ask }) : F.icDelBarcode(nj.code, nj.bc, { onAsk: ask });
      }
      return F.icAddBarcode(j.code, j.bc, { onAsk: function (qn, answer) { bcAsk(j, qn, answer); } });
    }).catch(function (e) {
      return { ok: false, auth: !!(e && e.auth), msg: (e && e.message) || '' };
    }).then(function (r) {
      var m = r.msg || '';
      bcBusy = false;
      if (r.auth) { job.st = 'wait'; kept(); bcDrop(); showLogin(); return; }   // goes on after signing in again
      if (nj) {   // a name change or a barcode delete
        if (r.ok) {
          nj.st = 'ok'; nj.at = Date.now(); SR = {};
          if (r.old) nj.old = r.old;
          if (!r.already && !r.gone) evAdd(nj.k === 'nm' ? { t: 'nm', code: nj.code, name: nj.nw, old: r.old || nj.name, nw: nj.nw } : { t: 'bcx', code: nj.code, name: nj.name, bc: nj.bc });
          if (nj.k === 'bx') { BCQ = BCQ.filter(function (x) { return !(x.code === nj.code && bcSame(x.bc, nj.bc) && x.st === 'ok'); }); Object.keys(HIT).forEach(function (k) { if (bcSame(k, nj.bc)) delete HIT[k]; }); }
          if (nj.k === 'nm') Object.keys(HIT).forEach(function (k) { if (HIT[k].code === nj.code) HIT[k].name = nj.nw; });
          toast(nj.k === 'nm' ? L('تغيّر اسم الصنف في SMACC ✓', 'Item name changed in SMACC ✓') : L('حُذف الباركود من SMACC ✓', 'Barcode deleted from SMACC ✓'), 2500);
        } else if (/no edit button/.test(m)) {
          try { localStorage.setItem(NOED_KEY, JSON.stringify({ u: loginName(), t: Date.now() })); } catch (e) { /* ignore */ }
          nj.st = 'err'; nj.msg = L('هذا المستخدم لا يملك صلاحية تعديل الأصناف في SMACC', 'This login may not change items in SMACC');
        } else if (!r.unsure && !/a category|has no unit|does not have this barcode|longer than|update the app/.test(m) && (nj.tries = (nj.tries || 0) + 1) < 3) {
          nj.st = 'wait'; nj.nt = Date.now() + [5000, 30000][nj.tries - 1]; nj.msg = fmsg(m);
        } else {
          nj.st = r.unsure ? 'unsure' : 'err'; nj.msg = fmsg(m);
          if (r.unsure) { if ((nj.u = (nj.u || 0) + 1) < 4) nj.nt = Date.now() + 60000; else nj.st = 'err'; }   // read again in a minute (SMACC is read first, never twice)
          toast((nj.k === 'nm' ? L('لم يتغيّر الاسم: ', 'Name not changed: ') : L('لم يُحذف الباركود: ', 'Barcode not deleted: ')) + (nj.name || nj.code), 4000);
        }
        if (!r.ok) bcDrop();
        kept();
        setTimeout(bcRun, 200);
        return;
      }
      if (r.ok) {
        job.st = 'ok'; job.at = Date.now();
        if (r.already) job.had = 1;
        if (im) PIC[im.code] = { src: im.data, t: Date.now() }; else SR = {};
        if (j && !r.already) evAdd({ t: 'bca', code: j.code, name: j.name, bc: j.bc, cnt: j.cnt });
      } else if (j && (r.dup || /يجب أن تكون فريدة|unique/i.test(m))) {
        j.st = 'dup'; j.at = Date.now(); j.oc = r.oc || ''; j.on = r.on || '';
        evAdd({ t: 'bcd', code: j.code, name: j.name, bc: j.bc, oc: j.oc, on: j.on, cnt: j.cnt });
        toast(L('الباركود ', 'Barcode ') + j.bc + L(' على صنف آخر في SMACC. سُجّل للمكتب.', ' is on another item in SMACC. Noted for the office.'), 4000);
      } else if (j && /no edit button/.test(m)) {   // a login that may not change items: from now on only noted
        try { localStorage.setItem(NOED_KEY, JSON.stringify({ u: loginName(), t: Date.now() })); } catch (e) { /* ignore */ }
        BCQ.forEach(function (x) { if (x === j || x.st === 'wait') { x.st = x.cnt ? 'office' : 'err'; x.msg = x.cnt ? '' : L('هذا المستخدم لا يملك صلاحية تعديل الأصناف في SMACC', 'This login may not change items in SMACC'); } });
      } else if (j && !/a category|has no unit/.test(m) && (j.tries = (j.tries || 0) + 1) < 4) {   // tried again by itself
        j.st = 'wait'; j.nt = Date.now() + [4000, 20000, 60000][j.tries - 1]; j.msg = fmsg(m);
      } else {
        job.st = im && r.unsure ? 'unsure' : 'err'; job.msg = fmsg(m);
        toast(im ? L('لم تُحفظ صورة الصنف: ', 'Item picture not saved: ') + (im.name || im.code) : L('لم يُحفظ الباركود ', 'Barcode not saved ') + j.bc + ': ' + (j.name || j.code), 4000);
      }
      if (!r.ok && !r.dup) bcDrop();   // start the next one on a fresh page
      kept();
      setTimeout(bcRun, 200);
    });
  }
  // links left waiting go on by themselves, on every screen and when the app comes back
  setInterval(function () { if (!bcBusy && (BCQ.some(function (x) { return x.st === 'wait'; }) || NMQ.some(function (x) { return x.st === 'wait' || (x.st === 'unsure' && !(x.nt > Date.now())); }))) bcRun(); }, 8000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden && BCQ.length) setTimeout(bcRun, 600); });

  /* ---------- the item's picture (the picture on SMACC's item card) ----------
     A photo taken or picked in an item's window is made into a JPEG of 10 KB or less (SMACC keeps only small
     pictures; form.js shrinkImage), waits in a queue on this phone, and is put on the item with SMACC's own item
     card page out of sight (form.js icSetImage: تحديث, SMACC's picture box, SMACC's own Save), one at a time
     together with the barcode links, then read back from SMACC. */
  var IMQ_KEY = 'zodapp|imq', IMQ = [], PIC = {};
  try { IMQ = JSON.parse(localStorage.getItem(IMQ_KEY) || '[]') || []; } catch (e) { IMQ = []; }
  IMQ.forEach(function (x) { if (x.st === 'busy') { x.st = 'unsure'; x.msg = ''; } });
  function imqChanged() {   // a saved picture is not kept on the phone; at most 40 rows
    IMQ.forEach(function (x) { if (x.st === 'ok') delete x.data; });
    IMQ = IMQ.slice(-40);
    try { localStorage.setItem(IMQ_KEY, JSON.stringify(IMQ)); } catch (e) { /* ignore */ }
    bcqChanged();   // the same screens are told
  }
  function imQueued(code) { for (var i = IMQ.length - 1; i >= 0; i--) if (IMQ[i].code === code) return IMQ[i]; return null; }
  function itemPic(code, fresh) {   // the item's picture in SMACC (its item card's own call): a data: address, '' = none
    var c = PIC[code];
    if (c && !fresh && Date.now() - c.t < 600000) return Promise.resolve(c.src);
    return ws('GetItemImageInfo', "{ 'itemCode' : '" + q(code) + "'}").then(function (d) {
      var v = d == null ? '' : String(d);
      if (/^\s*"/.test(v)) { try { v = JSON.parse(v); } catch (e) { /* as it is */ } }
      v = String(v || '').trim();
      var src = v && v !== 'null' ? (/^data:/.test(v) ? v : 'data:image/jpeg;base64,' + v) : '';
      PIC[code] = { src: src, t: Date.now() };
      return src;
    });
  }
  function dataUrlOf(blob) {
    return new Promise(function (res, rej) { var r = new FileReader(); r.onload = function () { res(r.result); }; r.onerror = function () { rej(new Error('not a picture')); }; r.readAsDataURL(blob); });
  }
  function blobOf(src) {
    var m = /^data:([^;,]+)?(;base64)?,(.*)$/.exec(src || '');
    if (!m) return null;
    var bin = atob(m[3]), a = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i);
    return new Blob([a], { type: m[1] || 'image/jpeg' });
  }
  function picAdd(it, file) {   // → the queued job
    return window.ZodForm.shrinkImage(file, 10000).then(dataUrlOf).then(function (src) {
      IMQ = IMQ.filter(function (x) { return !(x.code === it.code && x.st !== 'busy'); });
      var j = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5), code: it.code, name: it.name, data: src, st: 'wait', t: Date.now() };
      IMQ.push(j);
      imqChanged();
      bcRun();
      return j;
    });
  }
  function picBox(p, it) {   // the item's picture in SMACC; with item card rights, a photo for it (camera or gallery)
    var wrap = el('div', 'card picbox'), img = el('img', 'itempic'), none = el('div', 'muted small', '…'), stat = el('div', 'small');
    img.alt = ''; img.style.display = 'none';
    add(p, add(wrap, img, none, stat));
    function show(src) {
      img.style.display = src ? '' : 'none';
      none.style.display = src ? 'none' : '';
      if (src) img.src = src; else none.textContent = L('لا توجد صورة لهذا الصنف في SMACC', 'No picture for this item in SMACC');
    }
    function pending() { var j = imQueued(it.code); return j && j.st !== 'ok' && j.data ? j : null; }
    function drawJob() {
      var j = imQueued(it.code);
      stat.textContent = '';
      if (!j || (j.st === 'ok' && !(j.at > Date.now() - 60000))) return;
      if (pending()) show(j.data);   // the new picture, while it is being saved
      add(stat, add(el('div', 'row'), el('span', 'grow muted', L('الصورة الجديدة', 'The new picture')), bcPill(j)));
      if (j.msg) stat.appendChild(el('div', 'small badc pre', j.msg));
      if (j.st === 'unsure') stat.appendChild(el('div', 'small muted', L('لم يصل رد واضح من SMACC. افتح الصنف مرة أخرى لترى الصورة التي في SMACC.', 'No clear answer from SMACC. Open the item again to see the picture SMACC has.')));
      if ((j.st === 'err' || j.st === 'unsure') && j.data) {
        stat.appendChild(add(el('div', 'row2'),
          btnOf('ghost', L('إعادة', 'Retry'), function () { j.st = 'wait'; j.msg = ''; imqChanged(); bcRun(); }),
          btnOf('ghost', L('حذف', 'Remove'), function () { IMQ.splice(IMQ.indexOf(j), 1); imqChanged(); load(true); })));
      }
    }
    function load(fresh) {
      itemPic(it.code, fresh).then(function (src) { if (wrap.isConnected && !pending()) show(src); },
        function () { if (!pending()) { none.style.display = ''; none.textContent = L('تعذر تحميل الصورة', 'Could not load the picture'); } });
    }
    load();
    drawJob();
    bcWatch(function () {
      var j = imQueued(it.code);
      if (j && j.st === 'ok' && j.at > Date.now() - 3000 && PIC[it.code]) show(PIC[it.code].src);
      drawJob();
    }, function () { return wrap.isConnected; });
    if (!canLink() || !feat('pic') || !window.ZodForm || !window.ZodForm.shrinkImage) return;
    function picInput(camera) {
      var i = el('input');
      i.type = 'file'; i.accept = 'image/*'; i.style.display = 'none';
      if (camera) i.setAttribute('capture', 'environment');
      i.addEventListener('change', function () {
        var f = i.files && i.files[0];
        if (!f) return;
        stat.textContent = '';
        stat.appendChild(spinner());
        picAdd(it, f).then(function () { i.value = ''; drawJob(); }, function () {
          i.value = '';
          stat.textContent = '';
          stat.appendChild(note('bad', L('تعذر قراءة الصورة', 'Could not read the picture')));
        });
      });
      return i;
    }
    var cam = picInput(true), gal = picInput(false);
    add(wrap, add(el('div', 'row2'),
      btnOf('', '📷 ' + L('تصوير', 'Take a photo'), function () { cam.click(); }),
      btnOf('ghost', '🖼 ' + L('من المعرض', 'From the gallery'), function () { gal.click(); })), cam, gal);
  }
  function bcAsk(j, qn, answer) {   // SMACC asks something while saving the item: same question, same buttons
    openSheet(function (p) {
      sheetLock = true;
      add(p, el('h3', null, qn.title || 'SMACC'), add(el('div', 'muted small'), document.createTextNode((j.name || j.code) + ' · '), ltr(j.bc)), note('warn', qn.text || ''));
      qn.buttons.forEach(function (b, i) {
        p.appendChild(btnOf(i ? 'ghost' : '', b, function () { sheetLock = false; closeSheet(); answer(i); }));
      });
    });
  }
  function bcPill(x) {
    var t = { wait: ['zero', L('بالانتظار', 'Waiting')], busy: ['zero', L('يُحفظ…', 'Saving…')], ok: ['ok', L('محفوظ ✓', 'Saved ✓')],
      err: ['bad', L('لم يُحفظ', 'Not saved')], unsure: ['bad', L('غير مؤكد', 'Not sure')],
      dup: ['bad', L('على صنف آخر', 'On another item')], office: ['zero', L('سُجّل للمكتب', 'Noted for the office')] }[x.st] || ['zero', x.st];
    return el('span', 'pill ' + t[0], t[1]);
  }
  function bcParts(a) {   // "3 saved · 1 saving · …" for a screen's line about its barcodes
    var n = function (st) { return a.filter(function (x) { return st.indexOf(x.st) >= 0; }).length; }, parts = [];
    if (n(['ok'])) parts.push(n(['ok']) + L(' محفوظ', ' saved'));
    if (n(['wait', 'busy'])) parts.push(n(['wait', 'busy']) + L(' قيد الحفظ', ' saving'));
    if (n(['dup'])) parts.push(n(['dup']) + L(' على صنف آخر', ' on another item'));
    if (n(['office'])) parts.push(n(['office']) + L(' سُجّل للمكتب', ' noted for the office'));
    if (n(['err', 'unsure'])) parts.push(n(['err', 'unsure']) + L(' لم يُحفظ', ' not saved'));
    return L('باركود مربوط: ', 'Barcodes linked: ') + parts.join(' · ');
  }
  function bcTwo(its, pick) {   // a barcode scanned for two items: which one is it?
    var w = add(el('div'), note('warn', L('هذا الباركود مُسح على صنفين. اختر الصنف الذي أمامك:', 'This barcode was scanned for two items. Pick the one in front of you:')));
    its.forEach(function (x) {
      var b = add(el('button', 'card tap'), el('div', null, x.name), add(el('div', 'muted small'), ltr(x.code)));
      b.style.cssText = 'display:block;width:100%;text-align:start';
      b.addEventListener('click', function () { pick(x); });
      w.appendChild(b);
    });
    buzz(250);
    return w;
  }
  function linkTop(it, bc, cnt) {   // an unknown barcode scanned, then this item picked for it: linked at once, 3 s to undo
    var r = bcLink(it, bc, cnt, 3000), j = r.job, w = el('div');
    if (!r.ok) return note('bad', r.msg);
    if (!j) return w;
    var draw = function () {
      w.textContent = '';
      if (BCQ.indexOf(j) < 0) { w.appendChild(note('warn', L('أُلغي الربط. أغلق النافذة واختر الصنف الصحيح، أو امسح الباركود مرة أخرى.', 'Not linked. Close this window and pick the right item, or scan the barcode again.'))); return; }
      var n = el('div', 'note ' + (j.st === 'ok' ? 'ok' : j.st === 'dup' || j.st === 'err' ? 'bad' : 'warn'));
      add(w, add(n, document.createTextNode(L('الباركود ', 'Barcode ')), ltr(j.bc), document.createTextNode(L(' لهذا الصنف ', ' for this item ')), bcPill(j)));
      if (j.st === 'dup') n.appendChild(el('div', 'small', bcDupText(j)));
      if (j.st === 'err' && j.msg) n.appendChild(el('div', 'small pre', j.msg));
      if (j.st === 'wait' && j.undo) w.appendChild(btnOf('ghost', L('صنف خطأ؟ تراجع عن الربط', 'Wrong item? Undo the link'), function () { bcUndo(j); }));
    };
    draw();
    bcWatch(draw, function () { return w.isConnected; });
    return w;
  }
  function bcListSheet(cntId) {   // the barcodes linked during this count, with what happened to each
    openSheet(function (sp) {
      var p = el('div');   // redrawn while it is on screen (another sheet replaces it)
      sp.appendChild(p);
      function draw() {
        p.textContent = '';
        add(p, el('h3', null, L('الباركود المربوط', 'Linked barcodes')));
        var rows = BCQ.filter(function (x) { return !cntId || x.cnt === cntId; }).slice().reverse();
        if (!rows.length) p.appendChild(el('div', 'muted', L('لا يوجد', 'None')));
        var box = el('div', 'card lines');
        rows.forEach(function (x) {
          var ln = add(el('div', 'line'), add(el('div', 'row'), el('div', 'grow', x.name || x.code), bcPill(x)),
            add(el('div', 'row muted small wrap'), ltr(x.bc), el('span', 'grow'), ltr(x.code)));
          if (x.st === 'dup') ln.appendChild(el('div', 'small muted', bcDupText(x)));
          else if (x.st === 'office') ln.appendChild(el('div', 'small muted', L('هذا المستخدم لا يعدّل الأصناف في SMACC: الباركود في ملف Excel ليضيفه المكتب.', 'This login may not change items in SMACC: the barcode is in the Excel file for the office to add.')));
          else if (x.msg) ln.appendChild(el('div', 'small pre ' + (x.st === 'wait' ? 'muted' : 'badc'), x.msg));
          if (x.st === 'err') {
            ln.appendChild(add(el('div', 'row2'),
              btnOf('ghost', L('إعادة', 'Retry'), function () { x.st = 'wait'; x.msg = ''; x.tries = 0; x.nt = 0; bcqChanged(); bcRun(); draw(); }),
              btnOf('ghost', L('حذف', 'Remove'), function () { BCQ.splice(BCQ.indexOf(x), 1); bcqChanged(); draw(); })));
          }
          box.appendChild(ln);
        });
        if (rows.length) p.appendChild(box);
        p.appendChild(btnOf('ghost', L('إغلاق', 'Close'), closeSheet));
      }
      draw();
      bcWatch(draw, function () { return p.isConnected && document.body.classList.contains('sheet'); });
    });
  }

  function barcodeBox(p, it, cnt) {   // the item's barcodes in SMACC and a box to scan one more in: linked by the scan itself
    var box = { known: null }, bcIn;
    if ((!cnt && !canLink()) || !feat('bc')) return box;   // the owner may close barcode linking on this phone
    var bcHave = el('div', 'muted small bchave'), bcMsg = el('div'), askBox = el('div'), known = null, failed = false;
    bcIn = el('input'); bcIn.type = 'text'; bcIn.dir = 'ltr'; bcIn.autocomplete = 'off'; bcIn.setAttribute('enterkeyhint', 'done');
    bcIn.placeholder = L('امسح أو اكتب الباركود', 'Scan or type the barcode');
    var mine = function () { return BCQ.filter(function (y) { return y.code === it.code && !y.had && (y.st !== 'ok' || y.at > Date.now() - 60000); }); }, held = function (b) { return (known || []).some(function (k) { return bcSame(k, b); }); };
    var showHave = function () {
      bcHave.textContent = '';
      if (!failed) {
        add(bcHave, document.createTextNode(L('باركود الصنف في SMACC: ', 'The item\'s barcodes in SMACC: ')));
        var kn = (known || []).filter(function (b) { return !mine().some(function (y) { return bcSame(y.bc, b); }); });   // the ones just scanned have their own line below
        if (known && known.length && !kn.length) bcHave.textContent = '';
        else if (kn.length) kn.forEach(function (b, i) { if (i) bcHave.appendChild(document.createTextNode('، ')); bcHave.appendChild(ltr(b)); });
        else bcHave.appendChild(document.createTextNode(known ? L('لا يوجد', 'none') : '…'));
      }
      var m = mine();
      m.forEach(function (y) {
        bcHave.appendChild(add(el('div', 'row'), ltr(y.bc), el('span', 'grow'), bcPill(y)));
        if (y.st === 'dup') bcHave.appendChild(note('warn', bcDupText(y)));
      });
      // build 24: a wrong barcode can be deleted from SMACC (phones the owner gave the right)
      var dels = NMQ.filter(function (x) { return x.k === 'bx' && x.code === it.code && (x.st !== 'ok' || x.at > Date.now() - 60000); });
      if (canBcDel() && known && known.length) {
        var dl = el('div', 'bcdel');
        known.forEach(function (b) {
          var dj = dels.filter(function (x) { return bcSame(x.bc, b); }).pop();
          var row = add(el('div', 'row'), ltr(b), el('span', 'grow'));
          if (dj) { row.appendChild(bcPill(dj)); if (dj.st === 'err' && dj.msg) row.appendChild(el('div', 'small pre badc', dj.msg)); }
          else {
            var tb = el('button', 'chip danger', L('حذف', 'Delete'));
            tb.type = 'button';
            tb.addEventListener('click', function () {
              row.textContent = '';
              add(row, add(el('div', 'note warn grow'), document.createTextNode(L('حذف الباركود ', 'Delete barcode ')), ltr(b), document.createTextNode(L(' من هذا الصنف في SMACC؟', ' from this item in SMACC?'))),
                add(el('div', 'row2'), btnOf('danger', L('نعم، احذفه', 'Yes, delete it'), function () { nmJob('bx', it, b); showHave(); }), btnOf('ghost', L('لا', 'No'), showHave)));
            });
            row.appendChild(tb);
          }
          dl.appendChild(row);
        });
        add(bcHave, el('div', 'muted small', L('حذف باركود خطأ:', 'Delete a wrong barcode:')), dl);
      }
      // an item with no barcode in SMACC: ask for one (owner, build 16: barcode every item while counting; optional)
      askBox.textContent = '';
      if (known && !known.length && !m.length) {
        askBox.appendChild(note('warn', L('هذا الصنف بلا باركود في SMACC. امسح باركوده الآن ليُضاف إليه، أو تجاوز.', 'This item has no barcode in SMACC. Scan its barcode now to add it, or skip.')));
      }
    };
    var learnt = function (l) { known = l; failed = false; box.known = l; showHave(); };
    showHave();
    // after any scan waiting for SMACC (background): the next item's search does not wait for this list
    itemBarcodes(it.code, true).then(learnt, function () { failed = true; showHave(); });
    bcWatch(function () {   // a link of this item saved: SMACC's list again
      showHave();
      if (BCQ.some(function (y) { return y.code === it.code && y.st === 'ok' && y.at > Date.now() - 3000; }) ||
        NMQ.some(function (y) { return y.k === 'bx' && y.code === it.code && y.st === 'ok' && y.at > Date.now() - 3000; })) itemBarcodes(it.code, true).then(learnt, noop);
    }, function () { return bcHave.isConnected; });
    /* Build 24 (24-25/12/2026: 21 barcodes went in that were already on another item, 13 misread numbers, one item-code
       label): before a barcode is linked, SMACC is asked whether another item has it (one short search). Then it is not
       linked, the user sees which item has it and can open that one. A link then waits 3 s with the item's name shown
       large and an undo. */
    var chk = 0;
    var put = function () {
      var v = bcKey(bcIn.value);
      if (!v) { bcIn.focus(); return; }
      bcMsg.textContent = '';
      if (held(v) || bcSame(v, it.code)) { bcIn.value = ''; typed(); bcMsg.appendChild(note('ok', L('الباركود موجود على هذا الصنف', 'This item already has the barcode'))); return; }
      if (!bcValid(v)) { bcMsg.appendChild(note('bad', L('باركود غير صالح: أرقام وحروف إنجليزية فقط، بدون مسافات', 'Not a valid barcode: digits and English letters only, no spaces'))); buzz(300); return; }
      if (!bcCheckOk(v)) { bcIn.value = ''; typed(); bcMsg.appendChild(note('bad', L('الرقم ', 'The number ') + v + L(' غير صحيح (خطأ في القراءة). امسحه مرة أخرى.', ' is not right (a misread). Scan it again.'))); buzz(300); return; }
      if (mine().some(function (y) { return bcSame(y.bc, v) && y.st !== 'dup'; })) { bcIn.value = ''; typed(); return; }
      var my = ++chk;
      bcIn.value = ''; typed();
      bcMsg.appendChild(add(el('div', 'note'), document.createTextNode(L('يتحقق من SMACC: ', 'Checking SMACC: ')), ltr(v), document.createTextNode(' …')));
      scnSearch(v, '', true, false).then(function (rows) {
        if (my !== chk || !bcMsg.isConnected) return;
        var w = bcWhere({ code: it.code, name: it.name, bc: v, cnt: cnt }, rows);
        bcMsg.textContent = '';
        if (w && w.already) { bcMsg.appendChild(note('ok', L('الباركود موجود على هذا الصنف', 'This item already has the barcode'))); return; }
        if (w && w.dup) { other(v, w); return; }
        go(v);
      }, function (e) {
        if (my !== chk || !bcMsg.isConnected) return;
        bcMsg.textContent = '';
        if (e && e.auth) { bcMsg.appendChild(note('bad', L('انتهت جلسة SMACC. سجّل الدخول ثم امسح مرة أخرى.', 'SMACC signed out. Sign in, then scan again.'))); return; }
        go(v);   // SMACC did not answer now: queued, and SMACC is asked again before it is saved
      });
    };
    var go = function (v) {
      var more = known && known.length, r = bcLink(it, v, cnt, 3000);
      if (!r.ok) { bcMsg.appendChild(note('bad', r.msg)); buzz(300); return; }
      buzz(40);
      if (r.already || !r.job) { bcMsg.appendChild(note('ok', L('الباركود موجود على هذا الصنف', 'This item already has the barcode'))); showHave(); return; }
      var j = r.job, w = el('div');
      var draw = function () {
        w.textContent = '';
        if (BCQ.indexOf(j) < 0) { w.appendChild(note('warn', L('أُلغي الربط.', 'Not linked.'))); return; }
        if (!(j.st === 'wait' && j.undo)) { w.appendChild(note('ok', more ? L('أُضيف كباركود آخر لهذا الصنف', 'Added as one more barcode of this item') : L('أُضيف الباركود لهذا الصنف', 'The barcode was added to this item'))); return; }
        add(w, add(el('div', 'bcundo'), add(el('div', 'small'), document.createTextNode(L('الباركود ', 'Barcode ')), ltr(j.bc), document.createTextNode(L(' سيُضاف إلى:', ' goes to:'))),
          el('div', 'bcname', it.name), btnOf('ghost', L('صنف خطأ؟ تراجع', 'Wrong item? Undo'), function () { bcUndo(j); draw(); showHave(); })));
      };
      draw();
      bcWatch(draw, function () { return w.isConnected; });
      setTimeout(function () { if (w.isConnected) draw(); }, 3100);
      bcMsg.appendChild(w);
      showHave();
    };
    var other = function (v, w) {   // another item in SMACC has this barcode (or it is another item's code): not linked
      var label = bcSame(w.oc, v);
      evAdd({ t: label ? 'lbl' : 'bcd', code: it.code, name: it.name, bc: v, oc: w.oc, on: w.on, cnt: cnt });
      buzz(400);
      var n = add(el('div', 'note bad'), document.createTextNode(label ? L('هذا رمز صنف آخر وليس باركود هذا الصنف: ', 'This is the code of another item, not this item\'s barcode: ') : L('هذا الباركود في SMACC على صنف آخر: ', 'SMACC has this barcode on another item: ')),
        el('b', null, w.on || w.oc), document.createTextNode(' ('), ltr(w.oc), document.createTextNode(L('). لم يُربط بهذا الصنف.', '). Not linked to this item.')));
      bcMsg.appendChild(n);
      var row = el('div', 'row2');
      if (box.onOther) row.appendChild(btnOf('', cnt ? L('عُدّ ذلك الصنف بدلاً منه', 'Count that item instead') : L('افتح ذلك الصنف', 'Open that item'), function () { box.onOther({ code: w.oc, name: w.on || w.oc }); }));
      if (!label && canBcDel()) row.appendChild(btnOf('ghost', L('الباركود خطأ هناك؟ احذفه من ذلك الصنف', 'Wrong there? Delete it from that item'), function () {
        nmJob('bx', { code: w.oc, name: w.on || w.oc }, v);
        row.textContent = '';
        row.appendChild(note('warn', L('سيُحذف من ذلك الصنف. بعد الحذف امسحه هنا مرة أخرى ليُربط بهذا الصنف.', 'It will be deleted from that item. After that, scan it here again to link it to this item.')));
      }));
      if (row.childNodes.length) bcMsg.appendChild(row);
    };
    box.take = function () { if (bcKey(bcIn.value)) put(); };   // typed but Enter not pressed: goes when the count is saved
    bcIn.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); put(); } });
    var lb = el('button', 'chip', L('إضافة', 'Add'));   // only for a barcode typed by hand
    lb.type = 'button';
    lb.addEventListener('click', put);
    var t0 = 0, fastT = 0, typed = function () { lb.style.display = bcIn.value ? '' : 'none'; };
    bcIn.addEventListener('input', function () {   // a barcode reader that sends no Enter: much faster than a person types
      var n = bcIn.value.length, now = Date.now();
      clearTimeout(fastT);
      if (n <= 1) t0 = now;
      typed();
      if (n >= 8 && now - t0 < n * 35) fastT = setTimeout(function () { if (bcIn.value.length === n) put(); }, 250);
    });
    typed();
    add(p, el('h4', null, L('باركود الصنف (اختياري)', 'Item barcode (optional)')), askBox,
      add(el('div', 'bcrow'), bcIn, canScan() ? scanBtn(function (code) { if (code) { bcIn.value = bcKey(code); put(); } }) : null, lb),
      bcMsg, bcHave);
    return box;
  }

  /* ---------- stock count (جرد), stock adjustment (تسوية مخزون) and opening stock (مخزون أول المدة) ----------
     A count is kept on this phone only until it is sent: its branch and, per item, the counted quantity and
     SMACC's quantity in hand and average cost when it was counted. "Send" makes a stock adjustment with SMACC's
     own adjustment page (form.js, out of sight): for each item the counted quantity goes into SMACC's item
     window and SMACC itself works out the difference from its quantity in hand, and its value. Nothing is
     saved until "Save in SMACC" (SMACC's own Save button). */
  var SA_URL = '/Inventory/StockAdjustmentPage.aspx', CNT_LIST = 'zodapp|counts', SA_MAX = 150, CNT = {};
  /* Counts go to the office (owner, 17/12/2026: "Counts go to the office first. Employees send an Excel file with
     the time of each count, and can't save to SMACC from the phone"): at فرع الإنارة wrong numbers had gone straight
     into SMACC. No phone saves a count as an adjustment any more; the screens for it stay below, switched off. */
  var SEND_ADJ = false, BIG = 200;   // BIG: a quantity from here on is asked about (pieces or cartons?)
  var HIT = {};   // a code or barcode scanned in a count → its item, for this run of the app
  function cntIds() { try { return JSON.parse(localStorage.getItem(CNT_LIST) || '[]') || []; } catch (e) { return []; } }
  function cntLoad(id) {
    if (CNT[id]) return CNT[id];
    var c = null;
    try { c = JSON.parse(localStorage.getItem('zodapp|count|' + id) || 'null'); } catch (e) { c = null; }
    if (!c) return null;
    if (!Array.isArray(c.items)) c.items = [];
    if (!Array.isArray(c.sent)) c.sent = [];
    c.blind = true;   // every count is blind, also ones started before build 15
    CNT[id] = c;
    return c;
  }
  /* Blind counting (owner, 10/12/2026: "when we count i dont want the staff to have an option to see the current
     stock its a blind counting"): every count is blind (no switch). In a count the app shows no SMACC quantity,
     no difference and no value: not while counting, not on the finish/send screens, not in SMACC's review, not in
     the Excel file. And while this phone has a count not fully sent (touched in the last 3 days) no screen of the
     app shows stock (items, invoices, transfers). SMACC's own web pages are outside the app: SMACC's user rights. */
  var OPEN = { t: 0, v: false };
  function countOpen() {
    var now = Date.now();
    if (now - OPEN.t < 1500) return OPEN.v;
    var v = false;
    try {
      v = cntIds().some(function (id) {
        var c = cntLoad(id);
        return !!c && !c.done && now - (c.at || c.created || 0) < 3 * 864e5 && (!c.items.length || c.items.some(function (it) { return !it.sentNo; }));
      });
    } catch (e) { v = false; }
    OPEN = { t: now, v: v };
    return v;
  }
  function cntSave(c) {
    c.at = Date.now();
    CNT[c.id] = c;
    OPEN.t = 0;
    try {
      localStorage.setItem('zodapp|count|' + c.id, JSON.stringify(c));
      var ids = cntIds();
      if (ids.indexOf(c.id) < 0) { ids.unshift(c.id); localStorage.setItem(CNT_LIST, JSON.stringify(ids)); }
      return true;
    } catch (e) { toast(L('ذاكرة الجوال ممتلئة: صدّر الجرد إلى ملف', 'Phone storage is full: export the count to a file'), 5000); return false; }
  }
  /* Photos of the items not in SMACC are kept apart from the count (build 20, owner 18/12/2026: "the app been
     struggling a little when i put 100 items … i dont want the app to lag while counting"). They were inside the
     count's own record, so every saved quantity wrote all of them again: with 50 photos a slow phone stood still
     0.4-1.7 s each time, and about 200 filled the phone's storage for the app. Now in the phone's database
     (IndexedDB, key "count|item"): n.ph = 1. A photo stays in the record (n.pic) until the database has it. */
  var NP = {}, npDb = null;
  function npOpen() {
    if (npDb) return npDb;
    npDb = new Promise(function (res, rej) {
      if (!window.indexedDB) { rej(new Error('no database')); return; }
      var r = indexedDB.open('zodapp', 1);
      r.onupgradeneeded = function () { r.result.createObjectStore('pics'); };
      r.onsuccess = function () { var d = r.result; d.onversionchange = d.onclose = function () { npDb = null; }; res(d); };
      r.onerror = r.onblocked = function () { rej(r.error || new Error('database')); };
    });
    npDb.catch(function () { npDb = null; });
    return npDb;
  }
  function npDo(write, fn) {   // fn(store) → a request or nothing; resolves when it is really written / read
    return npOpen().then(function (d) {
      return new Promise(function (res, rej) {
        var tx = d.transaction('pics', write ? 'readwrite' : 'readonly'), rq = fn(tx.objectStore('pics'));
        tx.oncomplete = function () { res(rq ? rq.result : null); };
        tx.onerror = tx.onabort = function () { rej(tx.error || new Error('database')); };
      });
    });
  }
  function npMove(c) {   // photos still in the count's record go to the database, then leave the record
    var a = cntNews(c).filter(function (n) { return n.pic; }).map(function (n) { return { n: n, src: n.pic }; });
    if (!a.length) return Promise.resolve();
    return npDo(true, function (st) { a.forEach(function (x) { st.put(x.src, c.id + '|' + x.n.id); }); }).then(function () {
      a.forEach(function (x) { NP[c.id + '|' + x.n.id] = x.src; if (x.n.pic === x.src) { x.n.pic = ''; x.n.ph = 1; } });
      cntSave(c);
    }).catch(noop);   // no database on this phone: they stay in the record, as before
  }
  function npGet(c, n) {   // → the photo, '' = none or lost
    var k = c.id + '|' + n.id;
    if (n.pic || NP[k] || !n.ph) return Promise.resolve(n.pic || NP[k] || '');
    return npDo(false, function (st) { return st.get(k); }).then(function (v) { if (v) NP[k] = v; return v || ''; }, function () { return ''; });
  }
  function npImg(c, n, cls) {
    var i = el('img', cls), now = n.pic || NP[c.id + '|' + n.id];
    i.alt = ''; i.decoding = 'async'; i.loading = 'lazy';
    if (now) i.src = now; else npGet(c, n).then(function (v) { if (v) i.src = v; });
    return i;
  }
  function cntDrop(id) {
    var old = cntLoad(id);
    if (old) cntNews(old).forEach(function (n) { delete NP[id + '|' + n.id]; if (n.ph) npDo(true, function (st) { st.delete(id + '|' + n.id); }).catch(noop); });
    delete CNT[id];
    OPEN.t = 0;
    delete EXP[id];
    try { localStorage.removeItem('zodapp|exp|' + id); localStorage.removeItem('zodapp|count|' + id); localStorage.setItem(CNT_LIST, JSON.stringify(cntIds().filter(function (x) { return x !== id; }))); } catch (e) { /* ignore */ }
  }
  function cntFind(c, code) { for (var i = 0; i < c.items.length; i++) if (c.items[i].code === code) return c.items[i]; return null; }
  // who counted (owner, 10/12/2026: "each [phone] can do its own adjustment ... we need to know who did it"):
  // the name typed when the count starts, else the SMACC login it was started with; SMACC itself records the
  // login that saves the adjustment (EnteredBy), and the name goes into the adjustment's reference
  function cntWho(c) { return String(c.by || '').trim() || (c.user ? L('دخول ', 'login ') + c.user : ''); }
  function diffOf(it) { return it.sys == null ? null : Math.round((it.counted - it.sys) * 1000) / 1000; }
  function valOf(it) { var d = diffOf(it); return d == null || it.cost == null ? null : Math.round(d * it.cost * 100) / 100; }
  function cntFacts(c, x, bg) {   // SMACC's quantity in hand in the count's branch (+ the average cost, not blind), once per item → true/false
    var p = x.sys == null ? stockIn(x.code, c.wh, c.whName, bg).then(function (n) { x.sys = n; x.sysAt = Date.now(); }) : Promise.resolve();
    return p.then(function () { return x.cost == null && !c.blind ? costOf(x.code).then(function (v) { x.cost = v; }) : null; })
      .then(function () { cntSave(c); return true; }, function (e) { if (e && e.auth) showLogin(); return false; });
  }
  /* SMACC's quantity when an item was counted (never shown in a blind count; the review only names items whose
     quantity changed since, e.g. a sale). Before build 16 it was asked at once for every new item and the next
     scan's search waited behind it: now one item at a time, in the background, in pauses (2.5 s without a scan). */
  var FL = { t: 0, busy: false };
  function factsLater(c, ms) {
    clearTimeout(FL.t);
    if (!SEND_ADJ) return;   // only the adjustment review uses it
    FL.t = setTimeout(function () {
      FL.t = 0;
      if (FL.busy || document.hidden || document.body.classList.contains('login')) return;
      if (Date.now() - userAt < 2500) { factsLater(c, 1500); return; }
      var x = c.items.filter(function (it) { return it.sys == null && !it.sentNo && !(it.sysTry >= 2); })[0];
      if (!x) return;
      FL.busy = true;
      cntFacts(c, x, true).then(function (ok) {
        FL.busy = false;
        if (!ok) x.sysTry = (x.sysTry || 0) + 1;
        factsLater(c, ok ? 300 : 30000);
      });
    }, ms == null ? 3000 : ms);
  }
  function bump(c, it, n, set) {   // add n to the item's count (or set it to n)
    var k = realCode(c, it.code), x = cntFind(c, k);
    if (!x) { x = { code: k, name: it.name, counted: 0, sys: null, cost: it.cost != null ? it.cost : null, t: 0 }; c.items.push(x); }
    x.counted = Math.max(0, Math.round((set ? n : x.counted + n) * 1000) / 1000);
    x.t = Date.now();
    if (!x.t0) x.t0 = x.t;   // when it was first counted; t = last changed
    if (x.counted) delete x.z; else x.z = 1;   // 0 = looked for and not there (asked twice)
    if (set) { delete x.box; delete x.big; }
    delete x.sentNo;
    cntSave(c);
    buzz(25);
    toast((x.name || x.code) + ': ' + qty(x.counted), 1600);
    if (x.sys == null || (x.cost == null && !c.blind)) factsLater(c);
    return x;
  }

  /* ---------- "not counted yet" (build 18, owner 17/12/2026: "do 1,3,4": a list of the branch's items with stock
     that this phone has not counted, names only) ----------
     At فرع الإنارة 238 items with stock were not counted on the first day, and many zeros were not real. When a count
     starts, the items SMACC has stock of in the branch are read once, section by section (~6 MB, ~41 calls), in the
     background and only in pauses of the scanning, and kept as [code, name, section] with NO quantity: the count
     stays blind. Read with the item card page's own tree call; a login that may not use that page gets the same list
     from the normal item search, ten codes at a time (slower, ~600 short calls). */
  var IC_URL = '/Inventory/ItemCardMasterPage.aspx', EXP = {}, EXR = {}, EXW = [];
  // the sections' names for the slower way, which does not give them (read 17/12/2026)
  var SECS = { '01': 'اليزرات', '02': 'أجراس', '03': 'اجهزة فحص', '04': 'اضاءة', '05': 'افياش', '06': 'انتركوم', '07': 'بطاريات', '08': 'ترنك', '09': 'تلفونات',
    '10': 'تواصيل', '11': 'حبال', '12': 'حساس', '13': 'زينة', '14': 'سباكة', '15': 'سلك', '16': 'صوتيات', '17': 'شبوك', '18': 'شرايط', '19': 'شفاطات', '20': 'طوارئ',
    '21': 'عدد كهربائيه', '22': 'فلكسيبل', '23': 'كاميرات', '24': 'كايلون', '25': 'كشاف ليد', '26': 'كشاف يدوي', '27': 'كهرباء', '28': 'لمبات', '29': 'ليات', '30': 'محولات',
    '31': 'مراوح', '32': 'مصائد ناموس', '33': 'مغناتك', '34': 'مكواى', '35': 'نجف', '36': 'أخرى', '40': 'اصناف مستودع البريمان' };
  /* 21 items have a barcode as their unit code: SMACC's item search gives that barcode as the code (6281079000823
     for item 100163), the tree gives both. al = { unit code: item code }, so a scanned item counts as its item. */
  function realCode(c, code) { var e = expOf(c.id), k = e && e.al && e.al[code]; return k && !cntFind(c, code) ? k : code; }
  function expOf(id) {   // { t, cats: [[code, name]], items: [[code, name, section]], al: { unit code: code } } or null
    if (EXP[id]) return EXP[id];
    var e = null;
    try { e = JSON.parse(localStorage.getItem('zodapp|exp|' + id) || 'null'); } catch (x) { e = null; }
    if (!e || !Array.isArray(e.items)) return null;
    EXP[id] = e;
    return e;
  }
  function expSave(id, e) {
    EXP[id] = e;
    try {
      cntIds().forEach(function (x) {   // lists of counts not touched for two weeks go
        var c = cntLoad(x);
        if (x !== id && c && Date.now() - (c.at || c.created || 0) > 14 * 864e5) { delete EXP[x]; localStorage.removeItem('zodapp|exp|' + x); }
      });
      localStorage.setItem('zodapp|exp|' + id, JSON.stringify(e));
    } catch (x) { /* phone storage full: kept for this run of the app, read again next time */ }
  }
  function expWatch(fn, alive) { EXW.push({ fn: fn, alive: alive }); }
  function expTell() { EXW = EXW.filter(function (w) { return w.alive(); }); EXW.forEach(function (w) { try { w.fn(); } catch (e) { /* ignore */ } }); }
  function pause(ms) { return new Promise(function (res) { setTimeout(res, ms); }); }
  function expRead(c) {
    if (EXR[c.id] && EXR[c.id].busy) return;
    var R = EXR[c.id] = { busy: true, i: 0, n: 0, err: '', at: Date.now() }, items = [], cats = [], al = {};
    var calm = function () {   // not between two scans: the next scan would wait for this answer
      var r = route();
      if (r[0] !== 'inv' || r[1] !== 'c' || Date.now() - userAt > 2500) return Promise.resolve();
      return pause(500).then(calm);
    };
    var twice = function (f) { return f().catch(function (e) { if (e && e.auth) throw e; return pause(1500).then(f); }); };
    var kids = function (code) {
      return calm().then(function () {
        return twice(function () { return post(IC_URL + '/GetItemsByParentCode', "{ 'parentCode' : '" + q(code) + "', 'pageType' : '1', 'warehouseCode' : '" + q(c.wh) + "' }", true); });
      }).then(function (d) { if (d && !Array.isArray(d)) throw new Error('?'); return d || []; });
    };
    var take = function (x, sec) {
      var k = String(x.ItemCode).trim(), u = String(x.ItemUnitCode || '').trim();
      if (u && u !== k) al[u] = k;
      if (Number(x.CurrentQuantity)) items.push([k, String(x.ItemName || k).trim(), sec]);
    };
    var byTree = function () {
      return kids('').then(function (top) {
        var todo = [];
        if (!top.length) throw new Error('?');
        top.forEach(function (x) {
          if (!x.SubItemSupport) { take(x, ''); return; }
          var k = String(x.ItemCode).trim();
          cats.push([k, String(x.ItemName || k).trim()]); todo.push([k, k]);
        });
        R.n = todo.length;
        return (function next() {
          if (!todo.length) return null;
          var s = todo.shift();
          return kids(s[0]).then(function (d) {
            d.forEach(function (x) { if (x.SubItemSupport) { todo.push([String(x.ItemCode).trim(), s[1]]); R.n++; } else take(x, s[1]); });
            R.i++; expTell();
            return next();
          });
        })();
      });
    };
    var bySearch = function () {   // codes are section (2 digits) + number (4 digits) with no gaps of ten (checked 17/12/2026)
      var p2 = function (n, w) { n = String(n); while (n.length < w) n = '0' + n; return n; }, sec = 1, ten = 0, none = 0, some = false, had = {};
      items = []; cats = []; al = {}; R.n = 45; R.i = 0; R.slow = true;
      return (function next() {
        if (sec > 45) return null;
        var pre = p2(sec, 2) + p2(ten, 3);
        return calm().then(function () { return twice(function () { return scnSearch(pre, c.wh, false, true); }); }).then(function (rows) {
          // an item with a barcode as its code comes back under that barcode (and so do the app's own searches)
          rows = rows.filter(function (x) { return x.code.indexOf(pre) === 0 || !/^\d{6}$/.test(x.code); });
          if (rows.length) { none = 0; some = true; } else none++;
          rows.forEach(function (x) { if (x.stock && !had[x.code]) { had[x.code] = 1; items.push([x.code, x.name, p2(sec, 2)]); } });
          ten++;
          if (none >= 2 || ten > 999) {
            if (some) cats.push([p2(sec, 2), SECS[p2(sec, 2)] || p2(sec, 2)]);
            sec++; ten = 0; none = 0; some = false; R.i++; expTell();
          }
          return next();
        });
      })();
    };
    expTell();
    byTree().catch(function () { return bySearch(); }).then(function () {
      if (!items.length) throw new Error(L('لا توجد أصناف لها مخزون في هذا الفرع', 'No items with stock in this branch'));
      R.busy = false;
      items.sort(function (a, b) { return a[0] < b[0] ? -1 : 1; });
      expSave(c.id, { t: Date.now(), cats: cats, items: items, al: al });
      expTell();
    }).catch(function (e) {
      R.busy = false;
      R.err = e && e.auth ? L('انتهت الجلسة. سجّل الدخول ثم أعد المحاولة', 'Signed out. Sign in, then try again') : String((e && e.message) || '?');
      expTell();
      if (e && e.auth && route()[1] === 'l') showLogin();
    });
  }
  function expAuto(c) {   // a count going on has no list yet
    var R = EXR[c.id];
    if (c.done || expOf(c.id) || (R && (R.busy || Date.now() - R.at < 60000)) || Date.now() - c.created > 3 * 864e5) return;
    setTimeout(function () { if (!document.body.classList.contains('login')) expRead(c); }, 1200);
  }
  function leftOf(c, all) {   // the branch's items with stock not counted on this phone, in the sections chosen (all: every section); null = not read yet
    var e = expOf(c.id), have = {}, cs = !all && c.cats && c.cats.length ? c.cats : null;
    if (!e) return null;
    c.items.forEach(function (it) { have[it.code] = 1; if (e.al && e.al[it.code]) have[e.al[it.code]] = 1; });
    return e.items.filter(function (x) { return !have[x[0]] && (!cs || cs.indexOf(x[2]) >= 0); });
  }
  function secName(e, k) { var f = e.cats.filter(function (x) { return x[0] === k; })[0]; return f ? f[1] : L('بلا قسم', 'No section'); }
  function hm(t) { var d = new Date(t), p = function (n) { return (n < 10 ? '0' : '') + n; }; return p(d.getHours()) + ':' + p(d.getMinutes()); }
  function expState(c) {   // one line: how far the reading is
    var R = EXR[c.id];
    if (R && R.busy) return L('يقرأ قائمة أصناف الفرع… ', 'Reading the branch\'s items… ') + (R.n ? Math.round(R.i / R.n * 100) + '%' : '');
    return R && R.err ? L('تعذرت قراءة قائمة الفرع', 'Could not read the branch\'s items') : '';
  }
  function screenLeft(id, alive) {
    var c = cntLoad(id);
    if (!c) { location.replace('#/inv'); return; }
    if (c.done) { location.replace('#/inv/c/' + id); return; }
    setBar(L('لم يُعدّ بعد', 'Not counted yet'), true, IC.refresh, function () { expRead(c); });
    var sum = el('div', 'card'), st = el('div'), chips = el('div', 'chips wrapc'), find = el('input'), list = el('div', 'card lines'), shown = 60,
      more = btnOf('ghost', L('عرض المزيد', 'Show more'), function () { shown += 200; draw(); });
    find.type = 'search'; find.placeholder = L('ابحث في القائمة', 'Search this list');
    find.addEventListener('input', function () { shown = 60; draw(); });
    var findRow = add(el('div', 'search row'), find);
    add(view, sum, st, chips, findRow, list, more,
      el('div', 'muted small', L('هذه أصناف لها مخزون في SMACC في هذا الفرع ولم تُعدّ على هذا الجوال. الكميات لا تظهر. اختر أقسامك، وعُدّ كل صنف، أو اضغط «غير موجود» إذا بحثت عنه ولم تجده.',
        'These items have stock in SMACC in this branch and are not counted on this phone. Quantities are not shown. Choose your sections, count each item, or tap "Not there" if you looked and did not find it.')));
    function draw() {
      if (!alive()) return;
      var e = expOf(id), R = EXR[id] || {};
      sum.textContent = ''; st.textContent = ''; chips.textContent = ''; list.textContent = '';
      kv(sum, L('الفرع', 'Branch'), c.whName || c.wh);
      findRow.style.display = e ? '' : 'none';
      more.style.display = list.style.display = 'none';
      if (R.busy) {
        add(st, add(el('div', 'card center'), el('div', 'spin'), el('div', null, expState(c)),
          el('div', 'muted small', R.slow ? L('قد يأخذ بضع دقائق. يمكنك الرجوع والعدّ أثناء ذلك.', 'This can take a few minutes. You can go back and count meanwhile.') : L('يمكنك الرجوع والعدّ أثناء ذلك.', 'You can go back and count meanwhile.'))));
      } else if (R.err) add(st, note('bad', L('تعذرت قراءة قائمة الفرع: ', 'Could not read the branch\'s items: ') + R.err), btnOf('', L('إعادة المحاولة', 'Try again'), function () { expRead(c); }));
      else if (!e) add(st, btnOf('', L('قراءة قائمة الفرع', 'Read the branch\'s items'), function () { expRead(c); }));
      if (!e) return;
      var every = leftOf(c, true), mine = leftOf(c), n = {}, tot = {}, cs = c.cats || [], words = normName(find.value).split(' ').filter(Boolean);
      every.forEach(function (x) { n[x[2]] = (n[x[2]] || 0) + 1; });
      e.items.forEach(function (x) { tot[x[2]] = (tot[x[2]] || 0) + 1; });
      var all = cs.length ? e.items.filter(function (x) { return cs.indexOf(x[2]) >= 0; }).length : e.items.length;
      kv(sum, L('لم يُعدّ بعد', 'Not counted yet'), qty(mine.length) + L(' من ', ' of ') + qty(all));
      kv(sum, L('قُرئت القائمة', 'List read at'), dmy(new Date(e.t)) + ' ' + hm(e.t), true);
      var chip = function (k, label, on) {
        var b = el('button', 'chip' + (on ? ' on' : ''), label);
        b.addEventListener('click', function () {
          if (!k) c.cats = [];
          else if (cs.indexOf(k) >= 0) c.cats = cs.filter(function (y) { return y !== k; });
          else c.cats = cs.concat([k]);
          shown = 60; cntSave(c); draw();
        });
        chips.appendChild(b);
      };
      chip('', L('كل الأقسام', 'All sections') + ' (' + every.length + ')', !cs.length);
      e.cats.forEach(function (x) { if (tot[x[0]]) chip(x[0], x[1] + ' (' + (n[x[0]] || 0) + ')', cs.indexOf(x[0]) >= 0); });
      var rows = !words.length ? mine : mine.filter(function (x) { var t = normName(x[1]) + ' ' + x[0]; return words.every(function (w) { return t.indexOf(w) >= 0; }); });
      if (!mine.length) { st.appendChild(note('ok', cs.length ? L('كل أصناف أقسامك معدودة', 'Every item of your sections is counted') : L('كل أصناف الفرع معدودة', 'Every item of the branch is counted'))); return; }
      list.style.display = '';
      if (!rows.length) list.appendChild(el('div', 'muted small', L('لا يوجد', 'None')));
      rows.slice(0, shown).forEach(function (x) {
        var it = { code: x[0], name: x[1] }, ln = el('div', 'line tap'), armed = 0, no = el('button', 'pill nobtn', L('غير موجود', 'Not there'));
        no.type = 'button';
        no.addEventListener('click', function (ev) {
          ev.stopPropagation();
          if (Date.now() - armed > 5000) {
            armed = Date.now(); no.classList.add('bad'); no.textContent = L('بحثت عنه؟ اضغط للتأكيد', 'Looked for it? Tap to confirm');
            setTimeout(function () { if (Date.now() - armed >= 5000) { no.classList.remove('bad'); no.textContent = L('غير موجود', 'Not there'); } }, 5100);
            return;
          }
          bump(c, it, 0, true);
          draw();
        });
        add(ln, add(el('div', 'row'), el('div', 'grow', it.name), no), add(el('div', 'row muted small'), ltr(it.code), el('span', 'grow'), el('span', null, secName(e, x[2]))));
        ln.addEventListener('click', function () { countSheet(c, it, draw); });
        list.appendChild(ln);
      });
      more.style.display = rows.length > shown ? '' : 'none';
    }
    expWatch(draw, alive);
    draw();
    if (!expOf(id) && !(EXR[id] && (EXR[id].busy || EXR[id].err))) expRead(c);
  }

  /* ---------- items not in SMACC, recorded while counting (owner, build 17: "if we have not find an item can we
     quickly add it also it gonna be reported in the app that it got added while counting"; chosen: recorded for the
     office, nothing is created in SMACC from the phone). Kept in the count's news: { id, name, bc, counted, pic (a
     small JPEG), t, by, code / codeName / at once it is an item in SMACC }. The office creates the item in SMACC on
     the PC with that barcode; "Finish the count" finds it by the barcode (or it is picked by hand) and its quantity
     becomes a count line (nw: 1), sent with the next adjustment. */
  function cntNews(c) { if (!Array.isArray(c.news)) c.news = []; return c.news; }
  function newsByBc(c, bc) {
    var k = String(bc || '').toLowerCase();
    return k ? cntNews(c).filter(function (n) { return !n.code && String(n.bc || '').toLowerCase() === k; })[0] || null : null;
  }
  function newsMatch(c, n, row) {   // the item is in SMACC now: its quantity goes into the count
    var x = cntFind(c, row.code);
    if (!x) { x = { code: row.code, name: row.name, counted: 0, sys: null, cost: null, t: 0 }; c.items.push(x); }
    x.counted = Math.round((x.counted + n.counted) * 1000) / 1000;
    x.t = Date.now(); x.nw = 1;
    if (!x.t0) x.t0 = n.t || x.t;
    if (n.bc && x.bc !== 2) x.bc = 1;
    delete x.sentNo;
    n.code = row.code; n.codeName = row.name; n.at = Date.now();
    cntSave(c);
    factsLater(c);
  }
  function newsFind(c) {   // recorded items with a barcode looked up in SMACC (created there since?) → how many found
    var todo = cntNews(c).filter(function (n) { return !n.code && n.bc; }), found = 0, i = 0;
    return new Promise(function (res) {
      (function next() {
        if (i >= todo.length) { res(found); return; }
        var n = todo[i++];
        scnSearch(n.bc, '', true).then(function (rows) { if (rows.length && !n.code) { newsMatch(c, n, rows[0]); found++; } },
          function (e) { if (e && e.auth) { i = todo.length; showLogin(); } }).then(next);
      })();
    });
  }
  function newsPill(n) { return n.code ? add(el('span', 'pill ok'), document.createTextNode(L('صار في SMACC: ', 'In SMACC now: ')), ltr(n.code)) : el('span', 'pill bad', L('غير موجود في SMACC', 'Not in SMACC')); }
  function newsLine(c, n, onTap) {
    var ln = el('div', 'line' + (onTap ? ' tap' : '')), th = n.pic || n.ph ? npImg(c, n, 'nthumb') : null;
    add(ln, add(el('div', 'row'), th, el('div', 'grow', n.name), add(el('b', 'amt'), ltr(qty(n.counted)))),
      add(el('div', 'row muted small wrap'), n.bc ? ltr(n.bc) : el('span', null, L('بلا باركود', 'No barcode')), el('span', 'grow'), newsPill(n)));
    if (onTap) ln.addEventListener('click', onTap);
    return ln;
  }
  // n: a recorded item (null = a new one); pre: { name, bc } to start with; openItem(row): count a SMACC item instead
  function newItemSheet(c, n, pre, after, openItem) {
    openSheet(function (p) {
      if (n && n.code) {   // already an item in SMACC: its quantity is in the count's list
        add(p, el('h3', null, n.name), n.pic || n.ph ? add(el('div', 'picbox'), npImg(c, n, 'itempic')) : null,
          note('ok', L('أُنشئ في SMACC وكميته في قائمة المعدود: ', 'Created in SMACC; its quantity is in the counted list: ') + (n.codeName || '') + ' (' + n.code + ')'),
          btnOf('ghost', L('إغلاق', 'Close'), closeSheet));
        return;
      }
      var isNew = !n, pic = n ? n.pic || NP[c.id + '|' + n.id] || '' : '', newPic = false, picJob = null, picWait = el('div', 'muted small', pre || !n ? L('صوّر العلبة: تظهر الصورة في ملف Excel للمكتب.', 'Take a photo of the box: it shows in the Excel file for the office.') : ''), name = el('input'), bc = el('input'), q = numIn('', n ? '+ 0' : '0'), msg = el('div');
      name.value = n ? n.name : (pre && pre.name) || ''; name.placeholder = L('اسم الصنف كما على العلبة', 'The item\'s name as on the box');
      bc.type = 'text'; bc.dir = 'ltr'; bc.autocomplete = 'off'; bc.setAttribute('enterkeyhint', 'next');
      bc.value = n ? n.bc || '' : (pre && pre.bc) || ''; bc.placeholder = L('امسح أو اكتب الباركود', 'Scan or type the barcode');
      var img = el('img', 'itempic'), picWrap = el('div', 'card picbox');
      img.alt = '';
      var showPic = function () { img.style.display = pic ? '' : 'none'; if (pic) img.src = pic; };
      add(p, el('h3', null, isNew ? L('صنف غير موجود في SMACC', 'An item not in SMACC') : n.name),
        note('warn', L('يُسجّل في هذا الجرد فقط، ولا يُنشأ في SMACC من الجوال. يُنشئه المكتب في SMACC من الملف الذي ترسله.',
          'Recorded in this count only; it is not created in SMACC from the phone. The office creates it in SMACC from the file you send.')),
        field(L('اسم الصنف', 'Item name'), name),
        add(el('label', 'fld'), el('span', null, L('الباركود (إن وُجد)', 'Barcode (if it has one)')),
          add(el('div', 'bcrow'), bc, canScan() ? scanBtn(function (code) { if (code) bc.value = bcKey(code); }) : null)));
      if (window.ZodForm && window.ZodForm.shrinkImage) {
        var pick = function (camera) {
          var i = el('input');
          i.type = 'file'; i.accept = 'image/*'; i.style.display = 'none';
          if (camera) i.setAttribute('capture', 'environment');
          i.addEventListener('change', function () {
            var f = i.files && i.files[0];
            if (!f) return;
            picWait.textContent = L('تُجهَّز الصورة…', 'Preparing the picture…');
            var my = picJob = window.ZodForm.shrinkImage(f, 15000).then(dataUrlOf).then(function (src) { pic = src; newPic = true; showPic(); i.value = ''; return true; },
              function () { i.value = ''; toast(L('تعذر قراءة الصورة، صوّرها مرة أخرى', 'Could not read the picture, take it again'), 4000); return false; })
              .then(function (ok) { if (picJob === my) { picJob = null; picWait.textContent = ''; } return ok; });
          });
          return i;
        };
        var cam = pick(true), gal = pick(false);
        add(p, add(picWrap, img, picWait, add(el('div', 'row2'),
          btnOf('', '📷 ' + L('صورة الصنف', 'Photo of the item'), function () { cam.click(); }),
          btnOf('ghost', '🖼 ' + L('من المعرض', 'From the gallery'), function () { gal.click(); })), cam, gal));
      }
      showPic();
      if (n && n.ph && !pic) npGet(c, n).then(function (v) { if (v && !newPic) { pic = v; showPic(); } });
      if (n) { var inf = el('div', 'card'); kv(inf, L('المعدود حتى الآن', 'Counted so far'), add(el('b'), ltr(qty(n.counted)))); p.appendChild(inf); }
      add(p, field(n ? L('أضف كمية، أو اكتب العدد كاملاً واضغط «تعيين»', 'Add a quantity, or type the full count and tap "Set"') : L('الكمية المعدودة', 'Counted quantity'), q), msg);
      var busy = false;
      var save = function (set) {
        if (busy) return;
        if (picJob) {   // the photo is still being made small: saved with it (the office needs it), not without
          busy = true;
          picJob.then(function (ok) { busy = false; if (ok && msg.isConnected && document.body.classList.contains('sheet')) save(set); });
          return;
        }
        if (/^\d{8,}$/.test(latin(q.value).replace(/[\s,]/g, ''))) { toast(L('هذا رقم باركود وليس كمية', 'That is a barcode, not a quantity'), 3000); buzz(300); q.value = ''; q.focus(); return; }
        var nm = name.value.replace(/\s+/g, ' ').trim(), b = bcKey(bc.value), v = readNum(q);
        if (!nm) { toast(L('اكتب اسم الصنف', 'Type the item\'s name')); name.focus(); return; }
        if (b && !bcValid(b)) { toast(L('باركود غير صالح: أرقام وحروف إنجليزية فقط، بدون مسافات', 'Not a valid barcode: digits and English letters only, no spaces'), 3000); bc.focus(); return; }
        if (v == null || !(v > 0)) { toast(L('اكتب كمية صحيحة (صنف سُجّل بالخطأ: احذفه)', 'Type a valid quantity (an item recorded by mistake: remove it)'), 3000); q.focus(); return; }
        var dup = b ? newsByBc(c, b) : null;
        if (dup && dup !== n) { toast(L('هذا الباركود مسجّل في هذا الجرد: ', 'This barcode is already recorded in this count: ') + dup.name, 4000); return; }
        var qd = b ? bcQueued(b) : null;
        if (qd) { msg.textContent = ''; msg.appendChild(note('bad', L('هذا الباركود رُبط بصنف من SMACC: ', 'This barcode is linked to a SMACC item: ') + (qd.name || qd.code))); return; }
        busy = true; msg.textContent = ''; msg.appendChild(spinner());
        // the barcode already in SMACC: it is an item, to be counted as one
        (b ? scnSearch(b, '', true) : Promise.resolve([])).catch(function (e) { if (e && e.auth) throw e; return []; }).then(function (rows) {
          busy = false; msg.textContent = '';
          if (!document.body.classList.contains('sheet') || !msg.isConnected) return;
          if (rows.length) {
            var r = rows[0];
            add(msg, note('bad', L('هذا الباركود لصنف موجود في SMACC: ', 'This barcode is an item in SMACC: ') + r.name + ' (' + r.code + ')'),
              btnOf('', L('عُدّ هذا الصنف', 'Count this item'), function () { closeSheet(); if (openItem) openItem(r); }));
            return;
          }
          if (isNew) { n = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5), name: nm, bc: b, counted: v, pic: pic, t: Date.now(), by: c.by || '' }; cntNews(c).push(n); }
          else { n.name = nm; n.bc = b; if (newPic) { n.pic = pic; delete NP[c.id + '|' + n.id]; } n.counted = Math.max(0, Math.round((set ? v : n.counted + v) * 1000) / 1000); n.t = Date.now(); }
          if (!cntSave(c)) return;
          if (n.pic) npMove(c);
          buzz(25);
          toast(nm + ': ' + qty(n.counted), 1600);
          closeSheet();
          after();
        }, function () { busy = false; msg.textContent = ''; closeSheet(); showLogin(); });
      };
      if (n) add(p, add(el('div', 'row2'), btnOf('ghost', '= ' + L('تعيين', 'Set'), function () { save(true); }), btnOf('', '+ ' + L('إضافة', 'Add'), function () { save(false); })));
      else p.appendChild(btnOf('', L('حفظ', 'Save'), function () { save(true); }));
      q.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); save(!n); } });
      bc.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); q.focus(); } });
      if (n) {   // created in SMACC since, with no barcode or another one: picked by hand
        var findIn = el('input'), found = el('div'), ft = 0, fr = 0;
        findIn.type = 'search'; findIn.placeholder = L('اسم الصنف أو رمزه في SMACC', 'The item\'s name or code in SMACC');
        findIn.addEventListener('input', function () {
          clearTimeout(ft);
          var t = latin(findIn.value).trim(), my = ++fr;
          found.textContent = '';
          if (t.length < 2) return;
          ft = setTimeout(function () {
            found.appendChild(spinner());
            itemSearch(t, '').then(function (rows) {
              if (my !== fr) return;
              found.textContent = '';
              if (!rows.length) { found.appendChild(el('div', 'muted small', L('لا يوجد', 'None'))); return; }
              rows.slice(0, 8).forEach(function (it) {
                var card = itemRow(it, ''), armed = 0;
                card.addEventListener('click', function () {
                  if (Date.now() - armed > 4000) { armed = Date.now(); toast(L('اضغط مرة أخرى لاعتباره هذا الصنف: ', 'Tap again to make it this item: ') + it.name, 3000); return; }
                  newsMatch(c, n, it);
                  toast(L('صار في الجرد كصنف من SMACC: ', 'Now in the count as a SMACC item: ') + it.name, 3000);
                  closeSheet();
                  after();
                });
                found.appendChild(card);
              });
            }, function (e) { if (my === fr) { found.textContent = ''; if (e && e.auth) showLogin(); } });
          }, 500);
        });
        add(p, el('h4', null, L('أُنشئ في SMACC؟', 'Created in SMACC?')), el('div', 'muted small', L('اختر الصنف من SMACC لتدخل كميته في المعدود.', 'Pick the item from SMACC so its quantity goes into the counted list.')), findIn, found);
        var armed = 0, del = btnOf('ghost', L('حذف هذا الصنف من الجرد', 'Remove this item from the count'), function () {
          if (Date.now() - armed > 4000) { armed = Date.now(); del.textContent = L('اضغط مرة أخرى للحذف', 'Tap again to remove'); return; }
          cntNews(c).splice(cntNews(c).indexOf(n), 1);
          cntSave(c);
          closeSheet();
          after();
        });
        p.appendChild(del);
      }
      setTimeout(function () { if (document.body.classList.contains('sheet')) (name.value ? q : name).focus(); }, 200);
    });
  }

  function screenInv(alive) {
    setBar(L('جرد المخزون', 'Stock count'), true);
    add(view, btnOf('', '+ ' + L('جرد جديد', 'New count'), newCountSheet));
    var list = el('div');
    cntIds().forEach(function (id) {
      var c = cntLoad(id);
      if (!c) return;
      var d = c.items.filter(function (it) { return !it.sentNo; }).length;   // blind: not sent yet, not "differences"
      var card = el('button', 'card tap');
      card.style.cssText = 'display:block;width:100%;text-align:start';
      add(card, add(el('div', 'row'), el('div', 'grow', c.name), el('span', 'pill', c.whName || c.wh)),
        add(el('div', 'row muted small wrap'), ltr(dmy(new Date(c.created))), cntWho(c) ? el('span', null, ' · ' + cntWho(c)) : null, el('span', 'grow'),
          el('span', null, qty(c.items.length) + L(' صنف', ' items') + (d && c.sent.length ? ' · ' + d + L(' لم تُرسل', ' not sent') : '') +
            (cntNews(c).length ? ' · ' + cntNews(c).length + L(' غير موجود في SMACC', ' not in SMACC') : '')),
          c.sent.length ? el('span', 'pill ok', L('تسويات: ', 'Adjustments: ') + c.sent.length) : null,
          c.done ? el('span', 'pill ok', L('أُرسل للمكتب', 'Sent to the office')) : null));
      card.addEventListener('click', function () { go('inv/c/' + id); });
      list.appendChild(card);
    });
    if (list.childNodes.length) add(view, el('h2', null, L('عمليات الجرد على هذا الجوال', 'Counts on this phone')), list);
    if (can('stockadjustmentpage')) add(view, btnOf('ghost', L('تسويات المخزون في SMACC', 'Stock adjustments in SMACC'), function () { go('adj'); }));
    if (can('itemcardopeningstockpage')) add(view, btnOf('ghost', L('مخزون أول المدة', 'Opening stock'), function () { go('new/os'); }));
    add(view, el('h2', null, L('طريقة الجرد', 'How to count')), el('div', 'card small muted pre', L(
      '• اختر الفرع، ثم امسح الباركود بالكاميرا أو بقارئ الباركود، أو اكتب الرمز واضغط إدخال.\n• الوضع السريع: كل مسح يضيف 1 بدون نافذة، مناسب للعد قطعة قطعة. الصنف المختار بالاسم تفتح نافذته دائماً.\n• صنف بلا باركود: ابحث عنه بالاسم، ثم امسح باركوده من خانة «باركود الصنف». أو امسح الباركود أولاً ثم اختر الصنف بالاسم. يُحفظ الباركود في SMACC وحده خلال ثوانٍ بدون أي زر.\n• الجرد أعمى دائماً: لا تظهر كمية SMACC ولا الفروقات ولا قيمتها، ولا يظهر المخزون في أي شاشة من التطبيق ما دام على الجوال جرد لم يُرسل للمكتب.\n• «لم يُعدّ بعد»: أصناف الفرع التي لها مخزون ولم تُعدّ على هذا الجوال، بدون كميات. اختر أقسامك وعُدّ كل صنف. إذا بحثت عنه ولم تجده اضغط «غير موجود» مرتين.\n• «إنهاء الجرد» يرسل للمكتب ملف Excel فيه عدد كل صنف ووقت عدّه. لا يُحفظ شيء في SMACC من الجوال: المكتب يراجع العدد ثم يُدخل التسوية.\n• عدة جوالات: لكل جوال جرده وملفه، ولا يرى عدّ الجوالات الأخرى، فقسّموا الأقسام بينكم. اسم من يعدّ يُكتب عند بدء الجرد ويظهر في الملف.\n• عُدّ الصنف كله (كل أماكنه) في جوال واحد.\n• عدد كبير (200 أو أكثر): يسأل التطبيق هل هو حبات أم كراتين، ويحسب الحبات.\n• صنف غير موجود في SMACC: «+ صنف غير موجود في SMACC»، أو الزر تحت «لا يوجد صنف»: اسمه وباركوده وصورته وكميته. يُسجّل في الجرد فقط ولا يُنشأ في SMACC من الجوال، ويظهر مع صورته في ملف Excel ليُنشئه المكتب.\n• باركود موجود على صنف آخر في SMACC: لا يقبله SMACC على صنفين، فيُسجّل مع الصنفين في ملف Excel ليصحّحه المكتب. أكمل العدّ.\n• صنف عُدّ بالخطأ يُحذف من نافذته ما دام لم يُرسل. الجرد نفسه لا يُحذف: يبقى على هذا الجوال.\n• باركود الصنف اختياري: صنف بلا باركود في SMACC تظهر في نافذته رسالة لمسح باركوده، وعليه «بلا باركود» في القائمة.',
      '• Pick the branch, then scan barcodes with the camera or a barcode reader, or type the code and press Enter.\n• Quick mode: each scan adds 1 with no window, for counting piece by piece. An item picked by name always opens its window.\n• An item with no barcode: find it by name, then scan its barcode in the "Item barcode" box. Or scan the barcode first, then pick the item by name. The barcode is saved in SMACC by itself within seconds, with no button.\n• Every count is blind: no SMACC quantity, difference or value shows, and no screen of the app shows stock while this phone has a count not yet sent to the office.\n• "Not counted yet": the branch\'s items with stock that are not counted on this phone, without quantities. Choose your sections and count each item. If you looked and it is not there, tap "Not there" twice.\n• "Finish the count" sends the office an Excel file with each item\'s count and the time it was counted. Nothing is saved in SMACC from the phone: the office checks the count, then enters the adjustment.\n• Several phones: each phone has its own count and file and does not see the others, so share out the sections. The name of the person counting is typed when the count starts and shows in the file.\n• Count all of an item (every place it is in) on one phone.\n• A large number (200 or more): the app asks if it is pieces or cartons, and works out the pieces.\n• An item not in SMACC: "+ Item not in SMACC", or the button under "No item": its name, barcode, photo and quantity. It is recorded in the count only, not created in SMACC from the phone, and shows with its photo in the Excel file for the office to create.\n• A barcode that is on another item in SMACC: SMACC takes it on one item only, so it is noted with both items in the Excel file for the office to check. Go on counting.\n• An item counted by mistake can be removed in its window while it is not sent. The count itself cannot be deleted: it stays on this phone.\n• The item barcode is optional: an item with no barcode in SMACC asks for one in its window and shows "No barcode" in the list.')));
  }
  function newCountSheet() {
    openSheet(function (p) {
      var name = el('input'); name.value = L('جرد ', 'Count ') + dmy(new Date());
      var by = el('input'); by.placeholder = L('اسم من يعدّ', 'Name of the person counting');
      try { by.value = localStorage.getItem('zodapp|counter') || ''; } catch (e) { by.value = ''; }
      var whBox = el('div'), ownBox = el('div'), pick = { wh: '', whName: '' }, own = { wh: '', whName: '', ok: '' };
      whBox.appendChild(spinner());
      add(p, el('h3', null, L('جرد جديد', 'New count')), field(L('اسم الجرد', 'Name'), name), field(L('العادّ', 'Counted by'), by), whBox, ownBox,
        el('div', 'muted small', L('جرد أعمى: لا تظهر كمية SMACC ولا الفروقات. عند الانتهاء يُرسل ملف Excel للمكتب.', 'Blind count: SMACC\'s quantities and the differences are not shown. At the end an Excel file goes to the office.')),
        btnOf('', L('بدء الجرد', 'Start counting'), function () {
          if (!pick.wh) { toast(L('اختر الفرع', 'Choose the branch')); return; }
          if (own.wh && pick.wh !== own.wh && own.ok !== pick.wh) {   // a login SMACC holds to its own branch: helping in another one, or a wrong pick
            own.ok = pick.wh; buzz(120); ownBox.textContent = '';
            ownBox.appendChild(note('warn', L('حسابك على: ', 'Your login is on: ') + own.whName + L('. الجرد سيكون لـ: ', '. This count is for: ') + pick.whName + L('. اضغط «بدء الجرد» مرة أخرى إذا كان صحيحاً.', '. Tap "Start counting" again if that is right.')));
            return;
          }
          var who = by.value.replace(/\s+/g, ' ').trim(), user = '';
          if (!who) { toast(L('اكتب اسم من يعدّ', 'Type the name of the person counting')); by.focus(); return; }
          try { user = localStorage.getItem('zodapp|user') || ''; localStorage.setItem('zodapp|counter', who); } catch (e) { /* ignore */ }
          var c = { id: Date.now().toString(36), name: name.value.trim() || L('جرد', 'Count'), by: who, user: user, wh: pick.wh, whName: pick.whName, blind: true, quick: false, created: Date.now(), items: [], sent: [] };
          if (!cntSave(c)) return;
          closeSheet();
          go('inv/c/' + c.id);
        }));
      codeList('INV_WarehouseNames', '0').then(function (whs) {
        whBox.textContent = '';
        var lk = lockFor('cnt');
        // a login held to one branch: that branch is chosen, and another one can be (the count is a file for the
        // office, not a SMACC document; owner 17/12/2026: "some users ... are locked to the warehouse they at")
        if (lk.whOff && lk.wh) { var f0 = whByCode(whs, lk.wh); own.wh = lk.wh; own.whName = f0 ? f0.name : lk.whName || lk.wh; }
        var s = selectEl([['', L('اختر…', 'Choose…')]].concat(whs.map(function (x) { return [x.code, x.name]; })), lk.wh || S.wh || '');
        var upd = function () { var f = whByCode(whs, s.value); pick.wh = s.value; pick.whName = f ? f.name : ''; ownBox.textContent = ''; };
        s.addEventListener('change', upd); upd();
        whBox.appendChild(field(L('الفرع', 'Branch'), s));
      }, function () { whBox.textContent = L('تعذر تحميل الفروع', 'Could not load the branches'); });
    });
  }
  function screenCount(id, alive) {
    var c = cntLoad(id);
    if (!c) { location.replace('#/inv'); return; }
    if (c.done) { screenSent(c, id); return; }
    setBar(c.name, true, IC.chart, function () { go('inv/d/' + id); });
    var inp = el('input'), run = 0, tm = 0, all = false, SQ = [], sqBusy = false;
    inp.type = 'search'; inp.placeholder = L('امسح أو اكتب الرمز أو الاسم', 'Scan or type a code or name'); inp.setAttribute('enterkeyhint', 'go');
    var quick = el('button', 'chip' + (c.quick ? ' on' : ''), L('سريع: كل مسح +1', 'Quick: each scan +1'));
    quick.addEventListener('click', function () { c.quick = !c.quick; quick.classList.toggle('on', c.quick); cntSave(c); inp.focus(); });
    var sum = el('div', 'muted small'), res = el('div'), listH = el('h2'), list = el('div', 'card lines'), more = btnOf('ghost', L('عرض الكل', 'Show all'), function () { all = true; drawList(); });
    // a scanned barcode SMACC does not know: the next item picked by name gets it
    var pend = '', pendBox = el('div'), bcLine = el('button', 'linkish small');
    bcLine.type = 'button';
    bcLine.addEventListener('click', function () { bcListSheet(c.id); });
    function setPend(t) {
      pend = t || '';
      pendBox.textContent = '';
      if (!pend) return;
      add(pendBox, add(el('div', 'note warn'), document.createTextNode(L('الباركود ', 'Barcode ')), ltr(pend),
        document.createTextNode(L(' غير موجود على أي صنف. اكتب اسم الصنف واختره ليُربط به هذا الباركود.', ' is not on any item. Type the item\'s name and pick it: the barcode is linked to it by itself.'))),
        add(el('div', 'row2'), btnOf('ghost', L('إلغاء الربط', 'Cancel linking'), function () { setPend(''); inp.focus(); }),
          btnOf('ghost', L('تسجيله كصنف غير موجود في SMACC', 'Record it as an item not in SMACC'), function () { var b = pend; setPend(''); newItem({ bc: b }); })));
    }
    // an item SMACC does not have: recorded for the office (build 17)
    var newsH = el('h2'), newsList = el('div', 'card lines');
    function newItem(pre, n) { newItemSheet(c, n || null, pre || {}, function () { drawList(); focusBack(c.cam); }, function (row) { found(row, 'pick', c.cam); }); }
    function notFoundBtn(t) {   // under "no item with this code or name"
      var k = bcKey(t), codeLike = /^[A-Za-z0-9\/-]+$/.test(k) && /\d/.test(k);
      return btnOf('ghost', '+ ' + L('تسجيله كصنف غير موجود في SMACC', 'Record it as an item not in SMACC'), function () { res.textContent = ''; inp.value = ''; newItem(codeLike ? { bc: k } : { name: t }); });
    }
    var newChip = el('button', 'chip', '+ ' + L('صنف غير موجود في SMACC', 'Item not in SMACC'));
    newChip.addEventListener('click', function () { var b = pend; setPend(''); newItem(b ? { bc: b } : {}); });   // an unknown barcode just scanned goes with it
    function drawBcLine() {
      var a = BCQ.filter(function (x) { return x.cnt === c.id; });
      bcLine.style.display = a.length ? '' : 'none';
      if (!a.length) return;
      bcLine.textContent = bcParts(a);
    }
    drawBcLine();
    bcWatch(drawBcLine, alive);
    bcRun();   // links left from before (e.g. after signing in again)
    setTimeout(function () { if (alive()) bcWarm(); }, 300);
    factsLater(c);
    var leftBtn = btnOf('ghost', '', function () { go('inv/l/' + id); });
    function drawLeft() {
      var l = leftOf(c);
      leftBtn.textContent = (l ? L('لم يُعدّ بعد', 'Not counted yet') + ' (' + qty(l.length) + ')' : expState(c) || L('لم يُعدّ بعد', 'Not counted yet')) + (c.cats && c.cats.length && l ? L(' · أقسامي', ' · my sections') : '');
    }
    expWatch(drawLeft, alive);
    expAuto(c);
    npMove(c);   // photos of a count started before build 20
    add(view, add(el('div', 'search row'), inp, canScan() ? scanBtn(function (code) { if (code && alive()) scanIn(latin(code).trim(), true); else if (code) scanHold(); }, true) : null),
      add(el('div', 'card'), add(el('div', 'row'), el('div', 'grow', c.whName || c.wh), c.blind ? el('span', 'pill zero', L('جرد أعمى', 'Blind')) : null),
        cntWho(c) ? el('div', 'muted small', L('العادّ: ', 'Counted by: ') + cntWho(c)) : null, sum, hubLine(c), bcLine),
      add(el('div', 'chips'), quick, newChip), leftBtn, pendBox, res, listH, list, more, newsH, newsList,
      add(el('div', 'row2'), btnOf('ghost', c.blind ? L('إنهاء الجرد', 'Finish the count') : L('الفروقات', 'Differences'), function () { go('inv/d/' + id); }), btnOf('ghost', L('تصدير Excel', 'Export (Excel)'), function () { cntFile(c); })));
    /* a line already on the screen is used again when nothing in it changed, and at most 40 items and 12 items not
       in SMACC are shown until asked for: a save costs the same at 20 items and at 1,100 */
    var keep = {}, allNews = false, moreNews = btnOf('ghost', L('عرض الكل', 'Show all'), function () { allNews = true; drawList(); });
    newsList.insertAdjacentElement('afterend', moreNews);
    function lineOf(k, sig, make) { var o = keep[k]; if (!o || o.sig !== sig) o = keep[k] = { sig: sig, el: make() }; return o.el; }
    function lay(box, els) {   // put these lines in the box, touching only what differs
      var i = 0, at = box.firstChild;
      for (; i < els.length; i++) { if (at === els[i]) at = at.nextSibling; else box.insertBefore(els[i], at); }
      while (at) { var nx = at.nextSibling; box.removeChild(at); at = nx; }
    }
    function drawList() {
      if (!alive()) return;
      var rows = c.items.slice().sort(function (a, b) { return (b.t || 0) - (a.t || 0); });
      listH.textContent = L('المعدود', 'Counted') + ' (' + rows.length + ')';
      list.style.display = rows.length ? '' : 'none';
      lay(list, (all ? rows : rows.slice(0, 40)).map(function (it) { return lineOf('i' + it.code, [it.name, it.counted, it.sys, it.sentNo, it.nw, it.box, it.bc].join('|'), function () {
        var d = diffOf(it), ln = el('div', 'line tap');
        add(ln, add(el('div', 'row'), el('div', 'grow', it.name), add(el('b', 'amt'), ltr(qty(it.counted)))),
          add(el('div', 'row muted small'), ltr(it.code), el('span', 'grow'),
            !c.blind && d != null ? add(el('span', 'pill ' + (d > 0 ? 'ok' : d < 0 ? 'bad' : 'zero')), ltr((d > 0 ? '+' : '') + qty(d))) : null,
            it.sentNo ? el('span', 'pill', c.blind ? L('أُرسل', 'Sent') : it.sentNo === '=' ? L('مطابق', 'Matched') : L('في تسوية', 'Adjusted')) : null,
            it.nw ? el('span', 'pill', L('جديد', 'New')) : null,
            it.box ? el('span', 'pill', L('كراتين', 'Cartons')) : null,
            it.bc === 0 ? el('span', 'pill bad', L('بلا باركود', 'No barcode')) : null));
        ln.addEventListener('click', function () { countSheet(c, it, function () { drawList(); focusBack(c.cam); }); });
        return ln;
      }); }));
      more.style.display = !all && rows.length > 40 ? '' : 'none';
      var nws = cntNews(c).slice().sort(function (a, b) { return (b.t || 0) - (a.t || 0); });
      newsH.textContent = L('غير موجود في SMACC', 'Not in SMACC') + ' (' + nws.length + ')';
      newsH.style.display = newsList.style.display = nws.length ? '' : 'none';
      lay(newsList, (allNews ? nws : nws.slice(0, 12)).map(function (n) {
        return lineOf('n' + n.id, [n.name, n.bc, n.counted, n.code, n.ph, (n.pic || '').length].join('|'), function () { return newsLine(c, n, function () { newItem(null, n); }); });
      }));
      moreNews.style.display = !allNews && nws.length > 12 ? '' : 'none';
      sum.textContent = qty(c.items.length) + L(' صنف معدود', ' items counted') + ' · ' + L('مجموع الكميات ', 'total quantity ') + qty(c.items.reduce(function (s, it) { return s + it.counted; }, 0)) +
        (nws.length ? ' · ' + nws.length + L(' غير موجود في SMACC', ' not in SMACC') : '');
      drawLeft();
    }
    function focusBack(cam) {   // after the camera, no keyboard popping up after each item; a barcode reader types into the box
      if (cam) { var a = document.activeElement; if (a && a !== document.body && a.blur) a.blur(); return; }
      setTimeout(function () { if (alive() && !document.body.classList.contains('sheet')) inp.focus(); }, 250);
    }
    // how: 'scan' (camera, barcode reader, or a code + Enter) or 'pick' (picked from the search). Quick mode adds 1
    // for a scan only; an item picked by name opens its window (quantity, and its barcode if it has none).
    function found(it, how, cam, t) {
      res.textContent = '';
      inp.value = '';
      var lk = pend, viaBc = how === 'scan' && !!t && bcKey(t).toUpperCase() !== String(it.code).toUpperCase();
      setPend('');
      c.cam = !!cam;
      if (c.quick && !lk && how === 'scan') {
        var x = bump(c, it, 1);
        if (viaBc && x.bc !== 1 && x.bc !== 2) { x.bc = 1; cntSave(c); }
        scanSay((it.name || it.code) + '  ·  ' + qty(x.counted));
        drawList(); focusBack(cam);
        return;
      }
      if (SQ.length) { SQ = []; toast(L('امسح الصنف التالي بعد إغلاق هذه النافذة', 'Scan the next item after closing this window'), 2500); }
      countSheet(c, it, function () { drawList(); focusBack(cam); }, lk, viaBc);
    }
    function showRows(rows) {   // search results: no stock (blind count)
      rows.slice(0, 30).forEach(function (it) {
        var x = cntFind(c, realCode(c, it.code)), card = itemRow(it, '', x ? add(el('span', 'pill'), document.createTextNode(L('معدود ', 'Counted ')), ltr(qty(x.counted))) : null);
        card.addEventListener('click', function () { found(it, 'pick', c.cam); });
        res.appendChild(card);
      });
    }
    function failed(e) { res.textContent = ''; if (e && e.auth) showLogin(); else res.appendChild(note('bad', L('تعذر البحث', 'Search failed'))); }
    /* Scans (camera, barcode reader, a code + Enter) are looked up one after another, in the order they came:
       before build 16 a scan made while the one before was still being looked up in SMACC replaced it, and the
       first was lost. A code or barcode found once is kept for this run of the app: scanning the same item again
       (counting piece by piece) needs no SMACC call. */
    function scanIn(t, cam) {
      if (!t) return;
      clearTimeout(tm); run++;   // a name search typed before is not wanted any more
      SQ.push({ t: t, cam: !!cam });
      nextScan();
    }
    function nextScan() {
      if (!alive()) { SQ = []; scanBusy = false; return; }
      if (sqBusy) return;
      scanBusy = !!SQ.length;   // a barcode link waits for the scan being looked up (bcRun)
      if (!SQ.length) return;
      var s = SQ.shift();
      sqBusy = true;
      exactFind(s.t, s.cam).then(function () { sqBusy = false; nextScan(); }, function () { sqBusy = false; nextScan(); });
    }
    function exactFind(t, cam) {
      var k = bcKey(t), key = k.toUpperCase(), its = bcItems(k), x0 = cntFind(c, t) || cntFind(c, key), codeLike = /^[A-Za-z0-9\/-]+$/.test(k);
      if (its.length === 1) { found(its[0], 'scan', cam, t); return Promise.resolve(); }   // linked here, maybe not in SMACC yet
      if (its.length) {   // scanned for one item here and on another one in SMACC
        if (SQ.length) { SQ = []; toast(L('اختر الصنف أولاً، ثم امسح التالي', 'Pick the item first, then scan the next one'), 2500); }
        res.textContent = ''; c.cam = !!cam; scanHold();
        res.appendChild(bcTwo(its, function (x) { found(x, 'pick', cam); }));
        focusBack(cam);
        return Promise.resolve();
      }
      if (HIT[key]) { found(HIT[key], 'scan', cam, t); return Promise.resolve(); }
      if (x0) { found({ code: x0.code, name: x0.name }, 'scan', cam, t); return Promise.resolve(); }
      var nw = newsByBc(c, k);
      if (nw) {   // an item recorded as not in SMACC, scanned again
        res.textContent = ''; c.cam = !!cam;
        if (c.quick && !pend) { nw.counted = Math.round((nw.counted + 1) * 1000) / 1000; nw.t = Date.now(); cntSave(c); buzz(25); toast(nw.name + ': ' + qty(nw.counted), 1600); scanSay(nw.name + '  ·  ' + qty(nw.counted)); drawList(); focusBack(cam); }
        else { if (SQ.length) SQ = []; newItem(null, nw); }
        return Promise.resolve();
      }
      res.textContent = '';
      res.appendChild(spinner());
      return itemSearch(t, '').then(function (rows) {
        if (!alive()) return;
        res.textContent = '';
        var hit = rows.filter(function (r) { return r.code.toUpperCase() === key; })[0] || (rows.length === 1 ? rows[0] : null);
        if (hit && codeLike) { HIT[key] = { code: hit.code, name: hit.name }; found(hit, 'scan', cam, t); return; }
        if (hit) { found(hit, 'pick', cam, t); return; }   // a name typed + Enter, one item: its window
        // an unknown barcode (from the camera, or 8-14 digits from a barcode reader): link it to the next item picked
        scanHold();   // not counted by itself: the screen is needed
        if (!rows.length && feat('bc') && bcValid(k) && (cam || /^\d{8,14}$/.test(k))) { setPend(k); inp.value = ''; buzz(250); focusBack(cam); return; }
        if (!cam && !inp.value) inp.value = t;   // taken out on Enter (a barcode reader's next scan must not be added to it)
        if (!rows.length) { add(res, note('warn', L('لا يوجد صنف بهذا الرمز أو الاسم: ', 'No item with this code or name: ') + t), notFoundBtn(t)); buzz(250); if (!cam) inp.select(); return; }
        showRows(rows);
      }, function (e) { if (alive()) failed(e); });
    }
    function search(t) {   // a name (or part of a code) being typed
      var my = ++run;
      res.textContent = '';
      res.appendChild(spinner());
      itemSearch(t, '').then(function (rows) {
        if (!alive() || my !== run) return;
        res.textContent = '';
        if (!rows.length) { add(res, note('warn', L('لا يوجد صنف بهذا الرمز أو الاسم: ', 'No item with this code or name: ') + t), notFoundBtn(t)); return; }
        showRows(rows);
      }, function (e) { if (alive() && my === run) failed(e); });
    }
    inp.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      clearTimeout(tm);
      var t = latin(inp.value).trim();
      if (t) { inp.value = ''; scanIn(t, false); }
    });
    inp.addEventListener('input', function () {
      clearTimeout(tm);
      var t = latin(inp.value).trim();
      if (t.length < 2) { run++; if (!sqBusy) res.textContent = ''; return; }
      tm = setTimeout(function () { search(t); }, 600);   // a barcode reader types fast and ends with Enter
    });
    drawList();
    if (!c.cam) setTimeout(function () { inp.focus(); }, 150);
  }
  function countSheet(c, it, after, link, viaBc) {   // link: a scanned barcode SMACC did not know, for this item; viaBc: found by its barcode
    if (realCode(c, it.code) !== it.code) it = { code: realCode(c, it.code), name: it.name };
    var x = cntFind(c, it.code);
    openSheet(function (p) {
      var have = x ? x.counted : 0, n = numIn('', have ? '+ 0' : '0'), info = el('div', 'card');
      var bcB = { known: null };
      kv(info, L('المعدود حتى الآن', 'Counted so far'), add(el('b'), ltr(qty(have))));
      if (!c.blind) {
        var sysRow = el('div', 'muted small', L('كمية SMACC: …', 'SMACC quantity: …'));
        info.appendChild(sysRow);
        var show = function (v) { sysRow.textContent = ''; add(sysRow, document.createTextNode(L('كمية SMACC في الفرع: ', 'SMACC quantity in the branch: ')), ltr(qty(v))); };
        if (x && x.sys != null) show(x.sys);
        else stockIn(it.code, c.wh, c.whName).then(show, function () { sysRow.textContent = ''; });
      }
      add(p, itemTitle(it), add(el('div', 'muted small'), ltr(it.code)),
        link && feat('bc') ? linkTop(it, link, c.id) : null,
        info,
        field(have ? L('أضف كمية، أو اكتب العدد كاملاً واضغط «تعيين»', 'Add a quantity, or type the full count and tap "Set"') : L('الكمية المعدودة', 'Counted quantity'), n));
      /* A very large number (owner, 17/12/2026: 'Asks "pieces or cartons?"'): at فرع الإنارة a tape was saved as 1,000
         cartons instead of pieces. The limit is the same for every item, so the question says nothing about SMACC's
         quantity (11 of البلدية's 1,137 items have 200 or more). The answer goes into the Excel file. */
      var ask = el('div'), zeroAt = 0, sure = '';
      var askBig = function (v, set) {
        ask.textContent = ''; buzz(250); n.blur();
        add(ask, add(el('div', 'note warn'), document.createTextNode(L('العدد كبير: ', 'A large number: ')), ltr(qty(v)), document.createTextNode(L('. هل هو عدد الحبات أم الكراتين؟', '. Is it pieces or cartons?'))),
          add(el('div', 'row2'),
            btnOf('', L('حبات', 'Pieces'), function () { sure = 'p'; done(set); }),
            btnOf('ghost', L('كراتين', 'Cartons'), function () {
              var per = numIn('', '0'), out = el('div', 'muted small'), total = function () { var k = readNum(per); return k > 0 ? Math.round(v * k * 1000) / 1000 : null; };
              per.addEventListener('input', function () { var t = total(); out.textContent = t == null ? '' : L('المجموع بالحبات: ', 'Total in pieces: ') + qty(t); });
              ask.textContent = '';
              add(ask, add(el('div', 'note warn'), ltr(qty(v)), document.createTextNode(L(' كرتون', ' cartons'))), field(L('كم حبة في الكرتون الواحد؟', 'How many pieces are in one carton?'), per), out,
                btnOf('', L('حفظ بالحبات', 'Save as pieces'), function () {
                  var t = total();
                  if (t == null) { toast(L('اكتب عدد الحبات في الكرتون', 'Type how many pieces are in a carton')); per.focus(); return; }
                  sure = qty(v) + ' × ' + qty(readNum(per)); n.value = String(t); done(set);
                }));
              per.focus();
            })),
          el('div', 'muted small', L('خطأ في الرقم؟ عدّله في الخانة ثم احفظ.', 'Wrong number? Change it in the box, then save.')));
        if (ask.scrollIntoView) ask.scrollIntoView({ block: 'center' });
      };
      n.addEventListener('input', function () { ask.textContent = ''; sure = ''; zeroAt = 0; });
      var done = function (set) {
        // a barcode reader scanning while this window is open types the barcode here: not a quantity
        if (/^\d{8,}$/.test(latin(n.value).replace(/[\s,]/g, ''))) { toast(L('هذا رقم باركود وليس كمية', 'That is a barcode, not a quantity'), 3000); buzz(300); n.value = ''; n.focus(); return; }
        var v = readNum(n);
        if (v == null || !(v >= 0) || (!set && v === 0)) { toast(L('اكتب كمية صحيحة', 'Type a valid quantity')); return; }
        if (set && v === 0 && !(x && x.z) && Date.now() - zeroAt > 8000) {   // 0 must mean "looked for, not there"
          zeroAt = Date.now(); buzz(120); ask.textContent = '';
          ask.appendChild(note('warn', L('الكمية 0 تعني أنك بحثت عن الصنف ولم تجده. اضغط مرة أخرى للتأكيد.', '0 means you looked for this item and it is not there. Tap again to confirm.')));
          return;
        }
        if (v >= BIG && !sure) { askBig(v, set); return; }
        if (bcB.take) bcB.take();   // a barcode typed without Enter
        var y = bump(c, it, v, set);
        if (sure) {   // what was answered goes into the office's file
          if (sure === 'p') y.big = 1; else y.box = (y.box ? y.box + ' + ' : '') + sure;
          cntSave(c);
        }
        // barcode known for the item: 2 scanned for it in this count, 1 has one in SMACC, 0 none (the list shows "No barcode")
        var bc = bcFor(c.id, it.code).some(function (z) { return z.st !== 'err' && z.st !== 'dup'; }) ? 2 : viaBc || (bcB.known && bcB.known.length) ? 1 : bcB.known ? 0 : y.bc;
        if (bc !== y.bc && !(y.bc === 2 && bc !== 2)) { y.bc = bc; cntSave(c); }
        closeSheet();
        after();
      };
      if (have) add(p, add(el('div', 'row2'), btnOf('ghost', '= ' + L('تعيين', 'Set'), function () { done(true); }), btnOf('', '+ ' + L('إضافة', 'Add'), function () { done(false); })));
      else p.appendChild(btnOf('', L('حفظ', 'Save'), function () { done(true); }));
      p.appendChild(ask);
      n.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); sure = ''; done(!have); } });
      bcB = barcodeBox(p, it, c.id);
      bcB.onOther = function (o) { closeSheet(); setTimeout(function () { countSheet(c, o, after, null, true); }, 60); };   // the barcode belongs to that item: count it instead
      if (x && !x.sentNo && x.sq == null) {   // an item counted by mistake, not sent yet (the count itself cannot be deleted)
        var armed = 0, del = btnOf('ghost', L('حذف هذا الصنف من الجرد', 'Remove this item from the count'), function () {
          if (Date.now() - armed > 4000) { armed = Date.now(); del.textContent = L('اضغط مرة أخرى للحذف', 'Tap again to remove'); return; }
          c.items.splice(c.items.indexOf(x), 1);
          cntSave(c);
          closeSheet();
          after();
        });
        p.appendChild(del);
      }
      setTimeout(function () { if (document.body.classList.contains('sheet') && n.isConnected) n.focus(); }, 200);   // not after a quick save: the keyboard would come up
    });
  }
  /* A count sent to the office is closed: nothing in it can be changed unless "Continue counting" is tapped, and the
     next file then says how many times it was opened again and which quantities changed after the first file (stock is
     shown on this phone again once the count is sent). */
  function screenSent(c, id) {
    setBar(c.name, true);
    var card = el('div', 'card'), list = el('div', 'card lines'), l = leftOf(c), shown = 60,
      more = btnOf('ghost', L('عرض المزيد', 'Show more'), function () { shown += 300; draw(); });
    kv(card, L('الفرع', 'Branch'), c.whName || c.wh);
    kv(card, L('العادّ', 'Counted by'), cntWho(c));
    kv(card, L('أصناف معدودة', 'Items counted'), qty(c.items.length), true);
    if (l) kv(card, L('لم يُعدّ بعد', 'Not counted yet') + (c.cats && c.cats.length ? L(' (أقسامي)', ' (my sections)') : ''), qty(l.length), true);
    if (cntNews(c).length) kv(card, L('غير موجود في SMACC', 'Not in SMACC'), qty(cntNews(c).length), true);
    var armed = 0, again = btnOf('ghost', L('متابعة العدّ', 'Continue counting'), function () {
      if (Date.now() - armed > 5000) { armed = Date.now(); again.textContent = L('سيظهر في الملف أن الجرد فُتح مرة أخرى. اضغط للتأكيد', 'The file will say the count was opened again. Tap to confirm'); return; }
      c.done = 0; c.re = (c.re || 0) + 1;
      if (cntSave(c)) {
        hubSoon(); if (route()[1] === 'c') render(); else location.replace('#/inv/c/' + id); }
    });
    var rows = c.items.slice().sort(function (a, b) { return String(a.name || '').localeCompare(String(b.name || '')); });
    function draw() {
      list.textContent = '';
      rows.slice(0, shown).forEach(function (it) {
        add(list, add(el('div', 'line'), add(el('div', 'row'), el('div', 'grow', it.name), add(el('b', 'amt'), ltr(qty(it.counted)))),
          add(el('div', 'row muted small'), ltr(it.code), el('span', 'grow'), ltr(hm(it.t || c.done)))));
      });
      more.style.display = rows.length > shown ? '' : 'none';
    }
    draw();
    list.style.display = rows.length ? '' : 'none';
    add(view, note('ok', L('انتهى هذا الجرد وأُرسل للمكتب: ', 'This count is finished and went to the office: ') + dmy(new Date(c.done)) + ' ' + hm(c.done)), card, hubLine(c),
      btnOf('', L('إرسال الملف مرة أخرى', 'Send the file again'), function () { cntFile(c, true); }), again,
      el('h2', null, L('المعدود', 'Counted') + ' (' + rows.length + ')'), list, more);
  }
  function screenFinish(c, id) {   // a blind count's end: what was counted, export, send; no SMACC figures
    setBar(L('إنهاء الجرد', 'Finish the count'), true);
    var sumC = el('div', 'card'), list = el('div', 'card lines'), acts = el('div');
    var total = c.items.reduce(function (s, it) { return s + (Number(it.counted) || 0); }, 0), left = c.items.filter(function (it) { return !it.sentNo; }).length;
    kv(sumC, L('الفرع', 'Branch'), c.whName || c.wh);
    kv(sumC, L('العادّ', 'Counted by'), cntWho(c));
    kv(sumC, L('أصناف معدودة', 'Items counted'), qty(c.items.length), true);
    kv(sumC, L('مجموع الكميات', 'Total quantity'), qty(total), true);
    if (c.sent.length) kv(sumC, L('أُرسل في التسويات', 'Sent in adjustments'), c.sent.map(function (s) { return s.no || '?'; }).join(' · '), true);
    var lf = leftOf(c), mineOnly = c.cats && c.cats.length ? L(' (أقسامي)', ' (my sections)') : '';
    if (lf) kv(sumC, L('لم يُعدّ بعد', 'Not counted yet') + mineOnly, qty(lf.length), true);
    var noBc = c.items.filter(function (it) { return it.bc === 0; }).length;
    if (noBc) kv(sumC, L('بلا باركود في SMACC', 'No barcode in SMACC'), qty(noBc), true);
    var nws = cntNews(c), nwOpen = nws.filter(function (n) { return !n.code; });
    if (nws.length) kv(sumC, L('غير موجود في SMACC (سُجّل أثناء الجرد)', 'Not in SMACC (recorded while counting)'), qty(nws.length) + (nws.length > nwOpen.length ? L(' · صار في SMACC: ', ' · in SMACC now: ') + (nws.length - nwOpen.length) : ''), true);
    var rows = c.items.slice().sort(function (a, b) { return String(a.name || '').localeCompare(String(b.name || '')); });
    rows.slice(0, 300).forEach(function (it) {
      add(list, add(el('div', 'line'),
        add(el('div', 'row'), el('div', 'grow', it.name), add(el('b', 'amt'), ltr(qty(it.counted)))),
        add(el('div', 'row muted small'), ltr(it.code), el('span', 'grow'), it.nw ? el('span', 'pill', L('أُضيف أثناء الجرد', 'Added while counting')) : null,
          it.bc === 0 ? el('span', 'pill bad', L('بلا باركود', 'No barcode')) : null,
          it.sentNo ? el('span', 'pill', L('أُرسل', 'Sent')) : null)));
    });
    if (rows.length > 300) list.appendChild(el('div', 'muted small', L('أول 300 صنف؛ الكل في ملف Excel', 'First 300 items; all of them in the Excel file')));
    list.style.display = rows.length ? '' : 'none';
    var newsBox = el('div');
    if (nws.length) {
      var nl = el('div', 'card lines');
      nws.slice().sort(function (a, b) { return (a.t || 0) - (b.t || 0); }).forEach(function (n) {
        nl.appendChild(newsLine(c, n, function () { newItemSheet(c, n, {}, render, null); }));
      });
      add(newsBox, el('h2', null, L('غير موجود في SMACC', 'Not in SMACC') + ' (' + nws.length + ')'),
        el('div', 'muted small', L('تُرسل في الملف ليُنشئها المكتب. إذا أنشأها المكتب الآن بنفس الباركود، اضغط «ابحث عنها في SMACC» لتدخل في المعدود.',
          'They go in the file for the office to create. If the office has just created them with the same barcode, tap "Look for them in SMACC" to move them to the counted list.')), nl);
      if (nwOpen.some(function (n) { return n.bc; })) {
        var fb = btnOf('ghost', L('ابحث عنها في SMACC', 'Look for them in SMACC'), function () {
          fb.disabled = true; fb.textContent = L('جارٍ البحث…', 'Looking…');
          newsFind(c).then(function (k) { toast(k ? L('صار في SMACC: ', 'In SMACC now: ') + k : L('لم تُنشأ في SMACC بعد', 'Not created in SMACC yet'), 3000); render(); });
        });
        newsBox.appendChild(fb);
      }
    }
    var leftBox = el('div');
    if (!lf) add(leftBox, note('warn', L('قائمة أصناف الفرع لم تُقرأ بعد، فلا يُعرف ما الذي لم يُعدّ.', 'The branch\'s items are not read yet, so what is left to count is not known.')), btnOf('ghost', L('لم يُعدّ بعد', 'Not counted yet'), function () { go('inv/l/' + id); }));
    else if (lf.length) add(leftBox, note('warn', L('باقي ', 'Left: ') + qty(lf.length) + L(' صنف له مخزون ولم يُعدّ', ' items with stock, not counted') + mineOnly + '.'), btnOf('ghost', L('عرض ما لم يُعدّ', 'Show what is not counted'), function () { go('inv/l/' + id); }));
    else if (c.items.length) leftBox.appendChild(note('ok', L('كل الأصناف معدودة', 'Every item is counted') + mineOnly));
    if (c.items.length || nws.length) {
      var sendAt = 0, send = btnOf('', L('إنهاء الجرد وإرساله للمكتب (Excel)', 'Finish and send to the office (Excel)'), function () {
        if ((!lf || lf.length) && Date.now() - sendAt > 6000) {
          sendAt = Date.now();
          send.textContent = lf ? L('باقي ', 'Left: ') + qty(lf.length) + L(' صنف لم يُعدّ. اضغط مرة أخرى للإرسال', ' items not counted. Tap again to send') : L('اضغط مرة أخرى للإرسال', 'Tap again to send');
          return;
        }
        if (send.disabled) return;
        send.disabled = true;
        cntFile(c, true).then(function (ok) {
          send.disabled = false;
          if (!ok) return;
          c.items.forEach(function (it) { if (it.sq == null) it.sq = it.counted; });   // what the first file said
          c.done = Date.now(); c.outs = (c.outs || 0) + 1;
          cntSave(c);
          hubSoon();
          if (send.isConnected) render();
        });
      });
      acts.appendChild(send);
    }
    acts.appendChild(btnOf('ghost', L('نسخة Excel بدون إنهاء', 'A copy in Excel, not finished'), function () { cntFile(c); }));
    if (SEND_ADJ && can('stockadjustmentpage') && left) acts.appendChild(btnOf('', L('إرسال الجرد إلى SMACC كتسوية مخزون', 'Send the count to SMACC as a stock adjustment') + ' (' + left + ')', function () { go('new/sa/' + id); }));
    // a count cannot be deleted (owner, build 16: "they shouldnt be able to delete the counting"); only one with
    // nothing counted in it yet (started by mistake: it would hide stock on this phone for 3 days)
    if (!c.items.length && !nws.length) {
      var armed = 0, del = btnOf('ghost', L('حذف هذا الجرد الفارغ', 'Delete this empty count'), function () {
        if (Date.now() - armed > 4000) { armed = Date.now(); del.textContent = L('اضغط مرة أخرى للحذف', 'Tap again to delete'); return; }
        if (c.items.length || cntNews(c).length) return;
        cntDrop(id);
        location.replace('#/inv');
      });
      acts.appendChild(del);
    }
    add(view, sumC, hubLine(c), leftBox, acts, el('div', 'muted small', L('يُرسل ملف Excel للمكتب (واتساب مثلاً) وفيه عدد كل صنف ووقت عدّه. لا يُحفظ شيء في SMACC من الجوال.', 'An Excel file goes to the office (WhatsApp, for example) with each item\'s count and its time. Nothing is saved in SMACC from the phone.')),
      el('h2', null, L('المعدود', 'Counted') + ' (' + rows.length + ')'), list, newsBox);
  }
  function screenDiff(id, alive) {
    var c = cntLoad(id);
    if (!c) { location.replace('#/inv'); return; }
    if (c.done) { screenSent(c, id); return; }
    if (c.blind) { screenFinish(c, id); return; }
    var busy = false, f = 'diff';
    setBar(L('الفروقات', 'Differences'), true, IC.refresh, function () { refreshSys(false); });
    var chips = el('div', 'chips'), prog = el('div', 'muted small center-t'), sumC = el('div', 'card'), list = el('div', 'card lines');
    [['diff', 'كل الفروقات', 'All differences'], ['short', 'عجز', 'Short'], ['over', 'زيادة', 'Surplus'], ['ok', 'مطابق', 'Matching'], ['all', 'الكل', 'All']].forEach(function (x) {
      var b = el('button', 'chip' + (x[0] === f ? ' on' : ''), L(x[1], x[2]));
      b.addEventListener('click', function () { f = x[0]; Array.prototype.forEach.call(chips.children, function (y) { y.classList.toggle('on', y === b); }); draw(); });
      chips.appendChild(b);
    });
    var acts = el('div');
    add(view, add(el('div', 'muted small'), document.createTextNode(c.name + ' · ' + (c.whName || c.wh) + (cntWho(c) ? ' · ' + L('العادّ: ', 'counted by: ') + cntWho(c) : ''))), sumC, chips, prog, list, acts);
    function draw() {
      if (!alive()) return;
      sumC.textContent = '';
      var s = { n: c.items.length, ok: 0, over: 0, short: 0, vo: 0, vs: 0, unk: 0 };
      c.items.forEach(function (it) {
        var d = diffOf(it), v = valOf(it) || 0;
        if (d == null) s.unk++; else if (d === 0) s.ok++; else if (d > 0) { s.over++; s.vo += v; } else { s.short++; s.vs += v; }
      });
      kv(sumC, L('أصناف معدودة', 'Items counted'), qty(s.n), true);
      kv(sumC, L('مطابق', 'Matching'), qty(s.ok), true);
      kv(sumC, L('زيادة', 'Surplus'), add(el('span'), ltr(qty(s.over)), document.createTextNode(' · '), add(el('span', 'okc'), ltr(money(s.vo)))));
      kv(sumC, L('عجز', 'Short'), add(el('span'), ltr(qty(s.short)), document.createTextNode(' · '), add(el('span', 'badc'), ltr(money(s.vs)))));
      kv(sumC, L('صافي قيمة الفروقات', 'Net value of differences'), add(el('b'), ltr(money(s.vo + s.vs))));
      if (s.unk) kv(sumC, L('بدون كمية SMACC', 'No SMACC quantity'), qty(s.unk), true);
      list.textContent = '';
      var rows = c.items.filter(function (it) {
        var d = diffOf(it);
        return f === 'all' || (f === 'ok' ? d === 0 : f === 'over' ? d > 0 : f === 'short' ? d < 0 : d == null || d !== 0);
      }).sort(function (a, b) { return Math.abs(valOf(b) || 0) - Math.abs(valOf(a) || 0); });
      list.style.display = rows.length ? '' : 'none';
      rows.slice(0, 300).forEach(function (it) {
        var d = diffOf(it), v = valOf(it);
        add(list, add(el('div', 'line'),
          add(el('div', 'row'), el('div', 'grow', it.name), d == null ? el('span', 'pill zero', '?') : add(el('span', 'pill ' + (d > 0 ? 'ok' : d < 0 ? 'bad' : 'zero')), ltr((d > 0 ? '+' : '') + qty(d)))),
          add(el('div', 'row muted small wrap'), ltr(it.code), el('span', 'grow'),
            add(el('span'), document.createTextNode('SMACC '), ltr(it.sys == null ? '—' : qty(it.sys)), document.createTextNode(' → ' + L('المعدود ', 'counted ')), ltr(qty(it.counted))),
            v ? add(el('span', v > 0 ? 'okc' : 'badc'), document.createTextNode(' · '), ltr(money(v))) : null),
          it.sentNo && it.sentNo !== '=' ? el('div', 'muted small', L('في التسوية ', 'In adjustment ') + it.sentNo) : null));
      });
      if (rows.length > 300) list.appendChild(el('div', 'muted small', L('أول 300 صنف؛ الكل في ملف Excel', 'First 300 items; all of them in the Excel file')));
      acts.textContent = '';
      add(acts, btnOf('ghost', L('تحديث كميات SMACC الآن', 'Update SMACC quantities now'), function () { refreshSys(false); }),
        btnOf('ghost', L('تصدير Excel', 'Export (Excel)'), function () { cntFile(c); }));
      var toSend = c.items.filter(function (it) { var d = diffOf(it); return !it.sentNo && (d == null || d !== 0); }).length;
      if (can('stockadjustmentpage') && toSend) acts.appendChild(btnOf('', L('إرسال الفروقات إلى SMACC كتسوية مخزون', 'Send the differences to SMACC as a stock adjustment') + ' (' + toSend + ')', function () { go('new/sa/' + id); }));
    }
    function refreshSys(onlyMissing) {   // SMACC's quantity in hand now, one item at a time
      if (busy) return;
      var todo = c.items.filter(function (it) { return !it.sentNo && (!onlyMissing || it.sys == null || it.cost == null); }), i = 0;
      if (!todo.length) return;
      busy = true;
      (function next() {
        if (!alive()) { busy = false; cntSave(c); return; }
        if (i >= todo.length) { busy = false; prog.textContent = ''; cntSave(c); draw(); return; }
        var it = todo[i++];
        prog.textContent = L('تحديث كميات SMACC… ', 'Updating SMACC quantities… ') + i + ' / ' + todo.length;
        it.sys = onlyMissing && it.sys != null ? it.sys : null;
        cntFacts(c, it).then(next);
      })();
    }
    draw();
    if (c.items.some(function (it) { return !it.sentNo && (it.sys == null || it.cost == null); })) refreshSys(true);
  }
  /* ---------- Excel files (.xlsx) made on the phone, with pictures ----------
     Owner, 17/12/2026: "can it include the images of the items that were counted but not found on smacc". Build 18 and
     before sent a CSV, which cannot hold a picture. No library: an .xlsx is a zip (stored, not compressed) of XML parts.
     sheets: [{ name, cols: [widths], rows: [[cell…] or { h: points, c: [cell…] }], head: 1 = first row is a header
     (frozen, with filters), pics: [{ r, c, src: data:image/jpeg…, w, h }] }]; cell: null, number, text or { v, s: XS.… }. */
  var XS = { plain: 0, head: 1, title: 2, text: 3, num: 4, code: 5, warn: 6, bad: 7, grey: 8, when: 9, label: 10, ok: 11 };
  function xEsc(t) { return String(t).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f￾￿]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function xCol(i) { var t = ''; for (i++; i; i = Math.floor((i - 1) / 26)) t = String.fromCharCode(65 + (i - 1) % 26) + t; return t; }
  function xWhen(t) { var d = new Date(t); return (t - d.getTimezoneOffset() * 60000) / 864e5 + 25569; }   // Excel's date number, local time
  function bytesOf(src) { var m = /^data:[^,]*;base64,(.*)$/.exec(src || ''), b = atob(m ? m[1] : ''), a = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; }
  function jpegSize(u) {   // → [width, height] from the picture's own header
    for (var i = 2; i + 9 < u.length && u[i] === 255;) {
      var k = u[i + 1];
      if (k >= 0xC0 && k <= 0xCF && k !== 0xC4 && k !== 0xC8 && k !== 0xCC) return [u[i + 7] * 256 + u[i + 8], u[i + 5] * 256 + u[i + 6]];
      i += 2 + u[i + 2] * 256 + u[i + 3];
    }
    return [4, 3];
  }
  var CRCT = null;
  function crc32(u) {
    if (!CRCT) { CRCT = []; for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; CRCT[n] = c >>> 0; } }
    var r = 0xFFFFFFFF;
    for (var i = 0; i < u.length; i++) r = CRCT[(r ^ u[i]) & 255] ^ (r >>> 8);
    return (r ^ 0xFFFFFFFF) >>> 0;
  }
  function zipOf(files) {   // [[name, text or bytes]…] → the zip's bytes
    var enc = new TextEncoder(), parts = [], dir = [], at = 0, d = new Date(), count = 0;
    var tm = d.getHours() << 11 | d.getMinutes() << 5 | d.getSeconds() >> 1, dt = d.getFullYear() - 1980 << 9 | d.getMonth() + 1 << 5 | d.getDate();
    var le = function (list) { var o = []; list.forEach(function (x) { for (var i = 0; i < x[1]; i++) o.push(Math.floor(x[0] / Math.pow(256, i)) & 255); }); return new Uint8Array(o); };
    files.forEach(function (f) {
      var n = enc.encode(f[0]), b = typeof f[1] === 'string' ? enc.encode(f[1]) : f[1];
      var mid = [[20, 2], [0x0800, 2], [0, 2], [tm, 2], [dt, 2], [crc32(b), 4], [b.length, 4], [b.length, 4], [n.length, 2], [0, 2]];
      var h = le([[0x04034b50, 4]].concat(mid));
      dir.push(le([[0x02014b50, 4], [20, 2]].concat(mid, [[0, 2], [0, 2], [0, 2], [0, 4], [at, 4]])), n);
      parts.push(h, n, b);
      at += h.length + n.length + b.length; count++;
    });
    var size = dir.reduce(function (t, x) { return t + x.length; }, 0);
    parts = parts.concat(dir, [le([[0x06054b50, 4], [0, 2], [0, 2], [count, 2], [count, 2], [size, 4], [at, 4], [0, 2]])]);
    var out = new Uint8Array(parts.reduce(function (t, x) { return t + x.length; }, 0)), o = 0;
    parts.forEach(function (x) { out.set(x, o); o += x.length; });
    return out;
  }
  function xlsxOf(sheets, rtl) {   // → the file's bytes
    var H = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n', M = 'http://schemas.openxmlformats.org/', SS = M + 'spreadsheetml/2006/main', RN = M + 'officeDocument/2006/relationships', PR = M + 'package/2006/relationships';
    var strs = [], idx = {}, files = [], media = 0, types = '', wb = '', wbr = '', nStr = 0, names = '';
    var str = function (t) { nStr++; if (!Object.prototype.hasOwnProperty.call(idx, t)) { idx[t] = strs.length; strs.push(t); } return idx[t]; };
    sheets.forEach(function (sh, si) {
      var no = si + 1, rows = '', cols = 1, hasPics = sh.pics && sh.pics.length;
      sh.rows.forEach(function (row, ri) {
        var cells = Array.isArray(row) ? row : row.c, x = '';
        cols = Math.max(cols, cells.length);
        cells.forEach(function (c, ci) {
          if (c == null) return;
          var o = typeof c === 'object' ? c : { v: c }, v = o.v, ref = xCol(ci) + (ri + 1), st = o.s == null ? (typeof v === 'number' ? XS.num : XS.text) : o.s;
          x += v == null || v === '' ? '<c r="' + ref + '" s="' + st + '"/>'
            : typeof v === 'number' ? '<c r="' + ref + '" s="' + st + '"><v>' + v + '</v></c>'
            : '<c r="' + ref + '" s="' + st + '" t="s"><v>' + str(String(v)) + '</v></c>';
        });
        rows += '<row r="' + (ri + 1) + '"' + (!Array.isArray(row) && row.h ? ' ht="' + row.h + '" customHeight="1"' : '') + '>' + x + '</row>';
      });
      var last = xCol(cols - 1) + Math.max(1, sh.rows.length);
      files.push(['xl/worksheets/sheet' + no + '.xml', H + '<worksheet xmlns="' + SS + '" xmlns:r="' + RN + '"><dimension ref="A1:' + last + '"/><sheetViews><sheetView workbookViewId="0"' + (rtl ? ' rightToLeft="1"' : '') + (si ? '' : ' tabSelected="1"') + '>' +
        (sh.head ? '<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>' : '') + '</sheetView></sheetViews><sheetFormatPr defaultRowHeight="18"/><cols>' +
        sh.cols.map(function (w, i) { return '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + w + '" customWidth="1"/>'; }).join('') + '</cols><sheetData>' + rows + '</sheetData>' +
        (sh.head && sh.rows.length > 1 ? '<autoFilter ref="A1:' + last + '"/>' : '') + '<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="landscape"/>' +
        '<ignoredErrors><ignoredError sqref="A1:' + last + '" numberStoredAsText="1"/></ignoredErrors>' + (hasPics ? '<drawing r:id="rId1"/>' : '') + '</worksheet>']);
      types += '<Override PartName="/xl/worksheets/sheet' + no + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>';
      wb += '<sheet name="' + xEsc(sh.name) + '" sheetId="' + no + '" r:id="rId' + no + '"/>';
      wbr += '<Relationship Id="rId' + no + '" Type="' + RN + '/worksheet" Target="worksheets/sheet' + no + '.xml"/>';
      if (sh.head && sh.rows.length > 1) names += '<definedName name="_xlnm._FilterDatabase" localSheetId="' + si + '" hidden="1">\'' + xEsc(sh.name) + '\'!$A$1:$' + last.replace(/(\d+)/, '$$$1') + '</definedName>';
      if (!hasPics) return;
      var dr = '', rel = '';
      sh.pics.forEach(function (p, i) {
        var b = bytesOf(p.src), z = jpegSize(b), k = Math.min(p.w / z[0], p.h / z[1]), w = Math.round(z[0] * k), h = Math.round(z[1] * k);
        media++;
        files.push(['xl/media/image' + media + '.jpeg', b]);
        rel += '<Relationship Id="rId' + (i + 1) + '" Type="' + RN + '/image" Target="../media/image' + media + '.jpeg"/>';
        dr += '<xdr:oneCellAnchor><xdr:from><xdr:col>' + p.c + '</xdr:col><xdr:colOff>' + Math.round((p.w - w) / 2 + 5) * 9525 + '</xdr:colOff><xdr:row>' + p.r + '</xdr:row><xdr:rowOff>' + Math.round((p.h - h) / 2 + 4) * 9525 + '</xdr:rowOff></xdr:from>' +
          '<xdr:ext cx="' + w * 9525 + '" cy="' + h * 9525 + '"/><xdr:pic><xdr:nvPicPr><xdr:cNvPr id="' + (i + 2) + '" name="Picture ' + (i + 1) + '" descr="' + xEsc(p.alt || '') + '"/><xdr:cNvPicPr><a:picLocks noChangeAspect="1"/></xdr:cNvPicPr></xdr:nvPicPr>' +
          '<xdr:blipFill><a:blip r:embed="rId' + (i + 1) + '"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill><xdr:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="' + w * 9525 + '" cy="' + h * 9525 + '"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr></xdr:pic><xdr:clientData/></xdr:oneCellAnchor>';
      });
      files.push(['xl/worksheets/_rels/sheet' + no + '.xml.rels', H + '<Relationships xmlns="' + PR + '"><Relationship Id="rId1" Type="' + RN + '/drawing" Target="../drawings/drawing' + no + '.xml"/></Relationships>'],
        ['xl/drawings/drawing' + no + '.xml', H + '<xdr:wsDr xmlns:xdr="' + M + 'drawingml/2006/spreadsheetDrawing" xmlns:a="' + M + 'drawingml/2006/main" xmlns:r="' + RN + '">' + dr + '</xdr:wsDr>'],
        ['xl/drawings/_rels/drawing' + no + '.xml.rels', H + '<Relationships xmlns="' + PR + '">' + rel + '</Relationships>']);
      types += '<Override PartName="/xl/drawings/drawing' + no + '.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>';
    });
    var ns = sheets.length, font = function (x, sz, col) { return '<font>' + x + '<sz val="' + sz + '"/><color rgb="FF' + col + '"/><name val="Arial"/><family val="2"/></font>'; };
    var fill = function (c) { return '<fill><patternFill patternType="solid"><fgColor rgb="FF' + c + '"/><bgColor indexed="64"/></patternFill></fill>'; }, side = function (n) { return '<' + n + ' style="thin"><color rgb="FFBFC7D1"/></' + n + '>'; };
    var xf = function (num, fo, fi, bo, h, wrap) { return '<xf numFmtId="' + num + '" fontId="' + fo + '" fillId="' + fi + '" borderId="' + bo + '" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"' + (h ? ' horizontal="' + h + '"' : '') + (wrap ? ' wrapText="1"' : '') + '/></xf>'; };
    var styles = H + '<styleSheet xmlns="' + SS + '"><numFmts count="1"><numFmt numFmtId="164" formatCode="dd/mm/yyyy\\ hh:mm"/></numFmts><fonts count="5">' + font('', 11, '1F2933') + font('<b/>', 11, 'FFFFFF') + font('<b/>', 15, '1565C0') + font('', 10, '6B7785') + font('<b/>', 11, '1F2933') +
      '</fonts><fills count="7"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>' + fill('1565C0') + fill('FFF3CD') + fill('F8D7DA') + fill('EEF3F8') + fill('DFF3E4') +
      '</fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border>' + side('left') + side('right') + side('top') + side('bottom') + '<diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="12">' +
      [xf(0, 0, 0, 0), xf(0, 1, 2, 1, 'center', 1), xf(0, 2, 0, 0), xf(0, 0, 0, 1, '', 1), xf(0, 0, 0, 1, 'center'), xf(49, 0, 0, 1, 'center'), xf(0, 0, 3, 1, '', 1), xf(0, 0, 4, 1, '', 1), xf(0, 3, 0, 0, '', 1), xf(164, 0, 0, 1, 'center'), xf(0, 4, 5, 1), xf(0, 0, 6, 1, '', 1)].join('') +
      '</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
    return zipOf([
      ['[Content_Types].xml', H + '<Types xmlns="' + M + 'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="jpeg" ContentType="image/jpeg"/>' +
        '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' + types + '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/></Types>'],
      ['_rels/.rels', H + '<Relationships xmlns="' + PR + '"><Relationship Id="rId1" Type="' + RN + '/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
      ['xl/workbook.xml', H + '<workbook xmlns="' + SS + '" xmlns:r="' + RN + '"><bookViews><workbookView xWindow="0" yWindow="0" windowWidth="24000" windowHeight="12000"/></bookViews><sheets>' + wb + '</sheets>' + (names ? '<definedNames>' + names + '</definedNames>' : '') + '</workbook>'],
      ['xl/_rels/workbook.xml.rels', H + '<Relationships xmlns="' + PR + '">' + wbr + '<Relationship Id="rId' + (ns + 1) + '" Type="' + RN + '/styles" Target="styles.xml"/><Relationship Id="rId' + (ns + 2) + '" Type="' + RN + '/sharedStrings" Target="sharedStrings.xml"/></Relationships>'],
      ['xl/styles.xml', styles],
      ['xl/sharedStrings.xml', H + '<sst xmlns="' + SS + '" count="' + nStr + '" uniqueCount="' + strs.length + '">' + strs.map(function (t) { return '<si><t xml:space="preserve">' + xEsc(t) + '</t></si>'; }).join('') + '</sst>']
    ].concat(files));
  }
  function b64Of(u) { var t = ''; for (var i = 0; i < u.length; i += 24576) t += btoa(String.fromCharCode.apply(null, u.subarray(i, i + 24576))); return t; }   // (24576 divides by 3: the pieces join)
  function cntFile(c, fin) {   // the count as an Excel file in Downloads, then Android's share → Promise: saved? fin: the file for the office
    var a = cntNews(c), px = {};
    if (a.length > 20) toast(L('يُجهَّز ملف Excel…', 'Preparing the Excel file…'), 2500);
    return Promise.all(a.map(function (n) { return npGet(c, n).then(function (v) { px[n.id] = v; }); })).then(function () { return cntFile2(c, fin, px); });
  }
  function cntNote(it) {   // the note on an item in the Excel file and at the office
    var a = [];
    if (!it.counted) a.push(it.z ? L('بحث عنه ولم يجده', 'Looked for, not there') : L('صفر', 'Zero'));
    if (it.box) a.push(L('كراتين: ', 'Cartons: ') + it.box);
    if (it.big) a.push(L('عدد كبير، أكّد أنه بالحبات', 'Large number, confirmed as pieces'));
    if (it.sq != null && it.sq !== it.counted) a.push(L('تغيّر بعد الإرسال الأول، كان ', 'Changed after the first file, was ') + it.sq);
    if (it.nw) a.push(L('أُضيف أثناء الجرد (لم يكن في SMACC)', 'Added while counting (was not in SMACC)'));
    if (it.sentNo) a.push(it.sentNo === '=' ? L('مطابق', 'Matched') : L('في تسوية ', 'In adjustment ') + it.sentNo);
    return a.join(' / ');
  }
  function cntFile2(c, fin, px) {
    if (!APP || typeof APP.saveFile64 !== 'function') { toast(L('حدّث التطبيق لحفظ الملفات', 'Update the app to save files'), 4000); return false; }
    var when = function (t) { return t ? { v: xWhen(t), s: XS.when } : { v: '' }; }, ex = expOf(c.id), lf = leftOf(c), H1 = function (a) { return a.map(function (t) { return { v: t, s: XS.head }; }); };
    var codeOf = function (k) { return (ex && ex.al && ex.al[k]) || k; };   // the item's code, not the barcode SMACC's search gave
    var code = function (k) { return { v: String(k || ''), s: XS.code }; };   // text: 020004 keeps its zero
    var notes = cntNote;
    // barcodes (build 17, owner: "will the excel report show what barcodes were added")
    var bcs = BCQ.filter(function (y) { return y.cnt === c.id && !y.had; }), nws = cntNews(c);
    var bcSt = function (y) {
      return { ok: L('أُضيف في SMACC', 'Added in SMACC'), dup: L('على صنفين: أيهما الصحيح؟', 'On two items: which is right?'), office: L('يضيفه المكتب، المستخدم بلا صلاحية', 'For the office to add, login has no right'),
        err: L('لم يُحفظ، يضيفه المكتب', 'Not saved, for the office to add') }[y.st] || L('لم يُحفظ بعد عند الإرسال', 'Not saved yet when sent');
    };
    var added = function (k) { return bcs.filter(function (y) { return y.code === k; }).map(function (y) { return y.bc + (y.st === 'ok' ? '' : ' (' + bcSt(y) + ')'); }).join(' / '); };
    var bcOf = function (it) { return it.bc === 0 ? L('لا يوجد', 'none') : it.bc === 1 ? L('موجود', 'has one') : it.bc === 2 ? L('مُسح أثناء الجرد', 'scanned while counting') : ''; };
    var sheets = [], row = function (k, v) { return [{ v: k, s: XS.label }, v]; }, n0 = function (v) { return { v: v, s: XS.num }; };
    var dups = bcs.filter(function (y) { return y.st === 'dup'; }).length, todo = bcs.filter(function (y) { return y.st !== 'dup' && y.st !== 'ok'; }).length;
    var S1 = { cnt: L('المعدود', 'Counted'), nws: L('غير موجود في SMACC', 'Not in SMACC'), bcs: L('الباركود', 'Barcodes'), lf: L('لم يُعدّ', 'Not counted') };
    sheets.push({ name: L('ملخص', 'Summary'), cols: [34, 46], rows: [
      { h: 28, c: [{ v: c.name, s: XS.title }] },
      row(L('الفرع', 'Branch'), c.whName || c.wh), row(L('العادّ', 'Counted by'), c.by || ''), row(L('دخول SMACC', 'SMACC login'), c.user ? code(c.user) : ''),
      row(L('بدأ الجرد', 'Started'), when(c.created)), row(fin ? L('أُرسل للمكتب', 'Sent to the office') : L('نسخة قبل إنهاء الجرد', 'A copy before finishing'), when(Date.now())),
      row(L('أصناف معدودة', 'Items counted'), n0(c.items.length)), row(L('مجموع الكميات', 'Total quantity'), n0(Math.round(c.items.reduce(function (t, it) { return t + (Number(it.counted) || 0); }, 0) * 1000) / 1000)),
      row(L('لم يُعدّ وله مخزون في SMACC', 'Not counted, with stock in SMACC') + (c.cats && c.cats.length ? L(' (في الأقسام المختارة)', ' (in the sections chosen)') : ''), lf ? n0(lf.length) : { v: L('قائمة الفرع لم تُقرأ على هذا الجوال', 'The branch\'s list was not read on this phone'), s: XS.warn }),
      row(L('غير موجود في SMACC', 'Not in SMACC'), n0(nws.length)),
      row(L('باركود أُضيف في SMACC', 'Barcodes added in SMACC'), n0(bcs.length - dups - todo)), row(L('باركود على صنفين (للمراجعة)', 'Barcodes on two items (to check)'), dups ? { v: dups, s: XS.bad } : n0(0)),
      row(L('باركود يضيفه المكتب', 'Barcodes for the office to add'), todo ? { v: todo, s: XS.warn } : n0(0))
    ].concat(c.cats && c.cats.length && ex ? [row(L('الأقسام', 'Sections'), c.cats.map(function (k) { return secName(ex, k); }).join('، '))] : [], c.re ? [row(L('فُتح الجرد بعد الإرسال', 'Opened again after sending'), n0(c.re))] : []) });
    sheets.push({ name: S1.cnt, head: 1, cols: c.blind ? [12, 52, 11, 18, 18, 34, 20, 34] : [12, 52, 13, 11, 10, 13, 13, 16], rows: [
      H1(c.blind ? [L('الرمز', 'Code'), L('الصنف', 'Item'), L('المعدود', 'Counted'), L('وقت العدّ', 'Time counted'), L('آخر تعديل', 'Last change'), L('ملاحظة', 'Note'), L('الباركود', 'Barcode'), L('باركود مُسح أثناء الجرد', 'Barcode scanned while counting')]
        : [L('الرمز', 'Code'), L('الصنف', 'Item'), L('كمية SMACC', 'SMACC quantity'), L('المعدود', 'Counted'), L('الفرق', 'Difference'), L('متوسط التكلفة', 'Average cost'), L('قيمة الفرق', 'Difference value'), L('التسوية', 'Adjustment')])
    ].concat(c.items.map(function (it) {
      if (c.blind) { var nt = notes(it); return [code(codeOf(it.code)), it.name, it.counted, when(it.t0 || it.t), it.t0 && it.t - it.t0 > 60000 ? when(it.t) : '', nt ? { v: nt, s: XS.warn } : '', bcOf(it), added(it.code)]; }   // blind: no SMACC figures
      var d = diffOf(it), v = valOf(it);
      return [code(it.code), it.name, it.sys == null ? '' : it.sys, it.counted, d == null ? '' : d, it.cost == null ? '' : it.cost, v == null ? '' : v, it.sentNo === '=' ? L('مطابق', 'Matched') : it.sentNo || ''];
    })) });
    if (nws.length) {   // the items recorded as not in SMACC, with their photos, for the office to create
      var pics = [];
      sheets.push({ name: S1.nws, head: 1, cols: [6, 28, 20, 44, 11, 18, 36], pics: pics, rows: [H1([L('م', 'No'), L('الصورة', 'Photo'), L('الباركود', 'Barcode'), L('الاسم', 'Name'), L('المعدود', 'Counted'), L('سُجّل في', 'Recorded at'), L('الحالة', 'Status')])].concat(nws.map(function (n, i) {
        var pc = px[n.id];
        if (pc) pics.push({ r: i + 1, c: 1, src: pc, w: 190, h: 150, alt: n.name });
        return { h: pc ? 119 : 30, c: [i + 1, pc ? '' : { v: n.ph || n.pic ? L('تعذرت قراءة الصورة من الجوال', 'The photo could not be read from the phone') : L('بلا صورة', 'No photo'), s: XS.num }, code(n.bc), n.name, n.counted, when(n.t), n.code ? { v: L('أُنشئ في SMACC: ', 'Created in SMACC: ') + n.code, s: XS.ok } : { v: L('يُنشئه المكتب في SMACC', 'For the office to create in SMACC'), s: XS.warn }] };
      })) });
    }
    if (bcs.length) {   // every barcode scanned for an item: the ones on two items first (owner: "we will find out later which is correct")
      var rank = { dup: 0, err: 1, office: 2, wait: 3, busy: 3, ok: 4 };
      sheets.push({ name: S1.bcs, head: 1, cols: [20, 12, 46, 18, 36, 14, 46], rows: [H1([L('الباركود', 'Barcode'), L('مُسح للصنف', 'Scanned for'), L('الصنف', 'Item'), L('وقت المسح', 'Scanned at'), L('الحالة', 'Status'), L('موجود على', 'Already on'), L('الصنف الآخر', 'The other item')])]
        .concat(bcs.slice().sort(function (a, b) { return (rank[a.st] - rank[b.st]) || a.t - b.t; }).map(function (y) {
          return [code(y.bc), code(codeOf(y.code)), y.name, when(y.t), { v: bcSt(y), s: y.st === 'dup' ? XS.bad : y.st === 'ok' ? XS.ok : XS.warn }, code(y.oc), y.on || ''];
        })) });
    }
    // the branch's items with stock nobody counted on this phone: names only, the file passes through the counter's hands
    if (lf && lf.length) sheets.push({ name: S1.lf, head: 1, cols: [12, 60, 26], rows: [H1([L('الرمز', 'Code'), L('الصنف', 'Item'), L('القسم', 'Section')])].concat(lf.map(function (x) { return [code(codeOf(x[0])), x[1], secName(ex, x[2])]; })) });
    var name = (L('جرد', 'count') + '-' + (c.whName || c.wh) + (c.by ? '-' + String(c.by).slice(0, 24) : '') + '-' + dmy(new Date()).replace(/\//g, '-') + '-' + hm(Date.now()).replace(':', '')).replace(/[\\/:*?"<>|\s]+/g, '_').slice(0, 70) + '.xlsx';
    var ok = false;
    try { ok = APP.saveFile64(name, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', b64Of(xlsxOf(sheets, S.lang === 'ar'))); } catch (e) { ok = false; }
    if (!ok) toast(L('تعذر حفظ الملف', 'Could not save the file'), 4000);
    return ok;
  }

  /* sending a count as a stock adjustment: up to 150 items per adjustment (the rest go in the next one) */
  function screenAdjSend(id, alive) {
    var c = cntLoad(id);
    setBar(L('إرسال تسوية مخزون', 'Send a stock adjustment'), true);
    if (!c) { location.replace('#/inv'); return; }
    if (!SEND_ADJ) { location.replace('#/inv/d/' + id); return; }
    var F = formFor('sa');
    if (!F) { view.appendChild(note('bad', L('حدّث التطبيق: هذه الشاشة تحتاج إصداراً أحدث', 'Update the app: this screen needs a newer version'))); return; }
    preStart('sa', F);
    // blind: every item not sent yet (SMACC leaves out the ones that match; picking them here would show which)
    var todo = c.items.filter(function (it) { var d = diffOf(it); return !it.sentNo && (c.blind || d == null || d !== 0); });
    var lines = todo.slice(0, SA_MAX), ref = el('input');
    // who counted goes first, so SMACC's list shows it even when the reference is cut at 30 characters; it also
    // keeps two phones' adjustments with the same count name apart (the saved one is found by its reference)
    ref.value = ((c.by ? c.by + ' - ' : '') + c.name + (c.sent.length ? ' ' + (c.sent.length + 1) : '')).slice(0, 30);
    ref.maxLength = 30;
    var est = lines.reduce(function (s, it) { return s + (valOf(it) || 0); }, 0);
    var top = el('div', 'card');
    kv(top, L('الفرع', 'Branch'), c.whName || c.wh);
    kv(top, L('العادّ', 'Counted by'), cntWho(c));
    kv(top, L('الأصناف في هذه التسوية', 'Items in this adjustment'), qty(lines.length) + (todo.length > lines.length ? L(' من ', ' of ') + todo.length : ''), true);
    if (!c.blind) kv(top, L('القيمة التقريبية', 'Approximate value'), money(est), true);
    top.appendChild(field(L('رقم المرجع', 'Reference'), ref));
    add(view, top);
    var nwLeft = cntNews(c).filter(function (n) { return !n.code; }).length;
    if (nwLeft) view.appendChild(note('warn', nwLeft + L(' صنف غير موجود في SMACC لا يدخل في هذه التسوية حتى يُنشأ في SMACC («إنهاء الجرد» ← «ابحث عنها في SMACC»)، ثم يُرسل في تسوية تالية.',
      ' item(s) not in SMACC are not in this adjustment until created in SMACC ("Finish the count" → "Look for them in SMACC"), then sent in a next adjustment.')));
    if (!lines.length) { view.appendChild(note('ok', c.blind ? L('أُرسل كل الجرد', 'The whole count is sent') : L('لا توجد فروقات لم تُرسل', 'No differences left to send'))); return; }
    add(view, note('warn', L('يحسب SMACC الفرق بين العدد وكميته الآن. أرسل بعد العد مباشرة، قبل أي بيع أو تحويل في الفرع.', 'SMACC works out the difference between the count and its quantity now. Send straight after counting, before any sale or transfer in the branch.')),
      el('div', 'muted small', c.blind
        ? L('يُملأ في صفحة تسوية المخزون في SMACC. جرد أعمى: لا تظهر أرقام SMACC قبل الحفظ. لم يُجرّب الحفظ من التطبيق بعد: تأكد من أول تسوية في SMACC.', 'It is filled in SMACC\'s stock adjustment page. Blind count: SMACC\'s figures are not shown before saving. Saving from the app has not been tried yet: check the first adjustment in SMACC.')
        : L('يُملأ في صفحة تسوية المخزون في SMACC وترى أرقام SMACC قبل الحفظ. لم يُجرّب الحفظ من التطبيق بعد: تأكد من أول تسوية في SMACC.', 'It is filled in SMACC\'s stock adjustment page and you see SMACC\'s figures before saving. Saving from the app has not been tried yet: check the first adjustment in SMACC.')),
      btnOf('', L('مراجعة في SMACC', 'Review in SMACC'), function () {
        if (!document.body.classList.contains('sheet')) reviewAdj(c, lines, (ref.value.trim() || c.name).slice(0, 30), F, function () { render(); });
      }));
  }
  function reviewAdj(c, lines, ref, F, again) {
    var stopped = false;
    openSheet(function (p) {
      var line = busySheet(p, L('SMACC يجهّز التسوية…', 'SMACC is preparing the adjustment…'), function () { stopped = true; closeSheet(); F.cancel().catch(noop); });
      (async function () {
        line.textContent = L('فتح صفحة SMACC…', 'Opening SMACC\'s page…');
        if (mk && mk.F === F && mk.pre) await mk.pre.catch(noop);
        if (stopped) return;
        await F.start(true);
        learnLocks('sa', F);
        await F.fill([{ sel: '#cpBulk_cpForm_WarehouseCode', val: c.wh, op: 'blur' }, { sel: '#cpBulk_cpForm_ReferenceNumber', val: ref, op: 'type' }]);
        var whCode = String(F.val('#cpBulk_cpForm_WarehouseCode') || '').trim(), whName = String(F.val('#cpBulk_cpForm_WarehouseName') || '').trim();
        if (!whName || whCode !== c.wh) throw new Error(whCode && whCode !== c.wh ? fmsg('SMACC holds this login to another branch') + ': ' + whName : fmsg('SMACC did not find the branch'));
        var out = [], fails = [], skipped = [];
        for (var i = 0; i < lines.length; i++) {
          if (stopped) return;
          var it = lines[i];
          line.textContent = L('الصنف ', 'Item ') + (i + 1) + L(' من ', ' of ') + lines.length + ' · ' + it.name;
          var r = await F.adjItem({ code: it.code, counted: it.counted, skipZero: true });
          r.it = it;
          if (!r.ok) fails.push(r); else if (r.skipped) skipped.push(r); else out.push(r);
        }
        if (stopped) return;
        showAdjReview(p, c, F, ref, whName, out, skipped, fails, again);
      })().catch(function (e) {
        if (stopped) return;
        if (e && e.auth) { closeSheet(); showLogin(); return; }
        failSheet(p, L('تعذر تجهيز التسوية في SMACC: ', 'SMACC could not prepare the adjustment: ') + fmsg((e && e.message) || ''), function () { F.cancel().catch(noop); });
      });
    });
  }
  function showAdjReview(p, c, F, ref, whName, out, skipped, fails, again) {
    sheetLock = false;
    p.textContent = '';
    var up = 0, down = 0, changed = [];
    out.forEach(function (r) {
      var v = Math.abs(r.amount || 0);
      if (r.adjusted >= 0) up += v; else down += v;
      if (r.it.sys != null && Math.abs(r.inHand - r.it.sys) > 0.0001) changed.push(c.blind ? r.it.name : r.it.name + ': ' + qty(r.it.sys) + ' → ' + qty(r.inHand));
    });
    if (c.blind) { showBlindReview(p, c, F, ref, whName, out, skipped, fails, changed, again); return; }
    add(p, el('h3', null, L('مراجعة تسوية المخزون', 'Review: stock adjustment')), el('div', 'muted small', L('هذه أرقام SMACC نفسها. لم يُحفظ شيء بعد.', 'These are SMACC\'s own figures. Nothing is saved yet.')));
    var hc = el('div', 'card');
    kv(hc, L('الفرع', 'Branch'), whName);
    kv(hc, L('العادّ', 'Counted by'), cntWho(c));
    kv(hc, L('رقم المرجع', 'Reference'), F.val('#cpBulk_cpForm_ReferenceNumber') || ref);
    kv(hc, L('الأصناف', 'Items'), qty(out.length), true);
    kv(hc, L('قيمة الزيادة', 'Surplus value'), add(el('span', 'okc'), ltr(money(up))));
    kv(hc, L('قيمة العجز', 'Shortage value'), add(el('span', 'badc'), ltr(money(down))));
    kv(hc, L('الصافي', 'Net'), add(el('b'), ltr(money(up - down))));
    add(p, hc);
    var grid = 0;
    try { grid = F.lines().length; } catch (e) { grid = 0; }
    var bad = grid && grid !== out.length ? L('عدد الأصناف في صفحة SMACC لا يطابق (', 'SMACC\'s page has a different number of items (') + grid + ')' : '';
    if (bad) p.appendChild(note('bad', bad));
    if (fails.length) p.appendChild(note('warn', L('لم يقبلها SMACC (تبقى للتسوية التالية):\n', 'SMACC did not take these (they stay for the next adjustment):\n') + fails.map(function (r) { return r.it.name + ': ' + fmsg(r.msg); }).join('\n')));
    if (skipped.length) p.appendChild(note('ok', skipped.length + L(' صنف يطابق كمية SMACC الآن، لا يدخل التسوية', ' items match SMACC\'s quantity now and are left out')));
    if (changed.length) p.appendChild(note('warn', L('تغيّرت كمية SMACC منذ العد (بيع أو تحويل؟)، تأكد قبل الحفظ:\n', 'SMACC\'s quantity changed since counting (a sale or transfer?); check before saving:\n') + changed.slice(0, 12).join('\n')));
    var lc = el('div', 'card lines');
    out.forEach(function (r) {
      add(lc, add(el('div', 'line'),
        add(el('div', 'row'), el('div', 'grow', r.name || r.it.name), add(el('span', 'pill ' + (r.adjusted > 0 ? 'ok' : 'bad')), ltr((r.adjusted > 0 ? '+' : '') + qty(r.adjusted)))),
        add(el('div', 'row muted small wrap'), ltr(r.code), el('span', 'grow'),
          add(el('span'), document.createTextNode(L('في SMACC ', 'In SMACC ')), ltr(qty(r.inHand)), document.createTextNode(' → ' + L('المعدود ', 'counted ')), ltr(qty(r.physical))),
          add(el('span', r.adjusted > 0 ? 'okc' : 'badc'), document.createTextNode(' · '), ltr(money(Math.abs(r.amount || 0)))))));
    });
    if (out.length) add(p, el('h2', null, L('الأصناف', 'Items') + ' (' + out.length + ')'), lc);
    var sv = el('button', 'btn', L('حفظ في SMACC', 'Save in SMACC')), bk = btnOf('ghost', L('رجوع', 'Back'), function () { closeSheet(); F.cancel().catch(noop); });
    if (!out.length || bad) { sv.disabled = true; sv.style.opacity = '.45'; }
    sv.addEventListener('click', function () { if (!sv.disabled) saveAdj(p, c, F, ref, out, skipped, again); });
    add(p, add(el('div', 'row2'), bk, sv));
  }
  function showBlindReview(p, c, F, ref, whName, out, skipped, fails, changed, again) {   // no SMACC figures at all
    add(p, el('h3', null, L('مراجعة تسوية المخزون', 'Review: stock adjustment')),
      el('div', 'muted small', L('جرد أعمى: أرقام SMACC لا تظهر. لم يُحفظ شيء بعد.', 'Blind count: SMACC\'s figures are not shown. Nothing is saved yet.')));
    var all = out.map(function (r) { return { name: r.name || r.it.name, code: r.code || r.it.code, n: r.it.counted }; })
      .concat(skipped.map(function (r) { return { name: r.it.name, code: r.it.code, n: r.it.counted }; }))
      .sort(function (a, b) { return String(a.name || '').localeCompare(String(b.name || '')); });
    var hc = el('div', 'card');
    kv(hc, L('الفرع', 'Branch'), whName);
    kv(hc, L('العادّ', 'Counted by'), cntWho(c));
    kv(hc, L('رقم المرجع', 'Reference'), F.val('#cpBulk_cpForm_ReferenceNumber') || ref);
    kv(hc, L('الأصناف', 'Items'), qty(all.length), true);
    add(p, hc);
    var grid = 0;
    try { grid = F.lines().length; } catch (e) { grid = 0; }
    var bad = grid && grid !== out.length ? L('عدد الأصناف في صفحة SMACC لا يطابق', 'SMACC\'s page has a different number of items') : '';
    if (bad) p.appendChild(note('bad', bad));
    if (fails.length) p.appendChild(note('warn', L('لم يقبلها SMACC (تبقى للتسوية التالية):\n', 'SMACC did not take these (they stay for the next adjustment):\n') + fails.map(function (r) { return r.it.name + ': ' + fmsg(r.msg); }).join('\n')));
    if (changed.length) p.appendChild(note('warn', L('تغيّرت كمية هذه الأصناف في SMACC بعد عدّها (بيع أو تحويل؟)، تأكد قبل الحفظ:\n', 'SMACC\'s quantity of these items changed after they were counted (a sale or transfer?); check before saving:\n') + changed.slice(0, 12).join('\n')));
    var lc = el('div', 'card lines');
    all.forEach(function (x) {
      add(lc, add(el('div', 'line'), add(el('div', 'row'), el('div', 'grow', x.name), add(el('b', 'amt'), ltr(qty(x.n)))), add(el('div', 'row muted small'), ltr(x.code))));
    });
    if (all.length) add(p, el('h2', null, L('المعدود', 'Counted') + ' (' + all.length + ')'), lc);
    var bk = btnOf('ghost', L('رجوع', 'Back'), function () { closeSheet(); F.cancel().catch(noop); });
    var sv;
    if (!out.length && skipped.length && !bad) {   // SMACC has nothing to change: mark them sent, no adjustment
      sv = btnOf('', L('إنهاء', 'Done'), function () {
        skipped.forEach(function (x) { x.it.sentNo = '='; });
        cntSave(c);
        closeSheet();
        F.cancel().catch(noop);
        toast(L('لا يحتاج SMACC إلى تسوية لهذه الأصناف', 'SMACC needs no adjustment for these items'), 4000);
        again();
      });
    } else {
      sv = el('button', 'btn', L('حفظ في SMACC', 'Save in SMACC'));
      if (!out.length || bad) { sv.disabled = true; sv.style.opacity = '.45'; }
      sv.addEventListener('click', function () { if (!sv.disabled) saveAdj(p, c, F, ref, out, skipped, again); });
    }
    add(p, add(el('div', 'row2'), bk, sv));
  }
  function findAdj(ref, before) {   // the adjustment just saved, by its reference, at the end of SMACC's list
    return listCall(SA_URL, '0', '', 1, 1).then(function (f) {
      if (before != null && f.total <= before) return '';
      var size = 30, page = Math.ceil(f.total / size);
      return listCall(SA_URL, '0', '', size, page).then(function (r) {
        var rows = r.rows.filter(function (x) { return String(x.ReferenceNumber || '').trim() === String(ref).trim(); });
        return rows.length ? String(rows[rows.length - 1].DocumentNumber || '') : '';
      });
    });
  }
  function saveAdj(p, c, F, ref, out, skipped, again) {
    var saving = L('جارٍ الحفظ في SMACC…', 'Saving in SMACC…'), wait = L('لا تغلق التطبيق', 'Don\'t close the app');
    busySheet(p, saving).textContent = wait;
    var before = null;
    listCall(SA_URL, '0', '', 1, 1).then(function (r) { before = r.total; }, noop).then(function () {
      return F.save(function (qn, answer) {   // SMACC asks something in its own window: same question, same buttons
        sheetLock = true;
        p.textContent = '';
        add(p, el('h3', null, qn.title || 'SMACC'), note('warn', qn.text || ''));
        qn.buttons.forEach(function (b, i) { p.appendChild(btnOf(i ? 'ghost' : '', b, function () { busySheet(p, saving).textContent = wait; answer(i); })); });
      }, { loose: true });
    }).catch(function (e) {
      return { ok: false, auth: !!(e && e.auth), msg: (e && e.message) || '' };
    }).then(function (r) {
      if ((r.ok && r.no) || (!r.ok && !r.unsure) || r.auth) return r;
      return findAdj(ref, before).then(function (no) { if (no) { r.ok = true; r.no = no; r.unsure = false; } return r; }, function () { return r; });
    }).then(function (r) {
      sheetLock = false;
      p.textContent = '';
      if (r.ok) {
        out.forEach(function (x) { x.it.sentNo = r.no || '?'; });
        skipped.forEach(function (x) { x.it.sentNo = '='; });
        c.sent.push({ no: r.no || '', at: Date.now(), n: out.length, ref: ref });
        cntSave(c);
        dropForm();
        var left = c.items.filter(function (it) { var d = diffOf(it); return !it.sentNo && (c.blind || d == null || d !== 0); }).length;
        sheetLock = function () { closeSheet(); go('inv/d/' + c.id); };
        add(p, el('div', 'done-mark', '✓'), add(el('h3', 'center-t'), document.createTextNode(L('حُفظت التسوية: ', 'Adjustment saved: ')), ltr(r.no || '')));
        var warn = String(r.notes || '').split('\n').filter(function (t) { return t && !/تم الحفظ|بنجاح|success/i.test(t); }).join('\n');
        if (warn) p.appendChild(note('warn', warn));
        if (left) p.appendChild(btnOf('', L('إرسال الباقي (', 'Send the rest (') + left + ')', function () { closeSheet(); again(); }));
        add(p, btnOf('ghost', L('قائمة التسويات', 'Adjustments list'), function () { closeSheet(); go('adj'); }), btnOf('ghost', c.blind ? L('رجوع للجرد', 'Back to the count') : L('رجوع للفروقات', 'Back to the differences'), sheetLock));
        return;
      }
      if (r.auth) { closeSheet(); dropForm(); showLogin(L('انتهت الجلسة. افتح قائمة التسويات وتأكد هل حُفظت قبل الإرسال مرة أخرى.', 'Signed out. Open the adjustments list and check whether it was saved before sending again.')); return; }
      if (r.unsure) {
        dropForm();
        sheetLock = function () { closeSheet(); go('adj'); };
        add(p, el('h3', null, L('غير مؤكد', 'Not sure')), note('warn', L('لم يصل رد واضح من SMACC. افتح قائمة التسويات وتأكد هل حُفظت قبل الإرسال مرة أخرى.', 'SMACC gave no clear answer. Open the adjustments list and check whether it was saved before sending again.') + (r.msg ? '\nSMACC: ' + fmsg(r.msg) : '')),
          btnOf('', L('فتح قائمة التسويات', 'Open the adjustments list'), sheetLock));
        return;
      }
      add(p, el('h3', null, L('لم يُحفظ', 'Not saved')), note('bad', r.minus ? minusMsg(r.minus, true, L('تغيّر المخزون بعد تجهيز التسوية. ارجع وأرسلها مرة أخرى.', 'The stock changed after the adjustment was prepared. Go back and send it again.'))
        : fmsg(r.msg || r.notes) || L('لم يحفظ SMACC التسوية', 'SMACC did not save the adjustment')),
        btnOf('', L('رجوع', 'Back'), function () { closeSheet(); F.cancel().catch(noop); }));
    });
  }
  function screenAdj(alive) {   // SMACC's stock adjustments, newest first (its own list call)
    setBar(L('تسويات المخزون', 'Stock adjustments'), true, IC.count, function () { go('inv'); });
    var list = el('div'), more = el('button', 'btn ghost', L('عرض الأقدم', 'Show older')), info = el('div', 'center small'), next = 0;
    more.style.display = 'none';
    add(view, list, more, info);
    function card(r) {
      var c = el('button', 'card tap');
      c.style.cssText = 'display:block;width:100%;text-align:start';
      add(c, add(el('div', 'row'), add(el('div', 'grow clip'), ltr(String(r.DocumentNumber || ''), 'pill')), add(el('div', 'amt'), ltr(money(r.GrandAmount)))),
        el('div', 'clip', String(r.WarehouseName || '').trim() + (r.ReferenceNumber ? ' · ' + String(r.ReferenceNumber).trim() : '')),
        add(el('div', 'row muted small'), ltr(dateOf(r.DocumentDate)), el('span', 'grow clip', qty(r.NoOfItems) + L(' صنف', ' items')), el('span', 'clip', String(r.EnteredBy || r.PreparedBy || '').replace(/\s+/g, ' ').trim())));   // EnteredBy: the login that saved it
      c.addEventListener('click', function () {
        openSheet(function (p) {
          var k = el('div', 'card');
          add(p, el('h3', null, L('تسوية مخزون ', 'Stock adjustment ') + String(r.DocumentNumber || '')), k);
          kv(k, L('التاريخ', 'Date'), dateOf(r.DocumentDate), true);
          kv(k, L('الفرع', 'Branch'), r.WarehouseName);
          kv(k, L('رقم المرجع', 'Reference'), r.ReferenceNumber);
          kv(k, L('عدد الأصناف', 'Items'), qty(r.NoOfItems), true);
          kv(k, L('القيمة', 'Value'), money(r.GrandAmount), true);
          kv(k, L('أدخلها', 'Entered by'), String(r.EnteredBy || '').trim());
          kv(k, L('أعدّها', 'Prepared by'), String(r.PreparedBy || '').replace(/\s+/g, ' ').trim());
        });
      });
      return c;
    }
    function put(rows) { rows.slice().reverse().forEach(function (r) { list.appendChild(card(r)); }); }
    function fail(e) { if (!alive()) return; if (e && e.auth) { showLogin(); return; } list.textContent = ''; info.textContent = L('تعذر التحميل', 'Could not load'); }
    function page(p) {
      next = 0; more.style.display = 'none';
      return listCall(SA_URL, '0', '', PAGE, p).then(function (r) {
        if (!alive()) return;
        put(r.rows);
        next = p - 1;
        more.style.display = next > 0 ? '' : 'none';
      });
    }
    more.addEventListener('click', function () { if (next > 0) page(next).catch(fail); });
    list.appendChild(spinner());
    listCall(SA_URL, '0', '', 1, 1).then(function (f) {
      if (!alive()) return null;
      list.textContent = '';
      var pages = Math.ceil(f.total / PAGE);
      if (!pages) { info.textContent = L('لا توجد تسويات', 'No adjustments'); return null; }
      return page(pages);
    }).catch(fail);
  }

  /* opening stock: SMACC's own opening stock page, one item of one branch at a time (its quantity per unit
     and the base unit's average cost), saved with SMACC's own save button and then opened again to check */
  function screenOs(alive) {
    setBar(L('مخزون أول المدة', 'Opening stock'), true);
    if (!formFor('os')) { view.appendChild(note('bad', L('حدّث التطبيق: هذه الشاشة تحتاج إصداراً أحدث', 'Update the app: this screen needs a newer version'))); return; }
    var st = { wh: '', whName: '', cnt: '' }, whs = [], run = 0, tm = 0;
    var top = el('div', 'card'), inp = el('input'), res = el('div'), panel = el('div'), cntBox = el('div');
    inp.type = 'search'; inp.placeholder = L('رمز الصنف أو اسمه أو الباركود', 'Item code, name or barcode'); inp.setAttribute('enterkeyhint', 'search');
    add(view, top, add(el('div', 'search row'), inp, canScan() ? scanBtn(function (code) { if (code && alive()) lookup(latin(code).trim(), true); }) : null), res, panel, cntBox);
    top.appendChild(spinner());
    var osF = function () { var F = formFor('os'); if (!F) throw new Error('closed'); return F.ready.then(function () { return F; }); };
    Promise.all([codeList('INV_WarehouseNames', '0'), osF()]).then(function (a) {
      if (!alive()) return;
      whs = a[0];
      drawTop(a[1].osRead());
    }).catch(function (e) {
      if (!alive()) return;
      if (e && e.auth) { showLogin(); return; }
      top.textContent = '';
      add(top, note('bad', L('تعذر فتح صفحة مخزون أول المدة في SMACC: ', 'Could not open SMACC\'s opening stock page: ') + fmsg((e && e.message) || '')),
        btnOf('', L('إعادة المحاولة', 'Try again'), function () { dropForm(); render(); }));
    });
    function drawTop(r0) {
      top.textContent = '';
      if (r0.whOff && r0.wh) {
        st.wh = r0.wh; st.whName = r0.whName || (whByCode(whs, r0.wh) || {}).name || r0.wh;
        top.appendChild(fixedRow(L('الفرع', 'Branch'), st.whName));
      } else {
        if (!st.wh) { var lk = lockFor('os'); st.wh = lk.wh || S.wh || ''; st.whName = (whByCode(whs, st.wh) || {}).name || ''; }
        var s = selectEl([['', L('اختر…', 'Choose…')]].concat(whs.map(function (x) { return [x.code, x.name]; })), st.wh);
        s.addEventListener('change', function () { st.wh = s.value; st.whName = (whByCode(whs, st.wh) || {}).name || ''; st.cnt = ''; panel.textContent = ''; drawTop(r0); });
        top.appendChild(field(L('الفرع', 'Branch'), s));
      }
      kv(top, L('تاريخ أول المدة', 'Opening date'), r0.date, true);
      var counts = cntIds().map(cntLoad).filter(function (c) { return c && c.wh === st.wh && c.items.length; });
      if (counts.length) {
        var cs = selectEl([['', L('بدون', 'None')]].concat(counts.map(function (c) { return [c.id, c.name + ' (' + c.items.length + ')']; })), st.cnt);
        cs.addEventListener('change', function () { st.cnt = cs.value; drawCount(); });
        top.appendChild(field(L('استخدام كميات من جرد', 'Use the quantities of a count'), cs));
      }
      drawCount();
    }
    function drawCount() {   // the count's items: tap one to load it with its counted quantity
      cntBox.textContent = '';
      var c = st.cnt && cntLoad(st.cnt);
      if (!c) return;
      var lc = el('div', 'card lines');
      c.items.slice().sort(function (a, b) { return (a.os ? 1 : 0) - (b.os ? 1 : 0); }).forEach(function (it) {
        var ln = add(el('div', 'line tap'), add(el('div', 'row'), el('div', 'grow', it.name), add(el('b'), ltr(qty(it.counted))), it.os ? el('span', 'pill ok', '✓') : null),
          add(el('div', 'muted small'), ltr(it.code)));
        ln.addEventListener('click', function () { loadItem({ code: it.code, name: it.name }); view.scrollTop = 0; });
        lc.appendChild(ln);
      });
      var done = c.items.filter(function (it) { return it.os; }).length;
      add(cntBox, el('h2', null, L('أصناف الجرد', 'Items of the count') + ' (' + done + ' / ' + c.items.length + ' ✓)'), lc);
    }
    function lookup(t, exact) {
      if (!st.wh) { toast(L('اختر الفرع أولاً', 'Choose the branch first')); return; }
      var my = ++run;
      res.textContent = '';
      res.appendChild(spinner());
      itemSearch(t, st.wh).then(function (rows) {
        if (!alive() || my !== run) return;
        res.textContent = '';
        var up = t.toUpperCase(), hit = rows.filter(function (r) { return r.code.toUpperCase() === up; })[0] || (exact && rows.length === 1 ? rows[0] : null);
        if (exact && hit) { loadItem(hit); return; }
        if (!rows.length) { res.appendChild(note('warn', L('لا يوجد صنف', 'No item found'))); return; }
        rows.slice(0, 20).forEach(function (it) { var card = itemRow(it, st.wh); card.addEventListener('click', function () { loadItem(it); }); res.appendChild(card); });
      }).catch(function (e) { if (!alive() || my !== run) return; res.textContent = ''; if (e && e.auth) showLogin(); else res.appendChild(note('bad', L('تعذر البحث', 'Search failed'))); });
    }
    inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); clearTimeout(tm); var t = latin(inp.value).trim(); if (t) lookup(t, true); } });
    inp.addEventListener('input', function () {
      clearTimeout(tm);
      var t = latin(inp.value).trim();
      if (t.length < 2) { run++; res.textContent = ''; return; }
      tm = setTimeout(function () { lookup(t, false); }, 450);
    });
    function loadItem(it) {
      var my = ++run;
      res.textContent = ''; inp.value = '';
      panel.textContent = '';
      panel.appendChild(add(el('div', 'center'), spinner(), el('div', null, L('SMACC يحمّل الصنف…', 'SMACC is loading the item…'))));
      osF().then(function (F) { return F.osLoad(st.wh, it.code).then(function (r) { return [F, r]; }); }).then(function (a) {
        if (!alive() || my !== run) return;
        panel.textContent = '';
        if (!a[1].ok) { panel.appendChild(note('bad', fmsg(a[1].msg) || L('لم يُحمَّل الصنف', 'The item did not load'))); return; }
        drawItem(a[0], a[1]);
      }).catch(function (e) {
        if (!alive() || my !== run) return;
        panel.textContent = '';
        if (e && e.auth) { showLogin(); return; }
        panel.appendChild(note('bad', fmsg((e && e.message) || '')));
      });
    }
    function drawItem(F, r) {
      var card = el('div', 'card'), ins = [], total = el('div', 'muted small'), msg = el('div');
      add(card, add(el('div', 'row'), el('div', 'grow', r.name), ltr(r.code, 'pill')));
      var upd = function () {
        var t = 0;
        r.units.forEach(function (u, i) { var v = readNum(ins[i]); t += (v == null ? u.qty : v) * (u.frac || 1); });
        total.textContent = L('المجموع بالوحدة الصغرى: ', 'Total in the base unit: ') + qty(t);
      };
      r.units.forEach(function (u, i) {
        var x = numIn(u.qty);
        if (u.off) x.disabled = true;
        x.addEventListener('input', upd);
        ins.push(x);
        card.appendChild(field((u.unit || L('الوحدة ', 'Unit ') + (i + 1)).slice(0, 40) + (u.frac > 1 ? ' (×' + qty(u.frac) + ')' : ''), x));
      });
      if (!r.units.length) card.appendChild(note('warn', L('لا توجد وحدات لهذا الصنف في الصفحة', 'No units for this item on the page')));
      var costIn = numIn(r.cost);
      if (r.costOff) costIn.disabled = true;
      add(card, total, field(L('متوسط تكلفة الوحدة الصغرى', 'Average cost of the base unit'), costIn));
      if (!costIn.disabled && !(r.cost > 0)) {   // no opening cost yet: offer the item's average cost (else the stock goes in at 0)
        var hint = el('div');
        card.appendChild(hint);
        costOf(r.code).then(function (v) {
          if (!(v > 0) || !alive() || readNum(costIn)) return;
          add(hint, note('warn', L('التكلفة 0 تُدخل المخزون بقيمة صفر. متوسط التكلفة الحالي للصنف: ', 'A cost of 0 puts the stock in at zero value. The item\'s average cost now: ') + money(v)),
            btnOf('ghost', L('استخدام ', 'Use ') + money(v), function () { costIn.value = String(v); hint.textContent = ''; }));
        }, noop);
      }
      var c = st.cnt && cntLoad(st.cnt), ci = c && cntFind(c, r.code);
      if (ci) {
        var base = r.units.map(function (u) { return u.frac || 1; }).indexOf(1);
        if (base < 0) base = 0;
        card.appendChild(btnOf('ghost', L('استخدام كمية الجرد: ', 'Use the counted quantity: ') + qty(ci.counted), function () {
          ins.forEach(function (x, i) { if (!x.disabled) x.value = i === base ? String(ci.counted) : '0'; });
          upd();
        }));
      }
      upd();
      add(card, msg, el('div', 'muted small', L('يُحفظ بزر الحفظ في صفحة مخزون أول المدة في SMACC، ثم يُفتح الصنف مرة أخرى للتأكد. لم يُجرّب الحفظ من التطبيق بعد.', 'Saved with the save button of SMACC\'s opening stock page, then the item is opened again to check. Saving from the app has not been tried yet.')));
      var sv = btnOf('', L('حفظ في SMACC', 'Save in SMACC'), function () {
        var qs = ins.map(function (x) { return x.disabled ? null : readNum(x); }), cost = costIn.disabled ? null : readNum(costIn);
        if (qs.some(function (v, i) { return !ins[i].disabled && (v == null || !(v >= 0)); }) || (cost != null && !(cost >= 0))) { toast(L('اكتب أرقاماً صحيحة', 'Type valid numbers')); return; }
        sv.disabled = true;
        msg.textContent = '';
        msg.appendChild(add(el('div', 'center'), spinner(), el('div', null, L('جارٍ الحفظ في SMACC…', 'Saving in SMACC…'))));
        var my = run;
        F.osSet(qs, cost).then(function (r1) {
          var miss = qs.some(function (v, i) { return v != null && (!r1.units[i] || Math.abs(r1.units[i].qty - v) > 0.00001); }) || (cost != null && Math.abs(r1.cost - cost) > 0.00001);
          if (miss) throw new Error(L('لم يقبل SMACC الأرقام كما كُتبت', 'SMACC did not take the numbers as typed'));
          return F.osSave();
        }).then(function (r2) {
          return osF().then(function (F2) { return F2.osLoad(st.wh, r.code); }).then(function (r3) { return { save: r2, now: r3 }; }, function () { return { save: r2, now: null }; });
        }).then(function (o) {
          if (!alive()) return;
          sv.disabled = false;
          msg.textContent = '';
          var now = o.now && o.now.ok ? o.now : null;
          var same = !!now && qs.every(function (v, i) { return v == null || (now.units[i] && Math.abs(now.units[i].qty - v) < 0.00001); });
          if (same) {
            if (ci) { ci.os = true; cntSave(c); drawCount(); }
            msg.appendChild(note('ok', L('حُفظ ✓ صفحة SMACC تعرض الكميات الجديدة', 'Saved ✓ SMACC\'s page shows the new quantities') + (o.save.msg ? '\n' + fmsg(o.save.msg) : '')));
            toast(L('حُفظ ', 'Saved ') + r.name, 2500);
            if (my === run) setTimeout(function () { if (alive()) inp.focus(); }, 300);
          } else if (o.save.ok) msg.appendChild(note('warn', L('قال SMACC إنه حفظ، لكن الصفحة لا تعرض الكميات الجديدة. افتح الصنف مرة أخرى للتأكد.', 'SMACC said it saved, but its page does not show the new quantities. Open the item again to check.') + '\n' + fmsg(o.save.msg)));
          else msg.appendChild(note(o.save.unsure ? 'warn' : 'bad', (o.save.unsure ? L('لم يصل رد واضح من SMACC والكميات لم تتغير. ', 'No clear answer from SMACC and the quantities did not change. ') : L('لم يحفظ SMACC: ', 'SMACC did not save: ')) + fmsg(o.save.msg)));
        }).catch(function (e) {
          if (!alive()) return;
          sv.disabled = false;
          msg.textContent = '';
          if (e && e.auth) { showLogin(); return; }
          msg.appendChild(note('bad', fmsg((e && e.message) || '')));
        });
      });
      add(panel, card, sv);
    }
  }

  /* ---------- the office: the ZOD hub on Vercel (build 21, owner 24/12/2026: "connect the app to vercel") ----------
     This phone joins the owner's hub like a computer with the add-on: it asks once by itself, the owner approves it in
     the add-on's control page («لوحة التحكم»), then every count on this phone goes to the office by itself: at once when
     it starts and when it is finished, and every 10 minutes while it changes. Blind: what was counted and when (item, the
     counted quantity, times, notes, items not in SMACC without photos, barcodes scanned), never SMACC's quantities.
     Nothing else goes there: no SMACC password, no customer, no invoice. The Excel file stays as it was.
     The phone's id and secret are made here (the hub keeps only the secret's SHA-256). Fewer writes = the free plan:
     a count is written over (one file per count), nothing is sent while it does not change. */
  var HUB_URL = 'https://zod-hub.vercel.app/api/hub', HUB_JOIN = 'zp-ZCUVvGX1g82pDlURVnQ0tNdv', HUB_PUSH = 10 * 60000, HUB_KEY = 'zodapp|hub';
  var HB = { busy: false, force: false, els: [] };
  function hubKeep(h) { try { localStorage.setItem(HUB_KEY, JSON.stringify(h)); } catch (e) { /* ignore */ } }
  function hubMe() {
    var h = null;
    try { h = JSON.parse(localStorage.getItem(HUB_KEY) || 'null'); } catch (e) { h = null; }
    if (!h || !/^[a-f0-9]{24}$/.test(h.id || '') || !/^[A-Za-z0-9_-]{40,100}$/.test(h.tok || '')) {
      var r = new Uint8Array(44);
      crypto.getRandomValues(r);
      var hex = Array.prototype.map.call(r.subarray(0, 12), function (b) { return (b < 16 ? '0' : '') + b.toString(16); }).join('');
      var tok = btoa(String.fromCharCode.apply(null, r.subarray(12))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
      h = { id: hex, tok: tok, st: '', chk: 0 };
      hubKeep(h);
    }
    return h;
  }
  function appVer() { try { return String((APP && APP.version && APP.version()) || ''); } catch (e) { return ''; } }
  function appBuild() { try { return Number((APP && typeof APP.build === 'function' && APP.build()) || 0) || 0; } catch (e) { return 0; } }   // Android versionCode (build 24+); 0 = older or iPhone
  /* Build 24: what this phone changed in SMACC's items, for the owner's log on the dashboard («الباركود والأسماء»):
     t = bca barcode added, bcd barcode refused (on another item in SMACC), bcx barcode deleted, nm name changed, lbl an
     item-code label scanned as a barcode (refused). Kept on the phone (300 at most) and sent with the hub's sync. */
  var EVQ_KEY = 'zodapp|evq';
  function evLoad() { try { var a = JSON.parse(localStorage.getItem(EVQ_KEY) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
  function evAdd(e) {
    var a = evLoad(), who = '';
    try { who = localStorage.getItem('zodapp|counter') || ''; } catch (x) { who = ''; }
    var o = { t: e.t, at: Date.now(), code: String(e.code || ''), name: String(e.name || '').slice(0, 120), bc: String(e.bc || ''), old: String(e.old || '').slice(0, 120),
      nw: String(e.nw || '').slice(0, 120), oc: String(e.oc || ''), on: String(e.on || '').slice(0, 120), who: who.slice(0, 40), u: loginName(), cnt: String(e.cnt || '') };
    a.push(o);
    try { localStorage.setItem(EVQ_KEY, JSON.stringify(a.slice(-300))); } catch (x) { /* ignore */ }
  }
  function evDrop(n) { var a = evLoad().slice(n); try { localStorage.setItem(EVQ_KEY, JSON.stringify(a)); } catch (e) { /* ignore */ } }
  function hubModel() {
    var m = /Android [\d.]+; ([^;)]+?)(?: Build|\))/.exec(navigator.userAgent || '');
    return IOS ? 'iPhone' : m ? m[1].trim() : 'Android';
  }
  function hubCall(op, body) {   // → the answer ({ok, ...}; code = HTTP status, 0 = no answer)
    var h = hubMe(), ctl = typeof AbortController === 'function' ? new AbortController() : null;
    var tm = setTimeout(function () { if (ctl) ctl.abort(); }, 25000);
    return fetch(HUB_URL + '?op=' + op, {
      method: 'POST', mode: 'cors', credentials: 'omit', cache: 'no-store', signal: ctl ? ctl.signal : undefined,
      headers: { 'content-type': 'application/json', 'x-zod-join': HUB_JOIN, 'x-zod-id': h.id, authorization: 'Bearer ' + h.tok },
      body: JSON.stringify(body || {})
    }).then(function (r) {
      clearTimeout(tm);
      return r.json().catch(function () { return {}; }).then(function (j) { j = j || {}; j.code = r.status; return j; });
    }, function () { clearTimeout(tm); return { ok: false, code: 0, err: 'net' }; });
  }
  function hubSync(h) {   // the phone's state at the hub: '' (not known yet), 'pending', 'ok', 'blocked'
    var ver = appVer(), user = loginName(), sig = ver + '|' + user, rep = null, body = {}, evs = h.st === 'ok' ? evLoad().slice(0, 60) : [];
    if (h.st === 'ok' && (Date.now() - (h.rep || 0) > 20 * 3600000 || h.repV !== sig)) rep = { ver: ver, user: user, run: IOS ? 'iphone' : 'android', b: appBuild() };
    if (rep) body.rep = rep;
    if (evs.length && h.cnt !== false) body.ev = evs;   // barcodes and names changed from this phone (build 24): the owner's log
    return hubCall('sync', body).then(function (r) {
      h.chk = Date.now();
      if (!r.ok) {
        if (r.code >= 500) h.ok5 = hubNow(h);   // the hub is there but has a problem (its storage): counts as reached for the lock
        hubKeep(h);
        return h.st;
      }
      if (typeof r.now === 'number' && r.now > 0) { h.off = r.now - Date.now(); h.hl = r.now; h.seenH = r.now; }   // the hub's clock
      h.ap = r.ap === true;   // must a phone be approved before it is used (the owner's switch; a hub without it: no)
      if (r.f && typeof r.f === 'object') { var f = {}; Object.keys(r.f).forEach(function (k) { if (r.f[k] === false && FEAT_AR[k]) f[k] = false; }); h.f = f; }
      if (r.kind === 'phone') { h.exp = Number(r.exp) || 0; h.cnt = r.cnt !== false; }
      if (r.x && typeof r.x === 'object') { var x = {}; Object.keys(r.x).forEach(function (k) { if (r.x[k] === true) x[k] = true; }); h.x = x; } else if ('x' in r) h.x = {};
      if ('msg' in r) h.msg = r.msg && typeof r.msg === 'object' && r.msg.id && r.msg.t ? { id: String(r.msg.id), t: String(r.msg.t).slice(0, 500), to: Number(r.msg.to) || 0 } : null;
      if ('minv' in r) h.minv = Number(r.minv) || 0;
      if (body.ev) { var n = Number(r.evok) || 0; if (n > 0) evDrop(n); h.evT = Date.now(); }
      if (r.st === 'none') {   // not asked yet (or removed by the owner): ask to join
        var who = ''; try { who = localStorage.getItem('zodapp|counter') || ''; } catch (e) { who = ''; }
        return hubCall('reg', { name: who, pc: hubModel(), user: user, ver: ver }).then(function (q) {
          h.st = q.ok ? q.st : ''; h.chk = q.ok && q.st === 'ok' ? 0 : Date.now(); hubKeep(h); return h.st;   // accepted at once (build 23 hub): the full answer next minute
        });
      }
      h.st = r.st; h.name = r.name || h.name || '';
      if (rep) { h.rep = Date.now(); h.repV = sig; }
      hubKeep(h);
      return h.st;
    });
  }
  function hubIxOf(c) { return c.done ? 'd' + c.done : 'o' + (c.re || 0); }   // started / finished / opened again: the office's list changes
  function cntKeep(c) { try { localStorage.setItem('zodapp|count|' + c.id, JSON.stringify(c)); } catch (e) { /* ignore */ } }   // without touching c.at
  function hubWire(c) {   // the count as the office gets it: blind
    var ex = expOf(c.id), lf = leftOf(c), codeOf = function (k) { return (ex && ex.al && ex.al[k]) || k; };
    return {
      id: c.id, name: c.name || '', by: c.by || '', user: c.user || '', wh: c.wh || '', whName: c.whName || '', created: c.created || 0, at: c.at || 0,
      done: c.done || 0, re: c.re || 0, ver: appVer(), cats: c.cats || [], left: lf ? lf.length : null,
      it: c.items.map(function (it) { return [codeOf(it.code), it.name || '', Number(it.counted) || 0, it.t0 || it.t || 0, it.t || 0, cntNote(it)]; }),
      nw: cntNews(c).map(function (n) { return [n.bc || '', n.name || '', Number(n.counted) || 0, n.t || 0, n.code || '']; }),
      bc: BCQ.filter(function (y) { return y.cnt === c.id && !y.had; }).map(function (y) { return [y.bc || '', codeOf(y.code), y.name || '', y.st || '', y.oc || '', y.on || '', y.t || 0]; })
    };
  }
  function hubNext() {   // the count to send now, or null
    var now = Date.now(), best = null;
    cntIds().forEach(function (id) {
      var c = cntLoad(id);
      if (!c || now - (c.at || c.created || 0) > 14 * 864e5) return;
      if (!c.items.length && !cntNews(c).length && !c.hubIx) return;   // nothing counted yet
      if (now - (c.hubTry || 0) < 60000) return;   // one try a minute at most
      var ix = c.hubIx !== hubIxOf(c);
      if (!ix && (c.hubAt || 0) >= (c.at || 0)) return;   // the office has all of it
      if (!ix && now - (c.hubT || 0) < HUB_PUSH) return;
      if (!best || (c.at || 0) > (best.at || 0)) best = c;
    });
    return best;
  }
  function hubPush(c) {
    var ixv = hubIxOf(c), ix = c.hubIx !== ixv, at0 = c.at || 0;
    c.hubTry = Date.now();
    return hubCall('cntput', { c: hubWire(c), ix: ix ? 1 : 0 }).then(function (r) {
      if (r.ok) { c.hubAt = at0; c.hubT = Date.now(); if (ix) c.hubIx = ixv; c.hubErr = ''; }
      else if (r.code !== 429) {   // 429: sent a moment ago from here, the next try is in a minute
        c.hubErr = r.err || String(r.code || 'net');
        var h = hubMe();
        if (r.code === 403) { h.st = r.err === 'blocked' || r.err === 'expired' ? r.err : ''; h.chk = 0; hubKeep(h); }   // ask the hub again, no more sends
        if (r.err === 'nocnt') { h.cnt = false; hubKeep(h); }   // the owner set this phone not to send counts
      }
      cntKeep(c);
      return !!r.ok;
    });
  }
  function hubTick() {
    if (HB.busy || document.hidden) return;
    var h = hubMe(), now = Date.now(), since = now - (h.chk || 0), opened = HB.start, lk, p;
    HB.start = false;
    if (since < 0) since = 1e15;   // the phone's clock was set back: ask now
    hubClock(h);
    lk = lockOf();
    if (h.st !== 'ok' || lk) {   // locked (or not approved): when the app opens, then every few minutes, and "Check now"
      var wait = h.st === 'pending' ? (LK.cur ? 2 : 3) * 60000 : h.st === 'blocked' ? 30 * 60000 : 10 * 60000;
      if (!HB.force && !(opened && lk) && since < wait) return;
      HB.busy = true;
      p = hubSync(h);
    } else {
      // approved: ask the hub every 3 hours while the app is used, and when it opens if the last time was over an hour ago
      var need = HB.force || since > 3 * 3600000 || (opened && since > 3600000) || h.repV !== appVer() + '|' + loginName() ||
        (h.cnt !== false && evLoad().length && now - (h.evT || 0) > 30 * 60000 && since > 60000);   // the change log goes every 30 min at most
      HB.busy = true;
      p = need ? hubSync(h) : Promise.resolve('ok');
    }
    if (LK.cur) showLock();   // the lock screen shows that it is checking
    p.then(function (st) {
      if (st !== 'ok' || lockOf() || hubMe().cnt === false) return null;
      var c = hubNext();
      return c ? hubPush(c) : null;
    }).then(done, done);
    function done() { HB.busy = false; HB.force = false; hubDraw(); lockCheck(); }
  }
  function hubSoon() { setTimeout(hubTick, 1500); }

  /* ---------- the app's lock (build 22, owner 24/12/2026: "i dont want this app to be free i want to set how many days
     they can use this app") ----------
     The app's screens open only on a phone the owner approved at the hub, until the end date set there (on the owner's
     page zod-hub.vercel.app/admin; no date = no end). It counts by the hub's clock (the phone's may be wrong or set
     back): the hub's time at its last answer (off) and the time seen since then, also while the app runs (hl), kept on
     the phone, so the lock holds without the internet too. The hub has to be reached once in 7 days; an answer with a
     server error counts as reached (phones keep working if the hub's storage has a problem). The phone's data (counts,
     drafts, queues) stays on the phone and is there again when the app opens. SMACC's own pages are not locked: they are
     SMACC's, with SMACC's logins. The repo is public: this keeps honest users honest, it is not proof against a developer. */
  var LK = { cur: null }, LOCK_STALE = 7 * 864e5, perf0 = performance.now();
  function hubNow(h) { return Math.max(Date.now() + (h.off || 0), h.hl || 0); }
  function hubClock(h) {   // time seen: never goes back, and grows while the app runs even if the phone's clock was set back
    var p = performance.now(), d = Math.max(0, p - perf0);
    perf0 = p;
    var v = Math.max(h.hl ? h.hl + d : 0, Date.now() + (h.off || 0));
    if (v !== h.hl) { h.hl = v; hubKeep(h); }
  }
  function lockOf() {   // '' = open; else why it is locked: check, none, pending, blocked, expired, stale, old
    var h = hubMe(), now = hubNow(h);
    if (h.minv && !IOS && appBuild() && appBuild() < h.minv) return 'old';   // the owner asks for a newer app (dashboard «أقل إصدار»)
    if (h.st === 'ok') {
      if (h.exp && now > h.exp) return 'expired';
      var last = Math.max(h.seenH || 0, h.ok5 || 0);
      if (!last) { h.seenH = now; hubKeep(h); return ''; }   // approved with build 21: a week from now to reach the hub
      return now - last > LOCK_STALE ? 'stale' : '';
    }
    if (h.st === 'blocked' || h.st === 'expired') return h.st;   // stopped or past its end date: always
    // not approved (yet): locked only when the owner's switch says a phone must be approved first (ap). Until the hub has
    // answered once with that switch (a new phone, or a phone from build 21): checking.
    if (typeof h.ap !== 'boolean') return h.chk ? 'none' : 'check';
    if (!h.ap) return '';
    if (h.st === 'pending') return 'pending';
    return h.chk ? 'none' : 'check';
  }
  // build 23: no end-date line in Settings and no "3 days left, contact the manager" warning (the owner: no hint of a manager)
  function showLock() {
    gen++;
    closeSheet();
    document.body.classList.add('login');
    setBar('ZOD SMACC', false);
    view.textContent = '';
    var h = hubMe(), s = LK.cur || lockOf() || 'check', busy = HB.busy;
    if (busy && s === 'none') s = 'check';   // asking the hub right now
    // build 23 (owner 24/12/2026: "when users get locked out they wont get a message like ask the admin to give access it will
    // just the app need to be updated"): stopped, ended or waiting for approval all read "the app needs to be updated"
    var UPD = [L('يجب تحديث التطبيق', 'The app needs to be updated'), L('اضغط «تحديث» للمتابعة.', 'Tap "Update" to continue.')];
    var T = {
      check: [L('جارٍ التحقق من التحديثات…', 'Checking for updates…'), ''],
      none: [L('يحتاج التطبيق اتصالاً بالإنترنت للتحقق من التحديثات.', 'The app needs the internet to check for updates.'),
        L('اتصل بالإنترنت ثم اضغط «تحديث».', 'Connect to the internet, then tap "Update".')],
      pending: UPD, blocked: UPD, expired: UPD,
      old: [L('يجب تحديث التطبيق', 'The app needs to be updated'), L('نزّل النسخة الجديدة وثبّتها فوق الحالية. بياناتك تبقى.', 'Download the new version and install it over this one. Your data stays.')],
      stale: [L('لم يتحقق التطبيق من التحديثات منذ أكثر من 7 أيام.', 'The app has not checked for updates for more than 7 days.'),
        L('اتصل بالإنترنت ثم اضغط «تحديث».', 'Connect to the internet, then tap "Update".')]
    }[s] || ['', ''];
    var c = add(el('div', 'card signin lock'), el('div', 'brand', 'ZOD SMACC'), el('div', 'lockt', T[0]), T[1] ? el('div', 'muted small', T[1]) : null,
      add(el('div', 'lockid'), el('div', 'muted small', L('رقم الجهاز', 'Device number')), el('b', null, h.id.slice(0, 6)), el('div', 'muted small', L('جوال ', 'Phone ') + hubModel())));
    if (busy || s === 'check') c.appendChild(spinner());
    var b = el('button', 'btn', busy ? L('جارٍ التحقق…', 'Checking…') : L('تحديث', 'Update'));
    b.disabled = busy;
    b.addEventListener('click', function () { HB.force = true; hubTick(); });
    if (s === 'old') {   // a newer app is needed: its download (Android), and «تحديث» asks the hub again
      var dl = el('button', 'btn', L('تنزيل التحديث', 'Download the update'));
      dl.addEventListener('click', function () { try { if (APP && typeof APP.openUpdate === 'function') APP.openUpdate(); } catch (e) { /* ignore */ } });
      c.appendChild(dl);
    }
    add(c, b, el('div', 'muted small lockkeep', L('بياناتك على هذا الجوال محفوظة (الجرد والمسودات)، وتعود عند فتح التطبيق.', 'Your data on this phone (counts, drafts) is kept and comes back when the app opens.')));
    add(view, c);
  }
  function lockCheck() {   // after each talk with the hub: lock or open the app when its state changed
    var s = lockOf();
    if (s === LK.cur) {
      if (s) { showLock(); return; }
      if (JSON.stringify(featOff()) === LK.fsig || (mk && mk.F && mk.F.saving)) return;
      var r = route();   // the owner changed this phone's parts: a closed screen goes home, the menus are drawn again
      if (!routeOk(r) || r[0] === 'home' || r[0] === 'settings' || !r[0]) render(); else { LK.fsig = JSON.stringify(featOff()); drawTabs(r.join('/')); }
      return;
    }
    if (mk && mk.F && mk.F.saving) return;   // never in the middle of a save in SMACC: the next minute
    render();
  }

  function hubText(c) {   // the office line of a count
    var h = hubMe();
    if (h.st === 'pending') return [L('المكتب: لم يُرسل بعد، يُعاد تلقائياً.', 'Office: not sent yet, it is tried again by itself.'), 'warn'];
    if (h.st === 'blocked' || h.st === 'expired') return [L('المكتب: لم يُرسل، يجب تحديث التطبيق. أرسل ملف Excel.', 'Office: not sent, the app needs to be updated. Send the Excel file.'), 'bad'];
    if (h.st !== 'ok') return [L('المكتب: غير متصل بعد (يحتاج إنترنت).', 'Office: not connected yet (needs the internet).'), ''];
    if (h.cnt === false) return c ? ['', ''] : [L('متصل · هذا الجوال لا يرسل الجرد إلى المكتب', 'Connected · this phone does not send counts to the office'), 'ok'];
    if (!c) return [L('المكتب: متصل', 'Office: connected') + (h.name ? ' · ' + h.name : ''), 'ok'];
    if (!c.hubT) return [L('المكتب: يُرسل خلال دقيقة.', 'Office: sent within a minute.'), ''];
    var all = (c.hubAt || 0) >= (c.at || 0) && c.hubIx === hubIxOf(c);
    if (c.hubErr && !all) return [L('المكتب: آخر إرسال ', 'Office: last sent ') + hm(c.hubT) + L('، والجديد لم يصل بعد، يُعاد تلقائياً.', ', the newest did not go yet, it is tried again by itself.'), 'warn'];
    return [L('المكتب: آخر إرسال ', 'Office: last sent ') + hm(c.hubT) + (all ? L(' · وصله كل العدّ', ' · it has the whole count') : L(' · الجديد يُرسل خلال 10 دقائق', ' · the newest goes within 10 minutes')), all ? 'ok' : ''];
  }
  function hubLine(c) {
    var e = el('div', 'small hubline');
    e.__c = c;
    HB.els = HB.els.filter(function (x) { return x.isConnected; });
    HB.els.push(e);
    paintHub(e);
    return e;
  }
  function paintHub(e) { var t = hubText(e.__c); e.textContent = t[0]; e.hidden = !t[0]; e.className = 'small hubline ' + (t[1] ? 'hub-' + t[1] : 'muted'); }
  function hubDraw() { HB.els = HB.els.filter(function (x) { return x.isConnected; }); HB.els.forEach(paintHub); }
  function hubCard() {
    var card = el('div', 'card'), h = hubMe(), go2 = el('button', 'pill', L('اتصال الآن', 'Connect now'));
    card.appendChild(add(el('div', 'set'), add(el('div', 'grow'), hubLine(null), el('div', 'muted small', L('رقم هذا الجوال في لوحة التحكم: ', 'This phone in the control page: ') + h.id.slice(0, 6) + ' · ' + L('جوال ', 'Phone ') + hubModel())), go2));
    var off = Object.keys(FEAT_AR).filter(function (k) { return !feat(k); });
    if (off.length) card.appendChild(el('div', 'small hub-warn', L('أغلق المدير على هذا الجوال: ', 'Closed on this phone by the manager: ') + off.map(function (k) { return L(FEAT_AR[k][0], FEAT_AR[k][1]); }).join(L('، ', ', '))));
    card.appendChild(el('div', 'muted small', h.cnt === false
      ? ''
      : L('يصل كل جرد على هذا الجوال إلى المكتب تلقائياً (ما عُدّ ووقته فقط).', 'Every count on this phone goes to the office by itself (only what was counted and when).')));
    go2.addEventListener('click', function () { HB.force = true; go2.disabled = true; hubTick(); setTimeout(function () { go2.disabled = false; }, 4000); toast(L('جارٍ الاتصال بالمكتب…', 'Connecting to the office…')); });
    return card;
  }
  HB.start = true;   // the app opened: ask the hub if the last time was over an hour ago
  setInterval(hubTick, 60000);
  setTimeout(hubTick, lockOf() ? 300 : 8000);   // locked (or not known yet): at once
  document.addEventListener('visibilitychange', function () { if (!document.hidden) { HB.start = true; setTimeout(hubTick, LK.cur ? 300 : 3000); } });

  /* keep the SMACC login alive while the app is on screen */
  var lastPing = Date.now();
  function ping() {
    lastPing = Date.now();
    post('/Webservices/CommonWebService.asmx/GetSmaccDate', '', true).catch(function (e) {
      // signed out (SMACC's time-out, or a login elsewhere): straight to sign-in, which signs in by itself
      // when that is on; the draft being made is kept and the same screen comes back after
      if (e && e.auth && !document.body.classList.contains('login') && !(mk && mk.F.saving)) showLogin();
    });
  }
  setInterval(function () { if (!document.hidden) ping(); }, 4 * 60 * 1000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden && Date.now() - lastPing > 60000) ping(); });

  applyS();
  if (!location.hash) history.replaceState(null, '', '#/home');
  render();
})();
