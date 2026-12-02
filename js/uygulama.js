/* Gelir Gider Takip - açılış (ARAYÜZ-1, son yüklenen dosya). MIMARI F.4: tema/yazı boyu → GG.depo.ac() →
   hata ise tam ekran → tanıtım ya da ekranlar → günlük temizlik. Şeritler: yeni sürüm, salt okunur, başka pencere. */
(function () {
  'use strict';
  var GG = (window.GG = window.GG || {});
  var ui = GG.ui;
  var byId = function (id) { return document.getElementById(id); };
  var t0 = performance.now();

  /* ---------- görünüm: depo açılmadan önce son bilinen tema (yanıp sönmesin) ---------- */
  var gorunum = null;
  try { gorunum = JSON.parse(localStorage.getItem('gg-gorunum') || 'null'); } catch (e) { gorunum = null; }
  ui.tema.uygula((gorunum && gorunum.tema) || 'sistem');
  ui.yaziBoyu.uygula((gorunum && gorunum.boyut) || 'normal');
  function gorunumUygula(a) {
    if (!a) return;
    var tema = a.tema || 'sistem', boyut = a.yaziBoyu || 'normal';
    if (ui.tema.secim() !== tema) ui.tema.uygula(tema);
    ui.yaziBoyu.uygula(boyut);
    try { localStorage.setItem('gg-gorunum', JSON.stringify({ tema: tema, boyut: boyut })); } catch (e) { /* yok */ }
  }

  ui.pencereleriBagla();
  ui.ikonlariDoldur(byId('nav'));

  /* ---------- şeritler ---------- */
  var seridi = byId('surumSeridi');
  function surumGoster() { seridi.hidden = false; }
  window.addEventListener('gg:guncelleme-hazir', surumGoster);
  try { if (GG.pwa && GG.pwa.guncellemeVarMi()) surumGoster(); } catch (e) { /* yok */ }
  seridi.addEventListener('click', function () {
    seridi.textContent = 'Güncelleniyor…';
    try { if (!GG.pwa.guncelle()) location.reload(); } catch (e) { location.reload(); }
  });
  var bilgi = byId('bilgiSeridi');
  function bilgiGoster(metin, yenile) {
    bilgi.textContent = metin; bilgi.hidden = false;
    bilgi.onclick = yenile ? function () { location.reload(); } : function () { bilgi.hidden = true; };
  }
  window.addEventListener('gg:depo-kapandi', function () { bilgiGoster('Uygulama başka bir pencerede güncellendi. Sayfayı yenileyin.', true); });

  /* ---------- üst çubuk ve FAB ---------- */
  byId('themeBtn').addEventListener('click', function (e) {
    ui.titret();
    var yeni = ui.tema.gorunen() === 'dark' ? 'acik' : 'koyu';
    ui.tema.uygula(yeni, { koken: e.currentTarget });
    if (basladi) ui.ayarYaz({ tema: yeni });
  });
  byId('gearBtn').addEventListener('click', function () { if (basladi) GG.ekran.eylem('ayarlar', 'ac', {}); });
  byId('fab').addEventListener('click', function () { ui.titret(); if (basladi) GG.ekran.eylem('kayit', 'yeni', {}); });

  /* ---------- tam ekran hata ---------- */
  function acilamadi(h) {
    if (window.console) console.error('Gelir Gider: kayıtlar açılamadı', h);
    var f = document.createElement('div');
    f.className = 'fatal'; f.setAttribute('role', 'alertdialog'); f.setAttribute('aria-labelledby', 'fatalT');
    f.innerHTML = '<span class="ic" style="width:64px;height:64px">' + ui.ikon('warn', 32) + '</span><div class="h2" id="fatalT">Kayıtlar açılamadı</div>' +
      '<p class="sec">Telefonu yeniden başlatıp tekrar deneyin. Sorun sürerse yedeğinizden yükleyebilirsiniz.</p><button type="button" class="btn press">Tekrar dene</button>';
    byId('phone').appendChild(f);
    f.querySelector('button').addEventListener('click', function () { location.reload(); });
    f.querySelector('button').focus();
  }

  /* ---------- açılış ---------- */
  var basladi = false, sonTemizlik = null;
  function temizle() {
    var b = GG.tarih.cihazBugun();
    if (sonTemizlik === b || GG.depo.saltOkunur) return;
    sonTemizlik = b;
    try { Promise.resolve(GG.depo.temizle()).catch(function () {}); } catch (e) { /* yok */ }
  }
  function basla(sonuc) {
    sonuc = sonuc || {};
    var d = GG.depo.durum();
    gorunumUygula(d.ayarlar);
    GG.ekran.baslat();
    basladi = true;
    try { window.dispatchEvent(new CustomEvent('gg:depo-durumu')); } catch (e) { /* yok */ }
    if (sonuc.saltOkunur || GG.depo.saltOkunur) bilgiGoster('Bu kayıtlar uygulamanın daha yeni bir sürümünden. Uygulamayı güncelleyin.', false);
    GG.depo.abone(function (o) { if (o && o.tur !== 'silindi') gorunumUygula(GG.depo.durum().ayarlar); });
    var k = sonuc.kalicilik || null;
    if (k) { try { window.dispatchEvent(new CustomEvent('gg:kalicilik', { detail: { kalicilik: k } })); } catch (e) { /* yok */ } }
    else if (GG.pwa && GG.pwa.kalici) {
      GG.pwa.kalici().then(function (v) { try { window.dispatchEvent(new CustomEvent('gg:kalicilik', { detail: { kalicilik: v ? 'verildi' : 'reddedildi' } })); } catch (e) { /* yok */ } });
    }
    if (!(d.ayarlar && d.ayarlar.tanitimBitti)) GG.ekran.eylem('tanitim', 'ac', {});
    else GG.ekran.eylem('kayit', 'taslakDene', {});
    temizle();
    window.addEventListener('gg:gun-degisti', temizle);
    GG.acilisSuresi = Math.round(performance.now() - t0);
  }
  var acilis;
  try { acilis = GG.depo.ac(); } catch (e) { acilis = Promise.reject(e); }
  Promise.resolve(acilis).then(basla, acilamadi).catch(function (e) {
    /* açılış yarıda kaldıysa boş ekran gösterilmez (veri sessizce boş başlamasın) */
    if (!document.querySelector('.fatal')) acilamadi(e);
  });
})();
