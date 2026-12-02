/* Gelir Gider Takip - ince IndexedDB adaptörü (MIMARI C.2, E.1). Mantık yok; motor (veri/motor.js) kullanır.
 * GG.idbAdaptoru(secenek?) → Adaptor
 *   secenek.kapandi(): başka pencere veritabanını güncelledi/sildi (onversionchange) → bağlantı kapatıldı.
 *   secenek.engellendi(): açılış başka bir pencere yüzünden bekliyor (onblocked).
 * IndexedDB hiç yoksa ya da tarayıcı izin vermiyorsa ac() `desteklenmiyor: true` işaretli hatayla reddeder;
 * js/depo.js bu durumda bellek adaptörüne geçer.
 */
(function () {
  'use strict';
  var GG = (window.GG = window.GG || {});

  var DB_ADI = 'gelirGider';
  var DB_SURUMU = 1;
  var ACILIS_ZAMAN_ASIMI_MS = 15000;
  var DEPOLAR = ['ogeler', 'gunluk', 'meta', 'kurtarma', 'taslak'];

  function hata(ad, mesaj, ek) {
    var e = new Error(mesaj || ad);
    e.name = ad;
    if (ek) Object.keys(ek).forEach(function (k) { e[k] = ek[k]; });
    return e;
  }

  /** Safari'de bağlantı kendiliğinden kopabilir ("Connection to Indexed Database server lost"). */
  function baglantiHatasiMi(e) {
    if (!e) return false;
    var msj = String(e.message || '');
    return e.name === 'InvalidStateError' || /connection|closing|closed/i.test(msj) ||
      (e.name === 'UnknownError' && /lost|server/i.test(msj));
  }

  GG.idbAdaptoru = function (secenek) {
    secenek = secenek || {};
    var db = null;
    var acilis = null;

    function idbVarMi() {
      try { return typeof indexedDB !== 'undefined' && indexedDB !== null; } catch (e) { return false; }
    }

    function ac() {
      if (db) return Promise.resolve();
      if (acilis) return acilis;
      acilis = new Promise(function (coz, red) {
        if (!idbVarMi()) { red(hata('NotSupportedError', 'IndexedDB yok', { desteklenmiyor: true })); return; }
        var istek;
        try {
          istek = indexedDB.open(DB_ADI, DB_SURUMU);
        } catch (e) {
          // file:// kısıtı, gizli pencere ya da eski Safari: açma çağrısı doğrudan atar.
          red(hata(e && e.name || 'SecurityError', e && e.message, { desteklenmiyor: true }));
          return;
        }
        var bitti = false;
        var zamanlayici = setTimeout(function () {
          if (bitti) return;
          bitti = true;
          red(hata('BlockedError', 'Veritabanı açılışı başka bir pencere yüzünden bekliyor'));
        }, ACILIS_ZAMAN_ASIMI_MS);
        istek.onupgradeneeded = function () {
          var d = istek.result;
          if (!d.objectStoreNames.contains('ogeler')) d.createObjectStore('ogeler', { keyPath: 'id' }).createIndex('tip', 'tip', { unique: false });
          if (!d.objectStoreNames.contains('gunluk')) d.createObjectStore('gunluk', { keyPath: 'id' }).createIndex('zaman', 'zaman', { unique: false });
          if (!d.objectStoreNames.contains('meta')) d.createObjectStore('meta', { keyPath: 'anahtar' });
          if (!d.objectStoreNames.contains('kurtarma')) d.createObjectStore('kurtarma', { keyPath: 'id' });
          if (!d.objectStoreNames.contains('taslak')) d.createObjectStore('taslak', { keyPath: 'anahtar' });
        };
        istek.onblocked = function () {
          if (typeof secenek.engellendi === 'function') { try { secenek.engellendi(); } catch (e) { /* yoksay */ } }
        };
        istek.onsuccess = function () {
          var d = istek.result;
          if (bitti) { try { d.close(); } catch (e) { /* yoksay */ } return; }
          bitti = true;
          clearTimeout(zamanlayici);
          d.onversionchange = function () {
            try { d.close(); } catch (e) { /* yoksay */ }
            if (db === d) db = null;
            if (typeof secenek.kapandi === 'function') { try { secenek.kapandi(); } catch (e) { /* yoksay */ } }
          };
          d.onclose = function () { if (db === d) db = null; };   // beklenmeyen kapanış: sonraki işlem yeniden açar
          db = d;
          coz();
        };
        istek.onerror = function (ev) {
          if (bitti) return;
          bitti = true;
          clearTimeout(zamanlayici);
          var e = istek.error || hata('UnknownError', 'Veritabanı açılamadı');
          if (ev && ev.preventDefault) ev.preventDefault();
          // Firefox'un eski gizli penceresi InvalidStateError verir: kalıcı depo hiç yok.
          var desteklenmiyor = e.name === 'InvalidStateError' || e.name === 'SecurityError' || e.name === 'NotSupportedError';
          red(hata(e.name || 'UnknownError', e.message, { desteklenmiyor: desteklenmiyor }));
        };
      });
      var p = acilis;
      p.then(function () { acilis = null; }, function () { acilis = null; });
      return p;
    }

    /** Tek işlem açar; bağlantı kopmuşsa bir kez yeniden açıp dener (işlem hiç başlamadıysa güvenli). */
    function islem(depolar, mod, govde, yenidenDenendi) {
      return ac().then(function () {
        return new Promise(function (coz, red) {
          var tx;
          try {
            try {
              tx = db.transaction(depolar, mod, mod === 'readwrite' ? { durability: 'strict' } : undefined);
            } catch (e) {
              if (e && e.name === 'TypeError') tx = db.transaction(depolar, mod);   // seçenek desteklenmiyor
              else throw e;
            }
          } catch (e) {
            red(e);
            return;
          }
          var sonuc;
          var ilkHata = null;
          tx.oncomplete = function () { coz(sonuc); };
          tx.onerror = function (ev) {
            if (!ilkHata) ilkHata = (ev && ev.target && ev.target.error) || tx.error;
            if (ev && ev.preventDefault) ev.preventDefault();   // abort'u biz yönetiriz
            try { tx.abort(); } catch (e) { /* zaten iptal */ }
          };
          tx.onabort = function () {
            red(tx._ggHata || ilkHata || tx.error || hata('AbortError', 'İşlem iptal edildi'));
          };
          try {
            var donen = govde(tx, function (deger) { sonuc = deger; });
            if (donen !== undefined) sonuc = donen;
          } catch (e) {
            tx._ggHata = e;
            try { tx.abort(); } catch (e2) { /* yoksay */ }
          }
        });
      }).catch(function (e) {
        if (!yenidenDenendi && baglantiHatasiMi(e)) {
          try { if (db) db.close(); } catch (x) { /* yoksay */ }
          db = null;
          return islem(depolar, mod, govde, true);
        }
        throw e;
      });
    }

    function hepsiniOku() {
      return islem(['ogeler', 'gunluk', 'meta'], 'readonly', function (tx, bitir) {
        var cikti = { ogeler: [], gunluk: [], meta: {} };
        tx.objectStore('ogeler').getAll().onsuccess = function (e) { cikti.ogeler = e.target.result || []; };
        tx.objectStore('gunluk').getAll().onsuccess = function (e) { cikti.gunluk = e.target.result || []; };
        tx.objectStore('meta').getAll().onsuccess = function (e) {
          (e.target.result || []).forEach(function (m) { cikti.meta[m.anahtar] = m.deger; });
        };
        bitir(cikti);
        return cikti;
      });
    }

    function yaz(is) {
      return islem(['ogeler', 'gunluk', 'meta'], 'readwrite', function (tx) {
        var ogeler = tx.objectStore('ogeler'), gunluk = tx.objectStore('gunluk'), meta = tx.objectStore('meta');
        if (is.sayac !== undefined && is.sayac !== null) {
          // Başka sekme araya yazdıysa bütün işlem iptal (aynı işlem içinde, yazmalardan önce sıraya girer).
          var istek = meta.get('yazmaSayaci');
          istek.onsuccess = function () {
            var simdiki = istek.result ? istek.result.deger : 0;
            if (simdiki !== is.sayac) {
              tx._ggHata = hata('EskiVeriError', 'Başka bir pencere kayıtları değiştirdi');
              try { tx.abort(); } catch (e) { /* yoksay */ }
            }
          };
          meta.put({ anahtar: 'yazmaSayaci', deger: is.sayac + 1 });
        }
        if (is.ogeleriTemizle) ogeler.clear();
        (is.ogeSil || []).forEach(function (id) { ogeler.delete(id); });
        (is.ogeYaz || []).forEach(function (o) { ogeler.put(o); });
        (is.gunlukSil || []).forEach(function (id) { gunluk.delete(id); });
        (is.gunlukYaz || []).forEach(function (k) { gunluk.put(k); });
        if (is.metaYaz) Object.keys(is.metaYaz).forEach(function (k) { meta.put({ anahtar: k, deger: is.metaYaz[k] }); });
      });
    }

    function kurtarmaYaz(k) {
      return islem(['kurtarma'], 'readwrite', function (tx) { tx.objectStore('kurtarma').put(k); });
    }
    function kurtarmaListe() {
      return islem(['kurtarma'], 'readonly', function (tx, bitir) {
        var liste = [];
        tx.objectStore('kurtarma').getAll().onsuccess = function (e) {
          (e.target.result || []).forEach(function (k) { liste.push({ id: k.id, zaman: k.zaman, neden: k.neden, ozet: k.ozet }); });
        };
        bitir(liste);
      });
    }
    function kurtarmaOku(id) {
      return islem(['kurtarma'], 'readonly', function (tx, bitir) {
        var kutu = { deger: null };
        tx.objectStore('kurtarma').get(id).onsuccess = function (e) { kutu.deger = e.target.result || null; bitir(kutu.deger); };
        bitir(null);
      });
    }
    function kurtarmaSil(id) {
      return islem(['kurtarma'], 'readwrite', function (tx) { tx.objectStore('kurtarma').delete(id); });
    }
    function taslakYaz(anahtar, veri) {
      return islem(['taslak'], 'readwrite', function (tx) { tx.objectStore('taslak').put({ anahtar: anahtar, veri: veri }); });
    }
    function taslakOku(anahtar) {
      return islem(['taslak'], 'readonly', function (tx, bitir) {
        bitir(null);
        tx.objectStore('taslak').get(anahtar).onsuccess = function (e) { bitir(e.target.result ? e.target.result.veri : null); };
      });
    }
    function taslakSil(anahtar) {
      return islem(['taslak'], 'readwrite', function (tx) { tx.objectStore('taslak').delete(anahtar); });
    }
    function hepsiniSil() {
      return islem(DEPOLAR, 'readwrite', function (tx) {
        DEPOLAR.forEach(function (ad) { tx.objectStore(ad).clear(); });
      });
    }
    function kapat() {
      try { if (db) db.close(); } catch (e) { /* yoksay */ }
      db = null;
    }

    return {
      ac: ac, hepsiniOku: hepsiniOku, yaz: yaz,
      kurtarmaYaz: kurtarmaYaz, kurtarmaListe: kurtarmaListe, kurtarmaOku: kurtarmaOku, kurtarmaSil: kurtarmaSil,
      taslakYaz: taslakYaz, taslakOku: taslakOku, taslakSil: taslakSil,
      hepsiniSil: hepsiniSil, kapat: kapat
    };
  };
})();
