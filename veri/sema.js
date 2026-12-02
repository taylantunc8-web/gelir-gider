/* Gelir Gider Takip - veri şeması (MIMARI B, C.6, E.4). Saf; IndexedDB'ye dokunmaz. */
(function (kok, fabrika) {
  if (typeof module === 'object' && module.exports) {
    module.exports = fabrika(require('../core/sabitler.js'));
  } else {
    kok.GG = kok.GG || {};
    kok.GG.sema = fabrika(kok.GG.sabitler);
  }
}(typeof self !== 'undefined' ? self : this, function (sabitler) {
  'use strict';

  var SEMA_SURUMU = 1;
  var TIPLER = Object.freeze(['ayarlar', 'bakiye', 'kategori', 'etiket', 'kart', 'kayit', 'taksit', 'ekstre',
    'duzenli', 'gerceklesme', 'kisi', 'borc', 'varlik', 'hedef']);
  var DIZI_ADI = Object.freeze({
    kategori: 'kategoriler', etiket: 'etiketler', kart: 'kartlar', kayit: 'kayitlar', taksit: 'taksitler',
    ekstre: 'ekstreler', duzenli: 'duzenliler', gerceklesme: 'gerceklesmeler', kisi: 'kisiler', borc: 'borclar',
    varlik: 'varliklar', hedef: 'hedefler'
  });
  var MAKS_TUTAR_K = (sabitler && sabitler.SINIR && sabitler.SINIR.MAKS_TUTAR_K) || 9999999999;
  var YASAK_ANAHTAR = { '__proto__': 1, 'constructor': 1, 'prototype': 1 };

  // ---------------------------------------------------------------- genel yardımcılar
  function duzNesneMi(x) {
    if (x === null || typeof x !== 'object' || Array.isArray(x)) return false;
    var p = Object.getPrototypeOf(x);
    return p === Object.prototype || p === null;
  }

  function dondur(x) {
    if (x === null || typeof x !== 'object' || Object.isFrozen(x)) return x;
    Object.freeze(x);
    var anahtarlar = Object.keys(x);
    for (var i = 0; i < anahtarlar.length; i++) dondur(x[anahtarlar[i]]);
    return x;
  }

  /** JSON benzeri değerin derin kopyası (dondurulmamış). */
  function kopya(x) {
    if (x === null || typeof x !== 'object') return x;
    if (Array.isArray(x)) return x.map(kopya);
    var y = {};
    var a = Object.keys(x);
    for (var i = 0; i < a.length; i++) {
      var v = x[a[i]];
      if (v === undefined || typeof v === 'function') continue;
      y[a[i]] = kopya(v);
    }
    return y;
  }

  /** Anahtarları sıralı, boşluksuz JSON. undefined alanlar atlanır (JSON ile aynı). */
  function kanonik(x) {
    if (x === undefined || typeof x === 'function') return 'null';
    if (x === null || typeof x !== 'object') return JSON.stringify(x);
    if (Array.isArray(x)) {
      var parca = [];
      for (var i = 0; i < x.length; i++) parca.push(kanonik(x[i]));
      return '[' + parca.join(',') + ']';
    }
    var anahtarlar = Object.keys(x).sort();
    var out = [];
    for (var j = 0; j < anahtarlar.length; j++) {
      var v = x[anahtarlar[j]];
      if (v === undefined || typeof v === 'function') continue;
      out.push(JSON.stringify(anahtarlar[j]) + ':' + kanonik(v));
    }
    return '{' + out.join(',') + '}';
  }

  function rastgeleBaytlar(n) {
    var b = new Uint8Array(n);
    var c = (typeof crypto !== 'undefined' && crypto) || (typeof globalThis !== 'undefined' && globalThis.crypto) || null;
    if (c && typeof c.getRandomValues === 'function') {
      c.getRandomValues(b);
    } else {
      for (var i = 0; i < n; i++) b[i] = Math.floor(Math.random() * 256);
    }
    return b;
  }

  /** B.4: onek + '_' + zaman36 (9 hane) + 16 onaltılık hane. */
  function yeniId(onek) {
    var z = Date.now().toString(36);
    while (z.length < 9) z = '0' + z;
    var b = rastgeleBaytlar(8);
    var h = '';
    for (var i = 0; i < b.length; i++) h += (b[i] < 16 ? '0' : '') + b[i].toString(16);
    return String(onek) + '_' + z + h;
  }

  // ---------------------------------------------------------------- tohum
  function varsayilanAyarlar(simdi, bugun) {
    return {
      id: 'ayarlar', tip: 'ayarlar', olusturma: simdi, guncelleme: simdi, silindi: null, ornek: false,
      isim: '', yaziBoyu: 'normal', tema: 'sistem', ayBaslangicGunu: 1, geriAlSuresi: 10,
      sonYedekZamani: null, sonYedekTarihi: null, tanitimBitti: false, sonOdemeSekli: 'nakit',
      ipucuGosterildi: false, kurulumTarihi: bugun
    };
  }

  function varsayilanBakiye(simdi) {
    return {
      id: 'bakiye', tip: 'bakiye', olusturma: simdi, guncelleme: simdi, silindi: null, ornek: false,
      nakitK: 0, bankaK: 0, nakitTarihi: null, bankaTarihi: null
    };
  }

  function tohum(ortam) {
    var simdi = ortam.simdi;
    var ogeler = [varsayilanAyarlar(simdi, ortam.bugun), varsayilanBakiye(simdi)];
    var liste = (sabitler && sabitler.KATEGORILER) || [];
    var siraSayac = { gider: 0, gelir: 0 };
    for (var i = 0; i < liste.length; i++) {
      var k = liste[i];
      var sira = (typeof k.sira === 'number' && Number.isInteger(k.sira)) ? k.sira : siraSayac[k.tur];
      siraSayac[k.tur] = (siraSayac[k.tur] || 0) + 1;
      ogeler.push({
        id: k.id, tip: 'kategori', olusturma: simdi, guncelleme: simdi, silindi: null, ornek: false,
        ad: k.ad, tur: k.tur, simge: k.simge, renk: k.renk, yerlesik: true, sira: sira
      });
    }
    var etiketler = (sabitler && sabitler.VARSAYILAN_ETIKETLER) || [];
    for (var j = 0; j < etiketler.length; j++) {
      ogeler.push({
        id: ortam.yeniId('et'), tip: 'etiket', olusturma: simdi, guncelleme: simdi, silindi: null, ornek: false,
        ad: etiketler[j]
      });
    }
    return ogeler.map(dondur);
  }

  // ---------------------------------------------------------------- aktif görünüm
  function sirala(a, b) {
    if (a.olusturma < b.olusturma) return -1;
    if (a.olusturma > b.olusturma) return 1;
    return a.id < b.id ? -1 : (a.id > b.id ? 1 : 0);
  }

  var BOS_ZAMAN = '1970-01-01T00:00:00.000Z';

  function aktifGorunum(ogeler) {
    var durum = {
      ayarlar: null, bakiye: null,
      kategoriler: [], etiketler: [], kartlar: [], kayitlar: [], taksitler: [], ekstreler: [],
      duzenliler: [], gerceklesmeler: [], kisiler: [], borclar: [], varliklar: [], hedefler: []
    };
    ogeler.forEach(function (oge) {
      if (!oge || oge.silindi !== null) return;
      if (oge.tip === 'ayarlar') { durum.ayarlar = oge; return; }
      if (oge.tip === 'bakiye') { durum.bakiye = oge; return; }
      var ad = DIZI_ADI[oge.tip];
      if (ad) durum[ad].push(oge);
    });
    Object.keys(DIZI_ADI).forEach(function (t) { durum[DIZI_ADI[t]].sort(sirala); });
    // Tekiller yoksa (bozuk depo) hesap çökmesin diye varsayılan (depoya yazılmaz).
    if (!durum.ayarlar) durum.ayarlar = varsayilanAyarlar(BOS_ZAMAN, '1970-01-01');
    if (!durum.bakiye) durum.bakiye = varsayilanBakiye(BOS_ZAMAN);
    Object.keys(durum).forEach(function (k) { dondur(durum[k]); });
    return Object.freeze(durum);
  }

  /** Map'i salt okunur yapar: dışarıdan set/delete/clear atar. */
  function muhurle(m) {
    var engel = function () { throw new TypeError('Depo durumu salt okunurdur; değişiklik GG.depo.isle ile yapılır.'); };
    Object.defineProperty(m, 'set', { value: engel });
    Object.defineProperty(m, 'delete', { value: engel });
    Object.defineProperty(m, 'clear', { value: engel });
    return m;
  }

  function hamOlustur(ogeler) {
    var m = new Map();
    var dizi = ogeler instanceof Map ? Array.from(ogeler.values()) : (ogeler || []);
    for (var i = 0; i < dizi.length; i++) {
      var o = dondur(dizi[i]);
      Map.prototype.set.call(m, o.id, o);
    }
    muhurle(m);
    return Object.freeze({ ogeler: m, aktif: aktifGorunum(m) });
  }

  function uygula(ham, degisiklik) {
    var m = new Map();
    ham.ogeler.forEach(function (v, k) { Map.prototype.set.call(m, k, v); });
    var sil = degisiklik.sil || [];
    for (var i = 0; i < sil.length; i++) Map.prototype.delete.call(m, sil[i]);
    var yaz = degisiklik.yaz || [];
    for (var j = 0; j < yaz.length; j++) {
      var o = dondur(yaz[j]);
      Map.prototype.set.call(m, o.id, o);
    }
    muhurle(m);
    return Object.freeze({ ogeler: m, aktif: aktifGorunum(m) });
  }

  // ---------------------------------------------------------------- doğrulama yardımcıları
  var TARIH_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
  var AY_RE = /^(\d{4})-(\d{2})$/;
  var ISO_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/;

  function ayGunSayisi(y, a) {
    if (a === 2) return ((y % 4 === 0 && y % 100 !== 0) || y % 400 === 0) ? 29 : 28;
    return [31, 0, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][a - 1];
  }
  function tarihMi(t) {
    if (typeof t !== 'string') return false;
    var m = TARIH_RE.exec(t);
    if (!m) return false;
    var y = +m[1], a = +m[2], g = +m[3];
    return y >= 1900 && y <= 2999 && a >= 1 && a <= 12 && g >= 1 && g <= ayGunSayisi(y, a);
  }
  function ayMi(t) {
    if (typeof t !== 'string') return false;
    var m = AY_RE.exec(t);
    return !!m && +m[1] >= 1900 && +m[1] <= 2999 && +m[2] >= 1 && +m[2] <= 12;
  }
  function ayNo(a) { return (+a.slice(0, 4)) * 12 + (+a.slice(5, 7)) - 1; }
  function isoMu(t) { return typeof t === 'string' && ISO_RE.test(t) && !isNaN(Date.parse(t)); }
  function idMi(x) { return typeof x === 'string' && x.length > 0 && x.length <= 200; }
  function gunMu(g) { return g === 'son' || (Number.isInteger(g) && g >= 1 && g <= 31); }
  function tamSayiMi(x, min, max) { return Number.isInteger(x) && x >= min && x <= max; }
  function metinMi(x, min, max) {
    return typeof x === 'string' && Array.from(x).length >= min && Array.from(x).length <= max;
  }
  function boolMu(x) { return x === true || x === false; }

  // İşaretli (eksi olabilen) para alanları: tip -> yol listesi. Diğer her ...K alanı ≥ 0.
  var ISARETLI = {
    kayit: { 'duzeltmeler[].tutarK': 1 },
    taksit: { 'ekKalemler[].tutarK': 1, 'ekKalemler[].anaparaK': 1, 'ekKalemler[].faizK': 1,
      'hareketler[].tutarK': 1, 'hareketler[].indirimK': 1 },
    ekstre: { 'bankaTutariK': 1 },
    hedef: { 'hareketler[].tutarK': 1 }
  };

  /** G-1: her ...K alanı null ya da güvenli tam sayı; işaretsizler ≥ 0. ...Bin alanları tam sayı. */
  function paraDenetle(oge, sorunlar) {
    var isaretli = ISARETLI[oge.tip] || {};
    var ziyaret = 0;
    (function gez(x, yol, derinlik) {
      if (++ziyaret > 200000 || derinlik > 12) { sorunlar.push(sorun('cokDerin', oge.id, 'Öğe yapısı çok derin ya da çok büyük.')); return; }
      if (x === null || typeof x !== 'object') return;
      if (Array.isArray(x)) {
        for (var i = 0; i < x.length; i++) gez(x[i], yol + '[]', derinlik + 1);
        return;
      }
      var anahtarlar = Object.keys(x);
      for (var j = 0; j < anahtarlar.length; j++) {
        var a = anahtarlar[j];
        var v = x[a];
        var tamYol = yol ? yol + '.' + a : a;
        if (YASAK_ANAHTAR[a]) { sorunlar.push(sorun('yasakAlan', oge.id, 'Yasak alan adı: ' + a)); continue; }
        if (/K$/.test(a)) {
          if (v === null) continue;
          if (!Number.isSafeInteger(v)) {
            sorunlar.push(sorun('tutarTamSayiDegil', oge.id, tamYol + ' tam sayı kuruş değil'));
          } else if (v < 0 && !isaretli[tamYol]) {
            sorunlar.push(sorun('tutarEksi', oge.id, tamYol + ' eksi olamaz'));
          }
        } else if (/Bin$/.test(a)) {
          if (!Number.isSafeInteger(v)) sorunlar.push(sorun('miktarTamSayiDegil', oge.id, tamYol + ' tam sayı değil'));
        } else if (typeof v === 'number' && !isFinite(v)) {
          sorunlar.push(sorun('sayiGecersiz', oge.id, tamYol + ' sonlu sayı değil'));
        } else {
          gez(v, tamYol, derinlik + 1);
        }
      }
    })(oge, '', 0);
  }

  function sorun(kod, id, aciklama) { return { kod: kod, id: id == null ? '' : String(id), aciklama: aciklama }; }

  function denetleyici(oge, sorunlar) {
    return function (kosul, alan, aciklama) {
      if (!kosul) sorunlar.push(sorun('alan', oge.id, (oge.tip || '?') + '.' + alan + ': ' + (aciklama || 'geçersiz')));
      return !!kosul;
    };
  }

  function idDizisiMi(x) {
    if (!Array.isArray(x)) return false;
    for (var i = 0; i < x.length; i++) if (!idMi(x[i])) return false;
    return true;
  }
  function kurus(x, min) { return Number.isSafeInteger(x) && x >= (min == null ? 0 : min) && x <= MAKS_TUTAR_K * 1000; }
  function kurusIsaretli(x) { return Number.isSafeInteger(x); }

  var KART_RENKLERI = (sabitler && sabitler.KART_RENKLERI) || ['yesil', 'mor', 'mavi', 'kirmizi', 'turuncu', 'lacivert', 'gri', 'altin'];
  var VARLIK_TURLERI = (sabitler && sabitler.VARLIK_TURLERI) ||
    { gramAltin: 1, ceyrekAltin: 1, yarimAltin: 1, tamAltin: 1, dolar: 1, euro: 1, diger: 1 };

  var TIP_DENETIM = {
    ayarlar: function (o, d) {
      d(o.id === 'ayarlar', 'id', "'ayarlar' olmalı");
      d(metinMi(o.isim, 0, 30), 'isim');
      d(['normal', 'buyuk', 'cokBuyuk'].indexOf(o.yaziBoyu) >= 0, 'yaziBoyu');
      d(['sistem', 'koyu', 'acik', 'yuksekKarsitlik'].indexOf(o.tema) >= 0, 'tema');
      d(tamSayiMi(o.ayBaslangicGunu, 1, 28), 'ayBaslangicGunu');
      d([10, 20, 30].indexOf(o.geriAlSuresi) >= 0, 'geriAlSuresi');
      d(o.sonYedekZamani === null || isoMu(o.sonYedekZamani), 'sonYedekZamani');
      d(o.sonYedekTarihi === null || tarihMi(o.sonYedekTarihi), 'sonYedekTarihi');
      d(boolMu(o.tanitimBitti), 'tanitimBitti');
      d(o.sonOdemeSekli === 'nakit' || idMi(o.sonOdemeSekli), 'sonOdemeSekli');
      d(boolMu(o.ipucuGosterildi), 'ipucuGosterildi');
      d(tarihMi(o.kurulumTarihi), 'kurulumTarihi');
    },
    bakiye: function (o, d) {
      d(o.id === 'bakiye', 'id', "'bakiye' olmalı");
      d(kurus(o.nakitK), 'nakitK'); d(kurus(o.bankaK), 'bankaK');
      d(o.nakitTarihi === null || tarihMi(o.nakitTarihi), 'nakitTarihi');
      d(o.bankaTarihi === null || tarihMi(o.bankaTarihi), 'bankaTarihi');
    },
    kategori: function (o, d) {
      d(metinMi(o.ad, 1, 30), 'ad');
      d(o.tur === 'gider' || o.tur === 'gelir', 'tur');
      d(metinMi(o.simge, 1, 40), 'simge');
      d(typeof o.renk === 'string' && /^#[0-9A-Fa-f]{6}$/.test(o.renk), 'renk');
      d(boolMu(o.yerlesik), 'yerlesik');
      d(Number.isInteger(o.sira), 'sira');
    },
    etiket: function (o, d) { d(metinMi(o.ad, 1, 20), 'ad'); },
    kart: function (o, d) {
      d(metinMi(o.ad, 1, 30), 'ad');
      d(metinMi(o.banka, 0, 30), 'banka');
      d(KART_RENKLERI.indexOf(o.renk) >= 0, 'renk');
      d(typeof o.son4 === 'string' && /^(\d{4})?$/.test(o.son4), 'son4');
      d(kurus(o.limitK, 1), 'limitK');
      d(gunMu(o.kesimGunu), 'kesimGunu'); d(gunMu(o.sonOdemeGunu), 'sonOdemeGunu');
      d(o.durum === 'aktif' || o.durum === 'kapali', 'durum');
      d(Number.isInteger(o.sira), 'sira');
    },
    kayit: function (o, d) {
      d(o.tur === 'gelir' || o.tur === 'gider', 'tur');
      d(kurus(o.tutarK, 1) && o.tutarK <= MAKS_TUTAR_K, 'tutarK');
      d(idMi(o.kategoriId), 'kategoriId');
      d(tarihMi(o.tarih), 'tarih');
      d(o.kartId === null || idMi(o.kartId), 'kartId');
      d(o.ekstre === null || ayMi(o.ekstre), 'ekstre');
      d(boolMu(o.ekstreElle), 'ekstreElle');
      if (d(Array.isArray(o.duzeltmeler), 'duzeltmeler')) {
        o.duzeltmeler.forEach(function (z) {
          d(duzNesneMi(z) && idMi(z.id) && ayMi(z.ekstre) && kurusIsaretli(z.tutarK) && z.tutarK !== 0 && tarihMi(z.tarih), 'duzeltmeler[]');
        });
      }
      d(metinMi(o.not, 0, 100), 'not');
      d(idDizisiMi(o.etiketIdleri), 'etiketIdleri');
    },
    taksit: function (o, d) {
      d(idMi(o.kartId), 'kartId');
      d(['alisveris', 'sonradanTaksit', 'ekstreTaksit', 'nakitAvans'].indexOf(o.tur) >= 0, 'tur');
      d(metinMi(o.ad, 1, 200), 'ad');
      d(idMi(o.kategoriId), 'kategoriId');
      d(tarihMi(o.islemTarihi), 'islemTarihi');
      d(kurus(o.anaparaK, 1), 'anaparaK');
      d(boolMu(o.faizli), 'faizli');
      d(o.aylikK === null || kurus(o.aylikK, 1), 'aylikK');
      d(tamSayiMi(o.taksitSayisi, 1, 360), 'taksitSayisi');
      d(tamSayiMi(o.kampanyaEkTaksit, 0, 36), 'kampanyaEkTaksit');
      d(tamSayiMi(o.ertelemeAy, 0, 360), 'ertelemeAy');
      d(ayMi(o.ilkEkstre), 'ilkEkstre');
      d(boolMu(o.ilkEkstreElle), 'ilkEkstreElle');
      d(tamSayiMi(o.baslangicSirasi, 1, 360), 'baslangicSirasi');
      if (d(Array.isArray(o.satirlar) && o.satirlar.length > 0, 'satirlar')) {
        var siralar = {};
        // D6 (şef kararı): satır ekstresi plan işlem ayının 12 ay öncesi ile 60 ay sonrası arasında olmalı
        // (başlamış taksit geçmiş bir ekstreden başlayabilir; 36 taksit + erteleme 60 ayı aşmaz).
        var islemAyNo = tarihMi(o.islemTarihi) ? ayNo(o.islemTarihi.slice(0, 7)) : null;
        o.satirlar.forEach(function (s) {
          // B.2 / H-Ş17 D6: iptal olmayan satır tutarı ≥ 1; sıra tekil
          d(duzNesneMi(s) && Number.isInteger(s.sira) && ayMi(s.ekstre) && kurus(s.tutarK, s.iptal === true ? 0 : 1) && kurus(s.anaparaK) &&
            kurus(s.faizK) && boolMu(s.iptal) && boolMu(s.elle), 'satirlar[]');
          if (duzNesneMi(s)) {
            if (islemAyNo !== null && ayMi(s.ekstre)) {
              var fark = ayNo(s.ekstre) - islemAyNo;
              d(fark >= -12 && fark <= 60, 'satirlar[].ekstre', 'işlem ayından çok uzak: ' + s.ekstre);
            }
            d(!siralar[s.sira], 'satirlar[].sira', 'aynı sıra iki kez');
            siralar[s.sira] = true;
          }
        });
      }
      if (d(Array.isArray(o.ekKalemler), 'ekKalemler')) {
        o.ekKalemler.forEach(function (e) {
          d(duzNesneMi(e) && idMi(e.id) && (e.tur === 'iadeAlacak' || e.tur === 'erkenKapama') && ayMi(e.ekstre) &&
            kurusIsaretli(e.tutarK) && kurusIsaretli(e.anaparaK) && kurusIsaretli(e.faizK) && tarihMi(e.tarih) &&
            (e.tur === 'iadeAlacak' ? e.tutarK < 0 : e.tutarK > 0), 'ekKalemler[]');   // B.2 işaret kuralı
        });
      }
      d(o.arsiv === undefined || boolMu(o.arsiv), 'arsiv');   // H-Ş12: bitmiş plan listeden kaldırıldı
      if (d(Array.isArray(o.hareketler), 'hareketler')) {
        o.hareketler.forEach(function (h) {
          d(duzNesneMi(h) && idMi(h.id) && typeof h.tur === 'string' && tarihMi(h.tarih) &&
            (h.tutarK === null || h.tutarK === undefined || kurusIsaretli(h.tutarK)) &&
            (h.indirimK === null || h.indirimK === undefined || kurusIsaretli(h.indirimK)), 'hareketler[]');
        });
      }
      d(['devam', 'iade', 'kapandi', 'durduruldu'].indexOf(o.durum) >= 0, 'durum');
      d(metinMi(o.not, 0, 100), 'not');
      d(idDizisiMi(o.etiketIdleri), 'etiketIdleri');
    },
    ekstre: function (o, d) {
      d(idMi(o.kartId), 'kartId');
      d(ayMi(o.ay), 'ay');
      d(o.id === 'ekstre:' + o.kartId + ':' + o.ay, 'id', "'ekstre:<kartId>:<ay>' olmalı");
      var od = o.odeme;
      d(od === null || (duzNesneMi(od) && tarihMi(od.tarih) &&
        ((od.tur === 'tamami' && (od.tutarK === null || kurus(od.tutarK, 1))) || (od.tur === 'kismi' && kurus(od.tutarK, 1)))), 'odeme');
      if (duzNesneMi(od) && od.parcalar !== undefined) {
        // H-Ş15: ödeme parçaları; toplam = tutarK, her parça ≥ 1, tarihli
        var toplamParca = 0, parcaGecerli = Array.isArray(od.parcalar) && od.parcalar.length > 0;
        if (parcaGecerli) {
          od.parcalar.forEach(function (p) {
            if (!(duzNesneMi(p) && tarihMi(p.tarih) && kurus(p.tutarK, 1) && (p.devirAyi === undefined || ayMi(p.devirAyi)))) parcaGecerli = false;
            else toplamParca += p.tutarK;
          });
        }
        d(parcaGecerli && od.tutarK === toplamParca, 'odeme.parcalar', 'parçalar geçersiz ya da toplamı tutarla uyuşmuyor');
      }
      d(o.bankaTutariK === null || kurusIsaretli(o.bankaTutariK), 'bankaTutariK');
      var tk = o.taksitlendirme;
      d(tk === null || (duzNesneMi(tk) && kurus(tk.tutarK, 1) && idMi(tk.planId)), 'taksitlendirme');
    },
    duzenli: function (o, d) {
      d(o.tur === 'gelir' || o.tur === 'gider', 'tur');
      d(metinMi(o.ad, 1, 40), 'ad');
      d(idMi(o.kategoriId), 'kategoriId');
      d(boolMu(o.degisken), 'degisken');
      d(o.tutarK === null ? o.degisken === true : kurus(o.tutarK, 1), 'tutarK');
      d(['aylik', 'ucAylik', 'altiAylik', 'yillik'].indexOf(o.siklik) >= 0, 'siklik');
      d(gunMu(o.gun), 'gun');
      d(ayMi(o.baslangicAy), 'baslangicAy');
      d(o.bitisAy === null || (ayMi(o.bitisAy)), 'bitisAy');
      if (d(Array.isArray(o.surumler), 'surumler')) {
        o.surumler.forEach(function (s) {
          d(duzNesneMi(s) && ayMi(s.gecerliAy) && (s.tutarK === null || kurus(s.tutarK, 1)) && gunMu(s.gun) && boolMu(s.degisken), 'surumler[]');
        });
      }
      if (d(duzNesneMi(o.istisnalar), 'istisnalar')) {
        Object.keys(o.istisnalar).forEach(function (ay) {
          var i = o.istisnalar[ay];
          d(ayMi(ay) && duzNesneMi(i) && (i.atla === undefined || i.atla === true) &&
            (i.tutarK === undefined || kurus(i.tutarK, 1)) && (i.gun === undefined || gunMu(i.gun)), 'istisnalar[' + ay + ']');
        });
      }
      d(o.kredi === null || (duzNesneMi(o.kredi) && tamSayiMi(o.kredi.toplamAy, 2, 360) &&
        tamSayiMi(o.kredi.ilkSira, 1, o.kredi.toplamAy)), 'kredi');
      d(o.hazirKalemId === null || typeof o.hazirKalemId === 'string', 'hazirKalemId');
      d(metinMi(o.not, 0, 100), 'not');
      d(idDizisiMi(o.etiketIdleri), 'etiketIdleri');
    },
    gerceklesme: function (o, d) {
      d(idMi(o.duzenliId), 'duzenliId');
      d(ayMi(o.ay), 'ay');
      d(o.id === 'gercek:' + o.duzenliId + ':' + o.ay, 'id', "'gercek:<duzenliId>:<ay>' olmalı");
      d(tarihMi(o.vade), 'vade');
      d(kurus(o.tutarK, 1), 'tutarK');
      d(tarihMi(o.odemeTarihi), 'odemeTarihi');
    },
    kisi: function (o, d) { d(metinMi(o.ad, 1, 40), 'ad'); },
    borc: function (o, d) {
      d(idMi(o.kisiId), 'kisiId');
      d(o.yon === 'alacak' || o.yon === 'borc', 'yon');
      d(kurus(o.tutarK, 1), 'tutarK');
      d(tarihMi(o.tarih), 'tarih');
      d(metinMi(o.not, 0, 100), 'not');
      if (d(Array.isArray(o.odemeler), 'odemeler')) {
        o.odemeler.forEach(function (p) { d(duzNesneMi(p) && idMi(p.id) && tarihMi(p.tarih) && kurus(p.tutarK, 1), 'odemeler[]'); });
      }
    },
    varlik: function (o, d) {
      d(Object.prototype.hasOwnProperty.call(VARLIK_TURLERI, o.tur), 'tur');
      d(metinMi(o.ad, 1, 40), 'ad');
      d(Number.isSafeInteger(o.miktarBin) && o.miktarBin >= 1, 'miktarBin');
      d(o.birimFiyatK === null || kurus(o.birimFiyatK, 0), 'birimFiyatK');
      d(o.fiyatTarihi === null || tarihMi(o.fiyatTarihi), 'fiyatTarihi');
    },
    hedef: function (o, d) {
      d(metinMi(o.ad, 1, 40), 'ad');
      d(kurus(o.hedefK, 1), 'hedefK');
      d(o.hedefAy === null || ayMi(o.hedefAy), 'hedefAy');
      if (d(Array.isArray(o.hareketler), 'hareketler')) {
        o.hareketler.forEach(function (h) {
          d(duzNesneMi(h) && idMi(h.id) && tarihMi(h.tarih) && kurusIsaretli(h.tutarK) && h.tutarK !== 0, 'hareketler[]');
        });
      }
    }
  };

  /** Tek öğenin yapısını denetler (alan tipleri, zorunlular, 'K' kuralı). Sorun[] döner, atmaz. */
  function ogeDogrula(oge) {
    var sorunlar = [];
    if (!duzNesneMi(oge)) return [sorun('nesneDegil', '', 'Öğe bir nesne değil.')];
    var d = denetleyici(oge, sorunlar);
    if (!d(idMi(oge.id), 'id')) return sorunlar;
    if (!d(TIPLER.indexOf(oge.tip) >= 0, 'tip', 'bilinmeyen tip')) return sorunlar;
    d(isoMu(oge.olusturma), 'olusturma');
    d(isoMu(oge.guncelleme), 'guncelleme');
    d(oge.silindi === null || isoMu(oge.silindi), 'silindi');
    d(boolMu(oge.ornek), 'ornek');
    paraDenetle(oge, sorunlar);
    try {
      TIP_DENETIM[oge.tip](oge, d);
    } catch (e) {
      sorunlar.push(sorun('alan', oge.id, 'Öğe denetlenemedi: ' + (e && e.message)));
    }
    return sorunlar;
  }

  // ---------------------------------------------------------------- bütünlük (B.6)
  function butunluk(durum) {
    var sorunlar = [];
    function ekle(kod, id, aciklama) { sorunlar.push(sorun(kod, id, aciklama)); }
    function haritala(dizi) { var m = Object.create(null); (dizi || []).forEach(function (o) { m[o.id] = o; }); return m; }
    var kat = haritala(durum.kategoriler), kart = haritala(durum.kartlar), plan = haritala(durum.taksitler),
      duz = haritala(durum.duzenliler), kisi = haritala(durum.kisiler), etiket = haritala(durum.etiketler);

    function etiketDenetle(o) {
      (o.etiketIdleri || []).forEach(function (eid) {
        if (!etiket[eid]) ekle('B7', o.id, 'Silinmiş ya da olmayan etiket: ' + eid);
      });
    }
    function sistemMi(id) {
      return !!(sabitler && sabitler.SISTEM_KATEGORILERI && sabitler.SISTEM_KATEGORILERI[id]);
    }

    (durum.kayitlar || []).forEach(function (k) {
      var c = kat[k.kategoriId];
      if (!c || c.tur !== k.tur) ekle('B1', k.id, 'Kaydın kategorisi yok ya da türü uymuyor.');
      if (k.kartId !== null) {
        if (!kart[k.kartId]) ekle('B1', k.id, 'Kaydın kartı yok.');
        if (k.ekstre === null) ekle('B1', k.id, 'Kart kaydında ekstre boş.');
        if (k.tur === 'gelir') ekle('B1', k.id, 'Gelir kartla olamaz.');
      } else if (k.ekstre !== null) {
        ekle('B1', k.id, 'Kartsız kayıtta ekstre dolu.');
      }
      etiketDenetle(k);
    });
    (durum.taksitler || []).forEach(function (p) {
      if (!kart[p.kartId]) ekle('B2', p.id, 'Taksit planının kartı yok.');
      var c = kat[p.kategoriId];
      if (!(p.kategoriId === 'kartBorcu' || (c && c.tur === 'gider'))) ekle('B2', p.id, 'Taksit planının kategorisi geçersiz.');
      (p.satirlar || []).forEach(function (s) {
        if (s.tutarK !== s.anaparaK + s.faizK) ekle('B9', p.id, 'Satır ' + s.sira + ': tutar ≠ anapara + faiz.');
      });
      (p.ekKalemler || []).forEach(function (e) {
        if (e.tutarK !== e.anaparaK + e.faizK) ekle('B9', p.id, 'Ek kalem ' + e.id + ': tutar ≠ anapara + faiz.');
      });
      etiketDenetle(p);
    });
    (durum.ekstreler || []).forEach(function (e) {
      if (!kart[e.kartId]) ekle('B3', e.id, 'Ekstrenin kartı yok.');
      if (e.taksitlendirme && !plan[e.taksitlendirme.planId]) ekle('B3', e.id, 'Ekstre taksitlendirme planı yok.');
    });
    (durum.duzenliler || []).forEach(function (z) {
      if (z.kredi) {
        if (z.kategoriId !== 'kredi') ekle('B4', z.id, "Kredi kaleminin kategorisi 'kredi' olmalı.");
      } else {
        var c = kat[z.kategoriId];
        if (!c || c.tur !== z.tur) {
          if (!(sistemMi(z.kategoriId) && z.tur === 'gider')) ekle('B4', z.id, 'Düzenli kalemin kategorisi yok ya da türü uymuyor.');
        }
      }
      if (z.bitisAy !== null && z.bitisAy < z.baslangicAy) ekle('B4', z.id, 'Bitiş ayı başlangıçtan önce.');
      etiketDenetle(z);
    });
    (durum.gerceklesmeler || []).forEach(function (g) {
      if (!duz[g.duzenliId]) ekle('B5', g.id, 'Gerçekleşmenin düzenli kalemi yok.');
    });
    (durum.borclar || []).forEach(function (b) {
      if (!kisi[b.kisiId]) ekle('B6', b.id, 'Borcun kişisi yok.');
      var t = 0;
      (b.odemeler || []).forEach(function (p) { t += p.tutarK; });
      if (t > b.tutarK) ekle('B6', b.id, 'Ödemeler borçtan fazla.');
    });
    (durum.hedefler || []).forEach(function (h) {
      var t = 0;
      (h.hareketler || []).forEach(function (x) { t += x.tutarK; });
      if (t < 0) ekle('B10', h.id, 'Hedefte eksi bakiye.');
    });
    // B8: para alanları (aktif öğelerde de)
    ['ayarlar', 'bakiye'].forEach(function (k) { if (durum[k]) paraDenetle(durum[k], sorunlar); });
    Object.keys(DIZI_ADI).forEach(function (t) {
      (durum[DIZI_ADI[t]] || []).forEach(function (o) { paraDenetle(o, sorunlar); });
    });
    return sorunlar;
  }

  return Object.freeze({
    SEMA_SURUMU: SEMA_SURUMU,
    TIPLER: TIPLER,
    DIZI_ADI: DIZI_ADI,
    yeniId: yeniId,
    tohum: tohum,
    aktifGorunum: aktifGorunum,
    hamOlustur: hamOlustur,
    uygula: uygula,
    ogeDogrula: ogeDogrula,
    butunluk: butunluk,
    kanonik: kanonik,
    dondur: dondur,
    kopya: kopya,
    tarihMi: tarihMi,
    ayMi: ayMi,
    isoMu: isoMu
  });
}));
