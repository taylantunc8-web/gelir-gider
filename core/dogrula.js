// GG.dogrula — form doğrulama (E1–E31), yumuşak notlar (N1–N4), yinelenen kayıt (MIMARI D.11)
// SOZLESME-NOTU (dogrula.js):
//  1. kayitFormu tarih denetimi (E6/E7) yalnız nakit/banka tek kayıtta yapılır: kart kaydında tarih bugündür (H-43),
//     düzenli kalemde tarih yerine baslangicAy kullanılır.
//  2. KayitFormu'nda olmayan isteğe bağlı alanlar desteklenir (v1 arayüzü kullanmaz): taksit.toplamMetni (N3),
//     taksit.elleTutarlar (N4/E12), duzenli.ad ya da form.ad (E29).
//  3. Hedef adı boşsa { alan:'ad', kod:'adBos', mesaj:'Hedefin adını yazın.' }; 'diger' varlıkta ad boşsa
//     { alan:'ad', kod:'adBos', mesaj:'Adını yazın.' } (D.11 tablosunda kod yok).
//  4. taksitIslemi: kilitli satır düzeltmesi { alan:'taksit', kod:'kilitli', mesaj:'Bu taksit ekstreye girdi.' };
//     plan değiştirilemez durumdaysa kod 'durumUygunDegil'; açık taksit yoksa kod 'acikTaksitYok'.
//  5. mesaj(kod, degerler): sayı verilen tutar yer tutucuları (toplam, alisveris, fark, sinir, kalan, var)
//     para.tl(k, {kurusHep:true}) ile yazılır; metin verilirse olduğu gibi konur.
//  7. H-Ş13: taksitIslemi(islem, plan, kart, bugun, ekstreler?) — ekstreler verilirse sabit ekstredeki satır kilitli.
//     H-Ş17 D5: varlik(girdi) girdide birimFiyatK varsa değer sınırını da denetler (kod 'varlikCokBuyuk', alan 'miktar').
//  6. yinelenen: form.tarih boşsa (kart kaydı) tarih karşılaştırılmaz; olusturma ≤ simdi ve en çok 10 dk önce.
(function (kok, fabrika) {
  if (typeof module === 'object' && module.exports) {
    module.exports = fabrika(require('./sabitler.js'), require('./para.js'), require('./tarih.js'), require('./kart.js'), require('./taksit.js'));
  } else {
    kok.GG = kok.GG || {};
    kok.GG.dogrula = fabrika(kok.GG.sabitler, kok.GG.para, kok.GG.tarih, kok.GG.kart, kok.GG.taksit);
  }
}(typeof self !== 'undefined' ? self : this, function (sabitler, para, tarih, kart, taksit) {
  'use strict';
  var SINIR = sabitler.SINIR;
  var MESAJLAR = sabitler.MESAJLAR;
  var TUTAR_ALANLARI = { toplam: 1, alisveris: 1, fark: 1, sinir: 1, kalan: 1, var: 1 };

  var katla = sabitler.katla;
  function esitMi(a, b) { return katla(a) === katla(b); }

  function mesaj(kod, degerler) {
    var s = MESAJLAR[kod];
    if (s === undefined) return '';
    var d = degerler || {};
    return s.replace(/\{(\w+)\}/g, function (m, a) {
      if (!Object.prototype.hasOwnProperty.call(d, a)) return m;
      var v = d[a];
      if (typeof v === 'number' && TUTAR_ALANLARI[a]) return para.tl(v, { kurusHep: true });
      return String(v);
    });
  }
  function hata(alan, kod, degerler) { return { alan: alan, kod: kod, mesaj: mesaj(kod, degerler) }; }

  // Tuş takımı metni ya da yapıştırılmış metin → { kurus } | { kod: 'bos'|'gecersiz'|'cokBuyuk' }
  function tutarOku(metin) {
    var m = String(metin == null ? '' : metin).trim();
    if (m === '') return { kod: 'bos' };
    if (/^[0-9]*(,[0-9]{0,2})?$/.test(m)) {
      var tam = m.split(',')[0].replace(/^0+/, '');
      if (tam.length > 8) return { kod: 'cokBuyuk' };
      return { kurus: para.tusMetniKurus(m) };
    }
    var a = para.ayristir(m);
    if (a.tamam) return { kurus: a.kurus };
    return { kod: a.kod === 'cokBuyuk' ? 'cokBuyuk' : a.kod === 'bos' ? 'bos' : 'gecersiz' };
  }

  function kartBul(durum, id) {
    var l = (durum && durum.kartlar) || [];
    for (var i = 0; i < l.length; i++) if (l[i].id === id) return l[i];
    return null;
  }
  function uzunluk(s) { return Array.from(String(s == null ? '' : s).trim()).length; }
  function tarihMetni(t) { var p = tarih.parcala(t); return p.gun + ' ' + tarih.AY_ADLARI[p.ay - 1] + ' ' + p.yil; }

  function taksitSayisi(form) {
    var t = form.taksit;
    return (t.sayi || 0) + (t.kampanyaEk || 0);
  }
  function tekCekimMi(form) {
    var t = form.taksit;
    return !t || (taksitSayisi(form) === 1 && !t.nakitAvans && !t.baslamis);
  }

  function kayitFormu(form, durum, bugun) {
    var h = [];
    var t = form.kartId ? form.taksit : null;
    var baslamis = !!(t && t.baslamis && !tekCekimMi(form));
    var faizli = !!(t && t.faizli && !baslamis && !tekCekimMi(form));
    // tutar
    var tutar = tutarOku(form.tutarMetni);
    var tutarK = tutar.kurus;
    var degiskenDuzenli = !!(form.duzenli && form.duzenli.degisken);
    if (baslamis) {
      if (tutar.kod === 'bos' || tutarK === 0 || tutar.kod === 'gecersiz') h.push(hata('tutar', 'E10'));
      else if (tutar.kod === 'cokBuyuk' || tutarK > SINIR.MAKS_TUTAR_K) h.push(hata('tutar', 'E3'));
    } else if (tutar.kod === 'bos' || tutar.kod === 'gecersiz') {
      if (!(degiskenDuzenli && tutar.kod === 'bos')) h.push(hata('tutar', 'E1'));
    } else if (tutar.kod === 'cokBuyuk' || tutarK > SINIR.MAKS_TUTAR_K) h.push(hata('tutar', 'E3'));
    else if (tutarK === 0 && !degiskenDuzenli) h.push(hata('tutar', 'E2'));
    // kategori
    var kat = form.kategoriId ? sabitler.kategori(durum, form.kategoriId) : null;
    if (!kat || (kat.tur !== 'sistem' && kat.tur !== form.tur)) h.push(hata('kategori', 'E4'));
    // ödeme şekli
    if (form.kartId) {
      var k = kartBul(durum, form.kartId);
      if (!k || form.tur === 'gelir' || (form.mod === 'yeni' && k.durum === 'kapali')) h.push(hata('odeme', 'E5'));
    }
    // taksit / başlamış / faiz
    if (t && !tekCekimMi(form)) {
      var n = taksitSayisi(form);
      var enAz = t.nakitAvans ? 1 : SINIR.TAKSIT_MIN;
      if (!Number.isSafeInteger(n) || n < enAz || n > SINIR.TAKSIT_MAKS) h.push(hata('taksit', 'E8'));
      if (baslamis && (!Number.isSafeInteger(t.baslamis.siradaki) || t.baslamis.siradaki < 1 || t.baslamis.siradaki > n)) h.push(hata('baslamis', 'E9'));
      if (faizli) {
        var ay = tutarOku(t.aylikMetni);
        if (ay.kurus === undefined || ay.kurus === 0) h.push(hata('faiz', 'E26'));
        else if (tutarK !== undefined && Number.isSafeInteger(n) && n >= 1 && ay.kurus * n < tutarK) h.push(hata('faiz', 'E27'));
      }
    }
    // tarih
    if (!form.kartId && !form.duzenli) {
      if (!form.tarih || !tarih.gecerliMi(form.tarih)) h.push(hata('tarih', 'E6'));
      else if (form.tarih < tarih.tarihAyEkle(bugun, -12 * SINIR.TARIH_YIL) || form.tarih > tarih.tarihAyEkle(bugun, 12 * SINIR.TARIH_YIL)) h.push(hata('tarih', 'E7'));
    }
    // düzenli kalem adı
    if (form.duzenli) {
      var ad = form.duzenli.ad !== undefined ? form.duzenli.ad : form.ad;
      if (ad !== undefined && katla(ad) === '') h.push(hata('ad', 'E29'));
    }
    // not
    if (uzunluk(form.not) > SINIR.NOT_MAKS) h.push(hata('not', 'E11'));
    return h;
  }

  function notlar(form, durum, bugun) {
    var c = [];
    if (!form.kartId && !form.duzenli && form.tarih && tarih.gecerliMi(form.tarih)) {
      var alt = tarih.tarihAyEkle(bugun, -12 * SINIR.TARIH_YIL), ust = tarih.tarihAyEkle(bugun, 12 * SINIR.TARIH_YIL);
      if (form.tarih >= alt && form.tarih <= ust) {
        if (form.tarih < tarih.tarihAyEkle(bugun, -12 * SINIR.ESKI_TARIH_YIL)) c.push({ alan: 'tarih', kod: 'N1', tur: 'uyari', metin: mesaj('N1', { tarih: tarihMetni(form.tarih) }) });
        if (form.tarih > bugun) c.push({ alan: 'tarih', kod: 'N2', tur: 'bilgi', metin: mesaj('N2', { tarih: tarihMetni(form.tarih) }) });
      }
    }
    var t = form.kartId ? form.taksit : null;
    if (t && !tekCekimMi(form)) {
      var n = taksitSayisi(form);
      if (t.faizli && !t.baslamis && t.toplamMetni) {
        var ay = tutarOku(t.aylikMetni), top = tutarOku(t.toplamMetni);
        if (ay.kurus > 0 && top.kurus > 0 && Math.abs(top.kurus - ay.kurus * n) > n) c.push({ alan: 'faiz', kod: 'N3', tur: 'uyari', metin: mesaj('N3') });
      }
      if (Array.isArray(t.elleTutarlar) && t.elleTutarlar.length > 0) {
        var tutar = tutarOku(form.tutarMetni).kurus;
        var es = para.topla(t.elleTutarlar);
        if (tutar !== undefined && es !== tutar) c.push({ alan: 'taksit', kod: 'N4', tur: 'uyari', metin: mesaj('N4', { toplam: es, alisveris: tutar, fark: Math.abs(es - tutar) }) });
      }
    }
    return c;
  }

  function isoMs(iso) {
    var m = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?Z$/.exec(String(iso));
    if (!m) return null;
    var oku = function (s) { var n = 0; for (var i = 0; i < s.length; i++) n = n * 10 + (s.charCodeAt(i) - 48); return n; };
    var ms = m[5] ? oku((m[5] + '00').slice(0, 3)) : 0;
    return ((tarih.gunNo(m[1]) * 24 + oku(m[2])) * 60 + oku(m[3])) * 60000 + oku(m[4]) * 1000 + ms;
  }

  function yinelenen(form, durum, simdi) {
    if (form.mod !== 'yeni' || form.duzenli || !tekCekimMi(form)) return null;
    var t = tutarOku(form.tutarMetni);
    if (t.kurus === undefined) return null;
    var simdiMs = isoMs(simdi);
    if (simdiMs === null) return null;
    var esik = SINIR.YINELENEN_DK * 60000;
    var bulunan = null;
    ((durum && durum.kayitlar) || []).forEach(function (k) {
      var o = isoMs(k.olusturma);
      if (o === null || o > simdiMs || simdiMs - o > esik) return;
      if (k.tur !== form.tur || k.tutarK !== t.kurus || k.kategoriId !== form.kategoriId) return;
      if ((k.kartId || null) !== (form.kartId || null)) return;
      if (form.tarih && k.tarih !== form.tarih) return;
      if (bulunan === null || k.olusturma >= bulunan.olusturma) bulunan = k;
    });
    return bulunan;
  }

  function taksitIslemi(islem, plan, k, bugun, ekstreler) {
    if ((plan.tur === 'ekstreTaksit' || plan.tur === 'nakitAvans') && islem.tur !== 'erkenKapat') return [hata('taksit', 'islemBuPlandaYok')];   // H-Ş20
    if (plan.durum !== 'devam') return [{ alan: 'taksit', kod: 'durumUygunDegil', mesaj: 'Bu taksit planı artık değiştirilemez.' }];
    var acik = taksit.acikSatirlar(plan, k, bugun, ekstreler);
    var kilitli = taksit.kilitliSatirlar(plan, k, bugun, ekstreler);
    var tutarYok = function (x) { return !Number.isSafeInteger(x) || x < 1; };
    var acikYok = { alan: 'taksit', kod: 'acikTaksitYok', mesaj: 'Açık taksit kalmadı.' };
    switch (islem.tur) {
      case 'kismiIade': {
        if (tutarYok(islem.iadeK)) return [hata('tutar', 'E14')];
        var s = taksit.maksIadeK(plan);
        if (islem.iadeK > s) return [hata('tutar', 'E13', { sinir: s })];
        return [];
      }
      case 'erkenKapat':
        if (acik.length === 0) return [acikYok];
        return tutarYok(islem.kapamaK) ? [hata('tutar', 'E14')] : [];
      case 'sayiDegistir': {
        if (acik.length === 0) return [acikYok];
        var enAz = (plan.baslangicSirasi - 1) + kilitli.length + 1;
        if (!Number.isSafeInteger(islem.yeniSayi) || islem.yeniSayi < enAz) return [hata('taksit', 'E28', { n: enAz })];
        if (islem.yeniSayi > SINIR.TAKSIT_MAKS) return [hata('taksit', 'E8')];
        if (islem.yeniAylikK !== null && islem.yeniAylikK !== undefined) {
          if (tutarYok(islem.yeniAylikK)) return [hata('faiz', 'E26')];
          var adet = islem.yeniSayi - enAz + 1;
          var ana = para.topla(acik.map(function (x) { return x.anaparaK; }));
          if (islem.yeniAylikK * adet < ana) return [hata('faiz', 'E27')];
        }
        return [];
      }
      case 'ertele':
        return acik.length === 0 ? [acikYok] : [];
      case 'satirDuzelt': {
        var sat = plan.satirlar.filter(function (x) { return x.sira === islem.sira && !x.iptal; })[0];
        if (sat && taksit.kilitliMi(sat, k, bugun, ekstreler)) return [{ alan: 'taksit', kod: 'kilitli', mesaj: 'Bu taksit ekstreye girdi.' }];
        return tutarYok(islem.tutarK) ? [hata('tutar', 'E14')] : [];
      }
      default:
        return [];
    }
  }

  function gunGecerli(g) { return g === 'son' || (Number.isSafeInteger(g) && g >= 1 && g <= 31); }

  function kartF(girdi, durum) {
    var h = [];
    var ad = katla(girdi.ad);
    if (ad === '') h.push(hata('ad', 'E17'));
    else if (((durum && durum.kartlar) || []).some(function (k) { return k.id !== girdi.id && katla(k.ad) === ad; })) h.push(hata('ad', 'E18'));
    if (!Number.isSafeInteger(girdi.limitK) || girdi.limitK < 1) h.push(hata('limit', 'E20'));
    if (!gunGecerli(girdi.kesimGunu) || !gunGecerli(girdi.sonOdemeGunu)) h.push(hata('gun', 'E19'));
    return h;
  }

  function kategoriF(girdi, durum) {
    var ad = katla(girdi.ad);
    if (ad === '') return [hata('ad', 'E21')];
    var var_ = ((durum && durum.kategoriler) || []).some(function (k) { return k.id !== girdi.id && k.tur === girdi.tur && katla(k.ad) === ad; });
    return var_ ? [hata('ad', 'E22')] : [];
  }

  function kisi(girdi) { return katla(girdi.ad) === '' ? [hata('ad', 'E15')] : []; }

  function borcOdeme(tutarK, sinirK) {
    if (!Number.isSafeInteger(tutarK) || tutarK < 1) return [hata('tutar', 'E14')];
    if (tutarK > sinirK) return [hata('tutar', 'E16', { kalan: sinirK })];
    return [];
  }

  function hedef(girdi) {
    var h = [];
    if (katla(girdi.ad) === '') h.push({ alan: 'ad', kod: 'adBos', mesaj: 'Hedefin adını yazın.' });
    if (!Number.isSafeInteger(girdi.hedefK) || girdi.hedefK < 1) h.push(hata('tutar', 'E23'));
    if (girdi.hedefAy !== null && girdi.hedefAy !== undefined && !tarih.ayGecerliMi(girdi.hedefAy)) h.push(hata('tarih', 'E6'));
    return h;
  }

  function hedefCekme(tutarK, birikenK) {
    if (!Number.isSafeInteger(tutarK) || tutarK < 1) return [hata('tutar', 'E14')];
    if (tutarK > birikenK) return [hata('tutar', 'E30', { var: birikenK })];
    return [];
  }

  function varlik(girdi) {
    var h = [];
    if (girdi.tur === 'diger' && katla(girdi.ad) === '') h.push({ alan: 'ad', kod: 'adBos', mesaj: 'Adını yazın.' });
    if (!Number.isSafeInteger(girdi.miktarBin) || girdi.miktarBin < 1) h.push(hata('miktar', 'E31'));
    else if (Number.isSafeInteger(girdi.birimFiyatK) && girdi.birimFiyatK >= 0) {
      // H-Ş17 D5: değer üst sınırı
      var deger = null;
      try { deger = para.carpBol(girdi.birimFiyatK, girdi.miktarBin, 1000); } catch (e) { deger = null; }
      if (deger === null || deger > SINIR.VARLIK_DEGER_MAKS_K) h.push(hata('miktar', 'varlikCokBuyuk'));
    }
    return h;
  }

  function silmeOnayi(metin) { return katla(metin) === 'sil'; }

  return Object.freeze({
    katla: katla, esitMi: esitMi, kayitFormu: kayitFormu, notlar: notlar, yinelenen: yinelenen,
    taksitIslemi: taksitIslemi, kart: kartF, kategori: kategoriF, kisi: kisi, borcOdeme: borcOdeme,
    hedef: hedef, hedefCekme: hedefCekme, varlik: varlik, silmeOnayi: silmeOnayi, mesaj: mesaj
  });
}));
