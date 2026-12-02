/* Gelir Gider Takip - arayüz bileşenleri (ARAYÜZ-1): segment, tuş takımı, çubuk, halka, kaydırma,
   metin sığdırma, giriş animasyonu. Para hesabı yok: tuş takımı GG.para.tusUygula ile çalışır. */
(function () {
  'use strict';
  var GG = (window.GG = window.GG || {});
  var ui = (GG.ui = GG.ui || {});
  var $ = ui.$, $$ = ui.$$;

  /* ---------- segment (PROTO makeSeg) ---------- */
  ui.segment = function (kap, secenekler, secili, geri) {
    kap.style.setProperty('--n', secenekler.length);
    kap.innerHTML = '<i class="thumb"></i>' + secenekler.map(function (o, i) {
      return '<button type="button" role="radio" aria-checked="' + (i === secili) + '"' + (o.aria ? ' aria-label="' + ui.esc(o.aria) + '"' : '') + '>' + ui.esc(o.etiket) + '</button>';
    }).join('');
    var th = $('.thumb', kap), bs = $$('button', kap);
    var sec = function (i, kullanici) {
      kap.style.setProperty('--i', i);
      bs.forEach(function (b, j) { b.setAttribute('aria-checked', j === i); });
      if (kullanici && !ui.hareketAz() && th.animate) {
        th.animate([{ scale: '1 1' }, { scale: '1.04 1.08', offset: 0.4 }, { scale: '1 1' }], { duration: 320, easing: 'cubic-bezier(.2,.8,.2,1)' });
      }
    };
    kap.style.setProperty('--i', secili);
    bs.forEach(function (b, i) {
      b.addEventListener('click', function () {
        if (b.getAttribute('aria-checked') === 'true') return;
        sec(i, true); ui.titret();
        if (geri) geri(i, secenekler[i]);
      });
    });
    return { sec: function (i) { sec(i, false); } };
  };

  /* ---------- çubuk (PROTO seg3; yalnız görsel oran) ---------- */
  ui.cubuk = function (parcalar) {
    return '<div class="sg">' + parcalar.filter(function (x) { return x.deger > 0; }).map(function (x) {
      return '<i data-v="' + x.deger + '" style="flex:' + x.deger + ' 1 0%;background:' + x.renk + '"></i>';
    }).join('') + '</div>';
  };

  /* ---------- halka (PROTO setArc) ---------- */
  ui.halka = function (el, yuzde) {
    if (!el) return;
    var p = Math.max(0, Math.min(100, yuzde));
    el.setAttribute('data-p', p);
    var yaz = function () { el.style.strokeDashoffset = 100 - p; };
    requestAnimationFrame(function () { requestAnimationFrame(yaz); });
    setTimeout(yaz, 80);
  };

  /* ---------- metin sığdırma (PROTO fitStats) ---------- */
  ui.sigdir = function (kutu) {
    if (!kutu || !kutu.offsetParent) return;
    kutu.classList.remove('st1');
    var tasti = $$('b', kutu).some(function (b) {
      var t = b.textContent, f = b.dataset.fin;
      if (f) b.textContent = f;
      var o = b.scrollWidth > b.clientWidth + 1;
      if (f) b.textContent = t;
      return o;
    });
    kutu.classList.toggle('st1', tasti);
  };
  ui.sigdirHepsi = function () { $$('.stats').forEach(ui.sigdir); };
  var rsT = null;
  window.addEventListener('resize', function () { clearTimeout(rsT); rsT = setTimeout(ui.sigdirHepsi, 120); });

  /* ---------- giriş animasyonu (PROTO runStagger + replayIn) ---------- */
  ui.girisAnimasyonu = function (kok, yon) {
    if (!kok) return;
    kok.style.setProperty('--dir', yon || 1);
    $$('.stg-on', kok).forEach(function (e) { e.classList.remove('stg-on'); });
    if (ui.hareketAz()) return;
    void kok.offsetWidth;
    var i = 0;
    $$('.stg', kok).forEach(function (e) {
      if (e.closest('[hidden]')) return;
      e.style.setProperty('--d', Math.min(i++, 5) * 40 + 'ms');
      e.classList.add('stg-on');
    });
    $$('.yb', kok).forEach(function (e, j) {
      if (e.animate) e.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: 600, delay: Math.min(j, 12) * 25, easing: 'cubic-bezier(.16,1,.3,1)', fill: 'backwards' });
    });
    $$('.arc[data-p]', kok).forEach(function (a) {
      a.style.transition = 'none'; a.style.strokeDashoffset = 100; void a.getBoundingClientRect();
      a.style.transition = ''; a.style.strokeDashoffset = 100 - a.getAttribute('data-p');
    });
    $$('.sg', kok).forEach(function (g) {
      $$('i', g).forEach(function (e, j) {
        if (e.animate) e.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: 700, delay: j * 60, easing: 'cubic-bezier(.16,1,.3,1)', fill: 'backwards' });
      });
    });
  };
  document.addEventListener('animationend', function (e) {
    if (e.target.classList && e.target.classList.contains('stg-on')) e.target.classList.remove('stg-on');
  });

  /* ---------- tutar metni (H-Ş21): yazılan metnin tamamı GG.para.ayristir ile okunur ---------- */
  /* → { kurus: Kurus|null, bos: boolean, kod: null|'gecersiz'|'kurusFazla'|'cokBuyuk' } */
  ui.tutarOku = function (metin) {
    var m = String(metin == null ? '' : metin);
    if (m === '') return { kurus: 0, bos: true, kod: null };
    var r = GG.para.ayristir(m);
    return r.tamam ? { kurus: r.kurus, bos: false, kod: null } : { kurus: null, bos: false, kod: r.kod };
  };
  /* geçerliyse kuruş, değilse 0 (önizleme ve boş göstergesi için) */
  ui.tutarK = function (metin) { var r = ui.tutarOku(metin); return r.kurus || 0; };
  /* çekirdeğe ve VERİ'ye giden biçim: ayristir sonucunun tuş metni ("1.250" → "1250", "12.50" → "12,50") */
  ui.tutarMetniKanonik = function (metin) {
    var r = ui.tutarOku(metin);
    if (r.bos || r.kurus == null) return String(metin == null ? '' : metin);
    return r.kurus === 0 ? '0' : GG.para.kurustanTusMetni(r.kurus);
  };
  /* ekranda kullanıcının yazdığı: nokta yazdıysa olduğu gibi, yazmadıysa binlik noktalarıyla */
  ui.tutarGoster = function (metin) {
    var m = String(metin == null ? '' : metin);
    if (m.indexOf('.') >= 0) return m;
    try { return GG.para.tusMetniGoster(m); } catch (e) { return m || '0'; }
  };
  ui.tutarHataMetni = function (kod) {
    try {
      if (kod === 'cokBuyuk') return GG.dogrula.mesaj('E3');
      if (kod === 'kurusFazla') return 'Kuruş en çok 2 basamak olabilir. Örnek: 125,50';
      return GG.dogrula.mesaj('E1');
    } catch (e) { return 'Tutarı yazın. Örnek: 125,50'; }
  };

  /* ---------- tuş takımı (PROTO buildKeys; kurallar GG.para.tusUygula'da) ---------- */
  var IPUCU = {
    kurusFazla: 'Kuruş en çok 2 basamak.',
    cokBuyuk: 'En çok 99.999.999 TL yazabilirsiniz.',
    yapistirma: 'Yapıştırılan yazı bir tutar gibi görünmüyor.',
    nokta: 'Noktadan sonra en çok 3 rakam. Kuruş için virgül kullanın.'
  };
  /* Z2: çekirdeğin tusUygula ipucu kodları. Metin önce çekirdeğin tablosundan (GG.para.IPUCU ya da
     GG.dogrula.mesaj), yoksa buradaki yerel metinden; bilinmeyen kodda sakin genel ipucu */
  ui.ipucuMetni = function (kod) {
    if (!kod) return '';
    var m = '';
    try { if (GG.para.IPUCU && GG.para.IPUCU[kod]) m = GG.para.IPUCU[kod]; } catch (e) { m = ''; }
    if (!m) { try { m = GG.dogrula.mesaj(kod) || ''; } catch (e) { m = ''; } }
    return m || IPUCU[kod] || 'Bu tuş burada kullanılamaz.';
  };
  var takimlar = [];
  function etkinTakim(hedef) {
    var p = ui.panel && ui.panel.acik ? ui.panel.acik() : null;
    if (!p || (ui.sorAcik && ui.sorAcik())) return null;
    if (hedef && hedef.closest && hedef.closest('input,textarea,select,[contenteditable]')) return null;
    for (var i = 0; i < takimlar.length; i++) {
      var t = takimlar[i];
      if (t.kap.isConnected && p.contains(t.kap) && t.kap.offsetParent !== null) return t;
    }
    return null;
  }
  function tusBas(t, tus) {
    /* H-Ş21: '.' dahil yazım kuralı çekirdekte (tusUygula); tutar metnin tamamından GG.para.ayristir ile okunur */
    var r = GG.para.tusUygula(t.durum.metin, tus);
    t.durum.metin = r.metin;
    if (r.ipucu && t.durum.ipucu) t.durum.ipucu(r.ipucu);
    t.durum.guncelle();
  }
  ui.tusTakimi = function (kap, durum) {
    var k = ['1', '2', '3', '4', '5', '6', '7', '8', '9', ',', '0', 'sil'];
    kap.innerHTML = k.map(function (x) {
      return '<button type="button" class="key press" data-k="' + x + '" aria-label="' + (x === 'sil' ? 'Sil' : x === ',' ? 'Virgül' : x) + '">' + (x === 'sil' ? ui.ikon('back', 28) : x) + '</button>';
    }).join('');
    var t = { kap: kap, durum: durum };
    takimlar.push(t);
    kap.addEventListener('click', function (e) {
      var b = e.target.closest('.key'); if (!b) return;
      tusBas(t, b.getAttribute('data-k'));
    });
    return t;
  };
  /* masaüstünde klavye ve yapıştırma (AKIS §1.3) */
  document.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    var t = etkinTakim(e.target); if (!t) return;
    var tus = null;
    if (/^[0-9]$/.test(e.key)) tus = e.key;
    /* H-Ş16: '.' Türkiye'de binlik ayırıcıdır, yok sayılır (yazılmaz); kuruş ',' ya da sayı takımı ondalık tuşuyla */
    else if (e.code === 'NumpadDecimal' || e.key === ',') tus = ',';   /* sayı takımı ondalığı ve ',' kuruştur */
    else if (e.key === '.') tus = '.';                                   /* H-Ş21: '.' yazılır, anlamını ayristir verir */
    else if (e.key === 'Backspace') tus = 'sil';
    if (!tus) return;
    e.preventDefault();
    tusBas(t, tus);
  });
  document.addEventListener('paste', function (e) {
    var t = etkinTakim(e.target); if (!t) return;
    var metin = (e.clipboardData && e.clipboardData.getData('text')) || '';
    e.preventDefault();
    var r = GG.para.ayristir(metin);
    if (r.tamam) { t.durum.metin = GG.para.kurustanTusMetni(r.kurus); }
    else if (t.durum.ipucu) t.durum.ipucu(r.kod === 'kurusFazla' || r.kod === 'cokBuyuk' ? r.kod : 'yapistirma');
    t.durum.guncelle();
  });

  /* ---------- satır kaydırma (Düzenle / Sil) + uzun basma (PROTO swipe) ---------- */
  ui.kaydirma = function (kap, sec) {
    var W = 144, st = null, lp = null;
    var secici = sec.secici || 'li.row.sw';
    var o = {
      acikSatir: null, bastir: false,
      kapat: function () {
        var r = o.acikSatir; if (!r) return;
        var rc = $('.rc', r);
        r.classList.remove('sw-on');
        if (rc) { rc.classList.remove('drag'); rc.style.transform = ''; }
        o.acikSatir = null;
      }
    };
    var anahtarOf = function (row) { return row.getAttribute('data-id') || row.getAttribute('data-key'); };
    var setX = function (rc, x, d) { rc.classList.toggle('drag', d); rc.style.transform = x ? 'translateX(' + x + 'px)' : ''; };
    var bastirKisa = function () { o.bastir = true; clearTimeout(o._sT); o._sT = setTimeout(function () { o.bastir = false; }, 350); };
    kap.addEventListener('pointerdown', function (e) {
      o.bastir = false; clearTimeout(o._sT);
      var row = e.target.closest(secici);
      if (!row || !kap.contains(row) || e.target.closest('[data-a],.paybtn,.rel')) return;
      if (o.acikSatir && o.acikSatir !== row) o.kapat();
      var izin = !sec.izinli || sec.izinli(row);
      st = { row: row, rc: $('.rc', row), x0: e.clientX, y0: e.clientY, base: row === o.acikSatir ? -W : 0, mode: null, id: e.pointerId, x: null, izin: izin && !!$('.rc', row) };
      clearTimeout(lp);
      lp = setTimeout(function () {
        if (st && !st.mode) {
          st.mode = 'lp'; bastirKisa();
          var r = st.row; st = null;
          if (sec.uzunBas) sec.uzunBas(r);
        }
      }, 500);
    });
    kap.addEventListener('pointermove', function (e) {
      if (!st || e.pointerId !== st.id) return;
      var dx = e.clientX - st.x0, dy = e.clientY - st.y0;
      if (!st.mode) {
        if (Math.abs(dy) > 10 && Math.abs(dy) >= Math.abs(dx)) { clearTimeout(lp); st.mode = 'scroll'; return; }
        if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy)) {
          clearTimeout(lp);
          if (!st.izin) { st.mode = 'scroll'; return; }
          st.mode = 'swipe'; st.row.classList.add('sw-on');
          try { kap.setPointerCapture(e.pointerId); } catch (x) { /* yok */ }
        }
      }
      if (st.mode === 'swipe') {
        var x = st.base + dx;
        if (x > 0) x = x / 4;
        if (x < -W) x = -W + (x + W) / 4;
        setX(st.rc, x, true); st.x = x;
      }
    });
    var son = function () {
      clearTimeout(lp); if (!st) return;
      var s = st; st = null;
      if (s.mode === 'swipe') {
        bastirKisa();
        var x = s.x == null ? s.base : s.x, ac = s.base === -W ? x < -W / 2 : x < -50;
        if (ac) { s.row.classList.add('sw-on'); setX(s.rc, -W, false); o.acikSatir = s.row; }
        else { o.acikSatir = s.row; o.kapat(); }
      }
    };
    kap.addEventListener('pointerup', son);
    kap.addEventListener('pointercancel', son);
    kap.addEventListener('contextmenu', function (e) { if (e.target.closest(secici)) e.preventDefault(); });
    /* tıklama: kaydırma/uzun basma sonrası bastırılır; Düzenle/Sil düğmeleri burada işlenir */
    kap.addEventListener('click', function (e) {
      if (o.bastir) { o.bastir = false; e.stopPropagation(); e.preventDefault(); return; }
      var a = e.target.closest('[data-a]');
      var row = e.target.closest(secici);
      if (a && row && kap.contains(row)) {
        e.stopPropagation();
        var k = anahtarOf(row), ne = a.getAttribute('data-a');
        o.kapat();
        if (ne === 'edit' && sec.duzenle) sec.duzenle(k, row);
        else if (ne === 'del' && sec.sil) sec.sil(k, row);
        return;
      }
      if (o.acikSatir) { o.kapat(); e.stopPropagation(); e.preventDefault(); }
    }, true);
    document.addEventListener('pointerdown', function (e) { if (o.acikSatir && !kap.contains(e.target)) o.kapat(); });
    var sc = kap.closest('.screen, .sh-body');
    if (sc) sc.addEventListener('scroll', function () { if (o.acikSatir) o.kapat(); }, { passive: true });
    return o;
  };
})();
