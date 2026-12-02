// GG.rapor — kategori dağılımı, son aylar, taksit/kredi yükü, yıllık rapor, etiket, arama (MIMARI D.9)
// SOZLESME-NOTU (rapor.js):
//  1. sonAylar/taksitYuku/yillik içindeki `baslik` dönemin tam ay adıdır ('Aralık'); kısaltmayı arayüz yapar.
//  2. yillik: 'tamam' sayımların tamamı sayılır (erken ödenen gelecek ay dahil); böylece ay toplamları
//     Bu Ay "Harcanan/Gelen" ile aynıdır (G-14). Gelecek aylar normalde 0 çıkar (H-34).
//  3. kategoriler ve kalemler eşit tutarda kategori id'sine göre sıralanır (belirlenimci).
//  4. ara: düzenli kalemin tarihi = ilk vadesi (baslangicAy), tutarı = kalemin sabit tutarı (değişkende null olabilir).
//  6. H-Ş14: kategoriDagilimi yeni alan `iadelerK` (≤ 0, eksi kategorilerin toplamı; halka yalnız `kalemler`);
//     brutK + iadelerK = toplamK. yillik yeni alanlar `eksiKategoriler`, `iadelerK`; Σ kategoriler + iadelerK = toplamGiderK.
//  5. taksitYuku: erkenKapama ek kalemi de ekstresinin son ödeme tarihinde sayılır; iade alacakları sayılmaz.
(function (kok, fabrika) {
  if (typeof module === 'object' && module.exports) {
    module.exports = fabrika(require('./sabitler.js'), require('./para.js'), require('./tarih.js'), require('./kart.js'), require('./tekrar.js'), require('./donem.js'));
  } else {
    kok.GG = kok.GG || {};
    kok.GG.rapor = fabrika(kok.GG.sabitler, kok.GG.para, kok.GG.tarih, kok.GG.kart, kok.GG.tekrar, kok.GG.donem);
  }
}(typeof self !== 'undefined' ? self : this, function (sabitler, para, tarih, kart, tekrar, donem) {
  'use strict';

  function sGun(durum) { return donem.baslangicGunu(durum); }

  function kategoriTopla(sayimlar) {
    var h = {};
    sayimlar.forEach(function (s) {
      s.dagilim.forEach(function (d) { h[d.kategoriId] = para.topla([h[d.kategoriId] || 0, d.tutarK]); });
    });
    return h;
  }
  function buyuktenKucuge(a, b) { return a.tutarK !== b.tutarK ? b.tutarK - a.tutarK : (a.kategoriId < b.kategoriId ? -1 : 1); }

  // Bir dizi ardışık dönem anahtarı için sayımları tek seferde hesaplayıp dönemlere böler
  function donemSayimlari(durum, anahtarlar, bugun) {
    var s = sGun(durum);
    var bas = donem.aralik(anahtarlar[0], s).baslangic;
    var bit = donem.aralik(anahtarlar[anahtarlar.length - 1], s).bitis;
    var kova = {};
    anahtarlar.forEach(function (a) { kova[a] = []; });
    donem.sayimlar(durum, bas, bit, bugun).forEach(function (x) {
      var a = donem.anahtar(x.sayimTarihi, s);
      if (kova[a]) kova[a].push(x);
    });
    return kova;
  }
  function ardisik(bas, adet) { var c = []; for (var i = 0; i < adet; i++) c.push(tarih.ayEkle(bas, i)); return c; }
  function toplam(l, f) { return para.topla(l.filter(f).map(function (x) { return x.tutarK; })); }
  function gelen(l) { return toplam(l, function (x) { return x.durum === 'tamam' && x.tur === 'gelir'; }); }
  function harcanan(l) { return toplam(l, function (x) { return x.durum === 'tamam' && x.tur === 'gider'; }); }
  function baslik(a) { return tarih.AY_ADLARI[tarih.ayParcala(a).ay - 1]; }

  function kategoriDagilimi(durum, a, bugun) {
    var s = sGun(durum);
    var r = donem.aralik(a, s);
    var kapsam = r.baslangic > bugun ? 'odenecek' : 'harcanan';
    var hedefDurum = kapsam === 'odenecek' ? 'bekliyor' : 'tamam';
    var l = donem.sayimlar(durum, r.baslangic, r.bitis, bugun).filter(function (x) { return x.tur === 'gider' && x.durum === hedefDurum; });
    var h = kategoriTopla(l);
    var arti = [], eksi = [];
    Object.keys(h).forEach(function (id) {
      if (h[id] > 0) arti.push({ kategoriId: id, tutarK: h[id] });
      else if (h[id] < 0) eksi.push({ kategoriId: id, tutarK: h[id] });
    });
    arti.sort(buyuktenKucuge);
    eksi.sort(function (x, y) { return x.tutarK !== y.tutarK ? x.tutarK - y.tutarK : (x.kategoriId < y.kategoriId ? -1 : 1); });
    var yuzdeler = para.yuzdeDagit(arti.map(function (x) { return x.tutarK; }));
    var kalemler = arti.map(function (x, i) { return { kategoriId: x.kategoriId, tutarK: x.tutarK, yuzde: yuzdeler[i] }; });
    var brut = para.topla(arti.map(function (x) { return x.tutarK; }));
    var iadeler = para.topla(eksi.map(function (x) { return x.tutarK; }));
    return { donem: a, kapsam: kapsam, kalemler: kalemler, eksiKalemler: eksi, iadelerK: iadeler, brutK: brut, toplamK: brut + iadeler };
  }

  function sonAylar(durum, bugun, adet) {
    var n = adet === undefined ? 6 : adet;
    var simdi = donem.anahtar(bugun, sGun(durum));
    var anahtarlar = ardisik(tarih.ayEkle(simdi, -(n - 1)), n);
    var kova = donemSayimlari(durum, anahtarlar, bugun);
    return anahtarlar.map(function (a) { return { donem: a, baslik: baslik(a), gelenK: gelen(kova[a]), giderK: harcanan(kova[a]) }; });
  }

  function taksitYuku(durum, bugun, adet) {
    var n = adet === undefined ? 12 : adet;
    var s = sGun(durum);
    var anahtarlar = ardisik(donem.anahtar(bugun, s), n);
    var t = {}, k = {};
    anahtarlar.forEach(function (a) { t[a] = 0; k[a] = 0; });
    var kartlar = {};
    (durum.kartlar || []).forEach(function (x) { kartlar[x.id] = x; });
    (durum.taksitler || []).forEach(function (p) {
      var kr = kartlar[p.kartId];
      if (!kr) return;
      var ekle = function (ekstre, tutarK) {
        var a = donem.anahtar(kart.sonOdemeTarihi(kr, ekstre), s);
        if (Object.prototype.hasOwnProperty.call(t, a)) t[a] = para.topla([t[a], tutarK]);
      };
      p.satirlar.forEach(function (x) { if (!x.iptal) ekle(x.ekstre, x.tutarK); });
      p.ekKalemler.forEach(function (e) { if (e.tur === 'erkenKapama') ekle(e.ekstre, e.tutarK); });
    });
    var basAy = tarih.ayEkle(anahtarlar[0], -1), bitAy = tarih.ayEkle(anahtarlar[n - 1], 1);
    (durum.duzenliler || []).forEach(function (kalem) {
      if (!kalem.kredi) return;
      tekrar.gerceklesmeler(kalem, durum.gerceklesmeler || [], basAy, bitAy).forEach(function (g) {
        var a = donem.anahtar(g.vade, s);
        if (Object.prototype.hasOwnProperty.call(k, a)) k[a] = para.topla([k[a], g.tutarK || 0]);
      });
    });
    return anahtarlar.map(function (a) { return { donem: a, baslik: baslik(a), taksitK: t[a], krediK: k[a], toplamK: para.topla([t[a], k[a]]) }; });
  }

  // En erken sayım tarihi için alt sınır adayları
  function enErkenTarih(durum, bugun) {
    var en = bugun;
    var al = function (t) { if (t && t < en) en = t; };
    (durum.kayitlar || []).forEach(function (k) { if (!k.kartId) al(k.tarih); });
    (durum.duzenliler || []).forEach(function (d) { al(d.baslangicAy + '-01'); });
    (durum.gerceklesmeler || []).forEach(function (g) { al(g.vade); });
    (durum.kartlar || []).forEach(function (kr) {
      var h = kart.ekstreHesaplari(durum, kr.id, bugun);
      if (h.length) al(h[0].kesimTarihi);
    });
    return en;
  }

  function yillar(durum, bugun) {
    var s = sGun(durum);
    var yilBugun = tarih.ayParcala(donem.anahtar(bugun, s)).yil;
    var bas = enErkenTarih(durum, bugun);
    var l = bas < bugun ? donem.sayimlar(durum, bas, bugun, bugun) : [];
    var ilk = yilBugun;
    l.forEach(function (x) { var y = tarih.ayParcala(donem.anahtar(x.sayimTarihi, s)).yil; if (y < ilk) ilk = y; });
    var c = [];
    for (var y = ilk; y <= yilBugun; y++) c.push(y);
    return c;
  }

  function yillik(durum, yil, bugun) {
    var s = sGun(durum);
    var anahtarlar = ardisik(tarih.ayYap(yil, 1), 12);
    var kova = donemSayimlari(durum, anahtarlar, bugun);
    var aylar = anahtarlar.map(function (a) { return { donem: a, baslik: baslik(a), gelenK: gelen(kova[a]), giderK: harcanan(kova[a]) }; });
    var tg = para.topla(aylar.map(function (x) { return x.gelenK; }));
    var th = para.topla(aylar.map(function (x) { return x.giderK; }));
    var birikim = null, harcama = null;
    aylar.forEach(function (x) {
      if (x.gelenK === 0 && x.giderK === 0) return;
      var net = x.gelenK - x.giderK;
      if (birikim === null || net > birikim.netK) birikim = { donem: x.donem, netK: net };
      if (x.giderK > 0 && (harcama === null || x.giderK > harcama.giderK)) harcama = { donem: x.donem, giderK: x.giderK };
    });
    var giderler = [];
    anahtarlar.forEach(function (a) { kova[a].forEach(function (x) { if (x.durum === 'tamam' && x.tur === 'gider') giderler.push(x); }); });
    var h = kategoriTopla(giderler);
    var kategoriler = Object.keys(h).filter(function (id) { return h[id] > 0; }).map(function (id) { return { kategoriId: id, tutarK: h[id] }; }).sort(buyuktenKucuge);
    var eksiKategoriler = Object.keys(h).filter(function (id) { return h[id] < 0; }).map(function (id) { return { kategoriId: id, tutarK: h[id] }; })
      .sort(function (x, z) { return x.tutarK !== z.tutarK ? x.tutarK - z.tutarK : (x.kategoriId < z.kategoriId ? -1 : 1); });
    return {
      yil: yil, bugunIcinde: tarih.ayParcala(donem.anahtar(bugun, s)).yil === yil,
      aylar: aylar, toplamGelenK: tg, toplamGiderK: th, netK: tg - th,
      enCokBirikenAy: birikim, enCokHarcananAy: harcama, kategoriler: kategoriler,
      eksiKategoriler: eksiKategoriler, iadelerK: para.topla(eksiKategoriler.map(function (x) { return x.tutarK; }))
    };
  }

  // ---- etiket ve arama ----
  function etkinTutar(k) { return para.topla([k.tutarK].concat((k.duzeltmeler || []).map(function (d) { return d.tutarK; }))); }
  function planTutari(p) {
    return para.topla(p.satirlar.filter(function (s) { return !s.iptal; }).map(function (s) { return s.tutarK; })
      .concat(p.ekKalemler.map(function (e) { return e.tutarK; })));
  }
  function hepsiVar(oge, idler) {
    var e = oge.etiketIdleri || [];
    return idler.every(function (id) { return e.indexOf(id) >= 0; });
  }
  function etiketToplami(durum, etiketIdleri) {
    var ids = etiketIdleri || [];
    var gider = 0, gelir = 0;
    var ekle = function (tur, t) { if (tur === 'gelir') gelir = para.topla([gelir, t]); else gider = para.topla([gider, t]); };
    (durum.kayitlar || []).forEach(function (k) { if (hepsiVar(k, ids)) ekle(k.tur, etkinTutar(k)); });
    (durum.taksitler || []).forEach(function (p) { if (hepsiVar(p, ids)) ekle('gider', planTutari(p)); });
    (durum.duzenliler || []).forEach(function (d) {
      if (!hepsiVar(d, ids)) return;
      (durum.gerceklesmeler || []).forEach(function (g) { if (g.duzenliId === d.id) ekle(d.tur, g.tutarK); });
    });
    return { giderK: gider, gelirK: gelir };
  }
  function etiketToplamlari(durum) {
    return (durum.etiketler || []).map(function (e) {
      var t = etiketToplami(durum, [e.id]);
      return { etiketId: e.id, giderK: t.giderK, gelirK: t.gelirK };
    });
  }

  function ara(durum, sorgu) {
    var q = sorgu || {};
    var metin = q.metin ? sabitler.katla(q.metin) : '';
    var etiketler = q.etiketIdleri || [];
    var kAdi = function (id) { var k = sabitler.kategori(durum, id); return k ? k.ad : ''; };
    var adaylar = [];
    (durum.kayitlar || []).forEach(function (k) {
      adaylar.push({ s: { kaynak: 'kayit', id: k.id, ad: kAdi(k.kategoriId), tarih: k.tarih, tur: k.tur, tutarK: etkinTutar(k), kategoriId: k.kategoriId, etiketIdleri: (k.etiketIdleri || []).slice(), kartId: k.kartId || null }, not: k.not || '', ekAd: '' });
    });
    (durum.taksitler || []).forEach(function (p) {
      adaylar.push({ s: { kaynak: 'taksit', id: p.id, ad: p.ad, tarih: p.islemTarihi, tur: 'gider', tutarK: planTutari(p), kategoriId: p.kategoriId, etiketIdleri: (p.etiketIdleri || []).slice(), kartId: p.kartId }, not: p.not || '', ekAd: kAdi(p.kategoriId) });
    });
    (durum.duzenliler || []).forEach(function (d) {
      adaylar.push({ s: { kaynak: 'duzenli', id: d.id, ad: d.ad, tarih: tekrar.vade(d, d.baslangicAy), tur: d.tur, tutarK: d.tutarK === undefined ? null : d.tutarK, kategoriId: d.kategoriId, etiketIdleri: (d.etiketIdleri || []).slice(), kartId: null }, not: d.not || '', ekAd: kAdi(d.kategoriId) });
    });
    return adaylar.filter(function (x) {
      var s = x.s;
      if (metin && sabitler.katla(x.ekAd + ' ' + x.not + ' ' + s.ad).indexOf(metin) < 0) return false;
      if (!hepsiVar(s, etiketler)) return false;
      if (q.kategoriId && s.kategoriId !== q.kategoriId) return false;
      if (q.kartId === 'nakit' && s.kartId !== null) return false;
      if (q.kartId && q.kartId !== 'nakit' && s.kartId !== q.kartId) return false;
      if (q.basTarih && s.tarih < q.basTarih) return false;
      if (q.bitTarih && s.tarih > q.bitTarih) return false;
      return true;
    }).map(function (x) { return x.s; }).sort(function (a, b) {
      if (a.tarih !== b.tarih) return a.tarih < b.tarih ? 1 : -1;
      return a.id < b.id ? 1 : a.id > b.id ? -1 : 0;
    });
  }

  return Object.freeze({
    kategoriDagilimi: kategoriDagilimi, sonAylar: sonAylar, taksitYuku: taksitYuku, yillar: yillar, yillik: yillik,
    etiketToplamlari: etiketToplamlari, etiketToplami: etiketToplami, ara: ara
  });
}));
