/* Gelir Gider Takip - Kartlar ve Taksitler ekranı (ARAYÜZ-2).
   Karusel, kart ayrıntısı, ekstre ayrıntısı, taksit işlemleri, kart formu, süren taksit / nakit avans, krediler.
   Para hesabı yapmaz: her tutar GG.kart / GG.taksit / GG.tekrar çıktısından gelir, yalnız GG.para ile biçimlenir. */
(function () {
  'use strict';
  var GG = (window.GG = window.GG || {});

  /* ---------- kısa yollar ---------- */
  function esc(s) { return GG.ui.esc(s); }
  function tl(k, sec) { return GG.para.tl(k, sec); }
  function ik(ad, b) { return GG.ui.ikon(ad, b); }
  function az() { return GG.ui.hareketAz(); }
  function bekle(ms) { return new Promise(function (r) { setTimeout(r, az() ? 0 : ms); }); }
  /* D9: önizleme her çağrıda cihazın bugününü kullanır (yazma da motorda cihazBugun ile yapılır) */
  function model() {
    var m = GG.ekran.model(), b = GG.tarih.cihazBugun();
    return m.bugun === b ? m : { durum: m.durum, bugun: b, ayarlar: m.ayarlar };
  }
  /* D9 (H-Ş22): önizleme ortamı her çağrıda cihazın bugününü kullanır (yazma da motorda cihazBugun ile) */
  function ortamYap() { return { bugun: GG.tarih.cihazBugun(), simdi: new Date().toISOString(), yeniId: GG.sema.yeniId }; }
  function sifirAlti(x) { return x > 0 ? x : 0; } /* yalnız çubuk genişliği için (görsel oran) */
  function kisa(t, m) { return GG.tarih.kisaTarih(t, m.bugun); }
  function gunAd(g) { return g === 'son' ? 'ay sonu' : String(g); }
  function kesilirMetni(t) { var p = GG.tarih.parcala(t); return p.gun + ' ' + GG.tarih.AY_BULUNMA[p.ay - 1] + ' kesilir'; }
  /* ekstre adı (H-Ş5): çekirdeğin ekstreAdi'si; yoksa ödeme ayı adına düşer. Ekstre her yerde kesim ayı anahtarıyla bulunur. */
  function ekAdi(kart, ay, bugun) {
    if (GG.kart.ekstreAdi) return GG.kart.ekstreAdi(kart, ay, bugun);
    return GG.tarih.ayAdi(GG.kart.odemeAyi(kart, ay), bugun) + ' ekstresi';
  }
  /* "Ocak ekstresi" → "Ocak ekstresine/ekstresindeki"; "… ödenecek ekstre" → "ekstreye/ekstredeki" */
  function ekYonelme(ad) { return /ekstresi$/.test(ad) ? ad + 'ne' : ad + 'ye'; }
  function ekBulunma(ad) { return /ekstresi$/.test(ad) ? ad + 'ndeki' : ad + 'deki'; }
  function kategori(durum, id) { return GG.sabitler.kategori(durum, id); }
  function katAdi(durum, id) { var k = kategori(durum, id); return k ? k.ad : ''; }
  function mesaj(kod, d) { try { return GG.dogrula.mesaj(kod, d); } catch (e) { return ''; } }
  function ferr(msg) { return msg ? '<div class="ferr" role="alert">' + esc(msg) + '</div>' : ''; }
  function sayiOku(s) { s = String(s == null ? '' : s).trim(); return /^\d{1,3}$/.test(s) ? parseInt(s, 10) : null; }
  /* serbest metin tutarı (yapıştırma dahil) → {k} | {bos} | {hata} */
  /* çekirdek işaretli ayrıştırmayı destekliyor mu (H-Ş16) */
  function isaretDestekli() {
    try { var r = GG.para.ayristir('-1', { isaretli: true }); return !!(r && r.tamam && r.kurus === -100); } catch (e) { return false; }
  }
  function tutarOku(metin, sec) {
    var m0 = metin == null ? '' : String(metin);
    if (sec && sec.isaretli && /^\s*[-−]/.test(m0) && !isaretDestekli()) return { hata: 'Eksi tutar şu an yazılamıyor.' };
    var r = sec ? GG.para.ayristir(m0, sec) : GG.para.ayristir(m0);
    if (r.tamam) return { k: r.kurus };
    if (r.kod === 'bos') return { bos: true };
    if (r.kod === 'kurusFazla') return { hata: 'Kuruş kısmı en çok iki hane olabilir.' };
    if (r.kod === 'cokBuyuk') return { hata: mesaj('E3') };
    return { hata: 'Tutarı rakamla yazın. Örnek: 1.250,50' };
  }
  function geriOk() { return ik('chev', 18).replace('<svg', '<svg style="transform:rotate(180deg);display:inline-block;vertical-align:-3px"'); }
  function stepper(ad, deger, etiket) {
    return '<div class="stepper"><button type="button" class="press" data-st="' + ad + '-" aria-label="' + esc(etiket) + ' azalt">−</button><b data-stv="' + ad + '" aria-live="polite">' + deger + '</b><button type="button" class="press" data-st="' + ad + '+" aria-label="' + esc(etiket) + ' artır">+</button></div>';
  }

  /* depoya yazma: başarı → toast (Geri al), yazma hatası → Alert #13; geçersiz girdi çağırana döner */
  function hataMetni(h) {
    if (h && h.ek && typeof h.ek.mesaj === 'string' && h.ek.mesaj) return h.ek.mesaj;
    var kod = h && (h.hataKodu || (h.ek && h.ek.kod) || h.kodu);
    var ek = (h && h.ek) || {};
    if (kod && /^E\d+$/.test(kod)) return mesaj(kod, ek);
    var T = {
      iadeFazla: function () { return mesaj('E13', { sinir: ek.sinirK != null ? tl(ek.sinirK, { kurusHep: true }) : '' }); },
      sayiAz: function () { return mesaj('E28', { n: ek.enAz }); },
      acikTaksitYok: function () { return 'Ekstreye girmemiş taksit kalmadı.'; },
      kilitli: function () { return 'Bu taksit ekstreye girdi, değiştirilemez.'; },
      kesilmedi: function () { return 'Bu ekstre yarın kesinleşir.'; },
      ekstreKesilmedi: function () { return 'Bu ekstre yarın kesinleşir.'; },
      planArsivlenmeli: function () { return 'Bu taksitin ödenmemiş satırı kalmadı. Listeden kaldırabilirsiniz.'; },
      taksitlendirmeGecti: function () { return 'Bu ekstrenin son ödeme günü geçti, taksitlendirilemez.'; },
      zatenOdendi: function () { return 'Bu ekstre zaten ödendi.'; },
      planVar: function () { return 'Taksit planları olduğu için kayıtlar taşınamaz.'; },
      faizEksi: function () { return mesaj('E27'); },
      tutarAzTaksit: function () { return 'Tutar, taksit sayısından az olamaz.'; },
      durumUygunDegil: function () { return 'Bu taksit artık devam etmiyor.'; },
      gecersizTutar: function () { return mesaj('E14'); }
    };
    if (T[kod]) return T[kod]();
    if (kod) { var dm = mesaj(kod, ek); if (dm && dm !== kod) return dm; }
    var M = GG.sabitler && GG.sabitler.MESAJLAR;
    if (kod && M && typeof M[kod] === 'string') return M[kod];
    return 'Bu işlem yapılamadı. Bilgileri kontrol edin.';
  }
  function calistir(uretici, sec) {
    sec = sec || {};
    return GG.depo.isle(uretici).then(function (s) {
      var gos = s;
      var kay = s && (s.kaydirildi || (s.ozet && s.ozet.kaydirildi)), kAy = s && (s.ay || (s.ozet && s.ozet.ay));
      if (kay && kAy && sec.kart && s.ozet && !/yazıldı/.test(s.ozet.mesaj || '')) {
        var ek = ekYonelme(ekAdi(sec.kart, kAy, model().bugun)) + ' yazıldı';
        gos = { gunlukId: s.gunlukId, ozet: Object.assign({}, s.ozet, { mesaj: s.ozet.mesaj ? s.ozet.mesaj + ' · ' + ek : ek }) };
      }
      if (!sec.sessiz) GG.ui.islemToast(gos);
      return s;
    }, function (h) {
      if (h && (h.kod === 'gecersiz' || h.kod === 'butunluk')) return { gecersiz: true, mesaj: hataMetni(h) };
      return GG.ui.depoHatasi(h).then(function (c) {
        if (c === 'tekrar') return calistir(uretici, sec);
        if (c === 'yedek') { try { GG.ekran.eylem('ayarlar', 'yedekAl', {}); } catch (e) { /* yok */ } }
        return null;
      });
    });
  }
  function basarili(s) { return !!(s && !s.gecersiz); }

  /* paneller tembel kurulur (tanıtım, ekran kurulmadan da çağırabilir) */
  var PANEL = {};
  function panelAl(ad, baslik, kapat, alt) {
    if (!PANEL[ad]) {
      PANEL[ad] = GG.ui.panel.olustur({ id: 'p2-' + ad, baslik: baslik, kapatEtiketi: kapat || 'Kapat', altDugme: alt });
      PANEL[ad].ad = ad;
    }
    return PANEL[ad];
  }
  function acikMi(p) { return !!(p && GG.ui.panel.acik() === p.kok); }
  function panelKapat(zorla) { try { GG.ui.panel.kapat({ zorla: !!zorla }); } catch (e) { /* yok */ } }

  /* ---------- veri yardımcıları (hesap değil, seçme/sıralama) ---------- */
  function kartlarSirali(durum) {
    return durum.kartlar.slice().sort(function (a, b) {
      return (a.sira || 0) - (b.sira || 0) || (a.olusturma < b.olusturma ? -1 : a.olusturma > b.olusturma ? 1 : 0);
    });
  }
  function kartBul(durum, id) { for (var i = 0; i < durum.kartlar.length; i++) if (durum.kartlar[i].id === id) return durum.kartlar[i]; return null; }
  function planBul(durum, id) { for (var i = 0; i < durum.taksitler.length; i++) if (durum.taksitler[i].id === id) return durum.taksitler[i]; return null; }
  function duzenliBul(durum, id) { for (var i = 0; i < durum.duzenliler.length; i++) if (durum.duzenliler[i].id === id) return durum.duzenliler[i]; return null; }
  function ekstreOgesi(durum, kartId, ay) { for (var i = 0; i < durum.ekstreler.length; i++) { var e = durum.ekstreler[i]; if (e.kartId === kartId && e.ay === ay) return e; } return null; }
  function giderKategorileri(durum) {
    return durum.kategoriler.filter(function (k) { return k.tur === 'gider'; })
      .sort(function (a, b) { return (a.sira || 0) - (b.sira || 0); });
  }

  /* ================================================================ EKRAN */
  var S = { kok: null, aktif: null, seg: null, segAnahtar: '', cTick: false, cizildi: false };

  function iskelet() {
    return '<div class="lt stg"><h1>Kartlar</h1><p class="sec">Limit, ekstre ve taksitleriniz</p></div>' +
      '<div class="carousel stg" id="carousel" aria-label="Kredi kartları"></div>' +
      '<div class="wrap stack" style="margin-top:8px">' +
      '<div class="seg stg" id="cardSeg" role="radiogroup" aria-label="Kart seçimi"></div>' +
      '<div id="cardDetail" class="stack"></div>' +
      '<div id="p2Krediler" class="stack stg"></div>' +
      '</div>';
  }

  function aktifKart(m) {
    var ks = kartlarSirali(m.durum);
    if (!ks.length) return null;
    for (var i = 0; i < ks.length; i++) if (ks[i].id === S.aktif) return ks[i];
    S.aktif = ks[0].id;
    return ks[0];
  }

  function karuselHTML(m, ks) {
    var h = ks.map(function (k, i) {
      var o = GG.kart.kullanim(m.durum, k.id, m.bugun);
      var kapali = k.durum === 'kapali';
      var alt = k.son4 ? '•••• ' + esc(k.son4) : esc(k.banka || '');
      return '<button type="button" class="cc press' + (kapali ? ' kapali' : '') + '" data-renk="' + esc(k.renk || 'gri') + '" data-id="' + esc(k.id) + '" data-i="' + i + '" aria-label="' + esc(k.ad) + ' kartı, kalan limit ' + tl(o.kalanLimitK) + (kapali ? ', kapalı' : '') + '">' +
        '<div class="cc-top"><div><div class="cc-name">' + esc(k.ad) + '</div><div class="cc-num">' + (alt || '&nbsp;') + '</div></div><span style="opacity:.9">' + ik('card', 28) + '</span></div>' +
        '<div><div class="cc-meta">Kesim ' + gunAd(k.kesimGunu) + ' · Son ödeme ' + gunAd(k.sonOdemeGunu) + (kapali ? ' · Kapalı' : '') + '</div>' +
        '<div class="cc-fill">' + GG.ui.cubuk([{ deger: sifirAlti(o.kullanilanK), renk: '#fff' }, { deger: sifirAlti(o.kalanLimitK), renk: 'rgba(255,255,255,.28)' }]) +
        '<div class="lr"><span class="tn">Kalan ' + tl(o.kalanLimitK) + '</span><span class="tn">Limit ' + tl(o.limitK) + '</span></div></div></div></button>';
    }).join('');
    h += '<button type="button" class="cc yeni press" data-id="__yeni" data-kekle="1" aria-label="Kart ekle"><span class="cc-yeni-ic">' + ik('plus', 30) + '</span><span class="cc-yeni-y">Kart ekle</span></button>';
    return h;
  }

  /* taksit rozeti: kapanmış ya da iade edilmiş planda sayaç yerine durum yazar (çekirdeğin TaksitOzeti.durum) */
  function rozetHTML(t, odenen, toplam, p) {
    var yazi = t.durum === 'kapandi' ? 'Kapandı' : t.durum === 'iade' ? 'İade' : null;
    if (yazi) p = 100;
    return '<div class="tring" role="img" aria-label="' + (yazi ? esc(yazi) : odenen + ' / ' + toplam + ' taksit ödendi') + '"><svg viewBox="0 0 52 52"><circle class="trk" cx="26" cy="26" r="22"/><circle class="arc" data-p="' + p + '" style="stroke-dashoffset:' + (100 - p) + '" cx="26" cy="26" r="22" pathLength="100"/></svg>' +
      (yazi ? '<span class="p2-rozet">' + yazi + '</span>' : '<span>' + odenen + '/' + toplam + '</span>') + '</div>';
  }
  function planSatiri(t, m) {
    var odenen = t.odenenSayi, toplam = t.toplamSayi;
    var p = GG.para.yuzde(odenen, toplam);
    var st;
    var iadeK = t.iadeToplamK != null ? t.iadeToplamK : t.iadeK; /* H-Ş3: çekirdekten gelirse "300 TL iade" */
    if (t.durum === 'iade') st = 'İade edildi';
    else if (t.durum === 'kapandi') st = 'Erken kapatıldı';
    else if (t.durum === 'durduruldu') st = 'Ödenmemiş taksitler silindi';
    else if (t.durum === 'bitti' || !t.kalanSayi) st = 'Tamamlandı';
    else st = 'Aylık ' + tl(t.aylikK) + ' · ' + t.kalanSayi + ' ay kaldı';
    if (t.durum !== 'iade' && iadeK > 0) st += ' · ' + tl(iadeK) + ' iade';
    return '<li class="row" data-id="' + esc(t.planId) + '"><button type="button" class="rowbtn press" data-t="' + esc(t.planId) + '" aria-label="' + esc(t.ad) + ', taksit işlemleri">' +
      '<div class="row-main">' + rozetHTML(t, odenen, toplam, p) +
      '<div class="rt"><b>' + esc(t.ad) + '</b><small>' + st + '</small></div>' +
      '<span class="amt" style="text-align:right;font-size:var(--fs-sub)"><span class="cap" style="display:block">kalan</span>' + tl(t.kalanK) + '</span>' +
      '<span class="chev" style="color:var(--tx2)">' + ik('chev', 18) + '</span></div></button></li>';
  }

  function zamanSatiri(z, kart, m) {
    var t = kisa(z.tarih, m);
    if (z.tur === 'bugun') return '<li class="now" data-key="bugun"><i></i><b>Bugün · ' + t + '</b><small>' + (z.borcVar ? 'Ödenecek ekstre var' : 'Ödenecek ekstre yok') + '</small></li>';
    var ad = z.ay ? ekAdi(kart, z.ay, m.bugun) : '';
    if (z.tur === 'sonOdeme') {
      var odenecek = z.tutarK != null && z.tutarK > 0 && z.durum !== 'odendi' && z.durum !== 'kismi' && z.durum !== 'alacak' && z.durum !== 'gelecek';
      var ek = z.durum === 'odendi' ? ' · ödendi' : odenecek ? ' · ' + GG.tarih.gunMetni(z.tarih, m.bugun) : '';
      return '<li class="' + (odenecek ? 'due' : '') + '" data-key="o' + esc(z.ay || z.tarih) + '"><i></i><b>' + t + ' · Son ödeme</b><small>' + esc(ad) + (z.tutarK != null ? ' · ' + tl(z.tutarK) : '') + ek + '</small></li>';
    }
    return '<li data-key="k' + esc(z.ay || z.tarih) + '"><i></i><b>' + t + ' · Ekstre kesimi</b><small>' + esc(ad) + (z.tutarK != null ? ': ' + tl(z.tutarK) : '') + '</small></li>';
  }

  function detayHTML(m, kart) {
    if (!kart) {
      return '<div class="group"><div class="empty">Henüz kart eklemediniz.<br>Kartınızı ekleyince limitini, ekstresini ve taksitlerini burada görürsünüz.</div></div>' +
        '<button type="button" class="sbtn press" data-kekle="1">Kart ekle</button>';
    }
    var o = GG.kart.ozet(m.durum, kart.id, m.bugun);
    var bu = o.buEkstre, son = o.sonrakiEkstre;
    var kesilen = bu && !bu.kapandi ? sifirAlti(bu.kalanK) : 0;
    var h = '<div class="stack">';
    h += '<div class="card" style="padding:18px 16px 16px"><div class="h2">Limit</div><div class="mbar">' +
      GG.ui.cubuk([{ deger: kesilen, renk: 'var(--red)' }, { deger: sifirAlti(sifirAlti(o.kullanilanK) - kesilen), renk: 'var(--seg2)' }, { deger: sifirAlti(o.kalanLimitK), renk: 'var(--elev)' }]) +
      '<div class="lr"><b class="tn">Kullanılan ' + tl(o.kullanilanK) + '</b><span class="tn">Kalan ' + tl(o.kalanLimitK) + '</span></div></div>' +
      (o.asildi ? '<p class="cap" style="margin-top:8px">Limit aşılmış olabilir.</p>' : '') + '</div>';

    h += '<div class="group">';
    (o.gecikmisler || []).forEach(function (g) {
      if (bu && g.ay === bu.ay) return;
      h += '<button type="button" class="kvb press" data-ekstre="' + esc(g.ay) + '" aria-label="' + esc(ekAdi(kart, g.ay, m.bugun)) + ', ayrıntı"><span>' + esc(ekAdi(kart, g.ay, m.bugun)) + ' · ' + esc(GG.tarih.gunMetni(g.sonOdemeTarihi, m.bugun)) + '</span><b class="tn">' + tl(g.kalanK) + '</b></button>';
    });
    if (bu) {
      h += '<button type="button" class="kvb press" data-ekstre="' + esc(bu.ay) + '" aria-label="Bu ekstre, ayrıntı"><span>Bu ekstre' + (!bu.kapandi && bu.odenenK > 0 ? ' · Ödendi: ' + tl(bu.odenenK) + ' · Kalan' : bu.durum === 'kismi' ? ' · bir kısmı ödendi' : bu.kapandi ? ' · ödendi' : '') + '</span><b class="tn">' + tl(bu.kapandi ? 0 : bu.kalanK) + '</b></button>';
    } else {
      h += '<div class="kv"><span>Bu ekstre</span><b>' + tl(0) + '</b></div>';
    }
    if (son) h += '<button type="button" class="kvb press" data-ekstre="' + esc(son.ay) + '" aria-label="Sonraki ekstre, ayrıntı"><span>Sonraki ekstre</span><b class="tn">' + tl(son.borcK) + '</b></button>';
    else h += '<div class="kv"><span>Sonraki ekstre</span><b>' + tl(0) + '</b></div>';
    h += '<div class="kv"><span>Gelecek aylara kalan taksit</span><b>' + tl(o.gelecekTaksitK) + '</b></div></div>';

    h += '<div class="sh-title" style="margin:10px 0 0"><h2 class="h2">Taksitler</h2></div>';
    /* Y7: hangi planın listede görüneceğine çekirdek karar verir (KartOzeti.planlar); burada yeniden gizlenmez */
    var gorunen = o.planlar || [];
    var listede = {};
    gorunen.forEach(function (t) { listede[t.planId] = true; });
    /* listeden kaldırılan planlar (arsiv:true) ayrı, açılır bölümde; özetleri çekirdekten */
    var bulE = function (ay) { return GG.kart.ekstreHesabi(m.durum, kart.id, ay, m.bugun); };
    var arsivli = m.durum.taksitler.filter(function (pl) { return pl.kartId === kart.id && pl.arsiv === true && !listede[pl.id]; })
      .map(function (pl) { return GG.taksit.ozet(pl, kart, bulE, m.bugun, GG.kart.ekstreHesaplari(m.durum, kart.id, m.bugun)); });
    h += gorunen.length ? '<ul class="group">' + gorunen.map(function (t) { return planSatiri(t, m); }).join('') + '</ul>'
      : '<div class="group"><div class="empty">Bu kartta taksit yok.</div></div>';
    if (arsivli.length) {
      h += '<button type="button" class="linkrow press" data-arsivac="1" aria-expanded="' + !!S.arsivAcik + '"><span>Kaldırılan planlar (' + arsivli.length + ')</span>' + ik('chev', 20) + '</button>';
      if (S.arsivAcik) h += '<ul class="group">' + arsivli.map(function (t) { return planSatiri(t, m); }).join('') + '</ul>';
    }
    if (kart.durum !== 'kapali') h += '<button type="button" class="sbtn press" data-tekle="' + esc(kart.id) + '">Taksit ekle</button>';

    /* açık ekstrelerdeki tek çekim, iade ve düzeltmeler */
    var ekstra = [];
    GG.kart.ekstreHesaplari(m.durum, kart.id, m.bugun).forEach(function (e) {
      if (e.kapandi || (GG.kart.sabitMi && GG.kart.sabitMi(e))) return;
      var ad = ekAdi(kart, e.ay, m.bugun);
      e.kalemler.forEach(function (k, i) {
        if (k.tur !== 'tekCekim' && k.tur !== 'iadeAlacak' && k.tur !== 'erkenKapama' && k.tur !== 'duzeltme') return;
        var katId = k.dagilim && k.dagilim[0] ? k.dagilim[0].kategoriId : 'diger';
        var tek = k.tur === 'tekCekim';
        var alt = tek ? ad + ' · tek çekim' : k.tur === 'duzeltme' ? ad + ' · düzeltme' : ekYonelme(ad) + ' ' + (k.tutarK < 0 ? 'alacak' : 'borç') + ' yazılır';
        var tut = tek ? '<span class="amt">' + tl(k.tutarK) + '</span>'
          : '<span class="amt ' + (k.tutarK < 0 ? 'pos' : 'neg') + '">' + tl(k.tutarK, { isaret: 'hep' }) + '</span>';
        var ic = k.tur === 'iadeAlacak' ? '<span class="ic" style="--c:#30D158">' + ik('down', 22) + '</span>' : GG.ui.rozet(kategori(m.durum, katId));
        var ac = tek && k.kaynakId ? ' data-kayit="' + esc(k.kaynakId) + '"' : '';
        ekstra.push('<li class="row" data-key="' + esc(e.ay + ':' + k.tur + ':' + (k.kaynakId || '') + ':' + i) + '">' +
          (ac ? '<button type="button" class="rowbtn press"' + ac + ' aria-label="' + esc(k.ad) + ', ayrıntı">' : '') +
          '<div class="row-main">' + ic + '<div class="rt"><b>' + esc(k.ad) + '</b><small>' + esc(alt) + '</small></div>' + tut + '</div>' +
          (ac ? '</button>' : '') + '</li>');
      });
    });
    if (ekstra.length) h += '<div class="sh-title" style="margin:10px 0 0"><h2 class="h2">Tek çekim ve iadeler</h2></div><ul class="group">' + ekstra.join('') + '</ul>';

    var zc = GG.kart.zamanCizelgesi(m.durum, kart.id, m.bugun) || [];
    var borcVar = zc.some(function (z) { return z.tur === 'sonOdeme' && z.durum === 'kesildi'; });
    h += '<div class="sh-title" style="margin:10px 0 0"><h2 class="h2">Ekstre takvimi</h2></div><ul class="card tl">' +
      zc.map(function (z) { return zamanSatiri(z.tur === 'bugun' ? { tur: 'bugun', tarih: z.tarih, borcVar: borcVar } : z, kart, m); }).join('') + '</ul>';
    h += '<button type="button" class="bigsec press" data-kduz="' + esc(kart.id) + '">Kartı düzenle</button>';
    h += '<button type="button" class="delbtn press" data-cdel="' + esc(kart.id) + '">Kartı sil</button></div>';
    return h;
  }

  /* ---------- krediler (H-24: kredi = düzenli kalem türü) ---------- */
  function krediMetni(o, m) {
    var by = GG.tarih.parcala(m.bugun).yil, b = GG.tarih.ayParcala(o.bitisAy);
    var bitis = b.yil === by ? GG.tarih.AY_BULUNMA[b.ay - 1] : GG.tarih.AY_ADLARI[b.ay - 1] + ' ' + b.yil + GG.tarih.sayiEki(b.yil, 'bulunma');
    if (!o.odenenAy) return o.toplamAy + ' taksit, ' + bitis + ' bitiyor';
    return o.toplamAy + ' ayın ' + o.odenenAy + GG.tarih.sayiEki(o.odenenAy, 'iyelik') + ' ödendi, ' + bitis + ' bitiyor';
  }
  function kredilerHTML(m) {
    var ks = m.durum.duzenliler.filter(function (d) { return d.kredi; });
    var h = '<div class="sh-title" style="margin:10px 0 0"><h2 class="h2">Krediler</h2></div>';
    if (!ks.length) {
      h += '<div class="group"><div class="empty">Kayıtlı kredi yok.</div></div>';
    } else {
      h += '<div class="group">' + ks.map(function (d) {
        var g = m.durum.gerceklesmeler.filter(function (x) { return x.duzenliId === d.id; });
        var o = GG.tekrar.krediOzeti(d, g, m.bugun);
        var alt = (o.aylikK != null ? 'Aylık ' + tl(o.aylikK) + ' · ' : '') + (o.kalanAy > 0 ? o.kalanAy + ' ay kaldı' : 'Tamamlandı');
        return '<button type="button" class="person press p2-kredi" data-id="' + esc(d.id) + '" data-kredi="' + esc(d.id) + '" aria-label="' + esc(d.ad) + ', ' + esc(krediMetni(o, m)) + '">' +
          '<div class="row-main">' + GG.ui.rozet(kategori(m.durum, 'kredi')) + '<div class="rt"><b>' + esc(d.ad) + '</b><small>' + alt + '</small></div><span class="amt">' + tl(o.kalanK) + '</span></div>' +
          '<div class="mbar">' + GG.ui.cubuk([{ deger: o.odenenAy, renk: 'var(--tx2)' }, { deger: o.kalanAy, renk: 'var(--elev)' }]) +
          '<div class="lr"><span class="tn">' + esc(krediMetni(o, m)) + '</span></div></div></button>';
      }).join('') + '</div>';
    }
    h += '<button type="button" class="sbtn press" data-kredi-ekle="1">Kredi ekle</button>';
    return h;
  }

  function segKur(m, ks) {
    var kap = GG.ui.$('#cardSeg', S.kok);
    var anahtar = ks.map(function (k) { return k.id + ':' + k.ad; }).join('|');
    kap.hidden = ks.length < 2 || ks.length > 4;
    if (anahtar !== S.segAnahtar) {
      S.segAnahtar = anahtar;
      kap.innerHTML = '';
      S.seg = ks.length ? GG.ui.segment(kap, ks.map(function (k) { return { etiket: k.ad, aria: k.ad + ' kartı' }; }), Math.max(0, idx(ks, S.aktif)), function (i) {
        var k = kartlarSirali(model().durum)[i]; if (k) kartSec(k.id, true);
      }) : null;
    }
    if (S.seg) S.seg.sec(Math.max(0, idx(ks, S.aktif)));
  }
  function idx(ks, id) { for (var i = 0; i < ks.length; i++) if (ks[i].id === id) return i; return -1; }

  function ciz(m) {
    if (!S.kok) return;
    var ks = kartlarSirali(m.durum);
    var kart = aktifKart(m);
    var car = GG.ui.$('#carousel', S.kok);
    car.hidden = !ks.length;
    GG.ui.yamala(car, karuselHTML(m, ks));
    segKur(m, ks);
    GG.ui.yamala(GG.ui.$('#cardDetail', S.kok), detayHTML(m, kart));
    GG.ui.yamala(GG.ui.$('#p2Krediler', S.kok), kredilerHTML(m));
    if (!S.cizildi) { S.cizildi = true; requestAnimationFrame(function () { karuseleKaydir(S.aktif, true); }); }
  }

  function karuseleKaydir(id, aninda) {
    var car = GG.ui.$('#carousel', S.kok); if (!car) return;
    var el = null;
    GG.ui.$$('.cc', car).forEach(function (c) { if (c.getAttribute('data-id') === id) el = c; });
    if (!el) return;
    car.scrollTo({ left: el.offsetLeft - ((car.clientWidth - el.offsetWidth) / 2), behavior: (aninda || az()) ? 'auto' : 'smooth' });
  }
  function detayDegistir() {
    var d = GG.ui.$('#cardDetail', S.kok);
    var yaz = function () { var m = model(); GG.ui.yamala(d, detayHTML(m, aktifKart(m))); };
    if (d._a) { try { d._a.cancel(); } catch (e) { /* yok */ } d._a = null; }
    if (az() || !d.animate) { yaz(); return; }
    d.style.minHeight = d.offsetHeight + 'px';
    var cik = d.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 110, easing: 'ease-in', fill: 'forwards' });
    d._a = cik;
    /* animasyon olayı gelmezse (arka plan sekmesi) zamanlayıcı yedeği: ayrıntı görünmez kalmasın */
    var devam = function () {
      if (d._a !== cik) return;
      yaz();
      try { GG.ui.girisAnimasyonu(d, 1); } catch (e) { /* yok */ }
      var gir = d.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 180, easing: 'ease-out', fill: 'backwards' });
      try { cik.cancel(); } catch (e) { /* yok */ }
      d._a = gir;
      var son = function () { if (d._a === gir) { d.style.minHeight = ''; d._a = null; } };
      gir.onfinish = son;
      setTimeout(son, 400);
    };
    cik.onfinish = devam;
    setTimeout(devam, 180);
  }
  function kartSec(id, kaydir) {
    if (kaydir) karuseleKaydir(id);
    if (id === S.aktif) return;
    S.aktif = id;
    var ks = kartlarSirali(model().durum);
    if (S.seg) S.seg.sec(Math.max(0, idx(ks, id)));
    detayDegistir();
  }

  function kur(kok) {
    S.kok = kok;
    kok.innerHTML = iskelet();
    var car = GG.ui.$('#carousel', kok);
    car.addEventListener('scroll', function () {
      if (S.cTick) return; S.cTick = true;
      requestAnimationFrame(function () {
        S.cTick = false;
        var cc = GG.ui.$$('.cc', car); if (!cc.length) return;
        var i = Math.round(car.scrollLeft / (cc[0].offsetWidth + 14));
        var ks = kartlarSirali(model().durum);
        if (i >= 0 && i < ks.length && ks[i].id !== S.aktif) kartSec(ks[i].id, false);
      });
    }, { passive: true });
    kok.addEventListener('click', function (e) {
      var b;
      if ((b = e.target.closest('[data-kekle]'))) { GG.ui.titret(); kartFormuAc({}); return; }
      if ((b = e.target.closest('.cc[data-id]'))) { kartSec(b.getAttribute('data-id'), true); return; }
      if ((b = e.target.closest('[data-t]'))) { GG.ui.titret(); taksitIslemleriAc({ planId: b.getAttribute('data-t') }); return; }
      if ((b = e.target.closest('[data-ekstre]'))) { GG.ui.titret(); ekstreAc({ kartId: S.aktif, ay: b.getAttribute('data-ekstre') }); return; }
      if ((b = e.target.closest('[data-kayit]'))) { GG.ekran.eylem('kayit', 'ayrinti', { kaynak: 'kayit', id: b.getAttribute('data-kayit') }); return; }
      if ((b = e.target.closest('[data-tekle]'))) { taksitEkleSor(b.getAttribute('data-tekle')); return; }
      if ((b = e.target.closest('[data-arsivac]'))) { S.arsivAcik = !S.arsivAcik; var mm = model(); GG.ui.yamala(GG.ui.$('#cardDetail', S.kok), detayHTML(mm, aktifKart(mm))); return; }
      if ((b = e.target.closest('[data-kduz]'))) { kartFormuAc({ kartId: b.getAttribute('data-kduz') }); return; }
      if ((b = e.target.closest('[data-cdel]'))) { kartSil(b.getAttribute('data-cdel')); return; }
      if ((b = e.target.closest('[data-kredi-ekle]'))) { krediFormuAc({}); return; }
      if ((b = e.target.closest('[data-kredi]'))) { krediFormuAc({ duzenliId: b.getAttribute('data-kredi') }); return; }
    });
  }

  /* ================================================================ KART SİL (K6) */
  function kartSil(kartId) {
    var m = model(), kart = kartBul(m.durum, kartId); if (!kart) return;
    var kayitN = m.durum.kayitlar.filter(function (k) { return k.kartId === kartId; }).length;
    var planN = m.durum.taksitler.filter(function (t) { return t.kartId === kartId; }).length;
    var dug = [{ etiket: kayitN || planN ? 'Kartı ve kayıtlarını sil' : 'Kartı sil', stil: 'yikici' }];
    var tasi = kayitN > 0 && planN === 0;
    if (tasi) dug.push({ etiket: "Kartı sil, kayıtları Nakit'e taşı", stil: 'yikici' });
    dug.push({ etiket: 'Vazgeç', stil: 'iptal' });
    var msg = kayitN || planN ? 'Bu karta bağlı ' + kayitN + ' kayıt ve ' + planN + ' taksit planı var. Hepsi de silinir.' : '';
    if (kayitN > 0 && planN > 0) msg += ' Taksit planları olduğu için kayıtlar taşınamaz.';
    GG.ui.sor({ tur: 'eylem', baslik: kart.ad + ' kart silinsin mi?', mesaj: msg, dugmeler: dug }).then(function (i) {
      if (i == null || dug[i].stil === 'iptal') return;
      var mod = tasi && i === 1 ? 'nakiteTasi' : 'hepsi';
      panelKapat(true);
      calistir(function (ham, o) { return GG.islemler.kartSil(ham, kartId, mod, o); }).then(function (s) {
        if (basarili(s) && S.aktif === kartId) S.aktif = null;
        if (s && s.gecersiz) GG.ui.sor({ tur: 'uyari', baslik: 'Kart silinemedi', mesaj: s.mesaj, dugmeler: [{ etiket: 'Tamam', stil: 'iptal' }] });
      });
    });
  }

  /* ================================================================ KART FORMU */
  var RENKLER = ['yesil', 'mor', 'mavi', 'kirmizi', 'turuncu', 'lacivert', 'gri', 'altin'];
  var RENK_AD = { yesil: 'Yeşil', mor: 'Mor', mavi: 'Mavi', kirmizi: 'Kırmızı', turuncu: 'Turuncu', lacivert: 'Lacivert', gri: 'Gri', altin: 'Altın' };
  var KF = null;

  function gunIzgara(ad, secili) {
    var h = '<div class="daygrid" role="radiogroup" aria-label="' + (ad === 'kesim' ? 'Kesim günü' : 'Son ödeme günü') + '">';
    for (var g = 1; g <= 31; g++) h += '<button type="button" class="dgbtn press" data-gun="' + ad + ':' + g + '" role="radio" aria-pressed="' + (secili === g) + '" aria-checked="' + (secili === g) + '">' + g + '</button>';
    h += '<button type="button" class="dgbtn wide press" data-gun="' + ad + ':son" role="radio" aria-pressed="' + (secili === 'son') + '" aria-checked="' + (secili === 'son') + '">Ayın son günü</button></div>';
    return h;
  }
  function gunEtiket(g) { return g == null ? 'Seçin' : g === 'son' ? 'Ayın son günü' : String(g); }

  function kartFormuHTML() {
    var f = KF, e = f.hatalar || {};
    var renk = RENKLER.map(function (r) {
      return '<button type="button" class="p2-renk press" role="radio" aria-checked="' + (f.renk === r) + '" data-renk-sec="' + r + '" aria-label="' + RENK_AD[r] + '"><i data-renk="' + r + '"></i></button>';
    }).join('');
    var h = '<div class="lblh" style="margin-top:6px">Kartın adı</div><input class="field" data-f="ad" maxlength="30" autocomplete="off" placeholder="Örnek: Bonus" aria-label="Kartın adı" value="' + esc(f.ad) + '">' + ferr(e.ad) +
      '<div class="lblh">Banka (isteğe bağlı)</div><input class="field" data-f="banka" maxlength="30" autocomplete="off" placeholder="Örnek: Garanti" aria-label="Banka" value="' + esc(f.banka) + '">' +
      '<div class="lblh">Kartın son 4 hanesi (isteğe bağlı)</div><input class="field" data-f="son4" maxlength="4" inputmode="numeric" autocomplete="off" placeholder="Örnek: 1234" aria-label="Kartın son 4 hanesi" value="' + esc(f.son4) + '">' + ferr(e.son4) +
      '<div class="lblh">Limit (TL)</div><input class="field" data-f="limit" inputmode="decimal" autocomplete="off" placeholder="Örnek: 40.000" aria-label="Limit, TL" value="' + esc(f.limitMetni) + '">' + ferr(e.limit) +
      '<div class="lblh">Renk</div><div class="p2-renkler" role="radiogroup" aria-label="Kart rengi">' + renk + '</div>' +
      '<button type="button" class="linkrow press" data-ac="kesim" aria-expanded="' + !!f.acik.kesim + '" style="margin-top:12px"><span>Kesim günü: <b>' + gunEtiket(f.kesimGunu) + '</b></span>' + ik('chev', 20) + '</button>' +
      '<div class="fold' + (f.acik.kesim ? ' open' : '') + '" data-fold="kesim"><div>' + gunIzgara('kesim', f.kesimGunu) + '</div></div>' +
      '<button type="button" class="linkrow press" data-ac="son" aria-expanded="' + !!f.acik.son + '"><span>Son ödeme günü: <b>' + gunEtiket(f.sonOdemeGunu) + '</b></span>' + ik('chev', 20) + '</button>' +
      '<div class="fold' + (f.acik.son ? ' open' : '') + '" data-fold="son"><div>' + gunIzgara('son', f.sonOdemeGunu) + '</div></div>' + ferr(e.gun) +
      '<p class="cap" style="margin-top:8px">Kesim günü ekstrenin hazırlandığı gün, son ödeme günü ekstreyi en geç ödeyeceğiniz gündür.</p>';
    if (f.kartId) {
      h += '<button type="button" class="bigsec press" data-kdurum="1" style="margin-top:16px">' + (f.durum === 'kapali' ? 'Kartı yeniden kullanıma aç' : 'Kartı kapatıldı olarak işaretle') + '</button>' +
        '<button type="button" class="delbtn press" data-fsil="1">Kartı sil</button>';
    }
    return h;
  }
  function kartFormuOku() {
    var g = function (ad) { var el = GG.ui.$('[data-f="' + ad + '"]', KF.p.govde); return el ? el.value : ''; };
    KF.ad = g('ad'); KF.banka = g('banka'); KF.son4 = g('son4'); KF.limitMetni = g('limit');
  }
  function kartFormuKirli() {
    if (!KF) return false;
    kartFormuOku();
    return JSON.stringify([KF.ad, KF.banka, KF.son4, KF.limitMetni, KF.renk, KF.kesimGunu, KF.sonOdemeGunu]) !== KF.ilk;
  }
  function kartFormuCiz() { KF.p.govde.innerHTML = kartFormuHTML(); }

  function kartFormuAc(prm) {
    prm = prm || {};
    var m = model();
    var p = panelAl('kart', 'Yeni kart', 'Vazgeç', 'Kartı ekle');
    var kart = prm.kartId ? kartBul(m.durum, prm.kartId) : null;
    var cozum;
    var sonuc = new Promise(function (r) { cozum = r; });
    KF = {
      p: p, kartId: kart ? kart.id : null, yeniId: kart ? null : GG.sema.yeniId('kr'),
      ad: kart ? kart.ad : '', banka: kart ? kart.banka || '' : '', son4: kart ? kart.son4 || '' : '',
      limitMetni: kart ? GG.para.bicim(kart.limitK) : '', renk: kart ? kart.renk || 'gri' : 'gri',
      kesimGunu: kart ? kart.kesimGunu : null, sonOdemeGunu: kart ? kart.sonOdemeGunu : null, durum: kart ? kart.durum : 'aktif',
      acik: {}, hatalar: {}, cozum: cozum, bitti: false, bitince: typeof prm.bitti === 'function' ? prm.bitti : null
    };
    KF.ilk = JSON.stringify([KF.ad, KF.banka, KF.son4, KF.limitMetni, KF.renk, KF.kesimGunu, KF.sonOdemeGunu]);
    if (!p.kur) {
      p.kur = true;
      p.govde.addEventListener('click', kartFormuTik);
      p.altDugmeEl.addEventListener('click', kartFormuKaydet);
    }
    p.baslikEl.textContent = kart ? 'Kartı düzenle' : 'Yeni kart';
    p.altDugmeEl.textContent = kart ? 'Kaydet' : 'Kartı ekle';
    kartFormuCiz();
    GG.ui.panel.ac(p.kok, {
      odak: GG.ui.$('[data-f="ad"]', p.govde),
      koruma: function () {
        if (KF && !KF.bitti && kartFormuKirli()) {
          GG.ui.sor({ tur: 'eylem', baslik: 'Değişiklikler kaydedilmedi', dugmeler: [{ etiket: 'Kaydet', stil: 'varsayilan' }, { etiket: 'Kaydetmeden çık', stil: 'yikici' }, { etiket: 'Düzenlemeye devam', stil: 'iptal' }] })
            .then(function (i) { if (i === 0) kartFormuKaydet(); else if (i === 1) kartFormuBitir(null, true); });
          return true;
        }
        return false;
      },
      kapaninca: function () { if (KF && !KF.bitti) { KF.bitti = true; KF.cozum(null); if (KF.bitince) KF.bitince(null); } }
    });
    return sonuc;
  }
  function kartFormuBitir(id, kapat) {
    if (!KF || KF.bitti) return;
    var f = KF;
    f.bitti = true;
    if (kapat) panelKapat(true);
    f.cozum(id);
    if (f.bitince) f.bitince(id);
  }
  function kartFormuTik(e) {
    var b;
    if ((b = e.target.closest('[data-ac]'))) {
      kartFormuOku();
      var a = b.getAttribute('data-ac'); KF.acik[a] = !KF.acik[a]; kartFormuCiz(); return;
    }
    if ((b = e.target.closest('[data-gun]'))) {
      kartFormuOku(); GG.ui.titret();
      var v = b.getAttribute('data-gun').split(':');
      var g = v[1] === 'son' ? 'son' : parseInt(v[1], 10);
      if (v[0] === 'kesim') KF.kesimGunu = g; else KF.sonOdemeGunu = g;
      KF.acik[v[0]] = false;
      if (v[0] === 'kesim' && KF.sonOdemeGunu == null) KF.acik.son = true;
      kartFormuCiz(); return;
    }
    if ((b = e.target.closest('[data-renk-sec]'))) {
      kartFormuOku(); GG.ui.titret(); KF.renk = b.getAttribute('data-renk-sec'); kartFormuCiz(); return;
    }
    if (e.target.closest('[data-kdurum]')) {
      var id = KF.kartId, yeni = KF.durum === 'kapali' ? 'aktif' : 'kapali';
      kartFormuBitir(id, true);
      calistir(function (ham, o) { return GG.islemler.kartDurum(ham, id, yeni, o); });
      return;
    }
    if (e.target.closest('[data-fsil]')) { var kid = KF.kartId; kartSil(kid); }
  }
  function kartFormuKaydet() {
    if (!KF || KF.bitti || KF.kayitta) return;
    kartFormuOku();
    var m = model(), h = {};
    var lim = tutarOku(KF.limitMetni);
    if (lim.hata) h.limit = lim.hata;
    var son4 = String(KF.son4 || '').trim();
    if (son4 && !/^\d{4}$/.test(son4)) h.son4 = 'Son 4 hane yalnız 4 rakam olabilir.';
    var girdi = { ad: String(KF.ad || '').trim(), banka: String(KF.banka || '').trim(), son4: son4, renk: KF.renk,
      limitK: lim.k != null ? lim.k : null, kesimGunu: KF.kesimGunu, sonOdemeGunu: KF.sonOdemeGunu };
    var hatalar = GG.dogrula.kart({ id: KF.kartId || undefined, ad: girdi.ad, limitK: girdi.limitK, kesimGunu: girdi.kesimGunu, sonOdemeGunu: girdi.sonOdemeGunu }, m.durum) || [];
    hatalar.forEach(function (x) { if (!h[x.alan]) h[x.alan] = x.mesaj; });
    KF.hatalar = h;
    if (Object.keys(h).length) {
      kartFormuCiz();
      var ilk = GG.ui.$('.ferr', KF.p.govde); if (ilk) ilk.scrollIntoView({ block: 'center', behavior: az() ? 'auto' : 'smooth' });
      return;
    }
    KF.kayitta = true;
    var duz = KF.kartId, id = duz || KF.yeniId;
    calistir(function (ham, o) { return duz ? GG.islemler.kartDuzenle(ham, id, girdi, o) : GG.islemler.kartEkle(ham, girdi, id, o); }).then(function (s) {
      if (KF) KF.kayitta = false;
      if (s && s.gecersiz) { KF.hatalar = { ad: s.mesaj }; kartFormuCiz(); return; }
      if (!s) return;
      S.aktif = id;
      kartFormuBitir(id, true);
      if (S.kok) bekle(300).then(function () { karuseleKaydir(id); });
    });
  }

  /* ================================================================ EKSTRE AYRINTISI */
  var EK = null;
  function ekstreAc(prm) {
    var m = model();
    var kart = kartBul(m.durum, prm.kartId); if (!kart) return;
    var p = panelAl('ekstre', 'Ekstre', 'Kapat');
    if (!p.kur) {
      p.kur = true;
      p.govde.addEventListener('click', ekstreTik);
      p.govde.addEventListener('input', function (e) { if (e.target.matches('[data-f]')) { EK.deger[e.target.getAttribute('data-f')] = e.target.value; ekstreOnizle(); } });
      p.altDugmeEl.addEventListener('click', ekstreOnayla);
    }
    EK = { p: p, kartId: kart.id, ay: prm.ay, gorunum: 'ana', deger: {}, hata: '', planId: null, sayi: 3 };
    ekstreCiz();
    GG.ui.panel.ac(p.kok, { yenile: function () { if (EK && EK.gorunum === 'ana') ekstreCiz(); } });
  }
  /* H-Ş10: ödeme/eşitleme kesim gününün ertesinden; taksitlendirme son ödeme gününe kadar. null = açık */
  function kapi(kart, ay, bugun, tur) {
    try { return GG.kart.islemKapisi ? GG.kart.islemKapisi(kart, ay, bugun, tur) : null; } catch (e) { return null; }
  }
  function ekstreVerisi() {
    var m = model(), kart = kartBul(m.durum, EK.kartId);
    if (!kart) return null;
    var liste = GG.kart.ekstreHesaplari(m.durum, kart.id, m.bugun) || [];
    var e = GG.kart.ekstreHesabi(m.durum, kart.id, EK.ay, m.bugun);
    return { m: m, kart: kart, liste: liste, e: e, oge: ekstreOgesi(m.durum, kart.id, EK.ay) };
  }
  function kalemAlt(k) {
    if (k.tur === 'tekCekim') return 'Tek çekim';
    if (k.tur === 'taksit') return k.sira != null ? k.sira + '/' + k.toplam + ' taksit' : 'Taksit';
    if (k.tur === 'iadeAlacak') return 'İade';
    if (k.tur === 'erkenKapama') return 'Erken kapama';
    if (k.tur === 'duzeltme') return 'Düzeltme';
    if (k.tur === 'bankaFarki') return 'Bankayla eşitleme';
    return '';
  }
  function ekstreCiz() {
    var v = ekstreVerisi();
    if (!v) { panelKapat(true); return; }
    var m = v.m, kart = v.kart, e = v.e, p = EK.p;
    p.baslikEl.textContent = kart.ad + ' · ' + ekAdi(kart, EK.ay, m.bugun);
    var h = '';
    if (EK.gorunum !== 'ana') {
      h += '<button type="button" class="txtbtn press backb" data-v="ana">' + geriOk() + ' Geri</button>';
      h += ekstreAltGorunum(v);
      p.govde.innerHTML = h;
      p.alt.hidden = false;
      ekstreOnizle();
      return;
    }
    p.alt.hidden = true;
    /* ay gezinme */
    var i = -1;
    for (var j = 0; j < v.liste.length; j++) if (v.liste[j].ay === EK.ay) i = j;
    var onceki = null, sonraki = null;
    for (j = v.liste.length - 1; j >= 0; j--) if (v.liste[j].ay < EK.ay) { onceki = v.liste[j].ay; break; }
    for (j = 0; j < v.liste.length; j++) if (v.liste[j].ay > EK.ay) { sonraki = v.liste[j].ay; break; }
    h += '<div class="calnav"><b>' + esc(ekAdi(kart, EK.ay, m.bugun)) + '</b><div class="nv">' +
      '<button type="button" class="press" data-git="' + esc(onceki || '') + '" aria-label="Önceki ekstre"' + (onceki ? '' : ' disabled') + '>‹</button>' +
      '<button type="button" class="press" data-git="' + esc(sonraki || '') + '" aria-label="Sonraki ekstre"' + (sonraki ? '' : ' disabled') + '>›</button></div></div>';
    if (!e) {
      h += '<div class="det-top"><div class="det-amt num">' + tl(0) + '</div><div class="sec">' + esc(kesilirMetni(GG.kart.kesimTarihi(kart, EK.ay))) + '</div></div>' +
        '<div class="group"><div class="empty">Bu ekstrede kayıt yok.</div></div>';
      p.govde.innerHTML = h; return;
    }
    var ust, alt;
    if (e.durum === 'gelecek') { ust = tl(e.borcK); alt = 'Şu ana kadar · ' + kesilirMetni(e.kesimTarihi); }
    else if (e.durum === 'kesildi' && e.odenenK > 0) { ust = tl(e.kalanK); alt = 'Ödendi: ' + tl(e.odenenK) + ' · Kalan ' + tl(e.kalanK) + (e.gecikti ? ' · ' + GG.tarih.gunMetni(e.sonOdemeTarihi, m.bugun) : ''); }
    else if (e.durum === 'kesildi') { ust = tl(e.kalanK); alt = 'Son ödeme ' + kisa(e.sonOdemeTarihi, m) + ' · ' + GG.tarih.gunMetni(e.sonOdemeTarihi, m.bugun); }
    else if (e.durum === 'odendi') { ust = tl(e.odenenK); alt = 'Ödendi' + (e.odeme ? ' · ' + kisa(e.odeme.tarih, m) : ''); }
    else if (e.durum === 'kismi') { ust = tl(e.odenenK); alt = 'Bir kısmı ödendi' + (e.odeme ? ' · ' + kisa(e.odeme.tarih, m) : ''); }
    else { ust = tl(e.borcK); alt = 'Alacak, sonraki ekstreye geçti'; }
    h += '<div class="det-top"><div class="det-amt num' + (e.gecikti ? ' neg' : '') + '">' + ust + '</div><div class="sec">' + esc(alt) + '</div></div>';
    h += '<div class="group">' +
      '<div class="kv"><span>Ekstre tutarı</span><b>' + tl(e.borcK) + '</b></div>' +
      (e.odeme ? '<div class="kv"><span>Ödenen</span><b>' + tl(e.odenenK) + '</b></div>' : '') +
      (e.odeme && e.odeme.parcalar && e.odeme.parcalar.length > 1 ? e.odeme.parcalar.map(function (pc, i) {
        return '<div class="kv" data-key="pc' + i + '"><span>Ödeme · ' + esc(kisa(pc.tarih, m)) + '</span><b>' + tl(pc.tutarK) + '</b></div>';
      }).join('') : '') +
      (e.kapandi && e.devredenK ? '<div class="kv"><span>' + (e.devredenK < 0 ? 'Sonraki ekstreye geçen alacak' : 'Sonraki ekstreye geçen') + '</span><b>' + tl(e.devredenK, { isaret: 'yok' }) + '</b></div>' : '') +
      '<div class="kv"><span>Son ödeme</span><b>' + esc(kisa(e.sonOdemeTarihi, m)) + '</b></div></div>';
    if (e.durum === 'kismi') h += '<p class="note">Kalan borca faiz işler. Yeni ekstreniz gelince tutarı bankayla eşitleyin.</p>';
    var kOde = kapi(kart, e.ay, m.bugun, 'odeme'), kTak = kapi(kart, e.ay, m.bugun, 'taksitlendirme');
    if (e.durum !== 'gelecek' && kOde) h += '<p class="cap" style="margin-top:12px;text-align:center">' + esc(kOde.mesaj || 'Bu ekstre yarın kesinleşir.') + '</p>';
    if (e.durum === 'kesildi' && !kOde) {
      h += '<button type="button" class="btn press" data-ode="tamami" style="margin-top:14px">' + (e.odenenK > 0 ? 'Kalanı öde' : 'Tamamı ödendi') + '</button>' +
        '<button type="button" class="bigsec press" data-v="kismi">Bir kısmı ödendi</button>';
    }
    if (e.odeme) h += '<button type="button" class="bigsec press" data-odemesil="1">' + (e.odeme.parcalar && e.odeme.parcalar.length > 1 ? 'Son ödemeyi kaldır' : 'Ödenmedi yap') + '</button>';
    if (e.durum !== 'gelecek' && !kOde) {
      h += v.oge && v.oge.bankaTutariK != null
        ? '<button type="button" class="bigsec press" data-esitsil="1">Bankayla eşitlemeyi kaldır</button>'
        : '<button type="button" class="bigsec press" data-v="esitle">Bankadaki tutarla eşitle</button>';
    }
    if (e.durum === 'kesildi' && !kTak && !(v.oge && v.oge.taksitlendirme)) h += '<button type="button" class="bigsec press" data-v="taksitlendir">Ekstremi taksitlendirdim</button>';
    h += '<div class="lblh">Ekstredekiler</div>';
    h += e.kalemler.length ? '<ul class="group">' + e.kalemler.map(function (k, i) {
      var katId = k.dagilim && k.dagilim[0] ? k.dagilim[0].kategoriId : 'kartBorcu';
      /* kayıt satırı → kayıt ayrıntısı; taksit, iade alacağı ve erken kapama → taksit planı */
      var hedef = !k.kaynakId ? '' : (k.tur === 'tekCekim' || k.tur === 'duzeltme') ? ' data-ackayit="' + esc(k.kaynakId) + '"'
        : (k.tur === 'taksit' || k.tur === 'iadeAlacak' || k.tur === 'erkenKapama') ? ' data-acplan="' + esc(k.kaynakId) + '"' : '';
      var ic = '<div class="row-main">' + GG.ui.rozet(kategori(m.durum, katId)) +
        '<div class="rt"><b>' + esc(k.ad) + '</b>' + (kalemAlt(k) ? '<small>' + esc(kalemAlt(k)) + '</small>' : '') + '</div>' +
        '<span class="amt' + (k.tutarK < 0 ? ' pos' : '') + '">' + tl(k.tutarK) + '</span>' + (hedef ? '<span class="chev" style="color:var(--tx2)">' + ik('chev', 18) + '</span>' : '') + '</div>';
      return '<li class="row" data-key="' + esc(k.tur + ':' + (k.kaynakId || '') + ':' + i) + '">' +
        (hedef ? '<button type="button" class="rowbtn press"' + hedef + ' aria-label="' + esc(k.ad) + ', ' + tl(k.tutarK) + ', ayrıntı">' + ic + '</button>' : ic) + '</li>';
    }).join('') + '</ul>' : '<div class="group"><div class="empty">Bu ekstrede kayıt yok.</div></div>';
    p.govde.innerHTML = h;
  }
  function ekstreAltGorunum(v) {
    var e = v.e, d = EK.deger;
    if (EK.gorunum === 'kismi') {
      EK.p.altDugmeEl.textContent = 'Ödemeyi kaydet';
      return '<div class="h2" style="margin:0 0 6px">Bir kısmı ödendi</div><div class="cap">Ödediğiniz tutar (TL)</div>' +
        '<input class="field" data-f="tutar" inputmode="decimal" autocomplete="off" placeholder="Örnek: 1.500" aria-label="Ödediğiniz tutar" value="' + esc(d.tutar || '') + '">' +
        '<div class="prev" data-onizleme aria-live="polite"></div>';
    }
    if (EK.gorunum === 'esitle') {
      EK.p.altDugmeEl.textContent = 'Eşitle';
      return '<div class="h2" style="margin:0 0 6px">Bankadaki tutarla eşitle</div><div class="cap">Bankanın ekstrede yazdığı tutar (TL)</div>' +
        '<input class="field" data-f="tutar" inputmode="decimal" autocomplete="off" aria-label="Bankadaki ekstre tutarı" value="' + esc(d.tutar != null ? d.tutar : (e ? GG.para.bicim(e.borcK) : '')) + '">' +
        '<p class="cap" style="margin-top:6px">Bankada alacaklıysanız başına eksi yazın. Örnek: -500</p>' +
        '<div class="prev" data-onizleme aria-live="polite"></div>';
    }
    EK.p.altDugmeEl.textContent = 'Taksitlendirmeyi kaydet';
    return '<div class="h2" style="margin:0 0 6px">Ekstremi taksitlendirdim</div><div class="cap">Taksitlendirilen tutar (TL)</div>' +
      '<input class="field" data-f="tutar" inputmode="decimal" autocomplete="off" aria-label="Taksitlendirilen tutar" value="' + esc(d.tutar != null ? d.tutar : (e ? GG.para.bicim(e.kalanK) : '')) + '">' +
      '<div class="steprow"><span>Taksit sayısı</span>' + stepper('n', EK.sayi, 'Taksit sayısını') + '</div>' +
      '<div class="cap" style="margin-top:12px">Bankanın söylediği aylık taksit (TL)</div>' +
      '<input class="field" data-f="aylik" inputmode="decimal" autocomplete="off" placeholder="Örnek: 1.050" aria-label="Aylık taksit tutarı" value="' + esc(d.aylik || '') + '">' +
      '<div class="prev" data-onizleme aria-live="polite"></div>';
  }
  function ekstreTaksitGirdisi(v, tutarK, aylikK) {
    /* H-Ş2: ilk taksit, taksitlendirilen ekstrenin ayı + 1; islemTarihi yalnız kayıt tarihidir */
    return { id: EK.planId, kartId: v.kart.id, tur: 'ekstreTaksit', ad: ekAdi(v.kart, EK.ay, v.m.bugun) + ' taksiti', kategoriId: 'kartBorcu',
      islemTarihi: v.m.bugun, ekstreAyi: EK.ay, anaparaK: tutarK, taksitSayisi: EK.sayi, kampanyaEkTaksit: 0, ertelemeAy: 0, ilkEkstre: GG.tarih.ayEkle(EK.ay, 1), faizli: true,
      aylikK: aylikK, toplamK: null, elleTutarlar: null, farkFaiz: false, baslamis: null, not: '', etiketIdleri: [] };
  }
  /* önizleme + doğrulama: { tamam, html } */
  function ekstreDenetle() {
    var v = ekstreVerisi(); if (!v || !v.e) return { tamam: false, html: '' };
    var t = tutarOku(EK.deger.tutar != null ? EK.deger.tutar : (GG.ui.$('[data-f="tutar"]', EK.p.govde) || {}).value, EK.gorunum === 'esitle' ? { isaretli: true } : null);
    if (EK.gorunum === 'kismi') {
      if (t.hata) return { tamam: false, html: '<span class="neg">' + esc(t.hata) + '</span>' };
      if (t.bos || t.k < 1) return { tamam: false, bos: !!t.bos, html: '<span>Ekstre borcu ' + tl(v.e.kalanK) + '</span>', hata: mesaj('E14') };
      return { tamam: true, k: t.k, html: '<span>Ekstre borcu ' + tl(v.e.kalanK) + '. Kalan ya da fazla ödenen kısım sonraki ekstreye geçer.</span>' };
    }
    if (EK.gorunum === 'esitle') {
      if (t.hata) return { tamam: false, html: '<span class="neg">' + esc(t.hata) + '</span>' };
      if (t.bos) return { tamam: false, bos: true, html: '', hata: mesaj('E14') };
      if (t.k < 0) return { tamam: true, k: t.k, html: '<span>Ekstre ' + tl(t.k) + ' alacak olur. Alacak sonraki ekstreye geçer.</span>' };
      return { tamam: true, k: t.k, html: '<span>Ekstre tutarı ' + tl(t.k) + ' olur. Aradaki fark "Faiz ve masraf" olarak yazılır.</span>' };
    }
    var a = tutarOku(EK.deger.aylik != null ? EK.deger.aylik : '');
    if (t.hata) return { tamam: false, html: '<span class="neg">' + esc(t.hata) + '</span>' };
    if (a.hata) return { tamam: false, html: '<span class="neg">' + esc(a.hata) + '</span>' };
    if (t.bos || t.k < 1) return { tamam: false, bos: true, html: '', hata: mesaj('E14') };
    if (a.bos || a.k < 1) return { tamam: false, bos: true, html: '<span>' + esc(mesaj('E26')) + '</span>', hata: mesaj('E26') };
    if (!EK.planId) EK.planId = GG.sema.yeniId('tk');
    var on = GG.taksit.onizleme(ekstreTaksitGirdisi(v, t.k, a.k), v.kart, ortamYap(v.m));
    if (on.hata) return { tamam: false, html: '<span class="neg">' + esc(on.hata.mesaj || hataMetni({ hataKodu: on.hata.kod })) + '</span>' };
    return { tamam: true, k: t.k, aylikK: a.k, html: '<b>' + esc(on.ana) + '</b>' + (on.ekler || []).map(function (x) { return '<span>' + esc(x) + '</span>'; }).join('') };
  }
  function ekstreOnizle() {
    var el = GG.ui.$('[data-onizleme]', EK.p.govde); if (!el) return;
    var d = ekstreDenetle();
    el.innerHTML = d.html || '';
  }
  function ekstreTik(e) {
    var b = e.target.closest('button'); if (!b || b.disabled) return;
    if (b.hasAttribute('data-ackayit')) { GG.ui.titret(); GG.ekran.eylem('kayit', 'ayrinti', { kaynak: 'kayit', id: b.getAttribute('data-ackayit') }); return; }
    if (b.hasAttribute('data-acplan')) { GG.ui.titret(); taksitIslemleriAc({ planId: b.getAttribute('data-acplan'), gorunum: 'plan' }); return; }
    if (b.hasAttribute('data-git')) { var a = b.getAttribute('data-git'); if (a) { EK.ay = a; ekstreCiz(); } return; }
    if (b.hasAttribute('data-v')) {
      GG.ui.titret(); EK.gorunum = b.getAttribute('data-v'); EK.deger = {}; EK.planId = null; EK.sayi = 3; ekstreCiz();
      var f = GG.ui.$('[data-f]', EK.p.govde); if (f) f.focus({ preventScroll: true });
      return;
    }
    if (b.hasAttribute('data-st')) {
      var y = b.getAttribute('data-st') === 'n+' ? 1 : -1;
      EK.sayi = Math.max(2, Math.min(36, EK.sayi + y));
      var sv = GG.ui.$('[data-stv="n"]', EK.p.govde); if (sv) sv.textContent = EK.sayi;
      ekstreOnizle(); return;
    }
    var kid = EK.kartId, ay = EK.ay;
    if (b.hasAttribute('data-ode')) {
      GG.ui.titret();
      calistir(function (ham, o) { return GG.islemler.ekstreOde(ham, kid, ay, { tur: 'tamami' }, o); }).then(ekstreSonuc);
      return;
    }
    if (b.hasAttribute('data-odemesil')) {
      calistir(function (ham, o) { return GG.islemler.ekstreOdemeSil(ham, kid, ay, o); }).then(ekstreSonuc);
      return;
    }
    if (b.hasAttribute('data-esitsil')) {
      calistir(function (ham, o) { return GG.islemler.ekstreBankaEsitle(ham, kid, ay, null, o); }).then(ekstreSonuc);
    }
  }
  function ekstreSonuc(s) {
    if (s && s.gecersiz) { EK.hata = s.mesaj; var el = GG.ui.$('[data-onizleme]', EK.p.govde); if (el) el.innerHTML = '<span class="neg">' + esc(s.mesaj) + '</span>'; else GG.ui.sor({ tur: 'uyari', baslik: 'Yapılamadı', mesaj: s.mesaj, dugmeler: [{ etiket: 'Tamam', stil: 'iptal' }] }); return; }
    if (!s) return;
    if (EK) { EK.gorunum = 'ana'; EK.deger = {}; }
    panelKapat(true);
  }
  function ekstreOnayla() {
    if (!EK || EK.gorunum === 'ana' || EK.kayitta) return;
    var d = ekstreDenetle();
    if (!d.tamam) {
      var el = GG.ui.$('[data-onizleme]', EK.p.govde);
      if (el) el.innerHTML = (d.html && !d.bos ? d.html : '') + (d.hata ? '<span class="neg">' + esc(d.hata) + '</span>' : '');
      return;
    }
    var kid = EK.kartId, ay = EK.ay, g = EK.gorunum, k = d.k;
    var uretici;
    if (g === 'kismi') uretici = function (ham, o) { return GG.islemler.ekstreOde(ham, kid, ay, { tur: 'kismi', tutarK: k }, o); };
    else if (g === 'esitle') uretici = function (ham, o) { return GG.islemler.ekstreBankaEsitle(ham, kid, ay, k, o); };
    else {
      var pid = EK.planId, sayi = EK.sayi, aylik = d.aylikK;
      uretici = function (ham, o) { return GG.islemler.ekstreTaksitlendir(ham, kid, ay, { tutarK: k, aylikK: aylik, taksitSayisi: sayi, ekstreAyi: ay }, pid, o); };
    }
    EK.kayitta = true;
    calistir(uretici).then(function (s) { if (EK) EK.kayitta = false; ekstreSonuc(s); });
  }

  /* ================================================================ TAKSİT İŞLEMLERİ */
  var TI = null;
  function taksitIslemleriAc(prm) {
    var m = model(), plan = planBul(m.durum, prm.planId); if (!plan) return;
    var p = panelAl('taksit', 'Taksit', 'Kapat', 'Onayla');
    if (!p.kur) {
      p.kur = true;
      p.govde.addEventListener('click', taksitTik);
      p.govde.addEventListener('input', function (e) { if (e.target.matches('[data-f]')) { TI.deger = e.target.value; taksitOnizle(); } });
      p.altDugmeEl.addEventListener('click', taksitOnayla);
    }
    TI = { p: p, planId: plan.id, gorunum: prm.gorunum || 'menu', deger: '', sayi: plan.taksitSayisi, ayAdet: 1, taksitTaksit: false, sira: null };
    taksitCiz();
    GG.ui.panel.ac(p.kok, { yenile: function () { if (TI && (TI.gorunum === 'menu' || TI.gorunum === 'plan' || TI.gorunum === 'duzelt')) taksitCiz(); } });
  }
  function taksitVerisi() {
    var m = model(), plan = planBul(m.durum, TI.planId); if (!plan) return null;
    var kart = kartBul(m.durum, plan.kartId); if (!kart) return null;
    var bul = function (ay) { return GG.kart.ekstreHesabi(m.durum, kart.id, ay, m.bugun); };
    /* H-Ş13/H-Ş19: sabit ekstre ve öncesi kilitli; tam kural için ekstre hesapları verilir */
    var eks = GG.kart.ekstreHesaplari(m.durum, kart.id, m.bugun);
    var oz = GG.taksit.ozet(plan, kart, bul, m.bugun, eks);
    var acik = GG.taksit.acikSatirlar(plan, kart, m.bugun, eks);
    var kilitli = GG.taksit.kilitliSatirlar(plan, kart, m.bugun, eks);
    var gecerli = GG.taksit.gecerliIslemler ? GG.taksit.gecerliIslemler(plan, kart, m.bugun, eks) : null;
    return { m: m, plan: plan, kart: kart, oz: oz, acik: acik, kilitli: kilitli, eks: eks, gecerli: gecerli };
  }
  var DUR = { odendi: 'Ödendi', ekstrede: 'Ekstrede', bekliyor: 'Bekliyor', iptal: 'İptal' };
  function taksitIslemi(v) {
    var g = TI.gorunum;
    if (g === 'iade') return { tur: 'tamIade', taksitTaksit: !!TI.taksitTaksit };
    if (g === 'kismi' || g === 'erken') {
      var t = tutarOku(TI.deger);
      if (t.hata) return { hata: t.hata };
      if (t.bos) return { bos: true };
      return g === 'kismi' ? { tur: 'kismiIade', iadeK: t.k } : { tur: 'erkenKapat', kapamaK: t.k };
    }
    if (g === 'sayi') return { tur: 'sayiDegistir', yeniSayi: TI.sayi, yeniAylikK: null };
    if (g === 'ertele') return { tur: 'ertele', ayAdet: TI.ayAdet };
    if (g === 'satir') {
      var s = tutarOku(TI.deger);
      if (s.hata) return { hata: s.hata };
      if (s.bos) return { bos: true };
      return { tur: 'satirDuzelt', sira: TI.sira, tutarK: s.k, farkFaiz: false };
    }
    return null;
  }
  /* önizleme metni çekirdekten (GG.taksit.islemOnizleme) */
  function taksitDenetle() {
    var v = taksitVerisi(); if (!v) return { tamam: false, html: '' };
    var isl = taksitIslemi(v);
    if (!isl) return { tamam: false, html: '' };
    if (isl.hata) return { tamam: false, html: '<span class="neg">' + esc(isl.hata) + '</span>' };
    if (isl.bos) {
      var ip = TI.gorunum === 'kismi' ? 'İade tutarını yazın.' : 'Tutarı yazın.';
      return { tamam: false, bos: true, html: '<span>' + ip + '</span>', hata: mesaj('E14') };
    }
    var hatalar = GG.dogrula.taksitIslemi(isl, v.plan, v.kart, v.m.bugun, v.eks) || [];
    if (hatalar.length) return { tamam: false, html: '<span class="neg">' + esc(hatalar[0].mesaj) + '</span>' };
    var on = GG.taksit.islemOnizleme(v.plan, v.kart, isl, ortamYap(v.m), v.eks);
    if (on.hata) return { tamam: false, html: '<span class="neg">' + esc(on.hata.mesaj || hataMetni({ hataKodu: on.hata.kod, ek: on.hata.ek })) + '</span>' };
    return { tamam: true, islem: isl, html: '<b>Önce</b><span>' + esc(on.once) + '</span><b>Sonra</b><span>' + esc(on.sonra) + '</span>' + (on.notlar || []).map(function (x) { return '<span>' + esc(x) + '</span>'; }).join('') };
  }
  function taksitOnizle() {
    var el = GG.ui.$('[data-onizleme]', TI.p.govde); if (!el) return;
    el.innerHTML = taksitDenetle().html || '';
  }
  function taksitCiz() {
    var v = taksitVerisi();
    if (!v) { panelKapat(true); TI = null; return; }
    var p = TI.p, oz = v.oz, plan = v.plan, g = TI.gorunum;
    p.baslikEl.textContent = plan.ad;
    var h = '';
    if (g !== 'menu') h += '<button type="button" class="txtbtn press backb" data-v="' + (g === 'satir' ? 'duzelt' : 'menu') + '">' + geriOk() + ' Geri</button>';
    p.alt.hidden = true;
    var devam = plan.durum === 'devam';
    if (g === 'menu') {
      var acikN = v.acik.length, kilitN = v.kilitli.length, sEtki = silmeEtkisi(v);
      /* H-Ş20: menü çekirdeğin geçerli işlemlerinden; yoksa banka borcu planlarında iadeler yerel olarak gizlenir */
      var ISL = { iade: 'tamIade', kismi: 'kismiIade', erken: 'erkenKapat', sayi: 'sayiDegistir', ertele: 'ertele', duzelt: 'satirDuzelt' };
      var bankaBorcu = plan.tur === 'ekstreTaksit' || plan.tur === 'nakitAvans';
      var satir = function (vv, icn, col, tt, sub, dis) {
        if (ISL[vv]) {
          if (v.gecerli) dis = v.gecerli.indexOf(ISL[vv]) < 0;
          else if (bankaBorcu && (vv === 'iade' || vv === 'kismi')) dis = true;
        }
        if (dis && vv !== 'sil') return '';
        return '<button type="button" class="act-row press" data-v="' + vv + '"' + (dis ? ' disabled' : '') + '><span class="ic" style="--c:' + col + '">' + ik(icn, 22) + '</span><span class="rt"><b>' + tt + '</b><small>' + sub + '</small></span><span class="chev">' + ik('chev', 18) + '</span></button>';
      };
      /* H-Ş3: kısmi iade, toplam iade alışveriş tutarını aşmadıkça açık taksit kalmasa da girilebilir */
      var kismiOlur = devam && GG.taksit.maksIadeK(plan) > 0;
      var durMetni = plan.durum === 'iade' ? 'Bu alışveriş iade edildi' : plan.durum === 'kapandi' ? 'Bu taksit erken kapatıldı' : plan.durum === 'durduruldu' ? 'Ödenmemiş taksitler silindi' : '';
      h += '<p class="sec" style="margin:2px 0 12px">' + (durMetni ? esc(durMetni) : oz.odenenSayi + '/' + oz.toplamSayi + ' taksit') + ' · kalan ' + tl(oz.kalanK) + (oz.faizToplamK ? ' · faiz ve masraf ' + tl(oz.faizToplamK) : '') + '</p><div class="group">' +
        satir('plan', 'cal', '#0A84FF', 'Taksit planı', 'Ay ay tutar ve durum', false) +
        satir('iade', 'up', '#FF9F0A', 'İade edildi', durMetni || 'Bütün açık taksitler silinir', !devam || (!acikN && !kilitN)) +
        satir('kismi', 'pct', '#BF5AF2', 'Bir kısmı iade edildi', 'Kalan açık taksitler yeniden hesaplanır', !kismiOlur) +
        satir('erken', 'bank', '#30D158', 'Erken kapat', 'Kalanı sonraki ekstreye yazar', !devam || !acikN) +
        satir('sayi', 'swap', '#64D2FF', 'Taksit sayısını değiştir', 'Kalanı yeni sayıya böler', !devam || !acikN) +
        satir('ertele', 'hist', '#5E5CE6', 'Kalanları ileri al', 'Açık taksitler 1, 2 ya da 3 ay kayar', !devam || !acikN) +
        satir('duzelt', 'edit', '#8E8E93', 'Taksitleri düzelt', 'Tek bir taksitin tutarını değiştirir', !devam) +
        satir('adduz', 'tag', '#8E8E93', 'Adı ve kategoriyi düzenle', 'Bütün taksitlere uygulanır', false) +
        (sEtki && (sEtki.neden === 'planBekliyor' || sEtki.neden === 'taksitlendirmeBasladi' || sEtki.neden === 'nakitAvansBasladi')
          ? '<p class="cap" style="padding:12px 16px">' + esc(sEtki.mesaj || '') + '</p>'
          : acikN || !GG.islemler.taksitArsivle
          ? satir('sil', 'trash', '#FF453A', 'Taksit planını sil', kilitN ? 'Ödenmemiş taksitler silinir' : 'Kayıt silinir, 30 gün saklanır', false)
          : satir('sil', 'trash', '#8E8E93', 'Listeden kaldır', plan.arsiv ? 'Bu plan listeden kaldırıldı' : 'Ödemeler değişmez', plan.arsiv === true)) + '</div>';
    } else if (g === 'plan' || g === 'duzelt') {
      if (g === 'duzelt') h += '<div class="h2" style="margin:0 0 6px">Taksitleri düzelt</div><p class="cap" style="margin-bottom:10px">Değiştirmek istediğiniz taksite dokunun.</p>';
      h += '<div class="group">';
      if (plan.baslangicSirasi > 1) h += '<div class="row"><div class="row-main"><div class="rt"><b>Önceki ' + (plan.baslangicSirasi - 1) + ' taksit</b><small>Ödendi</small></div></div></div>';
      oz.satirlar.forEach(function (s) {
        var ad = ekAdi(v.kart, s.ekstre, v.m.bugun);
        var ic = '<div class="rt"><b>' + esc(ad) + '</b><small>' + DUR[s.durum] + (s.faizK ? ' · faiz ve masraf ' + tl(s.faizK) : '') + (g === 'duzelt' && s.kilitli && s.durum !== 'iptal' ? ' · ekstreye girdi' : '') + '</small></div><span class="amt">' + tl(s.tutarK) + '</span>';
        if (g === 'duzelt' && s.durum !== 'iptal') {
          h += '<button type="button" class="row rowbtn press" data-sira="' + s.sira + '" data-kilit="' + (s.kilitli ? 1 : 0) + '" aria-label="' + esc(ad) + ' taksiti, ' + tl(s.tutarK) + '"><div class="row-main">' + ic + (s.kilitli ? '' : '<span class="chev" style="color:var(--tx2)">' + ik('chev', 18) + '</span>') + '</div></button>';
        } else {
          h += '<div class="row" data-key="' + s.sira + '"><div class="row-main">' + ic + '</div></div>';
        }
      });
      (oz.ekKalemler || []).forEach(function (k) {
        h += '<div class="row"><div class="row-main"><div class="rt"><b>' + (k.tur === 'iadeAlacak' ? 'İade alacağı' : 'Erken kapama') + '</b><small>' + esc(ekAdi(v.kart, k.ekstre, v.m.bugun)) + '</small></div><span class="amt' + (k.tutarK < 0 ? ' pos' : '') + '">' + tl(k.tutarK) + '</span></div></div>';
      });
      h += '</div>';
    } else {
      var ttl = { iade: 'İade edildi', kismi: 'Bir kısmı iade edildi', erken: 'Erken kapat', sayi: 'Taksit sayısını değiştir', ertele: 'Kalanları ileri al', satir: 'Taksiti düzelt' }[g];
      h += '<div class="h2" style="margin:0 0 6px">' + ttl + '</div>';
      if (g === 'iade' && v.kilitli.length) {
        h += '<button type="button" class="swrow press" role="switch" aria-checked="' + !!TI.taksitTaksit + '" data-sw="tt"><span>Bankam iadeyi taksit taksit yapıyor</span><span class="sw2"><i></i></span></button>';
      }
      if (g === 'kismi') h += '<div class="cap">İade tutarı (TL)</div><input class="field" data-f="tutar" inputmode="decimal" placeholder="Örnek: 500" autocomplete="off" aria-label="İade tutarı" value="' + esc(TI.deger) + '">';
      if (g === 'erken') h += '<div class="cap">Bankanın söylediği tutar farklıysa değiştirin (TL)</div><input class="field" data-f="tutar" inputmode="decimal" autocomplete="off" placeholder="Bankanın söylediği kapama tutarı" aria-label="Kapatma tutarı" value="' + esc(TI.deger) + '">';
      if (g === 'satir') {
        var ss = null; oz.satirlar.forEach(function (x) { if (x.sira === TI.sira) ss = x; });
        h += '<div class="cap">' + esc(ss ? ekAdi(v.kart, ss.ekstre, v.m.bugun) + ', taksitin bankadaki tutarı (TL)' : 'Tutar (TL)') + '</div><input class="field" data-f="tutar" inputmode="decimal" autocomplete="off" aria-label="Taksit tutarı" value="' + esc(TI.deger) + '">';
      }
      if (g === 'sayi') h += '<div class="steprow"><span>Yeni toplam taksit</span>' + stepper('n', TI.sayi, 'Taksit sayısını') + '</div>';
      if (g === 'ertele') {
        h += '<div class="chips" role="radiogroup" aria-label="Kaç ay ileri" style="margin-top:6px">' + [1, 2, 3].map(function (n) {
          return '<button type="button" class="tchip press" role="radio" aria-checked="' + (TI.ayAdet === n) + '" data-ay="' + n + '">' + n + ' ay</button>';
        }).join('') + '</div>';
      }
      h += '<div class="prev" data-onizleme aria-live="polite"></div>';
      p.altDugmeEl.textContent = { iade: 'İade edildi', kismi: 'İadeyi kaydet', erken: 'Erken kapat', sayi: 'Sayıyı değiştir', ertele: 'İleri al', satir: 'Düzelt' }[g];
      p.alt.hidden = false;
    }
    p.govde.innerHTML = h;
    if (g !== 'menu' && g !== 'plan' && g !== 'duzelt') taksitOnizle();
  }
  function enAzSayi(v) { return (v.plan.baslangicSirasi - 1) + v.kilitli.length + 1; } /* adet sayımı (para değil) */
  function taksitTik(e) {
    var b = e.target.closest('button'); if (!b || b.disabled) return;
    var v = taksitVerisi(); if (!v) return;
    if (b.hasAttribute('data-sira')) {
      var sira = parseInt(b.getAttribute('data-sira'), 10), sat = null;
      v.oz.satirlar.forEach(function (x) { if (x.sira === sira) sat = x; });
      if (!sat) return;
      if (b.getAttribute('data-kilit') === '1') {
        GG.ui.sor({ tur: 'uyari', baslik: 'Bu taksit ekstreye girdi', mesaj: ekBulunma(ekAdi(v.kart, sat.ekstre, v.m.bugun)) + ' ' + tl(sat.tutarK, { kurusHep: true }) + ' değiştirilemez. Fark varsa bankadaki tutarla eşitleyin.', dugmeler: [{ etiket: 'Tamam', stil: 'iptal' }] });
        return;
      }
      TI.gorunum = 'satir'; TI.sira = sira; TI.deger = GG.para.bicim(sat.tutarK); taksitCiz();
      var f0 = GG.ui.$('[data-f]', TI.p.govde); if (f0) f0.focus({ preventScroll: true });
      return;
    }
    if (b.hasAttribute('data-sw')) {
      TI.taksitTaksit = !TI.taksitTaksit; b.setAttribute('aria-checked', String(TI.taksitTaksit)); GG.ui.titret(); taksitOnizle(); return;
    }
    if (b.hasAttribute('data-ay')) {
      TI.ayAdet = parseInt(b.getAttribute('data-ay'), 10); GG.ui.titret();
      GG.ui.$$('[data-ay]', TI.p.govde).forEach(function (x) { x.setAttribute('aria-checked', String(x === b)); });
      taksitOnizle(); return;
    }
    if (b.hasAttribute('data-st')) {
      var y = b.getAttribute('data-st') === 'n+' ? 1 : -1;
      TI.sayi = Math.max(enAzSayi(v), Math.min(36, TI.sayi + y));
      var sv = GG.ui.$('[data-stv="n"]', TI.p.govde); if (sv) sv.textContent = TI.sayi;
      taksitOnizle(); return;
    }
    var hedef = b.getAttribute('data-v'); if (!hedef) return;
    GG.ui.titret();
    if (hedef === 'sil') { taksitSil(v); return; }
    if (hedef === 'adduz') {
      var pid = TI.planId; panelKapat(true);
      bekle(260).then(function () { GG.ekran.eylem('kayit', 'planDuzenle', { planId: pid }); });
      return;
    }
    TI.gorunum = hedef; TI.deger = ''; TI.taksitTaksit = false; TI.ayAdet = 1;
    if (hedef === 'erken') { /* açık taksitlerin toplamı çekirdekten (taksit.acikToplamK) */
      var ak = GG.taksit.acikToplamK ? GG.taksit.acikToplamK(v.plan, v.kart, v.m.bugun, v.eks) : 0;
      TI.deger = ak > 0 ? GG.para.bicim(ak) : '';
    }
    if (hedef === 'sayi') TI.sayi = Math.max(enAzSayi(v), v.plan.taksitSayisi);
    taksitCiz();
    var f = GG.ui.$('[data-f]', TI.p.govde) || GG.ui.$('button', TI.p.govde);
    if (f) f.focus({ preventScroll: true });
  }
  function taksitOnayla() {
    if (!TI || TI.kayitta) return;
    var d = taksitDenetle();
    var el = GG.ui.$('[data-onizleme]', TI.p.govde);
    if (!d.tamam) { if (el) el.innerHTML = d.bos ? '<span class="neg">' + esc(d.hata) + '</span>' : d.html; return; }
    var pid = TI.planId, isl = d.islem, geri = TI.gorunum === 'satir';
    TI.kayitta = true;
    calistir(function (ham, o) { return GG.islemler.taksitIslem(ham, pid, isl, o); }).then(function (s) {
      if (TI) TI.kayitta = false;
      if (s && s.gecersiz) { if (el) el.innerHTML = '<span class="neg">' + esc(s.mesaj) + '</span>'; return; }
      if (!s) return;
      if (geri && TI) { TI.gorunum = 'duzelt'; TI.deger = ''; taksitCiz(); return; }
      panelKapat(true);
      bekle(280).then(function () {
        var f = S.kok && GG.ui.$('[data-t="' + pid + '"]', S.kok); if (f) f.focus({ preventScroll: true });
      });
    });
  }
  /* K4 */
  /* H-Ş12: "Sil" yalnız açık satırları siler; ekstreye girmiş satırlar ve para etkileri kalır.
     Açık satırı kalmamış plan silinmez, "Listeden kaldır" (taksitArsivle) sunulur. Limit/borç metni çekirdekten. */
  /* H-Ş12: silmenin limit ve borç etkisi çekirdekten (kart.silmeEtkisi) */
  function silmeEtkisi(v) {
    if (!GG.kart.silmeEtkisi) return null;
    try { return GG.kart.silmeEtkisi(v.m.durum, { tur: 'plan', id: v.plan.id }, v.m.bugun); } catch (x) { return null; }
  }
  function silmeEtkiMetni(e) {
    if (!e) return '';
    var p = [];
    if (e.limitDegisimK > 0) p.push('Kart limiti ' + tl(e.limitDegisimK, { kurusHep: true }) + ' açılır.');
    if (e.borcDegisimK < 0) p.push('Kart borcu ' + tl(e.borcDegisimK, { kurusHep: true, isaret: 'yok' }) + ' azalır.');
    return p.join(' ');
  }
  function taksitArsivSor(v) {
    var pid = v.plan.id;
    if (!GG.islemler.taksitArsivle) return;
    GG.ui.sor({ tur: 'eylem', baslik: v.plan.ad + ' listeden kaldırılsın mı?', mesaj: 'Bu taksitin ödenmemiş satırı kalmadı. Ödemeler ve ekstreler değişmez.',
      dugmeler: [{ etiket: 'Listeden kaldır', stil: 'varsayilan' }, { etiket: 'Vazgeç', stil: 'iptal' }] })
      .then(function (i) {
        if (i !== 0) return;
        panelKapat(true);
        bekle(260).then(function () {
          calistir(function (ham, o) { return GG.islemler.taksitArsivle(ham, pid, o); })
            .then(function (s) { if (s && s.gecersiz) GG.ui.sor({ tur: 'uyari', baslik: 'Kaldırılamadı', mesaj: s.mesaj, dugmeler: [{ etiket: 'Tamam', stil: 'iptal' }] }); });
        });
      });
  }
  function taksitSil(v) {
    var pid = v.plan.id, e = silmeEtkisi(v);
    if (e && (e.neden === 'planBekliyor' || e.neden === 'taksitlendirmeBasladi' || e.neden === 'nakitAvansBasladi')) {
      GG.ui.sor({ tur: 'uyari', baslik: v.plan.ad, mesaj: e.mesaj || '', dugmeler: [{ etiket: 'Tamam', stil: 'iptal' }] });
      return;
    }
    var acikN = e ? e.acikSatirSayisi : v.acik.length, kilitN = v.kilitli.length;
    if ((e ? e.arsivOnerilir : !acikN) && v.plan.arsiv !== true && GG.islemler.taksitArsivle) { taksitArsivSor(v); return; }
    var tumden = e ? !!e.tumdenSilinir : false;
    var msg = kilitN && !tumden
      ? 'Ödenmemiş ' + acikN + ' taksit silinir. Ekstreye girmiş ' + kilitN + ' taksit ve ödemeleri kalır.'
      : acikN + ' taksitin tamamı silinir.';
    var etki = silmeEtkiMetni(e);
    if (etki) msg += ' ' + etki;
    /* H-Ş18: ekstre taksitlendirme planı silinince taksitlendirme geri alınır, borç kaynak ekstreye döner */
    if (e && e.taksitlendirmeGeriAlinir) {
      msg = 'Taksitlendirme geri alınır. ' + (e.kaynakAy ? ekAdi(v.kart, e.kaynakAy, v.m.bugun) + ' borcu yeniden ödenecek görünür.' : '') +
        (e.borcDegisimK < 0 ? ' Faiz ve masraf (' + tl(e.borcDegisimK, { kurusHep: true, isaret: 'yok' }) + ') kalkar.' : '');
    }
    var dug = [{ etiket: e && e.taksitlendirmeGeriAlinir ? 'Taksitlendirmeyi geri al' : kilitN && !tumden ? 'Ödenmemiş taksitleri sil' : 'Taksitleri sil', stil: 'yikici' }, { etiket: 'Vazgeç', stil: 'iptal' }];
    GG.ui.sor({ tur: 'eylem', baslik: v.plan.ad + (v.plan.tur === 'ekstreTaksit' ? ' silinsin mi?' : ' taksitleri silinsin mi?'), mesaj: msg, dugmeler: dug })
      .then(function (i) {
        if (i !== 0) return;
        panelKapat(true);
        bekle(260).then(function () {
          calistir(function (ham, o) { return GG.islemler.taksitSil(ham, pid, o); }).then(function (s) {
            if (s && s.gecersiz) GG.ui.sor({ tur: 'uyari', baslik: 'Silinemedi', mesaj: s.mesaj, dugmeler: [{ etiket: 'Tamam', stil: 'iptal' }] });
          });
        });
      });
  }

  /* ================================================================ TAKSİT EKLE (süren taksit, nakit avans) */
  var TE = null;
  function taksitEkleSor(kartId) {
    var dug = [{ etiket: 'Taksitli alışveriş', stil: 'varsayilan' }, { etiket: 'Süren taksit (daha önce başladı)', stil: 'varsayilan' }, { etiket: 'Nakit avans', stil: 'varsayilan' }, { etiket: 'Vazgeç', stil: 'iptal' }];
    GG.ui.sor({ tur: 'eylem', baslik: 'Ne eklemek istersiniz?', dugmeler: dug }).then(function (i) {
      if (i === 0) GG.ekran.eylem('kayit', 'yeni', { tur: 'gider', kartId: kartId, taksit: true });
      else if (i === 1) taksitEkleAc({ kartId: kartId, mod: 'baslamis' });
      else if (i === 2) taksitEkleAc({ kartId: kartId, mod: 'nakitAvans' });
    });
  }
  function taksitEkleAc(prm) {
    var m = model(), kart = kartBul(m.durum, prm.kartId); if (!kart) return;
    var p = panelAl('taksitEkle', 'Süren taksit', 'Vazgeç', 'Kaydet');
    if (!p.kur) {
      p.kur = true;
      p.govde.addEventListener('click', taksitEkleTik);
      p.govde.addEventListener('input', function (e) { if (e.target.matches('[data-f]')) { TE[e.target.getAttribute('data-f')] = e.target.value; taksitEkleOnizle(); } });
      p.altDugmeEl.addEventListener('click', taksitEkleKaydet);
    }
    /* varsayılan: son ödemesi bugün ya da sonra olan ilk ekstre (kesim ayı anahtarı) */
    var e0 = GG.kart.ekstreAyi(kart, m.bugun), eOnce = GG.tarih.ayEkle(e0, -1);
    var vars = GG.kart.sonOdemeTarihi(kart, eOnce) >= m.bugun ? eOnce : e0;
    TE = { p: p, kartId: kart.id, mod: prm.mod === 'nakitAvans' ? 'nakitAvans' : 'baslamis', id: GG.sema.yeniId('tk'),
      ad: '', kategoriId: null, sayi: prm.mod === 'nakitAvans' ? 1 : 6, sira: 2, aylik: '', tutar: '', faizli: false, ekstre: vars, hata: '' };
    p.baslikEl.textContent = TE.mod === 'baslamis' ? 'Süren taksit' : 'Nakit avans';
    taksitEkleCiz();
    GG.ui.panel.ac(p.kok, { odak: GG.ui.$('[data-f]', p.govde) });
  }
  function taksitEkleCiz() {
    var m = model(), kart = kartBul(m.durum, TE.kartId); if (!kart) { panelKapat(true); return; }
    var h = '<p class="sec" style="margin:2px 0 4px">' + esc(kart.ad) + ' kartı</p>';
    if (TE.mod === 'baslamis') {
      var e1 = GG.kart.ekstreAyi(kart, m.bugun), eB = GG.tarih.ayEkle(e1, -1);
      if (GG.kart.sonOdemeTarihi(kart, eB) < m.bugun) eB = e1;
      /* H-Ş5: seçenekler çekirdekten (değer = kesim ayı anahtarı, etiket = ekstre adı) */
      var secenek = GG.kart.ekstreSecenekleri ? GG.kart.ekstreSecenekleri(kart, eB, 3, m.bugun, m.durum.ekstreler)
        : [0, 1, 2].map(function (i) { var x = GG.tarih.ayEkle(eB, i); return { ay: x, ad: ekAdi(kart, x, m.bugun) }; });
      var acikS = secenek.filter(function (x) { return x.acik !== false; }); /* H-Ş11: kapanmış ekstre seçilemez */
      if (acikS.length) secenek = acikS;
      if (!secenek.some(function (x) { return x.ay === TE.ekstre; })) TE.ekstre = secenek[0].ay;
      h += '<div class="lblh">Ne aldınız?</div><input class="field" data-f="ad" maxlength="40" autocomplete="off" placeholder="Örnek: Buzdolabı" aria-label="Ne aldınız" value="' + esc(TE.ad) + '">' +
        '<div class="lblh">Kategori</div><div class="chips" role="radiogroup" aria-label="Kategori">' + giderKategorileri(m.durum).map(function (k) {
          return '<button type="button" class="tchip press" role="radio" aria-checked="' + (TE.kategoriId === k.id) + '" data-kat="' + esc(k.id) + '">' + esc(k.ad) + '</button>';
        }).join('') + '</div>' +
        '<div class="steprow"><span>Toplam kaç taksit?</span>' + stepper('n', TE.sayi, 'Toplam taksit sayısını') + '</div>' +
        '<div class="steprow"><span>Bu ay ödeyeceğiniz taksit kaçıncı?</span>' + stepper('s', TE.sira, 'Sıradaki taksiti') + '</div>' +
        '<div class="lblh">Aylık taksit tutarı (TL)</div><input class="field" data-f="aylik" inputmode="decimal" autocomplete="off" placeholder="Örnek: 1.000" aria-label="Aylık taksit tutarı" value="' + esc(TE.aylik) + '">' +
        '<div class="lblh">Bu taksit hangi ekstrede?</div><div class="chips" role="radiogroup" aria-label="Ekstre">' + secenek.map(function (x) {
          return '<button type="button" class="tchip press" role="radio" aria-checked="' + (TE.ekstre === x.ay) + '" data-oay="' + esc(x.ay) + '">' + esc(x.ad) + '</button>';
        }).join('') + '</div>';
    } else {
      h += '<div class="lblh">Çektiğiniz tutar (TL)</div><input class="field" data-f="tutar" inputmode="decimal" autocomplete="off" placeholder="Örnek: 5.000" aria-label="Çektiğiniz tutar" value="' + esc(TE.tutar) + '">' +
        '<div class="steprow"><span>Taksit sayısı</span>' + stepper('n', TE.sayi, 'Taksit sayısını') + '</div>' +
        '<button type="button" class="swrow press" role="switch" aria-checked="' + TE.faizli + '" data-sw="faiz" style="margin-top:8px"><span>Faizli</span><span class="sw2"><i></i></span></button>' +
        (TE.faizli ? '<div class="cap">Bankanın söylediği aylık taksit (TL)</div><input class="field" data-f="aylik" inputmode="decimal" autocomplete="off" placeholder="Örnek: 1.050" aria-label="Bankanın söylediği aylık taksit tutarı" value="' + esc(TE.aylik) + '">' : '') +
        '<p class="cap" style="margin-top:8px">Gelir sayılmaz; taksitleri kart borcuna yazılır.</p>';
    }
    h += '<div class="prev" data-onizleme aria-live="polite"></div>';
    TE.p.govde.innerHTML = h;
    taksitEkleOnizle();
  }
  function taksitEkleGirdisi(m, kart) {
    var baslamis = TE.mod === 'baslamis';
    var a = tutarOku(TE.aylik), t = tutarOku(TE.tutar);
    if (baslamis) {
      if (a.hata) return { hata: a.hata };
      if (a.bos || !a.k) return { bos: true, hata: mesaj('E10') };
      if (!TE.kategoriId) return { bos: true, hata: mesaj('E4') };
    } else {
      if (t.hata) return { hata: t.hata };
      if (t.bos || !t.k) return { bos: true, hata: mesaj('E1') };
      if (TE.faizli) { if (a.hata) return { hata: a.hata }; if (a.bos || !a.k) return { bos: true, hata: mesaj('E26') }; }
    }
    var ad = String(TE.ad || '').trim();
    if (!ad) ad = baslamis ? katAdi(m.durum, TE.kategoriId) : 'Nakit avans';
    return { girdi: {
      id: TE.id, kartId: kart.id, tur: baslamis ? 'alisveris' : 'nakitAvans', ad: ad,
      kategoriId: baslamis ? TE.kategoriId : 'kartBorcu', islemTarihi: m.bugun,
      anaparaK: baslamis ? null : t.k, taksitSayisi: TE.sayi, kampanyaEkTaksit: 0, ertelemeAy: 0, ilkEkstre: baslamis ? TE.ekstre : null,
      faizli: baslamis ? false : TE.faizli, aylikK: baslamis ? a.k : (TE.faizli ? a.k : null), toplamK: null,
      elleTutarlar: null, farkFaiz: false,
      baslamis: baslamis ? { siradaki: TE.sira, aylikK: a.k, odemeAyi: GG.kart.odemeAyi(kart, TE.ekstre), ekstre: TE.ekstre } : null,
      not: '', etiketIdleri: []
    } };
  }
  function taksitEkleDenetle() {
    var m = model(), kart = kartBul(m.durum, TE.kartId);
    var g = taksitEkleGirdisi(m, kart);
    if (!g.girdi) return { tamam: false, bos: g.bos, hata: g.hata, html: g.bos ? '' : '<span class="neg">' + esc(g.hata) + '</span>' };
    var on = GG.taksit.onizleme(g.girdi, kart, ortamYap(m));
    if (on.hata) return { tamam: false, html: '<span class="neg">' + esc(on.hata.mesaj || hataMetni({ hataKodu: on.hata.kod })) + '</span>' };
    return { tamam: true, girdi: g.girdi, html: '<b>' + esc(on.ana) + '</b>' + (on.ekler || []).map(function (x) { return '<span>' + esc(x) + '</span>'; }).join('') };
  }
  function taksitEkleOnizle() { var el = GG.ui.$('[data-onizleme]', TE.p.govde); if (el) el.innerHTML = taksitEkleDenetle().html || ''; }
  function taksitEkleTik(e) {
    var b = e.target.closest('button'); if (!b) return;
    if (b.hasAttribute('data-kat')) { TE.kategoriId = b.getAttribute('data-kat'); GG.ui.$$('[data-kat]', TE.p.govde).forEach(function (x) { x.setAttribute('aria-checked', String(x === b)); }); GG.ui.titret(); taksitEkleOnizle(); return; }
    if (b.hasAttribute('data-oay')) { TE.ekstre = b.getAttribute('data-oay'); GG.ui.$$('[data-oay]', TE.p.govde).forEach(function (x) { x.setAttribute('aria-checked', String(x === b)); }); GG.ui.titret(); taksitEkleOnizle(); return; }
    if (b.hasAttribute('data-sw')) { TE.faizli = !TE.faizli; GG.ui.titret(); taksitEkleCiz(); return; }
    if (b.hasAttribute('data-st')) {
      var st = b.getAttribute('data-st'), y = st.slice(-1) === '+' ? 1 : -1;
      if (st[0] === 'n') {
        var en = TE.mod === 'nakitAvans' ? 1 : 2;
        TE.sayi = Math.max(en, Math.min(36, TE.sayi + y));
        if (TE.sira > TE.sayi) TE.sira = TE.sayi;
      } else TE.sira = Math.max(1, Math.min(TE.sayi, TE.sira + y));
      var a = GG.ui.$('[data-stv="n"]', TE.p.govde), s = GG.ui.$('[data-stv="s"]', TE.p.govde);
      if (a) a.textContent = TE.sayi; if (s) s.textContent = TE.sira;
      taksitEkleOnizle();
    }
  }
  function taksitEkleKaydet() {
    if (!TE || TE.kayitta) return;
    var d = taksitEkleDenetle();
    var el = GG.ui.$('[data-onizleme]', TE.p.govde);
    if (!d.tamam) { if (el) el.innerHTML = d.bos ? '<span class="neg">' + esc(d.hata) + '</span>' : d.html; return; }
    var girdi = d.girdi;
    TE.kayitta = true;
    calistir(function (ham, o) { return GG.islemler.taksitEkle(ham, girdi, o); }, { kart: kartBul(model().durum, girdi.kartId) }).then(function (s) {
      if (TE) TE.kayitta = false;
      if (s && s.gecersiz) { if (el) el.innerHTML = '<span class="neg">' + esc(s.mesaj) + '</span>'; return; }
      if (s) panelKapat(true);
    });
  }

  /* ================================================================ KREDİ FORMU */
  var KR = null;
  function krediFormuAc(prm) {
    prm = prm || {};
    var m = model();
    var p = panelAl('kredi', 'Yeni kredi', 'Vazgeç', 'Krediyi ekle');
    if (!p.kur) {
      p.kur = true;
      p.govde.addEventListener('click', krediTik);
      p.govde.addEventListener('input', function (e) { if (e.target.matches('[data-f]')) { KR[e.target.getAttribute('data-f')] = e.target.value; krediOnizle(); } });
      p.altDugmeEl.addEventListener('click', krediKaydet);
    }
    var d = prm.duzenliId ? duzenliBul(m.durum, prm.duzenliId) : null;
    KR = { p: p, id: d ? d.id : null, yeniId: d ? null : GG.sema.yeniId('dz'), ad: '', aylik: '', toplam: '', sira: '1', gun: 1, ilkAy: null, acik: {}, hatalar: {}, gorunum: 'ozet' };
    KR.ilkAy = GG.tekrar.ilkAyOner('aylik', KR.gun, m.bugun);
    krediCiz();
    GG.ui.panel.ac(p.kok, { odak: d ? null : GG.ui.$('[data-f="ad"]', p.govde), yenile: function () { if (KR && KR.id) krediCiz(); } });
  }
  /* ödenmemiş ilk ay (düzenleme ve silme bu aydan başlar) */
  function krediIlkBekleyen(m, d) {
    var g = m.durum.gerceklesmeler.filter(function (x) { return x.duzenliId === d.id; });
    var gor = GG.tekrar.gerceklesmeler(d, g, d.baslangicAy, d.bitisAy || GG.tarih.ayOf(m.bugun)) || [];
    for (var i = 0; i < gor.length; i++) if (gor[i].durum === 'bekliyor') return gor[i].ay;
    return null;
  }
  function krediCiz() {
    var m = model(), p = KR.p, h = '';
    if (KR.id) {
      var d = duzenliBul(m.durum, KR.id);
      if (!d) { panelKapat(true); return; }
      if (KR.gorunum === 'duzenle') { krediDuzenleCiz(m, d); return; }
      var g = m.durum.gerceklesmeler.filter(function (x) { return x.duzenliId === d.id; });
      var o = GG.tekrar.krediOzeti(d, g, m.bugun);
      p.baslikEl.textContent = d.ad;
      p.alt.hidden = true;
      h += '<div class="det-top"><div class="det-amt num">' + tl(o.kalanK) + '</div><div class="sec">Kalan borç</div></div>' +
        '<div class="mbar">' + GG.ui.cubuk([{ deger: o.odenenAy, renk: 'var(--tx2)' }, { deger: o.kalanAy, renk: 'var(--elev)' }]) + '<div class="lr"><span class="tn">' + esc(krediMetni(o, m)) + '</span></div></div>' +
        '<div class="group" style="margin-top:14px">' +
        (o.aylikK != null ? '<div class="kv"><span>Aylık taksit</span><b>' + tl(o.aylikK) + '</b></div>' : '') +
        '<div class="kv"><span>Ödenen taksit</span><b>' + o.odenenAy + ' / ' + o.toplamAy + '</b></div>' +
        '<div class="kv"><span>Kalan taksit</span><b>' + o.kalanAy + '</b></div>' +
        '<div class="kv"><span>Ödeme günü</span><b>' + esc(gunEtiket(d.gun)) + '</b></div></div>' +
        '<p class="cap" style="margin-top:10px">Taksiti ödediğinizde Bu Ay ekranında "Ödendi" düğmesine dokunun.</p>' +
        '<button type="button" class="bigsec press" data-kduzenle="1">Adını, tutarını ya da gününü değiştir</button>' +
        '<button type="button" class="delbtn press" data-ksil="1">Krediyi sil</button>';
      p.govde.innerHTML = h;
      return;
    }
    p.baslikEl.textContent = 'Yeni kredi';
    p.altDugmeEl.textContent = 'Krediyi ekle';
    p.alt.hidden = false;
    var e = KR.hatalar;
    var buAy = GG.tarih.ayOf(m.bugun);
    var aylar = [buAy, GG.tarih.ayEkle(buAy, 1)];
    if (aylar.indexOf(KR.ilkAy) < 0) aylar.push(KR.ilkAy);
    h += '<div class="lblh" style="margin-top:6px">Kredinin adı</div><input class="field" data-f="ad" maxlength="40" autocomplete="off" placeholder="Örnek: İhtiyaç kredisi" aria-label="Kredinin adı" value="' + esc(KR.ad) + '">' + ferr(e.ad) +
      '<div class="lblh">Aylık taksit (TL)</div><input class="field" data-f="aylik" inputmode="decimal" autocomplete="off" placeholder="Örnek: 2.300" aria-label="Aylık taksit tutarı" value="' + esc(KR.aylik) + '">' + ferr(e.aylik) +
      '<div class="lblh">Toplam kaç taksit?</div><input class="field" data-f="toplam" inputmode="numeric" maxlength="3" autocomplete="off" placeholder="Örnek: 24" aria-label="Toplam taksit sayısı" value="' + esc(KR.toplam) + '">' + ferr(e.toplam) +
      '<div class="lblh">Bu ay ödenecek taksit kaçıncı?</div><input class="field" data-f="sira" inputmode="numeric" maxlength="3" autocomplete="off" aria-label="Bu ay ödenecek taksit kaçıncı" value="' + esc(KR.sira) + '">' + ferr(e.sira) +
      '<button type="button" class="linkrow press" data-ac="gun" aria-expanded="' + !!KR.acik.gun + '" style="margin-top:12px"><span>Ödeme günü: <b>' + gunEtiket(KR.gun) + '</b></span>' + ik('chev', 20) + '</button>' +
      '<div class="fold' + (KR.acik.gun ? ' open' : '') + '"><div>' + gunIzgara('gun', KR.gun) + '</div></div>' +
      '<div class="lblh">İlk ödeme ayı</div><div class="chips" role="radiogroup" aria-label="İlk ödeme ayı">' + aylar.map(function (a) {
        return '<button type="button" class="tchip press" role="radio" aria-checked="' + (KR.ilkAy === a) + '" data-kay="' + esc(a) + '">' + esc(GG.tarih.ayAdi(a, m.bugun)) + '</button>';
      }).join('') + '</div>' +
      '<div class="prev" data-onizleme aria-live="polite"></div>';
    p.govde.innerHTML = h;
    krediOnizle();
  }
  function krediDenetle() {
    var h = {}, ad = String(KR.ad || '').trim();
    if (!ad) h.ad = mesaj('E29');
    var a = tutarOku(KR.aylik);
    if (a.hata) h.aylik = a.hata; else if (a.bos) h.aylik = mesaj('E1'); else if (a.k < 1) h.aylik = mesaj('E2');
    var top = sayiOku(KR.toplam), sira = sayiOku(KR.sira);
    if (top == null || top < 2 || top > 360) h.toplam = 'Toplam taksit 2 ile 360 arasında olmalı.';
    if (sira == null || sira < 1) h.sira = 'Kaçıncı taksit olduğunu yazın.';
    else if (top != null && sira > top) h.sira = mesaj('E9');
    return { h: h, ad: ad, aylikK: a.k, toplam: top, sira: sira };
  }
  function krediOnizle() {
    var el = GG.ui.$('[data-onizleme]', KR.p.govde); if (!el) return;
    var d = krediDenetle();
    if (d.toplam == null || d.sira == null || d.h.toplam || d.h.sira) { el.innerHTML = ''; return; }
    var bitis = GG.tarih.ayEkle(KR.ilkAy, d.toplam - d.sira); /* ay sayımı (para değil) */
    el.innerHTML = '<b>' + (d.toplam - d.sira + 1) + ' taksit kaldı</b><span>Son taksit ' + esc(GG.tarih.ayAdiYilli(bitis)) + (d.aylikK ? ' · her ay ' + tl(d.aylikK) : '') + '</span>';
  }
  function krediTik(e) {
    var b = e.target.closest('button'); if (!b) return;
    if (b.hasAttribute('data-ac')) { KR.acik.gun = !KR.acik.gun; krediCiz(); return; }
    if (b.hasAttribute('data-gun')) {
      var v = b.getAttribute('data-gun').split(':'); KR.gun = v[1] === 'son' ? 'son' : parseInt(v[1], 10); KR.acik.gun = false;
      KR.ilkAy = GG.tekrar.ilkAyOner('aylik', KR.gun, model().bugun); GG.ui.titret(); krediCiz(); return;
    }
    if (b.hasAttribute('data-kay')) { KR.ilkAy = b.getAttribute('data-kay'); GG.ui.titret(); krediCiz(); return; }
    if (b.hasAttribute('data-kduzenle')) {
      var mm = model(), dz = duzenliBul(mm.durum, KR.id); if (!dz) return;
      var ilkB = krediIlkBekleyen(mm, dz);
      var et = ilkB ? GG.tekrar.etkin(dz, ilkB) : null;
      KR.gorunum = 'duzenle'; KR.ay = ilkB; KR.hatalar = {}; KR.acik = {};
      KR.ad = dz.ad; KR.aylik = et && et.tutarK != null ? GG.para.bicim(et.tutarK) : ''; KR.gun = et ? et.gun : dz.gun;
      KR.ilk = JSON.stringify([KR.ad, KR.aylik, KR.gun]);
      krediCiz();
      return;
    }
    if (b.hasAttribute('data-kgeri')) { KR.gorunum = 'ozet'; KR.hatalar = {}; krediCiz(); return; }
    if (b.hasAttribute('data-ksil')) krediSil();
  }
  function krediDuzenleCiz(m, d) {
    var p = KR.p, e = KR.hatalar;
    p.baslikEl.textContent = d.ad;
    p.altDugmeEl.textContent = 'Kaydet';
    p.alt.hidden = false;
    var h = '<button type="button" class="txtbtn press backb" data-kgeri="1">' + geriOk() + ' Geri</button>' +
      '<div class="lblh" style="margin-top:6px">Kredinin adı</div><input class="field" data-f="ad" maxlength="40" autocomplete="off" aria-label="Kredinin adı" value="' + esc(KR.ad) + '">' + ferr(e.ad);
    if (KR.ay) {
      h += '<div class="lblh">Aylık taksit (TL)</div><input class="field" data-f="aylik" inputmode="decimal" autocomplete="off" aria-label="Aylık taksit tutarı" value="' + esc(KR.aylik) + '">' + ferr(e.aylik) +
        '<button type="button" class="linkrow press" data-ac="gun" aria-expanded="' + !!KR.acik.gun + '" style="margin-top:12px"><span>Ödeme günü: <b>' + gunEtiket(KR.gun) + '</b></span>' + ik('chev', 20) + '</button>' +
        '<div class="fold' + (KR.acik.gun ? ' open' : '') + '"><div>' + gunIzgara('gun', KR.gun) + '</div></div>' +
        '<p class="cap" style="margin-top:8px">Tutar ve gün değişikliği ' + esc(GG.tarih.ayAdi(KR.ay, m.bugun)) + ' taksitinden başlar; ödenmiş taksitler değişmez.</p>';
    }
    p.govde.innerHTML = h;
  }
  function krediDuzenleKaydet() {
    var m = model(), d = duzenliBul(m.durum, KR.id); if (!d) return;
    var h = {}, ad = String(KR.ad || '').trim();
    if (!ad) h.ad = mesaj('E29');
    var degisiklik = {};
    if (ad && ad !== d.ad) degisiklik.ad = ad;
    if (KR.ay) {
      var et = GG.tekrar.etkin(d, KR.ay);
      var a = tutarOku(KR.aylik);
      if (a.hata) h.aylik = a.hata; else if (a.bos) h.aylik = mesaj('E1'); else if (a.k < 1) h.aylik = mesaj('E2');
      else if (a.k !== et.tutarK) degisiklik.tutarK = a.k;
      if (KR.gun !== et.gun) degisiklik.gun = KR.gun;
    }
    KR.hatalar = h;
    if (Object.keys(h).length) { krediCiz(); return; }
    if (!Object.keys(degisiklik).length) { KR.gorunum = 'ozet'; krediCiz(); return; }
    var id = d.id, ay = KR.ay || GG.tarih.ayOf(m.bugun), kapsam = ay === d.baslangicAy ? 'hepsi' : 'buVeSonraki';
    KR.kayitta = true;
    calistir(function (ham, o) { return GG.islemler.duzenliDuzenle(ham, id, ay, kapsam, degisiklik, o); }).then(function (s) {
      if (KR) KR.kayitta = false;
      if (s && s.gecersiz) { KR.hatalar = { ad: s.mesaj }; krediCiz(); return; }
      if (s && KR) { KR.gorunum = 'ozet'; krediCiz(); }
    });
  }
  function krediKaydet() {
    if (!KR || KR.kayitta) return;
    if (KR.id) { if (KR.gorunum === 'duzenle') krediDuzenleKaydet(); return; }
    var d = krediDenetle();
    KR.hatalar = d.h;
    if (Object.keys(d.h).length) { krediCiz(); return; }
    var bitisAy = GG.tarih.ayEkle(KR.ilkAy, d.toplam - d.sira); /* MIMARI B.2 kredi kuralı: ay sayımı */
    var girdi = { tur: 'gider', ad: d.ad, kategoriId: 'kredi', tutarK: d.aylikK, degisken: false, siklik: 'aylik', gun: KR.gun,
      baslangicAy: KR.ilkAy, bitisAy: bitisAy, kredi: { toplamAy: d.toplam, ilkSira: d.sira }, hazirKalemId: null, not: '', etiketIdleri: [] };
    var id = KR.yeniId;
    KR.kayitta = true;
    calistir(function (ham, o) { return GG.islemler.duzenliEkle(ham, girdi, id, o); }).then(function (s) {
      if (KR) KR.kayitta = false;
      if (s && s.gecersiz) { KR.hatalar = { ad: s.mesaj }; krediCiz(); return; }
      if (s) panelKapat(true);
    });
  }
  function krediSil() {
    var m = model(), d = duzenliBul(m.durum, KR.id); if (!d) return;
    var g = m.durum.gerceklesmeler.filter(function (x) { return x.duzenliId === d.id; });
    var odenmis = g.length > 0;
    var buAy = GG.tarih.ayOf(m.bugun);
    var ilkBekleyen = krediIlkBekleyen(m, d);
    var dug = [];
    if (odenmis && ilkBekleyen) dug.push({ etiket: 'Kalan taksitleri sil', stil: 'yikici', kapsam: 'buVeSonraki', ay: ilkBekleyen });
    dug.push({ etiket: odenmis ? 'Hepsini sil, ödenmişler dahil' : 'Krediyi sil', stil: 'yikici', kapsam: 'hepsi', ay: ilkBekleyen || buAy });
    dug.push({ etiket: 'Vazgeç', stil: 'iptal' });
    GG.ui.sor({ tur: 'eylem', baslik: d.ad + ' silinsin mi?', mesaj: odenmis ? 'Kalan taksitleri silerseniz ödenmiş ' + g.length + ' taksit kalır.' : '', dugmeler: dug.map(function (x) { return { etiket: x.etiket, stil: x.stil }; }) })
      .then(function (i) {
        if (i == null || dug[i].stil === 'iptal') return;
        var sec = dug[i], id = d.id;
        panelKapat(true);
        calistir(function (ham, o) { return GG.islemler.duzenliSil(ham, id, sec.ay, sec.kapsam, o); });
      });
  }

  /* ================================================================ TEK ÇEKİM İADESİ (kartlar.iadeGir) */
  var IG = null;
  function kayitBul(durum, id) { for (var i = 0; i < durum.kayitlar.length; i++) if (durum.kayitlar[i].id === id) return durum.kayitlar[i]; return null; }
  function iadeGirAc(prm) {
    var m = model(), k = kayitBul(m.durum, prm && prm.kayitId);
    if (!k || !k.kartId) return;
    var p = panelAl('iade', 'İade gir', 'Vazgeç', 'İadeyi kaydet');
    if (!p.kur) {
      p.kur = true;
      p.govde.addEventListener('input', function (e) { if (e.target.matches('[data-f]')) { IG.deger = e.target.value; iadeOnizle(); } });
      p.altDugmeEl.addEventListener('click', iadeKaydet);
    }
    IG = { p: p, kayitId: k.id, yeniId: GG.sema.yeniId('dl'), deger: GG.para.bicim(GG.kart.iadeSiniriK(k)) };
    iadeCiz();
    GG.ui.panel.ac(p.kok, { odak: GG.ui.$('[data-f]', p.govde), yenile: function () { if (IG) iadeOnizle(); } });
  }
  function iadeVerisi() {
    var m = model(), k = kayitBul(m.durum, IG.kayitId); if (!k) return null;
    var kart = kartBul(m.durum, k.kartId); if (!kart) return null;
    return { m: m, k: k, kart: kart, etkinK: GG.kart.kayitEtkinK(k), sinirK: GG.kart.iadeSiniriK(k) };
  }
  function iadeCiz() {
    var v = iadeVerisi(); if (!v) { panelKapat(true); return; }
    IG.p.govde.innerHTML = '<div class="det-top"><div class="sec">' + esc(katAdi(v.m.durum, v.k.kategoriId)) + ' · ' + esc(v.kart.ad) + ' kartı</div>' +
      '<div class="det-amt num">' + tl(v.etkinK) + '</div><div class="cap">' + esc(GG.tarih.kisaTarih(v.k.tarih, v.m.bugun)) + '</div></div>' +
      '<div class="cap">İade edilen tutar (TL)</div><input class="field" data-f="tutar" inputmode="decimal" autocomplete="off" aria-label="İade edilen tutar" value="' + esc(IG.deger) + '">' +
      '<div class="prev" data-onizleme aria-live="polite"></div>';
    iadeOnizle();
  }
  function iadeDenetle() {
    var v = iadeVerisi(); if (!v) return { tamam: false, html: '' };
    var t = tutarOku(IG.deger);
    if (t.hata) return { tamam: false, html: '<span class="neg">' + esc(t.hata) + '</span>' };
    if (t.bos || t.k < 1) return { tamam: false, html: '<span class="neg">' + esc(mesaj('E14')) + '</span>' };
    if (t.k > v.sinirK) return { tamam: false, html: '<span class="neg">' + esc(mesaj('E13', { sinir: tl(v.sinirK, { kurusHep: true }) })) + '</span>' };
    var y = GG.kart.yazilacakEkstre(v.kart, v.m.durum.ekstreler, v.m.bugun, v.m.bugun);
    return { tamam: true, k: t.k, html: '<span>' + esc(ekYonelme(ekAdi(v.kart, y.ay, v.m.bugun))) + ' −' + tl(t.k) + ' alacak yazılır.</span>' };
  }
  function iadeOnizle() { var el = GG.ui.$('[data-onizleme]', IG.p.govde); if (el) el.innerHTML = iadeDenetle().html; }
  function iadeKaydet() {
    if (!IG || IG.kayitta) return;
    var d = iadeDenetle(), el = GG.ui.$('[data-onizleme]', IG.p.govde);
    if (!d.tamam) { if (el) el.innerHTML = d.html; return; }
    var id = IG.kayitId, yid = IG.yeniId, k = d.k;
    IG.kayitta = true;
    calistir(function (ham, o) { return GG.islemler.kayitIade(ham, id, { tutarK: k }, yid, o); }).then(function (s) {
      if (IG) IG.kayitta = false;
      if (s && s.gecersiz) { if (el) el.innerHTML = '<span class="neg">' + esc(s.mesaj) + '</span>'; return; }
      if (s) panelKapat(true);
    });
  }

  /* ================================================================ KAYIT */
  function girdi(yon) {
    if (!S.kok) return;
    requestAnimationFrame(function () { karuseleKaydir(S.aktif, true); });
    void yon;
  }
  function kartaGit(prm) {
    if (prm && prm.kartId) S.aktif = prm.kartId;
    GG.ekran.git('kartlar');
    requestAnimationFrame(function () { if (S.kok) { var m = model(); ciz(m); karuseleKaydir(S.aktif, true); } });
  }

  var tanim = {
    sekme: 1,
    baslik: 'Kartlar',
    kok: '#s1',
    kur: kur,
    ciz: function (m) { ciz(m); },
    girdi: girdi,
    eylemler: {
      ekstreAyrintisi: ekstreAc,
      taksitIslemleri: taksitIslemleriAc,
      kartFormu: kartFormuAc,
      krediFormu: krediFormuAc,
      iadeGir: iadeGirAc,
      kartaGit: kartaGit,
      /* SÖZLEŞME DIŞI (ek): tanıtımın "Bu kartta süren taksitiniz var mı?" adımı için */
      surenTaksit: function (prm) { taksitEkleAc({ kartId: prm && prm.kartId, mod: 'baslamis' }); }
    }
  };
  if (GG.ekran && GG.ekran.kaydet) GG.ekran.kaydet('kartlar', tanim);
  else window.addEventListener('DOMContentLoaded', function () { if (GG.ekran && GG.ekran.kaydet) GG.ekran.kaydet('kartlar', tanim); });
})();
