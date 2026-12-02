/* Gelir Gider Takip - Grafikler ekranı (ARAYÜZ-2): dönem seçilebilir kategori halkası, son 6 ay,
   taksit ve kredi yükü (7 dönem, H-35), yıllık rapor, etiket toplamları.
   Bütün tutarlar GG.rapor çıktısından gelir; arayüz yalnız GG.para ile biçimler.
   Halka dilimi ve çubuk boyları çekirdeğin tutarlarından görsel orandır (çizim hesabı). */
(function () {
  'use strict';
  var GG = (window.GG = window.GG || {});

  function esc(s) { return GG.ui.esc(s); }
  function tl(k, sec) { return GG.para.tl(k, sec); }
  function az() { return GG.ui.hareketAz(); }
  /* D9: her çağrıda cihazın bugünü */
  function model() {
    var m = GG.ekran.model(), b = GG.tarih.cihazBugun();
    return m.bugun === b ? m : { durum: m.durum, bugun: b, ayarlar: m.ayarlar };
  }
  function kat(durum, id) { return GG.sabitler.kategori(durum, id) || { id: id, ad: id, simge: 'dots', renk: '#6E7681' }; }
  function ayNo(a) { return GG.tarih.ayParcala(a).ay - 1; }
  function baslangicGunu(m) { return (m.ayarlar && m.ayarlar.ayBaslangicGunu) || 1; }
  function isaretli(k) { return k ? (k > 0 ? '+' : '−') + tl(k, { isaret: 'yok' }) : tl(0); }

  var S = { kok: null, yillik: false, donemI: 0, segAnahtar: '', donutSeg: null, yil: null, cizildi: false };

  function iskelet() {
    return '<div class="lt stg"><h1>Grafikler</h1><p class="sec">Paranız nereye gidiyor</p></div>' +
      '<div class="wrap stack">' +
      '<div class="seg stg" id="chartSeg" role="radiogroup" aria-label="Grafik türü"></div>' +
      '<div class="card donut-card stg" id="cardDonut">' +
      '<h2 class="h2">Para nereye gitti?</h2>' +
      '<div class="seg" id="donutSeg" role="radiogroup" aria-label="Ay" style="margin-top:12px"></div>' +
      '<div class="donut" id="donut" role="img" aria-label="Harcama dağılımı"></div>' +
      '<div id="legend"></div></div>' +
      '<div class="card donut-card stg" id="cardSon6"><h2 class="h2">Son 6 ay</h2><p class="sec" style="margin-top:2px">Gelen ve harcanan para</p><div id="son6"></div></div>' +
      '<div class="card donut-card stg" id="cardLoad">' +
      '<h2 class="h2">Taksit ve kredi yükü</h2>' +
      '<p class="sec" style="margin-top:2px">Önümüzdeki 7 ay, aylık ödeme</p>' +
      '<div class="bars" id="bars"></div><div class="mnames" id="mnames"></div>' +
      '<p class="sec" id="barCap" style="margin-top:14px;color:var(--tx)"></p></div>' +
      '<div class="stack" id="yearView" hidden></div>' +
      '</div>';
  }

  /* ---------- dönemler (bu dönem + sonraki 2, F.5) ---------- */
  function donemler(m) {
    var s = baslangicGunu(m);
    var a0 = GG.donem.anahtar(m.bugun, s);
    return [0, 1, 2].map(function (i) {
      var a = GG.donem.komsu(a0, i);
      return { anahtar: a, baslik: GG.donem.etiket(a, s).baslik };
    });
  }
  function donutSegKur(m) {
    var ds = donemler(m);
    var anahtar = ds.map(function (d) { return d.anahtar; }).join('|');
    if (anahtar === S.segAnahtar) return ds;
    S.segAnahtar = anahtar;
    var kap = GG.ui.$('#donutSeg', S.kok);
    kap.innerHTML = '';
    S.donutSeg = GG.ui.segment(kap, ds.map(function (d) { return { etiket: d.baslik }; }), S.donemI, function (i) {
      S.donemI = i;
      var mm = model();
      donutCiz(mm, donemler(mm));
      donutTekrar();
    });
    return ds;
  }

  /* ---------- halka ---------- */
  var R = 72, C = 2 * Math.PI * R, ARA = 3;
  function donutCiz(m, ds) {
    var d = ds[S.donemI] || ds[0];
    var r = GG.rapor.kategoriDagilimi(m.durum, d.anahtar, m.bugun);
    var brut = r.brutK, acc = 0;
    var dilimler = brut > 0 ? r.kalemler.map(function (k, i) {
      var oran = k.tutarK / brut; /* çekirdeğin tutarlarından görsel oran */
      var len = Math.max(1, oran * C - ARA);
      var s = '<circle cx="100" cy="100" r="' + R + '" stroke="' + esc(kat(m.durum, k.kategoriId).renk) + '" stroke-dashoffset="' + (-acc) + '" data-len="' + len + '" data-c="' + C + '" data-key="' + esc(k.kategoriId) + '" style="stroke-dasharray:' + len + ' ' + C + ';transition-delay:' + (i * 80) + 'ms"/>';
      acc += oran * C;
      return s;
    }).join('') : '';
    var lab = r.kapsam === 'odenecek' ? 'ödenecek' : 'harcandı';
    var don = GG.ui.$('#donut', S.kok);
    var eskiT = GG.ui.$('#dTot', don);
    var tMetni = eskiT ? eskiT.textContent : GG.para.bicim(r.toplamK);
    GG.ui.yamala(don, '<svg viewBox="0 0 200 200" aria-hidden="true"><circle cx="100" cy="100" r="' + R + '" stroke="var(--elev)" style="stroke-dasharray:none"/>' + dilimler + '</svg>' +
      '<div class="mid"><span class="cap">Toplam</span><b class="num" id="dTot" data-mode="k">' + esc(tMetni) + '</b><span class="cap">TL ' + lab + '</span></div>');
    don.setAttribute('aria-label', d.baslik + ' dağılımı: ' + (r.kalemler.length ? r.kalemler.map(function (k) { return kat(m.durum, k.kategoriId).ad + ' ' + tl(k.tutarK); }).join(', ') : 'kayıt yok') + '. Toplam ' + tl(r.toplamK) + ' ' + lab + '.');
    var dt = GG.ui.$('#dTot', don);
    dt._hedef = r.toplamK; /* çekirdeğin toplamı; tekrar oynatmada hedef budur */
    GG.ui.sayac(dt, r.toplamK, { mod: 'k' });

    var h = r.kalemler.map(function (k) {
      var c = kat(m.durum, k.kategoriId);
      return '<div class="lg" data-key="' + esc(k.kategoriId) + '">' + GG.ui.rozet(c) + '<div class="rt"><b>' + esc(c.ad) + '</b><small class="cap" style="display:flex;align-items:center;gap:6px"><span class="dot" style="background:' + esc(c.renk) + '"></span>%' + k.yuzde + '</small></div><span class="amt">' + tl(k.tutarK) + '</span></div>';
    }).join('');
    /* H-Ş14: eksi kategoriler halkaya girmez; çekirdeğin iadelerK toplamı tek satır */
    var iadeK = r.iadelerK != null ? r.iadelerK : 0;
    if (iadeK < 0) {
      h += '<div class="lg" data-key="iadeler"><span class="ic" style="--c:#30D158">' + GG.ui.ikon('down', 22) + '</span><div class="rt"><b>İadeler</b><small class="cap">Toplamdan düşüldü</small></div><span class="amt pos">' + tl(iadeK) + '</span></div>';
    }
    if (!r.kalemler.length && !(iadeK < 0)) {
      h = '<div class="empty" data-key="bos">' + (r.kapsam === 'odenecek' ? d.baslik + ' için ödenecek bir şey görünmüyor.' : 'Bu dönemde henüz harcama yok.') + '</div>';
    }
    GG.ui.yamala(GG.ui.$('#legend', S.kok), h);
  }
  function donutTekrar() {
    if (az()) return;
    var don = GG.ui.$('#donut', S.kok); if (!don) return;
    var cs = GG.ui.$$('circle[data-len]', don);
    cs.forEach(function (c) { c.style.transitionProperty = 'none'; c.style.strokeDasharray = '0 ' + c.getAttribute('data-c'); });
    void don.getBoundingClientRect();
    cs.forEach(function (c) { c.style.transitionProperty = ''; c.style.strokeDasharray = c.getAttribute('data-len') + ' ' + c.getAttribute('data-c'); });
    var t = GG.ui.$('#dTot', don);
    if (t && t._hedef != null) {
      GG.ui.sayacSifirla(t);
      GG.ui.sayac(t, t._hedef, { mod: 'k' });
    }
  }

  /* ---------- son 6 ay ---------- */
  function son6Ciz(m) {
    var L = GG.rapor.sonAylar(m.durum, m.bugun, 6) || [];
    var mx = 0, dolu = false;
    L.forEach(function (x) { if (x.gelenK > mx) mx = x.gelenK; if (x.giderK > mx) mx = x.giderK; if (x.gelenK || x.giderK) dolu = true; });
    var h;
    if (!dolu) h = '<div class="empty" data-key="bos">Henüz gelir ya da gider kaydı yok.</div>';
    else {
      mx = mx || 1;
      h = '<div class="cap" data-key="lej" style="margin:4px 0 10px;display:flex;gap:14px;flex-wrap:wrap"><span style="display:flex;align-items:center;gap:6px"><i class="swt" style="background:var(--green)"></i>Gelen</span><span style="display:flex;align-items:center;gap:6px"><i class="swt" style="background:var(--red)"></i>Harcanan</span><span style="margin-left:auto">Harcanan, TL</span></div>' +
        L.map(function (x) {
          return '<div class="yr-row" data-key="' + esc(x.donem) + '" role="img" aria-label="' + esc(x.baslik) + ': gelen ' + tl(x.gelenK) + ', harcanan ' + tl(x.giderK) + '"><span class="yr-m">' + GG.tarih.AY_KISA[ayNo(x.donem)] + '</span><div class="yr-bars"><i class="yb in" style="width:' + (x.gelenK / mx * 100) + '%"></i><i class="yb out" style="width:' + (x.giderK / mx * 100) + '%"></i></div><span class="yr-v">' + GG.para.bicim(x.giderK) + '</span></div>';
        }).join('');
    }
    GG.ui.yamala(GG.ui.$('#son6', S.kok), h);
  }

  /* ---------- taksit ve kredi yükü ---------- */
  function yukCiz(m) {
    var L = GG.rapor.taksitYuku(m.durum, m.bugun, 7) || [];
    var mx = 0;
    L.forEach(function (x) { if (x.toplamK > mx) mx = x.toplamK; });
    var bars = GG.ui.$('#bars', S.kok), adlar = GG.ui.$('#mnames', S.kok), cap = GG.ui.$('#barCap', S.kok);
    if (!mx) {
      GG.ui.yamala(bars, ''); GG.ui.yamala(adlar, '');
      bars.hidden = true; adlar.hidden = true;
      cap.textContent = 'Önümüzdeki aylarda taksit ya da kredi ödemesi görünmüyor.';
      return;
    }
    bars.hidden = false; adlar.hidden = false;
    GG.ui.yamala(bars, L.map(function (x, i) {
      return '<div class="bcol' + (i === 0 ? ' cur' : '') + '" data-key="' + esc(x.donem) + '" role="img" aria-label="' + esc(x.baslik) + ': ' + tl(x.toplamK) + '"><span class="v">' + GG.para.bicim(x.toplamK) + '</span><div class="b" style="height:' + Math.round(x.toplamK / mx * 140) + 'px;--d:' + (i * 40) + 'ms"></div></div>';
    }).join(''));
    GG.ui.yamala(adlar, L.map(function (x, i) { return '<span class="' + (i === 0 ? 'cur' : '') + '" data-key="' + esc(x.donem) + '">' + GG.tarih.AY_KISA[ayNo(x.donem)] + '</span>'; }).join(''));
    var enAz = 0;
    for (var i = 1; i < L.length; i++) if (L[i].toplamK < L[enAz].toplamK) enAz = i;
    cap.textContent = enAz > 0 ? GG.tarih.AY_BULUNMA[ayNo(L[enAz].donem)] + ' yük hafifliyor: ' + tl(L[enAz].toplamK) : 'Önümüzdeki aylarda yük aynı kalıyor';
    etiketSigdir();
  }
  /* tutar etiketleri sütuna sığmazsa dikey yazılır (kuruşlu tutarlar, büyük yazı) */
  function etiketSigdir() {
    var bars = GG.ui.$('#bars', S.kok); if (!bars || !bars.offsetParent) return;
    bars.classList.remove('p2-dikey');
    var tas = GG.ui.$$('.bcol .v', bars).some(function (v) { return v.scrollWidth > v.parentNode.clientWidth + 1; });
    bars.classList.toggle('p2-dikey', tas);
  }
  function cubukTekrar() {
    if (az()) return;
    GG.ui.$$('#bars .b', S.kok).forEach(function (b, i) {
      if (b.animate) b.animate([{ transform: 'scaleY(0)' }, { transform: 'none' }], { duration: 500, delay: i * 40, easing: 'cubic-bezier(.16,1,.3,1)', fill: 'backwards' });
    });
  }

  /* ---------- yıllık rapor ---------- */
  function yilCiz(m) {
    var yillar = GG.rapor.yillar(m.durum, m.bugun) || [];
    var buYil = GG.tarih.parcala(m.bugun).yil;
    if (!yillar.length) yillar = [buYil];
    if (S.yil == null || yillar.indexOf(S.yil) < 0) S.yil = yillar[yillar.length - 1];
    var y = GG.rapor.yillik(m.durum, S.yil, m.bugun);
    var ilk = yillar[0], son = yillar[yillar.length - 1];
    var mx = 1;
    y.aylar.forEach(function (a) { if (a.gelenK > mx) mx = a.gelenK; if (a.giderK > mx) mx = a.giderK; });
    var h = '<div class="card" data-key="ozet" style="padding:16px">' +
      '<div class="yr-sw"><button type="button" class="press" data-ys="-1" aria-label="Önceki yıl"' + (S.yil <= ilk ? ' disabled style="opacity:.35"' : '') + '>‹</button><b aria-live="polite">' + S.yil + '</b><button type="button" class="press" data-ys="1" aria-label="Sonraki yıl"' + (S.yil >= son ? ' disabled style="opacity:.35"' : '') + '>›</button></div>' +
      '<div class="group" style="background:var(--elev);box-shadow:none"><div class="kv"><span>Toplam gelir</span><b class="pos">' + isaretli(y.toplamGelenK) + '</b></div><div class="kv"><span>Toplam gider</span><b class="neg">' + (y.toplamGiderK ? '−' + tl(y.toplamGiderK, { isaret: 'yok' }) : tl(0)) + '</b></div><div class="kv"><span>' + (y.bugunIcinde ? 'Yıl başından bugüne' : 'Yıl sonu') + '</span><b class="' + (y.netK >= 0 ? 'pos' : 'neg') + '">' + isaretli(y.netK) + '</b></div></div></div>';
    h += '<div class="card" data-key="aylar" style="padding:16px"><h2 class="h2">Ay ay gelir ve gider</h2>' +
      '<div class="cap" style="margin:4px 0 10px;display:flex;gap:14px;flex-wrap:wrap"><span style="display:flex;align-items:center;gap:6px"><i class="swt" style="background:var(--green)"></i>Gelir</span><span style="display:flex;align-items:center;gap:6px"><i class="swt" style="background:var(--red)"></i>Gider</span><span style="margin-left:auto">Ayın gideri, TL</span></div>' +
      y.aylar.map(function (a) {
        return '<div class="yr-row" data-key="' + esc(a.donem) + '" role="img" aria-label="' + esc(a.baslik) + ': gelir ' + tl(a.gelenK) + ', gider ' + tl(a.giderK) + '"><span class="yr-m">' + GG.tarih.AY_KISA[ayNo(a.donem)] + '</span><div class="yr-bars"><i class="yb in" style="width:' + (a.gelenK / mx * 100) + '%"></i><i class="yb out" style="width:' + (a.giderK / mx * 100) + '%"></i></div><span class="yr-v">' + GG.para.bicim(a.giderK) + '</span></div>';
      }).join('') + '</div>';
    var b = y.enCokBirikenAy, w = y.enCokHarcananAy;
    h += '<div class="card" data-key="yilozet" style="padding:16px"><h2 class="h2">Bu yılın özeti</h2>' +
      '<div class="group" style="background:var(--elev);box-shadow:none;margin-top:10px">' +
      '<div class="kv"><span>En çok biriken ay</span><b>' + (b ? GG.tarih.AY_ADLARI[ayNo(b.donem)] + ' · ' + isaretli(b.netK) : 'Henüz yok') + '</b></div>' +
      '<div class="kv"><span>En çok harcanan ay</span><b>' + (w ? GG.tarih.AY_ADLARI[ayNo(w.donem)] + ' · ' + tl(w.giderK) : 'Henüz yok') + '</b></div></div></div>';
    var cMax = 1;
    y.kategoriler.forEach(function (k) { if (k.tutarK > cMax) cMax = k.tutarK; });
    h += '<div class="card" data-key="kat" style="padding:16px"><h2 class="h2">Kategori toplamları</h2>' +
      (y.kategoriler.length ? y.kategoriler.map(function (k) {
        var c = kat(m.durum, k.kategoriId);
        return '<div class="lg" data-key="' + esc(k.kategoriId) + '"><div class="rt"><b style="display:flex;align-items:center;gap:8px"><span class="dot" style="background:' + esc(c.renk) + '"></span>' + esc(c.ad) + '</b><div class="catbar"><i style="width:' + (k.tutarK / cMax * 100) + '%;background:' + esc(c.renk) + '"></i></div></div><span class="amt">' + tl(k.tutarK) + '</span></div>';
      }).join('') : '<div class="empty">Bu yıl için henüz harcama yok.</div>') +
      (y.iadelerK < 0 ? '<div class="lg" data-key="iadeler"><div class="rt"><b>İadeler</b></div><span class="amt pos">' + tl(y.iadelerK) + '</span></div>' : '') + '</div>';
    h += etiketHTML(m);
    GG.ui.yamala(GG.ui.$('#yearView', S.kok), h);
  }
  function etiketHTML(m) {
    var L = GG.rapor.etiketToplamlari(m.durum) || [];
    var ad = {};
    m.durum.etiketler.forEach(function (e) { ad[e.id] = e.ad; });
    var satir = L.filter(function (x) { return (x.giderK || x.gelirK) && ad[x.etiketId] != null; }).map(function (x) {
      return '<div class="lg" data-key="' + esc(x.etiketId) + '"><span class="ic" style="--c:#8E8E93">' + GG.ui.ikon('tag', 22) + '</span><div class="rt"><b>' + esc(ad[x.etiketId]) + '</b>' + (x.gelirK ? '<small class="cap">Gelir ' + tl(x.gelirK) + '</small>' : '') + '</div><span class="amt">' + tl(x.giderK) + '</span></div>';
    }).join('');
    return '<div class="card" data-key="etiket" style="padding:16px"><h2 class="h2">Etiketlere göre</h2><p class="cap" style="margin-top:2px">Bütün zamanların harcaması</p>' +
      (satir || '<div class="empty">Henüz etiketli kayıt yok.</div>') + '</div>';
  }

  /* ---------- çizim ---------- */
  function gorunumUygula() {
    var y = S.yillik;
    GG.ui.$('#cardDonut', S.kok).hidden = y;
    GG.ui.$('#cardSon6', S.kok).hidden = y;
    GG.ui.$('#cardLoad', S.kok).hidden = y;
    GG.ui.$('#yearView', S.kok).hidden = !y;
  }
  function ciz(m) {
    if (!S.kok) return;
    gorunumUygula();
    var ds = donutSegKur(m);
    if (S.donutSeg) S.donutSeg.sec(S.donemI);
    donutCiz(m, ds);
    son6Ciz(m);
    yukCiz(m);
    if (S.yillik) yilCiz(m);
  }

  function kur(kok) {
    S.kok = kok;
    kok.innerHTML = iskelet();
    GG.ui.segment(GG.ui.$('#chartSeg', kok), [{ etiket: 'Aylık' }, { etiket: 'Yıllık' }], 0, function (i) {
      S.yillik = i === 1;
      var m = model();
      gorunumUygula();
      if (S.yillik) yilCiz(m); else { donutCiz(m, donemler(m)); yukCiz(m); }
      try { GG.ui.girisAnimasyonu(S.kok, 1); } catch (e) { /* yok */ }
      if (!S.yillik) { donutTekrar(); cubukTekrar(); etiketSigdir(); }
    });
    kok.addEventListener('click', function (e) {
      var b = e.target.closest('[data-ys]'); if (!b || b.disabled) return;
      GG.ui.titret();
      var m = model(), yillar = GG.rapor.yillar(m.durum, m.bugun) || [];
      var i = yillar.indexOf(S.yil) + parseInt(b.getAttribute('data-ys'), 10);
      if (i < 0 || i >= yillar.length) return;
      S.yil = yillar[i];
      yilCiz(m);
      try { GG.ui.girisAnimasyonu(GG.ui.$('#yearView', S.kok), 1); } catch (x) { /* yok */ }
    });
    var t = null;
    window.addEventListener('resize', function () { clearTimeout(t); t = setTimeout(etiketSigdir, 120); });
  }

  function girdi() {
    if (!S.kok) return;
    requestAnimationFrame(function () {
      etiketSigdir();
      if (!S.yillik) { donutTekrar(); cubukTekrar(); }
    });
  }

  var tanim = { sekme: 4, baslik: 'Grafikler', kok: '#s4', kur: kur, ciz: function (m) { ciz(m); }, girdi: girdi, eylemler: {} };
  if (GG.ekran && GG.ekran.kaydet) GG.ekran.kaydet('grafik', tanim);
  else window.addEventListener('DOMContentLoaded', function () { if (GG.ekran && GG.ekran.kaydet) GG.ekran.kaydet('grafik', tanim); });
})();
