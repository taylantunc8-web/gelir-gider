/* Gelir Gider Takip - ekran kayıt düzeni (ARAYÜZ-1): GG.ekran. Sekmeler (PROTO go/applyTab/updateNav/onScroll),
   kirli işaretleme ve çizim zamanlaması (MIMARI F.3, F.4), gün değişimi. */
(function () {
  'use strict';
  var GG = (window.GG = window.GG || {});
  var ui = GG.ui;
  var $ = ui.$, $$ = ui.$$;
  var byId = function (id) { return document.getElementById(id); };

  var TABLAR = [
    { l: 'Bu Ay', i: 'cal', t: 'Bu Ay' },
    { l: 'Kartlar', i: 'card', t: 'Kartlar' },
    { l: 'Borç', i: 'swap', t: 'Borç - Alacak' },
    { l: 'Birikim', i: 'target', t: 'Birikim' },
    { l: 'Grafik', i: 'bars', t: 'Grafikler' }
  ];
  var ekranlar = {};          // ad → tanım
  var sekmeAd = [];           // sekme no → ad
  var kirli = {};             // ad → true
  var cur = 0, lastY = 0, basladi = false, bugun = null, sonNeden = null, planli = false;

  function ekranKoku(e) { return e && e.kok ? (typeof e.kok === 'string' ? $(e.kok) : e.kok) : null; }
  function sekmeKoku(i) { var ad = sekmeAd[i]; return (ad && ekranKoku(ekranlar[ad])) || byId('s' + i); }

  function model() {
    var durum = GG.depo.durum();
    return { durum: durum, bugun: bugun || GG.tarih.cihazBugun(), ayarlar: durum.ayarlar };
  }

  function guvenli(fn, ad) {
    try { return fn(); } catch (e) {
      if (window.console) console.error('Gelir Gider: ' + ad + ' çiziminde sorun', e);
      return undefined;
    }
  }
  function ekranCiz(ad, neden) {
    var e = ekranlar[ad]; if (!e || !e.ciz) { kirli[ad] = false; return; }
    kirli[ad] = false;
    var m = model();
    guvenli(function () { e.ciz(m, neden || { ilk: false, degisenTipler: [] }); }, ad);
  }
  function baslikYaz() {
    var ad = sekmeAd[cur], e = ekranlar[ad], t = TABLAR[cur].t;
    if (e && e.baslik) t = typeof e.baslik === 'function' ? guvenli(function () { return e.baslik(model()); }, ad) || t : e.baslik;
    byId('navTitle').textContent = t;
  }
  function cizimYap() {
    if (!planli) return;
    planli = false;
    var neden = sonNeden || { ilk: false, degisenTipler: [] };
    sonNeden = null;
    var ad = sekmeAd[cur];
    if (ad && kirli[ad]) ekranCiz(ad, neden);
    Object.keys(ekranlar).forEach(function (k) {
      var e = ekranlar[k];
      if (e.sekme == null && kirli[k] && e.ciz) ekranCiz(k, neden);   // sekmesiz ekranlar (kendi açıksa çizer)
    });
    guvenli(function () { ui.panel.yenile(); }, 'panel');
    baslikYaz();
    fabPlanla();
  }
  /* bütün ekranlar kirli; görünen sekme ve açık panel bir sonraki karede çizilir (rAF donarsa zamanlayıcı yedek) */
  function kirlet(neden) {
    Object.keys(ekranlar).forEach(function (k) { kirli[k] = true; });
    if (neden) {
      if (!sonNeden) sonNeden = { ilk: false, degisenTipler: [] };
      (neden.degisenTipler || []).forEach(function (t) { if (sonNeden.degisenTipler.indexOf(t) < 0) sonNeden.degisenTipler.push(t); });
    }
    if (!basladi || planli) return;
    planli = true;
    requestAnimationFrame(cizimYap);
    setTimeout(cizimYap, 120);
  }

  /* ---------- FAB çakışması (son kabul): FAB hiçbir düğmeyi örtmez ---------- */
  var fabT = null;
  function kesisir(a, b) { return !(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top); }
  function fabDenetle() {
    var fb = byId('fab'); if (!fb) return;
    fb.classList.toggle('kucuk', false); fb.classList.toggle('ortu', false);
    if (cur !== 0 || fb.classList.contains('hide')) return;
    var sc = sekmeKoku(0); if (!sc) return;
    var fr = fb.getBoundingClientRect();
    var altta = $$('button, a[href], input, select', sc).filter(function (e) {
      if (e.offsetParent === null) return false;
      var r = e.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && kesisir(r, fr);
    });
    if (!altta.length) return;
    fb.classList.toggle('kucuk', true);
    fr = fb.getBoundingClientRect();
    if (altta.some(function (e) { return kesisir(e.getBoundingClientRect(), fr); })) fb.classList.toggle('ortu', true);
  }
  function fabPlanla() { clearTimeout(fabT); fabT = setTimeout(fabDenetle, 160); }
  ui.fabDenetle = fabPlanla;
  window.addEventListener('resize', fabPlanla);

  /* ---------- sekmeler ---------- */
  function onScroll() {
    var sc = sekmeKoku(cur); if (!sc) return;
    var y = sc.scrollTop, nv = byId('nav'), fb = byId('fab');
    if (cur !== 0 || y < 80 || y < lastY - 6) fb.classList.toggle('hide', cur !== 0);
    else if (y > lastY + 6) fb.classList.add('hide');
    if (Math.abs(y - lastY) > 6) lastY = y;
    nv.classList.toggle('scrolled', y > 6);
    nv.classList.toggle('titled', y > 46);
    fabPlanla();
  }
  function sekmeUygula(i, yon) {
    var sc = sekmeKoku(i);
    $$('.screen').forEach(function (s) { s.classList.toggle('active', s === sc); });
    cur = i; lastY = 0;
    var ad = sekmeAd[i];
    if (ad && kirli[ad]) ekranCiz(ad, { ilk: false, degisenTipler: [] });
    if (sc) sc.scrollTop = 0;
    baslikYaz(); onScroll();
    byId('fab').classList.toggle('hide', i !== 0);
    ui.sigdirHepsi();
    ui.girisAnimasyonu(sc, yon);
    var e = ekranlar[ad];
    if (e && e.girdi) guvenli(function () { e.girdi(yon); }, ad);
  }
  function git(hedef, btn) {
    var i = typeof hedef === 'number' ? hedef : -1;
    if (i < 0) {
      var e = ekranlar[hedef];
      if (e && e.sekme != null) i = e.sekme;
      else if (e && e.eylemler && e.eylemler.ac) { e.eylemler.ac({}); return; }
      else return;
    }
    var tabbar = byId('tabbar');
    var tb = btn || $$('.tab', tabbar)[i];
    if (btn) {
      ui.titret();
      var ic2 = $('.tab-ic', btn);
      if (ic2 && ic2.animate && !ui.hareketAz()) {
        if (ic2._a) ic2._a.cancel();
        ic2._a = ic2.animate([{ transform: 'scale(1) rotate(0)' }, { transform: 'scale(.85) rotate(-6deg)', offset: 0.25 }, { transform: 'scale(1.12) rotate(4deg)', offset: 0.62 }, { transform: 'scale(1) rotate(0)' }], { duration: 380, easing: 'cubic-bezier(.2,.8,.2,1)' });
      }
    }
    if (i === cur) return;
    var yon = i > cur ? 1 : -1;
    $$('.tab', tabbar).forEach(function (b, j) { if (j === i) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
    tabbar.style.setProperty('--i', i);
    var pi = $('.pill i', tabbar);
    if (pi && pi.animate && !ui.hareketAz()) {
      if (pi._a) pi._a.cancel();
      pi._a = pi.animate([{ transform: 'scaleX(1)' }, { transform: 'scaleX(1.2) scaleY(.94)', offset: 0.3 }, { transform: 'scaleX(1)' }], { duration: 520, easing: 'cubic-bezier(.2,.8,.2,1)' });
    }
    if (ui.panel.acik()) ui.panel.kapat();
    sekmeUygula(i, yon);
    void tb;
  }
  function sekmeleriKur() {
    var tabbar = byId('tabbar');
    if ($('.tab', tabbar)) return;
    tabbar.insertAdjacentHTML('beforeend', TABLAR.map(function (t, i) {
      return '<button type="button" class="tab" data-i="' + i + '"' + (i === 0 ? ' aria-current="page"' : '') + '><span class="tab-ic"><span class="o">' + ui.ikon(t.i, 26) + '</span><span class="f">' + ui.ikonDolu(t.i, 26) + '</span></span><span class="lb">' + t.l + '</span></button>';
    }).join(''));
    $$('.tab', tabbar).forEach(function (b) { b.addEventListener('click', function () { git(+b.getAttribute('data-i'), b); }); });
    $$('.screen').forEach(function (s) { s.addEventListener('scroll', onScroll, { passive: true }); });
  }

  /* ---------- gün değişimi (F.4-3) ---------- */
  function gunDenetle() {
    var b = GG.tarih.cihazBugun();
    if (b === bugun) return;
    bugun = b;
    try { window.dispatchEvent(new CustomEvent('gg:gun-degisti', { detail: { bugun: b } })); } catch (e) { /* yok */ }
    kirlet({ degisenTipler: [] });
  }

  GG.ekran = {
    kaydet: function (ad, tanim) {
      ekranlar[ad] = tanim || {};
      if (tanim && tanim.sekme != null) sekmeAd[tanim.sekme] = ad;
      kirli[ad] = true;
      if (basladi && tanim && tanim.kur) {
        guvenli(function () { tanim.kur(ekranKoku(tanim)); }, ad);
        ui.ikonlariDoldur(ekranKoku(tanim) || document);
      }
    },
    git: function (ad) { git(ad); },
    eylem: function (ad, eylemAdi, p) {
      var e = ekranlar[ad];
      var f = e && e.eylemler && e.eylemler[eylemAdi];
      if (!f) {
        if (window.console) console.warn('Gelir Gider: eylem yok: ' + ad + '.' + eylemAdi);
        return undefined;
      }
      return f(p || {});
    },
    eylemVarMi: function (ad, eylemAdi) { var e = ekranlar[ad]; return !!(e && e.eylemler && e.eylemler[eylemAdi]); },
    model: model,
    /* D9: önizleme ve yazma her çağrıda cihazın o anki gününü kullanır; gün değiştiyse ekranlar da yenilenir */
    bugun: function () {
      var b = GG.tarih.cihazBugun();
      if (basladi && bugun && b !== bugun) setTimeout(gunDenetle, 0);
      return b;
    },
    gorunen: function () { return sekmeAd[cur] || null; },
    kirlet: function () { kirlet({ degisenTipler: [] }); },
    baslat: function () {
      if (basladi) return;
      bugun = GG.tarih.cihazBugun();
      sekmeleriKur();
      Object.keys(ekranlar).forEach(function (ad) {
        var e = ekranlar[ad];
        if (e.kur) guvenli(function () { e.kur(ekranKoku(e)); }, ad);
      });
      ui.ikonlariDoldur(document);
      basladi = true;
      GG.depo.abone(function (olay) {
        if (!olay || olay.tur === 'silindi') return;
        if (olay.tur === 'kapandi') { try { window.dispatchEvent(new CustomEvent('gg:depo-kapandi')); } catch (e) { /* yok */ } return; }
        kirlet({ degisenTipler: olay.degisenTipler || [] });
      });
      /* ilk çizim: görünen sekme */
      var ad = sekmeAd[0];
      if (ad) ekranCiz(ad, { ilk: true, degisenTipler: [] });
      baslikYaz();
      var s0 = sekmeKoku(0);
      ui.girisAnimasyonu(s0, 1);
      ui.sigdirHepsi();
      fabPlanla();
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { ui.sigdirHepsi(); fabPlanla(); });
      setInterval(gunDenetle, 60000);
      document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') gunDenetle(); });
    }
  };
})();
