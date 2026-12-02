// GG.tekrar — düzenli kalem gerçekleşmeleri, sürüm/istisna, kapsam düzenleme/silme, kredi (MIMARI D.7)
// SOZLESME-NOTU (tekrar.js):
//  1. kapsamDuzenle 'buVeSonraki': verilmeyen alanlar o ayın SERİ değerinden (sürüm/taban) alınır, o aya ait
//     "yalnız bu ay" istisnası yeni sürüme taşınmaz (yoksa tek aylık tutar sonraki aylara yayılırdı).
//  2. kapsamSil(kalem, ay, kapsam, kayitlar?) isteğe bağlı 4. parametre alır (Gerceklesme[]). Verilirse
//     silinecekGerceklesmeAylari o kalemin GERÇEK gerçekleşme aylarından üretilir (önerilen kullanım).
//     Verilmezse takvimdeki aylar sayılır; süresiz kalemde en çok 10 yıl ileri.
//  3. gerceklesmeler: takvimin dışında kalan (ör. kalem sonradan değiştirildi) ama [basAy, bitAy] içinde
//     ödenmiş gerçekleşmeler de 'tamam' olarak döner (ödenmiş para kaybolmasın). Atlanmış ayda ödeme
//     kaydı varsa o ay da gösterilir.
//  5. H-Ş17 D7: kapsamSil(kredi, ay, 'bu') bitisAy'ı bir dönem uzatır (aynı ay ikinci kez uzatmaz); siraNo kredide
//     atlanan ayları saymaz. Kredi olmayan kalemde atlama bitişi değiştirmez (H-21).
//  4. krediOzeti.kalanAy = atlanmamış ve ödenmemiş taksit ayı sayısı; aylikK = ödenmemiş ilk ayın etkin tutarı
//     (hepsi ödendiyse son ayınki).
(function (kok, fabrika) {
  if (typeof module === 'object' && module.exports) {
    module.exports = fabrika(require('./sabitler.js'), require('./para.js'), require('./tarih.js'));
  } else {
    kok.GG = kok.GG || {};
    kok.GG.tekrar = fabrika(kok.GG.sabitler, kok.GG.para, kok.GG.tarih);
  }
}(typeof self !== 'undefined' ? self : this, function (sabitler, para, tarih) {
  'use strict';
  var GGHata = sabitler.GGHata;
  var has = function (o, k) { return o !== null && o !== undefined && Object.prototype.hasOwnProperty.call(o, k); };

  function aralikAy(siklik) { return sabitler.siklikAy(siklik); }

  function sonTakvimAyi(kalem) {
    if (!kalem.bitisAy) return null;
    var adim = aralikAy(kalem.siklik);
    var f = tarih.ayFarki(kalem.baslangicAy, kalem.bitisAy);
    if (f < 0) return null;
    return tarih.ayEkle(kalem.baslangicAy, Math.floor(f / adim) * adim);
  }

  function aylar(kalem, basAy, bitAy) {
    var adim = aralikAy(kalem.siklik);
    var bas = kalem.baslangicAy;
    var ust = bitAy;
    if (kalem.bitisAy && kalem.bitisAy < ust) ust = kalem.bitisAy;
    var c = [];
    if (ust < bas || bitAy < basAy) return c;
    var f = tarih.ayFarki(bas, basAy);
    var k = f > 0 ? Math.ceil(f / adim) : 0;
    for (var ay = tarih.ayEkle(bas, k * adim); ay <= ust; ay = tarih.ayEkle(ay, adim)) c.push(ay);
    return c;
  }

  function seriDegeri(kalem, ay) {
    var e = { tutarK: kalem.tutarK, gun: kalem.gun, degisken: !!kalem.degisken };
    (kalem.surumler || []).forEach(function (s) {
      if (s.gecerliAy <= ay) e = { tutarK: s.tutarK, gun: s.gun, degisken: !!s.degisken };
    });
    return e;
  }

  function etkin(kalem, ay) {
    var e = seriDegeri(kalem, ay);
    var ist = kalem.istisnalar ? kalem.istisnalar[ay] : undefined;
    var degistirildi = false, atla = false;
    if (ist) {
      if (has(ist, 'tutarK') && ist.tutarK !== undefined) { e.tutarK = ist.tutarK; degistirildi = true; }
      if (has(ist, 'gun') && ist.gun !== undefined) { e.gun = ist.gun; degistirildi = true; }
      atla = ist.atla === true;
    }
    return { tutarK: e.tutarK === undefined ? null : e.tutarK, gun: e.gun, degisken: e.degisken, atla: atla, degistirildi: degistirildi };
  }

  function vade(kalem, ay) { return tarih.ayinGunu(ay, etkin(kalem, ay).gun); }

  function siraNo(kalem, ay) {
    var adim = aralikAy(kalem.siklik);
    var index = Math.floor(tarih.ayFarki(kalem.baslangicAy, ay) / adim);
    if (kalem.kredi) {
      // H-Ş17 D7: kredide atlanan ay sıra tüketmez
      var ist = kalem.istisnalar || {};
      Object.keys(ist).forEach(function (a) { if (ist[a] && ist[a].atla && a >= kalem.baslangicAy && a < ay) index -= 1; });
    }
    var sira = kalem.kredi ? kalem.kredi.ilkSira + index : index + 1;
    var toplam = null;
    if (kalem.kredi) toplam = kalem.kredi.toplamAy;
    else if (kalem.bitisAy) toplam = Math.floor(tarih.ayFarki(kalem.baslangicAy, kalem.bitisAy) / adim) + 1;
    return { sira: sira, toplam: toplam };
  }

  function kaleminKayitlari(kalem, kayitlar) {
    return (kayitlar || []).filter(function (g) { return g.duzenliId === kalem.id; });
  }

  function tahmin(kalem, gerceklesmeler, ay) {
    var e = etkin(kalem, ay);
    if (!e.degisken) return e.tutarK;
    var onceki = kaleminKayitlari(kalem, gerceklesmeler).filter(function (g) { return g.ay < ay; })
      .sort(function (a, b) { return a.ay < b.ay ? 1 : a.ay > b.ay ? -1 : 0; }).slice(0, 3);
    if (onceki.length > 0) return para.ortalama(onceki.map(function (g) { return g.tutarK; }));
    return e.tutarK === null || e.tutarK === undefined ? null : e.tutarK;
  }

  function gorunum(kalem, ay, kayit, kayitlar) {
    var e = etkin(kalem, ay);
    var sn = siraNo(kalem, ay);
    var tutarK, tahmini = false;
    if (kayit) tutarK = kayit.tutarK;
    else if (!e.degisken) tutarK = e.tutarK;
    else {
      var ist = kalem.istisnalar ? kalem.istisnalar[ay] : undefined;
      if (ist && has(ist, 'tutarK') && ist.tutarK !== undefined && ist.tutarK !== null) tutarK = ist.tutarK;
      else { tutarK = tahmin(kalem, kayitlar, ay); tahmini = tutarK !== null; }
    }
    if (tutarK === undefined) tutarK = null;
    return {
      kalemId: kalem.id, ay: ay, vade: kayit && kayit.vade ? kayit.vade : tarih.ayinGunu(ay, e.gun),
      sira: sn.sira, toplam: sn.toplam,
      durum: kayit ? 'tamam' : 'bekliyor', kayit: kayit || null,
      tutarK: tutarK, tahmini: !kayit && tahmini, tutarYok: tutarK === null, degistirildi: e.degistirildi
    };
  }

  function gerceklesmeler(kalem, kayitlar, basAy, bitAy) {
    var kendi = kaleminKayitlari(kalem, kayitlar);
    var harita = {};
    kendi.forEach(function (g) { harita[g.ay] = g; });
    var gorulen = {};
    var c = [];
    aylar(kalem, basAy, bitAy).forEach(function (ay) {
      gorulen[ay] = true;
      var kayit = harita[ay] || null;
      if (etkin(kalem, ay).atla && !kayit) return;
      c.push(gorunum(kalem, ay, kayit, kayitlar));
    });
    kendi.forEach(function (g) {
      if (!gorulen[g.ay] && g.ay >= basAy && g.ay <= bitAy) c.push(gorunum(kalem, g.ay, g, kayitlar));
    });
    return c.sort(function (a, b) { return a.ay < b.ay ? -1 : a.ay > b.ay ? 1 : 0; });
  }

  function ilkAyOner(siklik, gun, bugun) {
    aralikAy(siklik);
    var buAy = tarih.ayOf(bugun);
    return tarih.ayinGunu(buAy, gun) < bugun ? tarih.ayEkle(buAy, 1) : buAy;
  }

  function kapsamSecenekleri(kalem, ay) {
    var son = sonTakvimAyi(kalem);
    return { buVeSonraki: !(ay === kalem.baslangicAy || (son !== null && ay === son)) };
  }

  function istisnaTemizle(istisnalar, filtre) {
    var c = {};
    Object.keys(istisnalar || {}).forEach(function (ay) {
      var ist = istisnalar[ay];
      if (!filtre(ay)) { c[ay] = ist; return; }
      if (ist.atla) c[ay] = { atla: true };
    });
    return c;
  }

  function kapsamDenetle(kapsam) {
    if (kapsam !== 'bu' && kapsam !== 'buVeSonraki' && kapsam !== 'hepsi') throw new GGHata('gecersizKapsam');
  }

  function kapsamDuzenle(kalem, ay, kapsam, degisiklik, ortam) {
    kapsamDenetle(kapsam);
    var d = degisiklik || {};
    if (has(d, 'tutarK') && d.tutarK !== null) { para.dogrula(d.tutarK); }
    if (has(d, 'gun')) tarih.etkinGun(d.gun, '2024-01');
    var k = Object.assign({}, kalem);
    k.istisnalar = Object.assign({}, kalem.istisnalar || {});
    k.surumler = (kalem.surumler || []).slice();
    if (kapsam === 'bu') {
      var ist = Object.assign({}, k.istisnalar[ay] || {});
      if (has(d, 'tutarK')) ist.tutarK = d.tutarK;
      if (has(d, 'gun')) ist.gun = d.gun;
      k.istisnalar[ay] = ist;
    } else if (kapsam === 'buVeSonraki') {
      var seri = seriDegeri(kalem, ay);
      var yeni = {
        gecerliAy: ay,
        tutarK: has(d, 'tutarK') ? d.tutarK : (seri.tutarK === undefined ? null : seri.tutarK),
        gun: has(d, 'gun') ? d.gun : seri.gun,
        degisken: has(d, 'degisken') ? !!d.degisken : seri.degisken
      };
      k.surumler = k.surumler.filter(function (s) { return s.gecerliAy < ay; }).concat([yeni]);
      k.istisnalar = istisnaTemizle(kalem.istisnalar, function (a) { return a >= ay; });
    } else {
      if (has(d, 'tutarK')) k.tutarK = d.tutarK;
      if (has(d, 'gun')) k.gun = d.gun;
      if (has(d, 'degisken')) k.degisken = !!d.degisken;
      k.surumler = [];
      k.istisnalar = istisnaTemizle(kalem.istisnalar, function () { return true; });
    }
    if (ortam && ortam.simdi) k.guncelleme = ortam.simdi;
    return k;
  }

  function takvimAylari(kalem, basAy, sinirAy) {
    var ust = kalem.bitisAy || sinirAy;
    return aylar(kalem, basAy, ust);
  }

  function kapsamSil(kalem, ay, kapsam, kayitlar) {
    kapsamDenetle(kapsam);
    var kendi = kayitlar ? kaleminKayitlari(kalem, kayitlar) : null;
    var adim = aralikAy(kalem.siklik);
    var sinir = tarih.ayEkle(ay, 120);
    if (kapsam === 'bu') {
      var k1 = Object.assign({}, kalem);
      k1.istisnalar = Object.assign({}, kalem.istisnalar || {});
      var zatenAtla = !!(k1.istisnalar[ay] && k1.istisnalar[ay].atla);
      k1.istisnalar[ay] = Object.assign({}, k1.istisnalar[ay] || {}, { atla: true });
      // H-Ş17 D7: kredide "bu ay atla" borcu düşürmez, bitişi bir dönem uzatır (banka ertelemesi gibi)
      if (kalem.kredi && kalem.bitisAy && !zatenAtla) k1.bitisAy = tarih.ayEkle(kalem.bitisAy, adim);
      return { kalem: k1, silinecekGerceklesmeAylari: kendi ? kendi.filter(function (g) { return g.ay === ay; }).map(function (g) { return g.ay; }) : [ay] };
    }
    if (kapsam === 'buVeSonraki') {
      var yeniBitis = tarih.ayEkle(ay, -adim);
      if (yeniBitis >= kalem.baslangicAy) {
        var k2 = Object.assign({}, kalem, { bitisAy: yeniBitis });
        var aylarS = kendi ? kendi.filter(function (g) { return g.ay >= ay; }).map(function (g) { return g.ay; }).sort()
          : takvimAylari(kalem, ay, sinir);
        return { kalem: k2, silinecekGerceklesmeAylari: aylarS };
      }
    }
    var hepsi = kendi ? kendi.map(function (g) { return g.ay; }).sort() : takvimAylari(kalem, kalem.baslangicAy, tarih.enBuyuk(sinir, tarih.ayEkle(kalem.baslangicAy, 120)));
    return { kalem: null, silinecekGerceklesmeAylari: hepsi };
  }

  function krediOzeti(kalem, kayitlar, bugun) {
    if (!kalem.kredi) throw new GGHata('krediDegil');
    var son = kalem.bitisAy || tarih.ayEkle(kalem.baslangicAy, (kalem.kredi.toplamAy - kalem.kredi.ilkSira) * aralikAy(kalem.siklik));
    var g = gerceklesmeler(kalem, kayitlar, kalem.baslangicAy, son);
    var odenen = 0, kalanK = 0, kalanAy = 0, aylik = null, sonTutar = null;
    g.forEach(function (x) {
      sonTutar = x.tutarK;
      if (x.durum === 'tamam') { odenen += 1; return; }
      kalanAy += 1;
      kalanK = para.topla([kalanK, x.tutarK || 0]);
      if (aylik === null) aylik = x.tutarK;
    });
    var odenenAy = (kalem.kredi.ilkSira - 1) + odenen;
    var toplamAy = kalem.kredi.toplamAy;
    return {
      toplamAy: toplamAy, odenenAy: odenenAy, kalanAy: kalanAy, kalanK: kalanK,
      aylikK: aylik !== null ? aylik : (sonTutar !== null ? sonTutar : (kalem.tutarK === undefined ? null : kalem.tutarK)),
      bitisAy: son, yuzde: para.yuzde(odenenAy, toplamAy)
    };
  }

  function kalanBorcK(kalem, kayitlar, bugun) {
    return kalem.kredi ? krediOzeti(kalem, kayitlar, bugun).kalanK : 0;
  }

  return Object.freeze({
    aralikAy: aralikAy, aylar: aylar, etkin: etkin, vade: vade, siraNo: siraNo, tahmin: tahmin,
    gerceklesmeler: gerceklesmeler, ilkAyOner: ilkAyOner, kapsamSecenekleri: kapsamSecenekleri,
    kapsamDuzenle: kapsamDuzenle, kapsamSil: kapsamSil, krediOzeti: krediOzeti, kalanBorcK: kalanBorcK
  });
}));
