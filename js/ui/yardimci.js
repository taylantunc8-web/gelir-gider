/* Gelir Gider Takip - ortak arayüz yardımcıları (ARAYÜZ-1). GG.ui: $, $$, esc, simgeler, hareket azalt,
   titreşim, sayan rakam, DOM yaması, tema ve yazı boyu. Para hesabı yapmaz; tutar biçimi yalnız GG.para ile. */
(function () {
  'use strict';
  var GG = (window.GG = window.GG || {});
  var ui = (GG.ui = GG.ui || {});

  ui.$ = function (s, r) { return (r || document).querySelector(s); };
  ui.$$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  /* kullanıcı metni HTML'e ya da özniteliğe girerken kaçırılır (yedekten gelen metin dahil) */
  var ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  ui.esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ESC[c]; }); };

  ui.hareketAz = function () {
    try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; }
  };
  ui.titret = function () {
    try { if (navigator.vibrate && navigator.userActivation && navigator.userActivation.hasBeenActive) navigator.vibrate(8); } catch (e) { /* yok */ }
  };

  /* ---------- simgeler (PROTO IC / ic / icf) ---------- */
  var IC = {
    cart: '<path d="M3 4h2l2.2 10.2a1 1 0 0 0 1 .8h8.6a1 1 0 0 0 1-.8L19 8H6"/><circle cx="9" cy="19" r="1.3"/><circle cx="17" cy="19" r="1.3"/>',
    bolt: '<path d="M13 2.5 5 13.5h6l-1 8 8-11h-6z"/>',
    home: '<path d="M3.5 11 12 4l8.5 7M5.5 9.5V20h13V9.5M10 20v-5.5h4V20"/>',
    heart: '<path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.3a4.3 4.3 0 0 1 7.5 2.5C19.5 15.4 12 20 12 20z"/>',
    bus: '<rect x="4" y="3.5" width="16" height="14" rx="3.5"/><path d="M4 11h16M7.5 20.5v-3M16.5 20.5v-3"/><circle cx="8.5" cy="14.2" r=".6"/><circle cx="15.5" cy="14.2" r=".6"/>',
    shirt: '<path d="M8.5 3.5 3.5 6.5 5.5 10 8 8.8V20h8V8.8L18.5 10l2-3.5-5-3a3.6 3.6 0 0 1-7 0z"/>',
    sofa: '<path d="M4 13.5a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3V18H4zM6.5 18v2M17.5 18v2M7 10.5V8.5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v2"/>',
    dots: '<circle cx="6" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="18" cy="12" r="1.4"/>',
    cash: '<rect x="2.5" y="6" width="19" height="12" rx="3"/><circle cx="12" cy="12" r="2.6"/><path d="M6 12h.01M18 12h.01"/>',
    card: '<rect x="2.5" y="5" width="19" height="14" rx="3.2"/><path d="M2.5 10h19M6.5 15h4"/>',
    bank: '<path d="M3 10 12 4l9 6M5 10v8M9.7 10v8M14.3 10v8M19 10v8M3 20.5h18"/>',
    brief: '<rect x="3" y="7" width="18" height="13" rx="3"/><path d="M9 7V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V7M3 13h18"/>',
    gold: '<path d="M5 18 3 13.5h18L19 18zM8 13.5 10 8h4l2 5.5"/>',
    gift: '<path d="M4 10.5h16V20H4zM3 7.5h18v3H3zM12 7.5V20M12 7.5C10 3.5 6 4.5 7.5 7.5M12 7.5c2-4 6-3 4.5 0"/>',
    tag: '<path d="M3.5 12.5V4.5h8l9 9-8 8z"/><circle cx="8" cy="9" r="1.2"/>',
    pct: '<path d="M6 18 18 6"/><circle cx="7.5" cy="7.5" r="2"/><circle cx="16.5" cy="16.5" r="2"/>',
    wallet: '<path d="M3 7.5A2.5 2.5 0 0 1 5.5 5H18v3.5M3 7.5V18a2 2 0 0 0 2 2h15V8.5H5.5A2.5 2.5 0 0 1 3 7.5z"/><circle cx="16.3" cy="14.3" r=".7"/>',
    bell: '<path d="M12 3.5a6 6 0 0 0-6 6c0 5-2 6-2 7h16c0-1-2-2-2-7a6 6 0 0 0-6-6zM10 19.5a2 2 0 0 0 4 0"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    chev: '<path d="M9 5l7 7-7 7"/>',
    x: '<path d="M6 6l12 12M18 6 6 18"/>',
    back: '<path d="M9 5h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-6-7z"/><path d="M13 9.5l4 5M17 9.5l-4 5"/>',
    gear: '<path d="M9.54 4.81L10.44 2.12L13.56 2.12L14.46 4.81L15.34 5.17L17.88 3.91L20.09 6.12L18.83 8.66L19.19 9.54L21.88 10.44L21.88 13.56L19.19 14.46L18.83 15.34L20.09 17.88L17.88 20.09L15.34 18.83L14.46 19.19L13.56 21.88L10.44 21.88L9.54 19.19L8.66 18.83L6.12 20.09L3.91 17.88L5.17 15.34L4.81 14.46L2.12 13.56L2.12 10.44L4.81 9.54L5.17 8.66L3.91 6.12L6.12 3.91L8.66 5.17z"/><circle cx="12" cy="12" r="3.2"/>',
    backup: '<path d="M12 4v11M7.5 10.5 12 15l4.5-4.5M5 19.5h14"/>',
    upload: '<path d="M12 15V4M7.5 8.5 12 4l4.5 4.5M5 19.5h14"/>',
    down: '<path d="M7 7l10 10M17 9v8H9"/>',
    up: '<path d="M17 7 7 17M9 7h8v8"/>',
    cal: '<rect x="3.5" y="5" width="17" height="15.5" rx="3.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
    swap: '<path d="M4 8h14l-3.5-3.5M20 16H6l3.5 3.5"/>',
    target: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.2"/><circle cx="12" cy="12" r=".8"/>',
    bars: '<path d="M5.5 20v-8M12 20V4M18.5 20v-5"/>',
    phone: '<rect x="7" y="2.5" width="10" height="19" rx="2.8"/><path d="M10.5 18.5h3"/>',
    diamond: '<path d="M6.5 4h11l3.5 5L12 20.5 3 9z"/><path d="M3 9h18M9.5 4 8 9l4 11.5L16 9l-1.5-5"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
    trash: '<path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12M10 11v5M14 11v5"/>',
    warn: '<circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5M12 16.4v.1"/>',
    hist: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    drop: '<path d="M12 3.5s6 6.2 6 10.5a6 6 0 0 1-12 0C6 9.7 12 3.5 12 3.5z"/>',
    flame: '<path d="M12 3c1 4 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3.5 2-4.5 0 2 1 2.5 1.5 2.5C10.5 8 11 5.5 12 3z"/>',
    wifi: '<path d="M3 9.5a14 14 0 0 1 18 0M6 13a9 9 0 0 1 12 0M9 16.5a4 4 0 0 1 6 0M12 20h.01"/>',
    shield: '<path d="M12 3l7 3v5c0 5-3.5 8-7 10-3.5-2-7-5-7-10V6z"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
    user: '<circle cx="12" cy="8" r="3.5"/><path d="M5 20c.8-3.6 3.8-5.5 7-5.5s6.2 1.9 7 5.5"/>',
    doc: '<path d="M6.5 3.5h7l4 4v13h-11z"/><path d="M13.5 3.5v4h4M9 12.5h6M9 16h6"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.6v.1"/>',
    repeat: '<path d="M4 11V9a3 3 0 0 1 3-3h12l-3-3M20 13v2a3 3 0 0 1-3 3H5l3 3"/>'
  };
  ui.IKONLAR = IC;
  ui.ikon = function (ad, boyut) {
    var s = boyut || 24;
    return '<svg viewBox="0 0 24 24" width="' + s + '" height="' + s + '" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + (IC[ad] || '') + '</svg>';
  };
  var ICF = { /* dolu (seçili) sekme simgeleri */
    cal: '<rect x="3" y="4.5" width="18" height="16.5" rx="4" fill="currentColor" stroke="none"/><path d="M8 3v4M16 3v4" stroke="currentColor"/><path d="M3 10h18" stroke="var(--cut)" stroke-width="1.6"/>',
    card: '<rect x="2" y="4.5" width="20" height="15" rx="3.6" fill="currentColor" stroke="none"/><path d="M2 10h20" stroke="var(--cut)" stroke-width="2.2"/><path d="M6.5 15h4" stroke="var(--cut)"/>',
    swap: '<circle cx="12" cy="12" r="10" fill="currentColor" stroke="none"/><path d="M7 9.5h9l-2-2M17 14.5H8l2 2" stroke="var(--cut)"/>',
    target: '<circle cx="12" cy="12" r="10" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="5.2" stroke="var(--cut)" stroke-width="1.8"/><circle cx="12" cy="12" r="1.3" fill="var(--cut)" stroke="none"/>',
    bars: '<rect x="3.5" y="11" width="4.6" height="9.5" rx="1.8" fill="currentColor" stroke="none"/><rect x="9.7" y="3.5" width="4.6" height="17" rx="1.8" fill="currentColor" stroke="none"/><rect x="15.9" y="14" width="4.6" height="6.5" rx="1.8" fill="currentColor" stroke="none"/>'
  };
  ui.ikonDolu = function (ad, boyut) {
    var s = boyut || 26;
    if (!ICF[ad]) return ui.ikon(ad, s);
    return '<svg viewBox="0 0 24 24" width="' + s + '" height="' + s + '" fill="none" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + ICF[ad] + '</svg>';
  };
  /* [data-ic] öğelerini simgeyle doldurur (PROTO açılış satırı) */
  ui.ikonlariDoldur = function (kok) {
    ui.$$('[data-ic]', kok || document).forEach(function (e) {
      if (e.firstChild) return;
      e.innerHTML = ui.ikon(e.getAttribute('data-ic'), e.classList.contains('sm') ? 18 : 24);
    });
  };
  /* kategori rozeti (PROTO icBadge). kat: {simge, renk} ya da kategori id'si */
  ui.rozet = function (kat, sinif) {
    sinif = sinif || '';
    if (typeof kat === 'string') {
      try { kat = GG.sabitler.kategori(GG.depo.durum(), kat); } catch (e) { kat = null; }
    }
    kat = kat || { simge: 'dots', renk: '#6E7681' };
    return '<span class="ic ' + sinif + '" style="--c:' + ui.esc(kat.renk) + '">' + ui.ikon(kat.simge, sinif.indexOf('sm') >= 0 ? 18 : 24) + '</span>';
  };

  /* ---------- sayan rakam (PROTO roll; kuruş tamsayı) ---------- */
  function bez(x1, y1, x2, y2) {
    return function (t) {
      if (t <= 0) return 0; if (t >= 1) return 1;
      var lo = 0, hi = 1, u = t;
      for (var i = 0; i < 24; i++) {
        var x = 3 * (1 - u) * (1 - u) * u * x1 + 3 * (1 - u) * u * u * x2 + u * u * u;
        if (Math.abs(x - t) < 1e-4) break;
        if (x < t) lo = u; else hi = u;
        u = (lo + hi) / 2;
      }
      return 3 * (1 - u) * (1 - u) * u * y1 + 3 * (1 - u) * u * u * y2 + u * u * u;
    };
  }
  var eIn = bez(0.16, 1, 0.3, 1);
  function sayacMetni(mod, v) {
    var P = GG.para;
    if (mod === 'tl') return P.tl(v);
    if (mod === 'k') return P.bicim(v);
    if ((mod === 'arti' || mod === 'eksi') && v === 0) return P.tl(0);   /* H-Ş16: sıfır işaretsiz */
    if (mod === 'arti') return '+' + P.tl(v, { isaret: 'yok' });
    if (mod === 'eksi') return '−' + P.tl(v, { isaret: 'yok' });
    return (v < 0 ? '−' : '') + String(Math.abs(v));
  }
  ui.sayacMetni = sayacMetni;
  /* mod: 'n' sayı, 'tl' / 'arti' / 'eksi' kuruş + TL, 'k' kuruş, TL eki yok (kahraman rakam) */
  ui.sayac = function (el, deger, sec) {
    if (!el) return;
    sec = sec || {};
    var mod = sec.mod || el.getAttribute('data-mode') || 'n';
    var para = mod !== 'n';
    var son = sayacMetni(mod, deger);
    el.dataset.fin = son;
    var bas = el._v == null ? 0 : el._v;
    cancelAnimationFrame(el._raf); clearTimeout(el._yedek);
    if (ui.hareketAz() || bas === deger || (el._mod && el._mod !== mod)) {
      el._v = deger; el._mod = mod; el.textContent = son; return;
    }
    el._mod = mod;
    var sure = sec.sure || (el._ilk ? 650 : 900);
    el._ilk = true;
    var t0 = performance.now();
    var bitir = function () { cancelAnimationFrame(el._raf); clearTimeout(el._yedek); el._v = deger; el.textContent = son; };
    var adim = function (simdi) {
      var p = Math.min(1, (simdi - t0) / sure);
      if (p >= 1) { bitir(); return; }
      var v = bas + (deger - bas) * eIn(p);
      /* ara kare: tamsayı (parada tam liraya yuvarlanır, kuruş titremesin) */
      var ara = para ? Math.round(v / 100) * 100 : Math.round(v);
      el._v = v;
      el.textContent = sayacMetni(mod, ara);
      el._raf = requestAnimationFrame(adim);
    };
    el._v = bas;
    el._raf = requestAnimationFrame(adim);
    /* rAF donarsa (gizli sekme) son değer yine yazılır */
    el._yedek = setTimeout(bitir, sure + 120);
  };
  /* sayacı animasyonsuz son değere getirir (ilk çizim, dönem değişimi) */
  ui.sayacSifirla = function (el) { if (el) { el._v = null; el._mod = null; el._ilk = false; } };

  /* ---------- DOM yaması (PROTO keyOf / patchNode / syncKids / morphHost) ---------- */
  var ANAHTARLAR = ['id', 'key', 'd', 't', 'i', 'k'];
  function anahtar(n) {
    if (n.nodeType !== 1) return null;
    for (var i = 0; i < ANAHTARLAR.length; i++) {
      var v = n.getAttribute('data-' + ANAHTARLAR[i]);
      if (v != null && v !== '') return ANAHTARLAR[i] + ':' + v;
    }
    return null;
  }
  function dugumYamala(a, b) {
    if (a.nodeType !== 1) { if (a.nodeValue !== b.nodeValue) a.nodeValue = b.nodeValue; return; }
    var i, at;
    for (i = a.attributes.length - 1; i >= 0; i--) { at = a.attributes[i]; if (!b.hasAttribute(at.name)) a.removeAttribute(at.name); }
    for (i = 0; i < b.attributes.length; i++) { at = b.attributes[i]; if (a.getAttribute(at.name) !== at.value) a.setAttribute(at.name, at.value); }
    cocuklariEsle(a, b);
  }
  function cocuklariEsle(a, b) {
    var keyed = new Map(), loose = [], li = 0, res = [];
    Array.prototype.forEach.call(a.childNodes, function (n) { var k = anahtar(n); if (k != null) keyed.set(k, n); else loose.push(n); });
    Array.prototype.slice.call(b.childNodes).forEach(function (nb) {
      var k = anahtar(nb), ex = null;
      if (k != null) { ex = keyed.get(k) || null; keyed.delete(k); } else ex = loose[li++] || null;
      if (ex && ex.nodeType === nb.nodeType && ex.nodeName === nb.nodeName) { dugumYamala(ex, nb); res.push(ex); } else res.push(nb);
    });
    var kalacak = new Set(res);
    Array.prototype.slice.call(a.childNodes).forEach(function (n) { if (!kalacak.has(n)) a.removeChild(n); });
    var cur = a.firstChild;
    res.forEach(function (n) { if (n === cur) cur = cur.nextSibling; else a.insertBefore(n, cur); });
  }
  ui.yamala = function (kap, html) {
    if (!kap) return;
    var t = document.createElement('template');
    t.innerHTML = html;
    cocuklariEsle(kap, t.content);
  };

  /* ---------- tema ve yazı boyu ---------- */
  var kok = document.documentElement;
  var temaSecim = 'sistem', mqKoyu = null, temaVT = null, temaZaman = null, bekleyenTema = null;
  function sistemTemasi() {
    try { return matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark'; } catch (e) { return 'dark'; }
  }
  function temaDegeri(t) { return t === 'acik' ? 'light' : (t === 'koyu' || t === 'yuksekKarsitlik') ? 'dark' : sistemTemasi(); }
  function temaYaz(d) {
    kok.setAttribute('data-theme', d);
    var m = document.querySelector('meta[name=theme-color]');
    if (m) m.setAttribute('content', d === 'light' ? '#F2F2F7' : '#000000');
    var b = document.getElementById('themeBtn');
    if (b) b.setAttribute('aria-label', d === 'dark' ? 'Açık temaya geç' : 'Koyu temaya geç');
    try { window.dispatchEvent(new CustomEvent('gg:tema', { detail: { tema: d } })); } catch (e) { /* yok */ }
  }
  ui.tema = {
    /* tema: 'sistem'|'koyu'|'acik'|'yuksekKarsitlik'; sec.koken: dairesel geçişin başladığı öğe (PROTO setTheme) */
    uygula: function (tema, sec) {
      temaSecim = tema || 'sistem';
      var d = temaDegeri(temaSecim);
      if (!mqKoyu) {
        try {
          mqKoyu = matchMedia('(prefers-color-scheme: light)');
          var dinle = function () { if (temaSecim === 'sistem') temaYaz(sistemTemasi()); };
          if (mqKoyu.addEventListener) mqKoyu.addEventListener('change', dinle); else mqKoyu.addListener(dinle);
        } catch (e) { /* yok */ }
      }
      var koken = sec && sec.koken;
      if (!koken || kok.getAttribute('data-theme') === d) { temaYaz(d); return; }
      bekleyenTema = d;
      if (temaVT) { try { temaVT.skipTransition(); } catch (e) { /* yok */ } }
      var ran = false;
      var uygula = function () { if (ran) return; ran = true; temaYaz(bekleyenTema); };
      if (!document.startViewTransition || ui.hareketAz()) {
        kok.classList.add('theming'); uygula();
        setTimeout(function () { kok.classList.remove('theming'); }, 450);
        return;
      }
      var r = koken.getBoundingClientRect();
      var x = r.left + r.width / 2, y = r.top + r.height / 2;
      var rad = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
      kok.classList.add('vt-theme');
      clearTimeout(temaZaman);
      var vt = document.startViewTransition(uygula);
      temaVT = vt;
      temaZaman = setTimeout(uygula, 600);
      vt.ready.then(function () {
        kok.animate({ clipPath: ['circle(0px at ' + x + 'px ' + y + 'px)', 'circle(' + rad + 'px at ' + x + 'px ' + y + 'px)'] },
          { duration: 450, easing: 'cubic-bezier(.2,.8,.2,1)', pseudoElement: '::view-transition-new(root)' });
      }).catch(function () {});
      if (vt.updateCallbackDone) vt.updateCallbackDone.catch(function () {});
      vt.finished.finally(function () { uygula(); if (temaVT === vt) { temaVT = null; kok.classList.remove('vt-theme'); } });
    },
    secim: function () { return temaSecim; },
    gorunen: function () { return bekleyenTema && temaVT ? bekleyenTema : kok.getAttribute('data-theme'); }
  };
  var BOY = { normal: 'normal', buyuk: 'large', cokBuyuk: 'xl' };
  ui.yaziBoyu = {
    uygula: function (boyut) {
      var d = BOY[boyut] || 'normal';
      if (kok.getAttribute('data-size') === d) return;
      kok.setAttribute('data-size', d);
      requestAnimationFrame(function () { if (ui.sigdirHepsi) ui.sigdirHepsi(); if (ui.fabDenetle) ui.fabDenetle(); });
    }
  };
})();
