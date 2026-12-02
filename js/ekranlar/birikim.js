/* Gelir Gider Takip - Birikim ekranı (ARAYÜZ-2): net durum, birikim hedefleri, altın / döviz.
   Tutarlar GG.net / GG.birikim çıktısından gelir, yalnız GG.para ile biçimlenir. */
(function () {
  'use strict';
  var GG = (window.GG = window.GG || {});

  function esc(s) { return GG.ui.esc(s); }
  function tl(k, sec) { return GG.para.tl(k, sec); }
  function ik(ad, b) { return GG.ui.ikon(ad, b); }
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
    return 'Bu işlem yapılamadı. Bilgileri kontrol edin.';
  }
  function calistir(uretici, sec) {
    sec = sec || {};
    return GG.depo.isle(uretici).then(function (s) { if (!sec.sessiz) GG.ui.islemToast(s); return s; }, function (h) {
      if (h && (h.kod === 'gecersiz' || h.kod === 'butunluk')) return { gecersiz: true, mesaj: hataMetni(h) };
      return GG.ui.depoHatasi(h).then(function (c) {
        if (c === 'tekrar') return calistir(uretici, sec);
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
  function bul(dizi, id) { for (var i = 0; i < dizi.length; i++) if (dizi[i].id === id) return dizi[i]; return null; }

  /* varlık türü metinleri (görünüm) */
  var BIRIM = { gramAltin: 'gr', ceyrekAltin: 'adet', yarimAltin: 'adet', tamAltin: 'adet', dolar: 'dolar', euro: 'euro', diger: '' };
  var FIYAT_AD = { gramAltin: 'Gram fiyatı', ceyrekAltin: 'Adet fiyatı', yarimAltin: 'Adet fiyatı', tamAltin: 'Adet fiyatı', dolar: 'Dolar kuru', euro: 'Euro kuru', diger: 'Birim fiyatı' };
  var FIYAT_SORU = { gramAltin: 'Bugünkü bir gram fiyatını yazın', ceyrekAltin: 'Bugünkü bir adet fiyatını yazın', yarimAltin: 'Bugünkü bir adet fiyatını yazın', tamAltin: 'Bugünkü bir adet fiyatını yazın', dolar: '1 doların bugün kaç TL olduğunu yazın', euro: "1 euro'nun bugün kaç TL olduğunu yazın", diger: 'Bugünkü birim fiyatını yazın' };
  var TURLER = ['gramAltin', 'ceyrekAltin', 'yarimAltin', 'tamAltin', 'dolar', 'euro', 'diger'];
  /* işaretli gösterim: sıfırda işaret yok ("0 TL") */
  function arti(k) { return k ? '+' + tl(k, { isaret: 'yok' }) : tl(0); }
  function eksi(k) { return k ? '−' + tl(k, { isaret: 'yok' }) : tl(0); }
  function turAdi(t) { var v = GG.sabitler.VARLIK_TURLERI[t]; return v ? v.ad : t; }

  /* ================================================================ EKRAN */
  var S = { kok: null, netAcik: false };

  function iskelet() {
    return '<div class="lt stg"><h1>Birikim</h1><p class="sec">Hedefleriniz ve altınınız</p></div>' +
      '<div class="wrap stack">' +
      '<div class="card stg" id="netCard" style="padding:18px 16px"></div>' +
      '<div id="goalList" class="stack"></div>' +
      '<button type="button" class="sbtn press stg" data-hekle="1" style="margin-top:0">Birikim hedefi ekle</button>' +
      '<div id="goldList" class="stack"></div>' +
      '<button type="button" class="sbtn press stg" data-vekle="1" style="margin-top:0">Altın ya da döviz ekle</button>' +
      '</div>';
  }

  function netHTML(m) {
    var n = GG.net.durum(m.durum, m.bugun);
    var h = '<div class="sec">Net durum</div>' +
      '<div class="net-amt num ' + (n.netK >= 0 ? 'pos' : 'neg') + '">' + (n.netK >= 0 ? arti(n.netK) : eksi(n.netK)) + '</div>' +
      GG.ui.cubuk([{ deger: n.varlikK, renk: 'var(--green)' }, { deger: n.borcK, renk: 'var(--red)' }]) +
      '<div class="stats two"><div><div class="cap">Varlıklar</div><b class="num pos">' + arti(n.varlikK) + '</b></div><div><div class="cap">Borçlar</div><b class="num neg">' + eksi(n.borcK) + '</b></div></div>' +
      '<button type="button" class="linkrow press" data-nettoggle="1" aria-expanded="' + S.netAcik + '" style="margin-top:6px"><span>Ayrıntıyı göster</span>' + ik('chev', 20) + '</button>' +
      '<div class="fold' + (S.netAcik ? ' open' : '') + '"><div>' +
      '<div class="lblh">Varlıklar</div><div class="group" style="background:var(--elev);box-shadow:none">' + n.varliklar.map(function (r) {
        return r.duzenlenebilir
          ? '<button type="button" class="kvb press" data-key="' + esc(r.anahtar) + '" data-bakiye="' + esc(r.anahtar) + '" aria-label="' + esc(r.ad) + ' tutarını düzenle, ' + tl(r.tutarK) + '"><span>' + esc(r.ad) + '</span><b class="tn">' + tl(r.tutarK) + '</b></button>'
          : '<div class="kv" data-key="' + esc(r.anahtar) + '"><span>' + esc(r.ad) + '</span><b>' + tl(r.tutarK) + '</b></div>';
      }).join('') + '</div>' +
      '<p class="cap" style="margin:8px 4px 0">Birikim, nakit ve bankadan ayrı tuttuğunuz para.</p>' +
      '<div class="lblh">Borçlar</div><div class="group" style="background:var(--elev);box-shadow:none">' + n.borclar.map(function (r) {
        return '<div class="kv" data-key="' + esc(r.anahtar) + '"><span>' + esc(r.ad) + '</span><b>' + tl(r.tutarK) + '</b></div>';
      }).join('') + '</div></div></div>';
    return h;
  }

  function hedefHTML(hd, m) {
    var o = GG.birikim.hedefOzeti(hd, m.bugun);
    var y = o.yuzde;
    var tarih;
    if (!hd.hedefAy) tarih = 'Hedef tarihi: yok';
    else tarih = 'Hedef tarihi: ' + GG.tarih.ayAdi(hd.hedefAy, m.bugun);
    var ayMetni = !hd.hedefAy ? '—' : o.tarihGecti ? 'geçti' : o.kalanAy + ' ay';
    var alt;
    if (o.tamamlandi) alt = 'Hedefinize ulaştınız.';
    else if (o.tarihGecti) alt = 'Hedef tarihi geçti. Yeni bir tarih seçebilirsiniz.';
    else if (o.aylikGerekenK != null) alt = 'Hedefe ulaşmak için ayda <span style="font-weight:590">' + tl(o.aylikGerekenK) + '</span> ayırın.';
    else alt = 'Hedef tarihi seçerseniz ayda ne kadar ayırmanız gerektiği burada görünür.';
    return '<div class="card goal stg" data-id="' + esc(hd.id) + '">' +
      '<button type="button" class="rel press p2-duz" data-hduz="' + esc(hd.id) + '" aria-label="' + esc(hd.ad) + ' hedefini düzenle">Düzenle</button>' +
      '<div class="sec p2-gbas" style="font-weight:510">Birikim hedefi</div><h2 class="h2 p2-gbas" style="margin-top:2px">' + esc(hd.ad) + '</h2>' +
      '<div class="ring" style="width:160px;height:160px" role="img" aria-label="' + esc(hd.ad) + ' hedefinin yüzde ' + y + GG.tarih.sayiEki(y, 'iyelik') + ' tamamlandı"><svg viewBox="0 0 160 160" width="160" height="160"><circle class="trk" cx="80" cy="80" r="73" stroke-width="13"/><circle class="arc" data-p="' + y + '" style="stroke-dashoffset:' + (100 - y) + '" cx="80" cy="80" r="73" stroke-width="13" pathLength="100"/></svg><div class="mid"><span class="num" style="font-size:var(--fs-hero);line-height:1;font-weight:600">%' + y + '</span></div></div>' +
      '<div class="cap gl" aria-hidden="true">tamamlandı</div>' +
      '<div class="mbar" style="text-align:left">' + GG.ui.cubuk([{ deger: o.birikenK, renk: 'var(--green)' }, { deger: o.kalanK, renk: 'var(--elev)' }]) +
      '<div class="lr"><b class="tn">' + tl(o.birikenK) + ' biriktirdiniz</b><span class="tn">' + tl(o.kalanK) + ' kaldı</span></div></div>' +
      '<p class="cap" style="text-align:left;margin-top:4px">Hedef: ' + tl(o.hedefK) + '</p>' +
      '<div class="steprow" style="text-align:left"><span>' + esc(tarih) + '</span><div class="stepper"><button type="button" class="press" data-gm="-1" data-h="' + esc(hd.id) + '" aria-label="Hedef tarihini öne al"' + (!hd.hedefAy || o.tarihGecti || o.kalanAy <= 1 ? ' disabled style="opacity:.35"' : '') + '>−</button><b aria-live="polite" style="font-size:calc(15px * var(--k));min-width:64px">' + ayMetni + '</b><button type="button" class="press" data-gm="1" data-h="' + esc(hd.id) + '" aria-label="Hedef tarihini ileri al">+</button></div></div>' +
      '<p class="sec" style="text-align:left;margin-top:8px;color:var(--tx)">' + alt + '</p>' +
      '<div class="p2-ikili"><button class="sbtn press" type="button" data-hekleme="' + esc(hd.id) + '">Para ekle</button>' +
      (o.birikenK > 0 ? '<button class="sbtn press" type="button" data-hcek="' + esc(hd.id) + '">Para çek</button>' : '') + '</div></div>';
  }

  function varlikHTML(v, m) {
    var deger = GG.birikim.varlikDegeriK(v);
    var yas = GG.birikim.fiyatYasi(v, m.bugun);
    var birim = BIRIM[v.tur] || '';
    var altin = /Altin$/.test(v.tur);
    var fiyatSat = v.birimFiyatK != null
      ? '<p class="sec" style="margin-top:4px">' + FIYAT_AD[v.tur] + ' ' + tl(v.birimFiyatK) + '</p>' +
        '<p class="sec muted" style="margin-top:10px;font-weight:510;font-size:var(--fs-foot)">' + (yas.eski ? ik('hist', 16) : '') + '<span>Fiyatı ' + (yas.gun === 0 ? 'bugün' : yas.gun + ' gün önce') + ' girildi' + (yas.eski ? ' · güncelleyin' : '') + '</span></p>'
      : '<p class="sec" style="margin-top:4px">Değerini görmek için bugünkü fiyatı girin.</p>';
    return '<div class="card gold stg" data-id="' + esc(v.id) + '">' +
      '<button type="button" class="rel press p2-duz" data-vduz="' + esc(v.id) + '" aria-label="' + esc(v.ad) + ' düzenle">Düzenle</button>' +
      '<div class="row-main"><span class="ic" style="--c:#FFD60A;width:52px;height:52px">' + ik(altin ? 'gold' : 'cash', 28) + '</span><div class="rt"><b>' + esc(v.ad) + '</b><small>' + esc(GG.para.miktarBicim(v.miktarBin) + (birim ? ' ' + birim : '')) + '</small></div></div>' +
      '<div class="num" style="font-size:calc(22px * var(--k));font-weight:590;margin-top:14px;line-height:1.2">' + (deger != null ? tl(deger) : 'Fiyat girilmedi') + '</div>' +
      fiyatSat +
      '<button class="sbtn press" type="button" data-fiyat="' + esc(v.id) + '">Fiyat gir</button></div>';
  }

  function ciz(m) {
    if (!S.kok) return;
    GG.ui.yamala(GG.ui.$('#netCard', S.kok), netHTML(m));
    var hs = m.durum.hedefler;
    GG.ui.yamala(GG.ui.$('#goalList', S.kok), hs.length ? hs.map(function (h) { return hedefHTML(h, m); }).join('')
      : '<div class="group stg" data-key="bos"><div class="empty">Henüz birikim hedefi yok.<br>Örneğin "Tatil, 20.000 TL" gibi bir hedef ekleyin.</div></div>');
    var vs = m.durum.varliklar;
    GG.ui.yamala(GG.ui.$('#goldList', S.kok), vs.length ? vs.map(function (v) { return varlikHTML(v, m); }).join('')
      : '<div class="group stg" data-key="bos"><div class="empty">Altın ya da döviz eklenmedi.</div></div>');
    try { GG.ui.sigdir(GG.ui.$('#netCard .stats', S.kok)); } catch (e) { /* yok */ }
  }

  function kur(kok) {
    S.kok = kok;
    kok.innerHTML = iskelet();
    kok.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b || b.disabled) return;
      var m = model();
      if (b.hasAttribute('data-nettoggle')) {
        S.netAcik = !S.netAcik; GG.ui.titret();
        GG.ui.yamala(GG.ui.$('#netCard', S.kok), netHTML(m));
        try { GG.ui.sigdir(GG.ui.$('#netCard .stats', S.kok)); } catch (x) { /* yok */ }
        return;
      }
      if (b.hasAttribute('data-bakiye')) { bakiyeSor(b.getAttribute('data-bakiye')); return; }
      if (b.hasAttribute('data-gm')) { hedefAyKaydir(b.getAttribute('data-h'), parseInt(b.getAttribute('data-gm'), 10)); return; }
      if (b.hasAttribute('data-hekleme')) { GG.ui.titret(); hedefHareket(b.getAttribute('data-hekleme'), 1); return; }
      if (b.hasAttribute('data-hcek')) { GG.ui.titret(); hedefHareket(b.getAttribute('data-hcek'), -1); return; }
      if (b.hasAttribute('data-hduz')) { hedefFormuAc({ id: b.getAttribute('data-hduz') }); return; }
      if (b.hasAttribute('data-hekle')) { GG.ui.titret(); hedefFormuAc({}); return; }
      if (b.hasAttribute('data-fiyat')) { GG.ui.titret(); fiyatSor(b.getAttribute('data-fiyat')); return; }
      if (b.hasAttribute('data-vduz')) { varlikFormuAc({ id: b.getAttribute('data-vduz') }); return; }
      if (b.hasAttribute('data-vekle')) { GG.ui.titret(); varlikFormuAc({}); }
    });
  }

  /* ---------- bakiye (nakit / banka elle) ---------- */
  function bakiyeSor(anahtar) {
    var m = model();
    var n = GG.net.durum(m.durum, m.bugun), r = null;
    n.varliklar.forEach(function (x) { if (x.anahtar === anahtar) r = x; });
    if (!r) return;
    GG.ui.tutarSor({ baslik: r.ad + ' tutarı', aciklama: 'Şu an elinizdeki tutarı yazın', ilkK: r.tutarK, dugme: 'Kaydet', sifirOlur: true, dogrula: function () { return null; } })
      .then(function (k) {
        if (k == null) return;
        var alan = {}; alan[anahtar === 'nakit' ? 'nakitK' : 'bankaK'] = k;
        calistir(function (ham, o) { return GG.islemler.bakiyeDegistir(ham, alan, o); }).then(function (s) { if (s && s.gecersiz) uyar('Kaydedilemedi', s.mesaj); });
      });
  }

  /* ---------- hedef ---------- */
  function hedefAyKaydir(id, yon) {
    var m = model(), hd = bul(m.durum.hedefler, id); if (!hd) return;
    var ilk = GG.tarih.ayEkle(GG.tarih.ayOf(m.bugun), 1);
    var yeni;
    if (!hd.hedefAy || hd.hedefAy < ilk) { if (yon < 0) return; yeni = ilk; }
    else { yeni = GG.tarih.ayEkle(hd.hedefAy, yon); if (yeni < ilk) return; }
    if (yeni === hd.hedefAy) return;
    GG.ui.titret();
    try { GG.ui.geriAlGecersiz(); } catch (e) { /* yok */ }
    calistir(function (ham, o) { return GG.islemler.hedefDuzenle(ham, id, { ad: hd.ad, hedefK: hd.hedefK, hedefAy: yeni }, o); }, { sessiz: true });
  }
  function hedefHareket(id, yon) {
    var m = model(), hd = bul(m.durum.hedefler, id); if (!hd) return;
    var o = GG.birikim.hedefOzeti(hd, m.bugun);
    GG.ui.tutarSor({
      baslik: yon > 0 ? hd.ad + ' hedefine para ekle' : hd.ad + ' hedefinden para çek',
      aciklama: yon > 0 ? 'Ne kadar ayırdınız?' : 'Hedefte ' + tl(o.birikenK) + ' var',
      ilkK: null, dugme: yon > 0 ? 'Ekle' : 'Çek',
      dogrula: function (k) {
        if (!k || k < 1) return mesaj('E14');
        if (yon < 0) { var h = GG.dogrula.hedefCekme(k, o.birikenK) || []; if (h.length) return h[0].mesaj; }
        return null;
      }
    }).then(function (k) {
      if (k == null) return;
      calistir(function (ham, or) { return GG.islemler.hedefHareket(ham, id, yon > 0 ? k : -k, or); }).then(function (s) { if (s && s.gecersiz) uyar('Kaydedilemedi', s.mesaj); });
    });
  }

  var HF = null;
  function hedefFormuAc(prm) {
    var m = model(), p = panelAl('hedef', 'Yeni hedef', 'Vazgeç', 'Kaydet');
    if (!p.kur) {
      p.kur = true;
      p.govde.addEventListener('click', hedefTik);
      p.govde.addEventListener('input', function (e) { if (e.target.matches('[data-f]')) HF[e.target.getAttribute('data-f')] = e.target.value; });
      p.altDugmeEl.addEventListener('click', hedefKaydet);
    }
    var hd = prm.id ? bul(m.durum.hedefler, prm.id) : null;
    var buAy = GG.tarih.ayOf(m.bugun);
    HF = { p: p, id: hd ? hd.id : null, yeniId: hd ? null : GG.sema.yeniId('hd'), ad: hd ? hd.ad : '', tutar: hd ? GG.para.bicim(hd.hedefK) : '',
      ay: hd ? hd.hedefAy : GG.tarih.ayEkle(buAy, 6), hatalar: {} };
    p.baslikEl.textContent = hd ? 'Hedefi düzenle' : 'Yeni hedef';
    hedefCiz();
    GG.ui.panel.ac(p.kok, { odak: hd ? null : GG.ui.$('[data-f="ad"]', p.govde) });
  }
  function hedefCiz() {
    var m = model(), e = HF.hatalar;
    var ayMetni = HF.ay ? GG.tarih.ayAdiYilli(HF.ay) : 'Tarih yok';
    var h = '<div class="lblh" style="margin-top:6px">Hedefin adı</div><input class="field" data-f="ad" maxlength="40" autocomplete="off" placeholder="Örnek: Tatil" aria-label="Hedefin adı" value="' + esc(HF.ad) + '">' + ferr(e.ad) +
      '<div class="lblh">Hedef tutarı (TL)</div><input class="field" data-f="tutar" inputmode="decimal" autocomplete="off" placeholder="Örnek: 20.000" aria-label="Hedef tutarı" value="' + esc(HF.tutar) + '">' + ferr(e.tutar) +
      '<div class="steprow"><span>Hedef tarihi</span><div class="stepper"><button type="button" class="press" data-ha="-1" aria-label="Hedef tarihini öne al">−</button><b aria-live="polite" style="font-size:calc(15px * var(--k));min-width:96px">' + esc(ayMetni) + '</b><button type="button" class="press" data-ha="1" aria-label="Hedef tarihini ileri al">+</button></div></div>' +
      (HF.ay ? '<button type="button" class="linkrow press" data-hayyok="1">Tarihi kaldır</button>' : '') + ferr(e.ay);
    if (HF.id) {
      var hd = bul(m.durum.hedefler, HF.id);
      if (hd) h += '<button type="button" class="delbtn press" data-hsil="1" style="margin-top:20px">Hedefi sil</button>';
    }
    HF.p.govde.innerHTML = h;
  }
  function hedefTik(e) {
    var b = e.target.closest('button'); if (!b) return;
    var m = model(), ilk = GG.tarih.ayEkle(GG.tarih.ayOf(m.bugun), 1);
    if (b.hasAttribute('data-ha')) {
      var y = parseInt(b.getAttribute('data-ha'), 10);
      if (!HF.ay) HF.ay = y > 0 ? ilk : null;
      else { HF.ay = GG.tarih.ayEkle(HF.ay, y); if (HF.ay < ilk) HF.ay = ilk; }
      GG.ui.titret(); hedefCiz(); return;
    }
    if (b.hasAttribute('data-hayyok')) { HF.ay = null; hedefCiz(); return; }
    if (b.hasAttribute('data-hsil')) {
      var hd = bul(m.durum.hedefler, HF.id); if (!hd) return;
      var o = GG.birikim.hedefOzeti(hd, m.bugun), id = hd.id;
      var sil = function () { panelKapat(); calistir(function (ham, or) { return GG.islemler.hedefSil(ham, id, or); }); };
      if (o.birikenK <= 0) { sil(); return; }
      GG.ui.sor({ tur: 'eylem', baslik: hd.ad + ' hedefi silinsin mi?', mesaj: 'Hedefte ' + tl(o.birikenK) + ' birikmiş görünüyor. Hedef silinince bu bilgi de silinir.', dugmeler: [{ etiket: 'Hedefi sil', stil: 'yikici' }, { etiket: 'Vazgeç', stil: 'iptal' }] })
        .then(function (i) { if (i === 0) sil(); });
    }
  }
  function hedefKaydet() {
    if (!HF || HF.kayitta) return;
    var h = {}, ad = String(HF.ad || '').trim();
    var t = tutarOku(HF.tutar);
    if (t.hata) h.tutar = t.hata;
    var girdi = { ad: ad, hedefK: t.k != null ? t.k : null, hedefAy: HF.ay || null };
    (GG.dogrula.hedef(girdi) || []).forEach(function (x) { var a = x.alan === 'tutar' ? 'tutar' : x.alan === 'ad' ? 'ad' : 'ay'; if (!h[a]) h[a] = x.mesaj; });
    HF.hatalar = h;
    if (Object.keys(h).length) { hedefCiz(); return; }
    var id = HF.id || HF.yeniId, duz = !!HF.id;
    HF.kayitta = true;
    calistir(function (ham, o) { return duz ? GG.islemler.hedefDuzenle(ham, id, girdi, o) : GG.islemler.hedefEkle(ham, girdi, id, o); }).then(function (s) {
      if (HF) HF.kayitta = false;
      if (s && s.gecersiz) { HF.hatalar = { ad: s.mesaj }; hedefCiz(); return; }
      if (s) panelKapat();
    });
  }

  /* ---------- altın / döviz ---------- */
  function fiyatSor(id) {
    var m = model(), v = bul(m.durum.varliklar, id); if (!v) return;
    /* 0 girilirse fiyat kaldırılır ("Fiyat girilmedi") */
    GG.ui.tutarSor({ baslik: v.ad + ' fiyatı', aciklama: FIYAT_SORU[v.tur] || FIYAT_SORU.diger, ilkK: v.birimFiyatK, dugme: 'Fiyatı kaydet', sifirOlur: true,
      dogrula: function () { return null; } })
      .then(function (k) {
        if (k == null) return;
        calistir(function (ham, o) { return k ? GG.islemler.varlikFiyat(ham, id, k, o) : GG.islemler.varlikDuzenle(ham, id, { birimFiyatK: null }, o); }).then(function (s) { if (s && s.gecersiz) uyar('Kaydedilemedi', s.mesaj); });
      });
  }

  var VF = null;
  function varlikFormuAc(prm) {
    var m = model(), p = panelAl('varlik', 'Altın ya da döviz', 'Vazgeç', 'Kaydet');
    if (!p.kur) {
      p.kur = true;
      p.govde.addEventListener('click', varlikTik);
      p.govde.addEventListener('input', function (e) { if (e.target.matches('[data-f]')) VF[e.target.getAttribute('data-f')] = e.target.value; });
      p.altDugmeEl.addEventListener('click', varlikKaydet);
    }
    var v = prm.id ? bul(m.durum.varliklar, prm.id) : null;
    VF = { p: p, id: v ? v.id : null, yeniId: v ? null : GG.sema.yeniId('vr'), tur: v ? v.tur : 'gramAltin', ad: v ? v.ad : '',
      miktar: v ? GG.para.miktarBicim(v.miktarBin) : '', hatalar: {} };
    p.baslikEl.textContent = v ? 'Düzenle' : 'Altın ya da döviz';
    varlikCiz();
    GG.ui.panel.ac(p.kok, {});
  }
  function varlikCiz() {
    var e = VF.hatalar;
    var birim = BIRIM[VF.tur];
    var h = '<div class="lblh" style="margin-top:6px">Türü</div><div class="chips" role="radiogroup" aria-label="Türü">' + TURLER.map(function (t) {
      return '<button type="button" class="tchip press" role="radio" aria-checked="' + (VF.tur === t) + '" data-tur="' + t + '">' + esc(turAdi(t)) + '</button>';
    }).join('') + '</div>';
    if (VF.tur === 'diger') h += '<div class="lblh">Adı</div><input class="field" data-f="ad" maxlength="40" autocomplete="off" placeholder="Örnek: Bilezik" aria-label="Adı" value="' + esc(VF.ad) + '">' + ferr(e.ad);
    h += '<div class="lblh">Miktar' + (birim ? ' (' + birim + ')' : '') + '</div><input class="field" data-f="miktar" inputmode="decimal" autocomplete="off" placeholder="Örnek: 12,5" aria-label="Miktar" value="' + esc(VF.miktar) + '">' + ferr(e.miktar);
    if (VF.id) h += '<button type="button" class="delbtn press" data-vsil="1" style="margin-top:20px">Sil</button>';
    VF.p.govde.innerHTML = h;
  }
  function varlikTik(e) {
    var b = e.target.closest('button'); if (!b) return;
    if (b.hasAttribute('data-tur')) { VF.tur = b.getAttribute('data-tur'); GG.ui.titret(); varlikCiz(); return; }
    if (b.hasAttribute('data-vsil')) {
      var id = VF.id; panelKapat();
      calistir(function (ham, o) { return GG.islemler.varlikSil(ham, id, o); });
    }
  }
  function varlikKaydet() {
    if (!VF || VF.kayitta) return;
    var h = {};
    var ad = VF.tur === 'diger' ? String(VF.ad || '').trim() : turAdi(VF.tur);
    var r = GG.para.miktarAyristir(String(VF.miktar || ''));
    var bin = r.tamam ? r.bin : null;
    if (!r.tamam && r.kod !== 'bos') h.miktar = r.kod === 'cokBuyuk' ? 'Bu miktar çok büyük.' : mesaj('E31');
    var girdi = { tur: VF.tur, ad: ad, miktarBin: bin };
    (GG.dogrula.varlik(girdi) || []).forEach(function (x) { var a = x.alan === 'ad' ? 'ad' : 'miktar'; if (!h[a]) h[a] = x.mesaj; });
    VF.hatalar = h;
    if (Object.keys(h).length) { varlikCiz(); return; }
    var id = VF.id || VF.yeniId, duz = !!VF.id;
    VF.kayitta = true;
    calistir(function (ham, o) { return duz ? GG.islemler.varlikDuzenle(ham, id, girdi, o) : GG.islemler.varlikEkle(ham, girdi, id, o); }).then(function (s) {
      if (VF) VF.kayitta = false;
      if (s && s.gecersiz) { VF.hatalar = { miktar: s.mesaj }; varlikCiz(); return; }
      if (s) panelKapat();
    });
  }

  var tanim = {
    sekme: 3, baslik: 'Birikim', kok: '#s3', kur: kur, ciz: function (m) { ciz(m); },
    eylemler: { hedefFormu: function (prm) { hedefFormuAc(prm || {}); }, varlikFormu: function (prm) { varlikFormuAc(prm || {}); } }
  };
  if (GG.ekran && GG.ekran.kaydet) GG.ekran.kaydet('birikim', tanim);
  else window.addEventListener('DOMContentLoaded', function () { if (GG.ekran && GG.ekran.kaydet) GG.ekran.kaydet('birikim', tanim); });
})();
