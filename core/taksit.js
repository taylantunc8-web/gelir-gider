// GG.taksit — bölme, plan üretimi, kilit, iade, kısmi iade, erken kapama, sayı, erteleme, düzeltme (MIMARI D.6)
// SOZLESME-NOTU (taksit.js):
//  1. planUret taksit sayısını denetler: nakitAvans 1..36, diğerleri 2..36 → GGHata('gecersizSayi', {alan:'taksit'}).
//     Başlamışta siradaki 1..taksitSayisi değilse GGHata('gecersizSayi', {alan:'baslamis'}).
//     elleTutarlar uzunluğu taksit sayısından (başlamışta adetten) farklıysa GGHata('gecersizSayi', {alan:'taksit'}).
//  2. nakitAvans ve ekstreTaksit planlarında kategoriId her zaman 'kartBorcu' yazılır (B.2).
//  3. H-Ş6: kismiIade'de kalan − iade (R), açık satır sayısından küçükse hata yok: R ilk açık satıra yazılır,
//     diğer açık satırlar iptal olur (R = 0 ise hepsi iptal; plan 'devam' kalır, H-Ş3).
//  4. Faiz payları (iade alacağının ve kısmi iadedeki "fazla"nın faiz kısmı) eldeki faiz havuzunu aşmaz:
//     havuz = Σ kilitli satır faizK + Σ önceki iade alacaklarının faizK'sı (eksi).
//  5. sayiDegistir'de yeniAylikK verilirse plan.aylikK güncellenir; faiz > 0 ise faizli = true olur.
//  6. ertele, açık satır yoksa GGHata('acikTaksitYok'); ayAdet 1..12 değilse GGHata('gecersizSayi').
//  7. satirDuzelt'te sira bulunamazsa ya da satır iptalse GGHata('satirYok').
// 12. H-Ş20: ekstreTaksit ve nakitAvans planında erkenKapat dışındaki işlemler GGHata('islemBuPlandaYok').
//     gecerliIslemler(plan, kart, bugun, ekstreler) → izinli TaksitIslemi.tur listesi (menü için).
// 11. H-Ş13: işlemlerin `sec` nesnesi isteğe bağlı `ekstreler: Ekstre[]` alır (durum.ekstreler); verilirse son sabit
//     (ödenmiş/eşitlenmiş) ekstre ve öncesindeki satırlar kilitlidir, iade alacağı ve erken kapama hedefi
//     kart.yazilacakEkstre ile seçilir. acikSatirlar/kilitliSatirlar/acikSatirVarMi(plan, kart, bugun, ekstreler?),
//     ozet(plan, kart, ekstreBul, bugun, ekstreler?), islemUygula/islemOnizleme(plan, kart, islem, ortam, ekstreler?).
//  9. H-Ş2: ekstreTaksit planında TaksitGirdisi yeni `ekstreAyi: Ay` alanı (taksitlendirilen ekstrenin kesim ayı) alır;
//     ilkEkstre = ekstreAyi + 1 (+ ertelemeAy). islemTarihi yalnız kayıt tarihidir. ilkEkstre açık verilmediyse ve
//     ekstreAyi yoksa GGHata('ekstreAyiGerekli', {alan:'taksit'}). ilkEkstre(kart, {islemTarihi, tur, ertelemeAy, ekstreAyi}) aynı kural.
// 10. H-Ş3: kismiIade tekrar tekrar girilebilir. Açık satırları aşan iade, açıkları iptal eder ve fazlayı alacak yazar;
//     plan yalnız işlemden sonra maksIadeK = 0 ise 'iade' olur, değilse 'devam' kalır (iptal satırlı 'devam' planı
//     H-Ş3 ile mümkündür; özet bunu 'bitti' gösterir). maksIadeK = plan net tutarı = toplam − önceki iadeler.
//  8. onizleme/islemOnizleme hataları { hata: { alan, kod, mesaj } } döner; kod mümkünse E kodudur
//     (E8, E9, E10, E13, E14, E26, E27, E28), değilse GGHata kodu.
(function (kok, fabrika) {
  if (typeof module === 'object' && module.exports) {
    module.exports = fabrika(require('./sabitler.js'), require('./para.js'), require('./tarih.js'), require('./kart.js'));
  } else {
    kok.GG = kok.GG || {};
    kok.GG.taksit = fabrika(kok.GG.sabitler, kok.GG.para, kok.GG.tarih, kok.GG.kart);
  }
}(typeof self !== 'undefined' ? self : this, function (sabitler, para, tarih, kart) {
  'use strict';
  var GGHata = sabitler.GGHata;
  var SINIR = sabitler.SINIR;

  function tamMi(n) { return Number.isSafeInteger(n); }
  function toplam(dizi) { return para.topla(dizi); }
  function tutarlarOf(satirlar) { return satirlar.map(function (s) { return s.tutarK; }); }

  // ---- bölme ----
  function bol(toplamK, n) {
    if (!tamMi(n) || n < 1) throw new GGHata('gecersizSayi', { alan: 'taksit' });
    para.dogrula(toplamK);
    if (toplamK < n) throw new GGHata('tutarAzTaksit', { alan: 'tutar' });
    return bolSerbest(toplamK, n);
  }
  function bolSerbest(toplamK, n) {
    if (!tamMi(n) || n < 1) throw new GGHata('gecersizSayi', { alan: 'taksit' });
    para.dogrula(toplamK);
    var taban = para.tabanBol(toplamK, n);
    var artik = toplamK - taban * n;
    var c = new Array(n).fill(taban);
    c[0] = taban + artik;
    return c;
  }
  function bolFaizli(aylikK, n, toplamK) {
    if (!tamMi(n) || n < 1) throw new GGHata('gecersizSayi', { alan: 'taksit' });
    para.dogrula(aylikK);
    if (aylikK < 1) throw new GGHata('gecersizTutar', { alan: 'faiz' });
    var t = new Array(n).fill(aylikK);
    var farkK = 0;
    var carpim = aylikK * n;
    if (!tamMi(carpim)) throw new GGHata('tasma');
    if (toplamK !== null && toplamK !== undefined) {
      para.dogrula(toplamK);
      farkK = toplamK - carpim;
      t[n - 1] += farkK;
      if (t[n - 1] < 1) throw new GGHata('gecersizTutar', { alan: 'faiz' });
    }
    return { tutarlar: t, farkK: farkK, uyumsuz: Math.abs(farkK) > n };
  }
  function faizDagit(tutarlar, faizK) {
    var n = tutarlar.length;
    para.dogrula(faizK);
    if (n === 0) { if (faizK > 0) throw new GGHata('faizFazla'); return []; }
    tutarlar.forEach(function (x) { para.dogrula(x); });
    var f = bolSerbest(faizK, n);
    var tasan = 0;
    for (var i = 0; i < n; i++) {
      f[i] += tasan; tasan = 0;
      if (f[i] > tutarlar[i]) { tasan = f[i] - tutarlar[i]; f[i] = tutarlar[i]; }
    }
    for (var j = n - 1; j >= 0 && tasan > 0; j--) {
      var bos = tutarlar[j] - f[j];
      var al = bos < tasan ? bos : tasan;
      f[j] += al; tasan -= al;
    }
    if (tasan > 0) throw new GGHata('faizFazla');
    return f;
  }

  // ---- ilk ekstre ----
  function ilkEkstre(k, g) {
    var temel;
    if (g.tur === 'ekstreTaksit') {
      if (!tarih.ayGecerliMi(g.ekstreAyi)) throw new GGHata('ekstreAyiGerekli', { alan: 'taksit' });
      temel = tarih.ayEkle(g.ekstreAyi, 1);
    } else {
      temel = kart.ekstreAyi(k, g.islemTarihi);
      if (g.tur === 'sonradanTaksit') temel = tarih.ayEkle(temel, 1);
    }
    var e = g.ertelemeAy || 0;
    if (!tamMi(e) || e < 0) throw new GGHata('gecersizSayi', { alan: 'taksit' });
    return tarih.ayEkle(temel, e);
  }
  function baslamisVarsayilanOdemeAyi(k, bugun) {
    var buAy = tarih.ayOf(bugun);
    var E = kart.ekstreOdemeAyindan(k, buAy);
    return kart.sonOdemeTarihi(k, E) >= bugun ? buAy : tarih.ayEkle(buAy, 1);
  }

  function satirlarKur(tutarlar, faizler, ilk, basSira, elle) {
    return tutarlar.map(function (t, i) {
      if (!tamMi(t) || t < 1) throw new GGHata('gecersizTutar', { alan: 'taksit' });
      return { sira: basSira + i, ekstre: tarih.ayEkle(ilk, i), tutarK: t, anaparaK: t - faizler[i], faizK: faizler[i], iptal: false, elle: !!elle };
    });
  }

  // ---- plan üretimi ----
  function planUret(g, k, ortam) {
    var n = g.taksitSayisi;
    var enAzN = g.tur === 'nakitAvans' ? 1 : SINIR.TAKSIT_MIN;
    if (!tamMi(n) || n < enAzN || n > SINIR.TAKSIT_MAKS) throw new GGHata('gecersizSayi', { alan: 'taksit' });
    var ilk, ilkElle = g.ilkEkstre !== null && g.ilkEkstre !== undefined;
    var tutarlar, faizler, anaparaK, faizli = !!g.faizli, aylikK = null, s = 1;
    var elle = g.elleTutarlar !== null && g.elleTutarlar !== undefined;

    if (g.baslamis) {
      s = g.baslamis.siradaki;
      if (!tamMi(s) || s < 1 || s > n) throw new GGHata('gecersizSayi', { alan: 'baslamis' });
      aylikK = g.baslamis.aylikK;
      para.dogrula(aylikK);
      if (aylikK < 1) throw new GGHata('gecersizTutar', { alan: 'tutar' });
      var adet = n - s + 1;
      tutarlar = elle ? g.elleTutarlar.slice() : new Array(adet).fill(aylikK);
      if (tutarlar.length !== adet) throw new GGHata('gecersizSayi', { alan: 'taksit' });
      faizler = new Array(adet).fill(0);
      anaparaK = aylikK * n;
      if (!tamMi(anaparaK)) throw new GGHata('tasma');
      faizli = false;
      ilk = ilkElle ? g.ilkEkstre : kart.ekstreOdemeAyindan(k, g.baslamis.odemeAyi);
    } else {
      anaparaK = g.anaparaK;
      para.dogrula(anaparaK);
      if (anaparaK < 1) throw new GGHata('gecersizTutar', { alan: 'tutar' });
      ilk = ilkElle ? g.ilkEkstre : ilkEkstre(k, g);
      if (!faizli) {
        if (elle) {
          tutarlar = g.elleTutarlar.slice();
          if (tutarlar.length !== n) throw new GGHata('gecersizSayi', { alan: 'taksit' });
          var es = toplam(tutarlar);
          if (es !== anaparaK && g.farkFaiz && es > anaparaK) faizler = faizDagit(tutarlar, es - anaparaK);
          else { faizler = new Array(n).fill(0); anaparaK = es; }
        } else {
          tutarlar = bol(anaparaK, n);
          faizler = new Array(n).fill(0);
        }
      } else {
        aylikK = g.aylikK;
        if (aylikK === null || aylikK === undefined) throw new GGHata('gecersizTutar', { alan: 'faiz' });
        var r = bolFaizli(aylikK, n, g.toplamK);
        tutarlar = elle ? g.elleTutarlar.slice() : r.tutarlar;
        if (tutarlar.length !== n) throw new GGHata('gecersizSayi', { alan: 'taksit' });
        var faizToplam = toplam(tutarlar) - anaparaK;
        if (faizToplam < 0) throw new GGHata('faizEksi', { alan: 'faiz' });
        faizler = faizDagit(tutarlar, faizToplam);
      }
    }
    if (!tarih.ayGecerliMi(ilk)) throw new GGHata('gecersizAy', { alan: 'taksit' });
    var satirlar = satirlarKur(tutarlar, faizler, ilk, s, elle);
    var kategoriId = (g.tur === 'nakitAvans' || g.tur === 'ekstreTaksit') ? 'kartBorcu' : g.kategoriId;
    var ad = g.ad || (g.tur === 'nakitAvans' ? 'Nakit avans' : '');
    return {
      id: g.id, tip: 'taksit', olusturma: ortam.simdi, guncelleme: ortam.simdi, silindi: null, ornek: !!g.ornek,
      kartId: g.kartId, tur: g.tur, ad: ad, kategoriId: kategoriId, islemTarihi: g.islemTarihi,
      anaparaK: anaparaK, faizli: faizli, aylikK: aylikK, taksitSayisi: n,
      kampanyaEkTaksit: g.kampanyaEkTaksit || 0, ertelemeAy: g.ertelemeAy || 0,
      ilkEkstre: ilk, ilkEkstreElle: ilkElle, baslangicSirasi: s,
      satirlar: satirlar, ekKalemler: [],
      hareketler: [{ id: ortam.yeniId('hr'), tur: 'olusturuldu', tarih: g.islemTarihi, tutarK: toplam(tutarlar), indirimK: null, aciklama: n + ' taksit' }],
      durum: 'devam', not: g.not || '', etiketIdleri: (g.etiketIdleri || []).slice()
    };
  }

  // ---- kilit ----
  var kilitliMi = kart.kilitliMi;
  var satirDurumu = kart.satirDurumu;
  // H-Ş13: ekstreler (Ekstre[]) verilirse son sabit ekstre ve öncesindeki satırlar da kilitlidir
  function acikSatirlar(plan, k, bugun, ekstreler) { return plan.satirlar.filter(function (s) { return !s.iptal && !kilitliMi(s, k, bugun, ekstreler); }); }
  function kilitliSatirlar(plan, k, bugun, ekstreler) { return plan.satirlar.filter(function (s) { return !s.iptal && kilitliMi(s, k, bugun, ekstreler); }); }
  // Erken kapat alanının ön değeri: açık (kilitsiz, iptal olmayan) satırların toplamı; her plan türünde
  function acikToplamK(plan, k, bugun, ekstreler) { return toplam(tutarlarOf(acikSatirlar(plan, k, bugun, ekstreler))); }
  function acikSatirVarMi(plan, k, bugun, ekstreler) { return acikSatirlar(plan, k, bugun, ekstreler).length > 0; }
  // H-Ş13: ek kalem hedefi bugünün ekstresi; o ya da sonrası sabitse ilk açık ekstre (yazilacakEkstre)
  function hedefEkstre(k, sec, t) { return kart.yazilacakEkstre(k, sec.ekstreler || [], t, t).ay; }
  function maksIadeK(plan) {
    var a = toplam(plan.satirlar.filter(function (s) { return !s.iptal; }).map(function (s) { return s.tutarK; }));
    var b = toplam(plan.ekKalemler.filter(function (e) { return e.tur === 'iadeAlacak'; }).map(function (e) { return e.tutarK; }));
    return a + b;
  }

  // ---- işlemler ----
  function hazirla(plan, islem) {
    if (islem && islem !== 'erkenKapat' && bankaBorcuMu(plan)) throw new GGHata('islemBuPlandaYok', { alan: 'taksit' });
    if (plan.durum !== 'devam') throw new GGHata('durumUygunDegil');
  }
  // H-Ş20: ekstre taksitlendirme ve nakit avans bankadaki borçtur: iade, satır silme, sayı/erteleme/düzeltme yok
  function bankaBorcuMu(plan) { return plan.tur === 'ekstreTaksit' || plan.tur === 'nakitAvans'; }
  var ISLEM_SIRASI = ['tamIade', 'kismiIade', 'erkenKapat', 'sayiDegistir', 'ertele', 'satirDuzelt', 'odenmemisleriSil'];
  // Arayüz menüsü için şu an izinli işlemler (D.6 TaksitIslemi.tur adlarıyla, sabit sırada)
  function gecerliIslemler(plan, k, bugun, ekstreler) {
    if (plan.durum !== 'devam') return [];
    var acikVar = acikSatirlar(plan, k, bugun, ekstreler).length > 0;
    var maks = maksIadeK(plan);
    return ISLEM_SIRASI.filter(function (t) {
      if (bankaBorcuMu(plan) && t !== 'erkenKapat') return false;
      if (t === 'tamIade' || t === 'kismiIade') return maks > 0;
      return acikVar;
    });
  }
  function yeniPlan(plan, ortam, satirlar, ekler, hareket, alanlar) {
    var p = Object.assign({}, plan, alanlar || {});
    p.satirlar = satirlar;
    p.ekKalemler = ekler;
    p.hareketler = plan.hareketler.concat([Object.assign({ id: ortam.yeniId('hr'), tutarK: null, indirimK: null, aciklama: '' }, hareket)]);
    p.guncelleme = ortam.simdi;
    return p;
  }
  function iptalEt(plan, aciklar) {
    var ac = {};
    aciklar.forEach(function (s) { ac[s.sira] = true; });
    return plan.satirlar.map(function (s) { return !s.iptal && ac[s.sira] ? Object.assign({}, s, { iptal: true }) : s; });
  }
  function faizHavuzu(plan, kilitli) {
    var h = toplam(kilitli.map(function (s) { return s.faizK; }));
    plan.ekKalemler.forEach(function (e) { if (e.tur === 'iadeAlacak') h += e.faizK; });
    return h > 0 ? h : 0;
  }
  function ekKalem(ortam, tur, ekstre, tutarK, faizK, t) {
    return { id: ortam.yeniId('ek'), tur: tur, ekstre: ekstre, tutarK: tutarK, anaparaK: tutarK - faizK, faizK: faizK, tarih: t };
  }

  function tamIade(plan, k, sec, ortam) {
    hazirla(plan, 'tamIade');
    var t = sec.tarih;
    var acik = acikSatirlar(plan, k, t, sec.ekstreler), kilitli = kilitliSatirlar(plan, k, t, sec.ekstreler);
    var satirlar = iptalEt(plan, acik);
    var ekler = plan.ekKalemler.slice();
    var oncekiIade = toplam(plan.ekKalemler.filter(function (e) { return e.tur === 'iadeAlacak'; }).map(function (e) { return e.tutarK; }));
    var alacakK = toplam(tutarlarOf(kilitli)) + oncekiIade;
    if (alacakK > 0) {
      var faizPay = Math.min(alacakK, faizHavuzu(plan, kilitli));
      var E = hedefEkstre(k, sec, t);
      if (!sec.taksitTaksit) {
        ekler.push(ekKalem(ortam, 'iadeAlacak', E, -alacakK, -faizPay, t));
      } else {
        var adet = Math.max(1, Math.min(kilitli.length, alacakK));
        var parcalar = bol(alacakK, adet);
        var faizler = faizDagit(parcalar, faizPay);
        parcalar.forEach(function (p, i) { ekler.push(ekKalem(ortam, 'iadeAlacak', tarih.ayEkle(E, i), -p, -faizler[i], t)); });
      }
    }
    return yeniPlan(plan, ortam, satirlar, ekler,
      { tur: 'tamIade', tarih: t, tutarK: alacakK > 0 ? -alacakK : 0, aciklama: sec.taksitTaksit ? 'taksit taksit' : '' },
      { durum: 'iade' });
  }

  function kismiIade(plan, k, sec, ortam) {
    hazirla(plan, 'kismiIade');
    var t = sec.tarih, iadeK = sec.iadeK;
    if (!tamMi(iadeK) || iadeK < 1) throw new GGHata('gecersizTutar', { alan: 'tutar' });
    var sinirK = maksIadeK(plan);
    if (iadeK > sinirK) throw new GGHata('iadeFazla', { alan: 'tutar', ek: { sinirK: sinirK } });
    var acik = acikSatirlar(plan, k, t, sec.ekstreler), kilitli = kilitliSatirlar(plan, k, t, sec.ekstreler);
    var kalan = toplam(tutarlarOf(acik));
    var ekler = plan.ekKalemler.slice(), satirlar, alanlar = {};
    if (iadeK >= kalan) {
      satirlar = iptalEt(plan, acik);
      var fazla = iadeK - kalan;
      if (fazla > 0) {
        var faizPay = Math.min(fazla, faizHavuzu(plan, kilitli));
        ekler.push(ekKalem(ortam, 'iadeAlacak', hedefEkstre(k, sec, t), -fazla, -faizPay, t));
      }
      var kalanNet = maksIadeK(plan) - iadeK;
      if (kalanNet === 0) alanlar.durum = 'iade';
    } else {
      var kalanYeni = kalan - iadeK;
      // H-Ş6: kalan, açık satır sayısından azsa tamamı ilk açık satıra, diğer açıklar iptal
      var siraliA = acik.slice().sort(function (a, b) { return a.sira - b.sira; });
      var kullan = kalanYeni < siraliA.length ? siraliA.slice(0, 1) : siraliA;
      var yeni = bol(kalanYeni, kullan.length);
      var faizT = toplam(acik.map(function (s) { return s.faizK; }));
      var faizler = faizDagit(yeni, Math.min(faizT, toplam(yeni)));
      var yer = {}, iptalEdilecek = {};
      kullan.forEach(function (s, i) { yer[s.sira] = i; });
      siraliA.forEach(function (s) { if (!Object.prototype.hasOwnProperty.call(yer, s.sira)) iptalEdilecek[s.sira] = true; });
      satirlar = plan.satirlar.map(function (s) {
        if (s.iptal) return s;
        if (iptalEdilecek[s.sira]) return Object.assign({}, s, { iptal: true });
        if (!Object.prototype.hasOwnProperty.call(yer, s.sira)) return s;
        var i = yer[s.sira];
        return Object.assign({}, s, { tutarK: yeni[i], faizK: faizler[i], anaparaK: yeni[i] - faizler[i] });
      });
    }
    return yeniPlan(plan, ortam, satirlar, ekler, { tur: 'kismiIade', tarih: t, tutarK: -iadeK }, alanlar);
  }

  function erkenKapat(plan, k, sec, ortam) {
    hazirla(plan, 'erkenKapat');
    var t = sec.tarih, kapamaK = sec.kapamaK;
    var acik = acikSatirlar(plan, k, t, sec.ekstreler);
    if (acik.length === 0) throw new GGHata('acikTaksitYok');
    if (!tamMi(kapamaK) || kapamaK < 1) throw new GGHata('gecersizTutar', { alan: 'tutar' });
    var acikT = toplam(tutarlarOf(acik));
    var acikA = toplam(acik.map(function (s) { return s.anaparaK; }));
    var anapara = Math.min(kapamaK, acikA);
    var ekler = plan.ekKalemler.concat([ekKalem(ortam, 'erkenKapama', hedefEkstre(k, sec, t), kapamaK, kapamaK - anapara, t)]);
    return yeniPlan(plan, ortam, iptalEt(plan, acik), ekler,
      { tur: 'erkenKapama', tarih: t, tutarK: kapamaK, indirimK: acikT - kapamaK }, { durum: 'kapandi' });
  }

  function sayiDegistir(plan, k, sec, ortam) {
    hazirla(plan, 'sayiDegistir');
    var t = sec.tarih, yeniSayi = sec.yeniSayi, yeniAylikK = sec.yeniAylikK;
    var acik = acikSatirlar(plan, k, t, sec.ekstreler), kilitli = kilitliSatirlar(plan, k, t, sec.ekstreler);
    if (acik.length === 0) throw new GGHata('acikTaksitYok');
    var enAz = (plan.baslangicSirasi - 1) + kilitli.length + 1;
    if (!tamMi(yeniSayi)) throw new GGHata('gecersizSayi', { alan: 'taksit' });
    if (yeniSayi < enAz) throw new GGHata('sayiAz', { alan: 'taksit', ek: { enAz: enAz } });
    if (yeniSayi > SINIR.TAKSIT_MAKS) throw new GGHata('gecersizSayi', { alan: 'taksit' });
    var adet = yeniSayi - enAz + 1;
    var siraliAcik = acik.slice().sort(function (a, b) { return a.sira - b.sira; });
    var bas = siraliAcik[0].ekstre;
    var tutarlar, faizler, alanlar = { taksitSayisi: yeniSayi };
    if (yeniAylikK !== null && yeniAylikK !== undefined) {
      if (!tamMi(yeniAylikK) || yeniAylikK < 1) throw new GGHata('gecersizTutar', { alan: 'faiz' });
      tutarlar = new Array(adet).fill(yeniAylikK);
      var faiz = toplam(tutarlar) - toplam(acik.map(function (s) { return s.anaparaK; }));
      if (faiz < 0) throw new GGHata('faizEksi', { alan: 'faiz' });
      faizler = faizDagit(tutarlar, faiz);
      alanlar.aylikK = yeniAylikK;
      if (faiz > 0) alanlar.faizli = true;
    } else {
      tutarlar = bol(toplam(tutarlarOf(acik)), adet);
      faizler = faizDagit(tutarlar, toplam(acik.map(function (s) { return s.faizK; })));
    }
    var acikSira = {};
    acik.forEach(function (s) { acikSira[s.sira] = true; });
    var kalan = plan.satirlar.filter(function (s) { return !acikSira[s.sira] || s.iptal; });
    var yeniler = satirlarKur(tutarlar, faizler, bas, enAz, false);
    var satirlar = kalan.concat(yeniler).sort(function (a, b) { return a.sira - b.sira; });
    return yeniPlan(plan, ortam, satirlar, plan.ekKalemler.slice(),
      { tur: 'sayiDegisti', tarih: t, tutarK: toplam(tutarlar), aciklama: plan.taksitSayisi + ' → ' + yeniSayi }, alanlar);
  }

  function ertele(plan, k, sec, ortam) {
    hazirla(plan, 'ertele');
    var t = sec.tarih, ay = sec.ayAdet;
    if (!tamMi(ay) || ay < 1 || ay > 12) throw new GGHata('gecersizSayi', { alan: 'taksit' });
    var acik = acikSatirlar(plan, k, t, sec.ekstreler);
    if (acik.length === 0) throw new GGHata('acikTaksitYok');
    var ac = {};
    acik.forEach(function (s) { ac[s.sira] = true; });
    var satirlar = plan.satirlar.map(function (s) { return !s.iptal && ac[s.sira] ? Object.assign({}, s, { ekstre: tarih.ayEkle(s.ekstre, ay) }) : s; });
    return yeniPlan(plan, ortam, satirlar, plan.ekKalemler.slice(), { tur: 'ertelendi', tarih: t, aciklama: ay + ' ay' });
  }

  function satirDuzelt(plan, k, sec, ortam) {
    hazirla(plan, 'satirDuzelt');
    var t = sec.tarih;
    var hedef = null;
    plan.satirlar.forEach(function (s) { if (s.sira === sec.sira && !s.iptal) hedef = s; });
    if (!hedef) throw new GGHata('satirYok', { alan: 'taksit' });
    if (kilitliMi(hedef, k, t, sec.ekstreler)) throw new GGHata('kilitli', { alan: 'taksit' });
    if (!tamMi(sec.tutarK) || sec.tutarK < 1) throw new GGHata('gecersizTutar', { alan: 'tutar' });
    var fark = sec.tutarK - hedef.tutarK;
    var faizK = fark > 0 && sec.farkFaiz ? hedef.faizK + fark : Math.min(hedef.faizK, sec.tutarK);
    var satirlar = plan.satirlar.map(function (s) {
      return s === hedef ? Object.assign({}, s, { tutarK: sec.tutarK, faizK: faizK, anaparaK: sec.tutarK - faizK, elle: true }) : s;
    });
    return yeniPlan(plan, ortam, satirlar, plan.ekKalemler.slice(),
      { tur: 'satirDuzeltildi', tarih: t, tutarK: fark, aciklama: sec.sira + '. taksit' });
  }

  function odenmemisleriSil(plan, k, sec, ortam) {
    hazirla(plan, 'odenmemisleriSil');
    var t = sec.tarih;
    var acik = acikSatirlar(plan, k, t, sec.ekstreler);
    return yeniPlan(plan, ortam, iptalEt(plan, acik), plan.ekKalemler.slice(),
      { tur: 'odenmemislerSilindi', tarih: t, tutarK: -toplam(tutarlarOf(acik)) }, { durum: 'durduruldu' });
  }

  function ozet(plan, k, ekstreBul, bugun, ekstreler) { return kart.planOzeti(plan, k, ekstreBul, bugun, ekstreler); }

  // ---- önizleme metinleri ----
  function tl(x) { return para.tl(x); }
  function hataNesnesi(e, durum) {
    if (!(e instanceof GGHata)) throw e;
    var kod = e.kod, alan = e.alan || 'taksit', degerler = {};
    var esle = {
      gecersizSayi: alan === 'baslamis' ? 'E9' : 'E8', faizEksi: 'E27', iadeFazla: 'E13', sayiAz: 'E28'
    };
    if (kod === 'gecersizTutar') {
      if (durum && durum.baslamis) { kod = 'E10'; alan = 'tutar'; }
      else if (alan === 'faiz') kod = 'E26';
      else { kod = 'E14'; alan = 'tutar'; }
    } else if (esle[kod]) {
      if (kod === 'iadeFazla') degerler.sinir = para.tl(e.ek.sinirK, { kurusHep: true });
      if (kod === 'sayiAz') degerler.n = String(e.ek.enAz);
      kod = esle[kod];
    }
    var sablon = sabitler.MESAJLAR[kod];
    var mesaj = sablon ? sablon.replace(/\{(\w+)\}/g, function (m, a) { return degerler[a] !== undefined ? degerler[a] : m; }) : '';
    if (kod === 'tutarAzTaksit') mesaj = 'Tutar, taksit sayısından az olamaz.';
    return { alan: alan, kod: kod, mesaj: mesaj };
  }

  function onizleme(g, k, ortam) {
    var plan;
    try { plan = planUret(g, k, ortam); } catch (e) { return { hata: hataNesnesi(e, g) }; }
    var bugun = ortam.bugun;
    var sat = plan.satirlar, cnt = sat.length, ilk = sat[0], son = sat[cnt - 1];
    var ilkAy = kart.odemeAyi(k, ilk.ekstre), sonAy = kart.odemeAyi(k, son.ekstre);
    var sum = toplam(tutarlarOf(sat));
    var faiz = toplam(sat.map(function (s) { return s.faizK; }));
    var ana, ekler = [];
    if (g.baslamis) ana = tarih.aralikMetni(ilkAy, sonAy) + ' ' + cnt + ' ay, her ay ' + tl(g.baslamis.aylikK) + ' · kalan ' + tl(sum);
    else if (cnt === 1) ana = tarih.ayAdi(ilkAy, bugun) + ' ekstresine eklenir';
    else ana = plan.taksitSayisi + ' taksit · ' + tarih.aralikMetni(ilkAy, sonAy) + ' her ay ' + tl(son.tutarK);
    var ek = plan.kampanyaEkTaksit || 0;
    if (ek > 0 && !g.baslamis) ekler.push((plan.taksitSayisi - ek) + ' + ' + ek + ' = ' + plan.taksitSayisi + ' taksit');
    if (!g.baslamis && !plan.faizli && cnt > 1 && ilk.tutarK !== son.tutarK) ekler.push('İlk taksit ' + tl(ilk.tutarK) + ', sonra ' + (cnt - 1) + ' × ' + tl(son.tutarK));
    if (faiz > 0) ekler.push('Toplam ' + tl(sum) + ' · faiz ve masraf ' + tl(faiz));
    if (plan.faizli && g.toplamK !== null && g.toplamK !== undefined && !g.elleTutarlar) {
      if (bolFaizli(g.aylikK, plan.taksitSayisi, g.toplamK).uyumsuz) ekler.push('Aylık tutar ile toplam uyuşmuyor');
    }
    return { plan: plan, ana: ana, ekler: ekler };
  }

  function tekCekimOnizleme(k, ekstre, bugun) {
    var so = kart.sonOdemeTarihi(k, ekstre);
    return { ana: tarih.ayAdi(tarih.ayOf(so), bugun) + ' ekstresine eklenir', ek: 'Son ödeme ' + tarih.kisaTarih(so, bugun) };
  }

  function bolumMetni(tutarlar) {
    if (!tutarlar || tutarlar.length === 0) return '';
    var n = tutarlar.length, ilk = tutarlar[0];
    if (tutarlar.every(function (x) { return x === ilk; })) return n + ' × ' + tl(ilk);
    return tl(ilk) + ' + ' + (n - 1) + ' × ' + tl(tutarlar[1]);
  }

  var ISLEMLER = {
    tamIade: function (p, k, i, o, e) { return tamIade(p, k, { ekstreler: e, tarih: o.bugun, taksitTaksit: !!i.taksitTaksit }, o); },
    kismiIade: function (p, k, i, o, e) { return kismiIade(p, k, { ekstreler: e, tarih: o.bugun, iadeK: i.iadeK }, o); },
    erkenKapat: function (p, k, i, o, e) { return erkenKapat(p, k, { ekstreler: e, tarih: o.bugun, kapamaK: i.kapamaK }, o); },
    sayiDegistir: function (p, k, i, o, e) { return sayiDegistir(p, k, { ekstreler: e, tarih: o.bugun, yeniSayi: i.yeniSayi, yeniAylikK: i.yeniAylikK }, o); },
    ertele: function (p, k, i, o, e) { return ertele(p, k, { ekstreler: e, tarih: o.bugun, ayAdet: i.ayAdet }, o); },
    satirDuzelt: function (p, k, i, o, e) { return satirDuzelt(p, k, { ekstreler: e, tarih: o.bugun, sira: i.sira, tutarK: i.tutarK, farkFaiz: !!i.farkFaiz }, o); },
    odenmemisleriSil: function (p, k, i, o, e) { return odenmemisleriSil(p, k, { ekstreler: e, tarih: o.bugun }, o); }
  };

  function islemUygula(plan, k, islem, ortam, ekstreler) {
    var f = ISLEMLER[islem && islem.tur];
    if (!f) throw new GGHata('gecersizIslem');
    return f(plan, k, islem, ortam, ekstreler);
  }

  function islemOnizleme(plan, k, islem, ortam, ekstreler) {
    var bugun = ortam.bugun;
    var sonra;
    try { sonra = islemUygula(plan, k, islem, ortam, ekstreler); } catch (e) { return { hata: hataNesnesi(e, null) }; }
    var acik = acikSatirlar(plan, k, bugun, ekstreler).sort(function (a, b) { return a.sira - b.sira; });
    var kilitli = kilitliSatirlar(plan, k, bugun, ekstreler);
    var oS = toplam(tutarlarOf(acik)), lS = toplam(tutarlarOf(kilitli));
    var yeniEk = sonra.ekKalemler.slice(plan.ekKalemler.length);
    var ekAyAdi = function (ay) { return tarih.ayAdi(kart.odemeAyi(k, ay), bugun); };
    var once, son, notlar = [];
    switch (islem.tur) {
      case 'tamIade': {
        once = acik.length + ' açık taksit · ' + tl(oS) + (lS ? ' · ekstrede ya da ödenmiş ' + tl(lS) : '');
        var alacak = -toplam(yeniEk.map(function (e) { return e.tutarK; }));
        son = 'Açık taksitler silinir.';
        if (alacak > 0) {
          son += yeniEk.length === 1 ? ' ' + tl(alacak) + ' ' + ekAyAdi(yeniEk[0].ekstre) + ' ekstrenizden düşülür.'
            : ' ' + tl(alacak) + ' ' + yeniEk.length + ' ekstreye bölünerek düşülür (' + bolumMetni(yeniEk.map(function (e) { return -e.tutarK; })) + ').';
        }
        son += ' Limitiniz ' + tl(oS + (alacak > 0 ? alacak : 0)) + ' açılır.';
        break;
      }
      case 'kismiIade': {
        once = bolumMetni(tutarlarOf(acik));
        if (islem.iadeK >= oS) {
          var fazla = islem.iadeK - oS;
          son = 'Açık taksitlerin hepsi silinir.' + (fazla > 0 ? ' Fazla ' + tl(fazla) + ' ' + ekAyAdi(yeniEk[0].ekstre) + ' ekstrenizden düşülür.' : '');
        } else {
          var ac = {};
          acik.forEach(function (s) { ac[s.sira] = true; });
          son = bolumMetni(sonra.satirlar.filter(function (s) { return ac[s.sira]; }).sort(function (a, b) { return a.sira - b.sira; }).map(function (s) { return s.tutarK; }));
          notlar.push('Ekstresi kesilen taksitlere dokunulmaz.');
        }
        break;
      }
      case 'erkenKapat': {
        once = acik.length + ' açık taksit · ' + tl(oS);
        son = tl(islem.kapamaK) + ' ' + ekAyAdi(yeniEk[0].ekstre) + ' ekstresine yazılır.' + (islem.kapamaK > oS ? ' Fark ' + tl(islem.kapamaK - oS) + ' "Faiz ve masraf" olur.' : '');
        break;
      }
      case 'sayiDegistir': {
        var yeniAcik = acikSatirlar(sonra, k, bugun, ekstreler).sort(function (a, b) { return a.sira - b.sira; });
        once = 'Kalan ' + tl(oS) + ' · ' + acik.length + ' taksit (' + bolumMetni(tutarlarOf(acik)) + ')';
        son = 'Kalan ' + tl(toplam(tutarlarOf(yeniAcik))) + ' · ' + bolumMetni(tutarlarOf(yeniAcik));
        break;
      }
      case 'ertele': {
        var yAcik = acikSatirlar(sonra, k, bugun, ekstreler).sort(function (a, b) { return a.sira - b.sira; });
        var aralik = function (l) { return tarih.aralikMetni(kart.odemeAyi(k, l[0].ekstre), kart.odemeAyi(k, l[l.length - 1].ekstre)); };
        once = acik.length + ' açık taksit · ' + aralik(acik);
        son = yAcik.length + ' açık taksit · ' + aralik(yAcik);
        break;
      }
      case 'satirDuzelt': {
        var eski = plan.satirlar.filter(function (s) { return s.sira === islem.sira && !s.iptal; })[0];
        once = islem.sira + '. taksit · ' + tl(eski.tutarK);
        son = islem.sira + '. taksit · ' + tl(islem.tutarK);
        break;
      }
      default: {
        once = acik.length + ' açık taksit · ' + tl(oS);
        son = 'Açık taksitler silinir.' + (lS ? ' Ekstreye girmiş ' + tl(lS) + ' kalır.' : '');
      }
    }
    return { once: once, sonra: son, notlar: notlar };
  }

  return Object.freeze({
    bol: bol, bolSerbest: bolSerbest, bolFaizli: bolFaizli, faizDagit: faizDagit,
    ilkEkstre: ilkEkstre, baslamisVarsayilanOdemeAyi: baslamisVarsayilanOdemeAyi, planUret: planUret,
    kilitliMi: kilitliMi, satirDurumu: satirDurumu, acikSatirlar: acikSatirlar, kilitliSatirlar: kilitliSatirlar, acikSatirVarMi: acikSatirVarMi, gecerliIslemler: gecerliIslemler, acikToplamK: acikToplamK, maksIadeK: maksIadeK,
    tamIade: tamIade, kismiIade: kismiIade, erkenKapat: erkenKapat, sayiDegistir: sayiDegistir, ertele: ertele,
    satirDuzelt: satirDuzelt, odenmemisleriSil: odenmemisleriSil, islemUygula: islemUygula,
    ozet: ozet, onizleme: onizleme, tekCekimOnizleme: tekCekimOnizleme, islemOnizleme: islemOnizleme, bolumMetni: bolumMetni
  });
}));
