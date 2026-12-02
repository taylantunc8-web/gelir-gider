// GG.birikim — birikim hedefi, altın/döviz değeri (MIMARI D.10, H-27..H-30)
// SOZLESME-NOTU (birikim.js): hedefOzeti.aylikGerekenK — tamamlandıysa 0; hedefAy yoksa ya da tarih geçtiyse null.
//   kalanAy, tarih geçtiyse eksi değeriyle döner (tarihGecti: true).
//   H-Ş17 D5: varlikDegeriK sınırı aşınca GGHata('varlikCokBuyuk'); toplamlar bu varlığı saymaz ve
//   `tasanVarlikSayisi` döner (net.durum çökmez; arayüz MESAJLAR.varlikCokBuyuk'u gösterir).
(function (kok, fabrika) {
  if (typeof module === 'object' && module.exports) {
    module.exports = fabrika(require('./sabitler.js'), require('./para.js'), require('./tarih.js'));
  } else {
    kok.GG = kok.GG || {};
    kok.GG.birikim = fabrika(kok.GG.sabitler, kok.GG.para, kok.GG.tarih);
  }
}(typeof self !== 'undefined' ? self : this, function (sabitler, para, tarih) {
  'use strict';

  function biriken(h) { return para.topla((h.hareketler || []).map(function (x) { return x.tutarK; })); }

  function hedefOzeti(hedef, bugun) {
    var b = biriken(hedef);
    var kalan = hedef.hedefK - b;
    if (kalan < 0) kalan = 0;
    var tamam = b >= hedef.hedefK;
    var kalanAy = null, gecti = false;
    if (hedef.hedefAy) {
      kalanAy = tarih.ayFarki(tarih.ayOf(bugun), hedef.hedefAy);
      if (kalanAy === 0) kalanAy = 1;
      else if (kalanAy < 0) gecti = true;
    }
    var aylik = null;
    if (tamam) aylik = 0;
    else if (kalanAy !== null && !gecti) aylik = para.tavanTL(para.tavanBol(kalan, kalanAy));
    return {
      birikenK: b, hedefK: hedef.hedefK, kalanK: kalan, yuzde: para.yuzde(b, hedef.hedefK),
      kalanAy: kalanAy, aylikGerekenK: aylik, tamamlandi: tamam, tarihGecti: gecti
    };
  }

  // H-Ş17 D5: değer sabitler.SINIR.VARLIK_DEGER_MAKS_K'yı aşarsa (ya da taşarsa) GGHata('varlikCokBuyuk')
  function varlikDegeriK(v) {
    if (v.birimFiyatK === null || v.birimFiyatK === undefined) return null;
    var d;
    try { d = para.carpBol(v.birimFiyatK, v.miktarBin, 1000); } catch (e) { d = null; }
    if (d === null || d > sabitler.SINIR.VARLIK_DEGER_MAKS_K) throw new sabitler.GGHata('varlikCokBuyuk', { alan: 'miktar' });
    return d;
  }

  function fiyatYasi(v, bugun) {
    if (!v.fiyatTarihi) return { gun: null, eski: false };
    var g = tarih.gunFarki(v.fiyatTarihi, bugun);
    return { gun: g, eski: g >= sabitler.SINIR.FIYAT_ESKI_GUN };
  }

  function toplamlar(durum) {
    var bir = 0, ad = 0, fiyatsiz = 0, tasan = 0;
    (durum.hedefler || []).forEach(function (h) { bir = para.topla([bir, biriken(h)]); });
    (durum.varliklar || []).forEach(function (v) {
      var d;
      try { d = varlikDegeriK(v); } catch (e) { if (e && e.kod === 'varlikCokBuyuk') { tasan += 1; return; } throw e; }
      if (d === null) fiyatsiz += 1; else ad = para.topla([ad, d]);
    });
    return { birikimK: bir, altinDovizK: ad, fiyatsizVarlikSayisi: fiyatsiz, tasanVarlikSayisi: tasan };
  }

  return Object.freeze({ hedefOzeti: hedefOzeti, varlikDegeriK: varlikDegeriK, fiyatYasi: fiyatYasi, toplamlar: toplamlar });
}));
