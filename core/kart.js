// GG.kart — kesim, son ödeme, ekstre hesabı, devir, limit, kart özeti (MIMARI D.5, D.1-5..D.1-8)
// SOZLESME-NOTU (kart.js):
//  1. TaksitOzeti hesabı (D.6 taksit.ozet) burada `planOzeti` adıyla durur; taksit.ozet bunu çağırır.
//     Neden: kart.ozet → planlar: TaksitOzeti[] ister, ama taksit.js kart.js'e bağlıdır (A.3 yükleme sırası).
//     Aynı nedenle `kilitliMi` ve `satirDurumu` burada da var; GG.taksit aynılarını dışa açar.
//  2. Ödeme kaydı olan ekstre, kesim tarihi bugünden sonra görünse bile (kart kesim günü sonradan
//     değiştirildiyse, H-7) kapanmış sayılır: ödenmiş paranın borcu yeniden doğmasın. Normal akışta
//     ödeme yalnız kesimden sonra yapılabildiği için (H-14) D.5 tanımıyla aynı sonucu verir.
//  3. Tutarı 0 olan "bankaFarki" kalemi yazılmaz (banka tutarı uygulamayla aynıysa satır gereksiz).
//  4. KartOzeti.sonrakiEkstre: ekstreAyi(kart, bugun) ayı kesilmişse (bugün kesim günü) bir sonraki ay.
// 17. Z1: ekstreTaksit ve nakitAvans planında satır YA DA ek kalem (ör. erken kapama) kesilmiş ya da sabit ekstredeyse
//     silme reddedilir (taksitlendirmeBasladi / nakitAvansBasladi); plan bitmişse arsivOnerilir: true.
// 16. H-Ş20 silme: nakitAvans planı kilitli satırı (ya da ek kalemi) varsa 'nakitAvansBasladi'; yoksa tümden silinir.
//     silmeEtkisi dönüşüne `tumdenSilinir` eklendi (ekstreTaksit ve nakitAvans planı tümden silinir).
// 15. H-Ş19: sabitMi(ekstre|EkstreHesabi) tek kaynak; tam kural için `ekstreler` olarak kart.ekstreHesaplari(...) verin.
//     EkstreHesabi yeni alanlar: bankaTutariK, taksitlendirme. Kayıt düzeltmesinde iade (tur:'iade') kalemi adı "İade: X",
//     alanı iade:true (Y6). Borcu 0 ödemesiz kapanan ekstrenin dağılımı sonraki içerikli ekstrenin dağılımına eklenir (Y3).
//     Arşivli plan bitmiş değilse KartOzeti.planlar'da yeniden görünür (Y7).
// 14. H-Ş18: silmeEtkisi ekstre taksitlendirme planında: kilitli satır varsa neden 'taksitlendirmeBasladi'; yoksa
//     silinebilir, taksitlendirmeGeriAlinir: true, kaynakAy = bağlı ekstre ayı. VERİ planı silerken o ekstrenin
//     taksitlendirme alanını null yapmalı. borcDegisimK faizsizde 0; faizli planda −faiz (taksitlendirme geri alınınca
//     banka faizi de kalkar). Dönüşe iki alan eklendi: taksitlendirmeGeriAlinir, kaynakAy.
// 13. kayitEtkinK(kayit) = tutarK + Σ duzeltmeler.tutarK (iade eksi düzeltme); iadeSiniriK(kayit) = max(0, etkin),
//     nakit ya da gelir kayıtta 0. silmeEtkisi plan: açık satır yoksa arsivOnerilir yalnız bütün satırlar ve ek kalemler
//     KAPANMIŞ ekstredeyse true (neden 'planArsivlenmeli'); değilse neden 'planBekliyor', arsivOnerilir false.
// 12. H-Ş13..H-Ş15 (denetim): kilitliMi(satir, kart, bugun, ekstreler?) sabit ekstreyi de kilitler; ödeme
//     `odeme.parcalar: [{tarih, tutarK, devirAyi?}]` (yoksa {tarih, tutarK} tek parça); ödenen = Σ parçalar.
//     Devir hedefi = max(ay + 1, parçalardaki devirAyi ya da ekstreAyi(parça tarihi)). VERİ her parçaya
//     devirAyi = yazilacakEkstre(kart, ekstreler, bugun, bugun).ay yazmalı (kesim günü değişiminde devir kaymasın).
//     Taksitlendirilen ekstrenin dağılımı taksitlere, ödemesiz kapanan ekstrenin dağılımı devrine taşınır (H-Ş14).
//     Yeni: sonSabitAy, silmeEtkisi, taksitlendirmeDenetle, dagilimBol, odemeParcalari.
// 11. H-Ş11: yazilacakEkstre(kart, ekstreler: Ekstre[], kayitTarihi: Tarih, bugun: Tarih) → {ay, dogalAy, kaydirildi}.
//     "Sabit" ekstre = odeme dolu ya da bankaTutariK dolu (ekstreler içinde kart.id'ye ait olanlar). Doğal ay ya da
//     sonrası sabitse ay = son sabit ay + 1. bugun şimdilik kullanılmaz (imza kararlılığı). ekstreSecenekleri'ne isteğe
//     bağlı 5. parametre `ekstreler` ve her seçeneğe `acik` eklendi (acik = son sabit aydan sonra; ekstreler yoksa true).
//  9. H-Ş9: Ekstre.odeme {tur:'tamami'} ödeme anındaki tutarı tutarK'da SABİT taşır (VERİ yazar; B.2'deki
//     "tamami → tutarK null" değişir). Sonra düşen tutar 'kismi' gibi işlenir: durum 'kismi', devredenK = kalan,
//     ödenen tutar sabit kalır. Sonra düşen tutar BU ekstrede kalır: durum 'kesildi', kapandi false, odenenK > 0,
//     kalanK = borcK − odenenK, son ödeme geçtiyse gecikti (H-5). Ödeme borçtan büyükse fazlası alacak devreder (H-41).
//     'kismi' ödemede kalan yine sonraki ekstreye devreder (H-13). Kalanı ödemek için VERİ odeme.tutarK'ya ekler.
//     kullanilanK = Σ kapanmamış (borcK − odenenK). tutarK null olan eski 'tamami' kayıtları dinamik kalır.
//     Yeni alan gerekmedi: kalanK artık kapanmamış ekstrede borcK − odenenK.
// 10. H-Ş10: odemeAcikMi(kart, ay, bugun) = kesim < bugün; taksitlendirmeAcikMi = odemeAcikMi ve bugün ≤ son ödeme;
//     islemKapisi(kart, ay, bugun, 'odeme'|'esitleme'|'taksitlendirme') → null | {alan:'tarih', kod, mesaj}.
//     kesildiMi, kilit (D.1-7, T42) ve ekstre durumu değişmedi: kesim günü kesilmiş sayılmaya devam eder.
//  8. bankaFarki = bankaTutariK − (1..5 kalemleri toplamı); D.5'teki "1..6" yerine. Taksitlendirme (6) farka girmez:
//     eşitlenmiş ekstre sonradan taksitlendirilince borç = bankaTutariK − taksitlendirilen olur (ARAYÜZ-2 bulgusu).
//  7. H-Ş5: sonOdemeTarihi = ay seçimi ayarlanan sayılarla ('son' = 31 sayılır), sonra sıkıştırma, ≤ kesim ise kesim + 1 gün.
//     Ekstre kimliği kesim ayıdır. ekstreOdemeAyindan yalnız kullanıcının "hangi ay ödenecek" girdisini çevirmek
//     için kalır (çakışmada önceki ekstre seçilir); kimlik için kullanılmamalı. Yeni: ekstreSecenekleri(kart, basAy,
//     adet, bugun) → [{ay, ad, kesimTarihi, sonOdemeTarihi, odemeAyi}] (seçici kesim ayını saklasın diye).
//     ekstreAdi(kart, ay, bugun): ödeme ayı komşu ekstreyle aynıysa "1 Mart'ta ödenecek ekstre".
//  6. TaksitOzeti'ne `iadeK` eklendi (H-Ş3): kısmi iadelerin toplamı ("300 TL iade" gösterimi için).
//  5. acikTaksitVarMi: ödenmemiş (bekliyor ya da ekstrede) iptal olmayan taksit satırı var mı.
(function (kok, fabrika) {
  if (typeof module === 'object' && module.exports) {
    module.exports = fabrika(require('./sabitler.js'), require('./para.js'), require('./tarih.js'));
  } else {
    kok.GG = kok.GG || {};
    kok.GG.kart = fabrika(kok.GG.sabitler, kok.GG.para, kok.GG.tarih);
  }
}(typeof self !== 'undefined' ? self : this, function (sabitler, para, tarih) {
  'use strict';
  var GGHata = sabitler.GGHata;

  // ---- tarih kuralları ----
  function kesimTarihi(kart, ay) { return tarih.ayinGunu(ay, kart.kesimGunu); }
  function ekstreAyi(kart, t) {
    var a = tarih.ayOf(t);
    return tarih.gunOf(t) <= tarih.etkinGun(kart.kesimGunu, a) ? a : tarih.ayEkle(a, 1);
  }
  // H-Ş5: ay, ayarlanan sayılarla seçilir ('son' = 31); gün sıkıştırılır; sonuç kesimden sonra değilse kesim + 1 gün.
  function gunSayisi(g) { return g === 'son' ? 31 : g; }
  function sonOdemeTarihi(kart, ay) {
    var kesim = kesimTarihi(kart, ay);
    var odAy = gunSayisi(kart.sonOdemeGunu) > gunSayisi(kart.kesimGunu) ? ay : tarih.ayEkle(ay, 1);
    var aday = tarih.ayinGunu(odAy, kart.sonOdemeGunu);
    return aday > kesim ? aday : tarih.gunEkle(kesim, 1);
  }
  function odemeAyi(kart, ay) { return tarih.ayOf(sonOdemeTarihi(kart, ay)); }
  function ekstreOdemeAyindan(kart, oAy) {
    var adaylar = [tarih.ayEkle(oAy, -1), oAy];
    for (var i = 0; i < adaylar.length; i++) if (odemeAyi(kart, adaylar[i]) === oAy) return adaylar[i];
    return adaylar[0];
  }
  // H-Ş5: komşu ekstreyle ödeme ayı çakışıyorsa ad tarihli yazılır ("1 Mart'ta ödenecek ekstre").
  function odemeAyiCakisiyorMu(kart, ay) {
    var o = odemeAyi(kart, ay);
    return odemeAyi(kart, tarih.ayEkle(ay, -1)) === o || odemeAyi(kart, tarih.ayEkle(ay, 1)) === o;
  }
  function ekstreAdi(kart, ay, bugun) {
    if (!odemeAyiCakisiyorMu(kart, ay)) return tarih.ayAdi(odemeAyi(kart, ay), bugun) + ' ekstresi';
    var p = tarih.parcala(sonOdemeTarihi(kart, ay));
    var yilli = bugun !== undefined && bugun !== null && tarih.yilOf(bugun) !== p.yil;
    var yer = yilli ? tarih.AY_ADLARI[p.ay - 1] + ' ' + p.yil + tarih.sayiEki(p.yil, 'bulunma') : tarih.AY_BULUNMA[p.ay - 1];
    return p.gun + ' ' + yer + ' ödenecek ekstre';
  }
  // Ekstre seçici için: kesim ayı anahtarıyla (kimlik) art arda 'adet' ekstre (H-Ş5)
  // H-Ş11: ödenmiş (tamamı/kısmi) ya da bankayla eşitlenmiş ekstreler "sabit"tir; bu kartın en son sabit ekstre ayı
  // H-Ş19: sabit ekstre = ödemesi var | bankaTutariK dolu | taksitlendirilmiş | kesilmiş ve ödemesiz kapanmış (borç ≤ 0).
  // e: Ekstre kaydı ya da EkstreHesabi. Son koşul yalnız EkstreHesabi'nde görülür (kapandi/durum alanı).
  function sabitMi(e) {
    if (!e) return false;
    if (e.odeme) return true;
    if (e.bankaTutariK !== null && e.bankaTutariK !== undefined) return true;
    if (e.taksitlendirme) return true;
    return e.kapandi === true && (e.durum === 'alacak' || e.durum === 'odendi');
  }
  // ekstreler: kart.ekstreHesaplari(...) çıktısı (tam kural) ya da Ekstre kayıtları (ödemesiz kapanmışı göremez)
  function sonSabitAy(kart, ekstreler) {
    var son = null;
    (ekstreler || []).forEach(function (e) {
      if (e.kartId !== kart.id) return;
      if (sabitMi(e) && (son === null || e.ay > son)) son = e.ay;
    });
    return son;
  }
  function ekstreSecenekleri(kart, basAy, adet, bugun, ekstreler) {
    var sabit = sonSabitAy(kart, ekstreler);
    var c = [];
    for (var i = 0; i < adet; i++) {
      var ay = tarih.ayEkle(basAy, i);
      c.push({ ay: ay, ad: ekstreAdi(kart, ay, bugun), kesimTarihi: kesimTarihi(kart, ay), sonOdemeTarihi: sonOdemeTarihi(kart, ay), odemeAyi: odemeAyi(kart, ay),
        acik: sabit === null || ay > sabit });
    }
    return c;
  }
  // H-Ş11: kart kaydının yazılacağı ekstre. Doğal ekstre (ekstreAyi) ya da sonrası sabitse son sabit ekstreden sonraki ay.
  function yazilacakEkstre(kart, ekstreler, kayitTarihi, bugun) {
    var dogal = ekstreAyi(kart, kayitTarihi);
    var sabit = sonSabitAy(kart, ekstreler);
    if (sabit !== null && sabit >= dogal) return { ay: tarih.ayEkle(sabit, 1), dogalAy: dogal, kaydirildi: true };
    return { ay: dogal, dogalAy: dogal, kaydirildi: false };
  }
  function kesildiMi(kart, ay, bugun) { return kesimTarihi(kart, ay) <= bugun; }

  // H-Ş10 tarih kapıları (VERİ indirgeyicileri ve arayüz çağırır). Ekstre kesim gününün ertesi günü kesinleşir.
  function odemeAcikMi(kart, ay, bugun) { return kesimTarihi(kart, ay) < bugun; }
  function taksitlendirmeAcikMi(kart, ay, bugun) { return odemeAcikMi(kart, ay, bugun) && bugun <= sonOdemeTarihi(kart, ay); }
  // islem: 'odeme' | 'esitleme' | 'taksitlendirme' → null (açık) | { alan:'tarih', kod, mesaj }
  function islemKapisi(kart, ay, bugun, islem) {
    var kod = null;
    if (!odemeAcikMi(kart, ay, bugun)) kod = 'ekstreKesilmedi';
    else if (islem === 'taksitlendirme' && !taksitlendirmeAcikMi(kart, ay, bugun)) kod = 'taksitlendirmeGecti';
    return kod ? { alan: 'tarih', kod: kod, mesaj: sabitler.MESAJLAR[kod] } : null;
  }

  function secilebilirKartlar(durum) {
    return (durum.kartlar || []).filter(function (k) { return k.durum === 'aktif'; })
      .slice().sort(function (a, b) { return a.sira !== b.sira ? a.sira - b.sira : (a.id < b.id ? -1 : a.id > b.id ? 1 : 0); });
  }

  function kartBul(durum, kartId) {
    var l = durum.kartlar || [];
    for (var i = 0; i < l.length; i++) if (l[i].id === kartId) return l[i];
    throw new GGHata('kartYok', { ek: { kartId: kartId } });
  }
  function kategoriAdi(durum, id) { var k = sabitler.kategori(durum, id); return k ? k.ad : ''; }

  function dagilimEkle(hedef, kategoriId, tutarK) {
    if (tutarK === 0) return;
    hedef.push({ kategoriId: kategoriId, tutarK: tutarK });
  }
  function dagilimBirlestir(parcalar) {
    var sira = [], harita = {};
    parcalar.forEach(function (d) {
      if (!Object.prototype.hasOwnProperty.call(harita, d.kategoriId)) { harita[d.kategoriId] = 0; sira.push(d.kategoriId); }
      harita[d.kategoriId] = para.topla([harita[d.kategoriId], d.tutarK]);
    });
    var c = [];
    sira.forEach(function (id) { if (harita[id] !== 0) c.push({ kategoriId: id, tutarK: harita[id] }); });
    return c;
  }

  // H-Ş14: işaretli bir dağılımı (Σ = W > 0) 'hedef' tutara orantılı, tam sayı ve tam toplamlı böler.
  // Taban + en büyük kalan (eşitlikte önce gelen). W ≤ 0 ise atanamaz: tamamı 'kartBorcu'.
  function dagilimBol(dagilim, hedef) {
    var W = 0n;
    dagilim.forEach(function (d) { W += BigInt(d.tutarK); });
    if (hedef === 0) return [];
    if (W <= 0n) return [{ kategoriId: 'kartBorcu', tutarK: hedef }];
    var H = BigInt(hedef), toplamQ = 0n;
    var parca = dagilim.map(function (d, i) {
      var pay = BigInt(d.tutarK) * H;
      var q = pay / W;
      if (pay % W !== 0n && pay < 0n) q -= 1n;
      toplamQ += q;
      return { i: i, q: q, r: pay - q * W };
    });
    var eksik = H - toplamQ;
    parca.slice().sort(function (a, b) { return a.r === b.r ? a.i - b.i : (a.r > b.r ? -1 : 1); })
      .forEach(function (x) { if (eksik > 0n) { x.q += 1n; eksik -= 1n; } });
    var c = [];
    parca.forEach(function (x) { if (x.q !== 0n) c.push({ kategoriId: dagilim[x.i].kategoriId, tutarK: para.dogrula(bigSayi(x.q), { eksiOlabilir: true }) }); });
    return c;
  }
  // BigInt → güvenli tam sayı (sonuç para.dogrula ile güvenli aralıkta denetlenir)
  function bigSayi(b) { var s = b.toString(), neg = s.charAt(0) === '-', n = 0; for (var i = neg ? 1 : 0; i < s.length; i++) n = n * 10 + (s.charCodeAt(i) - 48); return neg ? -n : n; }
  function dagilimFark(a, b) {
    return dagilimBirlestir(a.concat(b.map(function (d) { return { kategoriId: d.kategoriId, tutarK: -d.tutarK }; })));
  }
  function dagilimNegatif(a) { return a.map(function (d) { return { kategoriId: d.kategoriId, tutarK: -d.tutarK }; }); }

  // H-Ş15: ödeme parçaları; parçasız eski kayıt tek parça
  function odemeParcalari(odeme) {
    if (!odeme) return [];
    if (Array.isArray(odeme.parcalar) && odeme.parcalar.length) return odeme.parcalar.slice();
    var tek = { tarih: odeme.tarih, tutarK: odeme.tutarK };
    if (odeme.devirAyi) tek.devirAyi = odeme.devirAyi;
    return [tek];
  }
  // Devir hedefi: parçada saklı devirAyi (ödeme anında yazilacakEkstre), yoksa parça tarihinin ekstresi.
  // Saklı ay, kesim günü sonradan değişince devrin sabit (eşitlenmiş) bir ekstreye kayıp emilmesini önler.
  function odemeDevirAyi(kart, odeme) {
    var a = null;
    odemeParcalari(odeme).forEach(function (x) {
      var h = x.devirAyi || (x.tarih ? ekstreAyi(kart, x.tarih) : null);
      if (h && (a === null || h > a)) a = h;
    });
    return a;
  }
  function odemeSonTarihi(odeme) {
    var t = odeme.tarih;
    odemeParcalari(odeme).forEach(function (x) { if (x.tarih && (!t || x.tarih > t)) t = x.tarih; });
    return t;
  }
  function odemeDinamikMi(odeme) {
    return odeme.tur === 'tamami' && !(Array.isArray(odeme.parcalar) && odeme.parcalar.length) && (odeme.tutarK === null || odeme.tutarK === undefined);
  }
  function odemeTutari(odeme) {
    return para.topla(odemeParcalari(odeme).map(function (x) { return x.tutarK; }));
  }

  // ---- ekstre hesabı ----
  function icerikTopla(durum, kartId) {
    var aylar = {};
    function al(ay) { if (!aylar[ay]) aylar[ay] = { tek: [], taksit: [], ek: [], duzeltme: [], kayit: null }; return aylar[ay]; }
    (durum.kayitlar || []).forEach(function (k) {
      if (k.kartId !== kartId) return;
      if (k.ekstre) al(k.ekstre).tek.push(k);
      (k.duzeltmeler || []).forEach(function (d) { al(d.ekstre).duzeltme.push({ kayit: k, d: d }); });
    });
    (durum.taksitler || []).forEach(function (p) {
      if (p.kartId !== kartId) return;
      (p.satirlar || []).forEach(function (s) { if (!s.iptal) al(s.ekstre).taksit.push({ plan: p, s: s }); });
      (p.ekKalemler || []).forEach(function (e) { al(e.ekstre).ek.push({ plan: p, e: e }); });
    });
    (durum.ekstreler || []).forEach(function (e) {
      if (e.kartId !== kartId) return;
      al(e.ay).kayit = e;
    });
    return aylar;
  }

  function ekstreHesaplari(durum, kartId, bugun) {
    var kart = kartBul(durum, kartId);
    var aylar = icerikTopla(durum, kartId);
    var anahtarlar = Object.keys(aylar).sort();
    if (anahtarlar.length === 0) return [];
    var bas = anahtarlar[0];
    var sonIcerikAy = anahtarlar[anahtarlar.length - 1];
    var son = tarih.enBuyuk(anahtarlar[anahtarlar.length - 1], tarih.ayEkle(ekstreAyi(kart, bugun), 1));
    var gelenDevir = {};
    var kaynakDagilim = {};          // planId → taksitlendirilen ekstrenin dağılımı (H-Ş14)
    var planPaylari = {};            // planId → { 's:<sira>' | 'e:<id>' : dağılım }
    var sonuc = [];
    function payAl(plan, anahtar) {
      var kd = kaynakDagilim[plan.id];
      if (!kd) return null;
      if (!planPaylari[plan.id]) {
        var ogeler = (plan.satirlar || []).filter(function (s) { return !s.iptal; }).slice()
          .sort(function (a, b) { return a.sira - b.sira; }).map(function (s) { return { k: 's:' + s.sira, a: s.anaparaK }; })
          .concat((plan.ekKalemler || []).map(function (e) { return { k: 'e:' + e.id, a: e.anaparaK }; }));
        var harita = {}, kum = 0, once = [];
        ogeler.forEach(function (o) {
          kum = para.topla([kum, o.a]);
          var simdi = dagilimBol(kd, kum);
          harita[o.k] = dagilimFark(simdi, once);
          once = simdi;
        });
        planPaylari[plan.id] = harita;
      }
      return planPaylari[plan.id][anahtar] || [];
    }

    for (var ay = bas; ay <= son; ay = tarih.ayEkle(ay, 1)) {
      var ic = aylar[ay] || { tek: [], taksit: [], ek: [], duzeltme: [], kayit: null };
      var kalemler = [];
      ic.tek.forEach(function (k) {
        var d = []; dagilimEkle(d, k.kategoriId, k.tutarK);
        kalemler.push({ tur: 'tekCekim', kaynakId: k.id, ad: kategoriAdi(durum, k.kategoriId), tutarK: k.tutarK, dagilim: d });
      });
      ic.taksit.forEach(function (x) {
        var pay = payAl(x.plan, 's:' + x.s.sira);
        var d = pay ? pay.slice() : [];
        if (!pay) dagilimEkle(d, x.plan.kategoriId, x.s.anaparaK);
        dagilimEkle(d, 'faizMasraf', x.s.faizK);
        kalemler.push({ tur: 'taksit', kaynakId: x.plan.id, ad: x.plan.ad, tutarK: x.s.tutarK, dagilim: d, sira: x.s.sira, toplam: x.plan.taksitSayisi });
      });
      ic.ek.forEach(function (x) {
        var pay = payAl(x.plan, 'e:' + x.e.id);
        var d = pay ? pay.slice() : [];
        if (!pay) dagilimEkle(d, x.plan.kategoriId, x.e.anaparaK);
        dagilimEkle(d, 'faizMasraf', x.e.faizK);
        var ad = x.e.tur === 'iadeAlacak' ? x.plan.ad + ' iadesi' : x.plan.ad + ' · erken kapama';
        kalemler.push({ tur: x.e.tur, kaynakId: x.plan.id, ad: ad, tutarK: x.e.tutarK, dagilim: d });
      });
      ic.duzeltme.forEach(function (x) {
        var d = []; dagilimEkle(d, x.kayit.kategoriId, x.d.tutarK);
        var iade = x.d.tur === 'iade';   // H-Ş22 Y6
        kalemler.push({ tur: 'duzeltme', kaynakId: x.kayit.id, ad: (iade ? 'İade: ' : 'Düzeltme: ') + kategoriAdi(durum, x.kayit.kategoriId), tutarK: x.d.tutarK, dagilim: d, iade: iade });
      });
      var devir = gelenDevir[ay];
      var sifirAktarim = null;
      if (devir && devir.tutarK === 0) {
        // H-Ş22 Y3: tutarı 0 olan aktarım yalnız kategori taşır; ayrı satır olmaz, bu ekstrenin dağılımına eklenir
        var dg = dagilimBirlestir(devir.dagilim);
        if (dg.length) sifirAktarim = dg;
      }
      if (devir && devir.tutarK !== 0) {
        kalemler.push({ tur: 'devir', kaynakId: null, ad: devir.tutarK > 0 ? 'Önceki ekstreden kalan' : 'Önceki ekstreden kalan alacak', tutarK: devir.tutarK, dagilim: dagilimBirlestir(devir.dagilim) });
      }
      var rec = ic.kayit;
      // Banka farkı yalnız 1–5 kalemlerine (harcama, taksit, ek kalem, düzeltme, devir) göre hesaplanır;
      // taksitlendirme eşitlemeden sonra gelen ayrı harekettir, farkı etkilemez (çift sayım olmasın) (H-Ş8).
      var araToplam = para.topla(kalemler.map(function (k) { return k.tutarK; }));
      var farkKalemi = null;
      if (rec && rec.bankaTutariK !== null && rec.bankaTutariK !== undefined) {
        var fark = rec.bankaTutariK - araToplam;
        if (fark !== 0) {
          farkKalemi = { tur: 'bankaFarki', kaynakId: null, ad: fark > 0 ? 'Faiz ve masraf' : 'Düzeltme', tutarK: fark, dagilim: [{ kategoriId: 'faizMasraf', tutarK: fark }] };
        }
      }
      if (rec && rec.taksitlendirme) {
        // H-Ş14: taksitlendirilen tutarın kategori payı ekstreden düşer, taksit satırlarına orantılı taşınır
        var onceDag = [];
        kalemler.concat(farkKalemi ? [farkKalemi] : []).forEach(function (k) { k.dagilim.forEach(function (d) { onceDag.push(d); }); });
        var kd = dagilimBirlestir(onceDag);
        kaynakDagilim[rec.taksitlendirme.planId] = kd;
        var tt = -rec.taksitlendirme.tutarK;
        kalemler.push({ tur: 'taksitlendirme', kaynakId: rec.taksitlendirme.planId, ad: 'Taksitlendirilen', tutarK: tt, dagilim: dagilimNegatif(dagilimBol(kd, -tt)) });
      }
      if (farkKalemi) kalemler.push(farkKalemi);
      var icerikVar = kalemler.length > 0 || !!(rec && (rec.odeme || (rec.bankaTutariK !== null && rec.bankaTutariK !== undefined) || rec.taksitlendirme));
      if (sifirAktarim && kalemler.length === 0) {
        // kalemsiz ay: kategori aktarımı (Σ 0) sonraki içerikli ekstreye geçer
        if (tarih.ayEkle(ay, 1) <= son) {
          var sonraki = gelenDevir[tarih.ayEkle(ay, 1)] || (gelenDevir[tarih.ayEkle(ay, 1)] = { tutarK: 0, dagilim: [] });
          sifirAktarim.forEach(function (d) { sonraki.dagilim.push(d); });
        }
        sifirAktarim = null;
      }
      if (!icerikVar) continue;
      if (sifirAktarim) {
        // aktarılan kategoriler (Σ 0) ilk kalemin dağılımına eklenir; kalem toplamları değişmez
        var ilk = kalemler[0];
        ilk.dagilim = dagilimBirlestir(ilk.dagilim.concat(sifirAktarim));
      }

      var borcK = para.topla(kalemler.map(function (k) { return k.tutarK; }));
      var kesildi = kesildiMi(kart, ay, bugun);
      var odeme = rec && rec.odeme ? rec.odeme : null;
      var durumAd, odenenK = 0, devredenK = 0, kapandi;
      if (odeme) {
        if (odemeDinamikMi(odeme)) {
          // Eski kayıt (H-Ş9 öncesi): tutar saklanmamış, o anki borç ödenmiş sayılır
          odenenK = borcK > 0 ? borcK : 0; devredenK = borcK < 0 ? borcK : 0; durumAd = 'odendi';
        } else if (odeme.tur === 'tamami') {
          // H-Ş9: "Tamamı" tutarı sabittir (H-Ş15: parçaların toplamı). Sonradan düşen tutar bu ekstrede "Kalan"
          // olarak ödenmemiş kalır (H-5: devretmez, gecikir); ödeme borçtan büyükse fazlası alacak devreder (H-41).
          odenenK = odemeTutari(odeme);
          if (odenenK >= borcK) { devredenK = borcK - odenenK; durumAd = 'odendi'; }
          else durumAd = 'kesildi';
        } else {
          odenenK = odemeTutari(odeme); devredenK = borcK - odenenK; durumAd = odenenK >= borcK ? 'odendi' : 'kismi';
        }
      } else if (!kesildi) durumAd = 'gelecek';
      else if (borcK > 0) durumAd = 'kesildi';
      else if (borcK === 0) durumAd = 'odendi';
      else { durumAd = 'alacak'; devredenK = borcK; }
      kapandi = durumAd === 'odendi' || durumAd === 'kismi' || durumAd === 'alacak';
      var devirHedefi = null;
      var tumDagilim = [];
      kalemler.forEach(function (k) { k.dagilim.forEach(function (d) { tumDagilim.push(d); }); });
      if (kapandi && devredenK !== 0) {
        var oda = odeme ? odemeDevirAyi(kart, odeme) : null;
        devirHedefi = oda ? tarih.enBuyuk(tarih.ayEkle(ay, 1), oda) : tarih.ayEkle(ay, 1);
        var hedef = gelenDevir[devirHedefi] || (gelenDevir[devirHedefi] = { tutarK: 0, dagilim: [] });
        hedef.tutarK = para.topla([hedef.tutarK, devredenK]);
        // H-Ş14: ödemesiz kapanan (alacak) ekstrenin dağılımı eksiler dahil devrettiği ekstreye taşınır;
        // ödemeli ekstrenin kalanı/fazlası "Kart borcu"dur (ödenen kısım ödeme sayımında dağılır)
        if (!odeme) tumDagilim.forEach(function (d) { hedef.dagilim.push(d); });
        else hedef.dagilim.push({ kategoriId: 'kartBorcu', tutarK: devredenK });
        if (devirHedefi > son) son = devirHedefi;
      } else if (kapandi && !odeme && devredenK === 0) {
        // H-Ş22 Y3: borcu tam 0 olan ödemesiz ekstrenin dağılımı (Σ 0) sonraki içerikli ekstreye taşınır
        // Sonrasında içerikli ay yoksa dağılım burada kalır; donem bunu tutarı 0 olan 'tamam' sayımla sayar.
        var dg0 = dagilimBirlestir(tumDagilim);
        var sAy0 = tarih.ayEkle(ay, 1);
        if (dg0.length && sAy0 <= sonIcerikAy) {
          var h0 = gelenDevir[sAy0] || (gelenDevir[sAy0] = { tutarK: 0, dagilim: [] });
          dg0.forEach(function (d) { h0.dagilim.push(d); });
          tumDagilim = [];
        }
      }
      var sonOdeme = sonOdemeTarihi(kart, ay);
      sonuc.push({
        kartId: kartId, ay: ay, kesimTarihi: kesimTarihi(kart, ay), sonOdemeTarihi: sonOdeme, odemeAyi: tarih.ayOf(sonOdeme),
        kalemler: kalemler, borcK: borcK, odeme: odeme, odenenK: odenenK,
        bankaTutariK: rec && rec.bankaTutariK !== undefined ? rec.bankaTutariK : null, taksitlendirme: rec && rec.taksitlendirme ? rec.taksitlendirme : null,
        kalanK: kapandi ? 0 : (borcK - odenenK > 0 ? borcK - odenenK : 0),
        durum: durumAd, kapandi: kapandi, devredenK: devredenK, devirHedefi: devirHedefi,
        gecikti: durumAd === 'kesildi' && sonOdeme < bugun,
        dagilim: dagilimBirlestir(tumDagilim)
      });
    }
    return sonuc;
  }

  function ekstreHesabi(durum, kartId, ay, bugun) {
    var l = ekstreHesaplari(durum, kartId, bugun);
    for (var i = 0; i < l.length; i++) if (l[i].ay === ay) return l[i];
    return null;
  }

  function kullanimHesapla(kart, hesaplar) {
    var kullanilanK = para.topla(hesaplar.filter(function (h) { return !h.kapandi; }).map(function (h) { return h.borcK - h.odenenK; }));
    var kalanLimitK = kart.limitK - (kullanilanK > 0 ? kullanilanK : 0);
    return { limitK: kart.limitK, kullanilanK: kullanilanK, kalanLimitK: kalanLimitK, asildi: kalanLimitK < 0 };
  }
  function kullanim(durum, kartId, bugun) {
    return kullanimHesapla(kartBul(durum, kartId), ekstreHesaplari(durum, kartId, bugun));
  }

  // ---- taksit satırı yardımcıları ve plan özeti (taksit.js de kullanır) ----
  // H-Ş13: satır, ekstresi kesildiyse ya da son sabit ekstrede/öncesindeyse kilitlidir (ekstreler verilmezse yalnız kesim)
  function kilitliMi(satir, kart, bugun, ekstreler) {
    if (kesimTarihi(kart, satir.ekstre) <= bugun) return true;
    var sabit = ekstreler ? sonSabitAy(kart, ekstreler) : null;
    return sabit !== null && satir.ekstre <= sabit;
  }
  function satirDurumu(satir, hesap, kart, bugun, ekstreler) {
    if (satir.iptal) return 'iptal';
    if (hesap && hesap.kapandi) return 'odendi';
    if (!kilitliMi(satir, kart, bugun, ekstreler)) return 'bekliyor';
    return 'ekstrede';
  }
  function planOzeti(plan, kart, ekstreBul, bugun, ekstreler) {
    var bul = typeof ekstreBul === 'function' ? ekstreBul : function () { return null; };
    var satirlar = (plan.satirlar || []).map(function (s) {
      var d = satirDurumu(s, bul(s.ekstre), kart, bugun, ekstreler);
      return { sira: s.sira, ekstre: s.ekstre, odemeAyi: odemeAyi(kart, s.ekstre), tutarK: s.tutarK, faizK: s.faizK, durum: d, kilitli: kilitliMi(s, kart, bugun, ekstreler) };
    });
    var odendi = 0, kalanK = 0, kalanSayi = 0, faiz = 0, sonCanli = null;
    satirlar.forEach(function (s) {
      if (s.durum === 'iptal') return;
      sonCanli = s;
      faiz += s.faizK;
      if (s.durum === 'odendi') odendi += 1;
      else { kalanK += s.tutarK; kalanSayi += 1; }
    });
    (plan.ekKalemler || []).forEach(function (e) { faiz += e.faizK; });
    var iadeK = 0;
    (plan.hareketler || []).forEach(function (h) { if (h.tur === 'kismiIade' && h.tutarK) iadeK -= h.tutarK; });
    var d = plan.durum === 'devam' && kalanSayi === 0 ? 'bitti' : plan.durum;
    return {
      planId: plan.id, ad: plan.ad, kategoriId: plan.kategoriId, tur: plan.tur, kartId: plan.kartId,
      durum: d, odenenSayi: (plan.baslangicSirasi - 1) + odendi, toplamSayi: plan.taksitSayisi,
      kalanK: kalanK, kalanSayi: kalanSayi,
      aylikK: sonCanli ? sonCanli.tutarK : null, bitisOdemeAyi: sonCanli ? sonCanli.odemeAyi : null,
      faizToplamK: faiz, iadeK: iadeK, arsiv: !!plan.arsiv, satirlar: satirlar, ekKalemler: (plan.ekKalemler || []).slice()
    };
  }

  function ozet(durum, kartId, bugun) {
    var kart = kartBul(durum, kartId);
    var hesaplar = ekstreHesaplari(durum, kartId, bugun);
    var harita = {};
    hesaplar.forEach(function (h) { harita[h.ay] = h; });
    var bul = function (ay) { return harita[ay] || null; };
    var k = kullanimHesapla(kart, hesaplar);
    var buEkstre = null;
    hesaplar.forEach(function (h) { if (h.kesimTarihi <= bugun) buEkstre = h; });
    var sAy = ekstreAyi(kart, bugun);
    if (kesildiMi(kart, sAy, bugun)) sAy = tarih.ayEkle(sAy, 1);
    var gelecekTaksitK = 0, arsivSayisi = 0;
    var planlar = [];
    (durum.taksitler || []).forEach(function (p) {
      if (p.kartId !== kartId) return;
      (p.satirlar || []).forEach(function (s) { if (!s.iptal && kesimTarihi(kart, s.ekstre) > bugun) gelecekTaksitK += s.tutarK; });
      // H-Ş12: arşiv yalnız listeden gizler, para hesabı aynı. H-Ş22 Y7: plan artık bitmiş değilse yeniden görünür.
      if (p.arsiv && planBittiMi(p, kart, hesaplar, bugun)) { arsivSayisi += 1; return; }
      planlar.push(planOzeti(p, kart, bul, bugun, hesaplar));
    });
    var tarihler = {};
    (durum.taksitler || []).forEach(function (p) { tarihler[p.id] = p.islemTarihi; });
    planlar.sort(function (a, b) {
      var da = a.durum === 'devam' ? 0 : 1, db = b.durum === 'devam' ? 0 : 1;
      if (da !== db) return da - db;
      if (tarihler[a.planId] !== tarihler[b.planId]) return tarihler[a.planId] > tarihler[b.planId] ? -1 : 1;
      return a.planId < b.planId ? 1 : a.planId > b.planId ? -1 : 0;
    });
    return {
      kart: kart, limitK: k.limitK, kullanilanK: k.kullanilanK, kalanLimitK: k.kalanLimitK, asildi: k.asildi,
      buEkstre: buEkstre, sonrakiEkstre: bul(sAy),
      gecikmisler: hesaplar.filter(function (h) { return h.durum === 'kesildi' && h.gecikti; }),
      gelecekTaksitK: gelecekTaksitK, planlar: planlar, arsivSayisi: arsivSayisi
    };
  }

  function zamanCizelgesi(durum, kartId, bugun) {
    var o = ozet(durum, kartId, bugun);
    var kart = o.kart;
    var c = [{ tur: 'bugun', tarih: bugun, ay: null, tutarK: null, durum: null }];
    if (o.buEkstre && !o.buEkstre.kapandi && o.buEkstre.kalanK > 0) {
      c.push({ tur: 'sonOdeme', tarih: o.buEkstre.sonOdemeTarihi, ay: o.buEkstre.ay, tutarK: o.buEkstre.kalanK, durum: o.buEkstre.durum });
    }
    var sAy = ekstreAyi(kart, bugun);
    if (kesildiMi(kart, sAy, bugun)) sAy = tarih.ayEkle(sAy, 1);
    var sb = o.sonrakiEkstre ? o.sonrakiEkstre.borcK : 0;
    c.push({ tur: 'kesim', tarih: kesimTarihi(kart, sAy), ay: sAy, tutarK: sb, durum: 'gelecek' });
    c.push({ tur: 'sonOdeme', tarih: sonOdemeTarihi(kart, sAy), ay: sAy, tutarK: sb, durum: 'gelecek' });
    var sira = { bugun: 0, sonOdeme: 1, kesim: 2 };
    return c.map(function (x, i) { return { x: x, i: i }; }).sort(function (a, b) {
      if (a.x.tarih !== b.x.tarih) return a.x.tarih < b.x.tarih ? -1 : 1;
      if (a.x.tur !== b.x.tur) return sira[a.x.tur] - sira[b.x.tur];
      return a.i - b.i;
    }).map(function (y) { return y.x; });
  }

  function acikTaksitVarMi(durum, kartId, bugun) {
    var kart = kartBul(durum, kartId);
    var hesaplar = ekstreHesaplari(durum, kartId, bugun);
    var kapali = {};
    hesaplar.forEach(function (h) { if (h.kapandi) kapali[h.ay] = true; });
    return (durum.taksitler || []).some(function (p) {
      return p.kartId === kart.id && (p.satirlar || []).some(function (s) { return !s.iptal && !kapali[s.ekstre]; });
    });
  }

  // Plan tamamen sonuçlandı mı: açık satır yok; iptal olmayan her satır ve her ek kalem kapanmış ekstrede
  function planBittiMi(p, kr, hesaplar, bugun) {
    var kapali = {};
    hesaplar.forEach(function (h) { if (h.kapandi) kapali[h.ay] = true; });
    if ((p.satirlar || []).some(function (s) { return !s.iptal && !kilitliMi(s, kr, bugun, hesaplar); })) return false;
    return (p.satirlar || []).every(function (s) { return s.iptal || kapali[s.ekstre]; }) &&
      (p.ekKalemler || []).every(function (e) { return kapali[e.ekstre]; });
  }

  // Z1: H-Ş18/H-Ş20 geri alma yalnız planın satırları ve ek kalemleri hiçbir kesilmiş ya da sabit ekstreye dokunmuyorsa
  function planBasladiMi(p, kr, hesaplar, bugun) {
    var sabit = {};
    hesaplar.forEach(function (h) { if (sabitMi(h)) sabit[h.ay] = true; });
    var dokunur = function (ay) { return kesimTarihi(kr, ay) <= bugun || !!sabit[ay]; };
    return (p.satirlar || []).some(function (s) { return !s.iptal && dokunur(s.ekstre); }) ||
      (p.ekKalemler || []).some(function (e) { return dokunur(e.ekstre); });
  }

  // H-Ş12: bir kaydı ya da planı silmenin para etkisi (diyalog metni bundan çıkar)
  // hedef: { tur: 'kayit'|'plan', id } → { silinebilir, neden, mesaj, borcDegisimK, limitDegisimK,
  //   acikSatirSayisi, acikSatirToplamK, arsivOnerilir }
  function silmeEtkisi(durum, hedef, bugun) {
    var bos = { silinebilir: true, neden: null, mesaj: null, borcDegisimK: 0, limitDegisimK: 0, acikSatirSayisi: 0, acikSatirToplamK: 0, arsivOnerilir: false,
      taksitlendirmeGeriAlinir: false, kaynakAy: null, tumdenSilinir: false };
    var ret = function (neden, ek) { return Object.assign({}, bos, { silinebilir: false, neden: neden, mesaj: sabitler.MESAJLAR[neden] }, ek || {}); };
    var degisim = function (kartId, yeniDurum, ek) {
      var a = kullanim(durum, kartId, bugun), b = kullanim(yeniDurum, kartId, bugun);
      return Object.assign({}, bos, { borcDegisimK: b.kullanilanK - a.kullanilanK, limitDegisimK: b.kalanLimitK - a.kalanLimitK }, ek || {});
    };
    var ekstreler = durum.ekstreler || [];
    if (hedef.tur === 'kayit') {
      var k = (durum.kayitlar || []).filter(function (x) { return x.id === hedef.id; })[0];
      if (!k) throw new GGHata('kayitYok');
      if (!k.kartId) return Object.assign({}, bos);
      var kr = kartBul(durum, k.kartId), sabit = sonSabitAy(kr, ekstreHesaplari(durum, k.kartId, bugun));
      var aylar = [k.ekstre].concat((k.duzeltmeler || []).map(function (d) { return d.ekstre; }));
      if (sabit !== null && aylar.some(function (a) { return a <= sabit; })) return ret('sabitEkstredeSilinemez');
      return degisim(k.kartId, Object.assign({}, durum, { kayitlar: durum.kayitlar.filter(function (x) { return x.id !== k.id; }) }));
    }
    if (hedef.tur === 'plan') {
      var p = (durum.taksitler || []).filter(function (x) { return x.id === hedef.id; })[0];
      if (!p) throw new GGHata('planYok');
      var pk = kartBul(durum, p.kartId);
      var hsP = ekstreHesaplari(durum, p.kartId, bugun);
      // H-Ş18: ekstre taksitlendirme planı. Kilitli satır varsa silinemez; yoksa silmek taksitlendirmeyi geri alır
      // (plan ve ekstredeki bağ birlikte kalkar, borç kaynak ekstreye döner).
      var bagli = ekstreler.filter(function (e) { return e.taksitlendirme && e.taksitlendirme.planId === p.id; });
      if (p.tur === 'ekstreTaksit' || bagli.length) {
        if (planBasladiMi(p, pk, hsP, bugun)) {
          return ret('taksitlendirmeBasladi', planBittiMi(p, pk, hsP, bugun) ? { arsivOnerilir: true } : {});
        }
        var yeniEks = ekstreler.map(function (e) { return bagli.indexOf(e) >= 0 ? Object.assign({}, e, { taksitlendirme: null }) : e; });
        var canli = (p.satirlar || []).filter(function (s) { return !s.iptal; });
        return degisim(p.kartId, Object.assign({}, durum, {
          taksitler: durum.taksitler.filter(function (x) { return x.id !== p.id; }), ekstreler: yeniEks
        }), { acikSatirSayisi: canli.length, acikSatirToplamK: para.topla(canli.map(function (s) { return s.tutarK; })),
          taksitlendirmeGeriAlinir: true, kaynakAy: bagli.length ? bagli[0].ay : null, tumdenSilinir: true });
      }
      if (p.tur === 'nakitAvans') {
        // H-Ş20: nakit avans bankadaki borçtur; yalnız hiç başlamamışsa (kilitli satırı yok) tümden silinir
        if (planBasladiMi(p, pk, hsP, bugun)) {
          return ret('nakitAvansBasladi', planBittiMi(p, pk, hsP, bugun) ? { arsivOnerilir: true } : {});
        }
        var canliN = (p.satirlar || []).filter(function (s) { return !s.iptal; });
        return degisim(p.kartId, Object.assign({}, durum, { taksitler: durum.taksitler.filter(function (x) { return x.id !== p.id; }) }),
          { acikSatirSayisi: canliN.length, acikSatirToplamK: para.topla(canliN.map(function (s) { return s.tutarK; })), tumdenSilinir: true });
      }
      var acik = (p.satirlar || []).filter(function (s) { return !s.iptal && !kilitliMi(s, pk, bugun, hsP); });
      if (acik.length === 0) {
        return planBittiMi(p, pk, hsP, bugun) ? ret('planArsivlenmeli', { arsivOnerilir: true }) : ret('planBekliyor');
      }
      var ac = {};
      acik.forEach(function (s) { ac[s.sira] = true; });
      var yeniPlan = Object.assign({}, p, { satirlar: p.satirlar.map(function (s) { return ac[s.sira] && !s.iptal ? Object.assign({}, s, { iptal: true }) : s; }) });
      return degisim(p.kartId, Object.assign({}, durum, { taksitler: durum.taksitler.map(function (x) { return x.id === p.id ? yeniPlan : x; }) }),
        { acikSatirSayisi: acik.length, acikSatirToplamK: para.topla(acik.map(function (s) { return s.tutarK; })) });
    }
    throw new GGHata('gecersizSecenek', { alan: 'tur' });
  }

  // Tek kart kaydının etkin tutarı (tutar + düzeltmeler + iadeler; iade eksi düzeltmedir) ve kalan iade sınırı
  function kayitEtkinK(kayit) {
    return para.topla([kayit.tutarK].concat((kayit.duzeltmeler || []).map(function (d) { return d.tutarK; })));
  }
  function iadeSiniriK(kayit) {
    if (!kayit.kartId || kayit.tur === 'gelir') return 0;
    var e = kayitEtkinK(kayit);
    return e > 0 ? e : 0;
  }

  // H-Ş17 D2: ekstre taksitlendirme denetimi (tarih kapısı + 1 ≤ tutar ≤ ekstrenin kalanı)
  function taksitlendirmeDenetle(durum, kartId, ay, tutarK, bugun) {
    var kr = kartBul(durum, kartId);
    var kapi = islemKapisi(kr, ay, bugun, 'taksitlendirme');
    if (kapi) return kapi;
    if (!Number.isSafeInteger(tutarK) || tutarK < 1) return { alan: 'tutar', kod: 'E14', mesaj: sabitler.MESAJLAR.E14 };
    var h = ekstreHesabi(durum, kartId, ay, bugun);
    var kalan = h ? h.kalanK : 0;
    if (tutarK > kalan) {
      return { alan: 'tutar', kod: 'taksitlendirmeFazla', mesaj: sabitler.MESAJLAR.taksitlendirmeFazla, ek: { sinirK: kalan } };
    }
    return null;
  }

  return Object.freeze({
    kesimTarihi: kesimTarihi, ekstreAyi: ekstreAyi, sonOdemeTarihi: sonOdemeTarihi, odemeAyi: odemeAyi,
    ekstreOdemeAyindan: ekstreOdemeAyindan, ekstreAdi: ekstreAdi, ekstreSecenekleri: ekstreSecenekleri, yazilacakEkstre: yazilacakEkstre, kesildiMi: kesildiMi,
    odemeAcikMi: odemeAcikMi, taksitlendirmeAcikMi: taksitlendirmeAcikMi, islemKapisi: islemKapisi,
    secilebilirKartlar: secilebilirKartlar,
    ekstreHesaplari: ekstreHesaplari, ekstreHesabi: ekstreHesabi, kullanim: kullanim, ozet: ozet,
    zamanCizelgesi: zamanCizelgesi, acikTaksitVarMi: acikTaksitVarMi,
    kilitliMi: kilitliMi, satirDurumu: satirDurumu, planOzeti: planOzeti,
    sonSabitAy: sonSabitAy, sabitMi: sabitMi, silmeEtkisi: silmeEtkisi, taksitlendirmeDenetle: taksitlendirmeDenetle,
    dagilimBol: dagilimBol, odemeParcalari: odemeParcalari, kayitEtkinK: kayitEtkinK, iadeSiniriK: iadeSiniriK
  });
}));
