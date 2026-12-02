/* Gelir Gider Takip - depo motoru (MIMARI C.3-C.10, E.1-E.2).
 * Kuyruk, bellek durumu, atomik yazma, geri al, çöp, yedek, kurtarma, olaylar. Adaptörden bağımsızdır;
 * tarayıcıda js/idb.js ile, Node testlerinde bellek adaptörüyle çalışır.
 *
 * SOZLESME-NOTU (E.1/E.2 eklemeleri, hepsi geriye uyumlu):
 *  1. olustur(adaptor, saat, uygulamaSurumu, secenek?) - 4. parametre isteğe bağlı:
 *     { kaliciIste?: () => Promise<'verildi'|'reddedildi'|'desteklenmiyor'>, kaliciMi?: () => boolean,
 *       gocler?, guncelSurum? (yalnız test) }.
 *  2. Depo'ya eklenenler: kaliciMi() (IndexedDB yoksa false; arayüz "Kayıtlar bu cihaza kaydedilemiyor" şeridi),
 *     baglantiKapandi() (idb onversionchange → 'kapandi' olayı), sorunlar() (açılışta bulunan bozuk öğeler).
 *     ac() sonucuna kalici: boolean eklendi.
 *  3. Adaptor.yaz isine isteğe bağlı `sayac: integer` eklendi: meta.yazmaSayaci aynı işlemde denetlenir
 *     ve 1 artırılır; uymazsa 'EskiVeriError' (başka sekme yazmış). Motor bunu görünce yeniden okur ve
 *     işlemi bir kez yeniden dener; böylece iki sekme birbirinin yazdığını ezmez.
 *  4. GunlukKaydi'na isteğe bağlı `odak` (ozet.odak) eklendi; geriAl sonucu ozet.odak'ı bundan verir.
 *  5. yedekOku hata sonucuna neden, mesaj, aciklama; başarı sonucuna metin ("152 kayıt, 3 kart") eklendi.
 *  6. yedekYukle ve kurtarmaYukle 'degisti' olayı yayınlar (degisenTipler = bütün tipler);
 *     'yuklendi' yalnız yenidenYukle/açılış içindir. Böylece depo.js sekmeler arası bildirimi 'degisti'den yapar.
 */
(function (kok, fabrika) {
  if (typeof module === 'object' && module.exports) {
    module.exports = fabrika(require('./sema.js'), require('./goc.js'), require('./geriAl.js'), require('./yedek.js'),
      function () { return require('./islemler.js'); });
  } else {
    kok.GG = kok.GG || {};
    kok.GG.motor = fabrika(kok.GG.sema, kok.GG.goc, kok.GG.geriAl, kok.GG.yedek,
      function () { return kok.GG.islemler; });
  }
}(typeof self !== 'undefined' ? self : this, function (sema, goc, geriAl, yedek, islemlerAl) {
  'use strict';

  var KURTARMA_MAKS = 3;
  var SON_DEGISIKLIK_MAKS = 50;
  var KALICI_BEKLEME_MS = 1500;
  var MAKS_YEDEK_BAYT = 64 * 1024 * 1024;

  var HATA_METNI = {
    acilamadi: 'Kayıtlar açılamadı.',
    yerYok: 'Telefonda boş yer kalmamış olabilir.',
    yazilamadi: 'Kayıt bu cihaza yazılamadı.',
    kapali: 'Kayıt bağlantısı kapandı.',
    gecersiz: 'İşlem geçersiz.',
    butunluk: 'İşlem kayıtların tutarlılığını bozardı.',
    saltOkunur: 'Kayıtlar salt okunur açıldı.'
  };

  class DepoHatasi extends Error {
    constructor(kod, sec) {
      super(HATA_METNI[kod] || String(kod));
      this.name = 'DepoHatasi';
      this.kod = kod;
      if (sec && sec.hataKodu !== undefined) this.hataKodu = sec.hataKodu;
      if (sec && sec.alan !== undefined) this.alan = sec.alan;
      if (sec && sec.ek !== undefined) this.ek = sec.ek;
    }
  }

  function noop() {}

  function adaptorHatasiAdi(e) { return (e && (e.name || e.kod)) || 'Error'; }

  function eskiVeriMi(e) { return !!e && (e.name === 'EskiVeriError'); }

  /** Adaptör hatasını C.5'e göre DepoHatasi'na çevirir. */
  function yazmaHatasi(e) {
    if (e instanceof DepoHatasi) return e;
    var ad = adaptorHatasiAdi(e);
    var msj = String((e && e.message) || '');
    if (ad === 'QuotaExceededError' || ad === 'NS_ERROR_DOM_QUOTA_REACHED' || /quota/i.test(msj)) {
      return new DepoHatasi('yerYok', { hataKodu: ad });
    }
    if (ad === 'InvalidStateError' || ad === 'KapaliError' || /connection|closed|closing/i.test(msj)) {
      return new DepoHatasi('kapali', { hataKodu: ad });
    }
    return new DepoHatasi('yazilamadi', { hataKodu: ad });
  }

  function gecersiz(hataKodu, ek, alan) {
    var s = { hataKodu: hataKodu };
    if (ek !== undefined) s.ek = ek;
    if (alan !== undefined) s.alan = alan;
    return new DepoHatasi('gecersiz', s);
  }

  function duzNesneMi(x) {
    if (x === null || typeof x !== 'object' || Array.isArray(x)) return false;
    var p = Object.getPrototypeOf(x);
    return p === Object.prototype || p === null;
  }

  function bekle(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  function sorunAnahtari(s) { return s.kod + '|' + s.id + '|' + s.aciklama; }

  // ================================================================ bellek adaptörü
  /**
   * Bellek içi adaptör (E.1 Adaptor). IndexedDB yoksa tarayıcıda yedek olarak, Node testlerinde asıl adaptör olarak.
   * Her yaz() önce kopya üzerinde çalışır, en sonda tek adımda değiştirilir: yarıda hata olursa hiçbir şey değişmez.
   * secenek.kanca(asama, bilgi): test için; atarsa o aşamada hata olur. Aşamalar:
   *   'ac', 'oku', 'yaz:basla', 'yaz:yarida', 'yaz:bitir', 'kurtarmaYaz', 'kurtarmaOku', 'kurtarmaSil', 'taslak', 'hepsiniSil'.
   */
  function bellekAdaptoru(secenek) {
    secenek = secenek || {};
    var kanca = typeof secenek.kanca === 'function' ? secenek.kanca : noop;
    var disk = {
      ogeler: new Map(), gunluk: new Map(), meta: new Map(), kurtarma: new Map(), taslak: new Map()
    };
    var acik = false;
    function klon(x) { return x === undefined ? undefined : sema.kopya(x); }
    function kapaliHata() { var e = new Error('Bağlantı kapalı'); e.name = 'InvalidStateError'; return e; }
    function acikMi() { if (!acik) throw kapaliHata(); }
    function sirala(liste) { return liste; }

    var a = {
      ac: function () {
        return Promise.resolve().then(function () { kanca('ac'); acik = true; });
      },
      hepsiniOku: function () {
        return Promise.resolve().then(function () {
          acikMi(); kanca('oku');
          var meta = {};
          disk.meta.forEach(function (v, k) { meta[k] = klon(v); });
          return {
            ogeler: sirala(Array.from(disk.ogeler.values()).map(klon)),
            gunluk: Array.from(disk.gunluk.values()).map(klon),
            meta: meta
          };
        });
      },
      yaz: function (is) {
        return Promise.resolve().then(function () {
          acikMi();
          kanca('yaz:basla', is);
          var ogeler = new Map(disk.ogeler), gunluk = new Map(disk.gunluk), meta = new Map(disk.meta);
          if (is.sayac !== undefined && is.sayac !== null) {
            var simdiki = meta.has('yazmaSayaci') ? meta.get('yazmaSayaci') : 0;
            if (simdiki !== is.sayac) { var e = new Error('Başka bir pencere kayıtları değiştirdi'); e.name = 'EskiVeriError'; throw e; }
            meta.set('yazmaSayaci', simdiki + 1);
          }
          if (is.ogeleriTemizle) ogeler.clear();
          (is.ogeSil || []).forEach(function (id) { ogeler.delete(id); });
          var yazilacak = is.ogeYaz || [];
          var yari = Math.floor(yazilacak.length / 2);
          for (var i = 0; i < yazilacak.length; i++) {
            if (i === yari) kanca('yaz:yarida', is);
            ogeler.set(yazilacak[i].id, klon(yazilacak[i]));
          }
          if (!yazilacak.length) kanca('yaz:yarida', is);
          (is.gunlukSil || []).forEach(function (id) { gunluk.delete(id); });
          (is.gunlukYaz || []).forEach(function (k) { gunluk.set(k.id, klon(k)); });
          if (is.metaYaz) Object.keys(is.metaYaz).forEach(function (k) { meta.set(k, klon(is.metaYaz[k])); });
          kanca('yaz:bitir', is);
          disk.ogeler = ogeler; disk.gunluk = gunluk; disk.meta = meta;   // tek adımda
        });
      },
      kurtarmaYaz: function (k) {
        return Promise.resolve().then(function () { acikMi(); kanca('kurtarmaYaz', k); disk.kurtarma.set(k.id, klon(k)); });
      },
      kurtarmaListe: function () {
        return Promise.resolve().then(function () {
          acikMi();
          return Array.from(disk.kurtarma.values()).map(function (k) {
            return { id: k.id, zaman: k.zaman, neden: k.neden, ozet: klon(k.ozet) };
          });
        });
      },
      kurtarmaOku: function (id) {
        return Promise.resolve().then(function () {
          acikMi(); kanca('kurtarmaOku', id);
          return disk.kurtarma.has(id) ? klon(disk.kurtarma.get(id)) : null;
        });
      },
      kurtarmaSil: function (id) {
        return Promise.resolve().then(function () { acikMi(); kanca('kurtarmaSil', id); disk.kurtarma.delete(id); });
      },
      taslakYaz: function (anahtar, veri) {
        return Promise.resolve().then(function () { acikMi(); kanca('taslak', anahtar); disk.taslak.set(anahtar, klon(veri)); });
      },
      taslakOku: function (anahtar) {
        return Promise.resolve().then(function () { acikMi(); return disk.taslak.has(anahtar) ? klon(disk.taslak.get(anahtar)) : null; });
      },
      taslakSil: function (anahtar) {
        return Promise.resolve().then(function () { acikMi(); disk.taslak.delete(anahtar); });
      },
      hepsiniSil: function () {
        return Promise.resolve().then(function () {
          acikMi(); kanca('hepsiniSil');
          disk = { ogeler: new Map(), gunluk: new Map(), meta: new Map(), kurtarma: new Map(), taslak: new Map() };
        });
      },
      kapat: function () { acik = false; },
      // Yalnız test ve tanılama için: diskin anlık kopyası.
      _disk: function () { return disk; }
    };
    return a;
  }

  // ================================================================ motor
  function olustur(adaptor, saat, uygulamaSurumu, secenek) {
    secenek = secenek || {};
    var GUNCEL = secenek.guncelSurum || goc.GUNCEL;
    var GOCLER = secenek.gocler || goc.GOCLER;

    var ham = sema.hamOlustur([]);
    var gunluk = new Map();
    var meta = {};
    var acik = false;
    var kapandi = false;
    var saltOkunur = false;
    var sayac = 0;
    var acilisSonucu = null;
    var sonIslemKaydi = null;
    var mevcutSorunlar = new Set();
    var acilisSorunlari = [];
    var aboneler = new Set();
    var hazirliklar = new WeakSet();
    var ornekOnbellek = { ham: null, deger: false };
    var kuyruk = Promise.resolve();

    function islemler() {
      var m = islemlerAl();
      if (!m) throw gecersiz('islemlerYok');
      return m;
    }

    function sirada(fn) {
      var p = kuyruk.then(function () { return fn(); });
      kuyruk = p.then(noop, noop);
      return p;
    }

    function ortamYap() {
      return { bugun: saat.bugun(), simdi: saat.simdi(), yeniId: sema.yeniId };
    }

    function yayinla(olay) {
      var o = sema.dondur(olay);
      Array.from(aboneler).forEach(function (f) {
        try { f(o); } catch (e) { /* dinleyici hatası yazmayı bozmasın */ }
      });
    }

    function hazirMi() {
      if (!acik) throw new DepoHatasi('kapali', { hataKodu: 'acilmadi' });
      if (kapandi) throw new DepoHatasi('kapali', { hataKodu: 'baglantiKapandi' });
      if (saltOkunur) throw new DepoHatasi('saltOkunur');
    }

    function sorunlariKaydet(aktif) {
      mevcutSorunlar = new Set(sema.butunluk(aktif).map(sorunAnahtari));
    }

    /** Yalnız yeni çıkan bütünlük sorunları (açılışta var olanlar kullanıcıyı kilitlemesin). */
    function yeniSorunlar(aktif) {
      return sema.butunluk(aktif).filter(function (s) { return !mevcutSorunlar.has(sorunAnahtari(s)); });
    }

    function tipleri(liste) {
      var t = {};
      liste.forEach(function (x) { if (x) t[x] = true; });
      return Object.keys(t);
    }

    // ------------------------------------------------------------ açılış ve yükleme
    async function yukle() {
      var veri;
      try { veri = await adaptor.hepsiniOku(); } catch (e) { throw new DepoHatasi('acilamadi', { hataKodu: adaptorHatasiAdi(e) }); }
      var m = Object.assign({}, veri.meta || {});
      var ogeler = (veri.ogeler || []).slice();
      var gunlukDizi = (veri.gunluk || []).slice();
      var ilkAcilis = false, gocYapildi = false, ro = false;
      var ortam = ortamYap();

      if (m.semaSurumu === undefined || m.semaSurumu === null) {
        // İlk açılış (ya da meta kaybı): tohum + meta tek işlemde. Var olan öğelerin üstüne yazılmaz.
        ilkAcilis = ogeler.length === 0;
        var varOlan = new Set(ogeler.map(function (o) { return o.id; }));
        var tohum = sema.tohum(ortam).filter(function (o) {
          if (varOlan.has(o.id)) return false;
          return ilkAcilis || o.tip !== 'etiket';
        });
        var metaYaz = { semaSurumu: GUNCEL, uygulamaSurumu: uygulamaSurumu, cihazId: m.cihazId || sema.yeniId('cz') };
        try {
          await adaptor.yaz({ ogeYaz: tohum, ogeSil: [], gunlukYaz: [], gunlukSil: [], metaYaz: metaYaz, sayac: m.yazmaSayaci || 0 });
        } catch (e) {
          if (eskiVeriMi(e)) return yukle();   // başka sekme aynı anda kurdu
          throw new DepoHatasi('acilamadi', { hataKodu: adaptorHatasiAdi(e) });
        }
        ogeler = ogeler.concat(tohum);
        Object.assign(m, metaYaz);
        m.yazmaSayaci = (m.yazmaSayaci || 0) + 1;
      } else if (!Number.isInteger(m.semaSurumu) || m.semaSurumu < 1) {
        throw new DepoHatasi('acilamadi', { hataKodu: 'semaSurumuBozuk' });
      } else if (m.semaSurumu < GUNCEL) {
        // C.3-3: kurtarma kopyası, göç, tek işlemde yaz.
        var eskiHam = sema.hamOlustur(ogeler);
        var kp = {
          id: sema.yeniId('kp'), zaman: ortam.simdi, neden: 'goc', ozet: yedek.ozet(ogeler, ortam.simdi),
          json: yedek.olustur(eskiHam, { uygulamaSurumu: uygulamaSurumu, cihazId: m.cihazId },
            ortam.simdi, { silinenlerDahil: true, semaSurumu: m.semaSurumu }).json
        };
        var gocSonucu;
        try {
          await adaptor.kurtarmaYaz(kp);
          gocSonucu = goc.zincir(ogeler, m.semaSurumu, GOCLER, GUNCEL);
        } catch (e) {
          throw new DepoHatasi('acilamadi', { hataKodu: 'gocHatasi', ek: { neden: e && (e.kod || e.name) } });
        }
        var bozuk = [];
        gocSonucu.ogeler.forEach(function (o) { bozuk = bozuk.concat(sema.ogeDogrula(o)); });
        if (bozuk.length) throw new DepoHatasi('acilamadi', { hataKodu: 'gocHatasi', ek: { sorunlar: bozuk.slice(0, 20) } });
        try {
          await adaptor.yaz({
            ogeleriTemizle: true, ogeYaz: gocSonucu.ogeler, ogeSil: [],
            gunlukYaz: [], gunlukSil: gunlukDizi.map(function (k) { return k.id; }),
            metaYaz: { semaSurumu: GUNCEL, uygulamaSurumu: uygulamaSurumu }, sayac: m.yazmaSayaci || 0
          });
        } catch (e) {
          if (eskiVeriMi(e)) return yukle();
          throw new DepoHatasi('acilamadi', { hataKodu: adaptorHatasiAdi(e) });
        }
        await kurtarmaBuda();
        ogeler = gocSonucu.ogeler;
        gunlukDizi = [];
        m.semaSurumu = GUNCEL;
        m.uygulamaSurumu = uygulamaSurumu;
        m.yazmaSayaci = (m.yazmaSayaci || 0) + 1;
        gocYapildi = true;
      } else if (m.semaSurumu > GUNCEL) {
        ro = true;   // C.3-4: daha yeni sürümün verisi, salt okunur
      }

      // Bellek
      acilisSorunlari = [];
      ogeler.forEach(function (o) {
        var s = sema.ogeDogrula(o);
        if (s.length) acilisSorunlari = acilisSorunlari.concat(s);
      });
      ham = sema.hamOlustur(ogeler.filter(function (o) { return duzNesneMi(o) && typeof o.id === 'string'; }));
      gunluk = new Map();
      gunlukDizi.forEach(function (k) { if (k && typeof k.id === 'string') gunluk.set(k.id, sema.dondur(k)); });
      meta = m;
      sayac = Number.isInteger(m.yazmaSayaci) ? m.yazmaSayaci : 0;
      saltOkunur = ro;
      sorunlariKaydet(ham.aktif);
      if (sonIslemKaydi && !gunluk.has(sonIslemKaydi.id)) sonIslemKaydi = null;
      return { ilkAcilis: ilkAcilis, gocYapildi: gocYapildi, saltOkunur: ro };
    }

    async function metaGuncelle(alanlar) {
      try {
        await adaptor.yaz({ ogeYaz: [], ogeSil: [], gunlukYaz: [], gunlukSil: [], metaYaz: alanlar });
        Object.assign(meta, alanlar);
      } catch (e) { /* meta yazılamazsa açılış yine sürer */ }
    }

    async function kaliciligiIste() {
      var mevcut = meta.kalicilik || 'desteklenmiyor';
      var kaliciMi = typeof secenek.kaliciMi === 'function' ? !!secenek.kaliciMi() : true;
      if (!kaliciMi) return 'desteklenmiyor';
      if (saltOkunur || mevcut === 'verildi' || typeof secenek.kaliciIste !== 'function') return mevcut;
      var istek = Promise.resolve().then(function () { return secenek.kaliciIste(); })
        .then(function (k) { return (k === 'verildi' || k === 'reddedildi') ? k : 'desteklenmiyor'; },
          function () { return 'desteklenmiyor'; });
      var sonuc = await Promise.race([istek, bekle(KALICI_BEKLEME_MS).then(function () { return null; })]);
      if (sonuc) {
        if (sonuc !== meta.kalicilik) await metaGuncelle({ kalicilik: sonuc });
        return sonuc;
      }
      // İzin penceresi açık kalabilir (Firefox); açılışı bekletme, sonuç gelince yaz.
      istek.then(function (k) { sirada(function () { return metaGuncelle({ kalicilik: k }); }); });
      return mevcut;
    }

    function ac() {
      return sirada(async function () {
        if (acik && !kapandi) return acilisSonucu;
        try {
          await adaptor.ac();
        } catch (e) {
          throw new DepoHatasi('acilamadi', { hataKodu: adaptorHatasiAdi(e) });
        }
        kapandi = false;
        var sonuc = await yukle();
        acik = true;
        var guncelle = {};
        if (!saltOkunur && meta.uygulamaSurumu !== uygulamaSurumu) guncelle.uygulamaSurumu = uygulamaSurumu;
        if (!saltOkunur && !meta.cihazId) guncelle.cihazId = sema.yeniId('cz');
        if (Object.keys(guncelle).length) await metaGuncelle(guncelle);
        var kalicilik = await kaliciligiIste();
        if (!saltOkunur && meta.sonTemizlik !== saat.bugun()) {
          try { await temizleIc(0); } catch (e) { /* temizlik başarısızsa açılış sürer */ }
        }
        acilisSonucu = Object.freeze({
          ilkAcilis: sonuc.ilkAcilis, gocYapildi: sonuc.gocYapildi, saltOkunur: saltOkunur, kalicilik: kalicilik,
          kalici: typeof secenek.kaliciMi === 'function' ? !!secenek.kaliciMi() : true
        });
        yayinla({ tur: 'yuklendi', degisenTipler: sema.TIPLER.slice() });
        return acilisSonucu;
      });
    }

    async function yenidenOku() {
      await yukle();
      yayinla({ tur: 'yuklendi', degisenTipler: sema.TIPLER.slice() });
    }

    // ------------------------------------------------------------ atomik yazma (C.4)
    function hazirla(mevcut, degisiklik, ortam) {
      if (!degisiklik || typeof degisiklik !== 'object' || typeof degisiklik.then === 'function') throw gecersiz('degisiklikGecersiz');
      if (!Array.isArray(degisiklik.yaz) || !Array.isArray(degisiklik.sil)) throw gecersiz('degisiklikGecersiz');
      var ozet = duzNesneMi(degisiklik.ozet) ? sema.kopya(degisiklik.ozet) : {};
      if (typeof ozet.mesaj !== 'string') ozet.mesaj = '';
      var gorulen = new Set();
      var yaz = [];
      degisiklik.yaz.forEach(function (oge) {
        if (!duzNesneMi(oge) || typeof oge.id !== 'string' || !oge.id) throw gecersiz('ogeGecersiz');
        if (gorulen.has(oge.id)) throw gecersiz('yinelenenId', { id: oge.id });
        gorulen.add(oge.id);
        var onceki = mevcut.ogeler.get(oge.id);
        var k = sema.kopya(oge);
        if (onceki) {
          // Yalnız guncelleme değişmişse yazma yok.
          var karsilastir = Object.assign({}, k, { guncelleme: onceki.guncelleme });
          if (sema.kanonik(karsilastir) === sema.kanonik(onceki)) return;
          if (onceki.tip !== k.tip) throw gecersiz('tipDegisti', { id: k.id });
        }
        if (!k.olusturma) k.olusturma = ortam.simdi;
        if (!k.guncelleme || (onceki && k.guncelleme === onceki.guncelleme)) k.guncelleme = ortam.simdi;
        if (k.silindi === undefined) k.silindi = null;
        if (k.ornek === undefined) k.ornek = false;
        if ((k.id === 'ayarlar' || k.id === 'bakiye') && k.silindi !== null) throw gecersiz('silinemez', { id: k.id });
        var s = sema.ogeDogrula(k);
        if (s.length) throw gecersiz('ogeGecersiz', { sorunlar: s });
        yaz.push(sema.dondur(k));
      });
      var sil = [];
      degisiklik.sil.forEach(function (id) {
        if (typeof id !== 'string') throw gecersiz('degisiklikGecersiz');
        if (gorulen.has(id)) throw gecersiz('yinelenenId', { id: id });
        gorulen.add(id);
        if (id === 'ayarlar' || id === 'bakiye') throw gecersiz('silinemez', { id: id });
        if (mevcut.ogeler.has(id)) sil.push(id);
      });
      var yeniHam = (yaz.length || sil.length) ? sema.uygula(mevcut, { yaz: yaz, sil: sil }) : mevcut;
      if (yaz.length || sil.length) {
        var yeni = yeniSorunlar(yeniHam.aktif);
        if (yeni.length) throw new DepoHatasi('butunluk', { ek: { sorunlar: yeni.slice(0, 20) } });
      }
      var tipler = tipleri(yaz.map(function (o) { return o.tip; })
        .concat(sil.map(function (id) { var o = mevcut.ogeler.get(id); return o && o.tip; })));
      return { yaz: yaz, sil: sil, ozet: sema.dondur(ozet), yeniHam: yeniHam, tipler: tipler };
    }

    function ureticiCalistir(uretici, mevcut, ortam) {
      if (typeof uretici !== 'function') throw gecersiz('ureticiYok');
      try {
        return uretici(mevcut, ortam);
      } catch (e) {
        if (e instanceof DepoHatasi) throw e;
        if (e && typeof e.kod === 'string') throw gecersiz(e.kod, e.ek, e.alan);
        throw gecersiz('beklenmeyen', { mesaj: String(e && e.message) });
      }
    }

    function isle(uretici, sec) {
      return sirada(function () { return isleIc(uretici, sec || {}, 0); });
    }

    async function isleIc(uretici, sec, deneme) {
      hazirMi();
      var ortam = ortamYap();
      var mevcut = ham;
      var degisiklik = ureticiCalistir(uretici, mevcut, ortam);
      var h = hazirla(mevcut, degisiklik, ortam);
      if (!h.yaz.length && !h.sil.length) return Object.freeze({ gunlukId: null, ozet: h.ozet });
      var kayit = sec.gunluk === false ? null : geriAl.gunlukKaydi(mevcut, { yaz: h.yaz, sil: h.sil, ozet: h.ozet }, ortam, 'normal');
      try {
        await adaptor.yaz({ ogeYaz: h.yaz, ogeSil: h.sil, gunlukYaz: kayit ? [kayit] : [], gunlukSil: [], sayac: sayac });
      } catch (e) {
        if (eskiVeriMi(e) && deneme === 0) {
          await yenidenOku();
          return isleIc(uretici, sec, 1);
        }
        throw yazmaHatasi(e);
      }
      // Yalnız 'complete'ten sonra:
      ham = h.yeniHam;
      sayac += 1;
      sorunlariKaydet(ham.aktif);
      if (kayit) { gunluk.set(kayit.id, kayit); sonIslemKaydi = kayit; }
      yayinla({ tur: 'degisti', degisenTipler: h.tipler, ozet: h.ozet });
      return Object.freeze({ gunlukId: kayit ? kayit.id : null, ozet: h.ozet });
    }

    // ------------------------------------------------------------ geri al (C.6)
    function geriAlFn(gunlukId) {
      return sirada(function () { return geriAlIc(gunlukId, 0); });
    }

    async function geriAlIc(gunlukId, deneme) {
      hazirMi();
      var kayit = gunluk.get(gunlukId);
      var simdi = saat.simdi();
      if (!kayit || kayit.geriAlindi || geriAl.eskiMi(kayit.zaman, simdi)) return { tamam: false, neden: 'yok' };
      if (kayit.tur === 'yedekYukleme') {
        var r = await yuklemeIc(null, { kurtarmaId: kayit.kurtarmaId, geriAlinanKayit: kayit }, 0);
        if (!r.tamam) return { tamam: false, neden: 'yok' };
        return { tamam: true, ozet: Object.freeze({ mesaj: kayit.etiket }) };
      }
      // Bu işlemden sonra yüklenmiş (ve geri alınmamış) bir yedek varsa öğeler artık başka veridir.
      var engel = Array.from(gunluk.values()).some(function (k) {
        return k.tur === 'yedekYukleme' && k.id !== kayit.id && k.zaman >= kayit.zaman && !k.geriAlindi;
      });
      if (engel) return { tamam: false, neden: 'cakisma' };
      var yama = geriAl.geriAlYamasi(kayit, ham);
      if (!yama.tamam) return { tamam: false, neden: 'cakisma' };
      var yeniHam = sema.uygula(ham, yama.degisiklik);
      if (yeniSorunlar(yeniHam.aktif).length) return { tamam: false, neden: 'cakisma' };
      var guncel = sema.dondur(Object.assign({}, kayit, { geriAlindi: simdi }));
      try {
        await adaptor.yaz({ ogeYaz: yama.degisiklik.yaz, ogeSil: yama.degisiklik.sil, gunlukYaz: [guncel], gunlukSil: [], sayac: sayac });
      } catch (e) {
        if (eskiVeriMi(e) && deneme === 0) {
          await yenidenOku();
          return geriAlIc(gunlukId, 1);
        }
        throw yazmaHatasi(e);
      }
      var tipler = tipleri(kayit.once.map(function (x) { return x.oge && x.oge.tip; })
        .concat(kayit.sonra.map(function (x) { return x.oge && x.oge.tip; })));
      ham = yeniHam;
      sayac += 1;
      sorunlariKaydet(ham.aktif);
      gunluk.set(guncel.id, guncel);
      if (sonIslemKaydi && sonIslemKaydi.id === gunlukId) sonIslemKaydi = null;
      var ozet = { mesaj: kayit.etiket };
      if (kayit.odak) ozet.odak = kayit.odak;
      ozet = sema.dondur(ozet);
      yayinla({ tur: 'geriAlindi', degisenTipler: tipler, ozet: ozet });
      return { tamam: true, ozet: ozet };
    }

    function sonIslem() {
      if (!sonIslemKaydi || sonIslemKaydi.geriAlindi) return null;
      return { gunlukId: sonIslemKaydi.id, etiket: sonIslemKaydi.etiket, zaman: sonIslemKaydi.zaman };
    }

    function sonDegisiklikler() {
      var simdi = saat.simdi();
      var liste = Array.from(gunluk.values()).filter(function (k) {
        return !k.geriAlindi && !geriAl.eskiMi(k.zaman, simdi);
      });
      liste.sort(function (a, b) { return a.zaman < b.zaman ? 1 : (a.zaman > b.zaman ? -1 : (a.id < b.id ? 1 : -1)); });
      return Promise.resolve(liste.slice(0, SON_DEGISIKLIK_MAKS).map(function (k) {
        return Object.freeze({ gunlukId: k.id, etiket: k.etiket, zaman: k.zaman, tur: k.tur });
      }));
    }

    // ------------------------------------------------------------ çöp temizliği (C.7)
    function temizle() {
      return sirada(function () { return temizleIc(0); });
    }

    async function temizleIc(deneme) {
      if (!acik || kapandi || saltOkunur) return { silinenOge: 0, silinenGunluk: 0 };
      var simdi = saat.simdi(), bugun = saat.bugun();
      var k = geriAl.temizlenecekler(ham, Array.from(gunluk.values()), simdi);
      if (!k.ogeIdleri.length && !k.gunlukIdleri.length) {
        if (meta.sonTemizlik !== bugun) await metaGuncelle({ sonTemizlik: bugun });
        return { silinenOge: 0, silinenGunluk: 0 };
      }
      try {
        await adaptor.yaz({
          ogeYaz: [], ogeSil: k.ogeIdleri, gunlukYaz: [], gunlukSil: k.gunlukIdleri,
          metaYaz: { sonTemizlik: bugun }, sayac: sayac
        });
      } catch (e) {
        if (eskiVeriMi(e) && deneme === 0) { await yenidenOku(); return temizleIc(1); }
        throw yazmaHatasi(e);
      }
      ham = sema.uygula(ham, { yaz: [], sil: k.ogeIdleri });
      sayac += 1;
      k.gunlukIdleri.forEach(function (id) { gunluk.delete(id); });
      if (sonIslemKaydi && !gunluk.has(sonIslemKaydi.id)) sonIslemKaydi = null;
      meta.sonTemizlik = bugun;
      return { silinenOge: k.ogeIdleri.length, silinenGunluk: k.gunlukIdleri.length };
    }

    // ------------------------------------------------------------ yedek (C.9)
    function metaBilgi() { return { uygulamaSurumu: uygulamaSurumu, cihazId: meta.cihazId || '' }; }

    function yedekAl() {
      return sirada(async function () {
        if (!acik) throw new DepoHatasi('kapali', { hataKodu: 'acilmadi' });
        var r = yedek.olustur(ham, metaBilgi(), saat.simdi(), { bugun: saat.bugun() });
        var blob = typeof Blob !== 'undefined' ? new Blob([r.json], { type: 'application/json' }) : null;
        return { blob: blob, dosyaAdi: r.dosyaAdi, ozet: r.ozet, json: r.json };
      });
    }

    function yedekAlindi() {
      return isle(function (h, o) {
        return islemler().ayarDegistir(h, { sonYedekZamani: o.simdi, sonYedekTarihi: o.bugun }, o);
      }, { gunluk: false }).then(noop);
    }

    async function dosyaMetni(dosya) {
      if (typeof dosya === 'string') return dosya;
      if (!dosya || typeof dosya !== 'object') return null;
      if (typeof dosya.size === 'number' && dosya.size > MAKS_YEDEK_BAYT) return { buyuk: true };
      if (typeof dosya.text === 'function') return await dosya.text();
      if (typeof FileReader !== 'undefined') {
        return await new Promise(function (coz, red) {
          var fr = new FileReader();
          fr.onload = function () { coz(String(fr.result)); };
          fr.onerror = function () { red(fr.error); };
          fr.readAsText(dosya, 'utf-8');
        });
      }
      return null;
    }

    function yedekOku(dosya) {
      return Promise.resolve().then(async function () {
        var metin;
        try { metin = await dosyaMetni(dosya); } catch (e) { metin = null; }
        if (metin && typeof metin === 'object' && metin.buyuk) {
          return { tamam: false, kod: 'E24', neden: 'buyuk', mesaj: yedek.MESAJ.E24, aciklama: yedek.ACIKLAMA.buyuk };
        }
        var r = yedek.oku(metin);
        if (!r.tamam) return r;
        var hazirlik = Object.freeze({ ogeler: r.ogeler, ozet: r.ozet, kaynakSurum: r.kaynakSurum, olusturma: r.olusturma });
        hazirliklar.add(hazirlik);
        return { tamam: true, ozet: r.ozet, hazirlik: hazirlik, metin: yedek.ozetMetni(r.ozet) };
      });
    }

    async function kurtarmaBuda() {
      try {
        var liste = await adaptor.kurtarmaListe();
        liste.sort(function (a, b) { return a.zaman < b.zaman ? 1 : (a.zaman > b.zaman ? -1 : 0); });
        for (var i = KURTARMA_MAKS; i < liste.length; i++) await adaptor.kurtarmaSil(liste[i].id);
      } catch (e) { /* budama başarısızsa veri kaybı yok, yalnız fazladan kopya kalır */ }
    }

    /**
     * Yedek ya da kurtarma kopyasını yükler. Önce şimdiki verinin kurtarma kopyası, sonra TEK işlemde
     * ogeler temizlenip yeniler yazılır (ya hepsi ya hiçbiri).
     * ogeler null ise sec.kurtarmaId'deki kopya okunur.
     */
    async function yuklemeIc(ogeler, sec, deneme) {
      hazirMi();
      var etiket = sec.etiket || 'Yedek yüklendi';
      if (ogeler === null) {
        var kp;
        try { kp = await adaptor.kurtarmaOku(sec.kurtarmaId); } catch (e) { throw yazmaHatasi(e); }
        var okunan = kp ? yedek.oku(kp.json) : null;
        if (!okunan || !okunan.tamam) {
          if (sec.geriAlinanKayit) return { tamam: false };
          throw gecersiz(kp ? 'kurtarmaBozuk' : 'kurtarmaYok');
        }
        ogeler = okunan.ogeler;
      }
      var ortam = ortamYap();
      if (sec.yedekOlusturma !== undefined) ogeler = sonYedekBirlestir(ogeler, sec.yedekOlusturma);
      var yeniHam = sema.hamOlustur(ogeler);
      var kopyasi = {
        id: sema.yeniId('kp'),
        zaman: ortam.simdi,
        neden: sec.neden || 'yedekYukleme',
        ozet: yedek.ozet(Array.from(ham.ogeler.values()), ortam.simdi),
        json: yedek.olustur(ham, metaBilgi(), ortam.simdi, { silinenlerDahil: true }).json
      };
      try { await adaptor.kurtarmaYaz(kopyasi); } catch (e) { throw yazmaHatasi(e); }
      var gunlukYaz = [];
      var yeniKayit = null;
      if (sec.geriAlinanKayit) {
        gunlukYaz.push(sema.dondur(Object.assign({}, sec.geriAlinanKayit, { geriAlindi: ortam.simdi })));
      } else {
        yeniKayit = sema.dondur({
          id: sema.yeniId('gn'), zaman: ortam.simdi, tur: 'yedekYukleme', etiket: etiket,
          once: [], sonra: [], geriAlindi: null, kurtarmaId: kopyasi.id
        });
        gunlukYaz.push(yeniKayit);
      }
      try {
        await adaptor.yaz({
          ogeleriTemizle: true, ogeYaz: ogeler, ogeSil: [], gunlukYaz: gunlukYaz, gunlukSil: [],
          metaYaz: { semaSurumu: GUNCEL }, sayac: sayac
        });
      } catch (e) {
        try { await adaptor.kurtarmaSil(kopyasi.id); } catch (e2) { /* fazladan kopya zararsız */ }
        if (eskiVeriMi(e) && deneme === 0) {
          await yenidenOku();
          return yuklemeIc(ogeler, sec, 1);
        }
        throw yazmaHatasi(e);
      }
      ham = yeniHam;
      sayac += 1;
      sorunlariKaydet(ham.aktif);
      gunlukYaz.forEach(function (k) { gunluk.set(k.id, k); });
      sonIslemKaydi = null;
      await kurtarmaBuda();
      yayinla({ tur: 'degisti', degisenTipler: sema.TIPLER.slice(), ozet: sema.dondur({ mesaj: etiket }) });
      return { tamam: true, gunlukId: yeniKayit ? yeniKayit.id : null };
    }

    /**
     * KABUL DÜŞÜK-3: yüklenen ayarların sonYedek bilgisi = en yenisi (yedekteki değer, yedek dosyasının oluşturma zamanı,
     * bu cihazdaki değer). Bir yedek, kendisinden eski bir "son yedek" bilgisi taşıyıp uyarıyı yanlış tetiklemesin.
     * sonYedekTarihi dosya için oluşturma zamanının tarih kısmıdır (UTC; en kötü bir gün erken uyarır).
     */
    function sonYedekBirlestir(ogeler, olusturma) {
      var adaylar = [];
      function ekle(zaman, tarih) { if (zaman && sema.isoMu(zaman)) adaylar.push({ zaman: zaman, tarih: sema.tarihMi(tarih) ? tarih : zaman.slice(0, 10) }); }
      var cihaz = ham.ogeler.get('ayarlar');
      if (cihaz && cihaz.silindi === null) ekle(cihaz.sonYedekZamani, cihaz.sonYedekTarihi);
      ekle(olusturma, null);
      var degisti = false;
      var sonuc = ogeler.map(function (o) {
        if (o.id !== 'ayarlar' || o.tip !== 'ayarlar') return o;
        var liste = adaylar.slice();
        if (o.sonYedekZamani && sema.isoMu(o.sonYedekZamani)) liste.push({ zaman: o.sonYedekZamani, tarih: o.sonYedekTarihi || o.sonYedekZamani.slice(0, 10) });
        if (!liste.length) return o;
        liste.sort(function (a, b) { return a.zaman < b.zaman ? 1 : (a.zaman > b.zaman ? -1 : 0); });
        var en = liste[0];
        if (en.zaman === o.sonYedekZamani && en.tarih === o.sonYedekTarihi) return o;
        degisti = true;
        return sema.dondur(Object.assign({}, o, { sonYedekZamani: en.zaman, sonYedekTarihi: en.tarih }));
      });
      return degisti ? sonuc : ogeler;
    }

    function yedekYukle(hazirlik) {
      return sirada(async function () {
        if (!hazirlik || !hazirliklar.has(hazirlik)) throw gecersiz('hazirlikGecersiz');
        var r = await yuklemeIc(hazirlik.ogeler, { neden: 'yedekYukleme', etiket: 'Yedek yüklendi', yedekOlusturma: hazirlik.olusturma }, 0);
        return { gunlukId: r.gunlukId };
      });
    }

    function kurtarmaKopyalari() {
      return sirada(async function () {
        var liste;
        try { liste = await adaptor.kurtarmaListe(); } catch (e) { throw yazmaHatasi(e); }
        liste.sort(function (a, b) { return a.zaman < b.zaman ? 1 : (a.zaman > b.zaman ? -1 : 0); });
        return liste.map(function (k) { return Object.freeze({ id: k.id, zaman: k.zaman, neden: k.neden, ozet: k.ozet }); });
      });
    }

    function kurtarmaYukle(id) {
      return sirada(async function () {
        await yuklemeIc(null, { kurtarmaId: id, neden: 'kurtarmaOncesi', etiket: 'Kurtarma kopyası yüklendi' }, 0);
      });
    }

    // ------------------------------------------------------------ tümünü sil (AKIS §4.4)
    function tumunuSil() {
      return sirada(async function () {
        if (!acik) throw new DepoHatasi('kapali', { hataKodu: 'acilmadi' });
        if (kapandi) throw new DepoHatasi('kapali', { hataKodu: 'baglantiKapandi' });
        if (saltOkunur) throw new DepoHatasi('saltOkunur');
        try { await adaptor.hepsiniSil(); } catch (e) { throw yazmaHatasi(e); }
        ham = sema.hamOlustur([]);
        gunluk = new Map();
        meta = {};
        sayac = 0;
        sonIslemKaydi = null;
        try {
          await yukle();   // boş depoyu ilk açılış gibi kurar (ayarlar, kategoriler)
        } catch (e) {
          acik = false;    // bir sonraki ac() yeniden kurar
        }
        yayinla({ tur: 'silindi', degisenTipler: sema.TIPLER.slice() });
      });
    }

    // ------------------------------------------------------------ örnek veri
    function ornekVarMi() {
      if (ornekOnbellek.ham === ham) return ornekOnbellek.deger;
      var var_ = false;
      ham.ogeler.forEach(function (o) { if (!var_ && o.ornek === true && o.silindi === null) var_ = true; });
      ornekOnbellek = { ham: ham, deger: var_ };
      return var_;
    }

    // ------------------------------------------------------------ taslak
    function taslakYaz(anahtar, veri) {
      return sirada(async function () {
        if (!acik) throw new DepoHatasi('kapali', { hataKodu: 'acilmadi' });
        try { await adaptor.taslakYaz(anahtar, sema.kopya(veri)); } catch (e) { throw yazmaHatasi(e); }
      });
    }
    function taslakOku(anahtar) {
      return sirada(async function () {
        if (!acik) return null;
        try { return await adaptor.taslakOku(anahtar); } catch (e) { return null; }
      });
    }
    function taslakSil(anahtar) {
      return sirada(async function () {
        if (!acik) return;
        try { await adaptor.taslakSil(anahtar); } catch (e) { throw yazmaHatasi(e); }
      });
    }

    // ------------------------------------------------------------ diğerleri
    function yenidenYukle() {
      return sirada(async function () {
        if (!acik || kapandi) return;
        await yenidenOku();
      });
    }

    function abone(dinleyici) {
      aboneler.add(dinleyici);
      return function () { aboneler.delete(dinleyici); };
    }

    function baglantiKapandi() {
      if (kapandi) return;
      kapandi = true;
      yayinla({ tur: 'kapandi', degisenTipler: [] });
    }

    function uretici(ad) {
      return function () {
        var arg = Array.prototype.slice.call(arguments);
        return isle(function (h, o) { var f = islemler()[ad]; return f.apply(null, [h].concat(arg, [o])); });
      };
    }

    var depo = {
      ac: ac,
      durum: function () { return ham.aktif; },
      ham: function () { return ham; },
      isle: isle,
      geriAl: geriAlFn,
      sonIslem: sonIslem,
      sonDegisiklikler: sonDegisiklikler,
      copeAt: uretici('copeAt'),
      coptenGeriAl: geriAlFn,
      temizle: temizle,
      yedekAl: yedekAl,
      yedekAlindi: yedekAlindi,
      yedekOku: yedekOku,
      yedekYukle: yedekYukle,
      kurtarmaKopyalari: kurtarmaKopyalari,
      kurtarmaYukle: kurtarmaYukle,
      tumunuSil: tumunuSil,
      ornekYukle: uretici('ornekYukle'),
      ornekSil: uretici('ornekSil'),
      ornekVarMi: ornekVarMi,
      taslakYaz: taslakYaz,
      taslakOku: taslakOku,
      taslakSil: taslakSil,
      yenidenYukle: yenidenYukle,
      abone: abone,
      kaliciMi: function () { return typeof secenek.kaliciMi === 'function' ? !!secenek.kaliciMi() : true; },
      baglantiKapandi: baglantiKapandi,
      sorunlar: function () { return acilisSorunlari.slice(); }
    };
    Object.defineProperty(depo, 'saltOkunur', { get: function () { return saltOkunur; }, enumerable: true });
    return Object.freeze(depo);
  }

  return Object.freeze({
    olustur: olustur,
    bellekAdaptoru: bellekAdaptoru,
    DepoHatasi: DepoHatasi,
    yazmaHatasi: yazmaHatasi
  });
}));
