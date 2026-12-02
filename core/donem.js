// GG.donem — dönem aralığı, sayımlar, Bu Ay görünüm modeli (MIMARI D.8, D.1-1..D.1-4)
// SOZLESME-NOTU (donem.js):
//  1. ayBaslangicGunu 1..28 dışındaysa (bozuk değer) H-4'e göre 1..28'e sıkıştırılır.
//  2. sayimlar tarihe (sayimTarihi, sonra vade, sonra anahtar) göre artan sırada döner.
//  3. Ödemeli kapanmış ekstre, ödenen 0 olsa bile (alacaklı ekstreye "Tamamı") 'tamam' sayım üretir (D.8 3. madde).
//  5. H-Ş9: "Tamamı" ödenip sonra kalanı çıkan ekstre iki sayım üretir: ödenen kısım anahtar 'e:<kartId>:<ay>:odenen'
//     ('tamam'), kalan 'e:<kartId>:<ay>' ('bekliyor', dağılım kartBorcu). İkisinin toplamı borcK.
//  7. H-Ş22 Y3: borcu 0, ödemesiz kapanmış ve dağılımı taşınamamış ekstre tutarı 0 'tamam' sayım üretir (ek.sifir: true;
//     arayüz Bu Ay listesinde gizleyebilir). Toplamları değiştirmez, kategorileri korur.
//  6. H-Ş15: ödemeli ekstre her ödeme parçası için ayrı 'tamam' sayım üretir: ilk parça 'e:<kartId>:<ay>'
//     (kalanlı "Tamamı"da 'e:<kartId>:<ay>:odenen'), sonrakiler aynı anahtar + ':p2', ':p3'…; sayım tarihi
//     max(son ödeme, parça tarihi). Dağılım parçalara orantılı bölünür. Sayım.ek.parca = parça sırası (1'den).
//  4. Sayım dagilim'indeki tutarı 0 olan kategori satırları atılır (Σ = tutarK korunur).
(function (kok, fabrika) {
  if (typeof module === 'object' && module.exports) {
    module.exports = fabrika(require('./sabitler.js'), require('./para.js'), require('./tarih.js'), require('./kart.js'), require('./tekrar.js'));
  } else {
    kok.GG = kok.GG || {};
    kok.GG.donem = fabrika(kok.GG.sabitler, kok.GG.para, kok.GG.tarih, kok.GG.kart, kok.GG.tekrar);
  }
}(typeof self !== 'undefined' ? self : this, function (sabitler, para, tarih, kart, tekrar) {
  'use strict';
  var MAKS = sabitler.SINIR.AY_BASLANGIC_MAKS;

  function gunSikistir(s) {
    if (!Number.isSafeInteger(s) || s < 1) return 1;
    return s > MAKS ? MAKS : s;
  }
  function baslangicGunuOf(durum) {
    return gunSikistir(durum && durum.ayarlar ? durum.ayarlar.ayBaslangicGunu : 1);
  }

  // Ay M'nin s. gününde başlayan dönemin anahtarı
  function anahtarDanBaslangicAyi(anahtar, s) { return s <= 15 ? anahtar : tarih.ayEkle(anahtar, -1); }

  function anahtar(t, baslangicGunu) {
    var s = gunSikistir(baslangicGunu);
    var basAyi = tarih.gunOf(t) >= s ? tarih.ayOf(t) : tarih.ayEkle(tarih.ayOf(t), -1);
    return s <= 15 ? basAyi : tarih.ayEkle(basAyi, 1);
  }

  function aralik(a, baslangicGunu) {
    var s = gunSikistir(baslangicGunu);
    var basAyi = anahtarDanBaslangicAyi(a, s);
    var bas = tarih.ayinGunu(basAyi, s);
    var bit = tarih.gunEkle(tarih.ayinGunu(tarih.ayEkle(basAyi, 1), s), -1);
    return { baslangic: bas, bitis: bit, uzunluk: tarih.gunFarki(bas, bit) + 1 };
  }

  function komsu(a, n) { return tarih.ayEkle(a, n); }

  function etiket(a, baslangicGunu) {
    var s = gunSikistir(baslangicGunu);
    var r = aralik(a, s);
    var p = tarih.ayParcala(a);
    var bas = tarih.parcala(r.baslangic), bit = tarih.parcala(r.bitis);
    var metin = s === 1
      ? '1 – ' + bit.gun + ' ' + tarih.AY_ADLARI[bit.ay - 1]
      : bas.gun + ' ' + tarih.AY_KISA[bas.ay - 1] + ' – ' + bit.gun + ' ' + tarih.AY_KISA[bit.ay - 1];
    return { baslik: tarih.AY_ADLARI[p.ay - 1], yil: p.yil, aralikMetni: metin };
  }

  function kategoriAdi(durum, id) { var k = sabitler.kategori(durum, id); return k ? k.ad : ''; }
  function temizDagilim(d) { return d.filter(function (x) { return x.tutarK !== 0; }); }

  function sayimKur(o, bugun) {
    o.gunFarki = tarih.gunFarki(bugun, o.vade);
    o.gecikmeGun = o.durum === 'bekliyor' && o.vade < bugun ? tarih.gunFarki(o.vade, bugun) : 0;
    return o;
  }

  // Bütün sayımlar (aralık süzgeci yok); bit: düzenli kalemlerde hangi aya kadar bakılacağı
  function tumSayimlar(durum, bitAy, bugun) {
    var c = [];
    (durum.kayitlar || []).forEach(function (k) {
      if (k.kartId) return;
      var tamam = k.tarih <= bugun;
      c.push(sayimKur({
        anahtar: 'k:' + k.id, kaynak: 'kayit', kaynakId: k.id, ay: null, tur: k.tur,
        ad: kategoriAdi(durum, k.kategoriId), kategoriId: k.kategoriId, tutarK: k.tutarK,
        tutarYok: false, tahmini: false, dagilim: temizDagilim([{ kategoriId: k.kategoriId, tutarK: k.tutarK }]),
        vade: k.tarih, sayimTarihi: k.tarih, durum: tamam ? 'tamam' : 'bekliyor', planli: !tamam,
        ek: { not: k.not || '' }
      }, bugun));
    });
    (durum.duzenliler || []).forEach(function (kalem) {
      tekrar.gerceklesmeler(kalem, durum.gerceklesmeler || [], kalem.baslangicAy, bitAy).forEach(function (g) {
        var tamam = g.durum === 'tamam';
        var tutar = g.tutarK === null ? 0 : g.tutarK;
        c.push(sayimKur({
          anahtar: 'g:' + kalem.id + ':' + g.ay, kaynak: 'gerceklesme', kaynakId: kalem.id, ay: g.ay, tur: kalem.tur,
          ad: kalem.ad, kategoriId: kalem.kategoriId, tutarK: tutar, tutarYok: g.tutarYok, tahmini: g.tahmini,
          dagilim: temizDagilim([{ kategoriId: kalem.kategoriId, tutarK: tutar }]),
          vade: g.vade, sayimTarihi: tamam ? tarih.enBuyuk(g.vade, g.kayit.odemeTarihi) : tarih.enBuyuk(g.vade, bugun),
          durum: g.durum, planli: false,
          ek: { sira: g.sira, toplam: g.toplam, siklik: kalem.siklik, degistirildi: g.degistirildi, not: kalem.not || '' }
        }, bugun));
      });
    });
    (durum.kartlar || []).forEach(function (kr) {
      kart.ekstreHesaplari(durum, kr.id, bugun).forEach(function (h) {
        var temel = {
          anahtar: 'e:' + kr.id + ':' + h.ay, kaynak: 'ekstre', kaynakId: kr.id, ay: h.ay, tur: 'gider',
          ad: kr.ad + ' kart ekstresi', kategoriId: 'kartEkstresi', tutarYok: false, tahmini: false,
          vade: h.sonOdemeTarihi, planli: false
        };
        if (h.odeme && (h.kapandi || h.odenenK > 0)) {
          // H-Ş15: ödeme parça parça sayılır (her parça kendi tarihinde). H-Ş9 kalanlı "Tamamı"da ödenen
          // parçalar ':odenen' anahtarıyla, kalan ayrı 'bekliyor' sayımla yazılır.
          var kalanVar = !h.kapandi;
          var dO = h.dagilim.slice();
          var fark = kalanVar ? h.kalanK : h.borcK - h.odenenK;
          if (fark !== 0) dO.push({ kategoriId: 'kartBorcu', tutarK: -fark });
          var kok = temel.anahtar + (kalanVar ? ':odenen' : '');
          parcaSayimlari(h, dO).forEach(function (pr, i) {
            c.push(sayimKur(Object.assign({}, temel, {
              anahtar: kok + (i === 0 ? '' : ':p' + (i + 1)), tutarK: pr.tutarK, dagilim: temizDagilim(pr.dagilim),
              sayimTarihi: tarih.enBuyuk(h.sonOdemeTarihi, pr.tarih), durum: 'tamam',
              ek: { kartId: kr.id, kesildi: true, kesimTarihi: h.kesimTarihi, kismi: kalanVar || h.durum === 'kismi', odenenK: h.odenenK, parca: i + 1 }
            }), bugun));
          });
          if (kalanVar) {
            c.push(sayimKur(Object.assign({}, temel, {
              tutarK: h.kalanK, dagilim: temizDagilim([{ kategoriId: 'kartBorcu', tutarK: h.kalanK }]),
              sayimTarihi: tarih.enBuyuk(h.sonOdemeTarihi, bugun), durum: 'bekliyor',
              ek: { kartId: kr.id, kesildi: true, kesimTarihi: h.kesimTarihi, kismi: true, odenenK: h.odenenK }
            }), bugun));
          }
        } else if (h.kapandi && !h.odeme && h.borcK === 0 && h.dagilim.length) {
          // H-Ş22 Y3: borcu 0 ödemesiz kapanan ekstrenin dağılımı (Σ 0) taşınacak sonraki ekstre yoksa 0 TL'lik sayımla sayılır
          c.push(sayimKur(Object.assign(temel, {
            tutarK: 0, dagilim: temizDagilim(h.dagilim.slice()), sayimTarihi: h.sonOdemeTarihi, durum: 'tamam',
            ek: { kartId: kr.id, kesildi: true, kesimTarihi: h.kesimTarihi, kismi: false, odenenK: 0, sifir: true }
          }), bugun));
        } else if (!h.kapandi && h.borcK > 0) {
          c.push(sayimKur(Object.assign(temel, {
            tutarK: h.borcK, dagilim: temizDagilim(h.dagilim.slice()), sayimTarihi: tarih.enBuyuk(h.sonOdemeTarihi, bugun), durum: 'bekliyor',
            ek: { kartId: kr.id, kesildi: h.durum !== 'gelecek', kesimTarihi: h.kesimTarihi, kismi: false, odenenK: 0 }
          }), bugun));
        }
      });
    });
    return c;
  }

  // Ödenen tutarın dağılımını (Σ = odenenK) parçalara böler; tek parçada olduğu gibi, son parça kalanı alır.
  function parcaSayimlari(h, dagilim) {
    var parcalar = kart.odemeParcalari(h.odeme);
    var toplamP = 0;
    parcalar.forEach(function (x) { toplamP += x.tutarK; });
    if (parcalar.length <= 1 || toplamP !== h.odenenK) {
      var t = parcalar.length ? parcalar[parcalar.length - 1].tarih : h.odeme.tarih;
      parcalar.forEach(function (x) { if (x.tarih > t) t = x.tarih; });
      return [{ tarih: t || h.odeme.tarih, tutarK: h.odenenK, dagilim: dagilim }];
    }
    var c = [], kum = 0, once = [];
    parcalar.forEach(function (x, i) {
      kum += x.tutarK;
      var simdi = i === parcalar.length - 1 ? dagilim : kart.dagilimBol(dagilim, kum);
      var fark = simdi.concat(once.map(function (d) { return { kategoriId: d.kategoriId, tutarK: -d.tutarK }; }));
      c.push({ tarih: x.tarih, tutarK: x.tutarK, dagilim: birlestir(fark) });
      once = simdi;
    });
    return c;
  }
  function birlestir(l) {
    var sira = [], h = {};
    l.forEach(function (d) { if (!(d.kategoriId in h)) { h[d.kategoriId] = 0; sira.push(d.kategoriId); } h[d.kategoriId] = para.topla([h[d.kategoriId], d.tutarK]); });
    return sira.filter(function (k) { return h[k] !== 0; }).map(function (k) { return { kategoriId: k, tutarK: h[k] }; });
  }

  function sirala(l) {
    return l.sort(function (a, b) {
      if (a.sayimTarihi !== b.sayimTarihi) return a.sayimTarihi < b.sayimTarihi ? -1 : 1;
      if (a.vade !== b.vade) return a.vade < b.vade ? -1 : 1;
      return a.anahtar < b.anahtar ? -1 : a.anahtar > b.anahtar ? 1 : 0;
    });
  }

  function sayimlar(durum, bas, bit, bugun) {
    return sirala(tumSayimlar(durum, tarih.ayOf(bit), bugun).filter(function (s) { return s.sayimTarihi >= bas && s.sayimTarihi <= bit; }));
  }

  function topla(l, f) { return para.topla(l.filter(f).map(function (s) { return s.tutarK; })); }
  function toplamlar(l) {
    var gelen = topla(l, function (s) { return s.durum === 'tamam' && s.tur === 'gelir'; });
    var harcanan = topla(l, function (s) { return s.durum === 'tamam' && s.tur === 'gider'; });
    var odenecek = topla(l, function (s) { return s.durum === 'bekliyor' && s.tur === 'gider'; });
    return { gelenK: gelen, harcananK: harcanan, odenecekK: odenecek, kalanK: gelen - harcanan - odenecek };
  }

  function vadeSirasi(a, b) {
    if (a.vade !== b.vade) return a.vade < b.vade ? -1 : 1;
    if (a.ad !== b.ad) return a.ad < b.ad ? -1 : 1;
    return a.anahtar < b.anahtar ? -1 : a.anahtar > b.anahtar ? 1 : 0;
  }

  function ozet(durum, a, bugun) {
    var s = baslangicGunuOf(durum);
    var r = aralik(a, s);
    var e = etiket(a, s);
    var icinde = tarih.aralikta(bugun, r.baslangic, r.bitis);
    var gecen = icinde ? tarih.gunFarki(r.baslangic, bugun) + 1 : (r.bitis < bugun ? r.uzunluk : 0);
    var l = sayimlar(durum, r.baslangic, r.bitis, bugun);
    var t = toplamlar(l);
    var bekleyenler = l.filter(function (x) { return x.durum === 'bekliyor'; }).sort(vadeSirasi);
    var yapilanlar = l.filter(function (x) { return x.durum === 'tamam'; }).sort(vadeSirasi);
    var uyari = null;
    if (icinde) {
      bekleyenler.forEach(function (x) {
        if (x.tur !== 'gider' || x.tutarK <= 0 || x.gunFarki > sabitler.SINIR.UYARI_GUN) return;
        if (uyari === null || x.gunFarki < uyari.gunFarki) uyari = { sayim: x, gunFarki: x.gunFarki };
      });
    }
    var enYakin = null;
    bekleyenler.forEach(function (x) { if (enYakin === null || x.gunFarki < enYakin.gunFarki) enYakin = x; });
    var gunler = {};
    l.forEach(function (x) { (gunler[x.sayimTarihi] = gunler[x.sayimTarihi] || []).push(x.anahtar); });
    var takvim = [];
    for (var g = r.baslangic; g <= r.bitis; g = tarih.gunEkle(g, 1)) {
      takvim.push({ tarih: g, gun: tarih.gunOf(g), haftaGunu: tarih.haftaGunu(g), bugun: g === bugun, anahtarlar: gunler[g] || [] });
    }
    return {
      donem: {
        anahtar: a, baslangic: r.baslangic, bitis: r.bitis, uzunluk: r.uzunluk, baslik: e.baslik, yil: e.yil, aralikMetni: e.aralikMetni,
        bugunIcinde: icinde, gecenGun: gecen, yuzde: Math.floor(gecen * 100 / r.uzunluk)
      },
      gelenK: t.gelenK, harcananK: t.harcananK, odenecekK: t.odenecekK, kalanK: t.kalanK,
      bekleyenler: bekleyenler, yapilanlar: yapilanlar, uyari: uyari,
      yaklasan: { sayi: bekleyenler.length, enYakin: enYakin }, takvim: takvim
    };
  }

  function yedekDurumu(ayarlar, bugun) {
    var gunOnce = ayarlar && ayarlar.sonYedekTarihi ? tarih.gunFarki(ayarlar.sonYedekTarihi, bugun) : null;
    var esik = sabitler.SINIR.YEDEK_UYARI_GUN;
    var uyar = gunOnce !== null ? gunOnce >= esik
      : !!(ayarlar && ayarlar.kurulumTarihi && tarih.gunFarki(ayarlar.kurulumTarihi, bugun) >= esik);
    var metin = gunOnce === null ? 'Henüz yedek alınmadı' : gunOnce <= 0 ? 'Son yedek: bugün' : gunOnce === 1 ? 'Son yedek: dün' : 'Son yedek: ' + gunOnce + ' gün önce';
    return { gunOnce: gunOnce, uyar: uyar, metin: metin };
  }

  return Object.freeze({
    anahtar: anahtar, aralik: aralik, komsu: komsu, etiket: etiket, sayimlar: sayimlar, ozet: ozet, yedekDurumu: yedekDurumu,
    baslangicGunu: baslangicGunuOf
  });
}));
