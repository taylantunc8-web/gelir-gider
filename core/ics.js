// GG.ics — takvim dosyası (.ics, RFC 5545) (MIMARI D.12)
// SOZLESME-NOTU (ics.js):
//  1. Bitişi olan düzenli kalemde RRULE sonu UNTIL yerine COUNT ile yazılır (şef görevi: "RRULE COUNT").
//     COUNT = ilk vadeden bitisAy'a kadar takvimdeki tekrar sayısı (atlanan aylar dahil; onlar EXDATE ile çıkar).
//  2. kartOge(kart, bugun) ve kayitOge(kayit, durum?) birer ek parametre alır: kart son ödemesinin ilk tarihi
//     bugüne göre bulunur (bugun verilmezse GGHata('bugunGerekli')); kayıt özetine kategori adı durumdan yazılır
//     (durum verilmezse 'Planlı kayıt'). kayitOge uid = 'kayit-' + id + '@gelirgider'.
//  3. Düzenli kalemde kural günü ilk vadenin etkin günüdür; sonraki sürüm/istisna gün değişiklikleri takvime yansımaz.
//  4. EXDATE her tarih için ayrı satır yazılır (EXDATE;VALUE=DATE:YYYYMMDD).
(function (kok, fabrika) {
  if (typeof module === 'object' && module.exports) {
    module.exports = fabrika(require('./sabitler.js'), require('./para.js'), require('./tarih.js'), require('./tekrar.js'));
  } else {
    kok.GG = kok.GG || {};
    kok.GG.ics = fabrika(kok.GG.sabitler, kok.GG.para, kok.GG.tarih, kok.GG.tekrar);
  }
}(typeof self !== 'undefined' ? self : this, function (sabitler, para, tarih, tekrar) {
  'use strict';
  var GGHata = sabitler.GGHata;
  var FREKANS = { aylik: 'FREQ=MONTHLY', ucAylik: 'FREQ=MONTHLY;INTERVAL=3', altiAylik: 'FREQ=MONTHLY;INTERVAL=6', yillik: 'FREQ=YEARLY' };
  var PENCERE_AY = 240;

  function gunKurali(gun) {
    if (gun === 'son') return 'BYMONTHDAY=-1';
    if (gun === 29) return 'BYMONTHDAY=28,29;BYSETPOS=-1';
    if (gun === 30) return 'BYMONTHDAY=28,29,30;BYSETPOS=-1';
    if (gun === 31) return 'BYMONTHDAY=28,29,30,31;BYSETPOS=-1';
    if (!Number.isSafeInteger(gun) || gun < 1 || gun > 31) throw new GGHata('gecersizGun');
    return 'BYMONTHDAY=' + gun;
  }
  function ymd(t) { return t.replace(/-/g, ''); }

  function sabitMi(kalem) {
    if (kalem.degisken || kalem.tutarK === null || kalem.tutarK === undefined) return false;
    if ((kalem.surumler || []).length > 0) return false;
    var ist = kalem.istisnalar || {};
    return !Object.keys(ist).some(function (a) { return ist[a] && ist[a].tutarK !== undefined; });
  }

  function duzenliOge(kalem, bugun) {
    var buAy = tarih.ayOf(bugun);
    var adaylar = tekrar.aylar(kalem, buAy, tarih.ayEkle(buAy, PENCERE_AY));
    var ilkAy = null;
    for (var i = 0; i < adaylar.length; i++) {
      var e = tekrar.etkin(kalem, adaylar[i]);
      if (!e.atla && tarih.ayinGunu(adaylar[i], e.gun) >= bugun) { ilkAy = adaylar[i]; break; }
    }
    if (ilkAy === null) return null;
    var gun = tekrar.etkin(kalem, ilkAy).gun;
    var kural = FREKANS[kalem.siklik];
    if (!kural) throw new GGHata('gecersizSiklik');
    if (kalem.siklik === 'yillik') kural += ';BYMONTH=' + tarih.ayParcala(ilkAy).ay;
    kural += ';' + gunKurali(gun);
    var sonAy = kalem.bitisAy || tarih.ayEkle(ilkAy, PENCERE_AY);
    var takvim = tekrar.aylar(kalem, ilkAy, sonAy);
    if (kalem.bitisAy) kural += ';COUNT=' + takvim.length;
    var haric = takvim.filter(function (a) { return a !== ilkAy && tekrar.etkin(kalem, a).atla; })
      .map(function (a) { return tarih.ayinGunu(a, gun); });
    return {
      uid: kalem.id + '@gelirgider',
      ozet: kalem.ad + (sabitMi(kalem) ? ' ' + para.tl(kalem.tutarK) : ''),
      aciklama: kalem.not ? kalem.not : null,
      baslangic: tarih.ayinGunu(ilkAy, gun),
      kural: kural,
      haric: haric
    };
  }

  function kartOge(k, bugun) {
    if (!tarih.gecerliMi(bugun)) throw new GGHata('bugunGerekli');
    var buAy = tarih.ayOf(bugun);
    var t = tarih.ayinGunu(buAy, k.sonOdemeGunu);
    if (t < bugun) t = tarih.ayinGunu(tarih.ayEkle(buAy, 1), k.sonOdemeGunu);
    return { uid: 'kart-' + k.id + '@gelirgider', ozet: k.ad + ' kart son ödeme', aciklama: null, baslangic: t, kural: 'FREQ=MONTHLY;' + gunKurali(k.sonOdemeGunu), haric: [] };
  }

  function ekstreOge(k, ekstre) {
    return {
      uid: 'ekstre-' + ekstre.kartId + '-' + ekstre.ay + '@gelirgider',
      ozet: k.ad + ' kart ekstresi ' + para.tl(ekstre.kalanK), aciklama: null,
      baslangic: ekstre.sonOdemeTarihi, kural: null, haric: []
    };
  }

  function kayitOge(kayit, durum) {
    var kat = durum ? sabitler.kategori(durum, kayit.kategoriId) : null;
    return {
      uid: 'kayit-' + kayit.id + '@gelirgider',
      ozet: (kat ? kat.ad : 'Planlı kayıt') + ' ' + para.tl(kayit.tutarK),
      aciklama: kayit.not ? kayit.not : null, baslangic: kayit.tarih, kural: null, haric: []
    };
  }

  function kacis(s) {
    return String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r\n|\r|\n/g, '\\n');
  }

  function sekizli(cp) { return cp < 0x80 ? 1 : cp < 0x800 ? 2 : cp < 0x10000 ? 3 : 4; }
  function katla(satir) {
    var parcalar = [], cur = '', n = 0;
    Array.from(satir).forEach(function (ch) {
      var b = sekizli(ch.codePointAt(0));
      if (n + b > 75) { parcalar.push(cur); cur = ' '; n = 1; }
      cur += ch; n += b;
    });
    parcalar.push(cur);
    return parcalar.join('\r\n');
  }

  function damga(simdi) {
    var m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(\.\d+)?Z$/.exec(String(simdi));
    if (!m) throw new GGHata('gecersizZaman');
    return m[1] + m[2] + m[3] + 'T' + m[4] + m[5] + m[6] + 'Z';
  }

  function olustur(ogeler, hatirlatGun, simdi) {
    if (sabitler.SINIR.HATIRLATMA_GUNLERI.indexOf(hatirlatGun) < 0) throw new GGHata('gecersizGun', { alan: 'gun' });
    var st = damga(simdi);
    var L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Gelir Gider Takip//TR', 'CALSCALE:GREGORIAN'];
    ogeler.forEach(function (o) {
      L.push('BEGIN:VEVENT', 'UID:' + o.uid, 'DTSTAMP:' + st,
        'DTSTART;VALUE=DATE:' + ymd(o.baslangic), 'DTEND;VALUE=DATE:' + ymd(tarih.gunEkle(o.baslangic, 1)),
        'SUMMARY:' + kacis(o.ozet));
      if (o.aciklama) L.push('DESCRIPTION:' + kacis(o.aciklama));
      if (o.kural) L.push('RRULE:' + o.kural);
      (o.haric || []).forEach(function (h) { L.push('EXDATE;VALUE=DATE:' + ymd(h)); });
      L.push('BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + kacis(o.ozet), 'TRIGGER:-P' + hatirlatGun + 'D', 'END:VALARM', 'END:VEVENT');
    });
    L.push('END:VCALENDAR');
    return L.map(katla).join('\r\n') + '\r\n';
  }

  function dosyaAdi(tek) { return tek ? 'odeme.ics' : 'odemeler.ics'; }

  function tumOdemeler(durum, bugun) {
    var c = [];
    (durum.duzenliler || []).forEach(function (k) { var o = duzenliOge(k, bugun); if (o) c.push(o); });
    (durum.kartlar || []).forEach(function (k) { if (k.durum === 'aktif') c.push(kartOge(k, bugun)); });
    (durum.kayitlar || []).forEach(function (k) { if (!k.kartId && k.tarih > bugun) c.push(kayitOge(k, durum)); });
    return c;
  }

  return Object.freeze({
    duzenliOge: duzenliOge, kartOge: kartOge, ekstreOge: ekstreOge, kayitOge: kayitOge,
    olustur: olustur, dosyaAdi: dosyaAdi, tumOdemeler: tumOdemeler
  });
}));
