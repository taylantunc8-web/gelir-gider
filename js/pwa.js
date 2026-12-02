/* Gelir Gider Takip - PWA yardımcısı (klasik script). Ağ isteği, analitik ya da telemetri yok. */
(function () {
  'use strict';
  var GG = (window.GG = window.GG || {});

  var bekleyen = null;          // yüklenmiş, devreye girmeyi bekleyen yeni worker
  var kurulumOlayi = null;      // beforeinstallprompt olayı
  var yenilendi = false;        // yenileme döngüsüne karşı koruma
  var guncellemeIstendi = false;

  function olayGonder(ad) {
    try { window.dispatchEvent(new CustomEvent(ad)); } catch (e) { /* eski tarayıcı */ }
  }

  function kayitUygunMu() {
    if (!('serviceWorker' in navigator)) return false;
    var p = location.protocol;
    if (p === 'https:') return true;
    var h = location.hostname;
    return p === 'http:' && (h === 'localhost' || h === '127.0.0.1' || h === '[::1]');
  }

  function bekleyeniIsle(kayit) {
    if (kayit.waiting && navigator.serviceWorker.controller) {
      bekleyen = kayit.waiting;
      olayGonder('gg:guncelleme-hazir');
    }
  }

  function izle(kayit) {
    bekleyeniIsle(kayit);
    kayit.addEventListener('updatefound', function () {
      var yeni = kayit.installing;
      if (!yeni) return;
      yeni.addEventListener('statechange', function () {
        if (yeni.state === 'installed' && navigator.serviceWorker.controller) {
          bekleyen = kayit.waiting || yeni;
          olayGonder('gg:guncelleme-hazir');
        }
      });
    });
  }

  function kaydet() {
    if (!kayitUygunMu()) return;
    navigator.serviceWorker.addEventListener('controllerchange', function () {
      // Yalnız kullanıcı "güncelle" dediyse ve bir kez yenile.
      if (!guncellemeIstendi || yenilendi) return;
      yenilendi = true;
      location.reload();
    });
    navigator.serviceWorker.register('./sw.js', { scope: './' }).then(function (kayit) {
      izle(kayit);
      // Uygulama öne gelince yeni sürüm var mı diye bak
      document.addEventListener('visibilitychange', function () {
        if (document.visibilityState === 'visible') {
          try { kayit.update().catch(function () {}); } catch (e) { /* yoksay */ }
        }
      });
    }).catch(function () { /* sessiz: uygulama yine de çalışır */ });
  }

  var pwa = GG.pwa = {};

  pwa.guncelle = function () {
    if (!bekleyen) return false;
    guncellemeIstendi = true;
    bekleyen.postMessage({ tip: 'GUNCELLE' });
    return true;
  };

  pwa.guncellemeVarMi = function () { return !!bekleyen; };

  pwa.kaliciDepolamaIste = function () {
    try {
      if (navigator.storage && navigator.storage.persist) {
        return navigator.storage.persist().then(function (s) { return !!s; }, function () { return false; });
      }
    } catch (e) { /* yoksay */ }
    return Promise.resolve(false);
  };

  pwa.kalici = function () {
    try {
      if (navigator.storage && navigator.storage.persisted) {
        return navigator.storage.persisted().then(function (s) { return !!s; }, function () { return false; });
      }
    } catch (e) { /* yoksay */ }
    return Promise.resolve(false);
  };

  pwa.anaEkrandaMi = function () {
    try {
      if (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) return true;
    } catch (e) { /* yoksay */ }
    return navigator.standalone === true;
  };

  pwa.platform = function () {
    var ua = navigator.userAgent || '';
    if (/iPhone|iPad|iPod/.test(ua)) return 'ios';
    if (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) return 'ios'; // iPadOS
    if (/Android/i.test(ua)) return 'android';
    return 'masaustu';
  };

  pwa.kurulabilirMi = function () { return !!kurulumOlayi; };

  pwa.kur = function () {
    var olay = kurulumOlayi;
    if (!olay) return Promise.resolve('yok');
    kurulumOlayi = null; // olay bir kez kullanılabilir
    olayGonder('gg:kurulum-durumu');
    return Promise.resolve(olay.prompt()).then(function () {
      return olay.userChoice;
    }).then(function (secim) {
      return secim && secim.outcome === 'accepted' ? 'kabul' : 'ret';
    }).catch(function () { return 'yok'; });
  };

  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    kurulumOlayi = e;
    olayGonder('gg:kurulum-durumu');
  });

  window.addEventListener('appinstalled', function () {
    kurulumOlayi = null;
    olayGonder('gg:kurulum-durumu');
  });

  kaydet();
})();
