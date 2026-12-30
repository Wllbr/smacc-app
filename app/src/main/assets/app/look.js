/* ZOD SMACC - fill a new customer from two free public pages (build 24; by itself from build 25).
   Owner 26/12/2026: "use the tax payer look up to fill up the name using the vat number and the free short address method",
   then "cant we use the free national address map instead?", then on the PC add-on "I DONT WANT A WEBSITE POPUP EVERYTIME I
   ENTER THE CR AND NATIONAL ADDRESS IT SHOULD FILL AUTOMATICALLY", "WE ALREADY AGREED TO ZATCA TERMS SO ITS OK IF WE JUST MAKE
   IT TICKED BY DEFULT" and "WHY NOT CLICK ارسال AUTOMATICALLY? AND JUST PUTS THE INFO" (add-on 3.16.2), then "Fix the phone app".
   This file runs INSIDE the public page (never on SMACC's pages):
   - ZATCA's VAT registration check https://zatca.gov.sa/ar/eServices/Pages/TaxpayerLookup.aspx: it picks «الرقم الضريبي» (or
     «الرقم الموحد للسجل التجاري» for a 10-digit CR), types the number, ticks ZATCA's terms box and presses «إرسال» ONCE per
     lookup, but only while ZATCA's Google robot check is switched off (zatcaRobot; read live 26/12/2026: off). The answer is the
     table GridView1 (نوع البحث | الرقم | نتيجة البحث | الاسم | مسجل بضريبة القيمة المضافة | الرقم الضريبي); an unknown number
     gives «لم يتم استرجاع البيانات…» in lblMsg.
   - The National Address map https://maps.address.gov.sa/?search=<short address>&component=<short address>&lang=ar: it shows
     the address card by itself (no key, no sign-in); its parts are read (read on the live map 26/12/2026: short address,
     «2194 سوق غراب», «8376», «حي العزيزية», «جدة», «منطقة مكة المكرمة», «23334»).
   quiet(): no bar, nobody looks at the page; the answer (or why there is none: none / robot / fail / slow) goes straight back.
   run(): the page shown to the person with a bar at the bottom («استخدم»), the fallback when quiet() could not do it.
   Android: injected by WebLook.kt (a WebView kept behind the app for quiet(), over it for run()), answers through
   ZodLookApp.done(json) / ZodLookApp.close(); ZodLookApp.press() says yes once per lookup.
   iPhone: part of the user script: the map in a hidden frame of the app (window.name «zodlook:<Q>») or a tab the app opened
   (#zodlook=<Q>), answering with postMessage({ zodLook: … }) to the app; the tab closes itself.
   The PC add-on has its own copy of this file (zod-smacc-3.16.1/look.js) and its own quiet reader (lookx.js). */
window.ZodLookPage = window.ZodLookPage || (function () {
  'use strict';
  function clean(s) { return String(s == null ? '' : s).replace(/[\u200e\u200f\u202a-\u202e]/g, '').replace(/\s+/g, ' ').trim(); }
  function leaves(root) {   // the visible bits of text under root, in order
    var out = [], w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null), n;
    while ((n = w.nextNode())) {
      var t = clean(n.nodeValue), p = n.parentElement;
      if (!t || !p || /^(SCRIPT|STYLE|NOSCRIPT|OPTION|SELECT)$/.test(p.tagName)) continue;
      if (p.closest && p.closest('#zodlook-bar')) continue;
      out.push(t);
    }
    return out;
  }

  /* ---------- the address card of the National Address map ---------- */
  function parseAddr(parts) {
    var a = { building: '', street: '', addNo: '', district: '', city: '', region: '', postal: '' }, rest = [], m;
    parts.forEach(function (p) {
      p = clean(p);
      if (!p || p === ',' || p === '،') return;
      if (!a.postal && /^\d{5}$/.test(p)) a.postal = p;
      else if (!a.building && (m = /^(\d{4})\s+(.+)$/.exec(p))) { a.building = m[1]; a.street = m[2]; }
      else if (!a.addNo && /^\d{4}$/.test(p)) a.addNo = p;
      else rest.push(p);
    });
    rest.forEach(function (p) {   // the card's order: district, city, region
      if (!a.district && /^حي\s|\bDist\.?$|\bDistrict\b/i.test(p)) a.district = p;
      else if (!a.region && /^منطقة\s|\bRegion\b|\bProvince\b/i.test(p)) a.region = p;
      else if (!a.city) a.city = p;
      else if (!a.region) a.region = p;
    });
    return a;
  }
  /* build 26 (= add-on 3.26.3): the map's new card (read on the live map 30/12/2026): the short address, one line with everything, then a list
     of label + value: المنطقة، المدينة، الحي، الشارع، رقم المبنى، الرقم الفرعي، الرمز البريدي */
  var LABELS = [[/^(المنطقة|region|province)$/i, 'region'], [/^(المدينة|city)$/i, 'city'], [/^(الحي|district|neighbou?rhood)$/i, 'district'], [/^(الشارع|street( name)?)$/i, 'street'],
    [/^(رقم المبنى|building( (no\.?|number))?)$/i, 'building'], [/^(الرقم (الفرعي|الإضافي)|(secondary|additional)( (no\.?|number))?)$/i, 'addNo'], [/^(الرمز البريدي|(postal|zip) code)$/i, 'postal']];
  var NONE = /لم يتم العثور على نتائج|العنوان المشارك لم يعد متاح|no results? found|shared address is no longer available/i;   // the map's own words for an unknown address (30/12/2026: a note that shows for about 3 s)
  function cardRead(Q) {
    var a = { building: '', street: '', addNo: '', district: '', city: '', region: '', postal: '' }, first = null;
    Array.prototype.forEach.call(document.querySelectorAll('dt'), function (dt) {
      var dd = dt.nextElementSibling, k = clean(dt.textContent).replace(/\s*[:：]$/, '');
      if (!dd || dd.tagName !== 'DD') return;
      LABELS.forEach(function (x) { if (!a[x[1]] && x[0].test(k)) { a[x[1]] = clean(dd.textContent).replace(/^[-–—]$/, ''); first = first || dt; } });
    });
    if (!first || !/^\d{4}$/.test(a.building) || !/^\d{5}$/.test(a.postal)) return null;
    for (var e = first; e && e !== document.documentElement; e = e.parentElement) {   // the card must be about this short address
      var L = leaves(e);
      if (L.some(function (s) { return s.toUpperCase() === Q; })) return { addr: a, text: [a.building + ' ' + a.street, a.addNo, a.district, a.city, a.region, a.postal].filter(function (s) { return s.trim(); }).join('، ') };
    }
    return null;
  }
  function mapRead(q) {   // → { addr, text } or null while the card is not there
    var card = cardRead(q.toUpperCase());
    if (card) return card;
    var Q = q.toUpperCase(), els = document.querySelectorAll('div, li, article, section'), best = null;
    for (var i = 0; i < els.length; i++) {
      var e = els[i];
      if (e.closest('#zodlook-bar')) continue;
      var L = leaves(e);
      if (L.length < 5 || L.length > 30 || L[0].toUpperCase() !== Q) continue;
      if (!best || L.length <= best.L.length) best = { e: e, L: L };   // the smallest block that starts with the short address
    }
    if (!best) return null;
    var parts = best.L.filter(function (t) { return t.toUpperCase() !== Q && t !== ',' && t !== '،'; });
    var a = parseAddr(parts);
    if (!a.building || !a.postal) return null;
    return { addr: a, text: parts.join('، ') };
  }

  /* ---------- ZATCA's answer ----------
     Seen on the live page 26/12/2026 (owner's own VAT and CR numbers): a table «GridView1» with a header row
     نوع البحث | الرقــــم | نتيجة البحث («تم التحقق بنجاح») | الاسم | مسجل بضريبة القيمة المضافة («نعـــــم») | الرقم الضريبي,
     one row per number (an old 10-digit CR works too); an unknown number gives no table and «lblMsg» =
     «لم يتم استرجاع البيانات. يرجى مراجعة البيانات المدخلة». «LblSearchResult» only says «نتائج البحث».
     Other layouts are still read generously below. Rows of the answer as
     [label, value] (tables with a header row, two-cell rows, "label: value" text); the name is the value of a label with
     «اسم» / «الاسم» / "Name". */
  function zatcaRows(root) {
    var rows = [];
    Array.prototype.forEach.call(root.querySelectorAll('table'), function (t) {
      var trs = Array.prototype.slice.call(t.querySelectorAll('tr'));
      if (!trs.length) return;
      var head = Array.prototype.map.call(trs[0].querySelectorAll('th, td'), function (c) { return clean(c.textContent); });
      var allTh = trs[0].querySelectorAll('td').length === 0 && head.length > 1;
      if (allTh && trs.length > 1) {
        var cells = Array.prototype.map.call(trs[1].querySelectorAll('th, td'), function (c) { return clean(c.textContent); });
        head.forEach(function (h, k) { if (h && cells[k]) rows.push([h, cells[k]]); });
        return;
      }
      trs.forEach(function (tr) {
        var c = Array.prototype.map.call(tr.querySelectorAll('th, td'), function (x) { return clean(x.textContent); }).filter(Boolean);
        if (c.length === 2) rows.push([c[0], c[1]]);
      });
    });
    if (!rows.length) {
      var L = leaves(root);
      for (var i = 0; i < L.length; i++) {
        var m = /^([^:：]{2,40})\s*[:：]\s*(.+)$/.exec(L[i]);
        if (m) rows.push([clean(m[1]), clean(m[2])]);
        else if (/[:：]$/.test(L[i]) && L[i + 1]) { rows.push([clean(L[i].replace(/[:：]$/, '')), L[i + 1]]); i++; }
      }
    }
    return rows;
  }
  function zatcaName(rows) {
    for (var i = 0; i < rows.length; i++) if (/اسم|الاسم|\bname\b/i.test(rows[i][0]) && !/مستخدم|user/i.test(rows[i][0])) return rows[i][1];
    return '';
  }
  var VAT_RX = /3\d{13}3/;
  function isVat(q) { return /^3\d{13}3$/.test(q); }
  /* the VAT number in the answer (owner 26/12/2026: "cr search gets us the vat number and the name"): a row whose label speaks of
     tax / VAT, else the first 15-digit 3…3 number in the answer */
  function zatcaVat(rows, txt) {
    for (var i = 0; i < rows.length; i++) {
      var d = rows[i][1].replace(/[^\d]/g, '');
      if (/ضريب|vat|tax/i.test(rows[i][0]) && isVat(d)) return d;
    }
    var m = VAT_RX.exec(String(txt).replace(/(\d)\s+(?=\d)/g, '$1'));
    return m ? m[0] : '';
  }
  function cellsOf(tr) { return Array.prototype.map.call(tr.querySelectorAll('th, td'), function (c) { return clean(c.textContent); }); }
  function zatcaGrid(q) {   // the live answer table → { name, vat, res, reg, rows } or null
    var t = document.querySelector('table[id$="_GridView1"]');
    if (!t) return null;
    var trs = t.querySelectorAll('tr');
    if (trs.length < 2) return null;
    var head = cellsOf(trs[0]), pick = null, first = null;
    for (var i = 1; i < trs.length; i++) {
      var c = cellsOf(trs[i]), o = {};
      head.forEach(function (h, k) { o[h.replace(/\u0640/g, '')] = c[k] || ''; });   // ـ (tatweel) out of «الرقــــم»
      if (!first) first = o;
      if (String(o['الرقم'] || '').replace(/\D/g, '') === q) { pick = o; break; }
    }
    var o2 = pick || first, rows = head.map(function (h) { h = h.replace(/\u0640/g, ''); return [h, o2[h] || '']; });
    var v = String(o2['الرقم الضريبي'] || '').replace(/\D/g, '');
    return { name: o2['الاسم'] || '', vat: isVat(v) ? v : '', res: o2['نتيجة البحث'] || '', reg: String(o2['مسجل بضريبة القيمة المضافة'] || '').replace(/\u0640/g, ''), rows: rows, same: !!pick };
  }
  function zatcaParts() {
    return { num: document.querySelector('input[id$="_txtNumber"]'), sel: document.querySelector('select[id$="_ddlType"]'), lbl: document.querySelector('[id$="_LblSearchResult"]') };
  }
  /* where the answer is: inside «LblSearchResult» when it holds it, else the part of the page around the form */
  function zatcaRoot(P) {
    if (P.lbl && clean(P.lbl.textContent).length > 3) return P.lbl;
    if (P.lbl && P.num) { var a = P.lbl.parentElement; while (a && !a.contains(P.num)) a = a.parentElement; if (a) return a; }
    return document.querySelector('form') || document.body;
  }
  /* q = a VAT number (15 digits, 3…3) or the unified CR number (الرقم الموحد للسجل التجاري, 10 digits) */
  function zatcaRead(q) {   // → { name, vat, rows, said, none } or null while there is no answer
    var g = zatcaGrid(q);
    if (g) return { name: g.name, vat: g.vat || (isVat(q) ? q : ''), rows: g.rows, said: (g.res + (g.reg ? ' — مسجل بضريبة القيمة المضافة: ' + g.reg : '')).slice(0, 200), none: !g.name, same: g.same };
    var mg = document.querySelector('[id$="_lblMsg"]'), mt = clean(mg && mg.textContent);
    if (mt && /لم يتم استرجاع|لا توجد|غير مسجل|not found|no data/i.test(mt)) return { name: '', vat: '', rows: [], said: mt.slice(0, 200), none: true };
    var P = zatcaParts(), said = clean(P.lbl && P.lbl.textContent), root = zatcaRoot(P), txt = leaves(root).join(' ');
    var flat = txt.replace(/(\d)\s+(?=\d)/g, '$1');
    var hasQ = flat.indexOf(q) >= 0 || VAT_RX.test(flat);   // the box's own value is not page text: these numbers show only in an answer
    if (!said && !hasQ) return null;
    var rows = zatcaRows(root).filter(function (r) { return !/نوع البحث|الرقــ*م$|^Number$|^Type$/.test(r[0]); });
    var name = zatcaName(rows), vat = isVat(q) ? q : zatcaVat(rows, txt);
    return { name: name, vat: vat, rows: rows.slice(0, 12), said: said.slice(0, 200), none: !name && /لا توجد|غير مسجل|لا يوجد|not found|no result|not registered/i.test(said + ' ' + txt) };
  }
  /* ZATCA has Google's invisible robot check on the page but switched off (read live 26/12/2026: isRecaptchaEnabled = 'false',
     nothing runs it on «إرسال», the token box stays empty). If it is ever switched on, the add-on stops pressing «إرسال» by itself. */
  function zatcaRobot() {
    var tk = document.querySelector('input[id$="_hdnRecaptchaResponse"]');
    if (tk && tk.value) return true;
    return Array.prototype.some.call(document.scripts, function (s) {
      var t = s.src ? '' : s.textContent;
      return /isRecaptchaEnabled\s*=\s*['"]true['"]/.test(t) || /hdnRecaptchaResponse|google-recaptca-btn/.test(t);
    });
  }
  function zatcaPress() {   // ZATCA's «إرسال» (owner 26/12/2026: "WHY NOT CLICK ارسال AUTOMATICALLY? AND JUST PUTS THE INFO")
    var b = document.querySelector('[id$="_btnSubmit"]');
    if (!b || b.disabled || zatcaRobot()) return false;
    b.click();
    return true;
  }
  function zatcaFill(q, tick) {
    var P = zatcaParts();
    if (!P.num || !P.sel) return false;
    var type = isVat(q) ? '3' : '2';   // 3 = الرقم الضريبي, 2 = الرقم الموحد للسجل التجاري (ZATCA's own list, read 26/12/2026)
    if (P.sel.value !== type) { P.sel.value = type; P.sel.dispatchEvent(new Event('change', { bubbles: true })); }
    if (P.num.value !== q) {
      P.num.value = q;
      P.num.dispatchEvent(new Event('input', { bubbles: true }));
      P.num.dispatchEvent(new Event('change', { bubbles: true }));
    }
    var ag = document.querySelector('input[id$="_checkBoxAgreement"]');
    if (tick && ag && !ag.checked) ag.click();   // owner 26/12/2026: "WE ALREADY AGREED TO ZATCA TERMS SO ITS OK IF WE JUST MAKE IT TICKED BY DEFULT" (ZATCA's own click handler then turns «إرسال» on)
    if (!zatcaRead(q)) try { (ag || P.num).scrollIntoView({ block: 'center' }); } catch (e) { /* ignore */ }   // after «إرسال» the answer stays in view
    return true;
  }

  /* ---------- the bar ---------- */
  var bar = null, lastSel = '';
  document.addEventListener('selectionchange', function () { var s = clean(String(window.getSelection ? window.getSelection() : '')); if (s && s.length <= 200) { lastSel = s; if (bar) bar.__sel(); } });
  function mkBar(ar, onUse, onClose) {
    if (bar) bar.remove();
    bar = document.createElement('div');
    bar.id = 'zodlook-bar';
    bar.dir = ar ? 'rtl' : 'ltr';
    bar.style.cssText = 'position:fixed;left:0;right:0;bottom:0;z-index:2147483647;background:#fff;color:#111;box-shadow:0 -4px 18px rgba(0,0,0,.25);' +
      'padding:12px 14px calc(12px + env(safe-area-inset-bottom));font:15px/1.45 -apple-system,system-ui,Segoe UI,Tahoma,sans-serif;border-top:4px solid #1565c0';
    var head = document.createElement('div'), msg = document.createElement('div'), big = document.createElement('div'), row = document.createElement('div');
    head.style.cssText = 'font-weight:700;color:#1565c0;margin-bottom:4px';
    head.textContent = 'ZOD SMACC';
    msg.style.cssText = 'color:#444';
    big.style.cssText = 'font-size:18px;font-weight:700;margin:6px 0;display:none;word-break:break-word';
    row.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap;margin-top:6px';
    var btn = function (t, primary) {
      var b = document.createElement('button');
      b.type = 'button'; b.textContent = t;
      b.style.cssText = 'flex:1 1 auto;min-height:46px;border-radius:12px;border:' + (primary ? '0' : '1px solid #bbb') + ';background:' + (primary ? '#1565c0' : '#fff') +
        ';color:' + (primary ? '#fff' : '#222') + ';font:inherit;font-weight:700;padding:0 14px';
      return b;
    };
    var use = btn(ar ? 'استخدم' : 'Use', true), sel = btn(ar ? 'استخدم النص المحدد' : 'Use the selected text', false), x = btn(ar ? 'إلغاء' : 'Cancel', false);
    use.style.display = 'none'; sel.style.display = 'none';
    use.addEventListener('click', function () { onUse(null); });
    sel.addEventListener('click', function () { if (lastSel) onUse(lastSel); });
    x.addEventListener('click', onClose);
    row.appendChild(use); row.appendChild(sel); row.appendChild(x);
    bar.appendChild(head); bar.appendChild(msg); bar.appendChild(big); bar.appendChild(row);
    bar.__say = function (t) { msg.textContent = t; };
    bar.__big = function (t, useText) { big.textContent = t || ''; big.style.display = t ? '' : 'none'; use.style.display = t ? '' : 'none'; if (useText) use.textContent = useText; };
    bar.__sel = function () { sel.style.display = lastSel ? '' : 'none'; };
    bar.__can = function (on) { bar.__sel(); if (!on) sel.style.display = 'none'; };
    (document.body || document.documentElement).appendChild(bar);
    document.documentElement.style.scrollPaddingBottom = '170px';
    if (document.body) document.body.style.paddingBottom = '170px';
    return bar;
  }

  /* kind 'zatca' (q = VAT number or unified CR number) or 'naddr' (q = short address); post(result) gives it to the app, end() closes */
  var runs = 0;
  function run(kind, q, post, end, lang, tick) {
    var ar = lang !== 'en', found = null, tries = 0, done = false, me = ++runs;   // a page shown again starts a new run; the old one stops
    q = clean(q);
    var finish = function (r) { if (done) return; done = true; post(r); };
    var b = mkBar(ar, function (selText) {
      if (kind === 'zatca') finish({ kind: kind, q: q, name: selText || (found && found.name) || '', vat: (found && found.vat) || (isVat(q) ? q : '') });
      else if (selText) { var pa = parseAddr(selText.split(/[,،\n]+/)); finish({ kind: kind, q: q, addr: pa, text: selText }); }
      else if (found) finish({ kind: kind, q: q, addr: found.addr, text: found.text });
    }, function () { if (!done) { done = true; end(); } });
    if (kind === 'zatca') {
      var filled = zatcaFill(q, tick);
      b.__say(filled ? (ar ? (tick ? 'اضغط «إرسال». الاسم يظهر هنا.' : 'ضع علامة على «أقر بأني اطلعت على الشروط والأحكام» ثم اضغط «إرسال». الاسم يظهر هنا.') : 'Tick ZATCA\'s terms box, then press its Send button. The name shows here.')
        : (ar ? 'اكتب الرقم في صفحة الهيئة ثم اضغط «إرسال».' : 'Type the number on ZATCA\'s page and press Send.'));
      b.__can(true);
    } else {
      b.__say(ar ? 'جارٍ البحث عن العنوان المختصر ' + q + '…' : 'Looking for the short address ' + q + '…');
      b.__can(false);
    }
    var tick = function () {
      if (done || me !== runs) return;
      tries++;
      if (kind === 'naddr') {
        var r = mapRead(q);
        if (r) {
          found = r;
          b.__say(ar ? 'العنوان الوطني من خريطة العنوان الوطني:' : 'National address from the National Address map:');
          b.__big(r.text, ar ? 'استخدم العنوان' : 'Use the address');
          return;
        }
        var none = NONE.test(leaves(document.body).join(' '));   // the map's own words (seen 26/12/2026)
        if (none && !found && tries < 900) { b.__say(ar ? 'الخريطة لم تجد هذا العنوان المختصر (' + q + '). تأكد منه مع العميل.' : 'The map did not find this short address (' + q + '). Check it with the customer.'); b.__big(''); b.__can(true); }
        else if (tries === 25) { b.__say(ar ? 'لم يظهر العنوان. تأكد من العنوان المختصر (4 حروف و4 أرقام مثل JCZB2194).' : 'No address showed. Check the short address (4 letters and 4 digits, like JCZB2194).'); b.__can(true); }
      } else {
        var z = zatcaRead(q);
        if (z) {
          found = z;
          var vtxt = z.vat && !isVat(q) ? (ar ? ' — الرقم الضريبي ' : ' — VAT number ') + z.vat : '';
          if (z.name) { b.__say(ar ? 'الاسم المسجل لدى هيئة الزكاة والضريبة والجمارك:' : 'Name registered with ZATCA:'); b.__big(z.name + vtxt, vtxt ? (ar ? 'استخدم الاسم والرقم الضريبي' : 'Use the name and VAT number') : (ar ? 'استخدم الاسم' : 'Use the name')); }
          else if (z.none) { b.__say((z.said || (ar ? 'لا توجد نتيجة لهذا الرقم.' : 'No result for this number.'))); b.__big(''); }
          else b.__say(ar ? 'لم أجد الاسم تلقائياً: حدّد الاسم في الصفحة بإصبعك ثم اضغط «استخدم النص المحدد».' : 'The name was not found by itself: select it on the page, then press "Use the selected text".');
          b.__can(true);
        }
      }
      if (tries < 900) setTimeout(tick, 800);
    };
    setTimeout(tick, 600);
  }

  /* kind 'zatca' / 'naddr' with nobody looking. post(r) once: r = { kind, q, name, vat, said } / { kind, q, addr, text } or
     { kind, q, none: true, why: 'none' | 'robot' | 'fail' | 'slow', said }. press() asks the app whether «إرسال» may be pressed
     (yes once per lookup: the answer page is a new page load and this runs again on it). */
  var qruns = 0;
  function quiet(kind, q, post, press) {
    var tries = 0, done = false, pressed = false, late = false, me = ++qruns;
    q = clean(q);
    var give = function (r) { if (done) return; done = true; r.kind = kind; r.q = q; post(r); };
    var tick = function () {
      if (done || me !== qruns) return;
      tries++;
      if (kind === 'naddr') {
        var a = mapRead(q);
        if (a) return give({ addr: a.addr, text: a.text });
        if (NONE.test(leaves(document.body).join(' '))) return give({ none: true, why: 'none' });
        if (tries > 50) return give({ none: true, why: 'slow' });
      } else {
        var z = zatcaRead(q);
        if (z && z.name) return give({ name: z.name, vat: z.vat || '', said: z.said || '' });
        if (z && z.none) return give({ none: true, why: 'none', said: z.said || '' });
        if (!pressed && document.querySelector('[id$="_txtNumber"]')) {
          pressed = true;
          if (zatcaRobot()) return give({ none: true, why: 'robot' });
          if (!zatcaFill(q, true)) return give({ none: true, why: 'fail' });
          if (press()) {
            setTimeout(function () { if (!done && me === qruns && !zatcaPress()) give({ none: true, why: zatcaRobot() ? 'robot' : 'fail' }); }, 300);
            tries = 0;   // the answer page comes next
          } else late = true;   // pressed once already: this page should be the answer
        }
        if (late && tries > 8) return give({ none: true, why: 'fail' });
        if (tries > 40) return give({ none: true, why: 'fail' });
      }
      setTimeout(tick, 500);
    };
    setTimeout(tick, 300);
  }

  /* iPhone. A hidden frame of the app (map only; window.name «zodlook:<Q>») or a tab the app opened (window.open; #zodlook=<Q>,
     kept in sessionStorage because ZATCA's «إرسال» loads the page again without it). Both answer with postMessage and the tab
     closes itself; if it cannot be done by itself the tab shows the page with the bar (run) so the person can finish. */
  function ios() {
    var host = location.hostname, kind = /zatca\.gov\.sa$/.test(host) ? 'zatca' : 'naddr', q = '';
    var fr = window.parent !== window && /^zodlook:([A-Za-z0-9]{4,20})$/.exec(window.name || '');
    if (fr) {
      if (kind !== 'naddr') return;
      var goF = function () { quiet(kind, fr[1], function (r) { try { window.parent.postMessage({ zodLook: r }, '*'); } catch (e) { /* the app is gone */ } }, function () { return false; }); };
      if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', goF); else goF();
      return;
    }
    var m = /[#&]zodlook=([A-Za-z0-9]{4,20})/.exec(location.hash), ss = function (k, v) { try { if (v === undefined) return sessionStorage.getItem(k); if (v === null) sessionStorage.removeItem(k); else sessionStorage.setItem(k, v); } catch (e) { /* ignore */ } return null; };
    if (m && m[1] !== ss('zodlook|q')) { ss('zodlook|q', m[1]); ss('zodlook|p', null); }
    q = (m && m[1]) || ss('zodlook|q') || '';
    if (!q || !window.opener) return;
    var send = function (r) { try { window.opener.postMessage({ zodLook: r }, '*'); } catch (e) { /* the app tab is gone */ } };
    var post = function (r) {
      send(r);
      ss('zodlook|q', null); ss('zodlook|p', null);
      setTimeout(function () { try { window.close(); } catch (e) { /* ignore */ } }, 150);
    };
    var end = function () { ss('zodlook|q', null); ss('zodlook|p', null); if (bar) bar.remove(); try { window.close(); } catch (e) { /* ignore */ } };
    var note = null;
    var go = function () {
      note = document.createElement('div');
      note.id = 'zodlook-bar';
      note.style.cssText = 'position:fixed;left:0;right:0;bottom:0;z-index:2147483647;background:#1565c0;color:#fff;padding:14px 16px calc(14px + env(safe-area-inset-bottom));font:16px/1.45 -apple-system,system-ui,sans-serif;text-align:center';
      note.textContent = kind === 'zatca' ? 'ZOD SMACC: جارٍ جلب الاسم من هيئة الزكاة لـ ' + q + '…' : 'ZOD SMACC: جارٍ جلب العنوان ' + q + '…';
      (document.body || document.documentElement).appendChild(note);
      quiet(kind, q, function (r) {
        if (!r.none || r.why === 'none') return post(r);
        if (note) note.remove();
        run(kind, q, post, end, 'ar', true);   // the person finishes here by hand; the app keeps waiting for that answer
      }, function () { if (ss('zodlook|p')) return false; ss('zodlook|p', '1'); return true; });
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go();
  }
  return { run: run, quiet: quiet, ios: ios, parseAddr: parseAddr, mapRead: mapRead, zatcaRows: zatcaRows, zatcaName: zatcaName, zatcaRead: zatcaRead, zatcaFill: zatcaFill, zatcaPress: zatcaPress, zatcaRobot: zatcaRobot };
})();
