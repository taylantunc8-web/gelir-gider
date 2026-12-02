/* Gelir Gider Takip - indirgeyiciler (MIMARI E.3). Hepsi saf: (ham, girdi..., ortam) → Degisiklik.
 * Girdiyi değiştirmez, yeni öğe nesneleri döner, aykırı girdide GGHata atar. Para hesabı çekirdekte (core\).
 * Silme her zaman yumuşaktır (silindi = ortam.simdi); hiçbir indirgeyici `sil` (kalıcı silme) üretmez.
 *
 * SOZLESME-NOTU (D.11 KayitFormu eki): isteğe bağlı `ad?: string` ve `hazirKalemId?: string|null` alanları.
 *   kayitEkle düzenli kalem üretirken adı şu sırayla seçer: form.ad (kırpılmış) → hazır kalemin adı
 *   (form.hazirKalemId ya da form.duzenli.hazirKalemId, B.5 HAZIR_KALEMLER) → kategori adı. Not ad olarak kullanılmaz.
 *   duzenliEkle'yi doğrudan çağırma yolu değişmedi.
 * SOZLESME-NOTU (H-Ş2): ekstreTaksitlendir çekirdeğe `ekstreAyi` (taksitlendirilen ekstrenin kesim ayı) verir;
 *   çekirdek bu parametreyi tanımıyorsa ilk ekstreyi ay + 1 olarak açıkça verir (ilkEkstreElle false kalır).
 * SOZLESME-NOTU (H-Ş5, KayitFormu eki): taksit.ilkEkstre?: Ay ve tek çekimde form.ekstre?: Ay (KESİM ayı anahtarı;
 *   kart.ekstreSecenekleri'nden). Verilmişse dönüşümsüz kullanılır; başlamış taksitte de taksit.ilkEkstre geçerlidir.
 *   Eski taksit.ilkOdemeAyi yalnız geriye uyum içindir; ikisi birlikte gelirse yenisi kazanır.
 * SOZLESME-NOTU (H-Ş9/H-Ş10/H-Ş11):
 *   - ekstreOde 'tamami' ödeme anındaki kalanı odeme.tutarK'ya sabit yazar. Kalan çıkmış ödenmiş ekstreye yeni ödeme
 *     odeme.tutarK'ya eklenir (tür korunur). Borç yoksa GGHata('borcYok'), kalan yoksa 'zatenOdendi'.
 *   - ekstreOde / ekstreBankaEsitle / ekstreTaksitlendir önce kart.islemKapisi: 'ekstreKesilmedi' | 'taksitlendirmeGecti'.
 *   - Kart kaydı (tek çekim, taksit ve nakit avansın ilk ekstresi) seçilmediyse kart.yazilacakEkstre'ye yazılır.
 *     Elle seçilen ekstre kapalıysa GGHata('ekstreKapandi', {alan:'odeme'}) (sabitler.MESAJLAR'da henüz metni yok).
 *     ozet.ekstre = { kartId, ay, dogalAy, kaydirildi } döner; kaydırıldıysa mesajın sonuna "· Ocak ekstresine yazıldı".
 * SOZLESME-NOTU (DENETIM turu, H-Ş12/15/16/17):
 *   - kayitSil: sabit ekstreye (ödenmiş ya da bankayla eşitlenmiş) dokunan kart kaydı GGHata('sabitEkstredeSilinemez',
 *     {ek:{idler, mesaj}}); toplu silmede bir tanesi bile varsa hiçbiri silinmez.
 *   - taksitSil: kilitli içerik yoksa planın tamamı (yumuşak) silinir; varsa yalnız açık satırlar iptal edilir;
 *     açık satır da yoksa GGHata('planArsivlenmeli'). Yeni: taksitArsivle(ham, planId, ortam) → arsiv:true
 *     ('acikSatirVar', 'zatenArsivde'). Taksit öğesinde isteğe bağlı `arsiv: boolean`.
 *   - Ekstre.odeme = { tur, tarih (son parça), tutarK (toplam), parcalar: [{tarih, tutarK}] }; ekstreOdemeSil son parçayı
 *     kaldırır, ozet.odemeSilme = { kaldirilan, kalanParca }.
 *   - Tutar metinleri para.ayristir ile okunur (faizli aylık dahil).
 *   - taksitEkle ilk satırı kapalı ekstreye düşürmez (D1); ekstreTaksitlendir tutarı kalanı aşamaz ('taksitlendirmeFazla').
 *   - Yeni: kayitIade(ham, kayitId, {tutarK}, yeniId, ortam): eksi Duzeltme {tur:'iade'} (Duzeltme'ye isteğe bağlı `tur`).
 * Örnek veri: ekstre ve gerçekleşme öğeleri, bağlı oldukları kart / düzenli kalemin `ornek` işaretini alır.
 */
(function (kok, fabrika) {
  if (typeof module === 'object' && module.exports) {
    module.exports = fabrika(function (ad) {
      return ad === 'sema' || ad === 'ornek' ? require('./' + ad + '.js') : require('../core/' + ad + '.js');
    });
  } else {
    kok.GG = kok.GG || {};
    kok.GG.islemler = fabrika(function (ad) { return kok.GG[ad]; });
  }
}(typeof self !== 'undefined' ? self : this, function (modul) {
  'use strict';

  // Modüller ilk kullanımda alınır (tarayıcıda ornek.js bu dosyadan sonra yüklenir).
  function M(ad) {
    var m = modul(ad);
    if (!m) throw new Error('Modül yüklenmemiş: ' + ad);
    return m;
  }
  function GGHata(kod, sec) { var H = M('sabitler').GGHata; return new H(kod, sec); }
  function tl(k, sec) { return M('para').tl(k, sec); }

  // ================================================================ yardımcılar
  function hatalariAt(hatalar) {
    if (hatalar && hatalar.length) {
      var h = hatalar[0];
      throw GGHata(h.kod, { alan: h.alan, ek: { hatalar: hatalar, mesaj: h.mesaj } });
    }
  }

  function aktifOge(ham, id, tip) {
    var o = ham.ogeler.get(id);
    if (!o || o.silindi !== null || (tip && o.tip !== tip)) throw GGHata('yok', { ek: { id: id, tip: tip } });
    return o;
  }

  function yeniOge(tip, id, alanlar, ortam, ornek) {
    var o = { id: id, tip: tip, olusturma: ortam.simdi, guncelleme: ortam.simdi, silindi: null, ornek: !!ornek };
    return Object.assign(o, alanlar);
  }

  function degistir(o, alanlar, ortam) {
    return Object.assign({}, o, alanlar, { guncelleme: ortam.simdi });
  }

  function copeKoy(o, ortam) { return degistir(o, { silindi: ortam.simdi }, ortam); }

  function sonuc(yaz, mesaj, odak) {
    var ozet = { mesaj: mesaj || '' };
    if (odak) ozet.odak = odak;
    return { yaz: yaz, sil: [], ozet: ozet };
  }

  function degisiklikYok(mesaj, odak) { return sonuc([], mesaj, odak); }

  function uzunluk(s) { return Array.from(s).length; }

  function notTemizle(s, maks) {
    var n = String(s == null ? '' : s).trim();
    if (uzunluk(n) > (maks || 100)) throw GGHata('E11', { alan: 'not' });
    return n;
  }

  function adTemizle(s, maks, kod, alan) {
    var a = String(s == null ? '' : s).trim().replace(/\s+/g, ' ');
    if (!a) throw GGHata(kod, { alan: alan || 'ad' });
    if (uzunluk(a) > maks) throw GGHata('adUzun', { alan: alan || 'ad', ek: { maks: maks } });
    return a;
  }

  function ilkKarakterler(s, n) { return Array.from(s).slice(0, n).join(''); }

  function kurusDogrula(k, kod, alan) {
    var MAKS = M('sabitler').SINIR.MAKS_TUTAR_K;
    if (!Number.isSafeInteger(k) || k < 1) throw GGHata(kod || 'E14', { alan: alan || 'tutar' });
    if (k > MAKS) throw GGHata('E3', { alan: alan || 'tutar' });
    return k;
  }

  function etiketleriDenetle(d, idler) {
    var liste = Array.isArray(idler) ? idler : [];
    var var_ = {};
    d.etiketler.forEach(function (e) { var_[e.id] = true; });
    var temiz = [];
    liste.forEach(function (id) {
      if (!var_[id]) throw GGHata('etiketYok', { alan: 'etiket', ek: { id: id } });
      if (temiz.indexOf(id) < 0) temiz.push(id);
    });
    return temiz;
  }

  function kategoriAdi(d, id) {
    var k = M('sabitler').kategori(d, id);
    return k ? k.ad : '';
  }

  function aktifKategori(d, id, tur) {
    for (var i = 0; i < d.kategoriler.length; i++) {
      var k = d.kategoriler[i];
      if (k.id === id) {
        if (tur && k.tur !== tur) break;
        return k;
      }
    }
    throw GGHata('E4', { alan: 'kategori' });
  }

  function kartBul(d, id, yeniKayit) {
    for (var i = 0; i < d.kartlar.length; i++) {
      if (d.kartlar[i].id === id) {
        if (yeniKayit && d.kartlar[i].durum !== 'aktif') break;
        return d.kartlar[i];
      }
    }
    throw GGHata('E5', { alan: 'odeme' });
  }

  function ekstreOgesi(ham, kartId, ay) {
    var o = ham.ogeler.get('ekstre:' + kartId + ':' + ay);
    return o && o.silindi === null ? o : null;
  }

  function donemOdak(d, t, anahtar, ekran) {
    var odak = { ekran: ekran || 'buAy' };
    if (anahtar) odak.anahtar = anahtar;
    try {
      var donem = modul('donem');
      if (donem && t) odak.donem = donem.anahtar(t, d.ayarlar.ayBaslangicGunu || 1);
    } catch (e) { /* odak isteğe bağlıdır */ }
    return odak;
  }

  function toplamDuzeltme(k) {
    var t = 0;
    (k.duzeltmeler || []).forEach(function (z) { t += z.tutarK; });
    return t;
  }

  function kucuk(s) { return String(s).toLocaleLowerCase('tr'); }

  /**
   * H-Ş16 / O5: bütün tutar metinleri tek ayrıştırıcıdan (para.ayristir) geçer; doğrulama ve önizleme ile aynı sonuç.
   * Boş metin 0 döner (zorunluluk denetimi dogrula'dadır); okunamayan metin GGHata('gecersizTutar').
   */
  function tutarOku(metin, bosKod, alan) {
    var m = String(metin == null ? '' : metin);
    if (!m.trim()) {
      if (bosKod) throw GGHata(bosKod, { alan: alan || 'tutar' });
      return 0;
    }
    var r = M('para').ayristir(m);
    if (!r.tamam) throw GGHata(r.kod === 'cokBuyuk' ? 'E3' : 'gecersizTutar', { alan: alan || 'tutar', ek: { neden: r.kod } });
    return r.kurus;
  }

  /**
   * H-Ş19: "sabit" ekstrenin tek kaynağı çekirdektir (kart.sabitMi / sonSabitAy). Tam kural (ödemesiz kapanmış
   * ekstre dahil) için ekstre listesi olarak kart.ekstreHesaplari verilir; bu hesaplarda bankaTutariK ve taksitlendirme de var.
   */
  function sabitListe(d, kartId, bugun) {
    return M('kart').ekstreHesaplari(d, kartId, bugun);
  }
  function sabitEkstreMi(d, kartId, ay, bugun) {
    var K = M('kart');
    var hesap = null;
    sabitListe(d, kartId, bugun).forEach(function (h) { if (h.ay === ay) hesap = h; });
    if (hesap) return K.sabitMi(hesap);
    // İçeriği olmayan ekstrenin hesabı yoktur; o zaman Ekstre kaydının kendisine bakılır (ödeme/eşitleme/taksitlendirme).
    var oge = null;
    (d.ekstreler || []).forEach(function (e) { if (e.kartId === kartId && e.ay === ay) oge = e; });
    return K.sabitMi(oge);
  }
  var SABIT_SILME_METNI = 'Bu kayıt ödenmiş bir ekstrede. Bankadan iade geldiyse İade girin; tutar yanlışsa düzenleyin.';
  function mesajMetni(kod, yedekMetin) {
    var m = M('sabitler').MESAJLAR;
    return (m && m[kod]) || yedekMetin;
  }

  // ================================================================ ayarlar, bakiye
  var AYAR_DENETIM = {
    isim: function (v) { return typeof v === 'string' && uzunluk(v) <= 30; },
    yaziBoyu: function (v) { return ['normal', 'buyuk', 'cokBuyuk'].indexOf(v) >= 0; },
    tema: function (v) { return ['sistem', 'koyu', 'acik', 'yuksekKarsitlik'].indexOf(v) >= 0; },
    ayBaslangicGunu: function (v) { return Number.isInteger(v) && v >= 1 && v <= 28; },
    geriAlSuresi: function (v) { return [10, 20, 30].indexOf(v) >= 0; },
    sonYedekZamani: function (v) { return v === null || M('sema').isoMu(v); },
    sonYedekTarihi: function (v) { return v === null || M('sema').tarihMi(v); },
    tanitimBitti: function (v) { return v === true || v === false; },
    sonOdemeSekli: function (v) { return typeof v === 'string' && v.length > 0; },
    ipucuGosterildi: function (v) { return v === true || v === false; },
    kurulumTarihi: function (v) { return M('sema').tarihMi(v); }
  };

  function ayarDegistir(ham, alanlar, ortam) {
    var a = aktifOge(ham, 'ayarlar', 'ayarlar');
    var yeni = {};
    Object.keys(alanlar || {}).forEach(function (k) {
      if (!AYAR_DENETIM[k]) throw GGHata('gecersizAlan', { alan: k });
      var v = alanlar[k];
      if (k === 'isim' && typeof v === 'string') v = v.trim();
      if (!AYAR_DENETIM[k](v)) throw GGHata('gecersizDeger', { alan: k });
      yeni[k] = v;
    });
    return sonuc([degistir(a, yeni, ortam)], '');
  }

  function bakiyeDegistir(ham, girdi, ortam) {
    var b = aktifOge(ham, 'bakiye', 'bakiye');
    var yeni = {};
    var mesajlar = [];
    if (girdi && girdi.nakitK !== undefined) {
      if (!Number.isSafeInteger(girdi.nakitK) || girdi.nakitK < 0) throw GGHata('gecersizTutar', { alan: 'tutar' });
      yeni.nakitK = girdi.nakitK; yeni.nakitTarihi = ortam.bugun;
      mesajlar.push('Nakit tutarı ' + tl(girdi.nakitK) + ' olarak kaydedildi');
    }
    if (girdi && girdi.bankaK !== undefined) {
      if (!Number.isSafeInteger(girdi.bankaK) || girdi.bankaK < 0) throw GGHata('gecersizTutar', { alan: 'tutar' });
      yeni.bankaK = girdi.bankaK; yeni.bankaTarihi = ortam.bugun;
      mesajlar.push('Banka tutarı ' + tl(girdi.bankaK) + ' olarak kaydedildi');
    }
    if (!mesajlar.length) return degisiklikYok('');
    return sonuc([degistir(b, yeni, ortam)], mesajlar.length > 1 ? 'Değişiklik kaydedildi' : mesajlar[0],
      { ekran: 'birikim' });
  }

  // ================================================================ kayıt
  function kayitEkle(ham, form, yeniId, ortam) {
    if (!yeniId || typeof yeniId !== 'string') throw GGHata('idYok');
    if (ham.ogeler.has(yeniId)) return degisiklikYok('Kaydedildi');   // çift dokunuş (AKIS §1.5)
    var d = ham.aktif;
    var bugun = ortam.bugun;
    form = Object.assign({ mod: 'yeni', duzenleId: null, not: '', etiketIdleri: [], taksit: null, duzenli: null, kartId: null }, form);
    hatalariAt(M('dogrula').kayitFormu(form, d, bugun));
    var para = M('para');
    var tutarK = tutarOku(form.tutarMetni);
    var notMetni = notTemizle(form.not);
    var etiketler = etiketleriDenetle(d, form.etiketIdleri);

    if (form.duzenli) {
      var z = form.duzenli;
      // SOZLESME-NOTU (dosya başında): ad → hazır kalemin adı → kategori adı.
      var hazirId = form.hazirKalemId != null ? form.hazirKalemId : (z.hazirKalemId != null ? z.hazirKalemId : null);
      var hazir = null;
      (M('sabitler').HAZIR_KALEMLER || []).forEach(function (h) { if (h.id === hazirId && h.tur === form.tur) hazir = h; });
      var verilenAd = String(form.ad == null ? '' : form.ad).trim();
      var kalemAdi = verilenAd || (hazir ? hazir.ad : '') || kategoriAdi(d, form.kategoriId);
      return duzenliEkle(ham, {
        tur: form.tur, ad: ilkKarakterler(kalemAdi, 40), kategoriId: form.kategoriId,
        tutarK: (z.degisken && !tutarK) ? null : tutarK, degisken: !!z.degisken, siklik: z.siklik, gun: z.gun,
        baslangicAy: z.baslangicAy, bitisAy: z.bitisAy === undefined ? null : z.bitisAy, bitisAdet: z.bitisAdet,
        kredi: z.kredi || null, hazirKalemId: hazirId, not: notMetni, etiketIdleri: etiketler
      }, yeniId, ortam);
    }

    var tk = form.taksit;
    if (form.kartId && tk) {
      var n = (tk.sayi || 1) + (tk.kampanyaEk || 0);
      if (tk.nakitAvans || tk.baslamis || n > 1) {
        var kart0 = kartBul(d, form.kartId, true);
        var hedef0 = yazilacakYer(d, kart0, secilenEkstre(kart0, tk.ilkEkstre, tk.ilkOdemeAyi), bugun);
        var ilk0 = null;
        if (hedef0.elle) ilk0 = hedef0.ay;
        else if (!tk.baslamis) ilk0 = M('tarih').ayEkle(hedef0.ay, tk.ertelemeAy || 0);   // H-Ş11: erteleme bu aya eklenir
        var girdi = {
          id: yeniId, kartId: kart0.id, tur: tk.nakitAvans ? 'nakitAvans' : (tk.tur || 'alisveris'),
          // Plan adı: form.ad ("Ne aldınız?") → not → kategori adı; nakit avansta 'Nakit avans'.
          ad: tk.nakitAvans ? 'Nakit avans' : ilkKarakterler(String(form.ad == null ? '' : form.ad).trim().replace(/\s+/g, ' ') ||
            notMetni || kategoriAdi(d, form.kategoriId), 40),
          kategoriId: tk.nakitAvans ? 'kartBorcu' : form.kategoriId,
          islemTarihi: bugun,
          anaparaK: tk.baslamis ? null : tutarK,
          taksitSayisi: n, kampanyaEkTaksit: tk.kampanyaEk || 0, ertelemeAy: tk.ertelemeAy || 0,
          ilkEkstre: ilk0, ilkEkstreElle: hedef0.elle,
          faizli: !!tk.faizli && !tk.baslamis,
          aylikK: (tk.faizli && !tk.baslamis) ? tutarOku(tk.aylikMetni, 'E26', 'faiz') : null,
          toplamK: tk.toplamK == null ? null : tk.toplamK,
          elleTutarlar: tk.elleTutarlar || null, farkFaiz: !!tk.farkFaiz,
          baslamis: tk.baslamis ? { siradaki: tk.baslamis.siradaki, aylikK: tutarK, odemeAyi: tk.baslamis.odemeAyi } : null,
          not: notMetni, etiketIdleri: etiketler
        };
        var td = taksitEkle(ham, girdi, ortam);
        if (td.yaz.length && !tk.baslamis && hedef0.kaydirildi && td.ozet.ekstre && !td.ozet.ekstre.kaydirildi) {
          td.ozet.ekstre = { kartId: kart0.id, ay: td.yaz[0].ilkEkstre, dogalAy: hedef0.dogalAy, kaydirildi: true };
          td.ozet.mesaj += ' · ' + ekstreyeYazildi(kart0, td.yaz[0].ilkEkstre, bugun);
        }
        return td;
      }
    }

    var katAdi = kategoriAdi(d, form.kategoriId);
    if (form.kartId) {
      if (form.tur !== 'gider') throw GGHata('E5', { alan: 'odeme' });
      var kart = kartBul(d, form.kartId, true);
      var K = M('kart');
      var hedef = yazilacakYer(d, kart, secilenEkstre(kart, form.ekstre != null ? form.ekstre : (tk && tk.ilkEkstre), tk && tk.ilkOdemeAyi), bugun);
      var ekstre = hedef.ay;
      var ky = yeniOge('kayit', yeniId, {
        tur: 'gider', tutarK: tutarK, kategoriId: form.kategoriId, tarih: bugun, kartId: kart.id, ekstre: ekstre,
        ekstreElle: hedef.elle, duzeltmeler: [], not: notMetni, etiketIdleri: etiketler
      }, ortam, form.ornek);
      var r = sonuc([ky], tl(tutarK) + ' ' + kart.ad + ' kartına eklendi · ' +
        (hedef.kaydirildi ? ekstreyeYazildi(kart, ekstre, bugun) : K.ekstreAdi(kart, ekstre, bugun)),
        donemOdak(d, K.sonOdemeTarihi(kart, ekstre), 'e:' + kart.id + ':' + ekstre));
      r.ozet.ekstre = { kartId: kart.id, ay: ekstre, dogalAy: hedef.dogalAy, kaydirildi: hedef.kaydirildi };
      return r;
    }

    var kayit = yeniOge('kayit', yeniId, {
      tur: form.tur, tutarK: tutarK, kategoriId: form.kategoriId, tarih: form.tarih, kartId: null, ekstre: null,
      ekstreElle: false, duzeltmeler: [], not: notMetni, etiketIdleri: etiketler
    }, ortam, form.ornek);
    var mesaj = form.tur === 'gelir'
      ? 'Kaydedildi: ' + katAdi + ', ' + tl(tutarK, { isaret: 'hep' })
      : 'Kaydedildi: ' + katAdi + ', ' + tl(tutarK);
    return sonuc([kayit], mesaj, donemOdak(d, form.tarih, 'k:' + yeniId));
  }

  /**
   * H-Ş5: kullanıcının seçtiği ekstre, kesim ayı anahtarıyla (ilkEkstre / ekstre) gelir ve aynen kullanılır.
   * Eski ilkOdemeAyi yalnız geriye uyum içindir; ikisi birlikte gelirse kesim ayı kazanır. Seçim yoksa null.
   */
  function secilenEkstre(kart, kesimAyi, eskiOdemeAyi) {
    if (kesimAyi != null) {
      if (!M('sema').ayMi(kesimAyi)) throw GGHata('gecersizAy', { alan: 'taksit' });
      return kesimAyi;
    }
    if (eskiOdemeAyi != null) {
      if (!M('sema').ayMi(eskiOdemeAyi)) throw GGHata('gecersizAy', { alan: 'taksit' });
      return M('kart').ekstreOdemeAyindan(kart, eskiOdemeAyi);
    }
    return null;
  }

  /**
   * H-Ş11: kart kaydının yazılacağı ekstre. Elle seçildiyse açık olmalı (değilse GGHata('ekstreKapandi'));
   * seçilmediyse çekirdeğin yazilacakEkstre'si (doğal ekstre kapanmışsa ilk açık ekstre).
   * → { ay, dogalAy, kaydirildi, elle }
   */
  function yazilacakYer(d, kart, elleAy, bugun) {
    var K = M('kart');
    if (elleAy !== null) {
      var sec = K.ekstreSecenekleri(kart, elleAy, 1, bugun, sabitListe(d, kart.id, bugun))[0];
      if (sec && sec.acik === false) throw GGHata('ekstreKapandi', { alan: 'odeme', ek: { ay: elleAy } });
      return { ay: elleAy, dogalAy: elleAy, kaydirildi: false, elle: true };
    }
    var y = K.yazilacakEkstre(kart, sabitListe(d, kart.id, bugun), bugun, bugun);
    return { ay: y.ay, dogalAy: y.dogalAy, kaydirildi: !!y.kaydirildi, elle: false };
  }

  /** "Ocak ekstresine yazıldı" (ad tarihliyse "1 Mart'ta ödenecek ekstreye yazıldı"). */
  function ekstreyeYazildi(kart, ay, bugun) {
    var ad = M('kart').ekstreAdi(kart, ay, bugun);
    return (/ekstresi$/.test(ad) ? ad + 'ne' : ad + 'ye') + ' yazıldı';
  }

  function kayitDuzenle(ham, id, form, ortam) {
    var k = aktifOge(ham, id, 'kayit');
    var d = ham.aktif;
    var bugun = ortam.bugun;
    var f = Object.assign({ not: '', etiketIdleri: [] }, form, {
      mod: 'duzenle', duzenleId: id, tur: k.tur, kartId: k.kartId,
      tarih: k.kartId ? k.tarih : (form && form.tarih), taksit: null, duzenli: null
    });
    hatalariAt(M('dogrula').kayitFormu(f, d, bugun));
    var yeniTutar = tutarOku(f.tutarMetni);
    var alanlar = {
      kategoriId: f.kategoriId,
      not: notTemizle(f.not),
      etiketIdleri: etiketleriDenetle(d, f.etiketIdleri)
    };
    if (!k.kartId) alanlar.tarih = f.tarih;
    var mesaj = 'Değişiklik kaydedildi';
    var etkin = k.tutarK + toplamDuzeltme(k);
    if (yeniTutar !== etkin) {
      // H-Ş19 (Y1, Y5): sabit ekstre (ödenmiş, eşitlenmiş, taksitlendirilmiş, ödemesiz kapanmış) değişmez; fark "Düzeltme".
      var duzeltmeYolu = k.kartId && (sabitEkstreMi(d, k.kartId, k.ekstre, bugun) || (k.duzeltmeler || []).length > 0);
      if (duzeltmeYolu) {
        // AKIS §3.6, H-42: ödenmiş ekstre değişmez; fark sonraki ekstreye "Düzeltme".
        var kart = kartBul(d, k.kartId, false);
        var T = M('tarih');
        var hedefAy = T.enBuyuk(M('kart').yazilacakEkstre(kart, sabitListe(d, kart.id, bugun), bugun, bugun).ay, T.ayEkle(k.ekstre, 1));
        alanlar.duzeltmeler = (k.duzeltmeler || []).concat([{
          id: ortam.yeniId('dl'), ekstre: hedefAy, tutarK: yeniTutar - etkin, tarih: bugun
        }]);
        mesaj = 'Fark sonraki ekstreye "Düzeltme" olarak yazıldı';
      } else {
        alanlar.tutarK = yeniTutar;
      }
    }
    var tarihOdak = k.kartId ? null : (alanlar.tarih || k.tarih);
    return sonuc([degistir(k, alanlar, ortam)], mesaj, donemOdak(d, tarihOdak, 'k:' + id));
  }

  function kayitSil(ham, idler, ortam) {
    var liste = Array.isArray(idler) ? idler : [idler];
    if (!liste.length) throw GGHata('secimYok');
    var d = ham.aktif;
    var yaz = [];
    var gorulen = {};
    liste.forEach(function (id) {
      if (gorulen[id]) return;
      gorulen[id] = true;
      yaz.push(copeKoy(aktifOge(ham, id, 'kayit'), ortam));
    });
    // H-Ş12: sabit ekstreye (kendisi ya da düzeltme/iade satırı) dokunan kart kaydı silinemez; toplu silmede de.
    var engelli = yaz.filter(function (k) {
      if (!k.kartId) return false;
      return !M('kart').silmeEtkisi(d, { tur: 'kayit', id: k.id }, ortam.bugun).silinebilir;
    }).map(function (k) { return k.id; });
    if (engelli.length) {
      throw GGHata('sabitEkstredeSilinemez', { alan: 'odeme',
        ek: { idler: engelli, mesaj: mesajMetni('sabitEkstredeSilinemez', SABIT_SILME_METNI) } });
    }
    var mesaj;
    if (yaz.length === 1) {
      var k = yaz[0];
      mesaj = 'Silindi: ' + kategoriAdi(d, k.kategoriId) + ', ' + tl(k.tutarK + toplamDuzeltme(k));
    } else {
      mesaj = yaz.length + ' kayıt silindi';
    }
    return sonuc(yaz, mesaj, yaz.length === 1 && !yaz[0].kartId ? donemOdak(d, yaz[0].tarih, 'k:' + yaz[0].id) : null);
  }

  /**
   * Tek çekim kart kaydına iade (şef isteği, H-Ş12 ile): iade, iade gününün açık ekstresine (kart.yazilacakEkstre)
   * eksi bir Duzeltme satırı { id, ekstre, tutarK < 0, tarih, tur: 'iade' } olarak yazılır; kategori kaydın kategorisidir.
   * Σ iade ≤ kaydın etkin tutarı (aşarsa E13). yeniId çift dokunuşa karşı düzeltme kimliğidir.
   */
  function kayitIade(ham, kayitId, girdi, yeniId, ortam) {
    var k = aktifOge(ham, kayitId, 'kayit');
    if (!k.kartId || k.tur !== 'gider') throw GGHata('kartKaydiDegil');
    if (!yeniId) throw GGHata('idYok');
    if ((k.duzeltmeler || []).some(function (z) { return z.id === yeniId; })) return degisiklikYok('Kaydedildi');
    var d = ham.aktif;
    var kart = kartBul(d, k.kartId, false);
    var iadeK = kurusDogrula(girdi && girdi.tutarK, 'E14');
    var etkin = M('kart').iadeSiniriK(k);   // çekirdekle aynı sınır (tutar + düzeltmeler + önceki iadeler)
    if (iadeK > etkin) throw GGHata('E13', { alan: 'tutar', ek: { sinirK: etkin, sinir: tl(etkin, { kurusHep: true }) } });
    var y = M('kart').yazilacakEkstre(kart, sabitListe(d, kart.id, ortam.bugun), ortam.bugun, ortam.bugun);
    var duz = { id: yeniId, ekstre: y.ay, tutarK: -iadeK, tarih: ortam.bugun, tur: 'iade' };
    var yeni = degistir(k, { duzeltmeler: (k.duzeltmeler || []).concat([duz]) }, ortam);
    var r = sonuc([yeni], 'İade: ' + kategoriAdi(d, k.kategoriId) + ', ' + tl(iadeK) + ' · ' + ekstreyeYazildi(kart, y.ay, ortam.bugun),
      donemOdak(d, M('kart').sonOdemeTarihi(kart, y.ay), 'e:' + kart.id + ':' + y.ay));
    r.ozet.ekstre = { kartId: kart.id, ay: y.ay, dogalAy: y.dogalAy, kaydirildi: !!y.kaydirildi };
    return r;
  }

  function planliyiTamamla(ham, kayitId, ortam) {
    var k = aktifOge(ham, kayitId, 'kayit');
    if (k.kartId || !(k.tarih > ortam.bugun)) throw GGHata('planliDegil');
    var ad = kategoriAdi(ham.aktif, k.kategoriId);
    var mesaj = (k.tur === 'gelir' ? 'Geldi: ' : 'Ödendi: ') + ad + ', ' + tl(k.tutarK);
    return sonuc([degistir(k, { tarih: ortam.bugun }, ortam)], mesaj, donemOdak(ham.aktif, ortam.bugun, 'k:' + k.id));
  }

  // ================================================================ taksit
  function taksitEkle(ham, girdi, ortam) {
    if (!girdi || !girdi.id) throw GGHata('idYok');
    if (ham.ogeler.has(girdi.id)) return degisiklikYok('Kaydedildi');
    var d = ham.aktif;
    var kart = kartBul(d, girdi.kartId, true);
    var g = Object.assign({ not: '', etiketIdleri: [], kampanyaEkTaksit: 0, ertelemeAy: 0, ilkEkstre: null,
      faizli: false, aylikK: null, toplamK: null, elleTutarlar: null, farkFaiz: false, baslamis: null }, girdi);
    g.not = notTemizle(g.not);
    g.etiketIdleri = etiketleriDenetle(d, g.etiketIdleri);
    if (g.kategoriId !== 'kartBorcu') aktifKategori(d, g.kategoriId, 'gider');
    var T = M('taksit');
    var plan = Object.assign({}, T.planUret(g, kart, ortam));
    var hesaplandi = girdi.ilkEkstreElle === false || g.ilkEkstre == null;
    if (girdi.ilkEkstreElle === false && g.ilkEkstre != null) plan.ilkEkstreElle = false;   // hesaplanmış ilk ekstre (H-Ş11)
    // H-Ş17 D1: ilk satır kapanmış (sabit) bir ekstreye düşüyorsa: elle seçildiyse hata, hesaplandıysa ilk açık ekstreye kaydır.
    var kayma = null;
    var dogalIlk = plan.ilkEkstre;
    if (g.tur !== 'ekstreTaksit') {
      var Kx = M('kart');
      var eksListe = sabitListe(d, kart.id, ortam.bugun);
      var acikMi = function (ay) { var x = Kx.ekstreSecenekleri(kart, ay, 1, ortam.bugun, eksListe)[0]; return !x || x.acik !== false; };
      if (!acikMi(plan.ilkEkstre)) {
        if (!hesaplandi) throw GGHata('ekstreKapandi', { alan: 'odeme', ek: { ay: plan.ilkEkstre } });
        var ayK = plan.ilkEkstre;
        for (var i = 0; i < 240 && !acikMi(ayK); i++) ayK = M('tarih').ayEkle(ayK, 1);
        plan = Object.assign({}, T.planUret(Object.assign({}, g, { ilkEkstre: ayK }), kart, ortam), { ilkEkstreElle: false });
        kayma = ayK;
      }
    }
    plan.ornek = !!g.ornek;
    if (!plan.olusturma) plan.olusturma = ortam.simdi;
    if (!plan.guncelleme) plan.guncelleme = ortam.simdi;
    if (plan.silindi === undefined) plan.silindi = null;
    var ana = '';
    try {
      var o = T.onizleme(g, kart, ortam);
      if (o && typeof o.ana === 'string') ana = o.ana;
    } catch (e) { /* önizleme yalnız mesaj içindir */ }
    if (!ana) ana = plan.taksitSayisi + ' taksit';
    var r = sonuc([plan], kart.ad + ': ' + ana, { ekran: 'kartlar', anahtar: plan.id });
    if (g.tur !== 'ekstreTaksit') {
      r.ozet.ekstre = { kartId: kart.id, ay: plan.ilkEkstre, dogalAy: dogalIlk, kaydirildi: kayma !== null };
      if (kayma !== null) r.ozet.mesaj += ' · ' + ekstreyeYazildi(kart, plan.ilkEkstre, ortam.bugun);
    }
    return r;
  }

  function acikTutarlar(plan, kart, bugun, ekstreler) {
    return M('taksit').acikSatirlar(plan, kart, bugun, ekstreler).map(function (s) { return s.tutarK; });
  }

  function taksitIslem(ham, planId, islem, ortam) {
    var plan = aktifOge(ham, planId, 'taksit');
    var d = ham.aktif;
    var kart = kartBul(d, plan.kartId, false);
    var bugun = ortam.bugun;
    if (!islem || typeof islem.tur !== 'string') throw GGHata('islemYok');
    var dogrula = M('dogrula');
    // H-Ş20: bankadaki borçtan doğan planlarda (ekstre taksitlendirme, nakit avans) iade ve "ödenmemişleri sil" yoktur.
    // Çekirdek H-Ş20 genişletmesi: bu planlarda erken kapama dışında hiçbir işlem yoktur.
    if ((plan.tur === 'ekstreTaksit' || plan.tur === 'nakitAvans') && islem.tur !== 'erkenKapat') {
      throw GGHata('islemBuPlandaYok', { alan: 'taksit', ek: { mesaj: mesajMetni('islemBuPlandaYok', 'Bu işlem bu taksitte yapılamaz.') } });
    }
    var eks = sabitListe(d, kart.id, bugun);   // H-Ş13/H-Ş19: sabit ekstreler ve öncesi kilitli
    if (typeof dogrula.taksitIslemi === 'function') hatalariAt(dogrula.taksitIslemi(islem, plan, kart, bugun, eks));
    var T = M('taksit');
    var p = { tarih: bugun, ekstreler: eks };
    var yeni, mesaj;
    var ad = plan.ad;
    switch (islem.tur) {
      case 'tamIade':
        yeni = T.tamIade(plan, kart, { tarih: bugun, taksitTaksit: !!islem.taksitTaksit, ekstreler: eks }, ortam);
        mesaj = ad + ' iade edildi';
        break;
      case 'kismiIade':
        yeni = T.kismiIade(plan, kart, { tarih: bugun, iadeK: islem.iadeK, ekstreler: eks }, ortam);
        var kalanlar = acikTutarlar(yeni, kart, bugun, eks);
        // H-Ş3: açıklar iptal olunca plan 'iade' olmayabilir (kısmi iadeli tamamlandı); mesaj açık satıra bakar.
        if (yeni.durum === 'iade' || !kalanlar.length) {
          mesaj = ad + ': açık taksitler silindi';
        } else {
          mesaj = ad + ': kalan ' + T.bolumMetni(kalanlar);
        }
        break;
      case 'erkenKapat': {
        yeni = T.erkenKapat(plan, kart, { tarih: bugun, kapamaK: islem.kapamaK, ekstreler: eks }, ortam);
        var K = M('kart');
        var sonEk = (yeni.ekKalemler || [])[(yeni.ekKalemler || []).length - 1];
        var ay = sonEk ? sonEk.ekstre : K.yazilacakEkstre(kart, eks, bugun, bugun).ay;
        mesaj = ad + ': ' + tl(islem.kapamaK) + ' ' + M('tarih').ayAdi(K.odemeAyi(kart, ay), bugun) + ' ekstresine yazıldı';
        break;
      }
      case 'sayiDegistir': {
        yeni = T.sayiDegistir(plan, kart, { tarih: bugun, yeniSayi: islem.yeniSayi,
          yeniAylikK: islem.yeniAylikK == null ? null : islem.yeniAylikK, ekstreler: eks }, ortam);
        var acik = acikTutarlar(yeni, kart, bugun, eks);
        mesaj = ad + ': ' + islem.yeniSayi + ' taksit' + (acik.length ? ', kalan ' + T.bolumMetni(acik) : '');
        break;
      }
      case 'ertele':
        yeni = T.ertele(plan, kart, { tarih: bugun, ayAdet: islem.ayAdet, ekstreler: eks }, ortam);
        mesaj = ad + ': kalan taksitler ' + islem.ayAdet + ' ay ileri alındı';
        break;
      case 'satirDuzelt':
        yeni = T.satirDuzelt(plan, kart, { tarih: bugun, sira: islem.sira, tutarK: islem.tutarK, farkFaiz: !!islem.farkFaiz, ekstreler: eks }, ortam);
        mesaj = 'Taksit düzeltildi';
        break;
      case 'odenmemisleriSil':
        yeni = T.odenmemisleriSil(plan, kart, p, ortam);
        mesaj = taksitAdi(ad, 'ödenmemiş taksitleri') + ' silindi';
        break;
      default:
        throw GGHata('islemYok', { ek: { tur: islem.tur } });
    }
    var cikti = Object.assign({}, yeni, { id: plan.id, tip: 'taksit', olusturma: plan.olusturma, silindi: null, ornek: plan.ornek });
    return sonuc([cikti], mesaj, { ekran: 'kartlar', anahtar: plan.id });
  }

  function taksitDuzenle(ham, planId, girdi, ortam) {
    var plan = aktifOge(ham, planId, 'taksit');
    var d = ham.aktif;
    var alanlar = {};
    girdi = girdi || {};
    if (girdi.ad !== undefined) alanlar.ad = adTemizle(girdi.ad, 100, 'adYok');
    if (girdi.kategoriId !== undefined && girdi.kategoriId !== plan.kategoriId) {
      if (plan.kategoriId === 'kartBorcu') throw GGHata('kategoriDegismez', { alan: 'kategori' });
      aktifKategori(d, girdi.kategoriId, 'gider');
      alanlar.kategoriId = girdi.kategoriId;
    }
    if (girdi.not !== undefined) alanlar.not = notTemizle(girdi.not);
    if (girdi.etiketIdleri !== undefined) alanlar.etiketIdleri = etiketleriDenetle(d, girdi.etiketIdleri);
    return sonuc([degistir(plan, alanlar, ortam)], 'Değişiklik kaydedildi', { ekran: 'kartlar', anahtar: plan.id });
  }

  /** "Buzdolabı taksitleri"; ad zaten "taksit/taksiti" ile bitiyorsa ek konmaz ("Ocak ekstresi taksiti"). */
  function taksitAdi(ad, ek) {
    return /taksit(i|leri)?$/i.test(String(ad).trim()) ? ad : ad + ' ' + ek;
  }

  function planBagiCoz(ham, planId, ortam) {
    var yaz = [];
    ham.ogeler.forEach(function (o) {
      if (o.tip === 'ekstre' && o.silindi === null && o.taksitlendirme && o.taksitlendirme.planId === planId) {
        yaz.push(degistir(o, { taksitlendirme: null }, ortam));
      }
    });
    return yaz;
  }

  /**
   * H-Ş12/H-Ş13: plan silme kuralı çekirdekteki kart.silmeEtkisi'nden okunur (arayüz diyaloğu da onu gösterir):
   * açık satır yoksa 'planArsivlenmeli'; varsa yalnız açık satırlar iptal edilir. Kilitli satırı ve ek kalemi hiç
   * olmayan alışveriş planı (ekstre taksitlendirme hariç) tümden yumuşak silinir; para etkisi aynıdır.
   */
  function planSilmeBilgisi(ham, plan, bugun) {
    var etki = M('kart').silmeEtkisi(ham.aktif, { tur: 'plan', id: plan.id }, bugun);
    var kart = kartBul(ham.aktif, plan.kartId, false);
    var acik = M('taksit').acikSatirlar(plan, kart, bugun, sabitListe(ham.aktif, kart.id, bugun));
    var kilitli = plan.satirlar.filter(function (x) { return !x.iptal; }).length - acik.length;
    var tumden = etki.silinebilir && kilitli === 0 && !(plan.ekKalemler || []).length && plan.tur !== 'ekstreTaksit';
    return { etki: etki, acik: acik, tumden: tumden };
  }

  function taksitSil(ham, planId, ortam) {
    var plan = aktifOge(ham, planId, 'taksit');
    var b = planSilmeBilgisi(ham, plan, ortam.bugun);
    if (plan.tur === 'ekstreTaksit') {
      // H-Ş18 (kart.silmeEtkisi): kilitli satır yoksa silme taksitlendirmeyi geri alır: plan silinir ve kaynak ekstrenin
      // taksitlendirme bağı aynı atomik değişiklikte null olur (borç kaynak ekstreye döner); varsa 'taksitlendirmeBasladi'.
      if (!b.etki.silinebilir) {
        throw GGHata(b.etki.neden || 'taksitlendirmeBasladi', { ek: { mesaj: b.etki.mesaj || mesajMetni('taksitlendirmeBasladi',
          "Bu taksitlendirme başladı, silinemez. Bankayla kapattıysanız Erken kapat'ı seçin.") } });
      }
      var yazE = [copeKoy(plan, ortam)];
      var kaynak = b.etki.kaynakAy ? ekstreOgesi(ham, plan.kartId, b.etki.kaynakAy) : null;
      if (kaynak && kaynak.taksitlendirme && kaynak.taksitlendirme.planId === plan.id) yazE.push(degistir(kaynak, { taksitlendirme: null }, ortam));
      planBagiCoz(ham, planId, ortam).forEach(function (x) { if (!yazE.some(function (y) { return y.id === x.id; })) yazE.push(x); });
      var kaynakAdi = b.etki.kaynakAy ? M('kart').ekstreAdi(kartBul(ham.aktif, plan.kartId, false), b.etki.kaynakAy, ortam.bugun) : plan.ad;
      var rE = sonuc(yazE, 'Taksitlendirme geri alındı: ' + kaynakAdi + ' yeniden ödenecek', { ekran: 'kartlar', anahtar: plan.kartId });
      rE.ozet.silmeEtkisi = { borcDegisimK: b.etki.borcDegisimK, limitDegisimK: b.etki.limitDegisimK,
        acikSatirSayisi: b.acik.length, acikSatirToplamK: b.acik.reduce(function (t, x) { return t + x.tutarK; }, 0),
        taksitlendirmeGeriAlindi: true, kaynakAy: b.etki.kaynakAy || null };
      return rE;
    }
    if (plan.tur === 'nakitAvans') {
      // H-Ş20: nakit avans bankadaki borçtur; açık satırları silinip borç düşürülemez. Yalnız hiç başlamamışsa tümden silinir.
      // Başlamışsa çekirdek 'nakitAvansBasladi' döner.
      if (!b.etki.silinebilir) throw GGHata(b.etki.neden, { ek: { mesaj: b.etki.mesaj } });
      if (!b.tumden) {
        // Çekirdek MESAJLAR'daki kod kullanılır (H-Ş20: bu planda "ödenmemişleri sil" yoktur).
        throw GGHata('islemBuPlandaYok', { alan: 'taksit', ek: { mesaj: mesajMetni('islemBuPlandaYok', 'Bu işlem bu taksitte yapılamaz.') } });
      }
    }
    if (!b.etki.silinebilir) {
      // 'planArsivlenmeli' (arsivOnerilir) ya da 'planBekliyor' (açık satır yok ama ödemesi süren tutar var)
      throw GGHata(b.etki.neden || 'planArsivlenmeli', { ek: { mesaj: b.etki.mesaj ||
        mesajMetni(b.etki.neden, 'Bu taksitin ödenmemiş satırı kalmadı. Listeden kaldırabilirsiniz.'), arsivOnerilir: !!b.etki.arsivOnerilir } });
    }
    var r;
    if (b.tumden) {
      r = sonuc([copeKoy(plan, ortam)].concat(planBagiCoz(ham, planId, ortam)), taksitAdi(plan.ad, 'taksitleri') + ' silindi', { ekran: 'kartlar', anahtar: plan.kartId });
    } else {
      var acikSira = {};
      b.acik.forEach(function (x) { acikSira[x.sira] = true; });
      var satirlar = plan.satirlar.map(function (x) { return acikSira[x.sira] && !x.iptal ? Object.assign({}, x, { iptal: true }) : x; });
      var hareket = { id: ortam.yeniId('hr'), tur: 'odenmemislerSilindi', tarih: ortam.bugun, tutarK: null, indirimK: null,
        aciklama: b.acik.length + ' taksit silindi' };
      var yeni = degistir(plan, {
        satirlar: satirlar, durum: plan.durum === 'devam' ? 'durduruldu' : plan.durum,
        hareketler: (plan.hareketler || []).concat([hareket])
      }, ortam);
      r = sonuc([yeni], plan.ad + ': ödenmemiş taksitler silindi', { ekran: 'kartlar', anahtar: plan.id });
    }
    // Gerçek etki (kart.kullanim önce/sonra): arayüz toast'ta ve diyalogda aynı sayıyı görsün.
    var K = M('kart');
    var once = K.kullanim(ham.aktif, plan.kartId, ortam.bugun);
    var sonra = K.kullanim(M('sema').uygula(ham, { yaz: r.yaz, sil: [] }).aktif, plan.kartId, ortam.bugun);
    r.ozet.silmeEtkisi = { borcDegisimK: sonra.kullanilanK - once.kullanilanK, limitDegisimK: sonra.kalanLimitK - once.kalanLimitK,
      acikSatirSayisi: b.acik.length, acikSatirToplamK: b.acik.reduce(function (t, x) { return t + x.tutarK; }, 0) };
    return r;
  }

  /** H-Ş12: açık satırı kalmamış planı listeden kaldırır (arsiv:true); para etkisi sürer, geri alınabilir. */
  function taksitArsivle(ham, planId, ortam) {
    var plan = aktifOge(ham, planId, 'taksit');
    if (plan.arsiv === true) throw GGHata('zatenArsivde');
    var etki = planSilmeBilgisi(ham, plan, ortam.bugun).etki;
    if (etki.neden === 'planBekliyor') throw GGHata('planBekliyor', { ek: { mesaj: etki.mesaj } });
    if (etki.neden !== 'planArsivlenmeli' || etki.arsivOnerilir !== true) throw GGHata('acikSatirVar');
    return sonuc([degistir(plan, { arsiv: true }, ortam)], 'Taksit listeden kaldırıldı', { ekran: 'kartlar', anahtar: plan.kartId });
  }

  // ================================================================ ekstre
  function ekstreAdiKart(kart, ay, bugun) {
    void ay; void bugun;
    return kart.ad + ' kart ekstresi';
  }

  function ekstreTemel(ham, kart, ay, ortam) {
    var var_ = ham.ogeler.get('ekstre:' + kart.id + ':' + ay);
    if (var_ && var_.silindi === null) return var_;
    if (var_) {
      // Çöpteki ekstre öğesi yeniden canlanır (kimlik sabit). Eski içerik sıfırlanır.
      return Object.assign({}, var_, { silindi: null, olusturma: ortam.simdi, odeme: null, bankaTutariK: null, taksitlendirme: null });
    }
    return yeniOge('ekstre', 'ekstre:' + kart.id + ':' + ay,
      { kartId: kart.id, ay: ay, odeme: null, bankaTutariK: null, taksitlendirme: null }, ortam, kart.ornek);
  }

  /** H-Ş10: çekirdeğin tarih kapısı (ekstreKesilmedi / taksitlendirmeGecti). */
  function kapidanGec(kart, ay, bugun, islem) {
    if (!M('sema').ayMi(ay)) throw GGHata('gecersizAy');
    var k = M('kart').islemKapisi(kart, ay, bugun, islem);
    if (k) throw GGHata(k.kod, { alan: k.alan || 'tarih', ek: { mesaj: k.mesaj } });
  }

  /**
   * H-Ş9: "Tamamı" ödemesi ödeme anındaki kalanı odeme.tutarK'ya SABİT yazar. Ödemeden sonra ekstreye tutar
   * düşüp "Kalan" çıkarsa yeni ödeme kabul edilir: ödenen tutar odeme.tutarK'ya eklenir, tür korunur.
   */
  function ekstreOde(ham, kartId, ay, odeme, ortam) {
    var d = ham.aktif;
    var kart = kartBul(d, kartId, false);
    var bugun = ortam.bugun;
    kapidanGec(kart, ay, bugun, 'odeme');
    if (!odeme || (odeme.tur !== 'tamami' && odeme.tur !== 'kismi')) throw GGHata('odemeTuruYok');
    var e = ekstreTemel(ham, kart, ay, ortam);
    var h = M('kart').ekstreHesabi(d, kartId, ay, bugun);
    var kalanK = h && !h.kapandi ? Math.max(0, h.kalanK) : 0;
    var odenen = odeme.tur === 'tamami' ? kalanK : kurusDogrula(odeme.tutarK, 'E14');
    if (odenen < 1) throw GGHata(e.odeme ? 'zatenOdendi' : 'borcYok');
    // H-Ş15: devir hedefi ödeme anında sabitlenir (kesim günü sonradan değişse de kaymasın).
    var devirAyi = M('kart').yazilacakEkstre(kart, sabitListe(d, kart.id, bugun), bugun, bugun).ay;
    var yeniOdeme;
    if (e.odeme) {
      // Ödenmiş ama sonradan kalan çıkmış ekstre (H-Ş9): ek ödeme. Kalan yoksa zaten ödenmiş.
      if (!h || h.kapandi || kalanK < 1) throw GGHata('zatenOdendi');
      var parcalar = odemeParcalari(e.odeme, h);
      parcalar.push({ tarih: bugun, tutarK: odenen, devirAyi: devirAyi });
      yeniOdeme = parcaliOdeme(e.odeme.tur, parcalar);
    } else {
      yeniOdeme = parcaliOdeme(odeme.tur, [{ tarih: bugun, tutarK: odenen, devirAyi: devirAyi }]);
    }
    var yeni = degistir(e, { odeme: yeniOdeme }, ortam);
    return sonuc([yeni], 'Ödendi: ' + ekstreAdiKart(kart, ay, bugun) + ', ' + tl(odenen),
      donemOdak(d, M('kart').sonOdemeTarihi(kart, ay), 'e:' + kart.id + ':' + ay));
  }

  /** H-Ş15: ödemenin parçaları; parçası olmayan eski ödeme tek parça sayılır. */
  function odemeParcalari(od, h) {
    if (Array.isArray(od.parcalar) && od.parcalar.length) {
      return od.parcalar.map(function (p) { var x = { tarih: p.tarih, tutarK: p.tutarK }; if (p.devirAyi) x.devirAyi = p.devirAyi; return x; });
    }
    var t = od.tutarK != null ? od.tutarK : Math.max(0, (h && h.odenenK) || 0);
    return t > 0 ? [{ tarih: od.tarih, tutarK: t }] : [];
  }
  /** odeme = { tur, tarih (son parça), tutarK (toplam), parcalar } */
  function parcaliOdeme(tur, parcalar) {
    var t = 0;
    parcalar.forEach(function (p) { t += p.tutarK; });
    return { tur: tur, tarih: parcalar[parcalar.length - 1].tarih, tutarK: t, parcalar: parcalar };
  }

  /** "Ödenmedi yap": son ödeme parçasını kaldırır (H-Ş15); tek parça kaldıysa ödeme tamamen kalkar. */
  function ekstreOdemeSil(ham, kartId, ay, ortam) {
    var d = ham.aktif;
    var kart = kartBul(d, kartId, false);
    var e = ekstreOgesi(ham, kartId, ay);
    if (!e || !e.odeme) throw GGHata('odemeYok');
    var parcalar = odemeParcalari(e.odeme, null);
    var odak = donemOdak(d, M('kart').sonOdemeTarihi(kart, ay), 'e:' + kart.id + ':' + ay);
    if (parcalar.length > 1) {
      var son = parcalar.pop();
      var r = sonuc([degistir(e, { odeme: parcaliOdeme(e.odeme.tur, parcalar) }, ortam)],
        'Son ödeme kaldırıldı: ' + ekstreAdiKart(kart, ay, ortam.bugun) + ', ' + tl(son.tutarK), odak);
      r.ozet.odemeSilme = { kaldirilan: son, kalanParca: parcalar.length };
      return r;
    }
    var r2 = sonuc([degistir(e, { odeme: null }, ortam)], 'Ödeme kaldırıldı: ' + ekstreAdiKart(kart, ay, ortam.bugun), odak);
    r2.ozet.odemeSilme = { kaldirilan: parcalar[0] || null, kalanParca: 0 };
    return r2;
  }

  function ekstreBankaEsitle(ham, kartId, ay, bankaTutariK, ortam) {
    var d = ham.aktif;
    var kart = kartBul(d, kartId, false);
    kapidanGec(kart, ay, ortam.bugun, 'esitleme');
    if (bankaTutariK !== null && !Number.isSafeInteger(bankaTutariK)) throw GGHata('gecersizTutar', { alan: 'tutar' });
    var e = ekstreTemel(ham, kart, ay, ortam);
    return sonuc([degistir(e, { bankaTutariK: bankaTutariK }, ortam)], 'Ekstre bankadaki tutarla eşitlendi',
      { ekran: 'kartlar', anahtar: kart.id });
  }

  function ekstreTaksitlendir(ham, kartId, ay, girdi, planId, ortam) {
    if (!planId) throw GGHata('idYok');
    if (ham.ogeler.has(planId)) return degisiklikYok('Kaydedildi');
    var d = ham.aktif;
    var kart = kartBul(d, kartId, false);
    var bugun = ortam.bugun;
    kapidanGec(kart, ay, bugun, 'taksitlendirme');
    var e = ekstreTemel(ham, kart, ay, ortam);
    if (e.taksitlendirme) throw GGHata('zatenTaksitli');
    if (e.odeme) throw GGHata('zatenOdendi');
    girdi = girdi || {};
    var tutarK = kurusDogrula(girdi.tutarK, 'E14');
    // H-Ş17 D2 + H-Ş10: tarih kapısı ve 1 ≤ tutar ≤ ekstrenin kalanı (çekirdek denetimi).
    var hD = M('kart').taksitlendirmeDenetle(d, kartId, ay, tutarK, bugun);
    if (hD) throw GGHata(hD.kod, { alan: hD.alan || 'tutar', ek: { mesaj: hD.mesaj } });
    var n = girdi.taksitSayisi;
    var aylik = girdi.aylikK == null ? null : kurusDogrula(girdi.aylikK, 'E26', 'faiz');
    var T = M('taksit');
    var g = {
      id: planId, kartId: kart.id, tur: 'ekstreTaksit',
      ad: M('tarih').ayAdi(M('kart').odemeAyi(kart, ay), bugun) + ' ekstresi taksiti',
      kategoriId: 'kartBorcu', islemTarihi: bugun, anaparaK: tutarK, taksitSayisi: n, kampanyaEkTaksit: 0,
      ertelemeAy: 0, ilkEkstre: null, faizli: aylik !== null, aylikK: aylik, toplamK: null,
      elleTutarlar: null, farkFaiz: false, baslamis: null, not: '', etiketIdleri: [], ornek: kart.ornek,
      ekstreAyi: ay   // H-Ş2: taksitlendirilen ekstrenin kesim ayı; ilk taksit ay + 1 ekstresine düşer
    };
    var plan = Object.assign({}, T.planUret(g, kart, ortam));
    var beklenenIlk = M('tarih').ayEkle(ay, 1);
    if (plan.ilkEkstre !== beklenenIlk) {
      // Çekirdek ekstreAyi parametresini henüz tanımıyorsa ilk ekstre açıkça verilir (H-Ş2 güvencesi).
      plan = Object.assign({}, T.planUret(Object.assign({}, g, { ilkEkstre: beklenenIlk }), kart, ortam), { ilkEkstreElle: false });
    }
    if (plan.satirlar[0].ekstre !== beklenenIlk) throw GGHata('ilkEkstreHatali', { ek: { beklenen: beklenenIlk } });
    plan.ornek = !!kart.ornek;
    if (plan.silindi === undefined) plan.silindi = null;
    var yeniE = degistir(e, { taksitlendirme: { tutarK: tutarK, planId: planId } }, ortam);
    return sonuc([plan, yeniE], 'Ekstre ' + plan.taksitSayisi + ' taksite bölündü', { ekran: 'kartlar', anahtar: kart.id });
  }

  // ================================================================ kart
  function kartGirdisi(girdi, eski) {
    girdi = girdi || {};
    var g = {
      ad: girdi.ad !== undefined ? String(girdi.ad).trim().replace(/\s+/g, ' ') : (eski ? eski.ad : ''),
      banka: girdi.banka !== undefined ? String(girdi.banka).trim() : (eski ? eski.banka : ''),
      renk: girdi.renk !== undefined ? girdi.renk : (eski ? eski.renk : 'gri'),
      son4: girdi.son4 !== undefined ? String(girdi.son4).trim() : (eski ? eski.son4 : ''),
      limitK: girdi.limitK !== undefined ? girdi.limitK : (eski ? eski.limitK : null),
      kesimGunu: girdi.kesimGunu !== undefined ? girdi.kesimGunu : (eski ? eski.kesimGunu : null),
      sonOdemeGunu: girdi.sonOdemeGunu !== undefined ? girdi.sonOdemeGunu : (eski ? eski.sonOdemeGunu : null)
    };
    if (M('sabitler').KART_RENKLERI.indexOf(g.renk) < 0) throw GGHata('gecersizRenk', { alan: 'renk' });
    if (!/^(\d{4})?$/.test(g.son4)) throw GGHata('gecersizSon4', { alan: 'son4' });
    if (uzunluk(g.banka) > 30) throw GGHata('adUzun', { alan: 'banka' });
    return g;
  }

  function kartEkle(ham, girdi, id, ortam) {
    if (!id) throw GGHata('idYok');
    if (ham.ogeler.has(id)) return degisiklikYok('Kaydedildi');
    var d = ham.aktif;
    var g = kartGirdisi(girdi, null);
    hatalariAt(M('dogrula').kart({ ad: g.ad, limitK: g.limitK, kesimGunu: g.kesimGunu, sonOdemeGunu: g.sonOdemeGunu }, d));
    if (uzunluk(g.ad) > 30) throw GGHata('adUzun', { alan: 'ad' });
    var sira = 0;
    d.kartlar.forEach(function (k) { if (k.sira >= sira) sira = k.sira + 1; });
    var kart = yeniOge('kart', id, Object.assign(g, { durum: 'aktif', sira: sira }), ortam, girdi && girdi.ornek);
    return sonuc([kart], g.ad + ' kartı eklendi', { ekran: 'kartlar', anahtar: id });
  }

  function kartDuzenle(ham, id, girdi, ortam) {
    var eski = aktifOge(ham, id, 'kart');
    var d = ham.aktif;
    var g = kartGirdisi(girdi, eski);
    hatalariAt(M('dogrula').kart({ id: id, ad: g.ad, limitK: g.limitK, kesimGunu: g.kesimGunu, sonOdemeGunu: g.sonOdemeGunu }, d));
    if (uzunluk(g.ad) > 30) throw GGHata('adUzun', { alan: 'ad' });
    if (girdi && girdi.sira !== undefined) {
      if (!Number.isInteger(girdi.sira)) throw GGHata('gecersizDeger', { alan: 'sira' });
      g.sira = girdi.sira;
    }
    // T41: kayıtlı ekstre ayları (kayıt.ekstre, satir.ekstre) değişmez; yalnız kart öğesi yazılır.
    return sonuc([degistir(eski, g, ortam)], 'Değişiklik kaydedildi', { ekran: 'kartlar', anahtar: id });
  }

  function kartDurum(ham, id, durum, ortam) {
    var k = aktifOge(ham, id, 'kart');
    if (durum !== 'aktif' && durum !== 'kapali') throw GGHata('gecersizDeger', { alan: 'durum' });
    var mesaj = durum === 'kapali' ? k.ad + ' kartı kapatıldı olarak işaretlendi' : k.ad + ' kartı yeniden açıldı';
    return sonuc([degistir(k, { durum: durum }, ortam)], mesaj, { ekran: 'kartlar', anahtar: id });
  }

  function kartSil(ham, id, mod, ortam) {
    var k = aktifOge(ham, id, 'kart');
    var yaz = [copeKoy(k, ortam)];
    if (mod === 'nakiteTasi') {
      var planVar = false;
      ham.ogeler.forEach(function (o) { if (o.tip === 'taksit' && o.silindi === null && o.kartId === id) planVar = true; });
      if (planVar) throw GGHata('planVar');
      ham.ogeler.forEach(function (o) {
        if (o.silindi !== null) return;
        if (o.tip === 'kayit' && o.kartId === id) {
          var etkin = o.tutarK + toplamDuzeltme(o);
          if (etkin < 1) {
            yaz.push(copeKoy(o, ortam));   // net tutarı kalmamış kayıt (tamamen düzeltilmiş) nakde taşınamaz
          } else {
            yaz.push(degistir(o, { kartId: null, ekstre: null, ekstreElle: false, tutarK: etkin, duzeltmeler: [] }, ortam));
          }
        } else if (o.tip === 'ekstre' && o.kartId === id) {
          yaz.push(copeKoy(o, ortam));
        }
      });
    } else if (mod === 'hepsi' || mod === undefined) {
      ham.ogeler.forEach(function (o) {
        if (o.silindi !== null) return;
        if ((o.tip === 'kayit' || o.tip === 'taksit' || o.tip === 'ekstre') && o.kartId === id) yaz.push(copeKoy(o, ortam));
      });
    } else {
      throw GGHata('gecersizDeger', { alan: 'mod' });
    }
    return sonuc(yaz, k.ad + ' kartı silindi', { ekran: 'kartlar' });
  }

  // ================================================================ kategori, etiket
  function kategoriEkle(ham, girdi, id, ortam) {
    if (!id) throw GGHata('idYok');
    if (ham.ogeler.has(id)) return degisiklikYok('Kaydedildi');
    var d = ham.aktif;
    girdi = girdi || {};
    var ad = String(girdi.ad == null ? '' : girdi.ad).trim().replace(/\s+/g, ' ');
    hatalariAt(M('dogrula').kategori({ ad: ad, tur: girdi.tur }, d));
    if (uzunluk(ad) > 30) throw GGHata('adUzun', { alan: 'ad' });
    if (girdi.tur !== 'gider' && girdi.tur !== 'gelir') throw GGHata('gecersizDeger', { alan: 'tur' });
    var sira = 0;
    d.kategoriler.forEach(function (k) { if (k.sira >= sira) sira = k.sira + 1; });
    var kat = yeniOge('kategori', id, {
      ad: ad, tur: girdi.tur, simge: girdi.simge || 'dots', renk: girdi.renk || '#6E7681', yerlesik: false, sira: sira
    }, ortam, girdi.ornek);
    return sonuc([kat], ad + ' kategorisi eklendi');
  }

  function kategoriDuzenle(ham, id, girdi, ortam) {
    var k = aktifOge(ham, id, 'kategori');
    var d = ham.aktif;
    girdi = girdi || {};
    var alanlar = {};
    if (girdi.ad !== undefined) {
      var ad = String(girdi.ad).trim().replace(/\s+/g, ' ');
      hatalariAt(M('dogrula').kategori({ id: id, ad: ad, tur: k.tur }, d));
      if (uzunluk(ad) > 30) throw GGHata('adUzun', { alan: 'ad' });
      alanlar.ad = ad;
    }
    if (girdi.simge !== undefined) alanlar.simge = String(girdi.simge);
    if (girdi.renk !== undefined) alanlar.renk = String(girdi.renk);
    if (girdi.sira !== undefined) {
      if (!Number.isInteger(girdi.sira)) throw GGHata('gecersizDeger', { alan: 'sira' });
      alanlar.sira = girdi.sira;
    }
    if (girdi.tur !== undefined && girdi.tur !== k.tur) throw GGHata('turDegismez', { alan: 'tur' });
    return sonuc([degistir(k, alanlar, ortam)], 'Değişiklik kaydedildi');
  }

  function kategoriSil(ham, id, ortam) {
    if (id === 'diger' || id === 'digerGelir') throw GGHata('silinemez');
    var k = aktifOge(ham, id, 'kategori');
    var hedef = k.tur === 'gelir' ? 'digerGelir' : 'diger';
    aktifOge(ham, hedef, 'kategori');
    var yaz = [copeKoy(k, ortam)];
    ham.ogeler.forEach(function (o) {
      if (o.silindi !== null || o.kategoriId !== id) return;
      if (o.tip === 'kayit' || o.tip === 'taksit' || o.tip === 'duzenli') yaz.push(degistir(o, { kategoriId: hedef }, ortam));
    });
    return sonuc(yaz, k.ad + ' silindi');
  }

  function etiketEkle(ham, ad, id, ortam) {
    var temiz = String(ad == null ? '' : ad).trim().replace(/\s+/g, ' ');
    if (!temiz) throw GGHata('adYok', { alan: 'ad' });
    if (uzunluk(temiz) > 20) throw GGHata('adUzun', { alan: 'ad', ek: { maks: 20 } });
    var katla = M('sabitler').katla;
    var d = ham.aktif;
    for (var i = 0; i < d.etiketler.length; i++) {
      if (katla(d.etiketler[i].ad) === katla(temiz)) return degisiklikYok('', { ekran: 'etiket', anahtar: d.etiketler[i].id });
    }
    if (!id) throw GGHata('idYok');
    if (ham.ogeler.has(id)) return degisiklikYok('', { ekran: 'etiket', anahtar: id });
    return sonuc([yeniOge('etiket', id, { ad: temiz }, ortam, false)], '', { ekran: 'etiket', anahtar: id });
  }

  function etiketSil(ham, id, ortam) {
    var e = aktifOge(ham, id, 'etiket');
    var yaz = [copeKoy(e, ortam)];
    ham.ogeler.forEach(function (o) {
      if (o.silindi !== null || !Array.isArray(o.etiketIdleri) || o.etiketIdleri.indexOf(id) < 0) return;
      yaz.push(degistir(o, { etiketIdleri: o.etiketIdleri.filter(function (x) { return x !== id; }) }, ortam));
    });
    return sonuc(yaz, e.ad + ' etiketi silindi');
  }

  // ================================================================ düzenli kalem
  function siklikMetni(siklik) {
    var s = M('sabitler').SIKLIKLAR[siklik];
    return s ? kucuk(s.ad) : '';
  }

  function gunMu(g) { return g === 'son' || (Number.isInteger(g) && g >= 1 && g <= 31); }

  function duzenliEkle(ham, girdi, id, ortam) {
    if (!id) throw GGHata('idYok');
    if (ham.ogeler.has(id)) return degisiklikYok('Kaydedildi');
    var d = ham.aktif;
    var T = M('tarih');
    var sema = M('sema');
    girdi = girdi || {};
    var kredi = girdi.kredi || null;
    var tur = kredi ? 'gider' : girdi.tur;
    if (tur !== 'gelir' && tur !== 'gider') throw GGHata('gecersizDeger', { alan: 'tur' });
    var ad = adTemizle(girdi.ad, 40, 'E29');
    var kategoriId = kredi ? 'kredi' : girdi.kategoriId;
    if (!kredi) aktifKategori(d, kategoriId, tur);
    var siklik = kredi ? 'aylik' : (girdi.siklik || 'aylik');
    if (!M('sabitler').SIKLIKLAR[siklik]) throw GGHata('gecersizDeger', { alan: 'siklik' });
    if (!gunMu(girdi.gun)) throw GGHata('E19', { alan: 'gun' });
    var degisken = !kredi && !!girdi.degisken;
    var tutarK = girdi.tutarK == null ? null : girdi.tutarK;
    if (tutarK === null) {
      if (!degisken) throw GGHata('E1', { alan: 'tutar' });
    } else {
      kurusDogrula(tutarK, tutarK === 0 ? 'E2' : 'E1');
    }
    if (!sema.ayMi(girdi.baslangicAy)) throw GGHata('gecersizAy', { alan: 'tarih' });
    var aralik = M('sabitler').SIKLIKLAR[siklik].ay;
    var bitisAy = girdi.bitisAy == null ? null : girdi.bitisAy;
    if (kredi) {
      if (!Number.isInteger(kredi.toplamAy) || kredi.toplamAy < 2 || kredi.toplamAy > 360) throw GGHata('gecersizDeger', { alan: 'taksit' });
      if (!Number.isInteger(kredi.ilkSira) || kredi.ilkSira < 1 || kredi.ilkSira > kredi.toplamAy) throw GGHata('E9', { alan: 'baslamis' });
      kredi = { toplamAy: kredi.toplamAy, ilkSira: kredi.ilkSira };
      bitisAy = T.ayEkle(girdi.baslangicAy, kredi.toplamAy - kredi.ilkSira);
    } else if (girdi.bitisAdet != null) {
      if (!Number.isInteger(girdi.bitisAdet) || girdi.bitisAdet < 1 || girdi.bitisAdet > 600) throw GGHata('gecersizDeger', { alan: 'adet' });
      bitisAy = T.ayEkle(girdi.baslangicAy, (girdi.bitisAdet - 1) * aralik);
    }
    if (bitisAy !== null && (!sema.ayMi(bitisAy) || bitisAy < girdi.baslangicAy)) throw GGHata('gecersizAy', { alan: 'tarih' });
    var oge = yeniOge('duzenli', id, {
      tur: tur, ad: ad, kategoriId: kategoriId, tutarK: tutarK, degisken: degisken, siklik: siklik, gun: girdi.gun,
      baslangicAy: girdi.baslangicAy, bitisAy: bitisAy, surumler: [], istisnalar: {}, kredi: kredi,
      hazirKalemId: girdi.hazirKalemId == null ? null : String(girdi.hazirKalemId),
      not: notTemizle(girdi.not), etiketIdleri: etiketleriDenetle(d, girdi.etiketIdleri)
    }, ortam, girdi.ornek);
    var mesaj = 'Eklendi: ' + ad + ' · ' + siklikMetni(siklik);
    if (girdi.baslangicAy !== T.ayOf(ortam.bugun)) mesaj += ' · ' + T.ayAdi(girdi.baslangicAy, ortam.bugun) + ' ayından başlar';
    return sonuc([oge], mesaj, donemOdak(d, T.ayinGunu(girdi.baslangicAy, girdi.gun), 'g:' + id + ':' + girdi.baslangicAy));
  }

  function gerceklesmeOgesi(ham, duzenliId, ay) {
    var g = ham.ogeler.get('gercek:' + duzenliId + ':' + ay);
    return g && g.silindi === null ? g : null;
  }

  function duzenliDuzenle(ham, id, ay, kapsam, degisiklik, ortam) {
    var z = aktifOge(ham, id, 'duzenli');
    var d = ham.aktif;
    degisiklik = degisiklik || {};
    var meta = {};
    if (degisiklik.ad !== undefined) meta.ad = adTemizle(degisiklik.ad, 40, 'E29');
    if (degisiklik.kategoriId !== undefined && degisiklik.kategoriId !== z.kategoriId) {
      if (z.kredi) throw GGHata('kategoriDegismez', { alan: 'kategori' });
      aktifKategori(d, degisiklik.kategoriId, z.tur);
      meta.kategoriId = degisiklik.kategoriId;
    }
    if (degisiklik.not !== undefined) meta.not = notTemizle(degisiklik.not);
    if (degisiklik.etiketIdleri !== undefined) meta.etiketIdleri = etiketleriDenetle(d, degisiklik.etiketIdleri);
    var tutarGun = {};
    if (degisiklik.tutarK !== undefined) {
      if (degisiklik.tutarK !== null) kurusDogrula(degisiklik.tutarK, degisiklik.tutarK === 0 ? 'E2' : 'E1');
      tutarGun.tutarK = degisiklik.tutarK;
    }
    if (degisiklik.gun !== undefined) {
      if (!gunMu(degisiklik.gun)) throw GGHata('E19', { alan: 'gun' });
      tutarGun.gun = degisiklik.gun;
    }
    if (degisiklik.degisken !== undefined) tutarGun.degisken = !!degisiklik.degisken;
    var yaz = [];
    var yeni = Object.assign({}, z, meta);
    var mesaj = 'Değişiklik kaydedildi';
    if (Object.keys(tutarGun).length) {
      if (['bu', 'buVeSonraki', 'hepsi'].indexOf(kapsam) < 0) throw GGHata('gecersizDeger', { alan: 'kapsam' });
      if (!M('sema').ayMi(ay)) throw GGHata('gecersizAy');
      var g = gerceklesmeOgesi(ham, id, ay);
      if (g) {
        // Ödenmiş ay: yalnız o gerçekleşmenin tutarı değişir.
        if (tutarGun.tutarK != null && tutarGun.tutarK !== g.tutarK) yaz.push(degistir(g, { tutarK: tutarGun.tutarK }, ortam));
      } else {
        yeni = Object.assign({}, M('tekrar').kapsamDuzenle(yeni, ay, kapsam, tutarGun, ortam));
        mesaj = z.ad + ': ' + (kapsam === 'bu' ? 'yalnız bu ay değişti' : (kapsam === 'buVeSonraki' ? 'bu ay ve sonrakiler değişti' : 'bütün aylar değişti'));
      }
    }
    yaz.unshift(degistir(yeni, {}, ortam));
    return sonuc(yaz, mesaj, donemOdak(d, M('sema').ayMi(ay) ? M('tarih').ayinGunu(ay, 1) : null, 'g:' + id + ':' + ay));
  }

  function duzenliSil(ham, id, ay, kapsam, ortam) {
    var z = aktifOge(ham, id, 'duzenli');
    if (['bu', 'buVeSonraki', 'hepsi'].indexOf(kapsam) < 0) throw GGHata('gecersizDeger', { alan: 'kapsam' });
    if (!M('sema').ayMi(ay)) throw GGHata('gecersizAy');
    var r = M('tekrar').kapsamSil(z, ay, kapsam);
    var yaz = [];
    var hepsi = !r.kalem;
    yaz.push(hepsi ? copeKoy(z, ortam) : degistir(r.kalem, {}, ortam));
    var aylar = {};
    (r.silinecekGerceklesmeAylari || []).forEach(function (a) { aylar[a] = true; });
    ham.ogeler.forEach(function (o) {
      if (o.tip === 'gerceklesme' && o.silindi === null && o.duzenliId === id && (hepsi || aylar[o.ay])) {
        yaz.push(copeKoy(o, ortam));
      }
    });
    var mesaj;
    if (kapsam === 'bu') mesaj = 'Bu ayın ' + kucuk(z.ad) + ' kalemi atlandı';
    else if (kapsam === 'buVeSonraki' && !hepsi) mesaj = z.ad + ': bu ay ve sonrakiler silindi';
    else mesaj = z.ad + ' silindi';
    return sonuc(yaz, mesaj, donemOdak(ham.aktif, M('tarih').ayinGunu(ay, 1), null));
  }

  function duzenliTutarGir(ham, id, ay, tutarK, ortam) {
    var z = aktifOge(ham, id, 'duzenli');
    if (!M('sema').ayMi(ay)) throw GGHata('gecersizAy');
    kurusDogrula(tutarK, 'E14');
    var ist = Object.assign({}, z.istisnalar || {});
    ist[ay] = Object.assign({}, ist[ay] || {}, { tutarK: tutarK });
    return sonuc([degistir(z, { istisnalar: ist }, ortam)], z.ad + ' ' + tl(tutarK) + ' olarak kaydedildi',
      donemOdak(ham.aktif, M('tekrar').vade(z, ay), 'g:' + id + ':' + ay));
  }

  function duzenliOde(ham, id, ay, tutarK, ortam) {
    var z = aktifOge(ham, id, 'duzenli');
    if (!M('sema').ayMi(ay)) throw GGHata('gecersizAy');
    var R = M('tekrar');
    if (R.aylar(z, ay, ay).indexOf(ay) < 0) throw GGHata('ayDisinda');
    var et = R.etkin(z, ay);
    if (et.atla) throw GGHata('atlandi');
    var t = tutarK == null ? et.tutarK : tutarK;
    if (t == null) throw GGHata('tutarYok', { alan: 'tutar' });
    kurusDogrula(t, 'E14');
    var gid = 'gercek:' + id + ':' + ay;
    var eski = ham.ogeler.get(gid);
    if (eski && eski.silindi === null) throw GGHata('zatenOdendi');
    var g = yeniOge('gerceklesme', gid, {
      duzenliId: id, ay: ay, vade: R.vade(z, ay), tutarK: t, odemeTarihi: ortam.bugun
    }, ortam, z.ornek);
    var mesaj = (z.tur === 'gelir' ? 'Geldi: ' : 'Ödendi: ') + z.ad + ', ' + tl(t);
    return sonuc([g], mesaj, donemOdak(ham.aktif, M('tarih').enBuyuk(g.vade, ortam.bugun), 'g:' + id + ':' + ay));
  }

  function duzenliOdemeSil(ham, id, ay, ortam) {
    var z = aktifOge(ham, id, 'duzenli');
    var g = gerceklesmeOgesi(ham, id, ay);
    if (!g) throw GGHata('odemeYok');
    return sonuc([copeKoy(g, ortam)], 'Ödeme kaldırıldı: ' + z.ad, donemOdak(ham.aktif, g.vade, 'g:' + id + ':' + ay));
  }

  // ================================================================ kişi, borç
  function kisiEkle(ham, girdi, id, ortam) {
    if (!id) throw GGHata('idYok');
    if (ham.ogeler.has(id)) return degisiklikYok('Kaydedildi');
    var ad = String((girdi && girdi.ad) == null ? '' : girdi.ad).trim().replace(/\s+/g, ' ');
    hatalariAt(M('dogrula').kisi({ ad: ad }));
    if (uzunluk(ad) > 40) throw GGHata('adUzun', { alan: 'ad' });
    return sonuc([yeniOge('kisi', id, { ad: ad }, ortam, girdi && girdi.ornek)], ad + ' eklendi', { ekran: 'borc', anahtar: id });
  }

  function kisiDuzenle(ham, id, girdi, ortam) {
    var k = aktifOge(ham, id, 'kisi');
    var ad = String((girdi && girdi.ad) == null ? '' : girdi.ad).trim().replace(/\s+/g, ' ');
    hatalariAt(M('dogrula').kisi({ id: id, ad: ad }));
    if (uzunluk(ad) > 40) throw GGHata('adUzun', { alan: 'ad' });
    return sonuc([degistir(k, { ad: ad }, ortam)], 'Değişiklik kaydedildi', { ekran: 'borc', anahtar: id });
  }

  function kisiSil(ham, id, ortam) {
    var k = aktifOge(ham, id, 'kisi');
    var yaz = [copeKoy(k, ortam)];
    ham.ogeler.forEach(function (o) {
      if (o.tip === 'borc' && o.silindi === null && o.kisiId === id) yaz.push(copeKoy(o, ortam));
    });
    return sonuc(yaz, k.ad + ' silindi', { ekran: 'borc' });
  }

  function borcEkle(ham, girdi, id, ortam) {
    if (!id) throw GGHata('idYok');
    if (ham.ogeler.has(id)) return degisiklikYok('Kaydedildi');
    girdi = girdi || {};
    var kisi = aktifOge(ham, girdi.kisiId, 'kisi');
    if (girdi.yon !== 'alacak' && girdi.yon !== 'borc') throw GGHata('gecersizDeger', { alan: 'yon' });
    var tutarK = kurusDogrula(girdi.tutarK, girdi.tutarK === 0 ? 'E2' : 'E1');
    var tarih = girdi.tarih == null ? ortam.bugun : girdi.tarih;
    if (!M('sema').tarihMi(tarih)) throw GGHata('E6', { alan: 'tarih' });
    var b = yeniOge('borc', id, {
      kisiId: kisi.id, yon: girdi.yon, tutarK: tutarK, tarih: tarih, not: notTemizle(girdi.not), odemeler: []
    }, ortam, girdi.ornek);
    return sonuc([b], 'Kaydedildi: ' + kisi.ad + ', ' + tl(tutarK), { ekran: 'borc', anahtar: kisi.id });
  }

  function borcSil(ham, id, ortam) {
    var b = aktifOge(ham, id, 'borc');
    var kisi = ham.ogeler.get(b.kisiId);
    return sonuc([copeKoy(b, ortam)], 'Silindi: ' + (kisi ? kisi.ad : '') + ', ' + tl(b.tutarK), { ekran: 'borc', anahtar: b.kisiId });
  }

  function borcOde(ham, kisiId, yon, tutarK, ortam) {
    var kisi = aktifOge(ham, kisiId, 'kisi');
    if (yon !== 'alacak' && yon !== 'borc') throw GGHata('gecersizDeger', { alan: 'yon' });
    kurusDogrula(tutarK, 'E14');
    var B = M('borc');
    var dg = M('dogrula');
    if (typeof dg.borcOdeme === 'function') hatalariAt(dg.borcOdeme(tutarK, B.odemeSiniriK(ham.aktif, kisiId, yon)));
    var parcalar = B.odemeDagit(ham.aktif, kisiId, yon, tutarK);
    var yaz = parcalar.map(function (p) {
      var b = aktifOge(ham, p.borcId, 'borc');
      return degistir(b, { odemeler: b.odemeler.concat([{ id: ortam.yeniId('od'), tarih: ortam.bugun, tutarK: p.tutarK }]) }, ortam);
    });
    var mesaj = yon === 'alacak'
      ? tl(tutarK) + ' ' + kisi.ad + ' tarafından ödendi'
      : tl(tutarK) + ' ' + kisi.ad + ' kişisine ödendi';
    return sonuc(yaz, mesaj, { ekran: 'borc', anahtar: kisiId });
  }

  // ================================================================ varlık, hedef
  function varlikEkle(ham, girdi, id, ortam) {
    if (!id) throw GGHata('idYok');
    if (ham.ogeler.has(id)) return degisiklikYok('Kaydedildi');
    girdi = girdi || {};
    var turler = M('sabitler').VARLIK_TURLERI;
    if (!Object.prototype.hasOwnProperty.call(turler, girdi.tur)) throw GGHata('gecersizDeger', { alan: 'tur' });
    var ad = String(girdi.ad == null ? '' : girdi.ad).trim().replace(/\s+/g, ' ') || turler[girdi.tur].ad;
    hatalariAt(M('dogrula').varlik({ tur: girdi.tur, ad: ad, miktarBin: girdi.miktarBin }));
    if (!Number.isSafeInteger(girdi.miktarBin) || girdi.miktarBin < 1) throw GGHata('E31', { alan: 'miktar' });
    if (uzunluk(ad) > 40) throw GGHata('adUzun', { alan: 'ad' });
    var fiyat = girdi.birimFiyatK == null ? null : kurusDogrula(girdi.birimFiyatK, 'E14');
    var v = yeniOge('varlik', id, {
      tur: girdi.tur, ad: ad, miktarBin: girdi.miktarBin, birimFiyatK: fiyat,
      fiyatTarihi: fiyat === null ? null : (girdi.fiyatTarihi || ortam.bugun)
    }, ortam, girdi.ornek);
    return sonuc([v], ad + ' eklendi', { ekran: 'birikim', anahtar: id });
  }

  function varlikDuzenle(ham, id, girdi, ortam) {
    var v = aktifOge(ham, id, 'varlik');
    girdi = girdi || {};
    var alanlar = {};
    if (girdi.ad !== undefined) alanlar.ad = adTemizle(girdi.ad, 40, 'adYok');
    if (girdi.miktarBin !== undefined) {
      if (!Number.isSafeInteger(girdi.miktarBin) || girdi.miktarBin < 1) throw GGHata('E31', { alan: 'miktar' });
      alanlar.miktarBin = girdi.miktarBin;
    }
    if (girdi.birimFiyatK !== undefined && girdi.birimFiyatK !== v.birimFiyatK) {
      alanlar.birimFiyatK = girdi.birimFiyatK === null ? null : kurusDogrula(girdi.birimFiyatK, 'E14');
      alanlar.fiyatTarihi = girdi.birimFiyatK === null ? null : ortam.bugun;
    }
    return sonuc([degistir(v, alanlar, ortam)], 'Değişiklik kaydedildi', { ekran: 'birikim', anahtar: id });
  }

  function varlikSil(ham, id, ortam) {
    var v = aktifOge(ham, id, 'varlik');
    return sonuc([copeKoy(v, ortam)], v.ad + ' silindi', { ekran: 'birikim' });
  }

  function varlikFiyat(ham, id, birimFiyatK, ortam) {
    var v = aktifOge(ham, id, 'varlik');
    kurusDogrula(birimFiyatK, 'E14');
    return sonuc([degistir(v, { birimFiyatK: birimFiyatK, fiyatTarihi: ortam.bugun }, ortam)],
      v.ad + ' fiyatı ' + tl(birimFiyatK) + ' olarak kaydedildi', { ekran: 'birikim', anahtar: id });
  }

  function hedefEkle(ham, girdi, id, ortam) {
    if (!id) throw GGHata('idYok');
    if (ham.ogeler.has(id)) return degisiklikYok('Kaydedildi');
    girdi = girdi || {};
    var ad = String(girdi.ad == null ? '' : girdi.ad).trim().replace(/\s+/g, ' ');
    var hedefAy = girdi.hedefAy == null ? null : girdi.hedefAy;
    hatalariAt(M('dogrula').hedef({ ad: ad, hedefK: girdi.hedefK, hedefAy: hedefAy }));
    if (!ad) throw GGHata('adYok', { alan: 'ad' });
    if (uzunluk(ad) > 40) throw GGHata('adUzun', { alan: 'ad' });
    kurusDogrula(girdi.hedefK, 'E23');
    if (hedefAy !== null && !M('sema').ayMi(hedefAy)) throw GGHata('gecersizAy', { alan: 'tarih' });
    var hareketler = [];
    if (girdi.baslangicK != null && girdi.baslangicK !== 0) {
      kurusDogrula(girdi.baslangicK, 'E14');
      hareketler.push({ id: ortam.yeniId('ha'), tarih: ortam.bugun, tutarK: girdi.baslangicK });
    }
    var h = yeniOge('hedef', id, { ad: ad, hedefK: girdi.hedefK, hedefAy: hedefAy, hareketler: hareketler }, ortam, girdi.ornek);
    return sonuc([h], ad + ' hedefi eklendi', { ekran: 'birikim', anahtar: id });
  }

  function hedefDuzenle(ham, id, girdi, ortam) {
    var h = aktifOge(ham, id, 'hedef');
    girdi = girdi || {};
    var yeni = {
      ad: girdi.ad !== undefined ? String(girdi.ad).trim().replace(/\s+/g, ' ') : h.ad,
      hedefK: girdi.hedefK !== undefined ? girdi.hedefK : h.hedefK,
      hedefAy: girdi.hedefAy !== undefined ? girdi.hedefAy : h.hedefAy
    };
    hatalariAt(M('dogrula').hedef(yeni));
    if (!yeni.ad) throw GGHata('adYok', { alan: 'ad' });
    if (uzunluk(yeni.ad) > 40) throw GGHata('adUzun', { alan: 'ad' });
    kurusDogrula(yeni.hedefK, 'E23');
    if (yeni.hedefAy !== null && !M('sema').ayMi(yeni.hedefAy)) throw GGHata('gecersizAy', { alan: 'tarih' });
    return sonuc([degistir(h, yeni, ortam)], 'Değişiklik kaydedildi', { ekran: 'birikim', anahtar: id });
  }

  function hedefSil(ham, id, ortam) {
    var h = aktifOge(ham, id, 'hedef');
    return sonuc([copeKoy(h, ortam)], h.ad + ' hedefi silindi', { ekran: 'birikim' });
  }

  function hedefHareket(ham, id, tutarK, ortam) {
    var h = aktifOge(ham, id, 'hedef');
    if (!Number.isSafeInteger(tutarK) || tutarK === 0) throw GGHata('E14', { alan: 'tutar' });
    kurusDogrula(Math.abs(tutarK), 'E14');
    if (tutarK < 0) {
      var biriken = 0;
      h.hareketler.forEach(function (x) { biriken += x.tutarK; });
      var dg = M('dogrula');
      if (typeof dg.hedefCekme === 'function') hatalariAt(dg.hedefCekme(-tutarK, biriken));
      if (-tutarK > biriken) throw GGHata('E30', { alan: 'tutar', ek: { varK: biriken } });
    }
    var yeni = degistir(h, { hareketler: h.hareketler.concat([{ id: ortam.yeniId('ha'), tarih: ortam.bugun, tutarK: tutarK }]) }, ortam);
    var mesaj = tutarK > 0
      ? h.ad + ' hedefine ' + tl(tutarK) + ' eklendi'
      : h.ad + ' hedefinden ' + tl(-tutarK) + ' çekildi';
    return sonuc([yeni], mesaj, { ekran: 'birikim', anahtar: id });
  }

  // ================================================================ genel çöp
  function copeAt(ham, tip, id, ortam) {
    switch (tip) {
      case 'kayit': return kayitSil(ham, [id], ortam);
      case 'taksit': return taksitSil(ham, id, ortam);
      case 'kart': return kartSil(ham, id, 'hepsi', ortam);
      case 'kategori': return kategoriSil(ham, id, ortam);
      case 'etiket': return etiketSil(ham, id, ortam);
      case 'duzenli': {
        var z = aktifOge(ham, id, 'duzenli');
        return duzenliSil(ham, id, z.baslangicAy, 'hepsi', ortam);
      }
      case 'gerceklesme': {
        var g = aktifOge(ham, id, 'gerceklesme');
        return duzenliOdemeSil(ham, g.duzenliId, g.ay, ortam);
      }
      case 'kisi': return kisiSil(ham, id, ortam);
      case 'borc': return borcSil(ham, id, ortam);
      case 'varlik': return varlikSil(ham, id, ortam);
      case 'hedef': return hedefSil(ham, id, ortam);
      case 'ekstre': {
        var e = aktifOge(ham, id, 'ekstre');
        var kart = ham.ogeler.get(e.kartId);
        return sonuc([copeKoy(e, ortam)], (kart ? kart.ad + ' kart ekstresi' : 'Ekstre') + ' silindi', { ekran: 'kartlar' });
      }
      default:
        throw GGHata('silinemez', { ek: { tip: tip } });
    }
  }

  // ================================================================ örnek veri (E.4, AKIS K8)
  function ornekVarMi(ham) {
    var v = false;
    ham.ogeler.forEach(function (o) { if (!v && o.ornek === true && o.silindi === null) v = true; });
    return v;
  }

  function ornekYukle(ham, ortam) {
    if (ornekVarMi(ham)) throw GGHata('ornekVar');
    var ogeler = M('ornek').ornekOgeler(ortam);
    return sonuc(ogeler, 'Örnek kayıtlar yüklendi', { ekran: 'buAy' });
  }

  /** Bir öğenin başvurduğu id'ler (bütünlük için tutulması gerekenler). */
  function basvurular(o) {
    var r = [];
    function ekle(x) { if (typeof x === 'string' && x) r.push(x); }
    ekle(o.kategoriId); ekle(o.kartId); ekle(o.duzenliId); ekle(o.kisiId);
    if (o.taksitlendirme) ekle(o.taksitlendirme.planId);
    (o.etiketIdleri || []).forEach(ekle);
    return r;
  }

  function ornekSil(ham, ortam) {
    var aktif = [];
    ham.ogeler.forEach(function (o) { if (o.silindi === null) aktif.push(o); });
    var silinecek = {};
    aktif.forEach(function (o) { if (o.ornek === true && o.tip !== 'ayarlar' && o.tip !== 'bakiye') silinecek[o.id] = true; });
    // Örnek olmayan (kalan) bir öğenin başvurduğu örnek öğe silinmez; kalanlar kümesi büyüdükçe tekrarla.
    var degisti = true;
    var tutulan = {};
    while (degisti) {
      degisti = false;
      for (var i = 0; i < aktif.length; i++) {
        var o = aktif[i];
        if (silinecek[o.id]) continue;
        var b = basvurular(o);
        for (var j = 0; j < b.length; j++) {
          if (silinecek[b[j]]) { delete silinecek[b[j]]; tutulan[b[j]] = true; degisti = true; }
        }
      }
    }
    var yaz = [];
    aktif.forEach(function (o) {
      if (silinecek[o.id]) yaz.push(copeKoy(o, ortam));
      else if (tutulan[o.id]) yaz.push(degistir(o, { ornek: false }, ortam));
    });
    // Silinen örnek plana bağlı (kalan) ekstre bağları çözülür.
    var silinenPlanlar = {};
    yaz.forEach(function (o) { if (o.tip === 'taksit' && o.silindi) silinenPlanlar[o.id] = true; });
    if (Object.keys(silinenPlanlar).length) {
      var yazilan = {};
      yaz.forEach(function (o) { yazilan[o.id] = o; });
      aktif.forEach(function (o) {
        if (o.tip === 'ekstre' && !silinecek[o.id] && o.taksitlendirme && silinenPlanlar[o.taksitlendirme.planId]) {
          var temel = yazilan[o.id] || o;
          var y = degistir(temel, { taksitlendirme: null }, ortam);
          if (yazilan[o.id]) yaz[yaz.indexOf(yazilan[o.id])] = y; else yaz.push(y);
        }
      });
    }
    if (!yaz.length) return degisiklikYok('Örnek kayıtlar silindi');
    return sonuc(yaz, 'Örnek kayıtlar silindi', { ekran: 'buAy' });
  }

  return Object.freeze({
    ayarDegistir: ayarDegistir,
    bakiyeDegistir: bakiyeDegistir,
    kayitEkle: kayitEkle,
    kayitDuzenle: kayitDuzenle,
    kayitSil: kayitSil,
    kayitIade: kayitIade,
    planliyiTamamla: planliyiTamamla,
    taksitEkle: taksitEkle,
    taksitIslem: taksitIslem,
    taksitDuzenle: taksitDuzenle,
    taksitSil: taksitSil,
    taksitArsivle: taksitArsivle,
    ekstreOde: ekstreOde,
    ekstreOdemeSil: ekstreOdemeSil,
    ekstreBankaEsitle: ekstreBankaEsitle,
    ekstreTaksitlendir: ekstreTaksitlendir,
    kartEkle: kartEkle,
    kartDuzenle: kartDuzenle,
    kartDurum: kartDurum,
    kartSil: kartSil,
    kategoriEkle: kategoriEkle,
    kategoriDuzenle: kategoriDuzenle,
    kategoriSil: kategoriSil,
    etiketEkle: etiketEkle,
    etiketSil: etiketSil,
    duzenliEkle: duzenliEkle,
    duzenliDuzenle: duzenliDuzenle,
    duzenliSil: duzenliSil,
    duzenliTutarGir: duzenliTutarGir,
    duzenliOde: duzenliOde,
    duzenliOdemeSil: duzenliOdemeSil,
    kisiEkle: kisiEkle,
    kisiDuzenle: kisiDuzenle,
    kisiSil: kisiSil,
    borcEkle: borcEkle,
    borcSil: borcSil,
    borcOde: borcOde,
    varlikEkle: varlikEkle,
    varlikDuzenle: varlikDuzenle,
    varlikSil: varlikSil,
    varlikFiyat: varlikFiyat,
    hedefEkle: hedefEkle,
    hedefDuzenle: hedefDuzenle,
    hedefSil: hedefSil,
    hedefHareket: hedefHareket,
    copeAt: copeAt,
    ornekYukle: ornekYukle,
    ornekSil: ornekSil
  });
}));
