// GG.borc — borç-alacak hesapları (MIMARI D.10)
// SOZLESME-NOTU (borc.js): kisiOzeti.bas = adın ilk iki sözcüğünün baş harfleri (tek sözcükte tek harf), büyük harf (tr).
//   odemeDagit: tutarK < 1 → GGHata('gecersizTutar'); sınır aşımı → GGHata('fazlaOdeme', {ek:{sinirK}}).
(function (kok, fabrika) {
  if (typeof module === 'object' && module.exports) {
    module.exports = fabrika(require('./sabitler.js'), require('./para.js'));
  } else {
    kok.GG = kok.GG || {};
    kok.GG.borc = fabrika(kok.GG.sabitler, kok.GG.para);
  }
}(typeof self !== 'undefined' ? self : this, function (sabitler, para) {
  'use strict';
  var GGHata = sabitler.GGHata;

  function odenenK(b) { return para.topla((b.odemeler || []).map(function (o) { return o.tutarK; })); }
  function kalanK(b) { return b.tutarK - odenenK(b); }

  function basHarfler(ad) {
    var s = String(ad || '').trim().split(/\s+/).filter(function (x) { return x.length > 0; });
    return s.slice(0, 2).map(function (x) { return Array.from(x)[0].toLocaleUpperCase('tr'); }).join('');
  }

  function kisiOzeti(kisi, borclar) {
    var o = { kisiId: kisi.id, ad: kisi.ad, bas: basHarfler(kisi.ad), alacakK: 0, alacakOdenenK: 0, alacakKalanK: 0, borcK: 0, borcOdenenK: 0, borcKalanK: 0, netK: 0 };
    (borclar || []).forEach(function (b) {
      if (b.kisiId !== kisi.id) return;
      var od = odenenK(b);
      if (b.yon === 'alacak') {
        o.alacakK = para.topla([o.alacakK, b.tutarK]); o.alacakOdenenK = para.topla([o.alacakOdenenK, od]);
      } else {
        o.borcK = para.topla([o.borcK, b.tutarK]); o.borcOdenenK = para.topla([o.borcOdenenK, od]);
      }
    });
    o.alacakKalanK = o.alacakK - o.alacakOdenenK;
    o.borcKalanK = o.borcK - o.borcOdenenK;
    o.netK = o.alacakKalanK - o.borcKalanK;
    return o;
  }

  function toplamlar(durum) {
    var a = 0, b = 0;
    (durum.borclar || []).forEach(function (x) {
      if (x.yon === 'alacak') a = para.topla([a, kalanK(x)]); else b = para.topla([b, kalanK(x)]);
    });
    return { alacakKalanK: a, borcKalanK: b };
  }

  function ilgili(durum, kisiId, yon) {
    return (durum.borclar || []).filter(function (x) { return x.kisiId === kisiId && x.yon === yon; });
  }

  function odemeSiniriK(durum, kisiId, yon) {
    return para.topla(ilgili(durum, kisiId, yon).map(kalanK));
  }

  function odemeDagit(durum, kisiId, yon, tutarK) {
    if (!Number.isSafeInteger(tutarK) || tutarK < 1) throw new GGHata('gecersizTutar', { alan: 'tutar' });
    var sinir = odemeSiniriK(durum, kisiId, yon);
    if (tutarK > sinir) throw new GGHata('fazlaOdeme', { alan: 'tutar', ek: { sinirK: sinir } });
    var kalan = tutarK;
    var c = [];
    ilgili(durum, kisiId, yon).slice().sort(function (x, y) {
      if (x.tarih !== y.tarih) return x.tarih < y.tarih ? -1 : 1;
      return x.id < y.id ? -1 : x.id > y.id ? 1 : 0;
    }).forEach(function (b) {
      if (kalan === 0) return;
      var k = kalanK(b);
      if (k <= 0) return;
      var al = k < kalan ? k : kalan;
      c.push({ borcId: b.id, tutarK: al });
      kalan -= al;
    });
    return c;
  }

  return Object.freeze({ kalanK: kalanK, kisiOzeti: kisiOzeti, toplamlar: toplamlar, odemeSiniriK: odemeSiniriK, odemeDagit: odemeDagit });
}));
