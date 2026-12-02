/* Gelir Gider Takip - geri al günlüğü (MIMARI C.6, C.7). Saf. */
(function (kok, fabrika) {
  if (typeof module === 'object' && module.exports) {
    module.exports = fabrika(require('./sema.js'));
  } else {
    kok.GG = kok.GG || {};
    kok.GG.geriAl = fabrika(kok.GG.sema);
  }
}(typeof self !== 'undefined' ? self : this, function (sema) {
  'use strict';

  var GUN_MS = 24 * 60 * 60 * 1000;
  var COP_GUN = 30;

  function ms(iso) { var t = Date.parse(iso); return isNaN(t) ? 0 : t; }

  /** simdi'ye göre COP_GUN günden eski mi? (tam 30 gün dolmuşsa eski sayılır) */
  function eskiMi(iso, simdi, gun) {
    return ms(simdi) - ms(iso) >= (gun == null ? COP_GUN : gun) * GUN_MS;
  }

  /**
   * Bir değişikliğin günlük kaydı: etkilenen her id için önce (bellekteki hâli) ve sonra (yeni hâli).
   * degisiklik = { yaz: Oge[], sil: Id[], ozet? }   (yaz öğeleri son hâlleriyle: guncelleme yazılmış)
   */
  function gunlukKaydi(ham, degisiklik, ortam, tur) {
    var sonraMap = new Map();
    (degisiklik.sil || []).forEach(function (id) { sonraMap.set(id, null); });
    (degisiklik.yaz || []).forEach(function (o) { sonraMap.set(o.id, o); });
    var once = [], sonra = [];
    sonraMap.forEach(function (oge, id) {
      var eski = ham.ogeler.get(id);
      once.push({ id: id, oge: eski === undefined ? null : eski });
      sonra.push({ id: id, oge: oge });
    });
    var ozet = degisiklik.ozet || {};
    var kayit = {
      id: ortam.yeniId('gn'),
      zaman: ortam.simdi,
      tur: tur || 'normal',
      etiket: typeof ozet.mesaj === 'string' ? ozet.mesaj : '',
      once: once,
      sonra: sonra,
      geriAlindi: null
    };
    if (ozet.odak) kayit.odak = ozet.odak;   // SOZLESME-NOTU: geri alındıktan sonra "Göster" için
    return sema.dondur(kayit);
  }

  /**
   * Geri alma yaması. Çakışma: bellekteki her etkilenen öğe, kayıttaki "sonra" hâliyle kanonik olarak aynı olmalı.
   * → { tamam: true, degisiklik: { yaz, sil } } | { tamam: false, neden: 'cakisma' }
   */
  function geriAlYamasi(kayit, ham) {
    var sonra = kayit.sonra || [];
    for (var i = 0; i < sonra.length; i++) {
      var simdiki = ham.ogeler.get(sonra[i].id);
      if (sema.kanonik(simdiki === undefined ? null : simdiki) !== sema.kanonik(sonra[i].oge)) {
        return { tamam: false, neden: 'cakisma' };
      }
    }
    var yaz = [], sil = [];
    (kayit.once || []).forEach(function (e) {
      if (e.oge === null) {
        if (ham.ogeler.has(e.id)) sil.push(e.id);
      } else {
        yaz.push(e.oge);
      }
    });
    return { tamam: true, degisiklik: { yaz: yaz, sil: sil } };
  }

  /**
   * Temizlik kararı (C.7): silindi 30 günden eski öğeler ve 30 günden eski günlük kayıtları.
   */
  function temizlenecekler(ham, gunluk, simdi) {
    var ogeIdleri = [];
    ham.ogeler.forEach(function (o, id) {
      if (o && o.silindi && eskiMi(o.silindi, simdi)) ogeIdleri.push(id);
    });
    var gunlukIdleri = [];
    (gunluk || []).forEach(function (k) {
      if (k && eskiMi(k.zaman, simdi)) gunlukIdleri.push(k.id);
    });
    return { ogeIdleri: ogeIdleri, gunlukIdleri: gunlukIdleri };
  }

  return Object.freeze({
    COP_GUN: COP_GUN,
    gunlukKaydi: gunlukKaydi,
    geriAlYamasi: geriAlYamasi,
    temizlenecekler: temizlenecekler,
    eskiMi: eskiMi
  });
}));
