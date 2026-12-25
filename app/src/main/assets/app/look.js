/* ZOD SMACC - fill a new customer from two free public pages (build 24).
   Owner 26/12/2026: "use the tax payer look up to fill up the name using the vat number and the free short address method",
   then "cant we use the free national address map instead?".
   This file runs INSIDE the page the app opened for the person (never on SMACC's pages):
   - ZATCA's VAT registration check https://zatca.gov.sa/ar/eServices/Pages/TaxpayerLookup.aspx: it picks «الرقم الضريبي»
     and types the number; the person ticks ZATCA's «أقر بأني اطلعت على الشروط والأحكام» and presses its «إرســال» (ZATCA's own
     Google check runs there, untouched); the answer page is read and the name offered.
   - The National Address map https://maps.address.gov.sa/?search=<short address>&component=<short address>&lang=ar: it shows
     the address card by itself (no key, no sign-in); its parts are read (read on the live map 26/12/2026: short address,
     «2194 سوق غراب», «8376», «حي العزيزية», «جدة», «منطقة مكة المكرمة», «23334»).
   A bar at the bottom shows what was read: «استخدم» hands it to the app, which fills the boxes (the person can still change
   them). If the name is not found by itself the person selects it on the page and presses «استخدم النص المحدد».
   Android: injected by WebLook.kt, answers through ZodLookApp.done(json) / ZodLookApp.close().
   iPhone: part of the user script (tab opened by the app), answers with window.opener.postMessage({ zodLook: … }). */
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
  function mapRead(q) {   // → { addr, text } or null while the card is not there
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
     The answer page was not seen yet (its Google check is for a person): read generously. Rows of the answer as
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
    var P = zatcaParts(), said = clean(P.lbl && P.lbl.textContent), root = zatcaRoot(P), txt = leaves(root).join(' ');
    var flat = txt.replace(/(\d)\s+(?=\d)/g, '$1');
    var hasQ = flat.indexOf(q) >= 0 || VAT_RX.test(flat);   // the box's own value is not page text: these numbers show only in an answer
    if (!said && !hasQ) return null;
    var rows = zatcaRows(root).filter(function (r) { return !/نوع البحث|الرقــ*م$|^Number$|^Type$/.test(r[0]); });
    var name = zatcaName(rows), vat = isVat(q) ? q : zatcaVat(rows, txt);
    return { name: name, vat: vat, rows: rows.slice(0, 12), said: said.slice(0, 200), none: !name && /لا توجد|غير مسجل|لا يوجد|not found|no result|not registered/i.test(said + ' ' + txt) };
  }
  function zatcaFill(q) {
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
  function run(kind, q, post, end, lang) {
    var ar = lang !== 'en', found = null, tries = 0, done = false, me = ++runs;   // a page shown again starts a new run; the old one stops
    q = clean(q);
    var finish = function (r) { if (done) return; done = true; post(r); };
    var b = mkBar(ar, function (selText) {
      if (kind === 'zatca') finish({ kind: kind, q: q, name: selText || (found && found.name) || '', vat: (found && found.vat) || (isVat(q) ? q : '') });
      else if (selText) { var pa = parseAddr(selText.split(/[,،\n]+/)); finish({ kind: kind, q: q, addr: pa, text: selText }); }
      else if (found) finish({ kind: kind, q: q, addr: found.addr, text: found.text });
    }, function () { if (!done) { done = true; end(); } });
    if (kind === 'zatca') {
      var filled = zatcaFill(q);
      b.__say(filled ? (ar ? 'ضع علامة على «أقر بأني اطلعت على الشروط والأحكام» ثم اضغط «إرسال». الاسم يظهر هنا.' : 'Tick ZATCA\'s terms box, then press its Send button. The name shows here.')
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
        var none = /لم يتم العثور على نتائج|no results? found/i.test(leaves(document.body).join(' '));   // the map's own words (seen 26/12/2026)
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

  /* iPhone: this tab was opened by the app (window.open); the short address / VAT number came in the address (#zodlook=…)
     and is kept for this tab (ZATCA's إرسال reloads the page without it) */
  function ios() {
    var host = location.hostname, kind = /zatca\.gov\.sa$/.test(host) ? 'zatca' : 'naddr', q = '';
    var m = /[#&]zodlook=([A-Za-z0-9]{4,20})/.exec(location.hash);
    try {
      if (m) sessionStorage.setItem('zodlook|q', m[1]);
      q = (m && m[1]) || sessionStorage.getItem('zodlook|q') || '';
    } catch (e) { q = m ? m[1] : ''; }
    if (!q || !window.opener) return;
    var post = function (r) {
      try { window.opener.postMessage({ zodLook: r }, '*'); } catch (e) { /* the app tab is gone */ }
      try { sessionStorage.removeItem('zodlook|q'); } catch (e) { /* ignore */ }
      setTimeout(function () { try { window.close(); } catch (e) { /* ignore */ } }, 150);
    };
    var end = function () { try { sessionStorage.removeItem('zodlook|q'); } catch (e) { /* ignore */ } if (bar) bar.remove(); try { window.close(); } catch (e) { /* ignore */ } };
    var go = function () { run(kind, q, post, end, 'ar'); };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go();
  }
  return { run: run, ios: ios, parseAddr: parseAddr, mapRead: mapRead, zatcaRows: zatcaRows, zatcaName: zatcaName, zatcaRead: zatcaRead };
})();
