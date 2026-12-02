/* Gelir Gider Takip - örnek veri (MIMARI E.4). Saf: tarihler ortam.bugun'e göre üretilir, her öğe ornek: true. */
(function (kok, fabrika) {
  if (typeof module === 'object' && module.exports) {
    module.exports = fabrika(function (ad) { return require('../core/' + ad + '.js'); });
  } else {
    kok.GG = kok.GG || {};
    kok.GG.ornek = fabrika(function (ad) { return kok.GG[ad]; });
  }
}(typeof self !== 'undefined' ? self : this, function (modul) {
  'use strict';

  function TL(lira, kurus) { return lira * 100 + (kurus || 0); }

  /**
   * Gerçekçi bir Türk aile verisi: emekli maaşı, kira geliri, kira, faturalar, kredi, iki kart, taksitler,
   * borç-alacak, gram altın ve tatil hedefi. Bütün tarihler bugüne göre; geçmiş aylar ödenmiş görünür.
   */
  function ornekOgeler(ortam) {
    var T = modul('tarih'), K = modul('kart'), TK = modul('taksit');
    var b = ortam.bugun;
    var s = ortam.simdi;
    var buAy = T.ayOf(b);
    var ay1 = T.ayEkle(buAy, -1), ay2 = T.ayEkle(buAy, -2);
    var ogeler = [];

    function oge(tip, id, alanlar) {
      var o = Object.assign({ id: id, tip: tip, olusturma: s, guncelleme: s, silindi: null, ornek: true }, alanlar);
      ogeler.push(o);
      return o;
    }
    function gun(n) { return T.gunEkle(b, n); }

    // ---------------------------------------------------------------- kartlar
    var bonus = oge('kart', ortam.yeniId('kr'), {
      ad: 'Bonus', banka: '', renk: 'yesil', son4: '4821', limitK: TL(40000), kesimGunu: 25, sonOdemeGunu: 5,
      durum: 'aktif', sira: 0
    });
    var world = oge('kart', ortam.yeniId('kr'), {
      ad: 'World', banka: '', renk: 'mor', son4: '7310', limitK: TL(15000), kesimGunu: 28, sonOdemeGunu: 8,
      durum: 'aktif', sira: 1
    });

    // ---------------------------------------------------------------- düzenli kalemler
    function duzenli(alanlar) {
      return oge('duzenli', ortam.yeniId('dz'), Object.assign({
        degisken: false, siklik: 'aylik', baslangicAy: ay2, bitisAy: null, surumler: [], istisnalar: {},
        kredi: null, hazirKalemId: null, not: '', etiketIdleri: []
      }, alanlar));
    }
    var emekli = duzenli({ tur: 'gelir', ad: 'Emekli maaşı', kategoriId: 'emekli', tutarK: TL(18500), gun: 1, hazirKalemId: 'emekli' });
    var kiraGeliri = duzenli({ tur: 'gelir', ad: 'Kira geliri', kategoriId: 'kiraGeliri', tutarK: TL(7500), gun: 5,
      hazirKalemId: 'kiraGeliri', not: 'Kadıköy daire' });
    var kira = duzenli({ tur: 'gider', ad: 'Kira', kategoriId: 'kira', tutarK: TL(9000), gun: 5, hazirKalemId: 'kira' });
    var elektrik = duzenli({ tur: 'gider', ad: 'Elektrik', kategoriId: 'fatura', tutarK: TL(900), degisken: true, gun: 12,
      hazirKalemId: 'elektrik' });
    var internet = duzenli({ tur: 'gider', ad: 'İnternet', kategoriId: 'fatura', tutarK: TL(450), gun: 15, hazirKalemId: 'internet' });
    var kredi = duzenli({ tur: 'gider', ad: 'İhtiyaç kredisi', kategoriId: 'kredi', tutarK: TL(2300), gun: 15,
      kredi: { toplamAy: 24, ilkSira: 8 }, bitisAy: T.ayEkle(ay2, 24 - 8) });

    function ode(kalem, ay, tutarK) {
      var vade = T.ayinGunu(ay, kalem.gun);
      if (vade > b) return;
      oge('gerceklesme', 'gercek:' + kalem.id + ':' + ay, {
        duzenliId: kalem.id, ay: ay, vade: vade, tutarK: tutarK == null ? kalem.tutarK : tutarK, odemeTarihi: vade
      });
    }
    [ay2, ay1].forEach(function (ay, i) {
      ode(emekli, ay); ode(kiraGeliri, ay); ode(kira, ay); ode(internet, ay); ode(kredi, ay);
      ode(elektrik, ay, i === 0 ? TL(842, 60) : TL(965, 30));
    });
    // Bu ay: vadesi gelmiş olanlar ödenmiş (örnek ekranda gecikmiş kalem görünmesin), gelmeyenler bekliyor.
    ode(emekli, buAy); ode(kiraGeliri, buAy); ode(kira, buAy); ode(internet, buAy); ode(kredi, buAy);
    ode(elektrik, buAy, TL(910, 40));

    // ---------------------------------------------------------------- tek kayıtlar (nakit / banka)
    function kayit(tur, kategoriId, tutarK, tarih, not) {
      return oge('kayit', ortam.yeniId('ky'), {
        tur: tur, tutarK: tutarK, kategoriId: kategoriId, tarih: tarih, kartId: null, ekstre: null,
        ekstreElle: false, duzeltmeler: [], not: not || '', etiketIdleri: []
      });
    }
    kayit('gider', 'market', TL(1250, 40), gun(-1), 'Haftalık alışveriş');
    kayit('gider', 'market', TL(860, 75), gun(-6), 'Pazar');
    kayit('gider', 'market', TL(2430), gun(-13), 'Haftalık alışveriş');
    kayit('gider', 'market', TL(1985, 50), gun(-24), '');
    kayit('gider', 'market', TL(2210), gun(-38), 'Haftalık alışveriş');
    kayit('gider', 'market', TL(1640, 25), gun(-52), '');
    kayit('gider', 'ulasim', TL(400), gun(-3), 'Kart dolumu');
    kayit('gider', 'ulasim', TL(400), gun(-30), 'Kart dolumu');
    kayit('gider', 'fatura', TL(385, 60), gun(-9), 'Su faturası');
    kayit('gider', 'saglik', TL(218, 90), gun(-16), 'Eczane');
    kayit('gelir', 'harclik', TL(3000), gun(-20), 'Oğlumdan');
    kayit('gider', 'saglik', TL(1500), gun(10), 'Diş kontrolü');   // planlı

    // ---------------------------------------------------------------- kart harcamaları
    function kartGunu(kart) {
      var t = gun(-2);
      return K.ekstreAyi(kart, t) === K.ekstreAyi(kart, b) ? t : b;
    }
    function kartKaydi(kart, kategoriId, tutarK, not) {
      var t = kartGunu(kart);
      return oge('kayit', ortam.yeniId('ky'), {
        tur: 'gider', tutarK: tutarK, kategoriId: kategoriId, tarih: t, kartId: kart.id, ekstre: K.ekstreAyi(kart, t),
        ekstreElle: false, duzeltmeler: [], not: not, etiketIdleri: []
      });
    }
    kartKaydi(bonus, 'giyim', TL(1850), 'Kışlık bot');
    kartKaydi(world, 'ulasim', TL(1100), 'Akaryakıt');

    // ---------------------------------------------------------------- taksitler
    function plan(kart, girdi) {
      var g = Object.assign({
        id: ortam.yeniId('tk'), kartId: kart.id, tur: 'alisveris', islemTarihi: b, anaparaK: null,
        kampanyaEkTaksit: 0, ertelemeAy: 0, ilkEkstre: null, faizli: false, aylikK: null, toplamK: null,
        elleTutarlar: null, farkFaiz: false, baslamis: null, not: '', etiketIdleri: [], ornek: true
      }, girdi);
      // ilkEkstre burada kullanıcı seçimi değil, hesaplanmış varsayılandır.
      var p = Object.assign({}, TK.planUret(g, kart, ortam), { ornek: true, silindi: null, ilkEkstreElle: false });
      ogeler.push(p);
      return p;
    }
    // H-Ş5: başlamış taksitin ilk satırı, son ödemesi henüz geçmemiş en eski ekstreye (kesim ayı anahtarı) düşer.
    var acikEkstre = K.ekstreAyi(bonus, b);
    var oncekiEkstre = T.ayEkle(acikEkstre, -1);
    var bonusIlkEkstre = K.sonOdemeTarihi(bonus, oncekiEkstre) >= b ? oncekiEkstre : acikEkstre;
    function baslamis(siradaki, aylikK) {
      return { siradaki: siradaki, aylikK: aylikK, odemeAyi: K.odemeAyi(bonus, bonusIlkEkstre) };
    }
    plan(bonus, { ad: 'Buzdolabı', kategoriId: 'ev', taksitSayisi: 6, ilkEkstre: bonusIlkEkstre, baslamis: baslamis(4, TL(3000)) });
    plan(bonus, { ad: 'Telefon', kategoriId: 'elektronik', taksitSayisi: 12, ilkEkstre: bonusIlkEkstre, baslamis: baslamis(9, TL(2500)) });
    plan(world, { ad: 'Okul alışverişi', kategoriId: 'giyim', islemTarihi: kartGunu(world), anaparaK: TL(2400), taksitSayisi: 3 });

    // ---------------------------------------------------------------- borç-alacak
    var ahmet = oge('kisi', ortam.yeniId('ks'), { ad: 'Ahmet Yılmaz' });
    var ayse = oge('kisi', ortam.yeniId('ks'), { ad: 'Ayşe Kaya' });
    oge('borc', ortam.yeniId('br'), {
      kisiId: ahmet.id, yon: 'alacak', tutarK: TL(3000), tarih: gun(-40), not: 'Araba tamiri için',
      odemeler: [{ id: ortam.yeniId('od'), tarih: gun(-10), tutarK: TL(1000) }]
    });
    oge('borc', ortam.yeniId('br'), {
      kisiId: ayse.id, yon: 'borc', tutarK: TL(1000), tarih: gun(-25), not: '',
      odemeler: [{ id: ortam.yeniId('od'), tarih: gun(-5), tutarK: TL(500) }]
    });

    // ---------------------------------------------------------------- birikim
    oge('hedef', ortam.yeniId('hd'), {
      ad: 'Tatil', hedefK: TL(20000), hedefAy: T.ayEkle(buAy, 6),
      hareketler: [
        { id: ortam.yeniId('ha'), tarih: gun(-50), tutarK: TL(5000) },
        { id: ortam.yeniId('ha'), tarih: gun(-30), tutarK: TL(5000) },
        { id: ortam.yeniId('ha'), tarih: gun(-10), tutarK: TL(2500) }
      ]
    });
    oge('varlik', ortam.yeniId('vr'), {
      tur: 'gramAltin', ad: 'Gram altın', miktarBin: 12000, birimFiyatK: TL(3150), fiyatTarihi: gun(-5)
    });

    return ogeler;
  }

  return Object.freeze({ ornekOgeler: ornekOgeler });
}));
