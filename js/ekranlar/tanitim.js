/* Gelir Gider Takip - tanıtım (ARAYÜZ-1): ilk açılışta 3 adım (isim → kart ekle (atlanabilir) → ilk kayıt)
   ya da "Örnek verilerle dene". Kart formu ARAYÜZ-2'nin kartlar.kartFormu eylemidir (MIMARI F.3). */
(function () {
  'use strict';
  var GG = (window.GG = window.GG || {});
  var ui = GG.ui;
  var $ = ui.$, esc = ui.esc, ic = ui.ikon;
  var byId = function (id) { return document.getElementById(id); };

  var adim = 1, isim = '', kartSayisi = 0, yeniKartId = null, abonelik = null;

  function iosNotu() {
    var ios = false, ana = true;
    try { ios = GG.pwa.platform() === 'ios'; ana = GG.pwa.anaEkrandaMi(); } catch (e) { /* yok */ }
    if (!ios || ana) return '';
    return '<div class="note bilgi" style="margin-top:8px">iPhone’da kayıtlarınızın silinmemesi için uygulamayı ana ekrana ekleyin. <a href="kurulum.html" style="color:var(--blue-t);font-weight:510">Nasıl yapılır?</a></div>';
  }
  function noktalar() {
    return '<div class="adim" aria-hidden="true"><i class="' + (adim >= 1 ? 'on' : '') + '"></i><i class="' + (adim >= 2 ? 'on' : '') + '"></i><i class="' + (adim >= 3 ? 'on' : '') + '"></i></div>';
  }
  function ciz() {
    var el = byId('intro'), h = noktalar();
    if (adim === 1) {
      h += '<div class="ibody stg"><span class="iic">' + ic('wallet', 34) + '</span><h1 id="introT">Hoş geldiniz</h1>' +
        '<p class="sec">Gelir ve giderlerinizi bu telefonda, internetsiz takip edin. Kayıtlarınız yalnız bu telefonda durur.</p>' +
        '<div class="lblh">Adınız (isteğe bağlı)</div><input class="field" id="tnIsim" maxlength="30" autocomplete="given-name" aria-label="Adınız" value="' + esc(isim) + '">' + iosNotu() + '</div>' +
        '<div class="ifoot stg"><button type="button" class="btn press" data-t="devam">Devam</button><button type="button" class="bigsec press" data-t="ornek">Örnek kayıtlarla dene</button><button type="button" class="txtbtn press" data-t="yedek" style="width:100%">Yedeğim var, yükle</button></div>';
    } else if (adim === 2) {
      h += '<div class="ibody stg"><span class="iic">' + ic('card', 34) + '</span><h1 id="introT">' + (isim ? esc(isim) + ', kredi kartınız var mı?' : 'Kredi kartınız var mı?') + '</h1>' +
        '<p class="sec">Kartınızı eklerseniz ekstre, son ödeme günü ve taksitleri takip edersiniz. İsterseniz sonra da ekleyebilirsiniz.</p></div>' +
        '<div class="ifoot stg"><button type="button" class="btn press" data-t="kart">Kart ekle</button><button type="button" class="bigsec press" data-t="atla">Şimdilik geç</button></div>';
    } else if (adim === 25) {
      var k = yeniKartId && GG.depo.durum().kartlar.filter(function (x) { return x.id === yeniKartId; })[0];
      h += '<div class="ibody stg"><span class="iic">' + ic('cal', 34) + '</span><h1 id="introT">Bu kartta süren taksitiniz var mı?</h1>' +
        '<p class="sec">' + (k ? esc(k.ad) + ' kartı eklendi. ' : '') + 'Örneğin "12 taksitin 5\'indeyim, aylık 1.000 TL" gibi. Geçmiş ayları girmeniz gerekmez.</p></div>' +
        '<div class="ifoot stg"><button type="button" class="btn press" data-t="taksit">Taksit ekle</button><button type="button" class="bigsec press" data-t="kart2">Başka kart ekle</button><button type="button" class="bigsec press" data-t="devam3">Devam</button></div>';
    } else {
      h += '<div class="ibody stg"><span class="iic">' + ic('plus', 34) + '</span><h1 id="introT">İlk kaydınızı ekleyin</h1>' +
        '<p class="sec">Bugün bir harcama yaptınız mı? Tutarı yazıp kategoriyi seçmeniz yeterli.</p></div>' +
        '<div class="ifoot stg"><button type="button" class="btn press" data-t="gider">Gider ekle</button><button type="button" class="bigsec press" data-t="gelir">Gelir ekle</button><button type="button" class="txtbtn press" data-t="bitir" style="width:100%">Sonra eklerim</button></div>';
    }
    el.innerHTML = h;
    ui.girisAnimasyonu(el, 1);
    setTimeout(function () { var f = adim === 1 ? byId('tnIsim') : $('#intro .btn'); if (f && !el.inert) f.focus({ preventScroll: true }); }, 60);
  }
  function kapatSadece() {
    var el = byId('intro');
    if (abonelik) { abonelik(); abonelik = null; }
    el.hidden = true; el.innerHTML = ''; ui.arkaPlan(!!ui.panel.acik());
  }
  function isimAl() { var i = byId('tnIsim'); if (i) isim = i.value.trim(); }
  function bitir(sonra) {
    var alan = { tanitimBitti: true };
    if (isim) alan.isim = isim;
    ui.ayarYaz(alan);
    var el = byId('intro');
    if (abonelik) { abonelik(); abonelik = null; }
    var kapandi = false;
    var kapat = function () { if (kapandi) return; kapandi = true; el.hidden = true; try { el.getAnimations().forEach(function (a) { a.cancel(); }); } catch (e) { /* yok */ } el.innerHTML = ''; ui.arkaPlan(!!ui.panel.acik()); if (sonra) sonra(); else { var f = byId('fab'); if (f) f.focus({ preventScroll: true }); } };
    if (ui.hareketAz() || !el.animate) { kapat(); return; }
    el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220, easing: 'ease-out', fill: 'forwards' }).onfinish = kapat;
    setTimeout(kapat, 300);   /* animasyon kareleri durursa (gizli sekme) yine kapanır */
  }
  function tikla(e) {
    var b = e.target.closest('[data-t]'); if (!b) return;
    var t = b.getAttribute('data-t'); ui.titret();
    if (t === 'devam') { isimAl(); adim = 2; ciz(); }
    else if (t === 'ornek') {
      isimAl(); b.disabled = true;
      GG.depo.ornekYukle().then(function (s) {
        bitir(function () { ui.islemToast(s); });
      }, function (h) { b.disabled = false; ui.depoHatasi(h); });
    }
    else if (t === 'kart' || t === 'kart2') {
      kartSayisi = (GG.depo.durum().kartlar || []).length;
      if (!GG.ekran.eylemVarMi('kartlar', 'kartFormu')) { ui.toast('Kartı sonra Ayarlar’dan ekleyebilirsiniz.'); adim = 3; ciz(); return; }
      GG.ekran.eylem('kartlar', 'kartFormu', {});
    }
    else if (t === 'atla' || t === 'devam3') { adim = 3; ciz(); }
    else if (t === 'taksit') { GG.ekran.eylem('kayit', 'yeni', { tur: 'gider', kartId: yeniKartId, baslamis: true }); }
    else if (t === 'gider' || t === 'gelir') { bitir(function () { GG.ekran.eylem('kayit', 'yeni', { tur: t }); }); }
    else if (t === 'bitir') bitir();
    else if (t === 'yedek') { isimAl(); GG.ekran.eylem('ayarlar', 'yedekYukle', {}); }
  }
  function ac() {
    var el = byId('intro');
    adim = 1; isim = (GG.depo.durum().ayarlar || {}).isim || '';
    el.hidden = false; el.inert = false;
    ui.arkaPlan(false);
    ciz();
    if (!abonelik) {
      abonelik = GG.depo.abone(function () {
        /* yedek yüklendiyse (yedekteki ayarlar tanıtımı bitmiş sayar) tanıtım kendiliğinden kapanır */
        var a = GG.depo.durum().ayarlar || {};
        if (a.tanitimBitti && !byId('intro').hidden) { isim = ''; kapatSadece(); return; }
        if (adim !== 2 && adim !== 25) return;
        var k = GG.depo.durum().kartlar || [];
        if (k.length > kartSayisi) {
          yeniKartId = k[k.length - 1].id; kartSayisi = k.length;
          adim = 25; setTimeout(ciz, 300);
        }
      });
    }
  }

  GG.ekran.kaydet('tanitim', {
    sekme: null,
    kur: function () { byId('intro').addEventListener('click', tikla); byId('intro').addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target.id === 'tnIsim') { e.preventDefault(); isimAl(); adim = 2; ciz(); } }); },
    eylemler: { ac: ac }
  });
})();
