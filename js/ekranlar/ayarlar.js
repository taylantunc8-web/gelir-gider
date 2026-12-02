/* Gelir Gider Takip - Ayarlar (ARAYÜZ-1): isim, tema, yazı boyu, ayın başlangıç günü, geri al süresi,
   kategoriler, düzenli kalemler, takvim, yedek al / yükle, kurtarma kopyaları, Excel, son değişiklikler,
   kalıcılık, ana ekran, nasıl kullanılır, sürüm, örnek verileri sil, tüm verileri sil (AKIS §4.4). */
(function () {
  'use strict';
  var GG = (window.GG = window.GG || {});
  var ui = GG.ui;
  var $ = ui.$, $$ = ui.$$, esc = ui.esc, ic = ui.ikon;
  var byId = function (id) { return document.getElementById(id); };
  var RM = function () { return ui.hareketAz(); };
  var GECIKME = function () { return RM() ? 0 : 270; };

  function durum() { return GG.depo.durum(); }
  function ayarlar() { return durum().ayarlar || {}; }
  function bugun() { return GG.ekran.bugun(); }
  function bul(dizi, id) { for (var i = 0; i < (dizi || []).length; i++) if (dizi[i].id === id) return dizi[i]; return null; }

  var S = null, segTema = null, segBoy = null, segGeri = null;
  var kalici = null, kurtarmalar = [], yedekHata = '';
  var sdT = null, sdDeger = null;

  function satir(anahtar, simge, renk, baslik, alt, ek) {
    return '<button class="set-row press" type="button" style="width:100%;text-align:left" data-s="' + anahtar + '" data-key="' + anahtar + '">' +
      ui.rozet({ simge: simge, renk: renk }) + '<span class="rt"><b>' + esc(baslik) + '</b>' + (alt ? '<small>' + esc(alt) + '</small>' : '') + '</span>' +
      (ek || '<span style="color:var(--tx2)">' + ic('chev', 20) + '</span>') + '</button>';
  }
  function grup(baslik, ic2, anahtar) {
    return '<div class="lblh" data-key="h-' + anahtar + '">' + esc(baslik) + '</div><div class="group setgrp" data-key="g-' + anahtar + '">' + ic2 + '</div>';
  }
  function sdMetni(v) {
    if (v === 1) return "Her ayın 1'i";
    var et = '';
    try { var s = GG.donem.etiket(GG.donem.anahtar(bugun(), v), v); et = ' (' + s.aralikMetni + ')'; } catch (e) { et = ''; }
    return 'Her ayın ' + v + GG.tarih.sayiEki(v, 'iyelik') + et;
  }

  function cizDinamik() {
    if (!S) return;
    var d = durum(), a = ayarlar();
    var gider = (d.duzenliler || []).length;
    var h = '';
    h += grup('Kayıtlar',
      satir('kategoriler', 'tag', '#8E8E93', 'Kategoriler', (d.kategoriler || []).length + ' kategori') +
      satir('duzenliler', 'repeat', '#8E8E93', 'Düzenli gelir ve giderler', gider ? gider + ' kalem' : 'Kira, fatura, maaş, kira geliri') +
      satir('kartEkle', 'card', '#8E8E93', 'Kart ekle', 'Kredi kartınızı ekleyin') +
      satir('krediEkle', 'bank', '#8E8E93', 'Kredi ekle', 'İhtiyaç, konut, taşıt kredisi'), 'kay');
    h += grup('Takvim', satir('icsAll', 'cal', '#8E8E93', 'Tüm ödemeleri takvime ekle', 'Telefonun takvimine hatırlatıcı olarak ekler'), 'tak');
    var yd = null;
    try { yd = GG.donem.yedekDurumu(a, bugun()); } catch (e) { yd = null; }
    h += grup('Yedek',
      satir('yedekAl', 'backup', '#0A84FF', 'Yedek al', yd ? yd.metin : '') +
      satir('yedekYukle', 'upload', '#8E8E93', 'Yedekten yükle', 'Yedek dosyasını seçin') +
      (yedekHata ? '<div class="set-row" data-key="yhata" style="padding-top:0"><span class="ferr" style="margin:0">' + ic('warn', 20) + '<span>' + esc(yedekHata) + '</span></span></div>' : '') +
      (kurtarmalar.length ? satir('kurtarma', 'hist', '#8E8E93', 'Kurtarma kopyaları', kurtarmalar.length + ' kopya') : '') +
      satir('excel', 'doc', '#8E8E93', "Excel'e aktar", 'Bütün kayıtları tablo dosyası olarak verir'), 'yed');
    h += grup('Silinenler', satir('son', 'hist', '#8E8E93', 'Son değişiklikler', '30 gün içinde geri yüklenebilir'), 'sil');
    var tel = '';
    /* KABUL DÜŞÜK-9: sade dil; onay verildiyse satır görünmez */
    if (kalici === false) tel += satir('kaliciIste', 'info', '#8E8E93', 'Kayıtlarınızın silinmemesi için telefonun onayı gerekiyor', '', '<span class="rel mavi" style="display:inline-flex;align-items:center">Onay iste</span>');
    var plat = 'masaustu', anaEkran = false, kurulur = false;
    try { plat = GG.pwa.platform(); anaEkran = GG.pwa.anaEkrandaMi(); kurulur = GG.pwa.kurulabilirMi(); } catch (e) { /* yok */ }
    if (plat === 'ios' && !anaEkran) tel += '<a class="set-row lnk press" href="kurulum.html" data-key="ios">' + ui.rozet({ simge: 'phone', renk: '#8E8E93' }) + '<span class="rt"><b>Uygulamayı ana ekrana ekleyin</b><small>iPhone’da kayıtların silinmemesi için gerekli. Nasıl yapılır?</small></span><span style="color:var(--tx2)">' + ic('chev', 20) + '</span></a>';
    if (kurulur && !anaEkran) tel += satir('kur', 'plus', '#8E8E93', 'Ana ekrana ekle', 'Uygulamayı telefona kurar');
    if (tel) h += grup('Bu telefon', tel, 'tel');
    h += grup('Yardım', '<a class="set-row lnk press" href="kurulum.html" data-key="nasil">' + ui.rozet({ simge: 'info', renk: '#8E8E93' }) + '<span class="rt"><b>Nasıl kullanılır</b><small>Kurulum ve kullanım anlatımı</small></span><span style="color:var(--tx2)">' + ic('chev', 20) + '</span></a>', 'yar');
    var ornek = false;
    try { ornek = GG.depo.ornekVarMi(); } catch (e) { ornek = false; }
    if (ornek) h += '<button type="button" class="bigsec press" data-s="ornekSil" data-key="ornek" style="margin-top:18px">Örnek kayıtları sil</button>';
    h += '<button type="button" class="delbtn press sil-tum" data-s="tumunuSil" data-key="tum">Tüm kayıtları sil</button>';
    h += '<p class="cap surum" data-key="surum">Gelir Gider Takip · Sürüm ' + esc(GG.SURUM || '') + '</p>';
    ui.yamala(byId('setDin'), h);
  }
  function cizSabit() {
    var a = ayarlar();
    var isimEl = byId('setIsim');
    if (document.activeElement !== isimEl) isimEl.value = a.isim || '';
    var t = a.tema === 'acik' ? 1 : a.tema === 'koyu' || a.tema === 'yuksekKarsitlik' ? 0 : 2;
    segTema.sec(t);
    segBoy.sec(a.yaziBoyu === 'buyuk' ? 1 : a.yaziBoyu === 'cokBuyuk' ? 2 : 0);
    segGeri.sec(a.geriAlSuresi === 20 ? 1 : a.geriAlSuresi === 30 ? 2 : 0);
    var v = sdDeger != null ? sdDeger : (a.ayBaslangicGunu || 1);
    byId('sdV').textContent = v; byId('sdLab').textContent = sdMetni(v);
  }
  function ciz() { cizSabit(); cizDinamik(); }
  function asenkronBilgi() {
    try { GG.pwa.kalici().then(function (k) { if (k !== kalici) { kalici = k; cizDinamik(); } }); } catch (e) { /* yok */ }
    try {
      Promise.resolve(GG.depo.kurtarmaKopyalari()).then(function (l) { kurtarmalar = l || []; cizDinamik(); }).catch(function () {});
    } catch (e) { /* yok */ }
  }

  function kur() {
    var p = ui.panel.olustur({ id: 'ovSet', baslik: 'Ayarlar', kapatEtiketi: 'Bitti' });
    S = p;
    p.govde.innerHTML =
      '<div class="lblh" style="margin-top:6px">Adınız</div><input class="field" id="setIsim" maxlength="30" autocomplete="off" aria-label="Adınız" placeholder="İsteğe bağlı">' +
      '<div class="lblh">Görünüm</div><div class="seg" id="themeSeg" role="radiogroup" aria-label="Tema"></div>' +
      '<div class="lblh">Yazı boyutu</div><div class="seg" id="sizeSeg" role="radiogroup" aria-label="Yazı boyutu"></div>' +
      '<div class="lblh">Ay düzeni</div><div class="group setgrp"><div class="set-row"><span class="rt"><b>Ayın başlangıç günü</b><small id="sdLab"></small></span><div class="stepper"><button type="button" class="press" id="sdMinus" aria-label="Günü azalt">−</button><b id="sdV" aria-live="polite">1</b><button type="button" class="press" id="sdPlus" aria-label="Günü artır">+</button></div></div></div>' +
      '<div class="lblh">Geri al düğmesi ne kadar kalsın</div><div class="seg" id="undoSeg" role="radiogroup" aria-label="Geri al süresi"></div>' +
      '<div id="setDin"></div><input type="file" id="yedekDosya" accept=".json,application/json" hidden><div class="sp"></div>';
    segTema = ui.segment(byId('themeSeg'), [{ etiket: 'Koyu' }, { etiket: 'Açık' }, { etiket: 'Otomatik', aria: 'Telefonun ayarına göre' }], 2, function (i) {
      var t = ['koyu', 'acik', 'sistem'][i];
      ui.tema.uygula(t, { koken: $('#themeSeg .thumb') });
      ui.ayarYaz({ tema: t });
    });
    segBoy = ui.segment(byId('sizeSeg'), [{ etiket: 'Normal' }, { etiket: 'Büyük' }, { etiket: 'Çok büyük' }], 0, function (i) {
      var b = ['normal', 'buyuk', 'cokBuyuk'][i];
      ui.yaziBoyu.uygula(b);
      ui.ayarYaz({ yaziBoyu: b });
    });
    segGeri = ui.segment(byId('undoSeg'), [{ etiket: '10 sn' }, { etiket: '20 sn' }, { etiket: '30 sn' }], 0, function (i) {
      ui.ayarYaz({ geriAlSuresi: [10, 20, 30][i] });
    });
    var isimKaydet = function () {
      var v = byId('setIsim').value.trim();
      if (v !== (ayarlar().isim || '')) ui.ayarYaz({ isim: v });
    };
    byId('setIsim').addEventListener('change', isimKaydet);
    byId('setIsim').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); byId('setIsim').blur(); isimKaydet(); } });
    var sd = function (fark) {
      var maks = (GG.sabitler.SINIR && GG.sabitler.SINIR.AY_BASLANGIC_MAKS) || 28;
      var v = Math.max(1, Math.min(maks, (sdDeger != null ? sdDeger : (ayarlar().ayBaslangicGunu || 1)) + fark));
      sdDeger = v; ui.titret();
      byId('sdV').textContent = v; byId('sdLab').textContent = sdMetni(v);
      /* KABUL DÜŞÜK-8: seçim Ayarlar kapanınca tek yazmayla kaydedilir (ara değerler yazılmaz) */
    };
    byId('sdMinus').addEventListener('click', function () { sd(-1); });
    byId('sdPlus').addEventListener('click', function () { sd(1); });
    byId('setDin').addEventListener('click', function (e) {
      var b = e.target.closest('[data-s]'); if (!b) return;
      eylem(b.getAttribute('data-s'));
    });
    byId('yedekDosya').addEventListener('change', function (e) {
      var f = e.target.files && e.target.files[0]; e.target.value = '';
      if (f) yedekYukle(f);
    });
    window.addEventListener('gg:kurulum-durumu', function () { if (ui.panel.acik() === S.kok) cizDinamik(); });
  }

  function ac() {
    yedekHata = '';
    ciz();
    asenkronBilgi();
    ui.panel.ac(S.kok, { yenile: ciz, kapaninca: sdKaydet });
  }
  function sdKaydet() {
    if (sdDeger == null) return;
    var y = sdDeger;
    if (y === (ayarlar().ayBaslangicGunu || 1)) { sdDeger = null; return; }
    ui.ayarYaz({ ayBaslangicGunu: y }).then(function () { if (sdDeger === y) sdDeger = null; });
  }
  function sonra(fn) { ui.panel.kapat(); setTimeout(fn, GECIKME()); }
  /* yedek hata metni: Ayarlar açık değilse (tanıtımdan yükleme) toastta söylenir */
  function yedekHataGoster() { if (S && ui.panel.acik() === S.kok) cizDinamik(); else if (yedekHata) ui.toast(yedekHata); }

  function eylem(ne) {
    if (ne === 'kategoriler') sonra(kategorilerAc);
    else if (ne === 'duzenliler') sonra(duzenlilerAc);
    else if (ne === 'kartEkle') sonra(function () { GG.ekran.eylem('kartlar', 'kartFormu', {}); });
    else if (ne === 'krediEkle') sonra(function () { GG.ekran.eylem('kartlar', 'krediFormu', {}); });
    else if (ne === 'icsAll') sonra(function () { GG.ekran.eylem('kayit', 'takvim', { kaynak: 'hepsi' }); });
    else if (ne === 'yedekAl') yedekAl();
    else if (ne === 'yedekYukle') byId('yedekDosya').click();
    else if (ne === 'kurtarma') sonra(kurtarmaAc);
    else if (ne === 'excel') excel();
    else if (ne === 'son') sonra(sonAc);
    else if (ne === 'kaliciIste') { GG.pwa.kaliciDepolamaIste().then(function (k) { kalici = k; cizDinamik(); if (!k) ui.toast('Telefon onay vermedi. Düzenli yedek alın.'); else try { window.dispatchEvent(new CustomEvent('gg:kalicilik', { detail: { kalicilik: 'verildi' } })); } catch (x) { /* yok */ } }); }
    else if (ne === 'kur') { GG.pwa.kur().then(function () { cizDinamik(); }); }
    else if (ne === 'ornekSil') ornekSil();
    else if (ne === 'tumunuSil') tumunuSil();
  }

  /* ---------- yedek ---------- */
  function yedekAl() {
    var ad = '';
    return GG.depo.yedekAl().then(function (y) {
      ad = y.dosyaAdi;
      return ui.dosyaPaylas({ blob: y.blob, dosyaAdi: y.dosyaAdi, baslik: 'Gelir Gider yedeği' });
    }).then(function (r) {
      if (r === 'iptal') return;
      return GG.depo.yedekAlindi().then(function () {
        ui.toast(r === 'paylasildi' ? 'Yedek paylaşıldı' : 'Yedek indirildi: ' + ad);
        if (S && ui.panel.acik() === S.kok) cizDinamik();
      });
    }).catch(function (h) { ui.depoHatasi(h); });
  }
  function yedekYukle(dosya) {
    yedekHata = ''; cizDinamik();
    GG.depo.yedekOku(dosya).then(function (r) {
      if (!r || !r.tamam) {
        var kod = (r && r.kod) || 'E24';
        try { yedekHata = GG.dogrula.mesaj(kod); } catch (e) { yedekHata = 'Bu dosya bir yedek dosyası gibi görünmüyor. Başka bir dosya seçin.'; }
        yedekHataGoster(); return;
      }
      var oz = r.ozet || {};
      return ui.sor({ tur: 'uyari', baslik: 'Yedek yüklensin mi?', mesaj: (oz.kayitSayisi || 0) + ' kayıt ve ' + (oz.kartSayisi || 0) + ' kart bulundu. Şimdiki kayıtlarınızın yerine geçer. Şimdikilerin kurtarma kopyası saklanır.',
        dugmeler: [{ etiket: 'Yedeği yükle', stil: 'birincil' }, { etiket: 'Vazgeç', stil: 'iptal' }] })
        .then(function (i) {
          if (i !== 0) return;
          return GG.depo.yedekYukle(r.hazirlik).then(function (s) {
            ui.panel.kapat({ zorla: true });
            setTimeout(function () {
              ui.okIsareti();
              ui.toast('Yedek yüklendi', s && s.gunlukId ? { geriAl: function () { GG.depo.geriAl(s.gunlukId).then(ui.geriAlSonucu, ui.depoHatasi); } } : {});
            }, GECIKME());
          });
        });
    }).catch(function (h) { ui.depoHatasi(h); });
  }
  function excel() {
    try {
      var b = bugun();
      var csv = GG.disari.csvOlustur(durum(), {}, b);
      var ad = GG.disari.dosyaAdi(b);
      ui.dosyaPaylas({ blob: new Blob([csv], { type: 'text/csv;charset=utf-8' }), dosyaAdi: ad, baslik: 'Gelir Gider tablosu' }).then(function (r) {
        if (r !== 'iptal') ui.toast(r === 'paylasildi' ? 'Tablo paylaşıldı' : 'Tablo indirildi: ' + ad);
      });
    } catch (e) { if (window.console) console.error(e); ui.toast('Tablo hazırlanamadı.'); }
  }

  /* ---------- örnek ve tüm veriler ---------- */
  function ornekSil() {
    ui.sor({ tur: 'eylem', baslik: 'Örnek kayıtlar silinsin mi?', mesaj: 'Yalnızca örnek olarak eklenen kayıtlar silinir. Sizin yazdıklarınıza dokunulmaz.',
      dugmeler: [{ etiket: 'Örnek kayıtları sil', stil: 'yikici' }, { etiket: 'Vazgeç', stil: 'iptal' }] })
      .then(function (i) {
        if (i !== 0) return;
        GG.depo.ornekSil().then(function (s) { ui.islemToast(s); }, function (h) { ui.depoHatasi(h); });
      });
  }
  function tumunuSil() {
    ui.sor({ tur: 'eylem', baslik: 'Bütün kayıtlarınız silinsin mi?', mesaj: 'Kayıtlar, kartlar, krediler ve ayarlar bu telefondan silinir. Bunu geri alamazsınız. Önce yedek almanızı öneririz.',
      dugmeler: [{ etiket: 'Önce yedek al', stil: 'varsayilan' }, { etiket: 'Hepsini sil', stil: 'yikici' }, { etiket: 'Vazgeç', stil: 'iptal' }] })
      .then(function (i) {
        if (i === 0) { yedekAl(); return; }
        if (i !== 1) return;
        return ui.sor({ tur: 'uyari', baslik: 'Silmek için "SİL" yazın', mesaj: 'Bu işlem geri alınamaz.',
          alan: { yerTutucu: 'SİL', etiket: 'Onay için SİL yazın', dugme: 0, gecerli: function (m) { return GG.dogrula.silmeOnayi(m); } },
          dugmeler: [{ etiket: 'Hepsini sil', stil: 'yikici' }, { etiket: 'Vazgeç', stil: 'iptal' }] })
          .then(function (j) {
            if (j !== 0) return;
            ui.panel.kapat({ zorla: true });
            return GG.depo.tumunuSil().then(function () {
              try { ['gg-gorunum', 'gg-kalicilik-goruldu'].forEach(function (k) { localStorage.removeItem(k); }); } catch (e) { /* yok */ }
              var f = document.createElement('div');
              f.className = 'fatal'; f.setAttribute('role', 'status');
              f.innerHTML = '<div class="h2">Tüm kayıtlar silindi.</div><p class="sec">Uygulama baştan açılıyor…</p>';
              byId('phone').appendChild(f);
              setTimeout(function () { location.reload(); }, 1600);
            }, function (h) { ui.depoHatasi(h); });
          });
      });
  }

  /* ---------- son değişiklikler (çöp, 30 gün) ---------- */
  var Son = null;
  function sonCiz() {
    return Promise.resolve(GG.depo.sonDegisiklikler()).then(function (l) {
      l = l || [];
      ui.yamala(Son.govde, l.length
        ? '<p class="cap" style="margin:2px 4px 12px" data-key="c">Son 30 günün değişiklikleri. Silinenler 30 gün saklanır.</p><ul class="group" data-key="l">' + l.map(function (z) {
          return '<li class="row hrow" data-id="' + esc(z.gunlukId) + '"><div class="row-main"><div class="rt"><b>' + esc(z.etiket || 'Değişiklik') + '</b><small>' + esc(ui.zamanYazi ? ui.zamanYazi(z.zaman) : z.zaman) + '</small></div><button type="button" class="rel mavi press" data-geri="' + esc(z.gunlukId) + '" aria-label="' + esc(z.etiket || 'Değişiklik') + ', geri al">Geri al</button></div></li>';
        }).join('') + '</ul>'
        : '<div class="group" data-key="b"><div class="empty">Son 30 günde bir değişiklik yok.</div></div>');
    });
  }
  function sonAc() {
    if (!Son) {
      Son = ui.panel.olustur({ id: 'ovTrash', baslik: 'Son değişiklikler', kapatEtiketi: 'Kapat' });
      Son.govde.addEventListener('click', function (e) {
        var b = e.target.closest('[data-geri]'); if (!b || b.disabled) return;
        b.disabled = true;
        GG.depo.geriAl(b.getAttribute('data-geri')).then(function (r) {
          if (r && r.tamam) ui.toast('Geri yüklendi', { sureSn: 2 }); else ui.cakismaUyarisi();
          sonCiz();
        }, function (h) { b.disabled = false; ui.depoHatasi(h); });
      });
    }
    sonCiz().then(function () { ui.panel.ac(Son.kok, { yenile: sonCiz }); });
  }

  /* ---------- kurtarma kopyaları ---------- */
  var Kurt = null;
  function kurtarmaAc() {
    if (!Kurt) {
      Kurt = ui.panel.olustur({ id: 'ovKurt', baslik: 'Kurtarma kopyaları', kapatEtiketi: 'Kapat' });
      Kurt.govde.addEventListener('click', function (e) {
        var b = e.target.closest('[data-kp]'); if (!b) return;
        var id = b.getAttribute('data-kp');
        ui.sor({ tur: 'uyari', baslik: 'Kurtarma kopyası yüklensin mi?', mesaj: 'Şimdiki kayıtlarınızın yerine geçer. Şimdikilerin kurtarma kopyası saklanır.',
          dugmeler: [{ etiket: 'Kopyayı yükle', stil: 'birincil' }, { etiket: 'Vazgeç', stil: 'iptal' }] })
          .then(function (i) {
            if (i !== 0) return;
            GG.depo.kurtarmaYukle(id).then(function () { ui.panel.kapat({ zorla: true }); setTimeout(function () { ui.okIsareti(); ui.toast('Kurtarma kopyası yüklendi'); }, GECIKME()); }, ui.depoHatasi);
          });
      });
    }
    var NEDEN = { yedekYukleme: 'Yedek yüklemeden önce', goc: 'Güncellemeden önce', kurtarmaOncesi: 'Kopya yüklemeden önce' };
    Promise.resolve(GG.depo.kurtarmaKopyalari()).then(function (l) {
      l = l || [];
      Kurt.govde.innerHTML = l.length ? '<ul class="group">' + l.map(function (k) {
        var oz = k.ozet || {};
        return '<li class="row hrow"><div class="row-main"><div class="rt"><b>' + esc(NEDEN[k.neden] || 'Kopya') + '</b><small>' + esc(ui.zamanYazi(k.zaman)) + ' · ' + (oz.kayitSayisi || 0) + ' kayıt</small></div><button type="button" class="rel mavi press" data-kp="' + esc(k.id) + '">Yükle</button></div></li>';
      }).join('') + '</ul>' : '<div class="group"><div class="empty">Kurtarma kopyası yok.</div></div>';
      ui.panel.ac(Kurt.kok);
    });
  }

  /* ---------- kategoriler (K7) ---------- */
  var Kat = null, katTur = 'gider', KatF = null, KF = null;
  var SIMGELER = ['cart', 'bolt', 'home', 'heart', 'bus', 'shirt', 'sofa', 'phone', 'diamond', 'gift', 'tag', 'pct', 'wallet', 'brief', 'cash', 'drop', 'flame', 'wifi', 'shield', 'user', 'target', 'gold', 'cal', 'dots'];
  var RENKLER = ['#7C7AFF', '#C9A66B', '#C06CF2', '#F06BA8', '#2BC4C4', '#9B8CFF', '#8E9AAF', '#4FA3A5', '#D4B483', '#5F6BD6', '#B98B6A', '#6E7681'];
  function katListeCiz() {
    var list = (durum().kategoriler || []).filter(function (k) { return k.tur === katTur; }).slice().sort(function (a, b) { return (a.sira || 0) - (b.sira || 0); });
    ui.yamala(byId('katList'), '<ul class="group">' + list.map(function (k) {
      return '<li class="row" data-id="' + esc(k.id) + '"><button type="button" class="rowbtn press" data-kat="' + esc(k.id) + '" aria-label="' + esc(k.ad) + ', düzenle"><div class="row-main">' + ui.rozet(k) + '<div class="rt"><b>' + esc(k.ad) + '</b></div><span style="color:var(--tx2)">' + ic('chev', 20) + '</span></div></button></li>';
    }).join('') + '</ul>');
  }
  function kategorilerAc() {
    if (!Kat) {
      Kat = ui.panel.olustur({ id: 'ovKat', baslik: 'Kategoriler', kapatEtiketi: 'Kapat' });
      Kat.govde.innerHTML = '<div class="seg" id="katSeg" role="radiogroup" aria-label="Kategori türü"></div><div id="katList" style="margin-top:14px"></div><button type="button" class="sbtn press" id="katYeni">' + 'Yeni kategori' + '</button>';
      ui.segment(byId('katSeg'), [{ etiket: 'Gider' }, { etiket: 'Gelir' }], 0, function (i) { katTur = i ? 'gelir' : 'gider'; katListeCiz(); });
      Kat.govde.addEventListener('click', function (e) {
        var b = e.target.closest('[data-kat]');
        if (b) { var id = b.getAttribute('data-kat'); sonra(function () { katFormAc(id); }); return; }
        if (e.target.closest('#katYeni')) sonra(function () { katFormAc(null); });
      });
    }
    katListeCiz();
    ui.panel.ac(Kat.kok, { yenile: katListeCiz });
  }
  function katFormCiz() {
    byId('kfSimge').innerHTML = SIMGELER.map(function (s) { return '<button type="button" class="press" role="radio" aria-checked="' + (s === KF.simge) + '" data-sg="' + s + '" aria-label="Simge ' + s + '">' + ic(s, 24) + '</button>'; }).join('');
  }
  function katFormAc(id) {
    if (!KatF) {
      KatF = ui.panel.olustur({ id: 'ovKatF', baslik: 'Kategori', kapatEtiketi: 'Vazgeç', altDugme: 'Kaydet' });
      KatF.govde.innerHTML = '<div class="lblh" style="margin-top:6px">Adı</div><input class="field" id="kfAd" maxlength="30" autocomplete="off" aria-label="Kategori adı" aria-describedby="kfErr"><div class="fielderr" id="kfErr"></div>' +
        '<div class="lblh">Simge</div><div class="katgrid" id="kfSimge" role="radiogroup" aria-label="Simge"></div><div id="kfSil"></div>';
      byId('kfSimge').addEventListener('click', function (e) { var b = e.target.closest('[data-sg]'); if (!b) return; KF.simge = b.getAttribute('data-sg'); katFormCiz(); });
      byId('kfAd').addEventListener('input', function () { byId('kfErr').innerHTML = ''; });
      KatF.altDugmeEl.addEventListener('click', katKaydet);
      byId('kfSil').addEventListener('click', function (e) { if (e.target.closest('[data-ksil]')) katSil(); });
    }
    var k = id ? bul(durum().kategoriler, id) : null;
    KF = { id: id, tur: k ? k.tur : katTur, simge: k ? k.simge : 'dots', renk: k ? k.renk : RENKLER[(durum().kategoriler || []).length % RENKLER.length] };
    byId('kfAd').value = k ? k.ad : '';
    byId('kfErr').innerHTML = '';
    KatF.baslikEl.textContent = k ? 'Kategoriyi düzenle' : (KF.tur === 'gelir' ? 'Yeni gelir kategorisi' : 'Yeni gider kategorisi');
    byId('kfSil').innerHTML = k && k.id !== 'diger' && k.id !== 'digerGelir' ? '<button type="button" class="delbtn press" data-ksil>Kategoriyi sil</button>' : '';
    katFormCiz();
    ui.panel.ac(KatF.kok, { odak: byId('kfAd'), kapaninca: function () { setTimeout(function () { if (!ui.panel.acik()) kategorilerAc(); }, GECIKME() + 20); } });
  }
  function katKaydet() {
    var ad = byId('kfAd').value.trim();
    var girdi = { id: KF.id || undefined, ad: ad, tur: KF.tur };
    var h = [];
    try { h = GG.dogrula.kategori(girdi, durum()) || []; } catch (e) { h = ad ? [] : [{ alan: 'ad', mesaj: 'Kategorinin adını yazın.' }]; }
    if (h.length) {
      byId('kfErr').innerHTML = '<span class="ferr">' + ic('warn', 20) + '<span>' + esc(h[0].mesaj) + '</span></span>';
      byId('kfAd').focus(); return;
    }
    var kf = KF, ur;
    if (kf.id) ur = function (ham, o) { return GG.islemler.kategoriDuzenle(ham, kf.id, { ad: ad, simge: kf.simge, renk: kf.renk }, o); };
    else { var yid = GG.sema.yeniId('kt'); ur = function (ham, o) { return GG.islemler.kategoriEkle(ham, { ad: ad, tur: kf.tur, simge: kf.simge, renk: kf.renk }, yid, o); }; }
    ui.isle(ur).then(function (s) { if (s) ui.panel.kapat({ zorla: true }); });
  }
  function katSil() {
    var d = durum(), id = KF.id, k = bul(d.kategoriler, id); if (!k) return;
    var say = 0;
    ['kayitlar', 'taksitler', 'duzenliler'].forEach(function (t) { (d[t] || []).forEach(function (x) { if (x.kategoriId === id) say++; }); });
    var yap = function () { ui.panel.kapat({ zorla: true }); setTimeout(function () { ui.isle(function (ham, o) { return GG.islemler.kategoriSil(ham, id, o); }); }, GECIKME()); };
    if (!say) { yap(); return; }
    ui.sor({ tur: 'eylem', baslik: k.ad + ' kategorisi silinsin mi?', mesaj: 'Bu kategoride ' + say + ' kayıt var. Kayıtlar "Diğer" kategorisine taşınır.',
      dugmeler: [{ etiket: 'Sil, kayıtları taşı', stil: 'yikici' }, { etiket: 'Vazgeç', stil: 'iptal' }] })
      .then(function (i) { if (i === 0) yap(); });
  }

  /* ---------- düzenli kalemler listesi ---------- */
  var Duz = null;
  function duzListeCiz() {
    var d = durum(), list = (d.duzenliler || []).slice();
    var grupla = function (tur) {
      var l = list.filter(function (z) { return z.tur === tur; });
      if (!l.length) return '<div class="group"><div class="empty">' + (tur === 'gelir' ? 'Düzenli gelir yok.' : 'Düzenli gider yok.') + '</div></div>';
      return '<ul class="group">' + l.map(function (z) {
        var k = GG.sabitler.kategori(d, z.kategoriId) || { simge: 'dots', renk: '#6E7681' };
        var et = GG.tekrar.etkin(z, GG.tarih.ayOf(bugun()));
        var alt = (GG.sabitler.SIKLIKLAR[z.siklik] ? GG.sabitler.SIKLIKLAR[z.siklik].ad : '') + ' · ' + (et.gun === 'son' ? 'ayın son günü' : et.gun + '. gün') + (z.bitisAy ? ' · ' + GG.tarih.ayAdiYilli(z.bitisAy) + GG.tarih.sayiEki(GG.tarih.yilOf(z.bitisAy), 'yonelme') + ' kadar' : '');
        var tut = et.degisken ? 'Değişken' : et.tutarK != null ? (tur === 'gelir' ? '+' : '−') + GG.para.tl(et.tutarK, { isaret: 'yok' }) : '';
        return '<li class="row" data-id="' + esc(z.id) + '"><button type="button" class="rowbtn press" data-dz="' + esc(z.id) + '" aria-label="' + esc(z.ad) + ', ayrıntı"><div class="row-main">' + ui.rozet(k) + '<div class="rt"><b>' + esc(z.ad) + (z.kredi ? '<span class="chip">Kredi</span>' : '') + '</b><small>' + esc(alt) + '</small></div><span class="amt ' + (tur === 'gelir' ? 'pos' : '') + '">' + esc(tut) + '</span></div></button></li>';
      }).join('') + '</ul>';
    };
    ui.yamala(byId('duzList'), '<div class="lblh" style="margin-top:6px">Giderler</div>' + grupla('gider') + '<div class="lblh">Gelirler</div>' + grupla('gelir'));
  }
  function duzenlilerAc() {
    if (!Duz) {
      Duz = ui.panel.olustur({ id: 'ovDuz', baslik: 'Düzenli gelir ve giderler', kapatEtiketi: 'Kapat' });
      Duz.govde.innerHTML = '<div id="duzList"></div><div style="display:grid;gap:8px;margin-top:16px"><button type="button" class="bigsec press" data-yeni="gider">Düzenli gider ekle</button><button type="button" class="bigsec press" data-yeni="gelir">Düzenli gelir ekle</button><button type="button" class="bigsec press" data-yeni="kredi">Kredi ekle</button></div>';
      Duz.govde.addEventListener('click', function (e) {
        var b = e.target.closest('[data-dz]');
        if (b) { var id = b.getAttribute('data-dz'); sonra(function () { GG.ekran.eylem('kayit', 'ayrinti', { kaynak: 'duzenli', id: id }); }); return; }
        var y = e.target.closest('[data-yeni]'); if (!y) return;
        var t = y.getAttribute('data-yeni');
        sonra(function () {
          if (t === 'kredi') GG.ekran.eylem('kartlar', 'krediFormu', {});
          else GG.ekran.eylem('kayit', 'yeni', { tur: t, duzenli: true });
        });
      });
    }
    duzListeCiz();
    ui.panel.ac(Duz.kok, { yenile: duzListeCiz });
  }

  GG.ekran.kaydet('ayarlar', {
    sekme: null,
    kur: kur,
    eylemler: {
      ac: function () { ac(); },
      sonDegisiklikler: function () { if (ui.panel.acik()) sonra(sonAc); else sonAc(); },
      yedekAl: function () { return yedekAl(); },
      yedekYukle: function () { yedekHata = ''; byId('yedekDosya').click(); },
      kategoriler: function () { kategorilerAc(); },
      duzenliler: function () { duzenlilerAc(); }
    }
  });
})();
