// GG.sabitler — sabit listeler, sınırlar, hata sınıfı (MIMARI B.5, D.2)
// SOZLESME-NOTU: D.2'ye ek olarak `MESAJLAR` (D.11 hata/not metin tablosu) ve `katla(s)` burada durur.
//   Neden: tarayıcıda dogrula.js, taksit.js ve rapor.js'ten SONRA yüklenir (A.3); taksit.onizleme
//   ve rapor.ara bu iki şeye ihtiyaç duyar. GG.dogrula.mesaj ve GG.dogrula.katla bunları kullanır.
(function (kok, fabrika) {
  if (typeof module === 'object' && module.exports) {
    module.exports = fabrika();
  } else {
    kok.GG = kok.GG || {};
    kok.GG.sabitler = fabrika();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function dondur(x) {
    if (x && typeof x === 'object' && !Object.isFrozen(x)) {
      Object.freeze(x);
      Object.keys(x).forEach(function (k) { dondur(x[k]); });
    }
    return x;
  }

  class GGHata extends Error {
    constructor(kod, sec) {
      super(String(kod));
      this.name = 'GGHata';
      this.kod = String(kod);
      if (sec && sec.alan !== undefined) this.alan = sec.alan;
      if (sec && sec.ek !== undefined) this.ek = sec.ek;
    }
  }

  // id, ad, tür, simge, renk (B.5 tablosu, sırasıyla)
  var KAT_TABLO = [
    ['market', 'Market', 'gider', 'cart', '#7C7AFF'],
    ['fatura', 'Fatura', 'gider', 'bolt', '#C9A66B'],
    ['kira', 'Kira', 'gider', 'home', '#C06CF2'],
    ['saglik', 'Sağlık', 'gider', 'heart', '#F06BA8'],
    ['ulasim', 'Ulaşım', 'gider', 'bus', '#2BC4C4'],
    ['giyim', 'Giyim', 'gider', 'shirt', '#9B8CFF'],
    ['ev', 'Ev', 'gider', 'sofa', '#8E9AAF'],
    ['elektronik', 'Elektronik', 'gider', 'phone', '#4FA3A5'],
    ['kuyum', 'Kuyum', 'gider', 'diamond', '#D4B483'],
    ['diger', 'Diğer', 'gider', 'dots', '#6E7681'],
    ['emekli', 'Emekli maaşı', 'gelir', 'brief', '#7C7AFF'],
    ['maas', 'Maaş', 'gelir', 'wallet', '#2BC4C4'],
    ['kiraGeliri', 'Kira geliri', 'gelir', 'home', '#C06CF2'],
    ['harclik', 'Harçlık', 'gelir', 'gift', '#9B8CFF'],
    ['hediye', 'Hediye', 'gelir', 'gift', '#F06BA8'],
    ['satis', 'Satış', 'gelir', 'tag', '#D4B483'],
    ['faiz', 'Faiz', 'gelir', 'pct', '#5F6BD6'],
    ['digerGelir', 'Diğer', 'gelir', 'dots', '#6E7681']
  ];
  var KATEGORILER = KAT_TABLO.map(function (s, i) {
    return { id: s[0], tip: 'kategori', ad: s[1], tur: s[2], simge: s[3], renk: s[4], yerlesik: true, sira: i };
  });

  var SISTEM_KATEGORILERI = {
    kartEkstresi: { id: 'kartEkstresi', ad: 'Kart ekstresi', simge: 'card', renk: '#5F6BD6', tur: 'sistem' },
    kredi: { id: 'kredi', ad: 'Kredi', simge: 'bank', renk: '#B98B6A', tur: 'sistem' },
    kartBorcu: { id: 'kartBorcu', ad: 'Kart borcu', simge: 'card', renk: '#A64DB5', tur: 'sistem' },
    faizMasraf: { id: 'faizMasraf', ad: 'Faiz ve masraf', simge: 'pct', renk: '#D08FB8', tur: 'sistem' }
  };

  // { id, ad, tur, kategoriId, simge, siklik, gun, degisken }
  function hk(id, ad, tur, kategoriId, simge, siklik, gun, degisken) {
    return { id: id, ad: ad, tur: tur, kategoriId: kategoriId, simge: simge, siklik: siklik, gun: gun, degisken: !!degisken };
  }
  var HAZIR_KALEMLER = [
    hk('kira', 'Kira', 'gider', 'kira', 'home', 'aylik', 1, false),
    hk('aidat', 'Aidat', 'gider', 'ev', 'sofa', 'aylik', 1, false),
    hk('elektrik', 'Elektrik', 'gider', 'fatura', 'bolt', 'aylik', 12, true),
    hk('su', 'Su', 'gider', 'fatura', 'drop', 'aylik', 12, true),
    hk('dogalgaz', 'Doğalgaz', 'gider', 'fatura', 'flame', 'aylik', 12, true),
    hk('internet', 'İnternet', 'gider', 'fatura', 'wifi', 'aylik', 15, false),
    hk('telefon', 'Telefon', 'gider', 'elektronik', 'phone', 'aylik', 15, false),
    hk('kyk', 'KYK', 'gider', 'diger', 'brief', 'aylik', 1, false),
    hk('emlakVergisi', 'Emlak vergisi', 'gider', 'diger', 'home', 'altiAylik', 15, false),
    hk('mtv', 'MTV', 'gider', 'ulasim', 'bus', 'altiAylik', 15, false),
    hk('kasko', 'Kasko / Sigorta', 'gider', 'diger', 'shield', 'yillik', 1, false),
    hk('okul', 'Okul', 'gider', 'diger', 'brief', 'aylik', 1, false),
    hk('maas', 'Maaş', 'gelir', 'maas', 'wallet', 'aylik', 1, false),
    hk('emekli', 'Emekli maaşı', 'gelir', 'emekli', 'brief', 'aylik', 1, false),
    hk('kiraGeliri', 'Kira geliri', 'gelir', 'kiraGeliri', 'home', 'aylik', 1, false),
    hk('ekGelir', 'Ek gelir', 'gelir', 'digerGelir', 'gift', 'aylik', 1, false)
  ];

  var SIKLIKLAR = {
    aylik: { ad: 'Her ay', kisa: 'Aylık', ay: 1 },
    ucAylik: { ad: '3 aylık', kisa: '3 aylık', ay: 3 },
    altiAylik: { ad: '6 aylık', kisa: '6 aylık', ay: 6 },
    yillik: { ad: 'Yıllık', kisa: 'Yıllık', ay: 12 }
  };

  var VARLIK_TURLERI = {
    gramAltin: { ad: 'Gram altın', birim: 'gr' },
    ceyrekAltin: { ad: 'Çeyrek altın', birim: 'adet' },
    yarimAltin: { ad: 'Yarım altın', birim: 'adet' },
    tamAltin: { ad: 'Tam altın', birim: 'adet' },
    dolar: { ad: 'Dolar', birim: '$' },
    euro: { ad: 'Euro', birim: '€' },
    diger: { ad: 'Diğer', birim: '' }
  };

  var KART_RENKLERI = ['yesil', 'mor', 'mavi', 'kirmizi', 'turuncu', 'lacivert', 'gri', 'altin'];
  var VARSAYILAN_ETIKETLER = ['Bayram', 'Tatil', 'Düğün'];

  var SINIR = {
    MAKS_TUTAR_K: 9999999999, TAKSIT_MIN: 2, TAKSIT_MAKS: 36, KAMPANYA_MAKS: 3, ERTELEME_MAKS: 3, NOT_MAKS: 100,
    ETIKET_MAKS: 20, UYARI_GUN: 7, YEDEK_UYARI_GUN: 7, COP_GUN: 30, GUNLUK_LISTE: 50, YINELENEN_DK: 10,
    FIYAT_ESKI_GUN: 3, AY_BASLANGIC_MAKS: 28, TARIH_YIL: 5, ESKI_TARIH_YIL: 1, GERI_AL_SURELERI: [10, 20, 30],
    HATIRLATMA_GUNLERI: [1, 3, 7, 14], KREDI_AY_MAKS: 360,
    VARLIK_DEGER_MAKS_K: 100000000000000   // H-Ş17 D5: bir varlığın TL değeri en çok 10¹⁴ kuruş
  };

  // D.11 mesaj tablosu (AKIS §2.2 metinleri birebir) ve yumuşak notlar
  var MESAJLAR = {
    E1: 'Tutarı yazın. Örnek: 125,50',
    E2: 'Tutar sıfırdan büyük olmalı.',
    E3: 'Bu tutar çok büyük. En çok 99.999.999,99 TL yazabilirsiniz.',
    E4: 'Bir kategori seçin.',
    E5: 'Seçtiğiniz kart artık yok. Başka bir ödeme şekli seçin.',
    E6: 'Tarihi seçin.',
    E7: 'Tarih bugünden en çok 5 yıl önce ya da 5 yıl sonra olabilir.',
    E8: 'Taksit sayısı 2 ile 36 arasında olmalı.',
    E9: 'Sıradaki taksit, toplam taksit sayısından büyük olamaz.',
    E10: 'Aylık taksit tutarını yazın.',
    E11: 'Not en çok 100 karakter olabilir.',
    E12: 'Taksitlerin toplamı {toplam}, alışveriş {alisveris}. Fark {fark}.',
    E13: "İade tutarı {sinir}'yi geçemez.",
    E14: 'Tutarı yazın.',
    E15: 'Kişinin adını yazın.',
    E16: 'Kalan borç {kalan}. Daha fazlasını yazamazsınız.',
    E17: 'Kartın adını yazın.',
    E18: 'Bu adda bir kartınız var. Başka bir ad yazın.',
    E19: 'Gün 1 ile 31 arasında olmalı.',
    E20: 'Limiti yazın.',
    E21: 'Kategorinin adını yazın.',
    E22: 'Bu adda bir kategori var.',
    E23: 'Hedef tutarını yazın.',
    E24: 'Bu dosya bir yedek dosyası gibi görünmüyor. Başka bir dosya seçin.',
    E25: 'Bu yedek uygulamanın daha yeni bir sürümünden. Önce uygulamayı güncelleyin.',
    E26: 'Bankanın söylediği aylık tutarı yazın.',
    E27: 'Aylık tutar × taksit, fiyattan az olamaz.',
    E28: 'Taksit sayısı en az {n} olmalı.',
    E29: 'Kalemin adını yazın.',
    E30: 'Hedefte {var} var. Daha fazlasını çekemezsiniz.',
    E31: 'Miktarı yazın. Örnek: 12,5',
    N1: 'Bu tarih bir yıldan eski: {tarih}. Doğru mu?',
    N2: 'Planlı kayıt: {tarih} tarihinde işlenir.',
    N3: 'Aylık tutar ile toplam uyuşmuyor.',
    N4: 'Taksitlerin toplamı {toplam}, alışveriş {alisveris}. Fark {fark}.',
    ekstreKesilmedi: 'Bu ekstre yarın kesinleşir.',
    taksitlendirmeGecti: 'Bu ekstrenin son ödeme günü geçti, taksitlendirilemez.',
    ekstreKapandi: 'Bu ekstre kapandı. Açık bir ekstre seçin.',
    sabitEkstredeSilinemez: 'Bu kayıt ödenmiş bir ekstrede. Bankadan iade geldiyse İade girin; tutar yanlışsa düzenleyin.',
    planArsivlenmeli: 'Bu taksitlerin hepsi ödendi. Silmek yerine listeden kaldırabilirsiniz.',
    taksitlendirmeBasladi: "Bu taksitlendirme başladı, silinemez. Bankayla kapattıysanız Erken kapat'ı seçin.",
    islemBuPlandaYok: 'Bu işlem bankadan taksitlendirilmiş borçta ya da nakit avansta yapılamaz. Bankayla kapattıysanız Erken kapat seçin.',
    nakitAvansBasladi: "Bu nakit avansın ödemesi başladı, silinemez. Bankayla kapattıysanız Erken kapat'ı seçin.",
    planBekliyor: 'Bu planın ödemesi süren tutarı var. Ekstresi ödenince listeden kaldırabilirsiniz.',
    acikSatirVar: 'Ödenmemiş taksit var; önce onları silin ya da erken kapatın.',
    zatenArsivde: 'Bu taksit zaten listeden kaldırılmış.',
    kartKaydiDegil: 'Bu kayıt kartla yapılmamış.',
    taksitlendirmeFazla: 'Taksitlendirilen tutar ekstre borcundan fazla olamaz.',
    varlikCokBuyuk: 'Bu varlığın değeri çok büyük. Miktarı ya da fiyatı kontrol edin.',
    // VERİ ve çekirdek işlem hataları (GGHata kodları; arayüz dogrula.mesaj(kod) ile gösterir)
    borcYok: 'Bu ekstrede ödenecek borç yok.',
    yok: 'Bu kayıt artık yok.',
    adUzun: 'Ad çok uzun.',
    adYok: 'Adı yazın.',
    etiketYok: 'Seçtiğiniz etiket artık yok.',
    gecersizTutar: 'Tutar okunamadı. Örnek: 125,50',
    gecersizAlan: 'Bu ayar değiştirilemez.',
    gecersizDeger: 'Bu değer kullanılamaz.',
    idYok: 'Kayıt hazırlanamadı. Pencereyi kapatıp yeniden deneyin.',
    gecersizAy: 'Ay seçimi geçersiz.',
    gecersizTarih: 'Tarih geçersiz.',
    gecersizGun: 'Gün 1 ile 31 arasında olmalı.',
    gecersizSayi: 'Taksit sayısı 2 ile 36 arasında olmalı.',
    secimYok: 'Kayıt seçilmedi.',
    planliDegil: 'Bu kayıt planlı değil.',
    islemYok: 'Bu işlem yapılamaz.',
    kategoriDegismez: 'Bu kaydın kategorisi değiştirilemez.',
    odemeTuruYok: 'Ödeme şeklini seçin: Tamamı ya da Bir kısmı.',
    zatenOdendi: 'Bu ekstre zaten ödenmiş.',
    odemeYok: 'Bu ekstrede ödeme yok.',
    zatenTaksitli: 'Bu ekstre zaten taksitlendirilmiş.',
    ilkEkstreHatali: 'İlk taksitin ekstresi bulunamadı. Yeniden deneyin.',
    gecersizRenk: 'Kart rengini seçin.',
    gecersizSon4: 'Kartın son 4 hanesini yazın ya da boş bırakın.',
    planVar: 'Bu kartta taksit var. Kartı silerken kayıtları nakite taşıyamazsınız.',
    turDegismez: 'Kaydın türü (gelir/gider) değiştirilemez.',
    silinemez: 'Bu kategori silinemez.',
    ayDisinda: 'Bu ay bu kalemin ödeme ayı değil.',
    atlandi: 'Bu ay atlanmış. Önce atlamayı geri alın.',
    tutarYok: 'Önce tutarı girin.',
    ornekVar: 'Örnek kayıtlar zaten yüklü.',
    kesilmedi: 'Bu ekstre yarın kesinleşir.',
    durumUygunDegil: 'Bu taksit planı artık değiştirilemez.',
    acikTaksitYok: 'Açık taksit kalmadı.',
    kilitli: 'Bu taksit ekstreye girdi; değiştirilemez. Fark varsa bankadaki tutarla eşitleyin.',
    iadeFazla: 'İade tutarı kalan alışveriş tutarını geçemez.',
    sayiAz: 'Taksit sayısı ekstreye girmiş taksitlerden az olamaz.',
    tutarAzTaksit: 'Tutar, taksit sayısından az olamaz.',
    faizEksi: 'Aylık tutar × taksit, fiyattan az olamaz.',
    faizFazla: 'Faiz tutarı taksitlerden büyük olamaz.',
    fazlaOdeme: 'Ödeme kalan borcu geçemez.',
    ekstreAyiGerekli: 'Taksitlendirilen ekstre seçilmedi.',
    satirYok: 'Bu taksit bulunamadı.',
    kayitYok: 'Bu kayıt artık yok.',
    planYok: 'Bu taksit planı artık yok.',
    kartYok: 'Seçtiğiniz kart artık yok.',
    tasma: 'Tutar hesaplanamayacak kadar büyük.'
  };

  // D.11 katla: trim, ardışık boşluk tek, toLocaleLowerCase('tr'), 'ı'→'i'
  function katla(s) {
    return String(s == null ? '' : s).trim().replace(/\s+/g, ' ').toLocaleLowerCase('tr').replace(/ı/g, 'i');
  }

  function kategori(durum, id) {
    if (id == null) return null;
    var liste = durum && Array.isArray(durum.kategoriler) ? durum.kategoriler : KATEGORILER;
    for (var i = 0; i < liste.length; i++) if (liste[i].id === id) return liste[i];
    if (Object.prototype.hasOwnProperty.call(SISTEM_KATEGORILERI, id)) return SISTEM_KATEGORILERI[id];
    return null;
  }

  function siklikAy(siklik) {
    if (!Object.prototype.hasOwnProperty.call(SIKLIKLAR, siklik)) throw new GGHata('gecersizSiklik', { alan: 'siklik' });
    return SIKLIKLAR[siklik].ay;
  }

  return Object.freeze({
    KATEGORILER: dondur(KATEGORILER),
    SISTEM_KATEGORILERI: dondur(SISTEM_KATEGORILERI),
    HAZIR_KALEMLER: dondur(HAZIR_KALEMLER),
    SIKLIKLAR: dondur(SIKLIKLAR),
    VARLIK_TURLERI: dondur(VARLIK_TURLERI),
    KART_RENKLERI: dondur(KART_RENKLERI),
    VARSAYILAN_ETIKETLER: dondur(VARSAYILAN_ETIKETLER),
    SINIR: dondur(SINIR),
    MESAJLAR: dondur(MESAJLAR),
    GGHata: GGHata,
    kategori: kategori,
    siklikAy: siklikAy,
    katla: katla
  });
}));
