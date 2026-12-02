/* Gelir Gider Takip - açılır pencereler (ARAYÜZ-1): panel (sheet), uyarı/eylem sayfası, bağlam menüsü,
   toast + geri al, tutar sor, dosya paylaş, geri tuşu (geçmiş). PROTO openSheet/closeSheet/askPop/showCtx/toast. */
(function () {
  'use strict';
  var GG = (window.GG = window.GG || {});
  var ui = (GG.ui = GG.ui || {});
  var $ = ui.$, $$ = ui.$$;
  var byId = function (id) { return document.getElementById(id); };
  var RM = function () { return ui.hareketAz(); };
  var phone = function () { return byId('phone') || document.body; };

  /* ---------- arka plan (inert) ---------- */
  function introAcik() { var i = byId('intro'); return !!(i && !i.hidden); }
  function arkaPlan(kapali) {
    var ia = introAcik();
    ['screens', 'nav', 'tabbar', 'fab', 'surumSeridi', 'bilgiSeridi'].forEach(function (id) {
      var e = byId(id); if (e) e.inert = kapali || ia;
    });
    if (ia) {
      var it = byId('intro');
      it.inert = kapali;
      /* üstte panel/uyarı açıkken tanıtım modal sayılmasın; ekran okuyucu paneli görsün */
      if (kapali) it.removeAttribute('aria-modal'); else it.setAttribute('aria-modal', 'true');
    }
  }
  ui.arkaPlan = arkaPlan;

  /* ---------- geçmiş: Android / tarayıcı geri tuşu üstteki pencereyi kapatır (PROTO hpush/hdrop) ---------- */
  var nobet = false, popYoksay = false;
  var pop = { acik: false, tur: null, dugmeler: [], onceki: null, alt: null, coz: null };
  var ctx = { acik: false, satir: null, coz: null };
  var acikOv = null;
  function hpush() { if (nobet) return; try { history.pushState({ gg: 1 }, ''); nobet = true; } catch (e) { /* yok */ } }
  function hdrop() {
    setTimeout(function () {
      if (nobet && !pop.acik && !ctx.acik && !acikOv) {
        nobet = false; popYoksay = true;
        try { history.back(); } catch (e) { popYoksay = false; }
      }
    }, 0);
  }
  window.addEventListener('popstate', function () {
    if (popYoksay) { popYoksay = false; return; }
    nobet = false;
    if (pop.acik) popKapat(null);
    else if (ctx.acik) baglamKapat(null);
    else if (acikOv) panelKapat();
    if (pop.acik || ctx.acik || acikOv) hpush();
  });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    if (pop.acik) { popKapat(null); return; }
    if (ctx.acik) { baglamKapat(null); return; }
    if (acikOv) panelKapat();
  });

  /* ---------- panel (sheet) ---------- */
  function secimYolu(el) {
    if (!el || el === document.body || !el.getAttribute) return null;
    if (el.id) return '#' + el.id;
    var q = '';
    ['data-open', 'data-t', 'data-id', 'data-key', 'data-act', 'data-a', 'data-d', 'data-i'].forEach(function (k) {
      if (el.hasAttribute(k)) q += '[' + k + '="' + String(el.getAttribute(k)).replace(/"/g, '\\"') + '"]';
    });
    return q ? el.localName + q : null;
  }
  function odakGeriVer(ov) {
    var f = ov._son;
    if (f === document.body || (f && f.closest && f.closest('.ov'))) f = null;
    if (!f || !f.isConnected) { try { f = ov._sec ? document.querySelector(ov._sec) : null; } catch (e) { f = null; } }
    if (!f || f.inert || (f.closest && f.closest('[inert]'))) f = introAcik() ? $('#intro button') : byId('fab');
    if (f && f.focus && f.offsetParent !== null) f.focus({ preventScroll: true });
  }
  function odakTuzagi(kap, e) {
    if (e.key !== 'Tab') return;
    var f = $$('button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),a[href],[tabindex]:not([tabindex="-1"])', kap)
      .filter(function (b) { return b.offsetParent !== null; });
    if (!f.length) return;
    var a = f[0], z = f[f.length - 1];
    if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); }
    else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
  }
  function panelBagla(ov) {
    var sh = $('.sheet', ov), head = $('.sh-head', ov);
    $$('[data-close]', ov).forEach(function (b) {
      b.addEventListener('click', function () {
        if (ov !== acikOv) return;
        if (b.classList.contains('scrim') && performance.now() - ov._at < 260) return;
        panelKapat();
      });
    });
    var y0 = null, dy = 0, t0 = 0, base = 0;
    head.addEventListener('pointerdown', function (e) {
      if (ov !== acikOv || e.target.closest('button')) return;
      var m; try { m = new DOMMatrix(getComputedStyle(sh).transform); } catch (x) { m = { m42: 0 }; }
      base = Math.max(0, m.m42 || 0); y0 = e.clientY; dy = base; t0 = performance.now();
      sh.style.transition = 'none'; sh.style.transform = 'translateY(' + base + 'px)';
      try { head.setPointerCapture(e.pointerId); } catch (x) { /* yok */ }
    });
    head.addEventListener('pointermove', function (e) {
      if (y0 == null) return;
      dy = Math.max(0, base + e.clientY - y0);
      sh.style.transform = 'translateY(' + dy + 'px)';
      $('.scrim', ov).style.opacity = Math.max(0, 1 - dy / 500);
    });
    var son = function () {
      if (y0 == null) return;
      var v = (dy - base) / Math.max(1, performance.now() - t0); y0 = null;
      sh.style.transition = ''; $('.scrim', ov).style.opacity = '';
      if (dy > 110 || v > 0.6) { if (!panelKapat()) sh.style.transform = ''; } else sh.style.transform = '';
    };
    head.addEventListener('pointerup', son);
    head.addEventListener('pointercancel', son);
    ov.addEventListener('keydown', function (e) { odakTuzagi(sh, e); });
  }
  function panelAc(ov, sec) {
    sec = sec || {};
    if (pop.acik || ctx.acik) return false;
    if (acikOv && acikOv !== ov) {
      /* tek panel kuralı: önce açık olan kapanır (koruması varsa sorar) */
      if (!panelKapat()) return false;
      setTimeout(function () { panelAc(ov, sec); }, RM() ? 0 : 270);
      return true;
    }
    if (acikOv === ov) { ov._koruma = sec.koruma || null; ov._yenile = sec.yenile || null; ov._kapaninca = sec.kapaninca || null; return true; }
    ui.geriAlGecersiz();
    clearTimeout(ov._t);
    ov._son = document.activeElement; ov._sec = secimYolu(ov._son); ov._at = performance.now();
    ov._koruma = sec.koruma || null; ov._yenile = sec.yenile || null; ov._kapaninca = sec.kapaninca || null;
    acikOv = ov; hpush();
    var sh = $('.sheet', ov); sh.style.transition = ''; sh.style.transform = '';
    ov.classList.remove('closing'); ov.classList.add('show'); ov.inert = false;
    void ov.offsetWidth; ov.classList.add('open');
    arkaPlan(true);
    setTimeout(function () {
      if (acikOv !== ov) return;
      var f = sec.odak || $('.txtbtn', ov);
      if (f && f.focus) f.focus({ preventScroll: true });
    }, 60);
    return true;
  }
  function panelKapat(sec) {
    var ov = acikOv; if (!ov) return false;
    if (ov._koruma && !(sec && sec.zorla) && ov._koruma()) return false;
    acikOv = null;
    var sh = $('.sheet', ov); sh.style.transition = ''; sh.style.transform = '';
    $('.scrim', ov).style.opacity = '';
    ov.classList.add('closing'); ov.classList.remove('open');
    arkaPlan(false);
    ov._t = setTimeout(function () { ov.classList.remove('show', 'closing'); }, RM() ? 0 : 240);
    odakGeriVer(ov);
    hdrop();
    var k = ov._kapaninca; ov._kapaninca = null; ov._yenile = null;
    if (k) { try { k(); } catch (e) { setTimeout(function () { throw e; }); } }
    return true;
  }
  ui.panel = {
    olustur: function (o) {
      var id = o.id;
      var ov = document.createElement('div');
      ov.className = 'ov'; ov.id = id;
      ov.innerHTML = '<div class="scrim" data-close></div>' +
        '<section class="sheet" role="dialog" aria-modal="true" aria-labelledby="' + id + '-b">' +
        '<div class="sh-head glass"><span class="grab"></span><div class="sh-bar"><h2 id="' + id + '-b">' + ui.esc(o.baslik || '') + '</h2>' +
        '<button class="txtbtn press" type="button" data-close>' + ui.esc(o.kapatEtiketi || 'Kapat') + '</button></div></div>' +
        '<div class="sh-body"></div>' +
        '<div class="sh-foot"' + (o.altDugme ? '' : ' hidden') + '><button class="btn press" type="button">' + ui.esc(o.altDugme || '') + '</button></div>' +
        '</section>';
      var ust = byId('katmanlar') || phone();
      ust.appendChild(ov);
      panelBagla(ov);
      return { kok: ov, govde: $('.sh-body', ov), alt: $('.sh-foot', ov), baslikEl: $('h2', ov), altDugmeEl: $('.sh-foot .btn', ov), kapatEl: $('.txtbtn', ov) };
    },
    ac: panelAc,
    kapat: panelKapat,
    acik: function () { return acikOv; },
    /* veri değişince açık panel yeniden çizilsin (GG.ekran çağırır) */
    yenile: function () { if (acikOv && acikOv._yenile) acikOv._yenile(); }
  };

  /* ---------- uyarı ve eylem sayfası (PROTO askPop) ---------- */
  var STIL = { varsayilan: '', birincil: 'p', yikici: 'd', iptal: 'c' };
  function popKapat(i) {
    if (!pop.acik) return;
    var b = i != null ? pop.dugmeler[i] : null;
    pop.acik = false;
    var ov = byId('ovPop');
    ov.classList.add('closing'); ov.classList.remove('open');
    ov._t = setTimeout(function () { ov.classList.remove('show', 'closing'); }, RM() ? 0 : 200);
    arkaPlan(!!acikOv);
    if (pop.alt) pop.alt.inert = false;
    var pv = pop.onceki;
    if (pv && pv.isConnected && pv.focus && !pv.inert && !(pv.closest && pv.closest('[inert]'))) pv.focus({ preventScroll: true });
    var coz = pop.coz; pop.coz = null;
    var deger = (b && b.stil !== 'iptal') ? i : null;
    if (coz) setTimeout(function () { coz(deger); }, 0);
    hdrop();
  }
  ui.sorAcik = function () { return pop.acik; };
  /* o: { tur: 'uyari'|'eylem', baslik, mesaj?, dugmeler: [{etiket, stil}], alan?: {yerTutucu, etiket, gecerli(metin), dugme} }
     → Promise<index|null>. null = Vazgeç (iptal stili), Escape, dışarı dokunma (yalnız eylem sayfasında). */
  ui.sor = function (o) {
    return new Promise(function (coz) {
      if (pop.acik) { coz(null); return; }
      var ov = byId('ovPop'), box = byId('popBox');
      hpush();
      pop.acik = true; pop.tur = o.tur === 'uyari' ? 'uyari' : 'eylem'; pop.dugmeler = o.dugmeler; pop.onceki = document.activeElement; pop.alt = acikOv; pop.coz = coz;
      clearTimeout(ov._t);
      ov.className = 'ov pop ' + (pop.tur === 'uyari' ? 'is-alert' : 'is-sheetk');
      box.setAttribute('role', pop.tur === 'uyari' ? 'alertdialog' : 'dialog');
      box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-labelledby', 'popT');
      if (o.mesaj) box.setAttribute('aria-describedby', 'popM'); else box.removeAttribute('aria-describedby');
      var alan = o.alan ? '<input class="popin" id="popIn" type="text" autocomplete="off" autocapitalize="characters" aria-label="' + ui.esc(o.alan.etiket || o.alan.yerTutucu || '') + '" placeholder="' + ui.esc(o.alan.yerTutucu || '') + '">' : '';
      box.innerHTML = '<div class="ahead"><b id="popT">' + ui.esc(o.baslik) + '</b>' + (o.mesaj ? '<span id="popM">' + ui.esc(o.mesaj) + '</span>' : '') + '</div>' + alan +
        o.dugmeler.map(function (b, i) {
          var pasif = o.alan && o.alan.dugme === i;
          return '<button type="button" class="apill press ' + (STIL[b.stil] || '') + '" data-i="' + i + '"' + (pasif ? ' disabled' : '') + '>' + ui.esc(b.etiket) + '</button>';
        }).join('');
      if (o.alan) {
        var inp = byId('popIn');
        inp.addEventListener('input', function () {
          var b = $('.apill[data-i="' + o.alan.dugme + '"]', box);
          if (b) b.disabled = !o.alan.gecerli(inp.value);
        });
      }
      arkaPlan(true); if (acikOv) acikOv.inert = true;
      ov.classList.add('show'); void ov.offsetWidth; ov.classList.add('open');
      var ci = -1, fi = -1;
      o.dugmeler.forEach(function (b, i) { if (ci < 0 && b.stil === 'iptal') ci = i; if (fi < 0 && b.stil !== 'yikici') fi = i; });
      setTimeout(function () {
        var b = o.alan ? byId('popIn') : $$('.apill', box)[Math.max(0, ci >= 0 ? ci : fi)];
        if (b) b.focus({ preventScroll: true });
      }, 50);
    });
  };
  function popBagla() {
    var box = byId('popBox');
    box.addEventListener('click', function (e) { var b = e.target.closest('.apill'); if (b && !b.disabled) popKapat(+b.getAttribute('data-i')); });
    byId('popScrim').addEventListener('click', function () { if (pop.acik && pop.tur === 'eylem') popKapat(null); });
    byId('ovPop').addEventListener('keydown', function (e) {
      odakTuzagi(box, e);
      /* Enter yıkıcı düğmeyi çalıştırmaz */
      if (e.key === 'Enter' && e.target.id === 'popIn') e.preventDefault();
    });
  }

  /* ---------- bağlam menüsü (PROTO showCtx) ---------- */
  function baglamKapat(anahtar) {
    if (!ctx.acik) return;
    ctx.acik = false;
    var ov = byId('ovCtx'); ov.classList.remove('open');
    ov._t = setTimeout(function () { ov.classList.remove('show'); }, RM() ? 0 : 200);
    arkaPlan(!!acikOv);
    var f = ctx.satir && ($('[data-open]', ctx.satir) || ctx.satir);
    if (f && f.isConnected && f.focus) f.focus({ preventScroll: true });
    var coz = ctx.coz; ctx.coz = null;
    if (coz) setTimeout(function () { coz(anahtar); }, 0);
    hdrop();
  }
  ui.baglam = {
    ac: function (satir, ogeler) {
      return new Promise(function (coz) {
        if (acikOv || pop.acik || ctx.acik) { coz(null); return; }
        ui.titret(); ctx.acik = true; ctx.satir = satir; ctx.coz = coz; hpush();
        var ph = phone().getBoundingClientRect(), r = satir.getBoundingClientRect();
        var ov = byId('ovCtx'), lift = byId('ctxLift'), menu = byId('ctxMenu');
        clearTimeout(ov._t);
        lift.innerHTML = '';
        var cl = satir.cloneNode(true);
        cl.removeAttribute('data-id'); cl.removeAttribute('data-key'); cl.removeAttribute('id');
        cl.classList.remove('sw-on', 'stg-on', 'paid');
        $$('[tabindex]', cl).forEach(function (n) { n.removeAttribute('tabindex'); });
        $$('[id]', cl).forEach(function (n) { n.removeAttribute('id'); });
        var rc = $('.rc', cl); if (rc) rc.style.transform = '';
        cl.inert = true; lift.appendChild(cl);
        lift.style.top = (r.top - ph.top) + 'px';
        var normal = ogeler.filter(function (o) { return !o.yikici; }), yik = ogeler.filter(function (o) { return o.yikici; });
        var oge = function (o) {
          return '<button type="button" class="mitem press' + (o.yikici ? ' d' : '') + '" role="menuitem" data-c="' + ui.esc(o.anahtar) + '"><span style="width:24px;display:grid;place-items:center">' + ui.ikon(o.ikon || 'dots', 20) + '</span>' + ui.esc(o.etiket) + '</button>';
        };
        menu.innerHTML = normal.map(oge).join('') + (yik.length && normal.length ? '<div class="msep"></div>' : '') + yik.map(oge).join('');
        ov.classList.add('show');
        var mh = menu.offsetHeight, top = r.bottom - ph.top + 10;
        if (top + mh > ph.height - 16) top = Math.max(70, r.top - ph.top - mh - 10);
        menu.style.top = top + 'px';
        void ov.offsetWidth; ov.classList.add('open');
        arkaPlan(true);
        setTimeout(function () { var f = $('.mitem', menu); if (f) f.focus({ preventScroll: true }); }, 50);
      });
    },
    kapat: function () { baglamKapat(null); }
  };
  function baglamBagla() {
    byId('ctxScrim').addEventListener('click', function () { baglamKapat(null); });
    byId('ctxMenu').addEventListener('click', function (e) { var b = e.target.closest('[data-c]'); if (b) baglamKapat(b.getAttribute('data-c')); });
    byId('ovCtx').addEventListener('keydown', function (e) {
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') { odakTuzagi(byId('ctxMenu'), e); return; }
      var ms = $$('.mitem', byId('ctxMenu')), i = ms.indexOf(document.activeElement);
      e.preventDefault();
      var j = e.key === 'ArrowDown' ? (i + 1) % ms.length : (i - 1 + ms.length) % ms.length;
      if (ms[j]) ms[j].focus();
    });
  }

  /* ---------- toast + geri al (PROTO toast / killUndo) ---------- */
  var toastT = null, toastFn = null, geriAlVar = false;
  function geriAlSuresi() {
    try { var s = GG.depo.durum().ayarlar.geriAlSuresi; return s === 20 || s === 30 ? s : 10; } catch (e) { return 10; }
  }
  function toastGizle() { byId('toast').classList.remove('show', 'paused'); phone().classList.remove('toast-acik'); }
  /* sec: { geriAl?: fn, sureSn?, dugme?: 'Göster', eylem?: fn } */
  ui.toast = function (mesaj, sec) {
    sec = sec || {};
    var t = byId('toast'); if (!t) return;
    clearTimeout(toastT);
    byId('toastMsg').textContent = mesaj;
    var fn = sec.geriAl || sec.eylem || null;
    toastFn = fn; geriAlVar = !!sec.geriAl;
    var btn = byId('toastUndo');
    btn.textContent = sec.geriAl ? 'Geri al' : (sec.dugme || 'Geri al');
    btn.style.display = fn ? '' : 'none';
    t.classList.remove('show', 'paused'); void t.offsetWidth;
    /* KABUL YÜKSEK-1: toast altta. Panel açıksa panelin alt düğmesinin üstünde, değilse sekme çubuğunun
       üstünde durur ve FAB'ı yukarı iter; hiçbir düğmenin üstüne binmez */
    var ph = phone();
    var tanitimda = (function () { var i = byId('intro'); return !!(i && !i.hidden); })();
    t.classList.toggle('ustte', false);
    if (acikOv) {
      var phr = ph.getBoundingClientRect(), foot = $('.sh-foot', acikOv);
      var ust = (foot && !foot.hidden && foot.offsetParent !== null) ? foot.getBoundingClientRect().top : null;
      t.style.bottom = (ust != null ? Math.max(16, phr.bottom - ust + 8) : 16) + 'px';
      ph.classList.remove('toast-acik');
    } else if (tanitimda) {
      /* son kabul: tanıtım açıkken toast tanıtımın üstünde ve tepesinde durur; alttaki tanıtım düğmelerini örtmez */
      t.style.bottom = '';
      t.classList.toggle('ustte', true);
      ph.classList.remove('toast-acik');
    } else {
      t.style.bottom = '';
    }
    var sure = sec.sureSn || geriAlSuresi();
    var bar = $('.tbar', t); bar.style.display = sec.geriAl ? '' : 'none'; bar.style.animationDuration = sure + 's';
    t.classList.add('show');
    if (!acikOv && !tanitimda) { ph.style.setProperty('--toast-h', t.offsetHeight + 'px'); ph.classList.add('toast-acik'); }
    toastT = setTimeout(toastGizle, sec.geriAl ? sure * 1000 : (fn ? 5000 : 2400));
  };
  ui.geriAlGecersiz = function () { if (toastFn) { toastFn = null; geriAlVar = false; clearTimeout(toastT); toastGizle(); } };
  function toastBagla() {
    var t = byId('toast');
    byId('toastUndo').addEventListener('click', function () {
      if (!toastFn) return;
      var f = toastFn; toastFn = null; toastGizle(); ui.titret(); f();
    });
    var tut = function () { if (toastFn) { clearTimeout(toastT); t.classList.add('paused'); } };
    var birak = function () { if (toastFn) { t.classList.remove('paused'); clearTimeout(toastT); toastT = setTimeout(toastGizle, 3000); } };
    t.addEventListener('pointerenter', tut); t.addEventListener('pointerdown', tut); t.addEventListener('focusin', tut);
    t.addEventListener('pointerleave', birak); t.addEventListener('focusout', birak);
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') { toastFn = null; toastGizle(); } });
  }
  ui.cakismaUyarisi = function () {
    return ui.sor({ tur: 'uyari', baslik: 'Bu işlem artık geri alınamaz', mesaj: 'Kayıt sonradan değişti. Elle düzeltebilirsiniz.', dugmeler: [{ etiket: 'Tamam', stil: 'iptal' }] });
  };
  /* geri al sonucu: "Geri alındı" ya da (başka dönemse) "Geri alındı · Göster"; çakışmada Alert #19 */
  ui.geriAlSonucu = function (r) {
    if (!r || !r.tamam) { ui.cakismaUyarisi(); return; }
    var odak = r.ozet && r.ozet.odak, gd = null;
    try { gd = GG.ekran.eylem('buAy', 'gorunenDonem'); } catch (e) { gd = null; }
    if (odak && odak.donem && gd && odak.donem !== gd) {
      ui.toast('Geri alındı', { dugme: 'Göster', eylem: function () { GG.ekran.git('buAy'); GG.ekran.eylem('buAy', 'donemeGit', { donem: odak.donem }); } });
    } else ui.toast('Geri alındı', { sureSn: 2 });
  };
  ui.islemToast = function (sonuc) {
    if (!sonuc || !sonuc.ozet || !sonuc.ozet.mesaj) return;
    var id = sonuc.gunlukId;
    ui.toast(sonuc.ozet.mesaj, id ? {
      geriAl: function () {
        GG.depo.geriAl(id).then(ui.geriAlSonucu, function (h) { ui.depoHatasi(h); });
      }
    } : {});
  };

  /* ---------- yazma hatası (Alert #13) ---------- */
  var hataSayisi = 0;
  ui.depoHatasi = function (hata) {
    var kod = hata && hata.kod;
    if (kod === 'yerYok' || kod === 'yazilamadi' || kod === 'kapali') {
      hataSayisi++;
      var d = [{ etiket: 'Yeniden dene', stil: 'birincil' }];
      if (hataSayisi >= 2) d.push({ etiket: 'Yedek al', stil: 'varsayilan' });
      d.push({ etiket: 'Vazgeç', stil: 'iptal' });
      return ui.sor({ tur: 'uyari', baslik: 'Kaydedilemedi', mesaj: 'Kaydınız bu telefona yazılamadı. Telefonda boş yer kalmamış olabilir. Yazdıklarınız ekranda duruyor.', dugmeler: d })
        .then(function (i) { return i === 0 ? 'tekrar' : (i === 1 && d.length === 3) ? 'yedek' : 'vazgec'; });
    }
    var mesaj = 'Bu işlem şu an yapılamadı.';
    /* tarih kapıları (H-Ş10): engel değil, bilgi; toast ile söylenir */
    if (kod === 'gecersiz' && hata && (hata.hataKodu === 'ekstreKesilmedi' || hata.hataKodu === 'taksitlendirmeGecti')) {
      var tm = '';
      try { tm = GG.dogrula.mesaj(hata.hataKodu, hata.ek || {}); } catch (e) { tm = ''; }
      ui.toast(tm || (hata.hataKodu === 'ekstreKesilmedi' ? 'Bu ekstre yarın kesinleşir.' : 'Bu ekstrenin son ödeme günü geçti, taksitlendirilemez.'));
      return Promise.resolve('vazgec');
    }
    if (kod === 'saltOkunur') mesaj = 'Bu kayıtlar uygulamanın daha yeni bir sürümünden. Uygulamayı güncelleyin.';
    else if (hata && hata.hataKodu) {
      try { mesaj = GG.dogrula.mesaj(hata.hataKodu, hata.ek || {}) || mesaj; } catch (e) { /* yok */ }
    }
    if (window.console) console.warn('Gelir Gider: işlem yapılamadı', hata);
    return ui.sor({ tur: 'uyari', baslik: 'Kaydedilemedi', mesaj: mesaj, dugmeler: [{ etiket: 'Tamam', stil: 'iptal' }] })
      .then(function () { return 'vazgec'; });
  };
  /* depo.isle + toast + hata akışı (ARAYÜZ-2 de kullanabilir). sec: { ok?: okIşareti, sessiz?: toast yok, secenek?: isle seçeneği } */
  ui.isle = function (uretici, sec) {
    sec = sec || {};
    return GG.depo.isle(uretici, sec.secenek).then(function (s) {
      if (sec.ok) ui.okIsareti();
      if (!sec.sessiz) ui.islemToast(s);
      return s;
    }, function (h) {
      return ui.depoHatasi(h).then(function (c) {
        if (c === 'tekrar') return ui.isle(uretici, sec);
        if (c === 'yedek') { try { GG.ekran.eylem('ayarlar', 'yedekAl', {}); } catch (e) { /* yok */ } }
        return null;
      });
    });
  };

  /* ayar değişikliği: günlüksüz (geri alınmaz, AKIS §5.1), toast yok */
  ui.ayarYaz = function (alanlar) {
    return GG.depo.isle(function (ham, o) { return GG.islemler.ayarDegistir(ham, alanlar, o); }, { gunluk: false })
      .catch(function (h) { return ui.depoHatasi(h).then(function () { return null; }); });
  };

  ui.okIsareti = function () {
    var o = byId('okmark'); if (!o) return;
    o.classList.remove('go'); void o.offsetWidth; o.classList.add('go');
  };

  /* ---------- tutar sor (PROTO openAmt / fiyat paneli) ---------- */
  var ts = null;
  function tutarPaneli() {
    if (ts) return ts;
    var p = ui.panel.olustur({ id: 'pTutar', baslik: '', kapatEtiketi: 'Kapat', altDugme: 'Kaydet' });
    p.govde.innerHTML = '<p class="sec" id="pLbl" style="text-align:center"></p>' +
      '<div class="amt-wrap" id="pWrap"><div class="amt-disp empty-v" id="pDisp" tabindex="-1" role="group" aria-label="Tutar, lira" aria-describedby="pErr"><span id="pAmt">0</span><span class="cur">TL</span></div></div>' +
      '<div class="fielderr" id="pErr"></div><div class="cap" id="pHint" aria-live="polite" style="min-height:20px;text-align:center"></div>' +
      '<div class="keys" id="pKeys"></div>';
    ts = { p: p, durum: null, coz: null, dogrula: null };
    var d = ts.durum = {
      metin: '',
      guncelle: function () {
        var g = ui.tutarGoster(d.metin);
        byId('pAmt').textContent = g;
        var disp = byId('pDisp');
        disp.classList.toggle('empty-v', !ui.tutarK(d.metin));
        disp.classList.toggle('long', g.length > 10);
        hataYaz('');
      },
      ipucu: function (kod) {
        var h = byId('pHint'); h.textContent = ui.ipucuMetni(kod);
        clearTimeout(d._ht); d._ht = setTimeout(function () { h.textContent = ''; }, 3000);
      }
    };
    function hataYaz(m) {
      byId('pErr').innerHTML = m ? '<span class="ferr" id="pErrT">' + ui.ikon('warn', 20) + '<span>' + ui.esc(m) + '</span></span>' : '';
      byId('pWrap').classList.toggle('bad', !!m);
      if (m) byId('pDisp').setAttribute('aria-invalid', 'true'); else byId('pDisp').removeAttribute('aria-invalid');
    }
    ts.hataYaz = hataYaz;
    ui.tusTakimi(byId('pKeys'), d);
    p.altDugmeEl.addEventListener('click', function () {
      var ok = ui.tutarOku(d.metin), k = ok.kurus;
      var m = null;
      if (!ok.bos && k == null) m = ui.tutarHataMetni(ok.kod);
      if (m) { /* geçersiz yazım */ }
      else if (ts.sifirOlur ? (d.metin === '' || !(k >= 0)) : !(k >= 1)) { try { m = GG.dogrula.mesaj('E14'); } catch (e) { m = 'Tutarı yazın.'; } }
      else if (ts.dogrula) m = ts.dogrula(k);
      if (m) {
        hataYaz(m);
        var w = byId('pWrap'); w.classList.remove('shake'); void w.offsetWidth; w.classList.add('shake');
        byId('pDisp').focus({ preventScroll: true });
        return;
      }
      var coz = ts.coz; ts.coz = null;
      ui.panel.kapat({ zorla: true });
      setTimeout(function () { ui.okIsareti(); if (coz) coz(k); }, RM() ? 0 : 260);
    });
    return ts;
  }
  /* o: { baslik, aciklama, ilkK?, dugme, dogrula?: (k) => string|null, sifirOlur?: boolean } → Promise<Kurus|null>
     sifirOlur: true ise yazılmış 0 kabul edilir (boş alan yine E14) */
  ui.tutarSor = function (o) {
    return new Promise(function (coz) {
      var t = tutarPaneli();
      t.p.baslikEl.textContent = o.baslik || '';
      byId('pLbl').textContent = o.aciklama || '';
      t.p.altDugmeEl.textContent = o.dugme || 'Kaydet';
      t.durum.metin = o.ilkK ? GG.para.kurustanTusMetni(o.ilkK) : (o.sifirOlur && o.ilkK === 0 ? '0' : '');
      t.durum.guncelle(); byId('pHint').textContent = '';
      t.dogrula = o.dogrula || null;
      t.sifirOlur = !!o.sifirOlur;   /* bakiye gibi 0 TL olabilen tutarlar için */
      t.coz = coz;
      var acildi = ui.panel.ac(t.p.kok, {
        odak: byId('pDisp'),
        kapaninca: function () { if (t.coz) { var c = t.coz; t.coz = null; c(null); } }
      });
      if (!acildi) { t.coz = null; coz(null); }
    });
  };

  /* ---------- dosya paylaş (önce paylaşım menüsü, olmazsa indirme) ---------- */
  function indir(blob, ad) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = ad; a.rel = 'noopener';
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
    return 'indirildi';
  }
  ui.dosyaPaylas = function (o) {
    var dosya = null;
    try { dosya = new File([o.blob], o.dosyaAdi, { type: o.blob.type || 'application/octet-stream' }); } catch (e) { dosya = null; }
    var mobil = true;
    try { mobil = GG.pwa && GG.pwa.platform ? GG.pwa.platform() !== 'masaustu' : true; } catch (e) { /* yok */ }
    if (dosya && mobil && navigator.canShare && navigator.share) {
      var olur = false;
      try { olur = navigator.canShare({ files: [dosya] }); } catch (e) { olur = false; }
      if (olur) {
        return navigator.share({ files: [dosya], title: o.baslik || o.dosyaAdi }).then(function () { return 'paylasildi'; }, function (h) {
          if (h && h.name === 'AbortError') return 'iptal';
          return indir(o.blob, o.dosyaAdi);
        });
      }
    }
    return Promise.resolve(indir(o.blob, o.dosyaAdi));
  };

  /* ---------- açılış: sabit katmanların dinleyicileri ---------- */
  ui.pencereleriBagla = function () {
    if (ui._pencereBagli) return;
    ui._pencereBagli = true;
    popBagla(); baglamBagla(); toastBagla();
  };
})();
