/* Gelir Gider Takip - kayıt ekranı (ARAYÜZ-1): ekleme/düzenleme paneli, ayrıntı paneli, arama ve toplu silme,
   silme akışları, takvime ekle. PROTO openEntry / entryUpd / trySave / commitSave / renderDetail / renderSearch.
   Para hesabı yok: tutar GG.para ile ayrıştırılır, GG.dogrula ile doğrulanır, önizleme GG.taksit'ten gelir. */
(function () {
  'use strict';
  var GG = (window.GG = window.GG || {});
  var ui = GG.ui;
  var $ = ui.$, $$ = ui.$$, esc = ui.esc, ic = ui.ikon;
  var byId = function (id) { return document.getElementById(id); };
  var RM = function () { return ui.hareketAz(); };
  var GECIKME = function () { return RM() ? 0 : 270; };

  function durum() { return GG.depo.durum(); }
  function bugun() { return GG.ekran.bugun(); }
  function ortam() { return { bugun: bugun(), simdi: new Date().toISOString(), yeniId: GG.sema.yeniId }; }
  function bul(dizi, id) { for (var i = 0; i < (dizi || []).length; i++) if (dizi[i].id === id) return dizi[i]; return null; }
  function kategori(id) { return GG.sabitler.kategori(durum(), id) || { id: id, ad: '', simge: 'dots', renk: '#6E7681' }; }
  function tl(k) { return GG.para.tl(k, { isaret: 'yok' }); }
  function tlTam(k) { return GG.para.tl(k, { isaret: 'yok', kurusHep: true }); }
  function tarihYazi(t) { var p = GG.tarih.parcala(t); return p.gun + ' ' + GG.tarih.AY_ADLARI[p.ay - 1] + ' ' + p.yil; }
  /* düzeltmeli/iadeli kart kaydında etkin tutar: çekirdek (MIMARI B.2) */
  function etkinK(kayit) { return GG.kart.kayitEtkinK(kayit); }
  function hazirlar(tur) {
    var H = GG.sabitler.HAZIR_KALEMLER;
    if (Array.isArray(H)) return H.filter(function (h) { return h.tur === tur; });
    return (H && H[tur]) || [];
  }
  function kategoriler(tur) {
    return (durum().kategoriler || []).filter(function (k) { return k.tur === tur; })
      .slice().sort(function (a, b) { return (a.sira || 0) - (b.sira || 0); });
  }
  function kartlar() { try { return GG.kart.secilebilirKartlar(durum()); } catch (e) { return []; } }
  function hatirlatmaGunleri() { return (GG.sabitler.SINIR && GG.sabitler.SINIR.HATIRLATMA_GUNLERI) || [1, 3, 7, 14]; }
  function zamanYazi(iso) {
    var d = new Date(iso); if (isNaN(d)) return '—';
    var t = GG.tarih.cihazBugun(d), b = bugun();
    var hm = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
    if (t === b) return 'Bugün ' + hm;
    if (GG.tarih.gunFarki(t, b) === 1) return 'Dün ' + hm;
    return GG.tarih.kisaTarih(t, b) + ' ' + hm;
  }
  ui.zamanYazi = zamanYazi;

  /* =====================================================================
     KAYIT PANELİ
     ===================================================================== */
  var P = null;   // panel
  var E = null;   // form durumu
  var QUICK = [1, 2, 3, 4, 5, 6, 9, 12];
  var taslakT = null;

  function bosForm() {
    var b = bugun();
    return {
      mod: 'yeni', kaynak: null, duzenleId: null, ay: null, planId: null, id: null,
      tur: 'gider', metin: '', kategoriId: null, odeme: 'nakit',
      n: 1, diger: false, kampanya: 0, erteleme: 0, ilkEkstre: null, faizli: false, aylikMetni: '', baslamis: false, siradaki: 2, nakitAvans: false,
      tarih: b, takvimAy: GG.tarih.ayOf(b),
      hazir: null, duzenliMi: false, dzAd: '', siklik: 'aylik', gun: 1, degisken: false, dzIlkAy: null, bitisAdet: null, bitisDiger: false,
      etiketler: [], not: '', taksitAd: '', orijinal: null, kartKaydi: false, odenmis: false, catGoster: true,
      kaydediliyor: false, yineleOK: false, odenmisOK: false, kapsam: null, taslak: false
    };
  }

  function govdeHTML() {
    return '' +
      '<p class="cap taslakcap" id="eTaslak" hidden>Yarım kalan kayıt</p>' +
      '<div class="seg not-bill edit-hide plan-hide" id="typeSeg" role="radiogroup" aria-label="Kayıt türü"></div>' +
      '<div class="not-bill edit-hide plan-hide" id="readyBox">' +
        '<button type="button" class="linkrow press" id="readyRow" aria-expanded="false"><span>Hazır kalemden ekle</span><span data-ic="chev"></span></button>' +
        '<div class="fold" id="readyFold"><div><div class="chips" id="readyChips" role="group" aria-label="Hazır kalemler"></div></div></div>' +
      '</div>' +
      '<div class="fold" id="recFold"><div class="recpanel">' +
        '<b id="recTitle">Düzenli kalem</b>' +
        '<div class="dzyeni"><div class="lblh">Sıklık</div><div class="chips" id="rfChips" role="radiogroup" aria-label="Sıklık"></div></div>' +
        '<button type="button" class="linkrow press" id="dayRow" aria-expanded="false"><span>Gün: <b id="dayLab">1</b></span><span data-ic="chev"></span></button>' +
        '<div class="fold" id="dayFold"><div><div class="daygrid" id="dayGrid"></div></div></div>' +
        '<div class="fielderr" id="eGunErr"></div>' +
        '<div class="dzyeni">' +
          '<button type="button" class="linkrow press" id="dzIlkRow" aria-expanded="false" hidden><span>İlk ödeme ayı: <b id="dzIlkLab"></b></span><span data-ic="chev"></span></button>' +
          '<div class="fold" id="dzIlkFold"><div><div class="chips" id="dzIlkChips" role="radiogroup" aria-label="İlk ödeme ayı"></div></div></div>' +
          '<div class="lblh">Bitiş</div><div class="chips" id="bitChips" role="radiogroup" aria-label="Bitiş"></div>' +
          '<div class="steprow" id="bitStep" hidden><span id="bitStepLab">Kaç ay sürecek</span><div class="stepper"><button type="button" class="press" data-bs="-" aria-label="Azalt">−</button><b id="bitV" aria-live="polite">18</b><button type="button" class="press" data-bs="+" aria-label="Artır">+</button></div></div>' +
          '<p class="cap" id="bitNot" style="margin-top:6px"></p>' +
        '</div>' +
        '<button type="button" class="swrow press" role="switch" aria-checked="false" id="swVar"><span>Tutar her ay değişir</span><span class="sw2"><i></i></span></button>' +
      '</div></div>' +
      '<div id="adBox" hidden><div class="lblh">Adı</div><input class="field" id="eAd" maxlength="40" autocomplete="off" aria-label="Adı" aria-describedby="eAdErr"><div class="fielderr" id="eAdErr"></div></div>' +
      '<div class="plan-hide"><div class="amt-wrap" id="eWrap"><div class="amt-disp empty-v" id="eDisp" tabindex="-1" role="group" aria-label="Tutar, lira" aria-describedby="eErr" aria-live="polite"><span id="eAmt">0</span><span class="cur">TL</span></div><button type="button" class="clr press" id="eClr" aria-label="Tutarı temizle" hidden data-ic="x"></button></div>' +
      '<div class="fielderr" id="eErr"></div><div class="cap" id="eHint" aria-live="polite" style="min-height:20px;text-align:center"></div><div class="cap" id="amtLbl" hidden style="text-align:center">Aylık taksit tutarı</div>' +
      '<div class="keys" id="eKeys"></div></div>' +
      '<div class="not-bill" id="catBox"><div class="lblh">Kategori</div><div class="cats" id="eCats" role="radiogroup" aria-label="Kategori"></div><div class="fielderr" id="eCatErr"></div></div>' +
      '<div class="not-bill edit-hide plan-hide dz-hide" id="payBox"><div class="lblh">Ödeme şekli</div><div class="pays" id="ePays" role="radiogroup" aria-label="Ödeme şekli"></div><div class="fielderr" id="ePayErr"></div>' +
        '<div class="fold" id="taksitFold"><div>' +
          '<div class="lblh">Taksit sayısı</div>' +
          '<div class="chips" id="tChips" role="radiogroup" aria-label="Taksit sayısı"></div>' +
          '<div class="steprow" id="stepRow" hidden><span>Taksit sayısını seçin</span><div class="stepper"><button type="button" class="press" data-st="n-" aria-label="Taksiti azalt">−</button><b id="stepV" aria-live="polite">7</b><button type="button" class="press" data-st="n+" aria-label="Taksiti artır">+</button></div></div>' +
          /* son kabul: nakit avans taksit satırının yanında, görünür */
          '<button type="button" class="swrow press" role="switch" aria-checked="false" id="swNakit"><span>Nakit avans</span><span class="sw2"><i></i></span></button>' +
          '<div class="cap" id="nakitNote" hidden>Karttan nakit çektiniz. Gelir sayılmaz; taksitleri kart borcuna yazılır.</div>' +
          '<div class="prev" id="tPrev" aria-live="polite"></div>' +
          '<div id="taksitAdBox"><div class="lblh">Ne aldınız? (isteğe bağlı)</div><input class="field" id="eTaksitAd" maxlength="40" autocomplete="off" placeholder="Örnek: Buzdolabı" aria-label="Ne aldınız"></div>' +
          '<button type="button" class="linkrow press" id="fpRow" aria-expanded="false"><span>İlk ödeme: <b id="fpLabel"></b></span><span data-ic="chev"></span></button>' +
          '<div class="fold" id="monthFold"><div><div class="chips" id="mChips" role="radiogroup" aria-label="İlk ödeme ayı"></div><div class="cap" id="fpNote" style="margin:8px 0 4px">İlk ödeme ayını değiştirebilirsiniz.</div></div></div>' +
          '<button type="button" class="disc press" id="discBtn" aria-expanded="false" aria-controls="discFold"><span>Kampanya / farklı durum</span><span data-ic="chev"></span></button>' +
          '<div class="fold" id="discFold"><div class="discin">' +
            '<div class="lblh">İlk ödemeyi ertele</div><div class="chips" id="dChips" role="radiogroup" aria-label="Erteleme"></div>' +
            '<div class="lblh">Kampanya ek taksiti</div><div class="chips" id="xChips" role="radiogroup" aria-label="Ek taksit"></div>' +
            '<button type="button" class="swrow press" role="switch" aria-checked="false" id="swFaiz"><span>Faizli taksit</span><span class="sw2"><i></i></span></button>' +
            '<div class="fold" id="faizFold"><div><div class="cap">Bankanın söylediği aylık taksit (TL)</div><input class="field" id="faizIn" inputmode="decimal" placeholder="Örnek: 1.050" autocomplete="off" aria-label="Bankanın söylediği aylık taksit tutarı"></div></div>' +
            '<button type="button" class="swrow press" role="switch" aria-checked="false" id="swStart"><span>Bu taksit zaten başladı</span><span class="sw2"><i></i></span></button>' +
            '<div class="fold" id="startFold"><div><div class="cap">Aylık taksit tutarını yazın.</div><div class="steprow"><span>Sıradaki taksit</span><div class="stepper"><button type="button" class="press" data-st="s-" aria-label="Azalt">−</button><b id="seqV">2</b><button type="button" class="press" data-st="s+" aria-label="Artır">+</button></div></div></div></div>' +
          '</div></div>' +
          '<div class="fielderr" id="eTaksitErr"></div>' +
        '</div></div>' +
      '</div>' +
      '<div class="not-bill plan-hide dz-hide kart-hide" id="dateBox"><button type="button" class="linkrow press" id="dateRow" aria-expanded="false"><span style="display:grid;gap:2px">Tarih<small class="cap" id="dateSub"></small></span><span class="pill2" id="dateLab"></span></button><div class="fold" id="dateFold"><div><div class="calbox" id="dateGrid"></div></div></div><div class="fielderr" id="eDateErr"></div><div id="eDateNot"></div></div>' +
      '<div class="not-bill" id="tagBox"><div class="lblh">Etiketler (isteğe bağlı)</div><div class="chips" id="tagChips" role="group" aria-label="Etiketler"></div><div class="fold" id="tagNew"><div><input class="field" id="tagIn" maxlength="20" placeholder="Yeni etiket" autocomplete="off" aria-label="Yeni etiket"><button class="sbtn press" id="tagAdd" type="button" style="margin-top:8px;width:100%">Etiketi ekle</button></div></div></div>' +
      '<div class="not-bill" id="noteBox"><div class="lblh">Not (isteğe bağlı)</div><input class="field" id="eNote" maxlength="100" autocomplete="off" aria-label="Not" aria-describedby="eNoteCnt"><div class="cap" id="eNoteCnt" aria-live="polite" hidden></div><div class="fielderr" id="eNoteErr"></div></div>';
  }

  /* ---------- yardımcılar ---------- */
  function sheet() { return $('.sheet', P.kok); }
  function kartli() { return E.mod === 'yeni' && E.tur === 'gider' && !E.duzenliMi && E.odeme !== 'nakit'; }
  function seciliKart() { return bul(durum().kartlar, E.odeme); }
  function tekCekim() { return E.n + E.kampanya === 1 && !E.nakitAvans && !E.baslamis; }
  function fold(id, ac) { byId(id).classList.toggle('open', !!ac); }
  function chipList(host, items, cur, attr) {
    host.innerHTML = items.map(function (x) {
      return '<button type="button" class="tchip press" role="radio" ' + attr + '="' + esc(x[0]) + '" aria-checked="' + (String(x[0]) === String(cur)) + '">' + esc(x[1]) + '</button>';
    }).join('');
  }
  function setFieldErr(w, msg, uyari) {
    var el = { amt: 'eErr', cat: 'eCatErr', pay: 'ePayErr', taksit: 'eTaksitErr', date: 'eDateErr', note: 'eNoteErr', ad: 'eAdErr', gun: 'eGunErr' }[w];
    el = el && byId(el); if (!el) return;
    el.innerHTML = msg ? '<span class="ferr' + (uyari ? ' uyari' : '') + '" id="' + el.id + 'T">' + ic('warn', 20) + '<span>' + esc(msg) + '</span></span>' : '';
    if (w === 'amt') { byId('eWrap').classList.toggle('bad', !!msg); if (msg) byId('eDisp').setAttribute('aria-invalid', 'true'); else byId('eDisp').removeAttribute('aria-invalid'); }
    if (w === 'cat') byId('eCats').classList.toggle('bad', !!msg);
    if (w === 'note') { if (msg) byId('eNote').setAttribute('aria-invalid', 'true'); else byId('eNote').removeAttribute('aria-invalid'); }
    if (w === 'ad') { if (msg) byId('eAd').setAttribute('aria-invalid', 'true'); else byId('eAd').removeAttribute('aria-invalid'); }
  }
  var ALAN = { tutar: 'amt', kategori: 'cat', odeme: 'pay', taksit: 'taksit', baslamis: 'taksit', faiz: 'taksit', tarih: 'date', not: 'note', ad: 'ad', gun: 'gun' };

  /* ---------- form → KayitFormu (MIMARI D.11) ---------- */
  function dzBaslangicAy() {
    if (E.siklik !== 'aylik' && E.dzIlkAy) return E.dzIlkAy;
    return GG.tekrar.ilkAyOner(E.siklik, E.gun, bugun());
  }
  function dzBitisAy() {
    if (!E.bitisAdet) return null;
    return GG.tarih.ayEkle(dzBaslangicAy(), (E.bitisAdet - 1) * GG.sabitler.siklikAy(E.siklik));
  }
  /* Ekstre kimliği her yerde KESİM ayıdır (H-Ş5); ödeme ayından ekstreye dönüş yapılmaz. */
  function varsayilanEkstre(kart) {
    var b = bugun();
    if (E.baslamis) {
      /* başlamış taksit: sıradaki ödenecek ekstre = son ödemesi geçmemiş en eski ekstre */
      var acik = GG.kart.ekstreAyi(kart, b), onceki = GG.tarih.ayEkle(acik, -1);
      return GG.kart.sonOdemeTarihi(kart, onceki) >= b ? onceki : acik;
    }
    if (tekCekim()) {
      /* H-Ş11: doğal ekstre kapanmışsa ilk açık ekstre */
      if (GG.kart.yazilacakEkstre) { try { return GG.kart.yazilacakEkstre(kart, durum().ekstreler || [], b, b).ay; } catch (e) { /* eski çekirdek */ } }
      return GG.kart.ekstreAyi(kart, b);
    }
    return GG.taksit.ilkEkstre(kart, { islemTarihi: b, tur: E.nakitAvans ? 'nakitAvans' : 'alisveris', ertelemeAy: E.erteleme });
  }
  function seciliEkstre(kart) { return E.ilkEkstre || varsayilanEkstre(kart); }
  function kayitFormu() {
    var k = kartli(), kart = k ? seciliKart() : null;
    var f = {
      mod: E.mod === 'tutarGir' ? 'tutarGir' : (E.mod === 'yeni' ? 'yeni' : 'duzenle'),
      duzenleId: E.duzenleId, tur: E.tur, tutarMetni: ui.tutarMetniKanonik(E.metin),   /* H-Ş21: ayristir sonucu */
      kategoriId: (k && E.nakitAvans) ? 'kartBorcu' : E.kategoriId,
      tarih: k ? bugun() : E.tarih, kartId: k ? E.odeme : (E.kartKaydi ? E.odeme : null),
      not: E.not, etiketIdleri: E.etiketler.slice(), taksit: null, duzenli: null
    };
    if (k) {
      f.taksit = {
        sayi: E.n, kampanyaEk: E.kampanya, ertelemeAy: E.erteleme,
        /* H-Ş5: seçilen ekstre kesim ayıyla gider (taksitte ilkEkstre, tek çekimde ekstre);
           ilkOdemeAyi yalnız eski VERİ sürümleriyle uyum için yanında gönderilir */
        ilkEkstre: (E.baslamis && kart) ? seciliEkstre(kart) : E.ilkEkstre,
        ilkOdemeAyi: (!E.baslamis && E.ilkEkstre && kart) ? GG.kart.odemeAyi(kart, E.ilkEkstre) : null,
        faizli: E.faizli, aylikMetni: E.aylikMetni, nakitAvans: E.nakitAvans,
        baslamis: E.baslamis ? { siradaki: E.siradaki, odemeAyi: kart ? GG.kart.odemeAyi(kart, seciliEkstre(kart)) : null } : null
      };
      if (tekCekim() && E.ilkEkstre) f.ekstre = E.ilkEkstre;
      /* KABUL DÜŞÜK-7: taksitli alışverişte plan adı (KayitFormu ad?) */
      if (!tekCekim() && !E.nakitAvans && E.taksitAd.trim()) f.ad = E.taksitAd.trim();
    }
    if (E.duzenliMi) {
      f.duzenli = {
        siklik: E.siklik, gun: E.gun, degisken: E.degisken, baslangicAy: dzBaslangicAy(), bitisAy: dzBitisAy(),
        /* SÖZLEŞME DIŞI ek alanlar: KayitFormu'nda kalem adı ve hazır kalem yok (duzenliEkle bunları ister) */
        hazirKalemId: E.hazir || null, bitisAdet: E.bitisAdet || null
      };
      /* KayitFormu eki (VERİ SOZLESME-NOTU): ad ve hazır kalem; kayitEkle adı bunlardan seçer */
      f.ad = E.dzAd.trim();
      f.hazirKalemId = E.hazir || null;
    }
    return f;
  }
  function taksitGirdisi(kart, k) {
    var b = bugun();
    var g = {
      id: 'onizleme', kartId: kart.id, tur: E.nakitAvans ? 'nakitAvans' : 'alisveris',
      ad: E.nakitAvans ? 'Nakit avans' : (kategori(E.kategoriId).ad || 'Taksit'), kategoriId: E.nakitAvans ? 'kartBorcu' : (E.kategoriId || 'diger'),
      islemTarihi: b, anaparaK: E.baslamis ? null : k,
      taksitSayisi: E.n + E.kampanya, kampanyaEkTaksit: E.kampanya, ertelemeAy: E.erteleme,
      ilkEkstre: E.baslamis ? seciliEkstre(kart) : (E.ilkEkstre || null),
      faizli: E.faizli && !E.baslamis, aylikK: null, toplamK: null, elleTutarlar: null, farkFaiz: false,
      baslamis: E.baslamis ? { siradaki: E.siradaki, aylikK: k, odemeAyi: GG.kart.odemeAyi(kart, seciliEkstre(kart)) } : null,
      not: E.not, etiketIdleri: E.etiketler.slice()
    };
    if (g.faizli) { var r = GG.para.ayristir(E.aylikMetni); g.aylikK = r.tamam ? r.kurus : null; }
    return g;
  }

  /* ---------- çizimler ---------- */
  function tutarGuncelle() {
    var g = ui.tutarGoster(E.metin);
    byId('eAmt').textContent = g;
    var d = byId('eDisp');
    d.classList.toggle('empty-v', !ui.tutarK(E.metin));
    d.classList.toggle('long', g.length > 10);
    byId('eClr').hidden = !E.metin;
    if (byId('eWrap').classList.contains('bad')) setFieldErr('amt', '');
    entryUpd();
  }
  function ipucu(kod) {
    var h = byId('eHint'); h.textContent = ui.ipucuMetni(kod);
    clearTimeout(E._ht); E._ht = setTimeout(function () { h.textContent = ''; }, 3000);
  }
  function catCiz() {
    var list = kategoriler(E.tur);
    byId('eCats').innerHTML = list.map(function (k) {
      return '<button type="button" class="cat press" role="radio" aria-checked="' + (k.id === E.kategoriId) + '" data-k="' + esc(k.id) + '"><span class="cat-c" style="--c:' + esc(k.renk) + '">' + ic(k.simge, 28) + '</span><span class="cat-l">' + esc(k.ad) + '</span></button>';
    }).join('');
  }
  function payCiz() {
    var list = [{ k: 'nakit', n: 'Nakit', s: 'Elden / banka', cls: 'cash', renk: null }].concat(kartlar().map(function (c) {
      return { k: c.id, n: c.ad, s: c.son4 ? '•••• ' + c.son4 : (c.banka || 'Kart'), cls: '', renk: c.renk || 'gri' };
    }));
    if (E.odeme !== 'nakit' && !list.some(function (p) { return p.k === E.odeme; })) E.odeme = 'nakit';
    byId('ePays').innerHTML = list.map(function (p) {
      return '<button type="button" class="pay press ' + p.cls + '" role="radio" data-k="' + esc(p.k) + '" aria-checked="' + (p.k === E.odeme) + '"' + (p.renk ? ' data-renk="' + esc(p.renk) + '"' : '') + ' aria-label="' + esc(p.n + ' ' + p.s) + '"><b>' + esc(p.n) + '</b><small>' + esc(p.s) + '</small></button>';
    }).join('');
  }
  function payUpd() {
    $$('#ePays .pay').forEach(function (x) { x.setAttribute('aria-checked', x.getAttribute('data-k') === E.odeme); });
    byId('payBox').style.display = E.tur === 'gelir' ? 'none' : '';
    entryUpd();
  }
  function hazirCiz() {
    byId('readyChips').innerHTML = hazirlar(E.tur).map(function (r) {
      return '<button type="button" class="tchip press chipbtn" aria-pressed="' + (E.hazir === r.id) + '" data-r="' + esc(r.id) + '">' + ic(r.simge, 18) + esc(r.ad) + '</button>';
    }).join('');
  }
  function siklikAd(s) { var x = GG.sabitler.SIKLIKLAR[s]; return x ? (x.kisa || x.ad) : s; }
  function recUpd() {
    fold('recFold', E.duzenliMi);
    byId('adBox').hidden = !(E.duzenliMi || E.mod === 'plan' || (E.mod === 'duzenle' && E.kaynak === 'duzenli'));
    if (!E.duzenliMi) return;
    var yeni = E.mod === 'yeni';
    $$('.dzyeni', P.kok).forEach(function (e) { e.hidden = !yeni; });
    byId('recTitle').textContent = yeni ? (E.tur === 'gelir' ? 'Düzenli gelir' : 'Düzenli gider') + (E.dzAd ? ': ' + E.dzAd : '') : 'Düzenli kalem';
    chipList(byId('rfChips'), Object.keys(GG.sabitler.SIKLIKLAR).map(function (s) { return [s, siklikAd(s)]; }), E.siklik, 'data-rf');
    byId('dayLab').textContent = E.gun === 'son' ? 'Ayın son günü' : E.gun;
    $$('#dayGrid .dgbtn').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-dg')) === String(E.gun)); });
    byId('swVar').setAttribute('aria-checked', E.degisken);
    if (yeni) {
      var aylik = E.siklik === 'aylik';
      byId('dzIlkRow').hidden = aylik;
      if (aylik) fold('dzIlkFold', false);
      var ilk = dzBaslangicAy(), b = bugun(), bu = GG.tarih.ayOf(b), items = [];
      for (var i = 0; i < 12; i++) { var a = GG.tarih.ayEkle(bu, i); items.push([a, GG.tarih.ayAdi(a, b)]); }
      byId('dzIlkLab').textContent = GG.tarih.ayAdi(ilk, b);
      chipList(byId('dzIlkChips'), items, ilk, 'data-ia');
      var birim = aylik ? ' ay' : ' kez';
      chipList(byId('bitChips'), [['0', 'Süresiz'], ['6', '6' + birim], ['12', '12' + birim], ['24', '24' + birim], ['d', 'Diğer']],
        E.bitisDiger ? 'd' : String(E.bitisAdet || 0), 'data-bt');
      byId('bitStep').hidden = !E.bitisDiger;
      byId('bitStepLab').textContent = aylik ? 'Kaç ay sürecek' : 'Kaç kez ödenecek';
      byId('bitV').textContent = E.bitisAdet || 1;
      var son = dzBitisAy();
      byId('bitNot').textContent = son ? 'Son ödeme: ' + GG.tarih.ayAdiYilli(son) : '';
    }
  }
  function takvimIzgara() {
    var b = bugun(), ay = E.takvimAy;
    var DMIN = GG.tarih.tarihAyEkle(b, -60), DMAX = GG.tarih.tarihAyEkle(b, 60);
    var amin = GG.tarih.ayOf(DMIN), amax = GG.tarih.ayOf(DMAX);
    var ilk = GG.tarih.ayinGunu(ay, 1), off = GG.tarih.haftaGunu(ilk), dn = GG.tarih.ayinGunSayisi(ay);
    var c = '';
    for (var i = 0; i < off; i++) c += '<span></span>';
    for (var d = 1; d <= dn; d++) {
      var t = GG.tarih.ayinGunu(ay, d), dis = t < DMIN || t > DMAX;
      c += '<button type="button" class="day press' + (t === b ? ' today' : '') + '" data-dd="' + t + '" aria-pressed="' + (E.tarih === t) + '" aria-label="' + esc(tarihYazi(t)) + '"' + (dis ? ' disabled' : '') + '>' + d + '</button>';
    }
    var nb = function (dv, lab, sym, dis) { return '<button type="button" class="press" data-dv="' + dv + '" aria-label="' + lab + '"' + (dis ? ' disabled' : '') + '>' + sym + '</button>'; };
    var p = GG.tarih.ayParcala(ay);
    byId('dateGrid').innerHTML = '<div class="calnav"><span class="nv">' + nb(-12, 'Önceki yıl', '«', GG.tarih.ayEkle(ay, -12) < amin) + nb(-1, 'Önceki ay', '‹', ay <= amin) + '</span><b aria-live="polite">' + GG.tarih.AY_ADLARI[p.ay - 1] + ' ' + p.yil + '</b><span class="nv">' + nb(1, 'Sonraki ay', '›', ay >= amax) + nb(12, 'Sonraki yıl', '»', GG.tarih.ayEkle(ay, 12) > amax) + '</span></div>' +
      '<div class="cal-h">' + GG.tarih.GUN_KISA.map(function (g) { return '<span class="cap">' + g + '</span>'; }).join('') + '</div><div class="cal-g">' + c + '</div>';
  }
  function notlarCiz() {
    var sub = '', not = '';
    if (!byId('dateBox') || E.mod === 'plan' || E.mod === 'tutarGir') return;
    try {
      GG.dogrula.notlar(kayitFormu(), durum(), bugun()).forEach(function (n) {
        if (n.alan === 'tarih' && n.tur === 'bilgi') sub = n.metin;
        else if (n.alan === 'tarih') not += '<span class="ferr uyari">' + ic('warn', 20) + '<span>' + esc(n.metin) + '</span></span>';
      });
    } catch (e) { /* çekirdek notu yoksa sessiz */ }
    byId('dateSub').textContent = sub;
    byId('eDateNot').innerHTML = not;
  }
  function dateUI() {
    var b = bugun();
    byId('dateLab').textContent = E.tarih === b ? 'Bugün · ' + GG.tarih.kisaTarih(b) : tarihYazi(E.tarih);
    notlarCiz();
  }
  function tagUI() {
    var et = durum().etiketler || [];
    E.etiketler = E.etiketler.filter(function (id) { return !!bul(et, id); });
    byId('tagChips').innerHTML = et.map(function (t) {
      return '<button type="button" class="tchip press" aria-pressed="' + (E.etiketler.indexOf(t.id) >= 0) + '" data-tg="' + esc(t.id) + '">' + esc(t.ad) + '</button>';
    }).join('') + '<button type="button" class="tchip press chipbtn" data-newtag="1" style="color:var(--blue-t)">' + ic('plus', 18) + 'Yeni etiket</button>';
  }
  function noteCnt() {
    var c = byId('eNoteCnt'), n = Array.from(E.not).length;
    c.hidden = n < 80; c.textContent = n + '/100';
    c.style.color = n > 100 ? 'var(--red-t)' : '';
    if (n <= 100 && byId('eNoteErr').textContent) setFieldErr('note', '');
  }
  var tUiKuruldu = false;
  function entryUpd() {
    if (!E) return;
    var k = kartli();
    sheet().classList.toggle('is-kart', E.kartKaydi || k);
    fold('taksitFold', k);
    byId('amtLbl').hidden = !(k && E.baslamis);
    byId('catBox').style.display = (E.mod === 'tutarGir' || !E.catGoster || (k && E.nakitAvans)) ? 'none' : '';
    taslakPlanla();
    if (!k) { notlarCiz(); return; }
    var kart = seciliKart(); if (!kart) return;
    if (!tUiKuruldu) {
      tUiKuruldu = true;
      chipList(byId('tChips'), QUICK.map(function (n) { return [String(n), n === 1 ? 'Tek çekim' : String(n)]; }).concat([['other', 'Diğer']]), '', 'data-n');
      chipList(byId('dChips'), [['0', 'Hemen'], ['1', '1 ay sonra'], ['2', '2 ay sonra'], ['3', '3 ay sonra']], '', 'data-d');
      chipList(byId('xChips'), [['0', 'Yok'], ['1', '+1'], ['2', '+2'], ['3', '+3']], '', 'data-x');
    }
    if (E.baslamis && E.n + E.kampanya < 2) { E.n = 12; E.diger = false; }
    E.siradaki = Math.max(1, Math.min(E.siradaki, Math.max(1, E.n + E.kampanya)));
    $$('#tChips .tchip').forEach(function (b) { var v = b.getAttribute('data-n'); b.setAttribute('aria-checked', v === 'other' ? E.diger : (!E.diger && +v === E.n)); });
    byId('stepRow').hidden = !E.diger; byId('stepV').textContent = E.n;
    $$('#dChips .tchip').forEach(function (b) { b.setAttribute('aria-checked', +b.getAttribute('data-d') === E.erteleme); });
    $$('#xChips .tchip').forEach(function (b) { b.setAttribute('aria-checked', +b.getAttribute('data-x') === E.kampanya); });
    byId('swFaiz').setAttribute('aria-checked', E.faizli); byId('swStart').setAttribute('aria-checked', E.baslamis); byId('swNakit').setAttribute('aria-checked', E.nakitAvans);
    fold('faizFold', E.faizli); fold('startFold', E.baslamis); byId('nakitNote').hidden = !E.nakitAvans; byId('taksitAdBox').hidden = tekCekim() || E.nakitAvans;
    byId('seqV').textContent = E.siradaki;
    byId('tPrev').innerHTML = onizlemeHTML(kart);
    var def = varsayilanEkstre(kart), b = bugun();
    /* seçenekler: kesim ayı anahtarı saklanır, etikette çekirdeğin adı ("Ocak ekstresi") görünür;
       H-Ş11: yalnız açık ekstreler (alan yoksa hepsi) */
    var bas = GG.tarih.ayEkle(def, -1), enEski = GG.tarih.ayEkle(GG.kart.ekstreAyi(kart, b), -1);
    if (bas < enEski) bas = enEski;
    var sec = GG.kart.ekstreSecenekleri(kart, bas, 9, b, durum().ekstreler || []).filter(function (x) { return x.acik !== false; }).slice(0, 7);
    if (sec.length && !sec.some(function (x) { return x.ay === def; })) {
      var ileri = sec.filter(function (x) { return x.ay > def; })[0];
      if (ileri) def = ileri.ay;
    }
    if (E.ilkEkstre && !sec.some(function (x) { return x.ay === E.ilkEkstre; })) E.ilkEkstre = null;
    var ilk = E.ilkEkstre || def;
    byId('fpLabel').textContent = GG.kart.ekstreAdi(kart, ilk, b);
    var anahtar = kart.id + '|' + def + '|' + ilk + '|' + sec.length;
    if (anahtar !== E._mKey) {
      E._mKey = anahtar;
      chipList(byId('mChips'), sec.map(function (x) { return [x.ay, x.ad]; }), ilk, 'data-m');
    }
  }
  function onizlemeHTML(kart) {
    var k = ui.tutarK(E.metin);
    if (!k) return '<span>Tutarı girince aylık ödeme hesaplanır</span>';
    try {
      if (tekCekim()) {
        var eks = E.ilkEkstre || GG.kart.ekstreAyi(kart, bugun());
        var t = GG.taksit.tekCekimOnizleme(kart, eks, bugun());
        return '<b>' + esc(t.ana) + '</b><span>' + esc(t.ek) + '</span>';
      }
      var r = GG.taksit.onizleme(taksitGirdisi(kart, k), kart, ortam());
      if (r.hata) return '<span class="neg">' + esc(r.hata.mesaj) + '</span>';
      return '<b>' + esc(r.ana) + '</b>' + (r.ekler || []).map(function (x) { return '<span>' + esc(x) + '</span>'; }).join('');
    } catch (e) {
      return '<span class="neg">' + esc(e && e.kod ? (GG.dogrula.mesaj(e.kod) || 'Önizleme hesaplanamadı.') : 'Önizleme hesaplanamadı.') + '</span>';
    }
  }

  /* ---------- açma ---------- */
  function formKur() {
    var b = bugun(); E.tarih = E.tarih || b; E.takvimAy = GG.tarih.ayOf(E.tarih);
    var sh = sheet();
    sh.classList.toggle('is-bill', E.mod === 'tutarGir');
    sh.classList.toggle('is-edit', E.mod === 'duzenle' || E.mod === 'plan');
    sh.classList.toggle('is-plan', E.mod === 'plan');
    sh.classList.toggle('is-dz', E.duzenliMi);
    byId('eTaslak').hidden = !E.taslak;
    ['readyFold', 'dayFold', 'dateFold', 'tagNew', 'monthFold', 'discFold', 'dzIlkFold'].forEach(function (id) { fold(id, false); });
    ['readyRow', 'dayRow', 'dateRow', 'fpRow', 'discBtn', 'dzIlkRow'].forEach(function (id) { byId(id).setAttribute('aria-expanded', 'false'); });
    E._mKey = '';
    tipSeg.sec(E.tur === 'gelir' ? 1 : 0);
    byId('faizIn').value = E.aylikMetni; byId('eTaksitAd').value = E.taksitAd; byId('eNote').value = E.not; byId('eAd').value = E.dzAd; byId('tagIn').value = '';
    ['amt', 'cat', 'pay', 'taksit', 'date', 'note', 'ad', 'gun'].forEach(function (w) { setFieldErr(w, ''); });
    byId('eHint').textContent = '';
    catCiz(); payCiz(); hazirCiz(); recUpd(); dateUI(); tagUI(); noteCnt();
    payUpd(); tutarGuncelle();
  }
  function ac(baslik, dugme) {
    P.baslikEl.textContent = baslik;
    P.altDugmeEl.textContent = dugme || 'Kaydet';
    P.altDugmeEl.removeAttribute('aria-busy');
    formKur();
    byId('eBody') && (byId('eBody').scrollTop = 0);
    P.govde.scrollTop = 0;
    ui.panel.ac(P.kok, { odak: E.mod === 'plan' ? byId('eAd') : byId('eDisp'), koruma: koruma, yenile: yenile, kapaninca: function () { clearTimeout(taslakT); E = E && E.kaydediliyor ? E : E; } });
  }
  function yenile() {
    if (!E || E.kaydediliyor) return;
    /* başka sekmeden kart/kategori/etiket değiştiyse seçenekleri tazele */
    catCiz(); payCiz(); tagUI(); payUpd();
  }
  function yeni(p) {
    p = p || {};
    E = bosForm();
    E.id = GG.sema.yeniId('ky');
    E.tur = p.tur === 'gelir' ? 'gelir' : 'gider';
    /* KABUL ORTA-6: yeni gider her zaman Nakit ile açılır; yalnız karttan açılınca o kart */
    if (p.kartId && bul(kartlar(), p.kartId)) { E.odeme = p.kartId; E.tur = 'gider'; }
    if (p.baslamis && E.odeme !== 'nakit') { E.baslamis = true; E.n = 12; E.siradaki = 2; }
    if (p.duzenli) { E.duzenliMi = true; E.odeme = 'nakit'; }
    if (p.taslak) { Object.keys(p.taslak).forEach(function (k) { if (k in E) E[k] = p.taslak[k]; }); E.taslak = true; E.id = E.id || GG.sema.yeniId('ky'); }
    ac(E.duzenliMi ? (E.tur === 'gelir' ? 'Düzenli gelir' : 'Düzenli gider') : 'Yeni kayıt', 'Kaydet');
    if (p.baslamis) setTimeout(function () { fold('discFold', true); byId('discBtn').setAttribute('aria-expanded', 'true'); }, 0);
  }
  function duzenle(p) {
    var d = durum();
    E = bosForm();
    E.mod = 'duzenle'; E.kaynak = p.kaynak; E.duzenleId = p.id;
    if (p.kaynak === 'duzenli') {
      var z = bul(d.duzenliler, p.id); if (!z) return;
      if (z.kredi && GG.ekran.eylemVarMi('kartlar', 'krediFormu')) { GG.ekran.eylem('kartlar', 'krediFormu', { duzenliId: z.id }); return; }
      var ay = p.ay || GG.tarih.ayOf(bugun());
      var et = GG.tekrar.etkin(z, ay);
      var g = GG.tekrar.gerceklesmeler(z, d.gerceklesmeler, ay, ay)[0] || null;
      E.ay = ay; E.tur = z.tur; E.kategoriId = z.kategoriId; E.not = z.not || ''; E.etiketler = (z.etiketIdleri || []).slice();
      E.duzenliMi = true; E.dzAd = z.ad; E.siklik = z.siklik; E.gun = et.gun; E.degisken = et.degisken;
      E.odenmis = !!(g && g.durum === 'tamam');
      var tk = g && g.durum === 'tamam' ? g.tutarK : et.tutarK;
      E.metin = tk ? GG.para.kurustanTusMetni(tk) : '';
      E.catGoster = z.kategoriId !== 'kredi';
    } else {
      var k = bul(d.kayitlar, p.id); if (!k) return;
      E.tur = k.tur; E.kategoriId = k.kategoriId; E.metin = GG.para.kurustanTusMetni(etkinK(k)); E.tarih = k.tarih;
      E.not = k.not || ''; E.etiketler = (k.etiketIdleri || []).slice();
      E.odeme = k.kartId || 'nakit'; E.kartKaydi = !!k.kartId;
      E.catGoster = kategoriler(k.tur).some(function (c) { return c.id === k.kategoriId; });
    }
    E.orijinal = imza();
    ac('Kaydı düzenle', 'Kaydet');
  }
  function kopya(p) {
    var d = durum(), kaynak = p.kaynak === 'duzenli' ? bul(d.duzenliler, p.id) : bul(d.kayitlar, p.id);
    if (!kaynak) return;
    E = bosForm(); E.id = GG.sema.yeniId('ky');
    E.tur = kaynak.tur; E.kategoriId = kaynak.kategoriId === 'kredi' ? null : kaynak.kategoriId;
    var tk = p.kaynak === 'duzenli' ? GG.tekrar.etkin(kaynak, p.ay || GG.tarih.ayOf(bugun())).tutarK : etkinK(kaynak);
    E.metin = tk ? GG.para.kurustanTusMetni(tk) : '';
    E.not = kaynak.not || ''; E.etiketler = (kaynak.etiketIdleri || []).slice();
    ac('Yeni kayıt', 'Kaydet');
  }
  function tutarGir(p) {
    var z = bul(durum().duzenliler, p.duzenliId); if (!z) return;
    E = bosForm(); E.mod = 'tutarGir'; E.kaynak = 'duzenli'; E.duzenleId = z.id; E.ay = p.ay; E.tur = z.tur; E.kategoriId = z.kategoriId;
    ac(z.ad, 'Tutarı kaydet');
  }
  function planDuzenle(p) {
    var t = bul(durum().taksitler, p.planId); if (!t) return;
    E = bosForm(); E.mod = 'plan'; E.planId = t.id; E.tur = 'gider'; E.kategoriId = t.kategoriId; E.dzAd = t.ad;
    E.not = t.not || ''; E.etiketler = (t.etiketIdleri || []).slice();
    E.catGoster = kategoriler('gider').some(function (c) { return c.id === t.kategoriId; });
    E.orijinal = imza();
    ac('Taksiti düzenle', 'Kaydet');
  }

  /* ---------- değişiklik denetimi, koruma, taslak ---------- */
  function imza() { return [E.metin ? ui.tutarMetniKanonik(E.metin) : '', E.kategoriId, E.not.trim(), E.tarih, E.etiketler.join('|'), E.gun, E.degisken, E.dzAd.trim()].join('¦'); }
  function kirliMi() {
    if (!E) return false;
    if (E.mod === 'tutarGir') return !!E.metin;
    if (E.mod === 'duzenle' || E.mod === 'plan') return imza() !== E.orijinal;
    return !!E.metin || !!E.kategoriId || !!E.not.trim() || !!E.hazir || E.etiketler.length > 0;
  }
  function koruma() {
    if (!E || E.kaydediliyor || !kirliMi()) { taslakSil(); return false; }
    ui.sor({ tur: 'eylem', baslik: 'Değişiklikler kaydedilmedi', dugmeler: [{ etiket: 'Kaydet', stil: 'varsayilan' }, { etiket: 'Kaydetmeden çık', stil: 'yikici' }, { etiket: 'Düzenlemeye devam', stil: 'iptal' }] })
      .then(function (i) {
        if (i === 0) kaydetDene();
        else if (i === 1) { taslakSil(); ui.panel.kapat({ zorla: true }); }
      });
    return true;
  }
  function taslakPlanla() {
    if (!E || E.mod !== 'yeni' || E.kaydediliyor) return;
    clearTimeout(taslakT);
    taslakT = setTimeout(function () {
      if (!E || E.mod !== 'yeni' || E.kaydediliyor || ui.panel.acik() !== (P && P.kok)) return;
      if (!kirliMi()) { taslakSil(); return; }
      var t = {};
      ['id', 'tur', 'metin', 'kategoriId', 'odeme', 'tarih', 'not', 'etiketler', 'hazir', 'duzenliMi', 'dzAd', 'siklik', 'gun', 'degisken', 'n', 'kampanya', 'erteleme', 'faizli', 'aylikMetni', 'baslamis', 'siradaki', 'nakitAvans', 'bitisAdet', 'taksitAd'].forEach(function (k) { t[k] = E[k]; });
      t.zaman = new Date().toISOString();
      try { Promise.resolve(GG.depo.taslakYaz('kayit', t)).catch(function () {}); } catch (e) { /* yok */ }
    }, 2000);
  }
  function taslakSil() {
    clearTimeout(taslakT);
    try { Promise.resolve(GG.depo.taslakSil('kayit')).catch(function () {}); } catch (e) { /* yok */ }
  }

  /* ---------- kaydet ---------- */
  function hatalar() {
    var f = kayitFormu(), h = [];
    if (E.mod === 'plan') {
      if (!E.dzAd.trim()) h.push({ alan: 'ad', kod: 'E29', mesaj: GG.dogrula.mesaj('E29') });
      if (Array.from(E.not.trim()).length > 100) h.push({ alan: 'not', kod: 'E11', mesaj: GG.dogrula.mesaj('E11') });
      return h;
    }
    var ok = ui.tutarOku(E.metin);
    if (!ok.bos && ok.kurus == null) return [{ alan: 'tutar', kod: ok.kod, mesaj: ui.tutarHataMetni(ok.kod) }];
    h = GG.dogrula.kayitFormu(f, durum(), bugun()) || [];
    if ((E.duzenliMi) && !E.dzAd.trim() && !h.some(function (x) { return x.alan === 'ad'; })) h.push({ alan: 'ad', kod: 'E29', mesaj: GG.dogrula.mesaj('E29') });
    return h;
  }
  function hatalariGoster(h) {
    Object.keys(ALAN).forEach(function (a) { setFieldErr(ALAN[a], ''); });
    var gos = {};
    h.forEach(function (x) { var w = ALAN[x.alan] || 'amt'; if (!gos[w]) { gos[w] = 1; setFieldErr(w, x.mesaj); } });
    if (h.some(function (x) { return (ALAN[x.alan] || 'amt') === 'amt'; })) { var w = byId('eWrap'); w.classList.remove('shake'); void w.offsetWidth; w.classList.add('shake'); }
    var adlar = { amt: 'Tutar', cat: 'Kategori', pay: 'Ödeme', taksit: 'Taksit', date: 'Tarih', note: 'Not', ad: 'Ad', gun: 'Gün' };
    var sr = byId('srLive'); sr.textContent = '';
    setTimeout(function () { sr.textContent = h.length + ' hata var. ' + h.map(function (x) { return adlar[ALAN[x.alan] || 'amt'] + ': ' + x.mesaj; }).join(' '); }, 30);
    var ilk = ALAN[h[0].alan] || 'amt';
    var hedef = { amt: 'eDisp', cat: null, pay: null, taksit: E.faizli ? 'faizIn' : null, date: 'dateRow', note: 'eNote', ad: 'eAd', gun: 'dayRow' }[ilk];
    var el = hedef ? byId(hedef) : ilk === 'cat' ? $('#eCats .cat') : $('#ePays .pay');
    if (el && el.offsetParent === null) el = $('#ePays .pay');
    if (el) { el.focus({ preventScroll: true }); el.scrollIntoView({ block: 'center', behavior: RM() ? 'auto' : 'smooth' }); }
  }
  function kaydetDene() {
    if (!E || E.kaydediliyor) return;
    var h;
    try { h = hatalar(); } catch (e) { h = [{ alan: 'tutar', kod: 'x', mesaj: 'Kaydedilemedi. Bilgileri kontrol edin.' }]; if (window.console) console.error(e); }
    if (h.length) { hatalariGoster(h); return; }
    var d = durum(), b = bugun();
    /* yinelenen kayıt (AKIS §1.6, H-37): yalnız yeni tek kayıtta, kart dahil */
    if (E.mod === 'yeni' && !E.duzenliMi && !E.yineleOK && (!kartli() || tekCekim())) {
      var ayni = null;
      try { ayni = GG.dogrula.yinelenen(kayitFormu(), d, new Date().toISOString()); } catch (e) { ayni = null; }
      if (ayni) {
        var t = kartli() ? b : E.tarih;
        ui.sor({ tur: 'uyari', baslik: 'Bu kaydı az önce girdiniz', mesaj: kategori(E.kategoriId).ad + ', ' + tlTam(ui.tutarK(E.metin)) + ', ' + (t === b ? 'bugün' : GG.tarih.kisaTarih(t, b)) + '. Yine de eklensin mi?',
          dugmeler: [{ etiket: 'Yine de ekle', stil: 'birincil' }, { etiket: 'Vazgeç', stil: 'iptal' }] })
          .then(function (i) { if (i === 0) { E.yineleOK = true; kaydetDene(); } });
        return;
      }
    }
    var yeniK = ui.tutarK(E.metin);
    /* ödenmiş ekstredeki kart kaydı (AKIS §3.6, Alert #16) */
    if (E.mod === 'duzenle' && E.kaynak === 'kayit' && E.kartKaydi && !E.odenmisOK) {
      var k = bul(d.kayitlar, E.duzenleId), kart = k && bul(d.kartlar, k.kartId);
      if (k && kart && yeniK !== etkinK(k)) {
        if (ekstreSabitMi(kart.id, k.ekstre)) {   /* D8 / H-Ş19: sabit ekstre (çekirdeğin kart.sabitMi tanımı) */
          ui.sor({ tur: 'uyari', baslik: 'Bu kayıt ödenmiş ekstrede', mesaj: GG.kart.ekstreAdi(kart, k.ekstre, b) + ' ödendi. Değişiklik, farkı sonraki ekstreye "Düzeltme" satırı olarak yazar.',
            dugmeler: [{ etiket: 'Yine de değiştir', stil: 'birincil' }, { etiket: 'Vazgeç', stil: 'iptal' }] })
            .then(function (i) { if (i === 0) { E.odenmisOK = true; kaydetDene(); } });
          return;
        }
      }
    }
    /* tekrarlayan kalemde kapsam (AKIS §3.4, eylem sayfası #6) */
    if (E.mod === 'duzenle' && E.kaynak === 'duzenli' && !E.kapsam && !E.odenmis) {
      var z = bul(d.duzenliler, E.duzenleId);
      var et = z ? GG.tekrar.etkin(z, E.ay) : null;
      var tutarDegisti = et && (E.metin ? yeniK : null) !== et.tutarK;
      var gunDegisti = et && String(E.gun) !== String(et.gun);
      if (z && (tutarDegisti || gunDegisti || (et && E.degisken !== et.degisken))) {
        var ks = GG.tekrar.kapsamSecenekleri(z, E.ay) || {};
        var sec = [{ etiket: 'Yalnız bu ay', stil: 'varsayilan', k: 'bu' }];
        if (ks.buVeSonraki) sec.push({ etiket: 'Bu ay ve sonrakiler', stil: 'varsayilan', k: 'buVeSonraki' });
        sec.push({ etiket: 'Hepsi', stil: 'varsayilan', k: 'hepsi' });
        sec.push({ etiket: 'Vazgeç', stil: 'iptal' });
        ui.sor({ tur: 'eylem', baslik: 'Bu kalem her ay tekrarlanıyor', mesaj: z.ad + ', ' + (et.tutarK != null ? tlTam(et.tutarK) : 'tutar yok') + '. Değişiklik hangisine uygulansın?', dugmeler: sec })
          .then(function (i) { if (i != null && sec[i].k) { E.kapsam = sec[i].k; kaydet(); } });
        return;
      }
    }
    kaydet();
  }
  function uretici() {
    var f = kayitFormu(), k = ui.tutarK(E.metin), id = E.id;
    if (E.mod === 'tutarGir') { var zid = E.duzenleId, ay = E.ay; return function (ham, o) { return GG.islemler.duzenliTutarGir(ham, zid, ay, k, o); }; }
    if (E.mod === 'plan') {
      var pid = E.planId, al = { ad: E.dzAd.trim(), kategoriId: E.kategoriId, not: E.not.trim(), etiketIdleri: E.etiketler.slice() };
      return function (ham, o) { return GG.islemler.taksitDuzenle(ham, pid, al, o); };
    }
    if (E.mod === 'duzenle' && E.kaynak === 'duzenli') {
      var d = durum(), z = bul(d.duzenliler, E.duzenleId), et = GG.tekrar.etkin(z, E.ay);
      var deg = { ad: E.dzAd.trim(), kategoriId: E.kategoriId, not: E.not.trim(), etiketIdleri: E.etiketler.slice() };
      var tk = E.metin ? k : null;
      if (tk !== et.tutarK) deg.tutarK = tk;
      if (String(E.gun) !== String(et.gun)) deg.gun = E.gun;
      if (E.degisken !== et.degisken) deg.degisken = E.degisken;
      var zid2 = E.duzenleId, ay2 = E.ay, kap = E.kapsam || 'hepsi';
      return function (ham, o) { return GG.islemler.duzenliDuzenle(ham, zid2, ay2, kap, deg, o); };
    }
    if (E.mod === 'duzenle') { var kid = E.duzenleId; return function (ham, o) { return GG.islemler.kayitDuzenle(ham, kid, f, o); }; }
    return function (ham, o) { return GG.islemler.kayitEkle(ham, f, id, o); };
  }
  /* H-Ş11: kart kaydı ilk açık ekstreye kaydırıldıysa "Kaydedildi · Ocak ekstresine yazıldı" */
  function kaydirmaMesaji(sonuc, kartId) {
    if (!sonuc || !kartId) return sonuc;
    var oz = sonuc.ozet || {};
    var kay = sonuc.kaydirildi || oz.kaydirildi, ay = sonuc.ay || oz.ay;
    var kart = bul(durum().kartlar, kartId);
    if (!kay || !ay || !kart || /yazıldı/.test(oz.mesaj || '')) return sonuc;
    var ad = GG.kart.ekstreAdi(kart, ay, bugun());
    var ek = /ekstresi$/.test(ad) ? 'ne' : 'ye';   /* ARAYÜZ-2 ekYonelme ile aynı: "ekstresine" / "ekstreye" */
    return { gunlukId: sonuc.gunlukId, ozet: Object.assign({}, oz, { mesaj: 'Kaydedildi · ' + ad + ek + ' yazıldı' }) };
  }
  function kaydet() {
    if (!E || E.kaydediliyor) return;
    if ((E.mod === 'duzenle' || E.mod === 'plan') && !kirliMi()) { ui.panel.kapat({ zorla: true }); return; }
    E.kaydediliyor = true;
    var btn = P.altDugmeEl; btn.setAttribute('aria-busy', 'true');
    var yeniMi = E.mod === 'yeni', odeme = E.odeme, gider = E.tur === 'gider' && !E.duzenliMi, kartIdK = kartli() ? E.odeme : null;
    var ur = uretici();
    var dene = function () {
      GG.depo.isle(ur).then(function (sonuc) {
        taslakSil();
        btn.removeAttribute('aria-busy');
        ui.panel.kapat({ zorla: true });
        setTimeout(function () {
          ui.okIsareti();
          ui.islemToast(kaydirmaMesaji(sonuc, kartIdK));
          var f = byId('fab'); if (f && f.offsetParent !== null && !f.classList.contains('hide')) f.focus({ preventScroll: true });
        }, GECIKME() - 10);
      }, function (h) {
        ui.depoHatasi(h).then(function (c) {
          if (c === 'tekrar') { dene(); return; }
          if (E) E.kaydediliyor = false;
          btn.removeAttribute('aria-busy');
          if (c === 'yedek') GG.ekran.eylem('ayarlar', 'yedekAl', {});
        });
      });
    };
    dene();
  }

  /* ---------- panel kurulumu ve dinleyiciler ---------- */
  var tipSeg = null;
  function paneliKur() {
    P = ui.panel.olustur({ id: 'ovEntry', baslik: 'Yeni kayıt', kapatEtiketi: 'Vazgeç', altDugme: 'Kaydet' });
    P.govde.id = 'eBody';
    P.govde.innerHTML = govdeHTML();
    ui.ikonlariDoldur(P.kok);
    var gh = '';
    for (var g = 1; g <= 31; g++) gh += '<button type="button" class="dgbtn press" data-dg="' + g + '" aria-pressed="false">' + g + '</button>';
    gh += '<button type="button" class="dgbtn wide press" data-dg="son" aria-pressed="false">Ayın son günü</button>';
    byId('dayGrid').innerHTML = gh;
    ui.tusTakimi(byId('eKeys'), {
      get metin() { return E ? E.metin : ''; },
      set metin(v) { if (E) E.metin = v; },
      guncelle: function () { if (E) tutarGuncelle(); },
      ipucu: ipucu
    });
    tipSeg = ui.segment(byId('typeSeg'), [{ etiket: 'Gider' }, { etiket: 'Gelir' }], 0, function (i) {
      E.tur = i ? 'gelir' : 'gider'; E.kategoriId = null; E.hazir = null;
      if (i) E.odeme = 'nakit';
      if (E.duzenliMi && !E.hazir) E.dzAd = '';
      catCiz(); payUpd(); hazirCiz(); recUpd(); dateUI();
    });
    byId('eClr').addEventListener('click', function () { E.metin = ''; tutarGuncelle(); byId('eDisp').focus({ preventScroll: true }); });
    byId('eCats').addEventListener('click', function (e) {
      var b = e.target.closest('.cat'); if (!b) return; ui.titret();
      E.kategoriId = b.getAttribute('data-k'); setFieldErr('cat', '');
      $$('#eCats .cat').forEach(function (x) { x.setAttribute('aria-checked', x === b); });
      var c = $('.cat-c', b);
      if (c.animate && !RM()) c.animate([{ transform: 'scale(.92)' }, { transform: 'scale(1.06)', offset: 0.55 }, { transform: 'scale(1)' }], { duration: 340, easing: 'cubic-bezier(.2,.8,.2,1)' });
      entryUpd();
    });
    byId('ePays').addEventListener('click', function (e) {
      var b = e.target.closest('.pay'); if (!b) return; ui.titret();
      E.odeme = b.getAttribute('data-k'); setFieldErr('pay', ''); E.ilkEkstre = null;
      if (E.odeme === 'nakit') { E.n = 1; E.diger = false; E.kampanya = 0; E.erteleme = 0; E.ilkEkstre = null; E.baslamis = false; E.nakitAvans = false; }
      E._mKey = '';
      payUpd();
    });
    byId('readyBox').addEventListener('click', function (e) {
      var t = e.target.closest('button'); if (!t) return; ui.titret();
      if (t.id === 'readyRow') { var f = byId('readyFold'), o = !f.classList.contains('open'); fold('readyFold', o); t.setAttribute('aria-expanded', o); return; }
      var rid = t.getAttribute('data-r');
      if (rid) {
        var r = hazirlar(E.tur).filter(function (x) { return x.id === rid; })[0]; if (!r) return;
        if (E.hazir === r.id) { E.hazir = null; E.duzenliMi = false; E.dzAd = ''; }
        else {
          E.hazir = r.id; E.duzenliMi = true; E.dzAd = r.ad; E.kategoriId = r.kategoriId; E.siklik = r.siklik; E.gun = r.gun; E.degisken = !!r.degisken; E.dzIlkAy = null;
          E.odeme = 'nakit';
        }
        byId('eAd').value = E.dzAd;
        sheet().classList.toggle('is-dz', E.duzenliMi);
        catCiz(); hazirCiz(); recUpd(); payUpd();
      }
    });
    byId('recFold').addEventListener('click', function (e) {
      var t = e.target.closest('button'); if (!t) return;
      var v;
      if ((v = t.getAttribute('data-rf'))) { E.siklik = v; E.dzIlkAy = null; recUpd(); entryUpd(); return; }
      if (t.id === 'dayRow') { var o = !byId('dayFold').classList.contains('open'); fold('dayFold', o); t.setAttribute('aria-expanded', o); return; }
      if ((v = t.getAttribute('data-dg'))) { E.gun = v === 'son' ? 'son' : +v; setFieldErr('gun', ''); fold('dayFold', false); byId('dayRow').setAttribute('aria-expanded', 'false'); recUpd(); entryUpd(); return; }
      if (t.id === 'dzIlkRow') { var o2 = !byId('dzIlkFold').classList.contains('open'); fold('dzIlkFold', o2); t.setAttribute('aria-expanded', o2); return; }
      if ((v = t.getAttribute('data-ia'))) { E.dzIlkAy = v; fold('dzIlkFold', false); byId('dzIlkRow').setAttribute('aria-expanded', 'false'); recUpd(); entryUpd(); return; }
      if ((v = t.getAttribute('data-bt'))) {
        if (v === 'd') { E.bitisDiger = true; if (!E.bitisAdet) E.bitisAdet = 18; }
        else { E.bitisDiger = false; E.bitisAdet = +v || null; }
        recUpd(); entryUpd(); return;
      }
      if ((v = t.getAttribute('data-bs'))) {
        var maks = (GG.sabitler.SINIR && GG.sabitler.SINIR.KREDI_AY_MAKS) || 360;
        E.bitisAdet = Math.max(1, Math.min(maks, (E.bitisAdet || 1) + (v === '+' ? 1 : -1)));
        recUpd(); entryUpd(); return;
      }
      if (t.id === 'swVar') { E.degisken = !E.degisken; if (E.degisken) setFieldErr('amt', ''); recUpd(); entryUpd(); }
    });
    byId('eAd').addEventListener('input', function (e) { E.dzAd = e.target.value; if (E.dzAd.trim()) setFieldErr('ad', ''); if (E.mod === 'yeni') byId('recTitle').textContent = (E.tur === 'gelir' ? 'Düzenli gelir' : 'Düzenli gider') + (E.dzAd ? ': ' + E.dzAd : ''); taslakPlanla(); });
    byId('taksitFold').addEventListener('click', function (e) {
      var t = e.target.closest('button'); if (!t) return; ui.titret();
      var v;
      if ((v = t.getAttribute('data-n'))) { if (v === 'other') { E.diger = true; if (QUICK.indexOf(E.n) >= 0) E.n = 7; } else { E.diger = false; E.n = +v; } }
      else if ((v = t.getAttribute('data-d')) != null) { E.erteleme = +v; E.ilkEkstre = null; }
      else if ((v = t.getAttribute('data-x')) != null) E.kampanya = +v;
      else if ((v = t.getAttribute('data-m')) != null) E.ilkEkstre = v;
      else if ((v = t.getAttribute('data-st'))) {
        if (v === 'n-') E.n = Math.max(2, E.n - 1);
        if (v === 'n+') E.n = Math.min(36, E.n + 1);
        if (v === 's-') E.siradaki = Math.max(1, E.siradaki - 1);
        if (v === 's+') E.siradaki = Math.min(E.n + E.kampanya, E.siradaki + 1);
      }
      else if (t.id === 'fpRow') { var o = !byId('monthFold').classList.contains('open'); fold('monthFold', o); t.setAttribute('aria-expanded', o); }
      else if (t.id === 'discBtn') { var o2 = !byId('discFold').classList.contains('open'); fold('discFold', o2); t.setAttribute('aria-expanded', o2); }
      else if (t.id === 'swFaiz') E.faizli = !E.faizli;
      else if (t.id === 'swStart') { E.baslamis = !E.baslamis; E.ilkEkstre = null; if (E.baslamis) { if (E.n < 2) { E.n = 12; E.diger = false; } if (E.siradaki < 2) E.siradaki = Math.min(5, E.n); } }
      else if (t.id === 'swNakit') E.nakitAvans = !E.nakitAvans;
      else return;
      setFieldErr('taksit', '');
      entryUpd();
    });
    byId('faizIn').addEventListener('input', function (e) { E.aylikMetni = e.target.value; entryUpd(); });
    byId('eTaksitAd').addEventListener('input', function (e) { E.taksitAd = e.target.value; taslakPlanla(); });
    byId('dateBox').addEventListener('click', function (e) {
      var t = e.target.closest('button'); if (!t || t.disabled) return;
      var v;
      if (t.id === 'dateRow') { var o = !byId('dateFold').classList.contains('open'); if (o) { E.takvimAy = GG.tarih.ayOf(E.tarih); takvimIzgara(); } fold('dateFold', o); t.setAttribute('aria-expanded', o); return; }
      if ((v = t.getAttribute('data-dv'))) { E.takvimAy = GG.tarih.ayEkle(E.takvimAy, +v); takvimIzgara(); return; }
      if ((v = t.getAttribute('data-dd'))) { E.tarih = v; setFieldErr('date', ''); fold('dateFold', false); byId('dateRow').setAttribute('aria-expanded', 'false'); dateUI(); entryUpd(); }
    });
    byId('tagBox').addEventListener('click', function (e) {
      var t = e.target.closest('button'); if (!t) return; ui.titret();
      var g = t.getAttribute('data-tg');
      if (g) { var i = E.etiketler.indexOf(g); if (i >= 0) E.etiketler.splice(i, 1); else E.etiketler.push(g); tagUI(); entryUpd(); return; }
      if (t.getAttribute('data-newtag')) { byId('tagNew').classList.toggle('open'); setTimeout(function () { byId('tagIn').focus({ preventScroll: true }); }, 30); return; }
      if (t.id === 'tagAdd') etiketEkle();
    });
    byId('tagIn').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); etiketEkle(); } });
    byId('eNote').addEventListener('input', function (e) { E.not = e.target.value; noteCnt(); notlarCiz(); taslakPlanla(); });
    P.altDugmeEl.addEventListener('click', kaydetDene);
  }
  function etiketEkle() {
    var v = byId('tagIn').value.trim(); if (!v) return;
    var var0 = (durum().etiketler || []).filter(function (x) { return GG.dogrula.esitMi(x.ad, v); })[0];
    var bitir = function (id) {
      if (E && id && E.etiketler.indexOf(id) < 0) E.etiketler.push(id);
      byId('tagIn').value = ''; byId('tagNew').classList.remove('open'); tagUI(); entryUpd();
    };
    if (var0) { bitir(var0.id); return; }
    var id = GG.sema.yeniId('et');
    ui.isle(function (ham, o) { return GG.islemler.etiketEkle(ham, v, id, o); }, { sessiz: true }).then(function (s) {
      if (!s) return;
      var yeniE = bul(durum().etiketler, id) || (durum().etiketler || []).filter(function (x) { return GG.dogrula.esitMi(x.ad, v); })[0];
      bitir(yeniE && yeniE.id);
    });
  }

  /* =====================================================================
     AYRINTI PANELİ (PROTO renderDetail / openDetail)
     ===================================================================== */
  var D = null, Dp = null;
  function kv(a, b) { return '<div class="kv"><span>' + esc(a) + '</span><b style="font-family:var(--f-t);font-size:var(--fs-body);font-weight:400;white-space:normal;text-align:right">' + esc(b) + '</b></div>'; }
  function etiketAdlari(ids) {
    var et = durum().etiketler || [];
    var a = (ids || []).map(function (id) { var x = bul(et, id); return x ? x.ad : null; }).filter(Boolean);
    return a.length ? a.join(', ') : 'Yok';
  }
  function ayrintiCiz() {
    if (!Dp) return false;
    var d = durum(), b = bugun(), h, baslik, dugmeler = '';
    if (Dp.kaynak === 'duzenli') {
      var z = bul(d.duzenliler, Dp.id); if (!z) return false;
      var ay = Dp.ay;
      var g = GG.tekrar.gerceklesmeler(z, d.gerceklesmeler, ay, ay)[0] || null;
      var et = GG.tekrar.etkin(z, ay), gelir = z.tur === 'gelir', k = kategori(z.kategoriId);
      var tamam = g && g.durum === 'tamam';
      var tutarYok = !g || g.tutarYok, tahmini = g && g.tahmini;
      var amt = tutarYok ? 'Tutar yok' : (tahmini ? 'yaklaşık ' : (gelir ? '+' : '−')) + tl(g.tutarK);
      var dr = (gelir ? 'Düzenli gelir · ' : 'Düzenli gider · ') + (tamam ? (gelir ? 'geldi' : 'ödendi') : (gelir ? 'bekleniyor' : 'ödenecek'));
      baslik = z.ad;
      var tekrar = (GG.sabitler.SIKLIKLAR[z.siklik] ? GG.sabitler.SIKLIKLAR[z.siklik].ad : '') + ' · ' + (et.gun === 'son' ? 'ayın son günü' : et.gun + '. gün');
      var sr = GG.tekrar.siraNo(z, ay);
      h = '<div class="det-top"><span class="ic" style="width:52px;height:52px;--c:' + esc(k.renk) + '">' + ic(k.simge, 26) + '</span><div class="det-amt ' + (tutarYok || tahmini ? '' : gelir ? 'pos' : tamam ? 'neg' : '') + '"' + (tutarYok ? ' style="color:var(--tx2)"' : '') + '>' + esc(amt) + '</div><div class="cap">' + esc(dr) + '</div></div>' +
        '<div class="group">' + kv('Kategori', k.ad) + kv('Tarih', g ? GG.tarih.uzunTarih(g.vade) : GG.tarih.ayAdiYilli(ay)) + kv('Tekrar', tekrar) +
        (z.kredi && sr && sr.toplam ? kv('Taksit', sr.sira + '/' + sr.toplam) : '') +
        kv('Bitiş', z.bitisAy ? GG.tarih.ayAdiYilli(z.bitisAy) : 'Süresiz') + kv('Not', z.not ? z.not : 'Yok') + kv('Etiket', etiketAdlari(z.etiketIdleri)) + '</div>' +
        '<p class="cap" style="margin:10px 4px 0">Girildi: ' + esc(zamanYazi(z.olusturma)) + '</p>';
      dugmeler += (tutarYok || tahmini) && !tamam ? '<button type="button" class="btn press" data-d="tutar">Tutar gir</button>' : '<button type="button" class="btn press" data-d="edit">Düzenle</button>';
      if (!tamam && !tutarYok && !tahmini && g) dugmeler += '<button type="button" class="bigsec press" data-d="ode">' + (gelir ? 'Geldi yap' : 'Ödendi yap') + '</button>';
      if (tamam) dugmeler += '<button type="button" class="bigsec press" data-d="odenmedi">' + (gelir ? 'Gelmedi yap' : 'Ödenmedi yap') + '</button>';
      if (z.kategoriId !== 'kredi') dugmeler += '<button type="button" class="bigsec press" data-d="dup">Aynısını ekle</button>';
      dugmeler += '<button type="button" class="bigsec press" data-d="ics">Takvime ekle</button>';
      dugmeler += '<button type="button" class="plainred press" data-d="del">Kaydı sil</button>';
      D = { z: z, g: g };
    } else {
      var r = bul(d.kayitlar, Dp.id); if (!r) return false;
      var gel = r.tur === 'gelir', kt = kategori(r.kategoriId), kart = r.kartId ? bul(d.kartlar, r.kartId) : null;
      var planli = r.tarih > b;
      var st = gel ? (planli ? 'Gelir · bekleniyor' : 'Gelir') : kart ? 'Kart harcaması · ' + GG.kart.ekstreAdi(kart, r.ekstre, b) : (planli ? 'Gider · ödenecek' : 'Gider · ödendi');
      baslik = kt.ad;
      h = '<div class="det-top"><span class="ic" style="width:52px;height:52px;--c:' + esc(kt.renk) + '">' + ic(kt.simge, 26) + '</span><div class="det-amt ' + (gel ? 'pos' : planli ? '' : 'neg') + '">' + (gel ? '+' : '−') + esc(tl(etkinK(r))) + '</div><div class="cap">' + esc(st) + '</div></div>' +
        '<div class="group">' + kv('Kategori', kt.ad) + kv('Tarih', GG.tarih.uzunTarih(r.tarih)) +
        kv('Ödeme şekli', kart ? kart.ad + (kart.son4 ? ' •••• ' + kart.son4 : '') : 'Nakit / banka') +
        kv('Not', r.not ? r.not : 'Yok') + kv('Etiket', etiketAdlari(r.etiketIdleri)) + '</div>' +
        '<p class="cap" style="margin:10px 4px 0">Girildi: ' + esc(zamanYazi(r.olusturma)) + '</p>';
      dugmeler = '<button type="button" class="btn press" data-d="edit">Düzenle</button>';
      if (planli) dugmeler += '<button type="button" class="bigsec press" data-d="ode">' + (gel ? 'Geldi yap' : 'Ödendi yap') + '</button>';
      dugmeler += '<button type="button" class="bigsec press" data-d="dup">Aynısını ekle</button>';
      if (planli) dugmeler += '<button type="button" class="bigsec press" data-d="ics">Takvime ekle</button>';
      dugmeler += '<button type="button" class="plainred press" data-d="del">Kaydı sil</button>';
      D = { r: r };
    }
    Ad.baslikEl.textContent = baslik;
    ui.yamala(Ad.govde, h + '<div style="margin-top:16px" data-key="dg">' + dugmeler + '</div>');
    return true;
  }
  var Ad = null;
  function ayrinti(p) {
    if (!Ad) {
      Ad = ui.panel.olustur({ id: 'ovDet', baslik: 'Kayıt', kapatEtiketi: 'Kapat' });
      Ad.govde.addEventListener('click', function (e) {
        var b = e.target.closest('[data-d]'); if (!b || !Dp) return;
        var ne = b.getAttribute('data-d'), p2 = { kaynak: Dp.kaynak, id: Dp.id, ay: Dp.ay }, dd = D;
        if (ne === 'ode' || ne === 'odenmedi') {
          var ur;
          if (p2.kaynak === 'kayit') ur = function (ham, o) { return GG.islemler.planliyiTamamla(ham, p2.id, o); };
          else if (ne === 'ode') ur = function (ham, o) { return GG.islemler.duzenliOde(ham, p2.id, p2.ay, dd.g.tutarK, o); };
          else ur = function (ham, o) { return GG.islemler.duzenliOdemeSil(ham, p2.id, p2.ay, o); };
          ui.panel.kapat();
          setTimeout(function () { ui.isle(ur); }, GECIKME());
          return;
        }
        ui.panel.kapat();
        setTimeout(function () {
          if (ne === 'edit') duzenle(p2);
          else if (ne === 'tutar') tutarGir({ duzenliId: p2.id, ay: p2.ay });
          else if (ne === 'dup') kopya(p2);
          else if (ne === 'ics') takvim(p2);
          else if (ne === 'del') sil(p2);
        }, GECIKME());
      });
    }
    Dp = { kaynak: p.kaynak === 'duzenli' ? 'duzenli' : 'kayit', id: p.id, ay: p.ay || null };
    if (Dp.kaynak === 'duzenli' && !Dp.ay) {
      var z = bul(durum().duzenliler, p.id), bu = GG.tarih.ayOf(bugun());
      var aylar = z ? GG.tekrar.aylar(z, bu, GG.tarih.ayEkle(bu, 12)) : [];
      Dp.ay = aylar[0] || (z ? z.baslangicAy : bu);
    }
    if (!ayrintiCiz()) return;
    ui.panel.ac(Ad.kok, { yenile: function () { if (!ayrintiCiz()) ui.panel.kapat({ zorla: true }); } });
  }

  /* =====================================================================
     SİLME (AKIS §4, K1-K3)
     ===================================================================== */
  function sil(p) {
    var d = durum();
    if (p.kaynak === 'duzenli') {
      var z = bul(d.duzenliler, p.id); if (!z) return;
      var ay = p.ay || GG.tarih.ayOf(bugun());
      var ks = GG.tekrar.kapsamSecenekleri(z, ay) || {};
      var odenmis = (d.gerceklesmeler || []).filter(function (g) { return g.duzenliId === z.id; });
      var once = odenmis.filter(function (g) { return g.ay < ay; }).length;
      var sec = [{ etiket: 'Yalnız bu ayı sil', stil: 'yikici', k: 'bu' }];
      if (ks.buVeSonraki) sec.push({ etiket: 'Bu ay ve sonrakileri sil', stil: 'yikici', k: 'buVeSonraki' });
      sec.push({ etiket: odenmis.length ? 'Hepsini sil, ödenmişler dahil' : 'Hepsini sil', stil: 'yikici', k: 'hepsi' });
      sec.push({ etiket: 'Vazgeç', stil: 'iptal' });
      ui.sor({ tur: 'eylem', baslik: z.ad + ' her ay tekrarlanıyor', mesaj: ks.buVeSonraki && once ? 'Bu ay ve sonrakileri silerseniz ödenmiş ' + once + ' satır kalır.' : '', dugmeler: sec })
        .then(function (i) {
          if (i == null || !sec[i].k) return;
          var kap = sec[i].k;
          ui.isle(function (ham, o) { return GG.islemler.duzenliSil(ham, z.id, ay, kap, o); });
        });
      return;
    }
    var k = bul(d.kayitlar, p.id); if (!k) return;
    if (sabitEkstrede(k)) { sabitUyari(k); return; }
    GG.depo.isle(function (ham, o) { return GG.islemler.kayitSil(ham, [p.id], o); }).then(ui.islemToast, function (h) {
      if (h && h.hataKodu === 'sabitEkstredeSilinemez') sabitUyari(k);
      else ui.depoHatasi(h).then(function (c) { if (c === 'tekrar') sil(p); });
    });
  }
  /* H-Ş12: ekstresi sabit (ödemesi ya da banka tutarı dolu) kart kaydı silinmez */
  function sabitEkstrede(k) {
    if (!k || !k.kartId || !k.ekstre) return false;
    return ekstreSabitMi(k.kartId, k.ekstre);
  }
  /* H-Ş19: sabit ekstre tanımının tek kaynağı çekirdek (GG.kart.sabitMi). Yoksa geriye uyum için aynı kurallar:
     ödemesi var, banka tutarı dolu, taksitlendirilmiş ya da ödemesiz kapanmış (alacak/sıfır) */
  function ekstreSabitMi(kartId, ay) {
    /* tam kural için ekstre HESABI verilir (ekstreHesaplari); içeriksiz ayda depodaki Ekstre kaydı */
    var d = durum(), eh = null;
    try { eh = (GG.kart.ekstreHesaplari(d, kartId, bugun()) || []).filter(function (x) { return x.ay === ay; })[0] || null; } catch (x) { eh = null; }
    return !!GG.kart.sabitMi(eh || bul(d.ekstreler, 'ekstre:' + kartId + ':' + ay));
  }
  function sabitUyari(k) {
    var m = '';
    try { m = GG.dogrula.mesaj('sabitEkstredeSilinemez'); } catch (e) { m = ''; }
    ui.sor({ tur: 'uyari', baslik: 'Bu kayıt silinemez', mesaj: m || 'Bu kayıt ödenmiş bir ekstrede. Bankadan iade geldiyse İade girin; tutar yanlışsa düzenleyin.',
      dugmeler: [{ etiket: 'İade gir', stil: 'varsayilan' }, { etiket: 'Tutarı düzenle', stil: 'varsayilan' }, { etiket: 'Vazgeç', stil: 'iptal' }] })
      .then(function (i) {
        if (i === 1) { duzenle({ kaynak: 'kayit', id: k.id }); return; }
        if (i !== 0) return;
        /* iade girişi kart ekranının işidir; eylem yoksa kartın ilk açık ekstresi açılır */
        if (GG.ekran.eylemVarMi('kartlar', 'iadeGir')) { GG.ekran.eylem('kartlar', 'iadeGir', { kartId: k.kartId, kayitId: k.id }); return; }
        var kart = bul(durum().kartlar, k.kartId), ay = k.ekstre;
        try { if (kart && GG.kart.yazilacakEkstre) ay = GG.kart.yazilacakEkstre(kart, durum().ekstreler || [], bugun(), bugun()).ay; } catch (e) { /* yok */ }
        GG.ekran.eylem('kartlar', 'ekstreAyrintisi', { kartId: k.kartId, ay: ay });
      });
  }

  /* =====================================================================
     TAKVİME EKLE (.ics)
     ===================================================================== */
  function takvim(p) {
    var d = durum(), b = bugun(), ogeler = [];
    try {
      if (p.kaynak === 'kayit') { var k = bul(d.kayitlar, p.id); if (k) ogeler.push(GG.ics.kayitOge(k)); }
      else if (p.kaynak === 'duzenli') { var z = bul(d.duzenliler, p.id), o = z && GG.ics.duzenliOge(z, b); if (o) ogeler.push(o); }
      else if (p.kaynak === 'ekstre') {
        var kart = bul(d.kartlar, p.kartId), eh = kart && GG.kart.ekstreHesabi(d, p.kartId, p.ay, b);
        if (eh) ogeler.push(GG.ics.ekstreOge(kart, eh));
      }
      else if (p.kaynak === 'hepsi') ogeler = GG.ics.tumOdemeler(d, b) || [];
    } catch (e) { if (window.console) console.error(e); ogeler = []; }
    if (!ogeler.length) { ui.toast('Takvime eklenecek ödeme yok'); return; }
    var gunler = hatirlatmaGunleri();
    ui.sor({ tur: 'eylem', baslik: 'Takvime ekle', mesaj: 'Ödemeden kaç gün önce hatırlatılsın?',
      dugmeler: gunler.map(function (n) { return { etiket: n + ' gün önce', stil: 'varsayilan' }; }).concat([{ etiket: 'Vazgeç', stil: 'iptal' }]) })
      .then(function (i) {
        if (i == null) return;
        var n = gunler[i];
        var metin = GG.ics.olustur(ogeler, n, new Date().toISOString());
        var blob = new Blob([metin], { type: 'text/calendar;charset=utf-8' });
        ui.dosyaPaylas({ blob: blob, dosyaAdi: GG.ics.dosyaAdi(ogeler.length === 1), baslik: 'Takvim' }).then(function (r) {
          if (r !== 'iptal') ui.toast('Takvim dosyası hazır · ' + n + ' gün önce hatırlatır');
        });
      });
  }

  /* =====================================================================
     ARAMA, ETİKET TOPLAMLARI, TOPLU SİLME (PROTO renderSearch, AKIS K5)
     ===================================================================== */
  var A = null, S = { metin: '', etiketler: [], kategoriId: '', odeme: '', tarih: 'hepsi', sec: false, secili: [] }, araT = null;
  function aramaSorgusu() {
    var b = bugun(), q = {};
    if (S.metin.trim()) q.metin = S.metin.trim();
    if (S.etiketler.length) q.etiketIdleri = S.etiketler.slice();
    if (S.kategoriId) q.kategoriId = S.kategoriId;
    if (S.odeme) q.kartId = S.odeme;
    if (S.tarih === 'buAy') { q.basTarih = GG.tarih.ayinGunu(GG.tarih.ayOf(b), 1); q.bitTarih = b; }
    else if (S.tarih === 'uc') { q.basTarih = GG.tarih.tarihAyEkle(b, -3); q.bitTarih = b; }
    else if (S.tarih === 'yil') { q.basTarih = GG.tarih.yap(GG.tarih.yilOf(b), 1, 1); q.bitTarih = b; }
    return q;
  }
  function aramaCiz() {
    if (!A) return;
    var d = durum(), et = d.etiketler || [];
    var sonuc = [];
    try { sonuc = GG.rapor.ara(d, aramaSorgusu()) || []; } catch (e) { if (window.console) console.error(e); }
    S.secili = S.secili.filter(function (id) { return sonuc.some(function (r) { return r.kaynak === 'kayit' && r.id === id; }); });
    var tags = et.map(function (t) { return '<button type="button" class="tchip press" aria-pressed="' + (S.etiketler.indexOf(t.id) >= 0) + '" data-tag="' + esc(t.id) + '">' + esc(t.ad) + '</button>'; }).join('');
    var top = '';
    try {
      if (S.etiketler.length) {
        var tt = GG.rapor.etiketToplami(d, S.etiketler);
        var ad = S.etiketler.map(function (id) { var x = bul(et, id); return x ? x.ad : ''; }).join(' + ');
        top = '<div class="group" style="margin:12px 0" data-key="tt"><div class="kv"><span>' + esc(ad) + ' · gider</span><b>' + tl(tt.giderK) + '</b></div>' + (tt.gelirK ? '<div class="kv"><span>' + esc(ad) + ' · gelir</span><b class="pos">+' + tl(tt.gelirK) + '</b></div>' : '') + '</div>';
      } else if (et.length) {
        var tl2 = GG.rapor.etiketToplamlari(d) || [];
        top = '<div class="lblh" data-key="etb">Etiket toplamları</div><div class="group" style="margin-bottom:12px" data-key="etl">' + et.map(function (t) {
          var x = tl2.filter(function (y) { return y.etiketId === t.id; })[0];
          return '<div class="kv" data-key="et' + esc(t.id) + '"><span>' + esc(t.ad) + '</span><b>' + tl(x ? x.giderK : 0) + '</b></div>';
        }).join('') + '</div>';
      }
    } catch (e) { top = ''; }
    var liste = sonuc.length ? '<ul class="group" data-key="sl">' + sonuc.slice(0, 300).map(function (r) {
      var k = kategori(r.kategoriId), gelir = r.tur === 'gelir', secilir = S.sec && r.kaynak === 'kayit';
      var sec = secilir ? '<span class="selc" aria-hidden="true">' + ic('check', 18) + '</span>' : '';
      var etA = (r.etiketIdleri || []).map(function (id) { var x = bul(et, id); return x ? x.ad : null; }).filter(Boolean).join(', ');
      return '<li class="row" data-key="' + esc(r.kaynak + ':' + r.id) + '"' + (secilir ? ' aria-checked="' + (S.secili.indexOf(r.id) >= 0) + '"' : '') + '><div class="row-main" role="' + (secilir ? 'checkbox' : 'button') + '" tabindex="0"' + (secilir ? ' aria-checked="' + (S.secili.indexOf(r.id) >= 0) + '"' : '') + ' data-open="' + esc(r.kaynak + ':' + r.id) + '" aria-label="' + esc(r.ad) + (secilir ? ', seç' : ', ayrıntıyı aç') + '">' + sec + ui.rozet(k) +
        '<div class="rt"><b>' + esc(r.ad) + '</b><small>' + esc(GG.tarih.kisaTarih(r.tarih, bugun())) + (etA ? ' · ' + esc(etA) : '') + '</small></div><span class="amt ' + (gelir ? 'pos' : '') + '">' + (r.tutarK == null ? '—' : (gelir ? '+' : '−') + tl(r.tutarK)) + '</span></div></li>';
    }).join('') + '</ul>' + (sonuc.length > 300 ? '<p class="cap" style="margin:10px 4px">İlk 300 sonuç gösteriliyor. Aramayı daraltın.</p>' : '')
      : '<div class="group" data-key="sbos"><div class="empty">Eşleşen kayıt yok.</div></div>';
    var secbar = S.sec
      ? '<div class="secbar" data-key="sb"><button type="button" class="bigsec d press" data-sil' + (S.secili.length ? '' : ' disabled') + '>Sil (' + S.secili.length + ')</button><button type="button" class="bigsec press" data-secbit>İptal</button></div>'
      : '<div class="secbar" data-key="sb"><button type="button" class="bigsec press" data-secbas>Seç</button></div>';
    ui.yamala(byId('srTags'), tags);
    ui.yamala(byId('srTot'), top);
    ui.yamala(byId('srList'), secbar + liste);
  }
  function araSelectleri() {
    var d = durum();
    var kat = '<option value="">Bütün kategoriler</option>' + ['gider', 'gelir'].map(function (t) {
      return kategoriler(t).map(function (k) { return '<option value="' + esc(k.id) + '">' + esc(k.ad) + (t === 'gelir' ? ' (gelir)' : '') + '</option>'; }).join('');
    }).join('');
    var od = '<option value="">Bütün ödeme şekilleri</option><option value="nakit">Nakit / banka</option>' + (d.kartlar || []).map(function (c) { return '<option value="' + esc(c.id) + '">' + esc(c.ad) + '</option>'; }).join('');
    byId('srKat').innerHTML = kat; byId('srKat').value = S.kategoriId;
    byId('srOde').innerHTML = od; byId('srOde').value = S.odeme;
  }
  function ara() {
    if (!A) {
      A = ui.panel.olustur({ id: 'ovSearch', baslik: 'Kayıtlarda ara', kapatEtiketi: 'Kapat' });
      A.govde.innerHTML = '<input class="field srq" id="srQ" type="search" placeholder="Ad, not ya da kategori" autocomplete="off" aria-label="Ara">' +
        '<div class="srfil"><select class="sel" id="srKat" aria-label="Kategori"></select><select class="sel" id="srOde" aria-label="Ödeme şekli"></select></div>' +
        '<div class="chips" id="srTarih" role="radiogroup" aria-label="Tarih" style="margin-bottom:10px"></div>' +
        '<div class="chips" id="srTags" role="group" aria-label="Etiket filtresi"></div><div id="srTot"></div><div id="srList"></div>';
      byId('srQ').addEventListener('input', function (e) { S.metin = e.target.value; clearTimeout(araT); araT = setTimeout(aramaCiz, 120); });
      byId('srKat').addEventListener('change', function (e) { S.kategoriId = e.target.value; aramaCiz(); });
      byId('srOde').addEventListener('change', function (e) { S.odeme = e.target.value; aramaCiz(); });
      byId('srTarih').addEventListener('click', function (e) {
        var b = e.target.closest('[data-tr]'); if (!b) return;
        S.tarih = b.getAttribute('data-tr'); tarihCipleri(); aramaCiz();
      });
      byId('srTags').addEventListener('click', function (e) {
        var b = e.target.closest('[data-tag]'); if (!b) return;
        var t = b.getAttribute('data-tag'), i = S.etiketler.indexOf(t);
        if (i >= 0) S.etiketler.splice(i, 1); else S.etiketler.push(t);
        aramaCiz();
      });
      var secAc = function (o) {
        var anahtar = o.getAttribute('data-open'), j = anahtar.indexOf(':'), kaynak = anahtar.slice(0, j), id = anahtar.slice(j + 1);
        if (S.sec && kaynak === 'kayit') {
          var i = S.secili.indexOf(id); if (i >= 0) S.secili.splice(i, 1); else S.secili.push(id);
          aramaCiz(); return;
        }
        ui.panel.kapat();
        setTimeout(function () {
          if (kaynak === 'taksit') GG.ekran.eylem('kartlar', 'taksitIslemleri', { planId: id });
          else ayrinti({ kaynak: kaynak === 'duzenli' ? 'duzenli' : 'kayit', id: id });
        }, GECIKME());
      };
      byId('srList').addEventListener('click', function (e) {
        if (e.target.closest('[data-secbas]')) { S.sec = true; S.secili = []; aramaCiz(); return; }
        if (e.target.closest('[data-secbit]')) { S.sec = false; S.secili = []; aramaCiz(); return; }
        if (e.target.closest('[data-sil]')) { topluSil(); return; }
        var o = e.target.closest('[data-open]'); if (o) secAc(o);
      });
      byId('srList').addEventListener('keydown', function (e) {
        if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[data-open]')) { e.preventDefault(); secAc(e.target); }
      });
    }
    S = { metin: '', etiketler: [], kategoriId: '', odeme: '', tarih: 'hepsi', sec: false, secili: [] };
    byId('srQ').value = '';
    araSelectleri(); tarihCipleri(); aramaCiz();
    ui.panel.ac(A.kok, { odak: byId('srQ'), yenile: function () { araSelectleri(); aramaCiz(); } });
  }
  function tarihCipleri() {
    chipList(byId('srTarih'), [['hepsi', 'Hepsi'], ['buAy', 'Bu ay'], ['uc', 'Son 3 ay'], ['yil', 'Bu yıl']], S.tarih, 'data-tr');
  }
  function topluSil() {
    var d = durum(), ids = S.secili.slice();
    var hepsi = ids.map(function (id) { return bul(d.kayitlar, id); }).filter(Boolean);
    /* H-Ş12: ödenmiş ekstredekiler atlanır */
    var kayitlar = hepsi.filter(function (k) { return !sabitEkstrede(k); }), atlanan = hepsi.length - kayitlar.length;
    var atlaMetni = atlanan ? atlanan + ' kayıt ödenmiş ekstrede olduğu için silinmedi' : '';
    if (!kayitlar.length) { if (atlanan) ui.toast(atlaMetni); return; }
    ids = kayitlar.map(function (k) { return k.id; });
    var n = kayitlar.length, top = GG.para.topla(kayitlar.map(etkinK));
    ui.sor({ tur: 'eylem', baslik: n + ' kayıt silinsin mi?', mesaj: 'Toplam ' + tlTam(top) + '. Silinen kayıtları 30 gün içinde "Son değişiklikler"den geri alabilirsiniz.',
      dugmeler: [{ etiket: n + ' kaydı sil', stil: 'yikici' }, { etiket: 'Vazgeç', stil: 'iptal' }] })
      .then(function (i) {
        if (i !== 0) return;
        ui.isle(function (ham, o) { return GG.islemler.kayitSil(ham, ids, o); }, { sessiz: !!atlanan }).then(function (s) {
          if (!s) return;
          if (atlanan) ui.islemToast({ gunlukId: s.gunlukId, ozet: Object.assign({}, s.ozet, { mesaj: (s.ozet && s.ozet.mesaj ? s.ozet.mesaj + ' · ' : '') + atlaMetni }) });
          S.sec = false; S.secili = []; aramaCiz();
        });
      });
  }

  /* =====================================================================
     KAYIT
     ===================================================================== */
  GG.ekran.kaydet('kayit', {
    sekme: null,
    kur: function () { paneliKur(); },
    eylemler: {
      yeni: function (p) { yeni(p); },
      duzenle: function (p) { duzenle(p); },
      planDuzenle: function (p) { planDuzenle(p); },
      kopya: function (p) { kopya(p); },
      ayrinti: function (p) { ayrinti(p); },
      tutarGir: function (p) { tutarGir(p); },
      ara: function () { ara(); },
      /* ARAYÜZ-1 iç eylemleri */
      sil: function (p) { sil(p); },
      takvim: function (p) { takvim(p); },
      taslakDene: function () {
        return Promise.resolve(GG.depo.taslakOku('kayit')).then(function (t) {
          if (!t || !t.zaman) return false;
          if (Date.now() - new Date(t.zaman).getTime() > 7 * 864e5) { taslakSil(); return false; }
          yeni({ taslak: t }); return true;
        }).catch(function () { return false; });
      }
    }
  });
})();
