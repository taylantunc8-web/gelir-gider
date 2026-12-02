// GG.tarih — saat diliminden bağımsız tarih aritmetiği ve Türkçe adlar (MIMARI D.4)
// Bütün hesap tam sayı gün numarasıyla (1970-01-01 = 0) yapılır; Date yalnız cihazBugun'da kullanılır.
(function (kok, fabrika) {
  if (typeof module === 'object' && module.exports) {
    module.exports = fabrika(require('./sabitler.js'));
  } else {
    kok.GG = kok.GG || {};
    kok.GG.tarih = fabrika(kok.GG.sabitler);
  }
}(typeof self !== 'undefined' ? self : this, function (sabitler) {
  'use strict';
  var GGHata = sabitler.GGHata;

  var AY_ADLARI = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
  var AY_KISA = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];
  var GUN_ADLARI = ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar'];
  var GUN_KISA = ['Pt', 'Sa', 'Ça', 'Pe', 'Cu', 'Ct', 'Pz'];
  var AY_AYRILMA = ["Ocak'tan", "Şubat'tan", "Mart'tan", "Nisan'dan", "Mayıs'tan", "Haziran'dan", "Temmuz'dan", "Ağustos'tan", "Eylül'den", "Ekim'den", "Kasım'dan", "Aralık'tan"];
  var AY_YONELME = ["Ocak'a", "Şubat'a", "Mart'a", "Nisan'a", "Mayıs'a", "Haziran'a", "Temmuz'a", "Ağustos'a", "Eylül'e", "Ekim'e", "Kasım'a", "Aralık'a"];
  var AY_BULUNMA = ["Ocak'ta", "Şubat'ta", "Mart'ta", "Nisan'da", "Mayıs'ta", "Haziran'da", "Temmuz'da", "Ağustos'ta", "Eylül'de", "Ekim'de", "Kasım'da", "Aralık'ta"];

  var TARIH_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
  var AY_RE = /^(\d{4})-(\d{2})$/;

  function sayiOku(s) { var n = 0; for (var i = 0; i < s.length; i++) n = n * 10 + (s.charCodeAt(i) - 48); return n; }
  function iki(n) { return n < 10 ? '0' + n : String(n); }
  function dort(n) { var s = String(n); while (s.length < 4) s = '0' + s; return s; }
  function tamMi(n) { return Number.isSafeInteger(n); }
  function mod(a, b) { var r = a % b; return r < 0 ? r + b : (r === 0 ? 0 : r); }
  function tabanBol(a, b) { return (a - mod(a, b)) / b; }

  function artikMi(yil) { return (yil % 4 === 0 && yil % 100 !== 0) || yil % 400 === 0; }
  function gunSayisiYA(yil, ay) {
    if (ay === 2) return artikMi(yil) ? 29 : 28;
    return (ay === 4 || ay === 6 || ay === 9 || ay === 11) ? 30 : 31;
  }

  function gecerliMi(t) {
    if (typeof t !== 'string') return false;
    var m = TARIH_RE.exec(t);
    if (!m) return false;
    var y = sayiOku(m[1]), a = sayiOku(m[2]), g = sayiOku(m[3]);
    return y >= 1 && a >= 1 && a <= 12 && g >= 1 && g <= gunSayisiYA(y, a);
  }
  function ayGecerliMi(a) {
    if (typeof a !== 'string') return false;
    var m = AY_RE.exec(a);
    if (!m) return false;
    var y = sayiOku(m[1]), ay = sayiOku(m[2]);
    return y >= 1 && ay >= 1 && ay <= 12;
  }
  function tarihDenetle(t) { if (!gecerliMi(t)) throw new GGHata('gecersizTarih', { ek: { deger: t } }); }
  function ayDenetle(a) { if (!ayGecerliMi(a)) throw new GGHata('gecersizAy', { ek: { deger: a } }); }

  function parcala(t) {
    tarihDenetle(t);
    return { yil: sayiOku(t.slice(0, 4)), ay: sayiOku(t.slice(5, 7)), gun: sayiOku(t.slice(8, 10)) };
  }
  function ayParcala(a) {
    ayDenetle(a);
    return { yil: sayiOku(a.slice(0, 4)), ay: sayiOku(a.slice(5, 7)) };
  }
  function yap(yil, ay, gun) {
    if (!tamMi(yil) || !tamMi(ay) || !tamMi(gun) || yil < 1 || yil > 9999 || ay < 1 || ay > 12 || gun < 1 || gun > gunSayisiYA(yil, ay)) {
      throw new GGHata('gecersizTarih', { ek: { yil: yil, ay: ay, gun: gun } });
    }
    return dort(yil) + '-' + iki(ay) + '-' + iki(gun);
  }
  function ayYap(yil, ay) {
    if (!tamMi(yil) || !tamMi(ay) || yil < 1 || yil > 9999 || ay < 1 || ay > 12) throw new GGHata('gecersizAy', { ek: { yil: yil, ay: ay } });
    return dort(yil) + '-' + iki(ay);
  }
  function ayinGunSayisi(a) { var p = ayParcala(a); return gunSayisiYA(p.yil, p.ay); }

  function etkinGun(gun, a) {
    var n = ayinGunSayisi(a);
    if (gun === 'son') return n;
    if (!tamMi(gun) || gun < 1 || gun > 31) throw new GGHata('gecersizGun', { ek: { deger: gun } });
    return gun < n ? gun : n;
  }
  function ayinGunu(a, gun) { var p = ayParcala(a); return yap(p.yil, p.ay, etkinGun(gun, a)); }

  function ayOf(t) { tarihDenetle(t); return t.slice(0, 7); }
  function gunOf(t) { tarihDenetle(t); return sayiOku(t.slice(8, 10)); }
  function yilOf(x) {
    if (!gecerliMi(x) && !ayGecerliMi(x)) throw new GGHata('gecersizTarih', { ek: { deger: x } });
    return sayiOku(x.slice(0, 4));
  }

  function ayEkle(a, n) {
    if (!tamMi(n)) throw new GGHata('gecersizSayi');
    var p = ayParcala(a);
    var top = p.yil * 12 + (p.ay - 1) + n;
    return ayYap(tabanBol(top, 12), mod(top, 12) + 1);
  }
  function tarihAyEkle(t, n) {
    var p = parcala(t);
    var a = ayEkle(ayYap(p.yil, p.ay), n);
    var gs = ayinGunSayisi(a);
    var q = ayParcala(a);
    return yap(q.yil, q.ay, p.gun < gs ? p.gun : gs);
  }

  // Sivil takvim ↔ gün numarası (H. Hinnant algoritması, yalnız tam sayı)
  function gunNoYAG(y, m, d) {
    y -= m <= 2 ? 1 : 0;
    var era = tabanBol(y, 400);
    var yoe = y - era * 400;
    var mp = m > 2 ? m - 3 : m + 9;
    var doy = tabanBol(153 * mp + 2, 5) + d - 1;
    var doe = yoe * 365 + tabanBol(yoe, 4) - tabanBol(yoe, 100) + doy;
    return era * 146097 + doe - 719468;
  }
  function gunNo(t) { var p = parcala(t); return gunNoYAG(p.yil, p.ay, p.gun); }
  function gundenTarih(no) {
    if (!tamMi(no)) throw new GGHata('gecersizSayi');
    var z = no + 719468;
    var era = tabanBol(z, 146097);
    var doe = z - era * 146097;
    var yoe = tabanBol(doe - tabanBol(doe, 1460) + tabanBol(doe, 36524) - tabanBol(doe, 146096), 365);
    var y = yoe + era * 400;
    var doy = doe - (365 * yoe + tabanBol(yoe, 4) - tabanBol(yoe, 100));
    var mp = tabanBol(5 * doy + 2, 153);
    var d = doy - tabanBol(153 * mp + 2, 5) + 1;
    var m = mp < 10 ? mp + 3 : mp - 9;
    return yap(y + (m <= 2 ? 1 : 0), m, d);
  }
  function gunEkle(t, n) { if (!tamMi(n)) throw new GGHata('gecersizSayi'); return gundenTarih(gunNo(t) + n); }
  function gunFarki(a, b) { return gunNo(b) - gunNo(a); }
  function ayFarki(a, b) {
    var p = ayParcala(a), q = ayParcala(b);
    return (q.yil * 12 + q.ay) - (p.yil * 12 + p.ay);
  }
  function enBuyuk(a, b) { return a >= b ? a : b; }
  function enKucuk(a, b) { return a <= b ? a : b; }
  function aralikta(t, bas, bit) { return bas <= t && t <= bit; }
  function haftaGunu(t) { return mod(gunNo(t) + 3, 7); }   // 1970-01-01 Perşembe; 0 = Pazartesi

  function cihazBugun(d) {
    var x = d === undefined ? new Date() : d; // DENETIM-IZIN: cihaz yerel bugunu
    return yap(x.getFullYear(), x.getMonth() + 1, x.getDate());
  }

  // ---- Türkçe metinler ----
  function ayAdi(a, bugun) {
    var p = ayParcala(a);
    var ad = AY_ADLARI[p.ay - 1];
    if (bugun !== undefined && bugun !== null && yilOf(bugun) !== p.yil) ad += ' ' + p.yil;
    return ad;
  }
  function ayAdiYilli(a) { var p = ayParcala(a); return AY_ADLARI[p.ay - 1] + ' ' + p.yil; }
  function kisaTarih(t, bugun) {
    var p = parcala(t);
    var s = p.gun + ' ' + AY_ADLARI[p.ay - 1];
    if (bugun !== undefined && bugun !== null && yilOf(bugun) !== p.yil) s += ' ' + p.yil;
    return s;
  }
  function uzunTarih(t) {
    var p = parcala(t);
    return p.gun + ' ' + AY_ADLARI[p.ay - 1] + ' ' + p.yil + ', ' + GUN_ADLARI[haftaGunu(t)];
  }
  function gunMetni(t, bugun) {
    var n = gunFarki(bugun, t);
    if (n < 0) return (-n) + ' gün gecikti';
    if (n === 0) return 'bugün';
    if (n === 1) return 'yarın';
    return n + ' gün sonra';
  }

  // sayiEki: sayının okunuşundaki son sözcüğe göre ek (D.4 tablosu)
  var BIRLER = ['sıfır', 'bir', 'iki', 'üç', 'dört', 'beş', 'altı', 'yedi', 'sekiz', 'dokuz'];
  var ONLAR = [null, 'on', 'yirmi', 'otuz', 'kırk', 'elli', 'altmış', 'yetmiş', 'seksen', 'doksan'];
  var EKLER = {
    'sıfır': ['ı', 'dan', 'a', 'da'], 'bir': ['i', 'den', 'e', 'de'], 'iki': ['si', 'den', 'ye', 'de'],
    'üç': ['ü', 'ten', 'e', 'te'], 'dört': ['ü', 'ten', 'e', 'te'], 'beş': ['i', 'ten', 'e', 'te'],
    'altı': ['sı', 'dan', 'ya', 'da'], 'yedi': ['si', 'den', 'ye', 'de'], 'sekiz': ['i', 'den', 'e', 'de'],
    'dokuz': ['u', 'dan', 'a', 'da'], 'on': ['u', 'dan', 'a', 'da'], 'yirmi': ['si', 'den', 'ye', 'de'],
    'otuz': ['u', 'dan', 'a', 'da'], 'kırk': ['ı', 'tan', 'a', 'ta'], 'elli': ['si', 'den', 'ye', 'de'],
    'altmış': ['ı', 'tan', 'a', 'ta'], 'yetmiş': ['i', 'ten', 'e', 'te'], 'seksen': ['i', 'den', 'e', 'de'],
    'doksan': ['ı', 'dan', 'a', 'da'], 'yüz': ['ü', 'den', 'e', 'de'], 'bin': ['i', 'den', 'e', 'de'],
    'milyon': ['u', 'dan', 'a', 'da']
  };
  var EK_SIRA = { iyelik: 0, ayrilma: 1, yonelme: 2, bulunma: 3 };
  function sonSozcuk(n) {
    if (n === 0) return 'sıfır';
    if (n % 10 !== 0) return BIRLER[n % 10];
    if (n % 100 !== 0) return ONLAR[(n % 100) / 10];
    if (n % 1000 !== 0) return 'yüz';
    if (n % 1000000 !== 0) return 'bin';
    return 'milyon';
  }
  function sayiEki(n, tur) {
    if (!tamMi(n) || n < 0) throw new GGHata('gecersizSayi');
    if (!Object.prototype.hasOwnProperty.call(EK_SIRA, tur)) throw new GGHata('gecersizSecenek', { alan: 'tur' });
    return "'" + EKLER[sonSozcuk(n)][EK_SIRA[tur]];
  }

  function aralikMetni(a1, a2) {
    var p = ayParcala(a1), q = ayParcala(a2);
    if (a1 === a2) return AY_ADLARI[p.ay - 1];
    var fark = ayFarki(a1, a2);
    if (p.yil === q.yil && fark >= 0 && fark < 12) return AY_AYRILMA[p.ay - 1] + ' ' + AY_YONELME[q.ay - 1];
    return AY_ADLARI[p.ay - 1] + ' ' + p.yil + sayiEki(p.yil, 'ayrilma') + ' ' + AY_ADLARI[q.ay - 1] + ' ' + q.yil + sayiEki(q.yil, 'yonelme');
  }

  function ggaayyyy(t) { var p = parcala(t); return iki(p.gun) + '.' + iki(p.ay) + '.' + dort(p.yil); }

  return Object.freeze({
    gecerliMi: gecerliMi, ayGecerliMi: ayGecerliMi, parcala: parcala, ayParcala: ayParcala, yap: yap, ayYap: ayYap,
    artikMi: artikMi, ayinGunSayisi: ayinGunSayisi, etkinGun: etkinGun, ayinGunu: ayinGunu,
    ayOf: ayOf, gunOf: gunOf, yilOf: yilOf, ayEkle: ayEkle, tarihAyEkle: tarihAyEkle, gunEkle: gunEkle,
    gunNo: gunNo, gundenTarih: gundenTarih, gunFarki: gunFarki, ayFarki: ayFarki,
    enBuyuk: enBuyuk, enKucuk: enKucuk, aralikta: aralikta, haftaGunu: haftaGunu, cihazBugun: cihazBugun,
    AY_ADLARI: Object.freeze(AY_ADLARI), AY_KISA: Object.freeze(AY_KISA), GUN_ADLARI: Object.freeze(GUN_ADLARI),
    GUN_KISA: Object.freeze(GUN_KISA), AY_AYRILMA: Object.freeze(AY_AYRILMA), AY_YONELME: Object.freeze(AY_YONELME),
    AY_BULUNMA: Object.freeze(AY_BULUNMA),
    ayAdi: ayAdi, ayAdiYilli: ayAdiYilli, kisaTarih: kisaTarih, uzunTarih: uzunTarih, gunMetni: gunMetni,
    aralikMetni: aralikMetni, sayiEki: sayiEki, ggaayyyy: ggaayyyy
  });
}));
