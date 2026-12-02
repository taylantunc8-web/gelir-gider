/* Gelir Gider Takip - depo kurulumu (MIMARI E.1, C.3-5, C.10).
 * GG.depo = GG.motor.olustur(...). Kalıcı depolama izni, sekmeler arası bildirim, IndexedDB yoksa bellek yedeği.
 *
 * SOZLESME-NOTU: IndexedDB hiç açılamıyorsa (yok, file:// kısıtı, gizli pencere, eski Safari) motor bellek
 *   adaptörüyle çalışmayı sürdürür ve GG.depo.kaliciMi() false döner; arayüz "Kayıtlar bu cihaza kaydedilemiyor"
 *   şeridini gösterir. IndexedDB VAR ama açılamıyorsa (geçici hata, engelleme) bellek yedeğine GEÇİLMEZ:
 *   ac() DepoHatasi('acilamadi') ile reddeder (C.3-1; var olan kayıtlar boş görünüp üstüne yazılmasın diye).
 */
(function () {
  'use strict';
  var GG = (window.GG = window.GG || {});

  GG.saat = {
    bugun: function () { return GG.tarih.cihazBugun(); },
    simdi: function () { return new Date().toISOString(); }
  };

  var depo = null;

  /** IndexedDB'yi dener; "desteklenmiyor" hatasında bir kez bellek adaptörüne geçer. */
  function gecisliAdaptor(idb, bellekYap) {
    var ic = idb;
    var kalici = true;
    var s = {
      kaliciMi: function () { return kalici; },
      ac: function () {
        return Promise.resolve().then(function () { return ic.ac(); }).catch(function (e) {
          if (ic === idb && e && e.desteklenmiyor) {
            ic = bellekYap();
            kalici = false;
            return ic.ac();
          }
          throw e;
        });
      },
      kapat: function () { ic.kapat(); }
    };
    ['hepsiniOku', 'yaz', 'kurtarmaYaz', 'kurtarmaListe', 'kurtarmaOku', 'kurtarmaSil',
      'taslakYaz', 'taslakOku', 'taslakSil', 'hepsiniSil'].forEach(function (ad) {
      s[ad] = function () { return ic[ad].apply(ic, arguments); };
    });
    return s;
  }

  function kaliciIste() {
    var pwa = GG.pwa;
    if (!pwa || typeof pwa.kaliciDepolamaIste !== 'function') return Promise.resolve('desteklenmiyor');
    var destek = false;
    try { destek = !!(navigator.storage && navigator.storage.persist); } catch (e) { destek = false; }
    if (!destek) return Promise.resolve('desteklenmiyor');
    return Promise.resolve(pwa.kaliciDepolamaIste()).then(function (verildi) {
      return verildi ? 'verildi' : 'reddedildi';
    }, function () { return 'reddedildi'; });
  }

  var adaptor = gecisliAdaptor(
    GG.idbAdaptoru({
      kapandi: function () { if (depo) depo.baglantiKapandi(); }
    }),
    function () { return GG.motor.bellekAdaptoru(); }
  );

  depo = GG.motor.olustur(adaptor, GG.saat, GG.SURUM || '0.0.0', {
    kaliciIste: kaliciIste,
    kaliciMi: adaptor.kaliciMi
  });
  GG.depo = depo;

  // ---------------------------------------------------------------- sekmeler arası bildirim (C.10)
  var kanal = null;
  try {
    if (typeof BroadcastChannel !== 'undefined') kanal = new BroadcastChannel('gelirGider');
  } catch (e) { kanal = null; }

  if (kanal) {
    depo.abone(function (olay) {
      if (!depo.kaliciMi()) return;   // bellekteki veri başka sekmeyle paylaşılmaz
      if (olay.tur === 'degisti' || olay.tur === 'geriAlindi' || olay.tur === 'silindi') {
        try { kanal.postMessage({ tur: 'degisti' }); } catch (e) { /* yoksay */ }
      }
    });
    kanal.onmessage = function (ev) {
      if (!ev || !ev.data || ev.data.tur !== 'degisti') return;
      if (!depo.kaliciMi()) return;
      depo.yenidenYukle().catch(function () { /* bir sonraki yazma zaten yeniden okur */ });
    };
  }
})();
