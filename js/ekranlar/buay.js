/* Gelir Gider Takip - Bu Ay ekranı (ARAYÜZ-1). PROTO renderHome / rowHTML / renderList / renderCal / payItem.
   Bütün rakamlar GG.donem.ozet (BuAyModeli) çıktısından gelir; arayüz yalnız GG.para ile biçimler. */
(function () {
  'use strict';
  var GG = (window.GG = window.GG || {});
  var ui = GG.ui;
  var $ = ui.$, $$ = ui.$$, esc = ui.esc, ic = ui.ikon;
  var byId = function (id) { return document.getElementById(id); };
  var RM = function () { return ui.hareketAz(); };

  var donem = null;          // null = bugünün dönemi
  var gorunum = 0;           // 0 liste, 1 takvim
  var takvimGun = null;      // seçili gün (Tarih)
  var canli = {};            // az önce ödenen satırlar (anahtar → true), kısa süre "Ödendi" çizgisiyle kalır
  var listeBekle = false, kilit = false;
  var M = null, sayimlar = {}, durumRef = null, bugunRef = null, ayarRef = null;
  var kaydir = null, gorunumSeg = null;
  var kalicilik = null;      // 'verildi' | 'reddedildi' | 'desteklenmiyor' | null
  var olcumler = [];
  var sonListe = null;         // çizim süreleri (ms), performans raporu için

  function tl(k) { return GG.para.tl(k, { isaret: 'yok' }); }
  function ayNo(ay) { return GG.tarih.ayParcala(ay).ay - 1; }
  function kategori(id) { return GG.sabitler.kategori(durumRef, id) || { ad: '', simge: 'dots', renk: '#6E7681' }; }
  function kisa(t) { return GG.tarih.kisaTarih(t, bugunRef); }
  function kesimMetni(t) {
    var p = GG.tarih.parcala(t);
    return p.gun + ' ' + GG.tarih.AY_BULUNMA[p.ay - 1] + ' kesilir';
  }
  /* satır adı: kart ekstresinde çekirdeğin ekstre adı (H-Ş5, "Bonus · Ocak ekstresi"); yoksa sayımın adı */
  function satirAdi(s) {
    if (s.kaynak !== 'ekstre' || !GG.kart.ekstreAdi) return s.ad;
    var kart = null, l = (durumRef && durumRef.kartlar) || [];
    for (var i = 0; i < l.length; i++) if (l[i].id === s.kaynakId) { kart = l[i]; break; }
    if (!kart) return s.ad;
    try { return kart.ad + ' · ' + GG.kart.ekstreAdi(kart, s.ay, bugunRef); } catch (e) { return s.ad; }
  }
  /* H-Ş10: ekstre ödeme kapısı (kesimin ertesi günü açılır); çekirdekte yoksa açık sayılır */
  function odemeKapisi(s) {
    if (!GG.kart.islemKapisi) return null;
    var l = (durumRef && durumRef.kartlar) || [], kart = null;
    for (var i = 0; i < l.length; i++) if (l[i].id === s.kaynakId) { kart = l[i]; break; }
    if (!kart) return null;
    try { return GG.kart.islemKapisi(kart, s.ay, bugunRef, 'odeme'); } catch (e) { return null; }
  }
  /* KABUL DÜŞÜK-1: ödenmiş satırda ödeme günü (ekstrede son ödeme parçası, düzenli kalemde ödeme tarihi) */
  function odemeTarihi(s) {
    var l, i, id;
    if (s.kaynak === 'gerceklesme') {
      id = 'gercek:' + s.kaynakId + ':' + s.ay; l = (durumRef && durumRef.gerceklesmeler) || [];
      for (i = 0; i < l.length; i++) if (l[i].id === id) return l[i].odemeTarihi || s.vade;
    } else if (s.kaynak === 'ekstre') {
      id = 'ekstre:' + s.kaynakId + ':' + s.ay; l = (durumRef && durumRef.ekstreler) || [];
      for (i = 0; i < l.length; i++) if (l[i].id === id && l[i].odeme) {
        var p = GG.kart.odemeParcalari ? GG.kart.odemeParcalari(l[i].odeme) : [];
        return (p.length && p[p.length - 1].tarih) || l[i].odeme.tarih || s.vade;
      }
    }
    return s.vade;
  }
  function gizliMi(s) { return !!(s.ek && s.ek.sifir) && s.tutarK === 0; }
  function yonMetni(m) {
    if (m.donem.bugunIcinde) return null;
    return m.donem.bitis < bugunRef ? 'gecmis' : 'gelecek';
  }

  /* ---------- satır ---------- */
  function rowHTML(s, bekleyen) {
    var gelir = s.tur === 'gelir', k = kategori(s.kategoriId);
    var ek = s.ek || {};
    var chip = '';
    if (s.kaynak === 'gerceklesme') {
      if (s.kategoriId === 'kredi' && ek.toplam) chip += '<span class="chip">' + ek.sira + '/' + ek.toplam + '</span>';
      else if (ek.siklik && GG.sabitler.SIKLIKLAR[ek.siklik]) chip += '<span class="chip">' + esc(GG.sabitler.SIKLIKLAR[ek.siklik].ad) + '</span>';
    }
    if (ek.degistirildi) chip += '<span class="chip">Değiştirildi</span>';
    if (s.planli && bekleyen) chip += '<span class="chip">Planlı</span>';
    var amt, sub, btn = '';
    var odendiCizgi = !!canli[s.anahtar] && s.durum === 'tamam';
    if (bekleyen && !odendiCizgi) {
      sub = kisa(s.vade) + ' · ' + GG.tarih.gunMetni(s.vade, bugunRef);
      if (s.tutarYok) amt = '<span class="amt muted" style="font-size:var(--fs-sub);font-weight:400">' + ic('warn', 16) + 'Tutar yok</span>';
      else if (s.tahmini) amt = '<span class="amt yaklasik">yaklaşık ' + tl(s.tutarK) + '</span>';
      else amt = '<span class="amt ' + (gelir ? 'pos' : '') + '">' + (gelir ? '+' : '−') + tl(s.tutarK) + '</span>';
      var kapi = s.kaynak === 'ekstre' ? odemeKapisi(s) : null;
      if (s.kaynak === 'ekstre' && !ek.kesildi) {
        btn = '<span class="kesilir">' + esc(kesimMetni(ek.kesimTarihi || s.vade)) + '</span>';
      } else if (kapi) {
        btn = '<span class="kesilir">' + esc(kapi.mesaj || 'Bu ekstre yarın kesinleşir.') + '</span>';
      } else if (s.kaynak === 'gerceklesme' && (s.tutarYok || s.tahmini)) {
        btn = '<button class="paybtn fill press" type="button" data-act="tutar" aria-label="' + esc(satirAdi(s)) + ' için tutar gir"><span class="lbl">Tutar gir</span></button>';
      } else {
        btn = '<button class="paybtn press" type="button" data-act="ode" aria-label="' + esc(satirAdi(s)) + ' ' + (gelir ? 'geldi' : 'ödendi') + ' olarak işaretle"><span class="lbl">' + (gelir ? 'Geldi' : 'Ödendi') + '</span><span class="ck"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></span></button>';
      }
    } else {
      sub = (gelir ? 'Geldi' : 'Ödendi') + ' · ' + kisa(odemeTarihi(s));
      amt = '<span class="amt ' + (gelir ? 'pos' : 'neg') + '">' + (gelir ? '+' : '−') + tl(s.tutarK) + '</span>';
    }
    var ok = odendiCizgi ? '<div class="okline"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>' + (gelir ? 'Geldi' : 'Ödendi') + '</div>' : '';
    var kaydirilir = s.kaynak !== 'ekstre';
    var acts = kaydirilir ? '<div class="acts"><button type="button" class="swb e" data-a="edit">' + ic('edit', 20) + 'Düzenle</button><button type="button" class="swb s" data-a="del">' + ic('trash', 20) + 'Sil</button></div>' : '';
    return '<li class="row sw stg' + (odendiCizgi ? ' paid' : '') + '" data-key="' + esc(s.anahtar) + '" data-kaynak="' + s.kaynak + '">' + acts +
      '<div class="rc"><div class="row-main" role="button" tabindex="0" data-open="' + esc(s.anahtar) + '" aria-label="' + esc(satirAdi(s)) + ', ayrıntıyı aç">' + ui.rozet(k) +
      '<div class="rt"><b>' + esc(satirAdi(s)) + chip + '</b><small>' + esc(sub) + '</small></div>' + amt + '</div>' + btn + ok + '</div></li>';
  }

  function listeCiz(m) {
    if (kaydir) kaydir.kapat();
    var bek = [], yap = [];
    m.bekleyenler.forEach(function (s) { bek.push(s); });
    m.yapilanlar.forEach(function (s) { if (gizliMi(s)) return; if (canli[s.anahtar]) bek.push(s); else yap.push(s); });
    if (bek.length > m.bekleyenler.length) bek.sort(function (a, b) { return a.vade < b.vade ? -1 : a.vade > b.vade ? 1 : 0; });
    var simdi = m.donem.bugunIcinde, ayB = GG.tarih.AY_BULUNMA[ayNo(m.donem.anahtar)];
    var bos = simdi ? 'Bu ay ödenecek bir şey kalmadı.' : 'Bu dönemde ödenecek bir şey yok.';
    var ipucu = '';
    if (simdi && ayarRef && !ayarRef.ipucuGosterildi && (bek.length + yap.length) > 0) {
      ipucu = '<div class="card ycard stg" data-key="ipucu"><div class="rt"><small style="color:var(--tx2)">İpucu: bir satıra dokunun; düzenlemek ve silmek için sola kaydırın ya da basılı tutun.</small></div><div class="ycol"><button type="button" class="rel mavi press" data-ipucu>Tamam</button></div></div>';
    }
    var html = ipucu + (bek.length
      ? '<ul class="group stg" data-key="bek">' + bek.map(function (s) { return rowHTML(s, true); }).join('') + '</ul>'
      : '<div class="group stg" data-key="bekbos"><div class="empty">' + bos + '</div></div>') +
      '<div class="sh-title stg" data-key="yapb"><h2 class="h2">' + (simdi ? 'Bu ay yapılanlar' : esc(ayB) + ' yapılanlar') + '</h2><button type="button" class="rel press" data-search aria-label="Kayıtlarda ara">Ara</button></div>' +
      (yap.length
        ? '<ul class="group stg" data-key="yap">' + yap.map(function (s) { return rowHTML(s, false); }).join('') + '</ul>'
        : '<div class="group stg" data-key="yapbos"><div class="empty">' + (simdi ? 'Kayıt eklemek için “Kayıt ekle” düğmesine dokunun.' : 'Bu dönemde kayıt yok.') + '</div></div>');
    if (html === sonListe) return;   /* değişmeyen liste yeniden yamanmaz (2.000 kayıtta akıcılık) */
    sonListe = html;
    ui.yamala(byId('listView'), html);
  }

  /* ---------- takvim ---------- */
  function takvimCiz(m) {
    var g = m.takvim, gunler = {};
    if (!g.length) { ui.yamala(byId('calView'), ''); return; }
    if (!takvimGun || takvimGun < m.donem.baslangic || takvimGun > m.donem.bitis) takvimGun = m.donem.bugunIcinde ? bugunRef : m.donem.baslangic;
    var hd = GG.tarih.GUN_KISA.map(function (d) { return '<span class="cap" style="font-weight:510">' + d + '</span>'; }).join('');
    var cells = '';
    for (var i = 0; i < g[0].haftaGunu; i++) cells += '<span></span>';
    g.forEach(function (d) {
      gunler[d.tarih] = d;
      var gorunen = d.anahtarlar.filter(function (a) { return !!sayimlar[a]; });
      var dots = gorunen.slice(0, 3).map(function (a) {
        var s = sayimlar[a]; if (!s) return '';
        var renk = s.tur === 'gelir' ? 'var(--green)' : s.durum === 'tamam' ? 'var(--red)' : s.gunFarki <= 3 ? 'var(--orange)' : 'var(--tx2)';
        return '<i style="background:' + renk + '"></i>';
      }).join('');
      var lab = GG.tarih.kisaTarih(d.tarih) + (d.bugun ? ', bugün' : '') + (gorunen.length ? ', ' + gorunen.length + ' kayıt' : '');
      cells += '<button type="button" class="day press' + (d.bugun ? ' today' : '') + '" data-d="' + d.tarih + '" aria-pressed="' + (d.tarih === takvimGun) + '" aria-label="' + esc(lab) + '">' + d.gun + '<span class="dots">' + dots + '</span></button>';
    });
    var sec = gunler[takvimGun], liste;
    var secSay = sec ? sec.anahtarlar.map(function (a) { return sayimlar[a]; }).filter(Boolean) : [];
    if (secSay.length) {
      liste = '<ul class="group" style="margin-top:14px" data-key="clist">' + secSay.map(function (s) {
        var gelir = s.tur === 'gelir', k = kategori(s.kategoriId);
        var durumM = gelir ? (s.durum === 'tamam' ? 'Geldi' : 'Gelecek') : (s.durum === 'tamam' ? 'Ödendi' : 'Ödenecek');
        var a = s.tutarYok ? '<span class="muted" style="font-size:var(--fs-sub);font-weight:400">' + ic('warn', 16) + 'Tutar yok</span>' : (s.tahmini ? 'yaklaşık ' : (gelir ? '+' : '−')) + tl(s.tutarK);
        return '<li class="row" data-key="' + esc(s.anahtar) + '"><div class="row-main" role="button" tabindex="0" data-open="' + esc(s.anahtar) + '" aria-label="' + esc(satirAdi(s)) + ', ayrıntıyı aç">' + ui.rozet(k) +
          '<div class="rt"><b>' + esc(satirAdi(s)) + '</b><small>' + durumM + ' · ' + esc(kisa(s.vade)) + '</small></div><span class="amt ' + (gelir ? 'pos' : s.durum === 'tamam' ? 'neg' : '') + '">' + a + '</span></div></li>';
      }).join('') + '</ul>';
    } else {
      liste = '<div class="group" style="margin-top:14px" data-key="cbos"><div class="empty">' + esc(GG.tarih.kisaTarih(takvimGun)) + ' için kayıt yok.</div></div>';
    }
    ui.yamala(byId('calView'), '<div class="card cal" data-key="cal"><div class="cal-h">' + hd + '</div><div class="cal-g">' + cells + '</div></div>' + liste);
  }

  /* ---------- üst kısım ---------- */
  function ustCiz(m, ilk) {
    var d = m.donem, yon = yonMetni(m), ayI = ayNo(d.anahtar);
    ui.yamala(byId('donemBaslik'), esc(d.baslik) + ' <small>' + d.yil + '</small>');
    byId('periodLbl').textContent = d.bugunIcinde ? d.aralikMetni + ' · bugün ' + GG.tarih.kisaTarih(bugunRef) : d.aralikMetni;
    byId('donemBugun').hidden = d.bugunIcinde;
    byId('donemOnce').setAttribute('aria-label', 'Önceki ay: ' + GG.tarih.ayAdi(GG.donem.komsu(d.anahtar, -1), bugunRef));
    byId('donemSonra').setAttribute('aria-label', 'Sonraki ay: ' + GG.tarih.ayAdi(GG.donem.komsu(d.anahtar, 1), bugunRef));
    var lbl = yon === 'gecmis' ? GG.tarih.AY_BULUNMA[ayI] + ' kalan' : yon === 'gelecek' ? GG.tarih.AY_BULUNMA[ayI] + ' kalacak' : 'Bu ay elinizde kalacak';
    ui.yamala(byId('heroLbl'), '<i class="kd"></i>' + esc(lbl));
    byId('odenecekBaslik').textContent = d.bugunIcinde ? 'Bu ay ödenecekler' : GG.tarih.AY_BULUNMA[ayI] + ' ödenecekler';
    if (ilk) ['hNum', 'tIn', 'tOut', 'lgO', 'tUp'].forEach(function (id) { ui.sayacSifirla(byId(id)); });
    ui.sayac(byId('hNum'), m.kalanK, { mod: 'k' });
    ui.sayac(byId('tIn'), m.gelenK, { mod: 'arti' });
    ui.sayac(byId('tOut'), m.harcananK, { mod: 'eksi' });
    ui.sayac(byId('lgO'), m.odenecekK, { mod: 'tl' });
    /* KABUL DÜŞÜK-4: "Yaklaşan N ödeme" yalnız giderleri sayar (sayım, para hesabı değil) */
    var yk = null, ysay = 0;
    m.bekleyenler.forEach(function (x) { if (x.tur !== 'gider') return; ysay++; if (!yk || x.gunFarki < yk.gunFarki) yk = x; });
    ui.sayac(byId('tUp'), ysay, { mod: 'n' });
    byId('tUpCap').textContent = yk ? 'En yakını ' + kisa(yk.vade) + ', ' + GG.tarih.gunMetni(yk.vade, bugunRef) : 'Bu dönemde ödeme kalmadı';
    var y = d.yuzde, ek = GG.tarih.sayiEki(y, 'iyelik');
    var arc = byId('mArc');
    arc.setAttribute('data-p', y);
    arc.style.strokeDashoffset = 100 - y;
    byId('mPct').textContent = '%' + y;
    byId('mCap').textContent = 'Dönemin %' + y + ek + ' geçti';
    byId('mRing').setAttribute('aria-label', 'Dönemin yüzde ' + y + ek + ' geçti');
    /* çubuk: yalnız görsel oran (harcanan, ödenecek, kalan) */
    [['bS1', m.harcananK], ['bS2', m.odenecekK], ['bS3', m.kalanK > 0 ? m.kalanK : 0]].forEach(function (p) {
      var e = byId(p[0]), v = p[1], ch = e._v != null && e._v !== v;
      e.style.flex = v + ' 1 0%'; e.style.display = v > 0 ? '' : 'none';
      if (ch && !RM() && e.animate) e.animate([{ transform: 'scaleX(.9)' }, { transform: 'scaleX(1)' }], { duration: 320, easing: 'cubic-bezier(.2,.8,.2,1)' });
      e._v = v;
    });
    byId('hBarA').setAttribute('aria-label', 'Harcanan ' + tl(m.harcananK) + ', ödenecek ' + tl(m.odenecekK) + ', kalan ' + (m.kalanK < 0 ? 'eksi ' : '') + tl(m.kalanK));
    ui.sigdir($('#hero .stats'));
  }

  function uyariCiz(m) {
    var h = '';
    /* kayıtlar kalıcı yazılamıyorsa (IndexedDB yok, bellek modu) ya da açılışta bozuk öğe bulunduysa sakin bilgi */
    var kalici = true, sorun = 0;
    try { kalici = GG.depo.kaliciMi ? GG.depo.kaliciMi() : true; } catch (e) { kalici = true; }
    try { sorun = GG.depo.sorunlar ? (GG.depo.sorunlar() || []).length : 0; } catch (e) { sorun = 0; }
    if (!kalici) {
      h += '<div class="card ycard stg" data-key="bellek" role="status">' + ui.rozet({ simge: 'info', renk: '#8E8E93' }) + '<div class="rt"><small style="color:var(--tx)">Kayıtlar bu cihaza kaydedilemiyor. Gizli pencere kullanıyorsanız normal pencerede açın.</small></div></div>';
    }
    if (sorun) {
      h += '<div class="card ycard stg" data-key="sorun" role="status">' + ui.rozet({ simge: 'info', renk: '#8E8E93' }) + '<div class="rt"><small style="color:var(--tx)">' + sorun + ' kayıt okunamadığı için gösterilmiyor. Eski yedeklerinizi silmeyin.</small></div></div>';
    }
    if (m.uyari) {
      var n = m.uyari.gunFarki, s = m.uyari.sayim;
      var bas = n < 0 ? 'Ödeme ' + (-n) + ' gün gecikti' : n === 0 ? 'Bugün ödeme var' : n + ' gün içinde ödeme var';
      h += '<div class="alert stg" role="group" data-key="uyari" data-open="' + esc(s.anahtar) + '"><span class="ic">' + ic('bell', 24) + '</span><div><b>' + esc(bas) + '</b><span class="sec" style="color:var(--tx)">' + esc(satirAdi(s)) + ' · <span class="tn">' + tl(s.tutarK) + '</span> · ' + esc(kisa(s.vade)) + '</span></div></div>';
    }
    if (m.donem.bugunIcinde) {
      var yd = null;
      try { yd = GG.donem.yedekDurumu(ayarRef, bugunRef); } catch (e) { yd = null; }
      if (yd && yd.uyar) {
        h += '<div class="card ycard stg" data-key="yedek">' + ui.rozet({ simge: 'backup', renk: '#0A84FF' }) + '<div class="rt"><b>' + esc(yd.metin) + '</b></div><div class="ycol"><button type="button" class="rel mavi press" data-yedek>Yedek al</button></div></div>';
      }
      var gizli = false;
      try { gizli = localStorage.getItem('gg-kalicilik-goruldu') === '1'; } catch (e) { gizli = false; }
      if (kalici && kalicilik && kalicilik !== 'verildi' && !gizli) {
        h += '<div class="card ycard stg" data-key="kalici">' + ui.rozet({ simge: 'info', renk: '#8E8E93' }) + '<div class="rt"><small style="color:var(--tx)">Kayıtlarınızın silinmemesi için telefonun onayı gerekiyor.</small></div><div class="ycol"><button type="button" class="rel mavi press" data-kalici>Onay iste</button></div></div>';
      }
    }
    ui.yamala(byId('alertHost'), h);
  }

  function ciz(mdl, neden) {
    var t0 = performance.now();
    durumRef = mdl.durum; bugunRef = mdl.bugun;
    var s = mdl.ayarlar.ayBaslangicGunu || 1;
    var anahtar = donem || GG.donem.anahtar(bugunRef, s);
    var m = GG.donem.ozet(durumRef, anahtar, bugunRef);
    ayarRef = mdl.ayarlar;
    M = m;
    sayimlar = {};
    m.bekleyenler.forEach(function (x) { sayimlar[x.anahtar] = x; });
    /* H-Ş22 Y3: ek.sifir işaretli 0 TL'lik sayım yalnız kategori dağılımı taşır; listede ve takvimde gösterilmez */
    m.yapilanlar.forEach(function (x) { if (!gizliMi(x)) sayimlar[x.anahtar] = x; });
    ustCiz(m, neden && neden.ilk);
    uyariCiz(m);
    if (!listeBekle) { if (gorunum === 0) listeCiz(m); else takvimCiz(m); }
    olcumler.push(performance.now() - t0);
    if (olcumler.length > 50) olcumler.shift();
  }

  /* ---------- işlemler ---------- */
  function sayimAc(anahtar) {
    var s = sayimlar[anahtar]; if (!s) return;
    if (s.kaynak === 'kayit') GG.ekran.eylem('kayit', 'ayrinti', { kaynak: 'kayit', id: s.kaynakId });
    else if (s.kaynak === 'gerceklesme') GG.ekran.eylem('kayit', 'ayrinti', { kaynak: 'duzenli', id: s.kaynakId, ay: s.ay });
    else GG.ekran.eylem('kartlar', 'ekstreAyrintisi', { kartId: s.kaynakId, ay: s.ay });
  }
  function odeUretici(s) {
    if (s.kaynak === 'kayit') return function (ham, o) { return GG.islemler.planliyiTamamla(ham, s.kaynakId, o); };
    if (s.kaynak === 'gerceklesme') return function (ham, o) { return GG.islemler.duzenliOde(ham, s.kaynakId, s.ay, s.tutarK, o); };
    return function (ham, o) { return GG.islemler.ekstreOde(ham, s.kaynakId, s.ay, { tur: 'tamami' }, o); };
  }
  function ode(anahtar, btn) {
    var s = sayimlar[anahtar]; if (!s || kilit) return;
    kilit = true; ui.titret();
    if (btn) btn.classList.add('morph');
    listeBekle = true;
    ui.isle(odeUretici(s)).then(function (sonuc) {
      if (sonuc) {
        canli[anahtar] = true;
        setTimeout(function () { delete canli[anahtar]; GG.ekran.kirlet(); }, RM() ? 400 : 1250);
      } else if (btn) btn.classList.remove('morph');
      setTimeout(function () { listeBekle = false; kilit = false; GG.ekran.kirlet(); }, RM() ? 0 : 620);
    });
  }
  function odenmediYap(s) {
    var ur = s.kaynak === 'ekstre'
      ? function (ham, o) { return GG.islemler.ekstreOdemeSil(ham, s.kaynakId, s.ay, o); }
      : function (ham, o) { return GG.islemler.duzenliOdemeSil(ham, s.kaynakId, s.ay, o); };
    ui.isle(ur);
  }
  function kaynakParam(s) {
    return s.kaynak === 'kayit' ? { kaynak: 'kayit', id: s.kaynakId } : { kaynak: 'duzenli', id: s.kaynakId, ay: s.ay };
  }
  function menuAc(row) {
    var s = sayimlar[row.getAttribute('data-key')]; if (!s) return;
    var gelir = s.tur === 'gelir', bek = s.durum === 'bekliyor', o = [];
    if (s.kaynak === 'ekstre') {
      if (bek && s.ek && s.ek.kesildi && !odemeKapisi(s)) o.push({ anahtar: 'ode', etiket: 'Ödendi yap', ikon: 'check' });
      if (!bek) o.push({ anahtar: 'odenmedi', etiket: 'Ödenmedi yap', ikon: 'x' });
      o.push({ anahtar: 'ac', etiket: 'Ekstreyi aç', ikon: 'card' });
      o.push({ anahtar: 'ics', etiket: 'Takvime ekle', ikon: 'cal' });
    } else {
      o.push({ anahtar: 'edit', etiket: 'Düzenle', ikon: 'edit' });
      o.push({ anahtar: 'dup', etiket: 'Aynısını ekle', ikon: 'plus' });
      if (bek && !s.tutarYok && !s.tahmini) o.push({ anahtar: 'ode', etiket: gelir ? 'Geldi yap' : 'Ödendi yap', ikon: 'check' });
      if (!bek && s.kaynak === 'gerceklesme') o.push({ anahtar: 'odenmedi', etiket: gelir ? 'Gelmedi yap' : 'Ödenmedi yap', ikon: 'x' });
      if (bek || s.kaynak === 'gerceklesme') o.push({ anahtar: 'ics', etiket: 'Takvime ekle', ikon: 'cal' });
      o.push({ anahtar: 'del', etiket: 'Sil', ikon: 'trash', yikici: true });
    }
    ui.baglam.ac(row, o).then(function (c) {
      if (!c) return;
      var p = kaynakParam(s);
      if (c === 'edit') GG.ekran.eylem('kayit', 'duzenle', p);
      else if (c === 'dup') GG.ekran.eylem('kayit', 'kopya', p);
      else if (c === 'ode') ode(s.anahtar, $('[data-act="ode"]', row));
      else if (c === 'odenmedi') odenmediYap(s);
      else if (c === 'ac') sayimAc(s.anahtar);
      else if (c === 'ics') GG.ekran.eylem('kayit', 'takvim', s.kaynak === 'ekstre' ? { kaynak: 'ekstre', kartId: s.kaynakId, ay: s.ay } : p);
      else if (c === 'del') GG.ekran.eylem('kayit', 'sil', p);
    });
  }
  function gecerliAnahtar() {
    var s = (ayarRef && ayarRef.ayBaslangicGunu) || 1;
    return donem || GG.donem.anahtar(GG.ekran.bugun(), s);
  }
  function donemeGit(yeni, yon) {
    var s = (ayarRef && ayarRef.ayBaslangicGunu) || 1;
    var bugunA = GG.donem.anahtar(GG.ekran.bugun(), s);
    donem = !yeni || yeni === bugunA ? null : yeni;
    takvimGun = null;
    GG.ekran.kirlet();
    var sc = byId('s0');
    setTimeout(function () { if (sc.scrollTop > 0) sc.scrollTop = 0; ui.girisAnimasyonu(sc, yon || 1); }, 0);
  }
  function tiklama(e) {
    if (e.target.closest('[data-search]')) { GG.ekran.eylem('kayit', 'ara', {}); return; }
    if (e.target.closest('[data-yedek]')) { GG.ekran.eylem('ayarlar', 'yedekAl', {}); return; }
    if (e.target.closest('[data-kalici]')) {
      /* KABUL DÜŞÜK-9: onay istenir; verilmezse bir daha sorulmaz, kart gizlenir */
      var bitti = function (v) {
        if (v) kalicilik = 'verildi';
        else { try { localStorage.setItem('gg-kalicilik-goruldu', '1'); } catch (x) { /* yok */ } ui.toast('Telefon onay vermedi. Düzenli yedek alın.'); }
        GG.ekran.kirlet();
      };
      try { GG.pwa.kaliciDepolamaIste().then(bitti, function () { bitti(false); }); } catch (x) { bitti(false); }
      return;
    }
    if (e.target.closest('[data-ipucu]')) { ui.ayarYaz({ ipucuGosterildi: true }); return; }
    var row = e.target.closest('li.row');
    var b = e.target.closest('[data-act]');
    if (b && row) {
      var s = sayimlar[row.getAttribute('data-key')]; if (!s) return;
      if (b.getAttribute('data-act') === 'tutar') GG.ekran.eylem('kayit', 'tutarGir', { duzenliId: s.kaynakId, ay: s.ay });
      else ode(s.anahtar, b);
      return;
    }
    var o = e.target.closest('[data-open]');
    if (o) sayimAc(o.getAttribute('data-open'));
  }

  GG.ekran.kaydet('buAy', {
    sekme: 0,
    kok: '#s0',
    baslik: function () { return M ? M.donem.baslik + ' ' + M.donem.yil : 'Bu Ay'; },
    kur: function () {
      gorunumSeg = ui.segment(byId('viewSeg'), [{ etiket: 'Liste' }, { etiket: 'Takvim' }], 0, function (i) {
        gorunum = i;
        var l = byId('listView'), c = byId('calView');
        l.hidden = i === 1; c.hidden = i === 0;
        if (M) { if (i === 0) listeCiz(M); else takvimCiz(M); }
        var el = i === 1 ? c : l; el.classList.remove('xfade'); void el.offsetWidth; el.classList.add('xfade');
      });
      kaydir = ui.kaydirma(byId('listView'), {
        secici: 'li.row.sw',
        izinli: function (row) { return row.getAttribute('data-kaynak') !== 'ekstre'; },
        duzenle: function (k) { var s = sayimlar[k]; if (s) GG.ekran.eylem('kayit', 'duzenle', kaynakParam(s)); },
        sil: function (k) { var s = sayimlar[k]; if (s) GG.ekran.eylem('kayit', 'sil', kaynakParam(s)); },
        uzunBas: menuAc
      });
      byId('listView').addEventListener('click', tiklama);
      byId('alertHost').addEventListener('click', tiklama);
      var klavye = function (e) {
        if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[data-open]')) { e.preventDefault(); sayimAc(e.target.getAttribute('data-open')); }
      };
      byId('listView').addEventListener('keydown', klavye);
      byId('calView').addEventListener('keydown', klavye);
      byId('calView').addEventListener('click', function (e) {
        var o = e.target.closest('[data-open]'); if (o) { sayimAc(o.getAttribute('data-open')); return; }
        var b = e.target.closest('.day'); if (!b) return;
        takvimGun = b.getAttribute('data-d'); if (M) takvimCiz(M);
      });
      byId('donemOnce').addEventListener('click', function () { ui.titret(); donemeGit(GG.donem.komsu(gecerliAnahtar(), -1), -1); });
      byId('donemSonra').addEventListener('click', function () { ui.titret(); donemeGit(GG.donem.komsu(gecerliAnahtar(), 1), 1); });
      byId('donemBugun').addEventListener('click', function () { ui.titret(); var y = M && M.donem.bitis < GG.ekran.bugun() ? 1 : -1; donemeGit(null, y); });
      window.addEventListener('gg:kalicilik', function (e) { kalicilik = e.detail && e.detail.kalicilik; GG.ekran.kirlet(); });
    },
    ciz: ciz,
    eylemler: {
      donemeGit: function (p) { donemeGit(p.donem || null, 1); },
      gorunenDonem: function () { return M ? M.donem.anahtar : null; },
      olcum: function () { return olcumler.slice(); }
    }
  });
})();
