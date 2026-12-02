/* Gelir Gider Takip - yedek biçimi, okuma ve doğrulama (MIMARI C.9, E.4). Saf; hiçbir girdide atmaz. */
(function (kok, fabrika) {
  if (typeof module === 'object' && module.exports) {
    module.exports = fabrika(require('./sema.js'), require('./goc.js'));
  } else {
    kok.GG = kok.GG || {};
    kok.GG.yedek = fabrika(kok.GG.sema, kok.GG.goc);
  }
}(typeof self !== 'undefined' ? self : this, function (sema, goc) {
  'use strict';

  var BICIM = 'gelir-gider-yedek';
  var BICIM_SURUMU = 1;
  var MAKS_OGE = 200000;
  var MAKS_UZUNLUK = 64 * 1024 * 1024;   // 64 MB metin

  // E24 / E25 metinleri MIMARI D.11 ile birebir.
  var MESAJ = {
    E24: 'Bu dosya bir yedek dosyası gibi görünmüyor. Başka bir dosya seçin.',
    E25: 'Bu yedek uygulamanın daha yeni bir sürümünden. Önce uygulamayı güncelleyin.'
  };
  // Ayrıntı (ekranda istenirse küçük yazıyla; teknik terim yok).
  var ACIKLAMA = {
    bos: 'Dosya boş.',
    buyuk: 'Dosya bir yedek için çok büyük.',
    json: 'Dosya okunamadı ya da yarım kalmış.',
    bicim: 'Bu dosya başka bir uygulamaya ait.',
    surum: 'Yedeğin sürüm bilgisi bozuk.',
    yeniSurum: 'Yedek, bu uygulamadan daha yeni bir sürümle alınmış.',
    ogeler: 'Yedekte kayıt listesi yok.',
    eksik: 'Yedekte gerekli bilgiler eksik (ayarlar ya da temel kategoriler).',
    yinelenenId: 'Yedekte aynı kayıt iki kez var.',
    tutar: 'Yedekteki bazı tutarlar bozuk (tam kuruş değil).',
    ogeGecersiz: 'Yedekteki bazı kayıtlar bozuk.',
    butunluk: 'Yedekteki kayıtlar birbiriyle tutarsız (örneğin kartı olmayan harcama).',
    goc: 'Yedek bu sürüme taşınamadı.'
  };

  function ret(kod, neden, ek) {
    var r = { tamam: false, kod: kod, neden: neden, mesaj: MESAJ[kod], aciklama: ACIKLAMA[neden] || '' };
    if (ek) r.ek = ek;
    return r;
  }

  function say(ogeler, tip) {
    var n = 0;
    for (var i = 0; i < ogeler.length; i++) if (ogeler[i].tip === tip && ogeler[i].silindi === null) n++;
    return n;
  }

  /** YedekOzeti. kayitSayisi = tek kayıt + taksit planı + düzenli kalem + borç kaydı (C.9). */
  function ozet(ogeler, tarih) {
    var liste = ogeler instanceof Map ? Array.from(ogeler.values()) : (ogeler || []);
    var kayit = say(liste, 'kayit'), taksit = say(liste, 'taksit'), duzenli = say(liste, 'duzenli'), borc = say(liste, 'borc');
    return Object.freeze({
      kayitSayisi: kayit + taksit + duzenli + borc,
      kartSayisi: say(liste, 'kart'),
      taksitSayisi: taksit,
      duzenliSayisi: duzenli,
      kisiSayisi: say(liste, 'kisi'),
      tarih: tarih || null
    });
  }

  /** "152 kayıt, 3 kart" */
  function ozetMetni(oz) {
    var p = [oz.kayitSayisi + ' kayıt'];
    if (oz.kartSayisi > 0) p.push(oz.kartSayisi + ' kart');
    return p.join(', ');
  }

  function ogeSirasi(a, b) { return a.id < b.id ? -1 : (a.id > b.id ? 1 : 0); }

  /**
   * Yedek dosyası üretir (kanonik JSON). Yalnız silindi === null öğeler.
   * sec.bugun: dosya adındaki yerel tarih. sec.silinenlerDahil: kurtarma kopyası için çöptekiler de girer.
   */
  function olustur(ham, meta, simdi, sec) {
    sec = sec || {};
    var ogeler = [];
    ham.ogeler.forEach(function (o) {
      if (o.silindi === null || sec.silinenlerDahil) ogeler.push(o);
    });
    ogeler.sort(ogeSirasi);
    var oz = ozet(ogeler, simdi);
    var belge = {
      bicim: BICIM,
      bicimSurumu: BICIM_SURUMU,
      semaSurumu: sec.semaSurumu || sema.SEMA_SURUMU,
      uygulamaSurumu: String((meta && meta.uygulamaSurumu) || ''),
      olusturma: simdi,
      cihazId: String((meta && meta.cihazId) || ''),
      ozet: oz,
      ogeler: ogeler
    };
    var gun = sec.bugun || String(simdi).slice(0, 10);
    return { json: sema.kanonik(belge), dosyaAdi: 'gelir-gider-yedek-' + gun + '.json', ozet: oz };
  }

  function duzNesneMi(x) {
    if (x === null || typeof x !== 'object' || Array.isArray(x)) return false;
    var p = Object.getPrototypeOf(x);
    return p === Object.prototype || p === null;
  }

  /**
   * Yedek metnini okur, eski şemalıysa göç zincirinden geçirir ve doğrular. Hiçbir zaman atmaz.
   * → { tamam: true, ozet, ogeler (göç edilmiş, dondurulmuş), kaynakSurum, olusturma, uygulamaSurumu }
   *   | { tamam: false, kod: 'E24'|'E25', neden, mesaj, aciklama }
   */
  function oku(metin, sec) {
    try {
      return okuIc(metin, sec || {});
    } catch (e) {
      return ret('E24', 'json');
    }
  }

  function okuIc(metin, sec) {
    var guncel = sec.guncelSurum || goc.GUNCEL;   // sec.gocler / sec.guncelSurum yalnız test içindir
    if (typeof metin !== 'string') return ret('E24', 'json');
    if (metin.length > MAKS_UZUNLUK) return ret('E24', 'buyuk');
    if (metin.charCodeAt(0) === 0xFEFF) metin = metin.slice(1);
    if (!metin.trim()) return ret('E24', 'bos');
    var belge;
    try { belge = JSON.parse(metin); } catch (e) { return ret('E24', 'json'); }
    if (!duzNesneMi(belge) || belge.bicim !== BICIM) return ret('E24', 'bicim');
    if (!Number.isInteger(belge.bicimSurumu) || belge.bicimSurumu < 1) return ret('E24', 'surum');
    if (!Number.isInteger(belge.semaSurumu) || belge.semaSurumu < 1) return ret('E24', 'surum');
    if (belge.bicimSurumu > BICIM_SURUMU || belge.semaSurumu > guncel) return ret('E25', 'yeniSurum');
    if (!Array.isArray(belge.ogeler)) return ret('E24', 'ogeler');
    if (belge.ogeler.length > MAKS_OGE) return ret('E24', 'buyuk');
    for (var i = 0; i < belge.ogeler.length; i++) {
      if (!duzNesneMi(belge.ogeler[i])) return ret('E24', 'ogeGecersiz');
    }

    var gocSonucu;
    try {
      gocSonucu = sec.gocler ? goc.zincir(belge.ogeler, belge.semaSurumu, sec.gocler, guncel) : goc.gocEt(belge.ogeler, belge.semaSurumu);
    } catch (e) {
      if (e && e.kod === 'yeniSurum') return ret('E25', 'yeniSurum');
      return ret('E24', 'goc');
    }
    var ogeler = gocSonucu.ogeler;

    var gorulen = Object.create(null);
    for (var j = 0; j < ogeler.length; j++) {
      var id = ogeler[j] && ogeler[j].id;
      if (typeof id === 'string') {
        if (gorulen[id]) return ret('E24', 'yinelenenId', { id: id });
        gorulen[id] = true;
      }
    }

    var tumSorunlar = [];
    for (var k = 0; k < ogeler.length; k++) {
      var s = sema.ogeDogrula(ogeler[k]);
      if (s.length) tumSorunlar = tumSorunlar.concat(s);
      if (tumSorunlar.length > 50) break;
    }
    if (tumSorunlar.length) {
      var tutarSorunu = tumSorunlar.some(function (x) { return x.kod === 'tutarTamSayiDegil' || x.kod === 'tutarEksi'; });
      return ret('E24', tutarSorunu ? 'tutar' : 'ogeGecersiz', { sorunlar: tumSorunlar.slice(0, 20) });
    }

    var ham = sema.hamOlustur(ogeler);
    var ayarlar = ham.ogeler.get('ayarlar'), bakiye = ham.ogeler.get('bakiye');
    var diger = ham.ogeler.get('diger'), digerGelir = ham.ogeler.get('digerGelir');
    if (!ayarlar || ayarlar.tip !== 'ayarlar' || ayarlar.silindi !== null ||
        !bakiye || bakiye.tip !== 'bakiye' || bakiye.silindi !== null ||
        !diger || diger.tip !== 'kategori' || diger.silindi !== null ||
        !digerGelir || digerGelir.tip !== 'kategori' || digerGelir.silindi !== null) {
      return ret('E24', 'eksik');
    }
    var bs = sema.butunluk(ham.aktif);
    if (bs.length) return ret('E24', 'butunluk', { sorunlar: bs.slice(0, 20) });

    var dizi = Array.from(ham.ogeler.values());
    var olusturma = sema.isoMu(belge.olusturma) ? belge.olusturma : null;
    return {
      tamam: true,
      ozet: ozet(dizi, olusturma),
      ogeler: Object.freeze(dizi),
      kaynakSurum: belge.semaSurumu,
      olusturma: olusturma,
      uygulamaSurumu: typeof belge.uygulamaSurumu === 'string' ? belge.uygulamaSurumu : ''
    };
  }

  return Object.freeze({
    BICIM: BICIM,
    BICIM_SURUMU: BICIM_SURUMU,
    MESAJ: MESAJ,
    ACIKLAMA: ACIKLAMA,
    olustur: olustur,
    oku: oku,
    ozet: ozet,
    ozetMetni: ozetMetni
  });
}));
