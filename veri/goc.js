/* Gelir Gider Takip - göç zinciri (MIMARI C.8). Saf. */
(function (kok, fabrika) {
  if (typeof module === 'object' && module.exports) {
    module.exports = fabrika(require('../core/sabitler.js'), require('./sema.js'));
  } else {
    kok.GG = kok.GG || {};
    kok.GG.goc = fabrika(kok.GG.sabitler, kok.GG.sema);
  }
}(typeof self !== 'undefined' ? self : this, function (sabitler, sema) {
  'use strict';

  var GUNCEL = sema.SEMA_SURUMU;

  /**
   * Göç listesi. Her göç: { hedef: n, aciklama, calistir: (ogeler) => ogeler }.
   * hedef - 1 sürümündeki öğeleri alır, hedef sürümüne çıkarır. Saf olmalı (girdi dondurulmuş gelir).
   * Şema v1 ilk sürümdür; v1'de göç yoktur. Yeni şema sürümünde buraya { hedef: 2, ... } eklenir
   * ve sema.SEMA_SURUMU 2 yapılır.
   */
  var GOCLER = Object.freeze([]);

  function hata(kod, ek) {
    var GGHata = sabitler && sabitler.GGHata;
    if (GGHata) return new GGHata(kod, { ek: ek });
    var e = new Error(kod); e.kod = kod; e.ek = ek; return e;
  }

  /**
   * ogeler'i kaynakSurum'dan hedefSurum'a göç listesiyle taşır.
   * hedefSurum verilmezse GUNCEL. Girdiyi değiştirmez.
   */
  function zincir(ogeler, kaynakSurum, gocler, hedefSurum) {
    var hedef = hedefSurum == null ? GUNCEL : hedefSurum;
    if (!Array.isArray(ogeler)) throw hata('gecersizGirdi');
    if (!Number.isInteger(kaynakSurum) || kaynakSurum < 1) throw hata('gecersizSurum', { kaynakSurum: kaynakSurum });
    if (kaynakSurum > hedef) throw hata('yeniSurum', { kaynakSurum: kaynakSurum, guncel: hedef });
    var liste = (gocler || []).slice();
    var sonuc = ogeler.map(function (o) { return sema.dondur(sema.kopya(o)); });
    var uygulananlar = [];
    var s = kaynakSurum;
    while (s < hedef) {
      var goc = null;
      for (var i = 0; i < liste.length; i++) if (liste[i].hedef === s + 1) { goc = liste[i]; break; }
      if (!goc) throw hata('gocYok', { surum: s + 1 });
      var cikti = goc.calistir(sonuc);
      if (!Array.isArray(cikti)) throw hata('gocCiktisiGecersiz', { surum: s + 1 });
      // Bir sonraki göçe de dondurulmuş kopya verilir: hiçbir göç bir öncekinin çıktısını değiştiremez.
      sonuc = cikti.map(function (o) { return sema.dondur(sema.kopya(o)); });
      uygulananlar.push(goc.hedef);
      s = goc.hedef;
    }
    return { ogeler: sonuc, surum: s, uygulananlar: uygulananlar };
  }

  /** Gerçek zincir: kaynakSurum > GUNCEL → GGHata('yeniSurum'); eşitse aynen (kopyası) döner. */
  function gocEt(ogeler, kaynakSurum) {
    return zincir(ogeler, kaynakSurum, GOCLER, GUNCEL);
  }

  return Object.freeze({ GUNCEL: GUNCEL, GOCLER: GOCLER, gocEt: gocEt, zincir: zincir });
}));
