// GG.para — kuruş tam sayı para işlemleri, ayrıştırma ve biçimleme (MIMARI D.3)
// Kayan nokta tutar yok; metin↔kuruş dönüşümü metin üzerinden yapılır (parseFloat/Number yok).
// SOZLESME-NOTU: Biçimleme Intl kullanmadan elle yapılır (D.0 Intl'i çekirdekte yasaklar, D.3 "Intl kullanılmaz").
//   Çıktı Intl.NumberFormat('tr-TR', {useGrouping:'always'}) ile aynıdır; test/para.test.js bunu denetler.
//   Tek fark sözleşmeden: eksi işareti U+2212 '−' (D.3), csv'de ASCII '-'.
// SOZLESME-NOTU (H-Ş16): ayristir(metin, sec?) — sec.isaretli true ise baştaki '-' ya da '−' korunur (eksi kuruş);
//   yoksa D.3 gibi işaret atılır. TL/₺ yalnız başta ya da sonda (ikisi birden olmaz); iç boşluk yalnız 3'lü grup
//   ayırıcı ("1 250,50"); "12 TL 50", "12 50" reddedilir.
// Z2/Z3: tusUygula yalnız ayristir'in kabul edeceği öneki üretir; reddedilen tuş metni değiştirmez ve ipucu döner:
//   'kurusFazla' (virgülden sonra 3. rakam), 'cokBuyuk' (tam kısım 8 rakamı aşar; tam kısım = tek noktadan sonra 1–2
//   rakam varsa noktadan öncesi), 'nokta' (virgülden sonra ya da üst üste nokta, bozuk binlik grubu, noktadan sonra 4.
//   rakam). İkinci virgül ipucusuz yok sayılır (AKIS T3).
// H-Ş21: tusUygula '.' tuşunu metne yazar ("12.50", "1.250"); boşken "0."; virgülden sonra ve üst üste nokta yok
//   sayılır; son noktadan sonra en çok 3 rakam. Noktalı metin tusMetniKurus'ta ayristir ile okunur ("12.50" → 1250,
//   "1.250" → 125000); tusMetniGoster noktalı metni olduğu gibi gösterir. NumpadDecimal ',' gönderilmeli (arayüz).
//   Sıfır tl(0, {isaret:'hep'}) zaten işaretsiz "0 TL"; Bu Ay sayacı 'arti'/'eksi' modunda sıfırı ARAYÜZ-1 düzeltir.
(function (kok, fabrika) {
  if (typeof module === 'object' && module.exports) {
    module.exports = fabrika(require('./sabitler.js'));
  } else {
    kok.GG = kok.GG || {};
    kok.GG.para = fabrika(kok.GG.sabitler);
  }
}(typeof self !== 'undefined' ? self : this, function (sabitler) {
  'use strict';
  var GGHata = sabitler.GGHata;
  var EKSI = '−';
  var TAM_RAKAM_MAKS = 8;

  function guvenliMi(k) { return Number.isSafeInteger(k); }

  function dogrula(k, sec) {
    if (!Number.isSafeInteger(k)) throw new GGHata('gecersizTutar', { ek: { deger: k } });
    if (k < 0 && !(sec && sec.eksiOlabilir)) throw new GGHata('gecersizTutar', { ek: { deger: k } });
    return k;
  }

  function topla(dizi) {
    var t = 0;
    for (var i = 0; i < dizi.length; i++) {
      var x = dizi[i];
      if (!Number.isSafeInteger(x)) throw new GGHata('gecersizTutar', { ek: { deger: x } });
      t += x;
      if (!Number.isSafeInteger(t)) throw new GGHata('tasma');
    }
    return t;
  }

  // Tam sayı bölme (taban). b > 0. Kayan nokta hatasına karşı düzeltmeli.
  function tabanBol(a, b) {
    if (!Number.isSafeInteger(a) || !Number.isSafeInteger(b) || b <= 0) throw new GGHata('gecersizSayi');
    var q = Math.floor(a / b);
    var r = a - q * b;
    while (r < 0) { q -= 1; r += b; }
    while (r >= b) { q += 1; r -= b; }
    return q;
  }

  // "0123" → 123; yalnız ASCII rakam (çağıran denetler)
  function rakamlardan(s) {
    var n = 0;
    for (var i = 0; i < s.length; i++) n = n * 10 + (s.charCodeAt(i) - 48);
    return n;
  }
  function yalnizRakamMi(s) { return /^[0-9]*$/.test(s); }

  function grupla(tamMetni) {
    // '1250000' → '1.250.000'
    var cikti = '';
    var say = 0;
    for (var i = tamMetni.length - 1; i >= 0; i--) {
      cikti = tamMetni.charAt(i) + cikti;
      say += 1;
      if (say % 3 === 0 && i > 0) cikti = '.' + cikti;
    }
    return cikti;
  }

  // BigInt → güvenli tam sayı (metinden okuma değildir)
  function bigdenSayi(b) { return Number(b); } // DENETIM-IZIN: BigInt donusumu

  function ikiHane(n) { return n < 10 ? '0' + n : String(n); }

  // ---- ayrıştırma (yapıştırma, serbest metin) ----
  // H-Ş16: TL/₺ yalnız başta YA DA sonda; iç boşluk yalnız 3'lü grup ayırıcı; sec.isaretli → '-' ve '−' korunur
  var BOSLUK = /[\s\u00A0\u202F]/;
  function ayristir(metin, sec) {
    var isaretli = !!(sec && sec.isaretli);
    var s = String(metin == null ? '' : metin).replace(/^[\s\u00A0\u202F]+|[\s\u00A0\u202F]+$/g, '');
    var kirp = function (x) { return x.replace(/^[\s\u00A0\u202F]+|[\s\u00A0\u202F]+$/g, ''); };
    var eksi = false, isaretVar = false;
    var isaretAl = function () {
      var c = s.charAt(0);
      if (isaretVar) return;
      if (c === '+' || c === '-' || (isaretli && c === '\u2212')) { eksi = c !== '+'; isaretVar = true; s = kirp(s.slice(1)); }
    };
    isaretAl();
    var basPB = /^(tl|₺)/i.test(s);
    if (basPB) s = kirp(s.replace(/^(tl|₺)/i, ''));
    isaretAl();
    var sonPB = /(tl|₺)$/i.test(s);
    if (sonPB) {
      if (basPB) return { tamam: false, kod: 'gecersiz' };
      s = kirp(s.replace(/(tl|₺)$/i, ''));
    }
    if (s === '') return { tamam: false, kod: 'bos' };
    if (BOSLUK.test(s)) {
      if (!/^\d{1,3}([\s\u00A0\u202F]\d{3})+([.,]\d*)?$/.test(s)) return { tamam: false, kod: 'gecersiz' };
      s = s.replace(/[\s\u00A0\u202F]/g, '');
    }
    var r = ayristirSade(s);
    if (r.tamam && isaretli && eksi) r.kurus = -r.kurus;
    return r;
  }
  function ayristirSade(s) {
    if (!/^[0-9.,]+$/.test(s)) return { tamam: false, kod: 'gecersiz' };

    var nokta = s.indexOf('.') >= 0, virgul = s.indexOf(',') >= 0;
    var tam, ondalik = null, binlikVar = false, binlikKar = null;

    if (nokta && virgul) {
      var sonN = s.lastIndexOf('.'), sonV = s.lastIndexOf(',');
      var ondKar = sonN > sonV ? '.' : ',';
      binlikKar = ondKar === '.' ? ',' : '.';
      var ondYer = Math.max(sonN, sonV);
      tam = s.slice(0, ondYer);
      ondalik = s.slice(ondYer + 1);
      if (tam.indexOf(ondKar) >= 0) return { tamam: false, kod: 'gecersiz' };   // iki ondalık ayırıcı
      if (ondalik.indexOf(binlikKar) >= 0) return { tamam: false, kod: 'gecersiz' };
      binlikVar = tam.indexOf(binlikKar) >= 0;
    } else if (virgul) {
      var vSay = s.split(',').length - 1;
      if (vSay === 1) {
        var v = s.indexOf(',');
        tam = s.slice(0, v); ondalik = s.slice(v + 1);
      } else { tam = s; binlikVar = true; binlikKar = ','; }
    } else if (nokta) {
      var nSay = s.split('.').length - 1;
      if (nSay > 1) { tam = s; binlikVar = true; binlikKar = '.'; }
      else {
        var p = s.indexOf('.');
        var once = s.slice(0, p), sonra = s.slice(p + 1);
        if (sonra.length === 3 && once.length >= 1 && once.length <= 3 && once.charAt(0) !== '0') {
          tam = s; binlikVar = true; binlikKar = '.';
        } else if (sonra.length >= 1 && sonra.length <= 2) {
          tam = once; ondalik = sonra;
        } else return { tamam: false, kod: 'gecersiz' };
      }
    } else {
      tam = s;
    }

    if (binlikVar) {
      var gruplar = tam.split(binlikKar);
      if (gruplar[0].length < 1 || gruplar[0].length > 3) return { tamam: false, kod: 'gecersiz' };
      for (var g = 1; g < gruplar.length; g++) if (gruplar[g].length !== 3) return { tamam: false, kod: 'gecersiz' };
      tam = gruplar.join('');
    }
    if (!yalnizRakamMi(tam) || (ondalik !== null && !yalnizRakamMi(ondalik))) return { tamam: false, kod: 'gecersiz' };
    if (tam === '' && (ondalik === null || ondalik === '')) return { tamam: false, kod: 'gecersiz' };
    if (ondalik !== null && ondalik.length > 2) return { tamam: false, kod: 'kurusFazla' };
    tam = tam.replace(/^0+/, '');
    if (tam.length > TAM_RAKAM_MAKS) return { tamam: false, kod: 'cokBuyuk' };
    var kurusMetni = ondalik === null ? '' : ondalik;
    var kurus = rakamlardan((kurusMetni + '00').slice(0, 2));
    return { tamam: true, kurus: rakamlardan(tam) * 100 + kurus };
  }

  // ---- tuş takımı ----
  // Z2/Z3: tuşla yazılan metin her an ayristir'in kabul edebileceği bir öndür (yazılan = yapıştırılan).
  // Dönüş: null (geçerli) | 'kurusFazla' | 'cokBuyuk' | 'nokta' (noktayla geçersiz grup/yer)
  function onekHatasi(m) {
    if (!/^[0-9.,]*$/.test(m)) return 'nokta';
    var v = m.indexOf(',');
    var P = v >= 0 ? m.slice(0, v) : m, D = v >= 0 ? m.slice(v + 1) : null;
    if (D !== null && D.length > 2) return 'kurusFazla';
    var g = P.split('.');
    var tamRakam;
    if (g.length === 1) tamRakam = P.length;
    else {
      if (g[0].length < 1) return 'nokta';
      if (D !== null) {
        // virgül ondalıksa noktalar binliktir: tam gruplama
        if (g[0].length > 3) return 'nokta';
        for (var a = 1; a < g.length; a++) if (g[a].length !== 3) return 'nokta';
        tamRakam = P.replace(/\./g, '').length;
      } else if (g.length === 2) {
        var son = g[1];
        if (son.length > 3) return 'nokta';
        if (son.length === 3 && (g[0].length > 3 || g[0].charAt(0) === '0')) return 'nokta';
        tamRakam = son.length <= 2 ? g[0].length : P.replace(/\./g, '').length;
      } else {
        if (g[0].length > 3) return 'nokta';
        for (var b = 1; b < g.length - 1; b++) if (g[b].length !== 3) return 'nokta';
        if (g[g.length - 1].length > 3) return 'nokta';
        tamRakam = P.replace(/\./g, '').length;
      }
    }
    if (tamRakam > TAM_RAKAM_MAKS) return 'cokBuyuk';
    return null;
  }
  function tusUygula(metin, tus) {
    var m = String(metin == null ? '' : metin);
    if (tus === 'sil') return { metin: m.slice(0, -1), ipucu: null };
    var aday;
    if (tus === ',') {
      if (m.indexOf(',') >= 0) return { metin: m, ipucu: null };          // ikinci virgül yok sayılır (AKIS §7 T3)
      aday = m === '' ? '0,' : m + ',';
    } else if (tus === '.') {
      if (m.indexOf(',') >= 0 || m.charAt(m.length - 1) === '.') return { metin: m, ipucu: 'nokta' };
      aday = m === '' ? '0.' : m + '.';
    } else if (typeof tus === 'string' && tus.length === 1 && tus >= '0' && tus <= '9') {
      aday = m === '0' ? tus : m + tus;
    } else return { metin: m, ipucu: null };
    var h = onekHatasi(aday);
    return h ? { metin: m, ipucu: h } : { metin: aday, ipucu: null };
  }

  function tusMetniKurus(metin) {
    var m = String(metin == null ? '' : metin);
    if (m === '') return 0;
    if (m.indexOf('.') >= 0) {
      // H-Ş21: noktalı metin yapıştırmayla aynı kuralla okunur
      var r = ayristir(m);
      if (!r.tamam) throw new GGHata('gecersizTutar', { ek: { metin: m, kod: r.kod } });
      return r.kurus;
    }
    if (!/^[0-9]*(,[0-9]{0,2})?$/.test(m)) throw new GGHata('gecersizTutar', { ek: { metin: m } });
    var v = m.indexOf(',');
    var tam = v >= 0 ? m.slice(0, v) : m;
    var ond = v >= 0 ? m.slice(v + 1) : '';
    tam = tam.replace(/^0+/, '');
    if (tam.length > TAM_RAKAM_MAKS) throw new GGHata('gecersizTutar', { ek: { metin: m } });
    return rakamlardan(tam) * 100 + rakamlardan((ond + '00').slice(0, 2));
  }

  function tusMetniGoster(metin) {
    var m = String(metin == null ? '' : metin);
    if (m === '') return '0';
    if (m.indexOf('.') >= 0) return m;   // H-Ş21: kullanıcının noktası olduğu gibi gösterilir
    var v = m.indexOf(',');
    var tam = v >= 0 ? m.slice(0, v) : m;
    var ek = v >= 0 ? m.slice(v) : '';
    if (tam === '') tam = '0';
    return grupla(tam) + ek;
  }

  function kurustanTusMetni(k) {
    dogrula(k);
    if (k === 0) return '';
    var tam = tabanBol(k, 100), kurus = k - tam * 100;
    return String(tam) + (kurus === 0 ? '' : ',' + ikiHane(kurus));
  }

  // ---- biçimleme ----
  function bicim(k, sec) {
    dogrula(k, { eksiOlabilir: true });
    var kurusHep = !!(sec && sec.kurusHep);
    var isaret = (sec && sec.isaret) || 'eksi';
    var mutlak = k < 0 ? -k : k;
    var tam = tabanBol(mutlak, 100), kurus = mutlak - tam * 100;
    var s = grupla(String(tam));
    if (kurus !== 0 || kurusHep) s += ',' + ikiHane(kurus);
    if (isaret === 'eksi') { if (k < 0) s = EKSI + s; }
    else if (isaret === 'hep') { if (k < 0) s = EKSI + s; else if (k > 0) s = '+' + s; }
    else if (isaret !== 'yok') throw new GGHata('gecersizSecenek', { alan: 'isaret' });
    return s;
  }

  function tl(k, sec) { return bicim(k, sec) + ' TL'; }

  function csv(k) {
    dogrula(k, { eksiOlabilir: true });
    var mutlak = k < 0 ? -k : k;
    var tam = tabanBol(mutlak, 100), kurus = mutlak - tam * 100;
    return (k < 0 ? '-' : '') + String(tam) + ',' + ikiHane(kurus);
  }

  // ---- tam sayı aritmetiği ----
  function carpBol(a, b, c) {
    dogrula(a);
    if (!Number.isSafeInteger(b) || b < 0) throw new GGHata('gecersizSayi');
    if (!Number.isSafeInteger(c) || c < 1) throw new GGHata('gecersizSayi');
    var A = BigInt(a), B = BigInt(b), C = BigInt(c);
    var sonuc = (A * B * 2n + C) / (2n * C);       // yarım yukarı (a, b ≥ 0)
    if (sonuc > BigInt(Number.MAX_SAFE_INTEGER)) throw new GGHata('tasma');
    return bigdenSayi(sonuc);
  }

  function ortalama(dizi) {
    if (!dizi || dizi.length === 0) throw new GGHata('bos');
    var s = 0n;
    for (var i = 0; i < dizi.length; i++) { dogrula(dizi[i]); s += BigInt(dizi[i]); }
    var n = BigInt(dizi.length);
    var sonuc = (s * 2n + n) / (2n * n);
    return bigdenSayi(sonuc);
  }

  function tavanBol(a, b) {
    if (!Number.isSafeInteger(a) || a < 0) throw new GGHata('gecersizSayi');
    if (!Number.isSafeInteger(b) || b < 1) throw new GGHata('gecersizSayi');
    var q = tabanBol(a, b);
    return q * b < a ? q + 1 : q;
  }

  function tavanTL(k) {
    dogrula(k);
    return tavanBol(k, 100) * 100;
  }

  function yuzde(parca, butun) {
    if (!Number.isSafeInteger(parca) || !Number.isSafeInteger(butun)) throw new GGHata('gecersizSayi');
    if (butun <= 0) return 0;
    if (parca <= 0) return 0;
    var y = bigdenSayi((BigInt(parca) * 100n) / BigInt(butun));
    return y > 100 ? 100 : y;
  }

  function yuzdeDagit(tutarlar) {
    var n = tutarlar.length;
    var toplam = 0n;
    for (var i = 0; i < n; i++) {
      if (!Number.isSafeInteger(tutarlar[i]) || tutarlar[i] < 0) throw new GGHata('gecersizTutar');
      toplam += BigInt(tutarlar[i]);
    }
    var sonuc = new Array(n).fill(0);
    if (toplam === 0n) return sonuc;
    var kalanlar = [];
    var dagitilan = 0;
    for (var j = 0; j < n; j++) {
      var pay = BigInt(tutarlar[j]) * 100n;
      var t = pay / toplam;
      sonuc[j] = bigdenSayi(t);
      dagitilan += sonuc[j];
      kalanlar.push({ i: j, k: pay - t * toplam });
    }
    kalanlar.sort(function (x, y) { return x.k === y.k ? x.i - y.i : (x.k > y.k ? -1 : 1); });
    var eksik = 100 - dagitilan;
    for (var e = 0; e < eksik; e++) sonuc[kalanlar[e].i] += 1;
    return sonuc;
  }

  // ---- miktar (binde bir) ----
  var MIKTAR_MAKS_BIN = 1000000 * 1000;
  function miktarAyristir(metin) {
    var s = String(metin == null ? '' : metin).replace(/[\s  ]/g, '');
    if (s === '') return { tamam: false, kod: 'bos' };
    if (!/^[0-9]*([.,][0-9]*)?$/.test(s)) return { tamam: false, kod: 'gecersiz' };
    var p = s.search(/[.,]/);
    var tam = p >= 0 ? s.slice(0, p) : s;
    var ond = p >= 0 ? s.slice(p + 1) : '';
    if (tam === '' && ond === '') return { tamam: false, kod: 'gecersiz' };
    if (ond.length > 3) return { tamam: false, kod: 'gecersiz' };
    tam = tam.replace(/^0+/, '');
    if (tam.length > 7) return { tamam: false, kod: 'cokBuyuk' };
    var bin = rakamlardan(tam) * 1000 + rakamlardan((ond + '000').slice(0, 3));
    if (bin > MIKTAR_MAKS_BIN) return { tamam: false, kod: 'cokBuyuk' };
    return { tamam: true, bin: bin };
  }

  function miktarBicim(bin) {
    if (!Number.isSafeInteger(bin) || bin < 0) throw new GGHata('gecersizSayi');
    var tam = tabanBol(bin, 1000), ond = bin - tam * 1000;
    var s = grupla(String(tam));
    if (ond !== 0) {
      var o = String(ond);
      while (o.length < 3) o = '0' + o;
      s += ',' + o.replace(/0+$/, '');
    }
    return s;
  }

  return Object.freeze({
    guvenliMi: guvenliMi, dogrula: dogrula, topla: topla,
    ayristir: ayristir, tusUygula: tusUygula, tusMetniKurus: tusMetniKurus, tusMetniGoster: tusMetniGoster,
    kurustanTusMetni: kurustanTusMetni,
    bicim: bicim, tl: tl, csv: csv,
    carpBol: carpBol, ortalama: ortalama, tavanBol: tavanBol, tavanTL: tavanTL, yuzde: yuzde, yuzdeDagit: yuzdeDagit,
    miktarAyristir: miktarAyristir, miktarBicim: miktarBicim,
    tabanBol: tabanBol
  });
}));
