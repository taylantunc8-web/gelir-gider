/* Gelir Gider Takip - Borç-Alacak ekranı (ARAYÜZ-2).
   Kişi ekleme, verdim / aldım, kısmi geri ödeme, kişi başına kalan. Tutarlar GG.borc'tan gelir, GG.para ile biçimlenir. */
(function () {
  'use strict';
  var GG = (window.GG = window.GG || {});

  function esc(s) { return GG.ui.esc(s); }
  function tl(k, sec) { return GG.para.tl(k, sec); }
  function ik(ad, b) { return GG.ui.ikon(ad, b); }
  function az() { return GG.ui.hareketAz(); }
  function bekle(ms) { return new Promise(function (r) { setTimeout(r, az() ? 0 : ms); }); }
  /* D9: her çağrıda cihazın bugünü */
  function model() {
    var m = GG.ekran.model(), b = GG.tarih.cihazBugun();
    return m.bugun === b ? m : { durum: m.durum, bugun: b, ayarlar: m.ayarlar };
  }
  function mesaj(kod, d) { try { return GG.dogrula.mesaj(kod, d); } catch (e) { return ''; } }
  function ferr(msg) { return msg ? '<div class="ferr" role="alert">' + esc(msg) + '</div>' : ''; }
  function tutarOku(metin) {
    var r = GG.para.ayristir(metin == null ? '' : String(metin));
    if (r.tamam) return { k: r.kurus };
    if (r.kod === 'bos') return { bos: true };
    if (r.kod === 'kurusFazla') return { hata: 'Kuruş kısmı en çok iki hane olabilir.' };
    if (r.kod === 'cokBuyuk') return { hata: mesaj('E3') };
    return { hata: 'Tutarı rakamla yazın. Örnek: 1.250,50' };
  }
  function hataMetni(h) {
    if (h && h.ek && typeof h.ek.mesaj === 'string' && h.ek.mesaj) return h.ek.mesaj;
    var kod = h && (h.hataKodu || (h.ek && h.ek.kod));
    if (kod && /^E\d+$/.test(kod)) return mesaj(kod, (h && h.ek) || {});
    if (kod === 'fazlaOdeme') return 'Kalan borçtan fazlasını yazamazsınız.';
    return 'Bu işlem yapılamadı. Bilgileri kontrol edin.';
  }
  function calistir(uretici) {
    return GG.depo.isle(uretici).then(function (s) { GG.ui.islemToast(s); return s; }, function (h) {
      if (h && (h.kod === 'gecersiz' || h.kod === 'butunluk')) return { gecersiz: true, mesaj: hataMetni(h) };
      return GG.ui.depoHatasi(h).then(function (c) {
        if (c === 'tekrar') return calistir(uretici);
        if (c === 'yedek') { try { GG.ekran.eylem('ayarlar', 'yedekAl', {}); } catch (e) { /* yok */ } }
        return null;
      });
    });
  }
  function uyar(baslik, msg) { return GG.ui.sor({ tur: 'uyari', baslik: baslik, mesaj: msg, dugmeler: [{ etiket: 'Tamam', stil: 'iptal' }] }); }

  var PANEL = {};
  function panelAl(ad, baslik, kapat, alt) {
    if (!PANEL[ad]) PANEL[ad] = GG.ui.panel.olustur({ id: 'p2-' + ad, baslik: baslik, kapatEtiketi: kapat || 'Kapat', altDugme: alt });
    return PANEL[ad];
  }
  function panelKapat() { try { GG.ui.panel.kapat({ zorla: true }); } catch (e) { /* yok */ } }

  function kisiBul(durum, id) { for (var i = 0; i < durum.kisiler.length; i++) if (durum.kisiler[i].id === id) return durum.kisiler[i]; return null; }
  function kisiBorclari(durum, id) { return durum.borclar.filter(function (b) { return b.kisiId === id; }); }
  function kisilerSirali(durum) {
    return durum.kisiler.slice().sort(function (a, b) { return a.ad.localeCompare(b.ad, 'tr'); });
  }

  /* ================================================================ EKRAN */
  var S = { kok: null };

  function iskelet() {
    return '<div class="lt stg"><h1>Borç - Alacak</h1><p class="sec">Kime verdiniz, kimden aldınız</p></div>' +
      '<div class="wrap stack">' +
      '<div class="tiles stg">' +
      '<div class="card tile"><div class="lab"><span class="ic sm" style="--c:#30D158">' + ik('down', 18) + '</span>Size borçlu</div><div class="big num pos" id="dIn" data-mode="tl">' + tl(0) + '</div><div class="cap">Alacağınız</div></div>' +
      '<div class="card tile"><div class="lab"><span class="ic sm" style="--c:#FF453A">' + ik('up', 18) + '</span>Sizin borcunuz</div><div class="big num neg" id="dOut" data-mode="tl">' + tl(0) + '</div><div class="cap">Ödeyeceğiniz</div></div>' +
      '</div>' +
      '<div class="group stg" id="debtList"></div>' +
      '<button type="button" class="sbtn press stg" data-bekle="1" style="margin-top:0">Borç ya da alacak ekle</button>' +
      '</div>';
  }

  function kisiBlogu(o, yon) {
    var al = yon === 'alacak';
    var toplam = al ? o.alacakK : o.borcK, odenen = al ? o.alacakOdenenK : o.borcOdenenK, kalan = al ? o.alacakKalanK : o.borcKalanK;
    var h = '<div class="person stg" data-id="' + esc(o.kisiId + ':' + yon) + '">' +
      '<button type="button" class="rowbtn press" data-kisi="' + esc(o.kisiId) + '" aria-label="' + esc(o.ad) + ', kayıtlar">' +
      '<div class="row-main"><span class="av" aria-hidden="true">' + esc(o.bas) + '</span><div class="rt"><b>' + esc(o.ad) + '</b><small>' + (al ? 'Size borçlu' : 'Siz borçlusunuz') + ' · ' + tl(toplam) + '</small></div>' +
      '<span class="amt ' + (al ? 'pos' : 'neg') + '">' + (kalan ? (al ? '+' : '−') + tl(kalan, { isaret: 'yok' }) : tl(0)) + '</span></div></button>' +
      '<div class="mbar">' + GG.ui.cubuk([{ deger: odenen, renk: al ? 'var(--green)' : 'var(--red)' }, { deger: kalan, renk: 'var(--elev)' }]) +
      '<div class="lr"><b class="tn">' + tl(odenen) + ' ' + (al ? 'geri ödendi' : 'ödediniz') + '</b><span class="tn">' + (kalan > 0 ? 'Kalan ' + tl(kalan) : 'Tamamlandı') + '</span></div></div>';
    if (kalan > 0) h += '<button class="sbtn press" type="button" data-ode="' + esc(o.kisiId) + '" data-yon="' + yon + '">' + (al ? 'Geri ödeme geldi' : 'Ödeme yaptım') + '</button>';
    return h + '</div>';
  }

  function listeHTML(m) {
    var ks = kisilerSirali(m.durum);
    if (!ks.length) return '<div class="empty">Henüz borç ya da alacak kaydı yok.<br>Birine para verdiğinizde ya da birinden aldığınızda buraya yazın.</div>';
    var h = '';
    ks.forEach(function (k) {
      var bs = kisiBorclari(m.durum, k.id);
      var o = GG.borc.kisiOzeti(k, bs);
      var var1 = bs.some(function (b) { return b.yon === 'alacak'; }), var2 = bs.some(function (b) { return b.yon === 'borc'; });
      if (var1) h += kisiBlogu(o, 'alacak');
      if (var2) h += kisiBlogu(o, 'borc');
      if (!var1 && !var2) {
        h += '<div class="person stg" data-id="' + esc(k.id + ':bos') + '"><button type="button" class="rowbtn press" data-kisi="' + esc(k.id) + '" aria-label="' + esc(k.ad) + ', kayıtlar">' +
          '<div class="row-main"><span class="av" aria-hidden="true">' + esc(o.bas) + '</span><div class="rt"><b>' + esc(k.ad) + '</b><small>Kayıt yok</small></div></div></button></div>';
      }
    });
    return h;
  }

  function ciz(m) {
    if (!S.kok) return;
    var t = GG.borc.toplamlar(m.durum);
    GG.ui.sayac(GG.ui.$('#dIn', S.kok), t.alacakKalanK, { mod: 'tl' });
    GG.ui.sayac(GG.ui.$('#dOut', S.kok), t.borcKalanK, { mod: 'tl' });
    GG.ui.yamala(GG.ui.$('#debtList', S.kok), listeHTML(m));
  }

  function kur(kok) {
    S.kok = kok;
    kok.innerHTML = iskelet();
    kok.addEventListener('click', function (e) {
      var b;
      if ((b = e.target.closest('[data-ode]'))) { GG.ui.titret(); odemeAl(b.getAttribute('data-ode'), b.getAttribute('data-yon')); return; }
      if ((b = e.target.closest('[data-kisi]'))) { GG.ui.titret(); kisiAc(b.getAttribute('data-kisi')); return; }
      if (e.target.closest('[data-bekle]')) { GG.ui.titret(); borcFormuAc({}); }
    });
  }

  /* ---------- kısmi geri ödeme (tutar paneli) ---------- */
  function odemeAl(kisiId, yon) {
    var m = model(), k = kisiBul(m.durum, kisiId); if (!k) return;
    var sinir = GG.borc.odemeSiniriK(m.durum, kisiId, yon);
    var al = yon === 'alacak';
    GG.ui.tutarSor({
      baslik: al ? 'Ne kadar geri ödendi?' : 'Ne kadar ödediniz?',
      aciklama: k.ad + ' · kalan ' + tl(sinir),
      ilkK: null,
      dugme: 'Ödemeyi kaydet',
      dogrula: function (t) {
        if (!t || t < 1) return mesaj('E14');
        var h = GG.dogrula.borcOdeme(t, sinir) || [];
        return h.length ? h[0].mesaj : null;
      }
    }).then(function (t) {
      if (t == null) return;
      calistir(function (ham, o) { return GG.islemler.borcOde(ham, kisiId, yon, t, o); }).then(function (s) {
        if (s && s.gecersiz) uyar('Kaydedilemedi', s.mesaj);
      });
    });
  }

  /* ================================================================ BORÇ / ALACAK EKLE */
  var BF = null;
  function borcFormuAc(prm) {
    prm = prm || {};
    var m = model();
    var p = panelAl('borc', 'Borç ya da alacak', 'Vazgeç', 'Kaydet');
    if (!p.kur) {
      p.kur = true;
      p.govde.addEventListener('click', borcTik);
      p.govde.addEventListener('input', function (e) { if (e.target.matches('[data-f]')) BF[e.target.getAttribute('data-f')] = e.target.value; });
      p.altDugmeEl.addEventListener('click', borcKaydet);
    }
    var ks = kisilerSirali(m.durum);
    BF = { p: p, yon: prm.yon || 'alacak', kisiId: prm.kisiId || (ks.length ? null : '__yeni'), yeniAd: '', tutar: '', not: '',
      borcId: GG.sema.yeniId('br'), yeniKisiId: GG.sema.yeniId('ks'), hatalar: {} };
    borcCiz();
    GG.ui.panel.ac(p.kok, {
      koruma: function () {
        if (BF && !BF.bitti && (String(BF.tutar).trim() || String(BF.yeniAd).trim() || String(BF.not).trim())) {
          GG.ui.sor({ tur: 'eylem', baslik: 'Değişiklikler kaydedilmedi', dugmeler: [{ etiket: 'Kaydet', stil: 'varsayilan' }, { etiket: 'Kaydetmeden çık', stil: 'yikici' }, { etiket: 'Düzenlemeye devam', stil: 'iptal' }] })
            .then(function (i) { if (i === 0) borcKaydet(); else if (i === 1) { BF.bitti = true; panelKapat(); } });
          return true;
        }
        return false;
      }
    });
  }
  function borcCiz() {
    var m = model(), e = BF.hatalar;
    var ks = kisilerSirali(m.durum);
    var al = BF.yon === 'alacak';
    var h = '<div class="seg" data-yonseg role="radiogroup" aria-label="Ne oldu?" style="margin-top:6px"></div>' +
      '<div class="lblh">' + (al ? 'Kime verdiniz?' : 'Kimden aldınız?') + '</div>' +
      '<div class="chips" role="radiogroup" aria-label="Kişi">' + ks.map(function (k) {
        return '<button type="button" class="tchip press" role="radio" aria-checked="' + (BF.kisiId === k.id) + '" data-ks="' + esc(k.id) + '">' + esc(k.ad) + '</button>';
      }).join('') + '<button type="button" class="tchip press" role="radio" aria-checked="' + (BF.kisiId === '__yeni') + '" data-ks="__yeni">' + ik('plus', 16).replace('<svg', '<svg style="display:inline-block;vertical-align:-3px;margin-right:4px"') + 'Yeni kişi</button></div>' +
      (BF.kisiId === '__yeni' ? '<input class="field" data-f="yeniAd" maxlength="40" autocomplete="off" placeholder="Örnek: Ahmet Yılmaz" aria-label="Kişinin adı" value="' + esc(BF.yeniAd) + '">' : '') + ferr(e.kisi) +
      '<div class="lblh">Tutar (TL)</div><input class="field" data-f="tutar" inputmode="decimal" autocomplete="off" placeholder="Örnek: 2.000" aria-label="Tutar, TL" value="' + esc(BF.tutar) + '">' + ferr(e.tutar) +
      '<div class="lblh">Not (isteğe bağlı)</div><input class="field" data-f="not" maxlength="100" autocomplete="off" aria-label="Not" value="' + esc(BF.not) + '">' + ferr(e.not);
    BF.p.govde.innerHTML = h;
    GG.ui.segment(GG.ui.$('[data-yonseg]', BF.p.govde), [{ etiket: 'Verdim', aria: 'Verdim, alacak' }, { etiket: 'Aldım', aria: 'Aldım, borç' }], al ? 0 : 1, function (i) {
      BF.yon = i === 0 ? 'alacak' : 'borc';
      var l = GG.ui.$('.lblh', BF.p.govde); if (l) l.textContent = BF.yon === 'alacak' ? 'Kime verdiniz?' : 'Kimden aldınız?';
    });
  }
  function borcTik(e) {
    var b = e.target.closest('[data-ks]'); if (!b) return;
    GG.ui.titret();
    BF.kisiId = b.getAttribute('data-ks');
    borcCiz();
    if (BF.kisiId === '__yeni') { var f = GG.ui.$('[data-f="yeniAd"]', BF.p.govde); if (f) f.focus({ preventScroll: true }); }
  }
  function borcKaydet() {
    if (!BF || BF.kayitta) return;
    var m = model(), h = {};
    var yeni = BF.kisiId === '__yeni', ad = String(BF.yeniAd || '').trim();
    if (!BF.kisiId) h.kisi = 'Bir kişi seçin ya da yeni kişi ekleyin.';
    else if (yeni) { var kh = GG.dogrula.kisi({ ad: ad }) || []; if (kh.length) h.kisi = kh[0].mesaj; }
    var t = tutarOku(BF.tutar);
    if (t.hata) h.tutar = t.hata; else if (t.bos) h.tutar = mesaj('E1'); else if (t.k < 1) h.tutar = mesaj('E2');
    var not = String(BF.not || '').trim();
    if (Array.from(not).length > 100) h.not = mesaj('E11');
    BF.hatalar = h;
    if (Object.keys(h).length) { borcCiz(); return; }
    var kisiId = yeni ? BF.yeniKisiId : BF.kisiId, borcId = BF.borcId;
    var girdi = { kisiId: kisiId, yon: BF.yon, tutarK: t.k, tarih: m.bugun, not: not };
    BF.kayitta = true;
    calistir(function (ham, o) {
      if (!yeni) return GG.islemler.borcEkle(ham, girdi, borcId, o);
      /* yeni kişi + borç tek işlemde (tek "Geri al") */
      var a = GG.islemler.kisiEkle(ham, { ad: ad }, kisiId, o);
      var ham2 = GG.sema.uygula(ham, a);
      var b = GG.islemler.borcEkle(ham2, girdi, borcId, o);
      return { yaz: a.yaz.concat(b.yaz), sil: (a.sil || []).concat(b.sil || []), ozet: b.ozet };
    }).then(function (s) {
      if (BF) BF.kayitta = false;
      if (s && s.gecersiz) { BF.hatalar = { tutar: s.mesaj }; borcCiz(); return; }
      if (s) { BF.bitti = true; panelKapat(); }
    });
  }

  /* ================================================================ KİŞİ AYRINTISI */
  var KS = null;
  function kisiAc(kisiId) {
    var p = panelAl('kisi', 'Kişi', 'Kapat');
    if (!p.kur) { p.kur = true; p.govde.addEventListener('click', kisiTik); }
    KS = { p: p, kisiId: kisiId };
    kisiCiz();
    GG.ui.panel.ac(p.kok, { yenile: function () { if (KS) kisiCiz(); } });
  }
  function kisiCiz() {
    var m = model(), k = kisiBul(m.durum, KS.kisiId);
    if (!k) { panelKapat(); return; }
    var bs = kisiBorclari(m.durum, k.id).slice().sort(function (a, b) { return a.tarih < b.tarih ? 1 : a.tarih > b.tarih ? -1 : 0; });
    var o = GG.borc.kisiOzeti(k, bs);
    KS.p.baslikEl.textContent = k.ad;
    var h = '<div class="group">' +
      (o.alacakK ? '<div class="kv"><span>Size borçlu (kalan)</span><b class="pos">' + tl(o.alacakKalanK) + '</b></div>' : '') +
      (o.borcK ? '<div class="kv"><span>Siz borçlusunuz (kalan)</span><b class="neg">' + tl(o.borcKalanK) + '</b></div>' : '') +
      (!o.alacakK && !o.borcK ? '<div class="empty">Bu kişiye ait kayıt yok.</div>' : '') + '</div>';
    if (bs.length) {
      h += '<div class="lblh">Kayıtlar</div><ul class="group">' + bs.map(function (b) {
        var al = b.yon === 'alacak';
        var od = (b.odemeler || []).map(function (x) { return tl(x.tutarK) + ' ödendi · ' + GG.tarih.kisaTarih(x.tarih, m.bugun); });
        return '<li class="row hrow" data-id="' + esc(b.id) + '"><div class="row-main"><div class="rt"><b>' + (al ? 'Verdim' : 'Aldım') + ' · ' + tl(b.tutarK) + '</b>' +
          '<small>' + esc(GG.tarih.kisaTarih(b.tarih, m.bugun)) + (b.not ? ' · ' + esc(b.not) : '') + ' · kalan ' + tl(GG.borc.kalanK(b)) + '</small>' +
          od.map(function (x) { return '<small>' + esc(x) + '</small>'; }).join('') + '</div>' +
          '<button type="button" class="rel press" data-bsil="' + esc(b.id) + '" aria-label="' + (al ? 'Verdim' : 'Aldım') + ' ' + tl(b.tutarK) + ', sil">Sil</button></div></li>';
      }).join('') + '</ul>';
    }
    h += '<button type="button" class="bigsec press" data-kekle="1">Bu kişiye kayıt ekle</button>' +
      '<button type="button" class="delbtn press" data-ksil="1">Kişiyi sil</button>';
    KS.p.govde.innerHTML = h;
  }
  function kisiTik(e) {
    var b = e.target.closest('button'); if (!b) return;
    var kid = KS.kisiId;
    if (b.hasAttribute('data-bsil')) {
      var id = b.getAttribute('data-bsil');
      calistir(function (ham, o) { return GG.islemler.borcSil(ham, id, o); });
      return;
    }
    if (b.hasAttribute('data-kekle')) { panelKapat(); bekle(260).then(function () { borcFormuAc({ kisiId: kid }); }); return; }
    if (b.hasAttribute('data-ksil')) {
      var m = model(), k = kisiBul(m.durum, kid); if (!k) return;
      var n = kisiBorclari(m.durum, kid).length;
      var sil = function () { panelKapat(); calistir(function (ham, o) { return GG.islemler.kisiSil(ham, kid, o); }); };
      if (!n) { sil(); return; }
      GG.ui.sor({ tur: 'eylem', baslik: k.ad + ' silinsin mi?', mesaj: 'Bu kişiye ait ' + n + ' kayıt da silinir.', dugmeler: [{ etiket: 'Kişiyi ve kayıtlarını sil', stil: 'yikici' }, { etiket: 'Vazgeç', stil: 'iptal' }] })
        .then(function (i) { if (i === 0) sil(); });
    }
  }

  var tanim = { sekme: 2, baslik: 'Borç - Alacak', kok: '#s2', kur: kur, ciz: function (m) { ciz(m); }, eylemler: { borcFormu: borcFormuAc } };
  if (GG.ekran && GG.ekran.kaydet) GG.ekran.kaydet('borc', tanim);
  else window.addEventListener('DOMContentLoaded', function () { if (GG.ekran && GG.ekran.kaydet) GG.ekran.kaydet('borc', tanim); });
})();
