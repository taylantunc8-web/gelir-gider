/* Gelir Gider Takip - service worker. VARLIKLAR listesini araclar/surum.py yeniden yazar; elle düzenlemeyin. */
'use strict';

const SURUM = '1.0.0';
const ONBELLEK = 'gg-' + SURUM;

const VARLIKLAR = [
/*VARLIKLAR-BASLA*/
  './',
  './core/birikim.js',
  './core/borc.js',
  './core/disari.js',
  './core/dogrula.js',
  './core/donem.js',
  './core/ics.js',
  './core/kart.js',
  './core/net.js',
  './core/para.js',
  './core/rapor.js',
  './core/sabitler.js',
  './core/taksit.js',
  './core/tarih.js',
  './core/tekrar.js',
  './css/ekranlar2.css',
  './css/fonts.css',
  './css/temel.css',
  './fonts/sfd-400.woff2',
  './fonts/sfd-500.woff2',
  './fonts/sfd-600.woff2',
  './fonts/sfd-700.woff2',
  './fonts/sfr-500.woff2',
  './fonts/sfr-600.woff2',
  './fonts/sfr-700.woff2',
  './fonts/sft-400.woff2',
  './fonts/sft-500.woff2',
  './fonts/sft-600.woff2',
  './fonts/sft-700.woff2',
  './icons/apple-touch-icon-180.png',
  './icons/favicon-32.png',
  './icons/favicon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/maskable-512.png',
  './index.html',
  './js/depo.js',
  './js/ekranlar/ayarlar.js',
  './js/ekranlar/birikim.js',
  './js/ekranlar/borc.js',
  './js/ekranlar/buay.js',
  './js/ekranlar/grafik.js',
  './js/ekranlar/kartlar.js',
  './js/ekranlar/kayit.js',
  './js/ekranlar/tanitim.js',
  './js/idb.js',
  './js/pwa.js',
  './js/surum.js',
  './js/ui/bilesenler.js',
  './js/ui/ekran.js',
  './js/ui/pencereler.js',
  './js/ui/yardimci.js',
  './js/uygulama.js',
  './kurulum.html',
  './manifest.webmanifest',
  './veri/geriAl.js',
  './veri/goc.js',
  './veri/islemler.js',
  './veri/motor.js',
  './veri/ornek.js',
  './veri/sema.js',
  './veri/yedek.js',
/*VARLIKLAR-BITIR*/
];

self.addEventListener('install', (olay) => {
  olay.waitUntil((async () => {
    const depo = await caches.open(ONBELLEK);
    // Biri bile inmezse kurulum başarısız olur (eksik sürüm yarım kalmasın).
    await Promise.all(VARLIKLAR.map(async (yol) => {
      const yanit = await fetch(new Request(yol, { cache: 'reload' }));
      if (!yanit.ok) throw new Error('Önbelleğe alınamadı: ' + yol + ' (' + yanit.status + ')');
      await depo.put(new Request(yol), yanit);
    }));
  })());
});

self.addEventListener('activate', (olay) => {
  olay.waitUntil((async () => {
    const adlar = await caches.keys();
    await Promise.all(adlar
      .filter((ad) => ad.indexOf('gg-') === 0 && ad !== ONBELLEK)
      .map((ad) => caches.delete(ad)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', (olay) => {
  if (olay.data && olay.data.tip === 'GUNCELLE') self.skipWaiting();
});

self.addEventListener('fetch', (olay) => {
  const istek = olay.request;
  if (istek.method !== 'GET') return;
  const url = new URL(istek.url);
  if (url.origin !== self.location.origin) return; // başka kökene dokunma

  if (istek.mode === 'navigate') {
    olay.respondWith((async () => {
      const depo = await caches.open(ONBELLEK);
      // Kurulum sayfası kendi dosyasıyla açılır; diğer gezintilerde uygulama kabuğu döner.
      const kendisi = await depo.match(istek, { ignoreSearch: true });
      if (kendisi) return kendisi;
      const kabuk = (await depo.match('./index.html')) || (await depo.match('./'));
      if (kabuk) return kabuk;
      try { return await fetch(istek); } catch (e) { return Response.error(); }
    })());
    return;
  }

  olay.respondWith((async () => {
    const depo = await caches.open(ONBELLEK);
    const kayit = await depo.match(istek, { ignoreSearch: true });
    if (kayit) return kayit;
    try {
      return await fetch(istek);
    } catch (e) {
      return Response.error();
    }
  })());
});
