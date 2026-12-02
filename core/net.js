// GG.net — net durum: varlıklar − borçlar (MIMARI D.10, H-47, H-48, H-Ş1)
// SOZLESME-NOTU (net.js), H-Ş1: kart hesabı kart kart yapılır. K = kart.kullanim.kullanilanK (işaretli; kesilmiş
//   ödenmemiş borç + gelecek ekstreler/taksitler − iade, fazla ödeme ve devreden alacak).
//   K > 0 → borçlarda: kalanTaksitler += min(gelecekTaksitK, K), kartEkstreleri += K − o pay (ikisinin toplamı = K).
//   K < 0 → varlıklara yeni satır { anahtar:'kartAlacak', ad:'Kart alacakları', tutarK: Σ −K }.
//   Σ kart borcu − Σ kart alacağı = Σ K; hiçbir alacak kaybolmaz, hiçbir tutar iki kez sayılmaz.
(function (kok, fabrika) {
  if (typeof module === 'object' && module.exports) {
    module.exports = fabrika(require('./para.js'), require('./kart.js'), require('./tekrar.js'), require('./borc.js'), require('./birikim.js'));
  } else {
    kok.GG = kok.GG || {};
    kok.GG.net = fabrika(kok.GG.para, kok.GG.kart, kok.GG.tekrar, kok.GG.borc, kok.GG.birikim);
  }
}(typeof self !== 'undefined' ? self : this, function (para, kart, tekrar, borc, birikim) {
  'use strict';

  function durum(d, bugun) {
    var bakiye = d.bakiye || { nakitK: 0, bankaK: 0 };
    var bt = birikim.toplamlar(d);
    var brt = borc.toplamlar(d);
    var kartE = 0, taksitler = 0, kartAlacak = 0;
    (d.kartlar || []).forEach(function (k) {
      var o = kart.ozet(d, k.id, bugun);
      var K = o.kullanilanK;
      if (K > 0) {
        var t = o.gelecekTaksitK < K ? o.gelecekTaksitK : K;
        taksitler = para.topla([taksitler, t]);
        kartE = para.topla([kartE, K - t]);
      } else if (K < 0) kartAlacak = para.topla([kartAlacak, -K]);
    });
    var kredi = 0;
    (d.duzenliler || []).forEach(function (k) { kredi = para.topla([kredi, tekrar.kalanBorcK(k, d.gerceklesmeler || [], bugun)]); });
    var varliklar = [
      { anahtar: 'nakit', ad: 'Nakit', tutarK: bakiye.nakitK || 0, duzenlenebilir: true },
      { anahtar: 'banka', ad: 'Banka', tutarK: bakiye.bankaK || 0, duzenlenebilir: true },
      { anahtar: 'altinDoviz', ad: 'Altın ve döviz', tutarK: bt.altinDovizK, duzenlenebilir: false },
      { anahtar: 'birikim', ad: 'Birikim hedefleri', tutarK: bt.birikimK, duzenlenebilir: false },
      { anahtar: 'alacak', ad: 'Alacaklarım', tutarK: brt.alacakKalanK, duzenlenebilir: false },
      { anahtar: 'kartAlacak', ad: 'Kart alacakları', tutarK: kartAlacak, duzenlenebilir: false }
    ];
    var borclar = [
      { anahtar: 'kartEkstreleri', ad: 'Kart ekstreleri', tutarK: kartE },
      { anahtar: 'kalanTaksitler', ad: 'Kalan taksitler', tutarK: taksitler },
      { anahtar: 'krediKalani', ad: 'Kredi kalanı', tutarK: kredi },
      { anahtar: 'borclarim', ad: 'Borçlarım', tutarK: brt.borcKalanK }
    ];
    var v = para.topla(varliklar.map(function (x) { return x.tutarK; }));
    var b = para.topla(borclar.map(function (x) { return x.tutarK; }));
    return { varliklar: varliklar, borclar: borclar, varlikK: v, borcK: b, netK: v - b };
  }

  return Object.freeze({ durum: durum });
}));
