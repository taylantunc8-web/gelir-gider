// GG.disari — Excel'e aktar (CSV: UTF-8 BOM, ';' ayraç, CRLF) (MIMARI D.13)
// SOZLESME-NOTU (disari.js):
//  1. Nakit/banka tek kaydın "Açıklama" hücresi boştur (kategori ayrı sütunda, not ayrı sütunda).
//  2. Ek kalemlerin (iade, erken kapama) ve kart düzeltmesinin Tarih'i işlem günüdür; Ödeme ayı ekstresinin ödeme ayıdır.
//  3. Sıra: tarih artan; aynı günde üretim sırası (kayıt, düzeltme, taksit, ek kalem, banka farkı, düzenli).
//  5. H-Ş7: Taksit hücresi "3/6 taksit" yazılır (Excel "3/6"yı tarih sanmasın).
//  4. Hücre kaçışı yalnız gerektiğinde (; " CR LF) çift tırnak kullanır (D.13). Formül önekli metin "'" alır.
(function (kok, fabrika) {
  if (typeof module === 'object' && module.exports) {
    module.exports = fabrika(require('./sabitler.js'), require('./para.js'), require('./tarih.js'), require('./kart.js'), require('./tekrar.js'), require('./donem.js'));
  } else {
    kok.GG = kok.GG || {};
    kok.GG.disari = fabrika(kok.GG.sabitler, kok.GG.para, kok.GG.tarih, kok.GG.kart, kok.GG.tekrar, kok.GG.donem);
  }
}(typeof self !== 'undefined' ? self : this, function (sabitler, para, tarih, kart, tekrar, donem) {
  'use strict';
  var BASLIK = ['Tarih', 'Ödeme ayı', 'Tür', 'Kategori', 'Açıklama', 'Gelir (TL)', 'Gider (TL)', 'Ödeme şekli', 'Taksit', 'Etiketler', 'Not'];

  function satirlar(durum, sec, bugun) {
    var s = sec || {};
    var bas = s.basTarih || null, bit = s.bitTarih || null;
    var sGun = donem.baslangicGunu(durum);
    var kAdi = function (id) { var k = sabitler.kategori(durum, id); return k ? k.ad : ''; };
    var etiketAd = {};
    (durum.etiketler || []).forEach(function (e) { etiketAd[e.id] = e.ad; });
    var etiketler = function (o) { return (o.etiketIdleri || []).map(function (id) { return etiketAd[id]; }).filter(function (x) { return x; }).join(', '); };
    var kartlar = {};
    (durum.kartlar || []).forEach(function (k) { kartlar[k.id] = k; });
    var c = [];
    var ekle = function (r) { r._sira = c.length; c.push(r); };
    var satir = function (o) {
      return {
        tarih: o.tarih, odemeAyi: o.odemeAyi, tur: o.tur, kategori: o.kategori || '', aciklama: o.aciklama || '',
        gelirK: o.gelirK === undefined ? null : o.gelirK, giderK: o.giderK === undefined ? null : o.giderK,
        odemeSekli: o.odemeSekli || '', taksit: o.taksit || '', etiketler: o.etiketler || '', not: o.not || ''
      };
    };

    (durum.kayitlar || []).forEach(function (k) {
      if (!k.kartId) {
        ekle(satir({
          tarih: k.tarih, odemeAyi: donem.anahtar(k.tarih, sGun), tur: k.tur === 'gelir' ? 'Gelir' : 'Gider', kategori: kAdi(k.kategoriId),
          gelirK: k.tur === 'gelir' ? k.tutarK : null, giderK: k.tur === 'gelir' ? null : k.tutarK,
          odemeSekli: 'Nakit / banka', etiketler: etiketler(k), not: k.not
        }));
        return;
      }
      var kr = kartlar[k.kartId];
      if (!kr) return;
      ekle(satir({
        tarih: k.tarih, odemeAyi: kart.odemeAyi(kr, k.ekstre), tur: 'Kart harcaması', kategori: kAdi(k.kategoriId),
        giderK: k.tutarK, odemeSekli: kr.ad, etiketler: etiketler(k), not: k.not
      }));
      (k.duzeltmeler || []).forEach(function (d) {
        ekle(satir({
          tarih: d.tarih, odemeAyi: kart.odemeAyi(kr, d.ekstre), tur: d.tur === 'iade' ? 'Kart iadesi' : 'Kart düzeltmesi', kategori: kAdi(k.kategoriId),
          aciklama: (d.tur === 'iade' ? 'İade: ' : 'Düzeltme: ') + kAdi(k.kategoriId), giderK: d.tutarK, odemeSekli: kr.ad, etiketler: etiketler(k), not: k.not
        }));
      });
    });

    (durum.taksitler || []).forEach(function (p) {
      var kr = kartlar[p.kartId];
      if (!kr) return;
      p.satirlar.forEach(function (x) {
        if (x.iptal) return;
        var ortak = {
          tarih: kart.sonOdemeTarihi(kr, x.ekstre), odemeAyi: kart.odemeAyi(kr, x.ekstre), aciklama: p.ad,
          odemeSekli: kr.ad, taksit: x.sira + '/' + p.taksitSayisi + ' taksit', etiketler: etiketler(p), not: p.not
        };
        if (p.tur === 'ekstreTaksit') {
          if (x.faizK === 0) return;
          ekle(satir(Object.assign(ortak, { tur: 'Faiz ve masraf', kategori: kAdi('faizMasraf'), giderK: x.faizK })));
        } else {
          ekle(satir(Object.assign(ortak, { tur: p.tur === 'nakitAvans' ? 'Nakit avans taksiti' : 'Kart taksiti', kategori: kAdi(p.kategoriId), giderK: x.tutarK })));
        }
      });
      p.ekKalemler.forEach(function (e) {
        ekle(satir({
          tarih: e.tarih, odemeAyi: kart.odemeAyi(kr, e.ekstre), tur: e.tur === 'iadeAlacak' ? 'Kart iadesi' : 'Erken kapama',
          kategori: kAdi(p.kategoriId), aciklama: p.ad, giderK: e.tutarK, odemeSekli: kr.ad, etiketler: etiketler(p), not: p.not
        }));
      });
    });

    (durum.kartlar || []).forEach(function (kr) {
      kart.ekstreHesaplari(durum, kr.id, bugun).forEach(function (h) {
        h.kalemler.forEach(function (x) {
          if (x.tur !== 'bankaFarki') return;
          ekle(satir({
            tarih: h.sonOdemeTarihi, odemeAyi: h.odemeAyi, tur: 'Faiz ve masraf', kategori: kAdi('faizMasraf'),
            aciklama: x.ad, giderK: x.tutarK, odemeSekli: kr.ad
          }));
        });
      });
    });

    (durum.duzenliler || []).forEach(function (d) {
      (durum.gerceklesmeler || []).filter(function (g) { return g.duzenliId === d.id; }).forEach(function (g) {
        var sn = tekrar.siraNo(d, g.ay);
        ekle(satir({
          tarih: g.vade, odemeAyi: donem.anahtar(g.vade, sGun), tur: d.tur === 'gelir' ? 'Düzenli gelir' : 'Düzenli gider',
          kategori: kAdi(d.kategoriId), aciklama: d.ad,
          gelirK: d.tur === 'gelir' ? g.tutarK : null, giderK: d.tur === 'gelir' ? null : g.tutarK,
          odemeSekli: 'Nakit / banka', taksit: d.kredi ? sn.sira + '/' + sn.toplam + ' taksit' : '', etiketler: etiketler(d), not: d.not
        }));
      });
    });

    return c.filter(function (r) { return (!bas || r.tarih >= bas) && (!bit || r.tarih <= bit); })
      .sort(function (a, b) { return a.tarih !== b.tarih ? (a.tarih < b.tarih ? -1 : 1) : a._sira - b._sira; })
      .map(function (r) { delete r._sira; return r; });
  }

  function hucre(metin) {
    var s = metin === null || metin === undefined ? '' : String(metin);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    if (/[;"\r\n]/.test(s)) s = '"' + s.replace(/"/g, '""') + '"';
    return s;
  }
  function tutar(k) { return para.csv(k); }

  function csvOlustur(durum, sec, bugun) {
    var satirlarL = satirlar(durum, sec, bugun).map(function (r) {
      return [
        tarih.ggaayyyy(r.tarih), hucre(tarih.ayAdiYilli(r.odemeAyi)), hucre(r.tur), hucre(r.kategori), hucre(r.aciklama),
        r.gelirK === null ? '' : tutar(r.gelirK), r.giderK === null ? '' : tutar(r.giderK),
        hucre(r.odemeSekli), hucre(r.taksit), hucre(r.etiketler), hucre(r.not)
      ].join(';');
    });
    return '﻿' + [BASLIK.join(';')].concat(satirlarL).join('\r\n') + '\r\n';
  }

  function dosyaAdi(bugun) { tarih.parcala(bugun); return 'gelir-gider-' + bugun + '.csv'; }

  return Object.freeze({ satirlar: satirlar, csvOlustur: csvOlustur, dosyaAdi: dosyaAdi, tutar: tutar, hucre: hucre });
}));
