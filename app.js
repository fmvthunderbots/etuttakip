(() => {
'use strict';
const ALAN = '@fmvisik.k12.tr';
const DERSLER = [
  { k: 'TÜRKÇE', ad: 'Türkçe', renk: '--d-TURKCE', bolum: 'sozel' },
  { k: 'MATEMATİK', ad: 'Matematik', renk: '--d-MAT', bolum: 'sayisal' },
  { k: 'FEN BİLİMLERİ', ad: 'Fen Bilimleri', renk: '--d-FEN', bolum: 'sayisal' },
  { k: 'SOSYAL BİLGİLER', ad: 'Sosyal Bilgiler', renk: '--d-SOS', bolum: 'sozel' },
  { k: 'DİN', ad: 'Din Kültürü', renk: '--d-DIN', bolum: 'sozel' },
  { k: 'İNGİLİZCE', ad: 'İngilizce', renk: '--d-ING', bolum: 'yabanci' },
  { k: 'İKİNCİ YABANCI DİL', ad: '2. Yabancı Dil', renk: '--d-YD2', bolum: 'yabanci' },
];
const DERS = Object.fromEntries(DERSLER.map(d => [d.k, d]));
const DERS_BOLUM = b => ['sayisal', 'sozel', 'yabanci'].includes(b);
const BOLUMLER = [['sayisal', 'Sayısal Bölüm'], ['sozel', 'Sözel Bölüm'], ['yabanci', 'Yabancı Diller Bölümü']];
const ROL = { ogretmen: 'Öğretmen', bb: 'Bölüm Başkanı', my: 'Müdür Yardımcısı' };

const E = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const norm = s => String(s || '').toLocaleUpperCase('tr').replace(/\s+/g, ' ').trim();
// Öğrenci arama: büyük/küçük harf, Türkçe karakter ve kelime sırası fark etmez ("ozkan ayse" → Ayşe ÖZKAN)
const sade = s => norm(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const adUyar = (ad, aranan) => { const a = sade(ad); return sade(aranan).split(' ').every(p => a.includes(p)); };
const tarihYaz = t => t ? t.split('-').reverse().join('.') : '';
const kisaTarih = t => t ? t.slice(8, 10) + '.' + t.slice(5, 7) : '';
const yerelGun = d => { d = new Date(d); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };
const bugun = () => yerelGun(new Date());
const ilkAd = ad => String(ad || '').split(' ')[0];
const renk = ders => `var(${(DERS[ders] || {}).renk || '--d-YD2'})`;
const dersAd = d => (DERS[d] || {}).ad || d || '';
const notVar = k => k.notlar && Object.values(k.notlar).some(v => v === true || (typeof v === 'string' && v.trim()));
const kal = { al: (k, v) => { try { return bellek.getItem('et-' + k) || v; } catch { return v; } }, koy: (k, v) => { try { bellek.setItem('et-' + k, v); } catch {} } };
function tost(m, ms = 2600, dugme) { const t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); t.textContent = m;
  if (dugme) { const b = document.createElement('button'); b.type = 'button'; b.className = 'linkbtn'; b.textContent = dugme[0]; b.addEventListener('click', () => { t.remove(); dugme[1](); }); t.appendChild(b); }
  document.body.appendChild(t); setTimeout(() => t.remove(), ms); }
document.querySelectorAll('dialog [data-kapat]').forEach(b => b.addEventListener('click', () => b.closest('dialog').close()));

const auth = firebase.auth();
let db = firebase.firestore(), FV = firebase.firestore.FieldValue;
const S = { ben: null, uye: null, yonetici: false, tumYetki: false, benimAd: '', kadro: [], ogrenciler: [], subeler: [], etutler: [], siniflar: [], sinifSec: null, digerAcik: false,
  talepler: [], uyeler: [], fb: [], sekme: kal.al('sekme', 'bireysel'), gorunum: kal.al('gorunum', 'yonetici'), sube: kal.al('sube', ''), bolum: '', ogrtSec: null, basladi: false };
const kadroAdi = ad => (S.kadro.find(k => norm(k.ad) === norm(ad)) || {}).ad;
const kadroDersi = ad => (S.kadro.find(k => k.ad === ad) || {}).ders;
const benimDers = () => (S.uye && S.uye.ders) || kadroDersi(S.benimAd);
const duzenler = k => S.tumYetki || (kapsam() !== 'duzey' && k.ogretmen === S.benimAd); // başkasının etüdü yalnız görüntülenir

/* ================= Giriş ================= */
const gBilgi = E('gBilgi'), gMesaj = E('gMesaj');
// Açılış animasyonu ilk yüklemede en az 1 sn görünür ki yanıp sönmesin; oturum ve veriler bu sırada arkada yüklenir
const acilisKapat = () => setTimeout(() => E('acilis').classList.add('bitti'), Math.max(0, 1000 - performance.now()));
const goster = (giris, talep, linkler) => { E('gate').hidden = false; acilisKapat(); E('gGiris').hidden = !giris; E('gTalep').hidden = !talep; E('gLinkler').hidden = !linkler; };
E('tDers').innerHTML = '<option value="">Branşınız</option>' + DERSLER.map(d => `<option value="${esc(d.k)}">${esc(d.ad)}</option>`).join('') + '<option value="DİĞER">Diğer</option>';
const saglayici = new firebase.auth.GoogleAuthProvider();
saglayici.setCustomParameters({ prompt: 'select_account' });
E('girisBtn').addEventListener('click', async () => {
  gMesaj.textContent = '';
  try { await auth.signInWithPopup(saglayici); }
  catch (e) {
    if (e && (e.code === 'auth/popup-blocked' || e.code === 'auth/operation-not-supported-in-this-environment')) auth.signInWithRedirect(saglayici);
    else if (!(e && e.code === 'auth/popup-closed-by-user')) gMesaj.textContent = 'Giriş yapılamadı (' + (e.code || e.message) + ')';
  }
});
const cikis = () => auth.signOut().then(() => location.reload());
E('baskaHesap').addEventListener('click', cikis);
E('cikisBtn').addEventListener('click', cikis);

auth.onAuthStateChanged(u => {
  S.ben = u;
  if (!u) { gBilgi.textContent = ''; goster(true, false, false); return; }
  if (!S.basladi) erisim(u);
});

let bekleDinle = null;
async function erisim(u) {
  E('acilis').classList.remove('bitti'); gMesaj.textContent = '';
  const email = (u.email || '').toLowerCase();
  const uyeOku = db.collection('uyeler').doc(u.uid).get(); uyeOku.catch(() => {}); // yönetici denetimiyle aynı anda: açılış kısalır
  try {
    // Yönetici adresi yalnızca güvenlik kurallarında: bu belgeyi yalnız yönetici okuyabilir
    try { await db.collection('yonetim').doc('kontrol').get(); S.yonetici = true; gir(); return; } catch {}
    if (!email.endsWith(ALAN)) {
      gBilgi.innerHTML = `<b>${esc(email)}</b> okul hesabı değil.<br>Lütfen ${ALAN} uzantılı hesabınızla girin.`;
      goster(false, false, true); return;
    }
    const uye = await uyeOku;
    if (uye.exists) { S.uye = uye.data(); gir(); return; }
    // Kadroda e-postası olan kişi talep beklemeden üye olur (izinli/{email} belgesini kural da denetler)
    const izin = await db.collection('izinli').doc(email.toLowerCase()).get().catch(() => null);
    if (izin && izin.exists) {
      const d = izin.data(), yeni = { email, ad: d.ad, ders: d.ders || '', bolum: d.bolum || '', rol: d.rol || 'ogretmen', duzey: d.duzey || '', at: FV.serverTimestamp(), onaylayan: 'kadro' };
      await db.collection('uyeler').doc(u.uid).set(yeni); S.uye = yeni; gir(); return;
    }
    const t = await db.collection('talepler').doc(u.uid).get();
    if (t.exists) { bekle(); return; }
    gBilgi.innerHTML = `<b>${esc(email)}</b> hesabının henüz erişimi yok.<br>Aşağıdan yöneticiden izin isteyin.`;
    E('tAd').value = u.displayName || '';
    goster(false, true, true);
  } catch (e) {
    gBilgi.textContent = 'Sunucuya bağlanılamadı. Sayfayı yenileyip tekrar deneyin.';
    gMesaj.textContent = String(e.code || e.message || ''); goster(false, false, true);
  }
}
function bekle() {
  gBilgi.innerHTML = '<b>Talebiniz yöneticiye iletildi.</b><br>Onaylandığında bu sayfa kendiliğinden açılır. Sayfayı kapatsanız da daha sonra aynı hesapla girebilirsiniz.';
  goster(false, false, true);
  if (bekleDinle) return;
  bekleDinle = db.collection('uyeler').doc(S.ben.uid).onSnapshot(s => { if (s.exists) { bekleDinle(); bekleDinle = null; S.uye = s.data(); gir(); } }, () => {});
}
E('talepBtn').addEventListener('click', async () => {
  const ad = E('tAd').value.trim().replace(/\s+/g, ' '), ders = E('tDers').value, gorev = E('tGorev').value;
  if (ad.indexOf(' ') < 0) { gMesaj.textContent = 'Lütfen adınızı ve soyadınızı yazın.'; return; }
  if (!ders) { gMesaj.textContent = 'Lütfen branşınızı seçin.'; return; }
  gMesaj.textContent = ''; E('talepBtn').disabled = true;
  try {
    await db.collection('talepler').doc(S.ben.uid).set({ email: S.ben.email, ad: ad.slice(0, 100), ders, gorev, at: FV.serverTimestamp() });
    talepBildir(ad, ders, gorev);
    bekle();
  } catch (e) { gMesaj.textContent = 'Talep gönderilemedi (' + (e.code || e.message) + ')'; }
  E('talepBtn').disabled = false;
});
// Yöneticinin panelde yazdığı adrese FormSubmit ile haber verir
async function talepBildir(ad, ders, gorev) {
  try {
    const c = await db.collection('ayarlar').doc('bildirim').get();
    const to = c.exists && c.data().email; if (!to) return;
    await fetch('https://formsubmit.co/ajax/' + encodeURIComponent(to), {
      method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ _subject: 'Etüt Takip: yeni erişim talebi (' + ad + ')', 'Ad Soyad': ad, 'Hesap': S.ben.email, 'Branş': dersAd(ders), 'Görev': ROL[gorev] || gorev,
        'Onaylamak için': location.origin, _template: 'table', _captcha: 'false' }),
    });
  } catch {}
}

/* ================= Uygulama ================= */
// Yönetici, sayfayı öğretmen ya da bölüm başkanı gözüyle görmek için görünüm seçebilir (yalnız ekran; yetkiler değişmez)
const gorunum = () => S.yonetici ? S.gorunum : '';
// Kim neyi görür: hepsi (yönetici), bolum (bölüm başkanı: kendi bölümü), duzey (müdür yardımcısı: kendi sınıf düzeyi, yalnız NES), ben (öğretmen: yalnız kendi kayıtları)
function kapsam() {
  const g = gorunum();
  if (S.yonetici) return g === 'yonetici' ? 'hepsi' : g === 'bb' ? 'bolum' : /^my/.test(g) ? 'duzey' : 'ben';
  const rol = S.uye && S.uye.rol;
  return rol === 'my' ? 'duzey' : rol === 'bb' ? 'bolum' : 'ben';
}
const benimBolum = () => (DERS[benimDers()] || {}).bolum || 'sayisal';
const bbBolum = () => kapsam() !== 'bolum' ? '' : S.uye && S.uye.rol === 'bb' ? S.uye.bolum : benimBolum();
const duzey = () => kapsam() !== 'duzey' ? '' : S.yonetici ? S.gorunum.slice(2) : String((S.uye && S.uye.duzey) || '');
const gorur = k => ({ hepsi: () => true, bolum: () => k.bolum === bbBolum(), ben: () => k.ogretmen === S.benimAd,
  duzey: () => (k.ogrenciler || []).some(o => String(o.sube || '')[0] === duzey()) })[kapsam()]();
// NES sütunları: öğretmen yalnız kendi dersini, bölüm başkanı bölümünün derslerini görür
const gorunenDersler = () => { const k = kapsam(), d = benimDers();
  return k === 'ben' && DERS[d] ? DERSLER.filter(x => x.k === d) : k === 'bolum' ? DERSLER.filter(x => x.bolum === bbBolum()) : DERSLER; };
const gorunenSubeler = () => kapsam() === 'duzey' ? S.subeler.filter(x => x[0] === duzey()) : S.subeler;
// Öğretmenin ve bölüm başkanının NES'te öne aldığı sınıflar; hesaba kayıtlıdır (tercihler/{uid}), her cihazda aynı gelir
const sinifSecer = () => ['ben', 'bolum'].includes(kapsam());
const benimSiniflar = () => sinifSecer() ? S.siniflar.filter(s => S.subeler.includes(s)) : [];
const aktifSube = () => { const sb = gorunenSubeler(); return sb.includes(S.sube) ? S.sube : benimSiniflar()[0] || sb[0] || ''; };
function rolUygula() {
  S.tumYetki = kapsam() === 'hepsi';
  E('yonBtn').hidden = gorunum() !== 'yonetici';
  E('sekmeBireysel').hidden = kapsam() === 'duzey';
  if (kapsam() === 'duzey') S.sekme = 'nes';
}
E('gorunumSec').addEventListener('change', e => {
  S.gorunum = e.target.value; kal.koy('gorunum', S.gorunum); S.ogrtSec = null;
  rolUygula(); adBelirle(); sekmeAc(S.sekme);
});
function gir() {
  S.basladi = true;
  E('gate').hidden = true; E('uygulama').hidden = false; acilisKapat();
  rolUygula();
  E('gorunumSec').hidden = !S.yonetici; E('gorunumSec').value = S.gorunum;
  E('fbBtn').hidden = S.yonetici;
  adBelirle();
  db.collection('ayarlar').doc('genel').onSnapshot(s => {
    S.kadro = (s.exists && s.data().kadro) || [];
    E('kadroListe').innerHTML = S.kadro.map(k => `<option value="${esc(k.ad)}">`).join('');
    adBelirle(); ciz(); duyuruAc();
  }, hata);
  db.collection('ayarlar').doc('ogrenciler').get().then(s => {
    S.ogrenciler = (s.exists && s.data().liste) || [];
    S.subeler = [...new Set(S.ogrenciler.map(o => o.sube))].sort();
    ciz();
  }, hata);
  db.collection('tercihler').doc(S.ben.uid).onSnapshot(s => { S.siniflar = (s.exists && s.data().siniflar) || [];
    if (sinifSecer() && S.siniflar.length && !S.siniflar.includes(S.sube)) S.sube = ''; // kendi sınıfından başlasın
    ciz(); }, e => console.warn('Sınıf seçimi okunamadı', e));
  etutDinle();
  if (S.yonetici) yoneticiDinle();
  sekmeAc(S.sekme);
}
// Günlük okuma kotasını korumak için: kayıtlar cihazda saklanır, sunucudan yalnızca son eşitlemeden sonra değişenler okunur.
// Silme de "silindi: true" güncellemesidir; böylece diğer cihazlara ulaşır.
// shortcut: önbellek bellek'da (~5 MB, yaklaşık 8-10 bin kayıt); aşarsa IndexedDB'ye geç
// Kurallar herkese yalnız kendi alanını okutur; sorgu da aynı alanı istemek zorundadır (firestore.rules: /etutler).
function etutDinle() {
  const u = S.uye, alan = S.yonetici ? null : u.rol === 'bb' ? ['bolum', '==', u.bolum] : u.rol === 'my' ? ['duzeyler', 'array-contains', u.duzey] : ['ogretmen', '==', u.ad];
  const anahtar = 'et-onbellek-' + S.ben.uid + '-' + (alan ? alan[0] + '-' + alan[2] : 'hepsi');
  let ob = { son: 0, k: {} };
  try {
    // Bu cihazda kalmış başka kopyaları sil: eski sürümünki bütün bölümleri içerir
    Object.keys(bellek).filter(k => k.startsWith('et-onbellek-') && k !== anahtar).forEach(k => bellek.removeItem(k));
    ob = JSON.parse(bellek.getItem(anahtar)) || ob;
  } catch {}
  const yay = () => { S.tum = Object.entries(ob.k).map(([id, d]) => ({ id, ...d })); ciz(); };
  yay();
  const kol = db.collection('etutler');
  (alan ? kol.where(...alan) : kol).where('guncelleme', '>', firebase.firestore.Timestamp.fromMillis(ob.son)).onSnapshot(qs => {
    let degisti = false;
    for (const ch of qs.docChanges()) {
      if (ch.type === 'removed') continue; // sorgu dışına çıktı demek, silinme değil
      if (ch.doc.metadata.hasPendingWrites) continue; // sunucu onaylayınca yeniden gelir; onaysız kayıt yalnız bu cihazda kalmasın
      const d = ch.doc.data(), ms = d.guncelleme ? d.guncelleme.toMillis() : 0;
      if (ms > ob.son) ob.son = ms;
      if (d.silindi) delete ob.k[ch.doc.id];
      else { delete d.guncelleme; delete d.olusturma; ob.k[ch.doc.id] = d; }
      degisti = true;
    }
    if (!degisti) return;
    try { bellek.setItem(anahtar, JSON.stringify(ob)); } catch {}
    yay();
  }, hata);
}
function adBelirle() {
  S.benimAd = S.uye ? S.uye.ad : (kadroAdi(S.ben.displayName) || S.ben.displayName || S.ben.email);
  E('kimAd').textContent = S.benimAd;
  if (!S.bolum) S.bolum = (DERS[benimDers()] || {}).bolum || 'sayisal';
}
function hata(e) { console.error(e); tost('Veri okunamadı: ' + (e.code || e.message)); }

document.querySelectorAll('nav.sekmeler button').forEach(b => b.addEventListener('click', () => sekmeAc(b.dataset.sekme)));
function sekmeAc(s) {
  if (s !== 'nes') s = 'bireysel'; // eski 'ana' kaydı olan tarayıcılar için
  if (kapsam() === 'duzey') s = 'nes';
  S.sekme = s; kal.koy('sekme', s);
  document.querySelectorAll('nav.sekmeler button').forEach(b => b.setAttribute('aria-selected', b.dataset.sekme === s));
  ['nes', 'bireysel'].forEach(x => E('s-' + x).hidden = x !== s);
  ciz();
}
// nesten: eski NES tablosundan aktarılmış etüt (saati yok, öğretmeni eksik olabilir). Öğretmen aynı etüdü kendisi girince
// (aynı öğrenci, ders ve gün) yalnız onunki görünür; eski kayıt veritabanında durur.
function tekEtut(l) {
  const imza = (k, o) => [k.ders, k.tarih, o.id].join('|');
  const girilen = new Set(l.filter(k => k.tur === 'bireysel' && !k.nesten).flatMap(k => (k.ogrenciler || []).map(o => imza(k, o))));
  return l.map(k => k.nesten ? { ...k, ogrenciler: k.ogrenciler.filter(o => !girilen.has(imza(k, o))) } : k).filter(k => !k.nesten || k.ogrenciler.length);
}
function ciz() { if (!S.basladi) return; S.etutler = tekEtut((S.tum || []).filter(gorur)); ({ nes: nesCiz, bireysel: bireyselCiz })[S.sekme](); }

// İki tür kayıt vardır: bireysel etüt (Bireysel Etüt kısmından girilir, NES'te kendiliğinden görünür) ve farklılaştırma çalışması (tur: 'nes'; NES kısmından girilir)
const nesMi = k => k.tur === 'nes';
const calismalar = k => { const n = k.notlar || {}; return [['Derste farklılaştırma', n.farklilastirma, n.farklilastirma], ['Ek çalışma', n.ekCalisma, n.ekCalisma],
  ['Soru bankası', n.sbOdev || n.odevTur === 'Soru Bankası', n.sbNot], ['Ek ödev', n.ekOdevVar || n.ekOdev, n.ekOdev]].filter(x => x[1]); };
function dersCip(k, metin) {
  const c = nesMi(k) ? calismalar(k) : [], tur = nesMi(k) ? 'Farklılaştırma çalışması' : 'Bireysel etüt';
  const baslik = [`${tur} · ${tarihYaz(k.tarih)} · ${k.ogretmen} · ${dersAd(k.ders)}`, ...c.map(([ad, , not]) => ad + (not ? ': ' + not : ''))].join('\n');
  return `<button type="button" class="cip${nesMi(k) ? ' calis' : ''}" style="--c:${renk(k.ders)}" data-ac="${esc(k.id)}" title="${esc(baslik)}"><span>${esc(metin)}${c.length ? `<small>${esc(c.map(x => x[0]).join(', '))}</small>` : ''}</span></button>`;
}
const bul = id => S.etutler.find(k => k.id === id);
function acmaBagla(kok) {
  kok.querySelectorAll('[data-ac]').forEach(el => {
    el.addEventListener('click', e => { e.stopPropagation(); kayitAc(bul(el.dataset.ac)); });
    if (el.tagName !== 'BUTTON') el.addEventListener('keydown', e => { if (e.key === 'Enter') el.click(); });
  });
}
// Silinen kayıt veritabanında "silindi" işaretiyle durur; bu yüzden geri alınabilir
async function etutSil(k) {
  const isaretle = silindi => db.collection('etutler').doc(k.id).update({ silindi, guncelleyen: S.ben.email, guncelleme: FV.serverTimestamp() });
  try { await isaretle(true); } catch (e) { tost('Silinemedi (' + (e.code || e.message) + ')'); return false; }
  tost(tarihYaz(k.tarih) + ` tarihli ${nesMi(k) ? 'farklılaştırma çalışması' : 'etüt'} silindi.`, 8000, ['Geri Al', async () => {
    try { await isaretle(false); tost('Geri alındı'); } catch (e) { tost('Geri alınamadı (' + (e.code || e.message) + ')'); } }]);
  return true;
}
const sirali = arr => arr.slice().sort((a, b) => (b.tarih || '').localeCompare(a.tarih || ''));

/* ---------- NES ---------- */
function sinifSecici(sube) {
  const tum = gorunenSubeler(), benim = benimSiniflar(), sec = S.sinifSec, acik = S.digerAcik || !benim.includes(sube);
  const dugmeler = (l, basili) => l.map(s => `<button type="button" data-sube="${s}" aria-pressed="${basili(s)}">${s}</button>`).join('');
  const gruplar = (l, basili) => ['5', '6', '7', '8'].map(d => l.filter(s => s[0] === d)).filter(g => g.length).map(g => `<div class="grup">${dugmeler(g, basili)}</div>`).join('');
  const baslik = (ad, dugme) => `<div class="satir ara sinif-bas"><span class="secim-baslik">${ad}</span>${dugme ? `<button type="button" class="linkbtn" id="sinifDuzenle">${dugme}</button>` : ''}</div>`;
  const bu = s => s === sube;
  if (sec) return `${baslik('Sınıflarınızı Seçin')}
    <p class="bos sinif-not">Derse girdiğiniz sınıflara dokunun. Diğer sınıflara yine ulaşabilirsiniz. Hiçbirini seçmezseniz hepsi görünür.</p>
    <div class="subeler" role="group" aria-label="Sınıflarınız">${gruplar(tum, s => sec.has(s))}</div>
    <div class="satir sinif-alt"><button type="button" class="btn small primary" id="sinifKaydet">Kaydet</button><button type="button" class="btn small" id="sinifVazgec">Vazgeç</button></div>`;
  if (!benim.length) return `${baslik('Şube Seçin', sinifSecer() && tum.length ? 'Sınıflarımı Seç' : '')}
    <div class="subeler" role="group" aria-label="Şube">${gruplar(tum, bu)}</div>`;
  return `${baslik('Sınıflarım', 'Düzenle')}
    <div class="subeler" role="group" aria-label="Sınıflarım"><div class="grup">${dugmeler(benim, bu)}</div><button type="button" class="diger" id="digerSinif" aria-expanded="${acik}">Diğer Sınıflar</button></div>
    ${acik ? `<div class="subeler diger-liste" role="group" aria-label="Diğer sınıflar">${gruplar(tum.filter(s => !benim.includes(s)), bu)}</div>` : ''}`;
}
function sinifBagla(kok, sube) {
  const tikla = (id, f) => { const b = E(id); if (b) b.addEventListener('click', f); };
  kok.querySelectorAll('[data-sube]').forEach(b => b.addEventListener('click', () => { const s = b.dataset.sube, benim = benimSiniflar();
    if (S.sinifSec) { S.sinifSec.has(s) ? S.sinifSec.delete(s) : S.sinifSec.add(s); b.setAttribute('aria-pressed', S.sinifSec.has(s)); return; }
    S.sube = s; if (benim.includes(s)) S.digerAcik = false;
    if (!benim.length || benim.includes(s)) kal.koy('sube', s); // başka sınıfa bir kerelik bakış, sonraki girişte açılmasın
    nesCiz(); }));
  tikla('digerSinif', () => { if (S.digerAcik || !benimSiniflar().includes(sube)) { S.digerAcik = false; if (!benimSiniflar().includes(sube)) S.sube = benimSiniflar()[0]; } else S.digerAcik = true; nesCiz(); });
  tikla('sinifDuzenle', () => { S.sinifSec = new Set(benimSiniflar()); nesCiz(); });
  tikla('sinifVazgec', () => { S.sinifSec = null; nesCiz(); });
  tikla('sinifKaydet', async () => {
    const l = S.subeler.filter(s => S.sinifSec.has(s)); E('sinifKaydet').disabled = true;
    try { await db.collection('tercihler').doc(S.ben.uid).set({ siniflar: l }); }
    catch (e) { tost('Kaydedilemedi (' + (e.code || e.message) + ')'); E('sinifKaydet').disabled = false; return; }
    S.siniflar = l; S.sinifSec = null; S.digerAcik = false;
    if (l.length && !l.includes(S.sube)) { S.sube = l[0]; kal.koy('sube', S.sube); }
    tost(l.length ? 'Sınıflarınız kaydedildi' : 'Tüm sınıflar gösteriliyor'); nesCiz();
  });
}
function nesCiz() {
  const ekler = kapsam() !== 'duzey'; // müdür yardımcısı yalnız izler, etüt girmez
  const kok = E('nesIc'), sube = aktifSube(), aranan = E('nesAra').value.trim(), ara = aranan.length >= 2;
  const subeler = gorunenSubeler(), ogr = S.ogrenciler.filter(o => ara ? subeler.includes(o.sube) && adUyar(o.ad, aranan) : o.sube === sube);
  const bulunan = new Set(ogr.map(o => o.id)), burada = o => ara ? bulunan.has(o.id) : o.sube === sube;
  const hucre = {}, say = [0, 0]; // bireysel etüt, Farklılaştırma çalışması
  for (const k of S.etutler) for (const o of k.ogrenciler || []) if (burada(o)) {
    const ders = DERS[k.ders] ? k.ders : 'İKİNCİ YABANCI DİL';
    const h = hucre[o.id] = hucre[o.id] || {}; (h[ders] = h[ders] || []).push(k); say[+nesMi(k)]++;
  }
  // Telefonda aranan öğrencinin etüdü ekran dışındaki sütunda kalıp yok sanılmasın: boş dersler gizlenir
  const dersler = gorunenDersler().filter(d => !(ara && !ekler && TEL.matches) || Object.values(hucre).some(h => h[d.k]));
  kok.innerHTML = `
    <div class="kart"><div class="satir ara"><div><h2 style="margin:0">${ara ? `Arama · ${esc(aranan)}` : `NES · ${esc(sube)}`}</h2><span class="bos" style="padding:0">${ogr.length} öğrenci · ${say[0]} bireysel etüt · ${say[1]} farklılaştırma çalışması</span></div>${ekler ? '<button type="button" class="btn primary" id="nesYeni">+ Farklılaştırma Çalışması</button>' : ''}</div>
      ${ara ? '<button type="button" class="btn small" id="araTemizle" style="margin:12px 0">← Sınıf Listesine Dön</button>' : sinifSecici(sube)}
      <div class="lejant"><span class="cip"><span>Bireysel etüt</span></span><span class="cip calis"><span>Farklılaştırma çalışması</span></span>
        <span>${ekler ? 'Bireysel etütler kendiliğinden gelir. Bunun dışında yaptığınız çalışmaları öğrencinin hücresindeki <b>+</b> ile ekleyin.' : 'Ayrıntı için etikete dokunun.'}</span></div>
      <div class="tablo-kap"><table class="nes"><thead><tr><th>No</th><th>Öğrenci</th>${dersler.map(d => `<th class="drs" style="--c:${renk(d.k)}">${esc(d.ad)}</th>`).join('')}<th>Toplam</th></tr></thead><tbody>
      ${ogr.map(o => { const h = hucre[o.id] || {}, top = [0, 0];
        const tdler = dersler.map(d => { const l = sirali(h[d.k] || []).reverse(); l.forEach(k => top[+nesMi(k)]++);
          return `<td ${ekler ? `class="hucre" data-ogr="${esc(o.id)}" data-ders="${esc(d.k)}" title="${esc(o.ad + ' · ' + d.ad + ': farklılaştırma çalışması ekle')}"` : 'class="oku"'}>${l.map(k => dersCip(k, kisaTarih(k.tarih) + ' ' + ilkAd(k.ogretmen))).join('')}${ekler ? '<span class="arti" aria-hidden="true">+</span>' : ''}</td>`; }).join('');
        return `<tr><td class="no">${o.no || ''}</td><td class="ogr">${esc(o.ad)}${ara ? ` <span class="etiket">${esc(o.sube)}</span>` : ''}</td>${tdler}<td class="top">${top[0] ? `<span title="Bireysel etüt">● ${top[0]}</span>` : ''}${top[1] ? `<span title="Farklılaştırma çalışması">✎ ${top[1]}</span>` : ''}</td></tr>`; }).join('')
        || (ara ? `<tr><td colspan="${dersler.length + 3}" class="bos">${kapsam() === 'duzey' ? esc(duzey()) + '. sınıflarda bu adla' : 'Bu adla'} öğrenci bulunamadı.</td></tr>` : '')}
      </tbody></table></div></div>`;
  if (ekler) E('nesYeni').addEventListener('click', () => kayitAc(null, { tur: 'nes' }));
  if (ara) E('araTemizle').addEventListener('click', () => { E('nesAra').value = ''; nesCiz(); });
  else sinifBagla(kok, sube);
  acmaBagla(kok);
  kok.querySelectorAll('td.hucre').forEach(td => td.addEventListener('click', () => {
    const o = S.ogrenciler.find(x => x.id === td.dataset.ogr), ders = td.dataset.ders;
    kayitAc(null, { ogrenciler: [o], ders, tur: 'nes' });
  }));
}

E('nesAra').addEventListener('input', () => nesCiz());

/* ---------- Bireysel ---------- */
function bireyselCiz() {
  const k0 = kapsam(); if (k0 !== 'hepsi' || !DERS_BOLUM(S.bolum)) S.bolum = k0 === 'bolum' ? bbBolum() : benimBolum();
  const kok = E('s-bireysel'), bolum = S.bolum;
  const kayit = S.etutler.filter(k => k.tur === 'bireysel' && !k.nesten && k.bolum === bolum);
  const adlar = [...new Set([...S.kadro.filter(k => k.bolum === bolum).map(k => k.ad), ...kayit.map(k => k.ogretmen)])]
    .sort((a, b) => a.localeCompare(b, 'tr'));
  if (k0 === 'ben') S.ogrtSec = S.benimAd;
  else if (S.ogrtSec === null || (S.ogrtSec && !adlar.includes(S.ogrtSec))) S.ogrtSec = ''; // '' = tüm öğretmenler
  const sec = S.ogrtSec, liste = sirali(kayit.filter(k => !sec || k.ogretmen === sec));
  const sayi = ad => kayit.filter(k => k.ogretmen === ad).length;
  kok.innerHTML = `
    ${k0 === 'hepsi' ? `<div class="secim-baslik" style="margin-top:0">Bölüm Seçin</div>
    <div class="alt-sekme" role="tablist" aria-label="Bölüm">${BOLUMLER.map(([k, ad]) => `<button role="tab" data-bolum="${k}" aria-selected="${k === bolum}">${ad}</button>`).join('')}</div>` : ''}
    <div class="kart">
      <div class="satir ara"><h2 style="margin:0">${esc(BOLUMLER.find(b => b[0] === bolum)[1])} · Bireysel Etütler</h2><button type="button" class="btn primary" id="biYeni">+ Bireysel Etüt</button></div>
      ${k0 === 'ben' ? '' : `<div class="ogrt-cipler" role="group" aria-label="Öğretmen" style="margin-top:12px">
        ${[['', 'Tüm Öğretmenler', kayit.length], ...adlar.map(a => [a, a, sayi(a)])].map(([v, ad, n]) => `<button type="button" data-ogrt="${esc(v)}" aria-pressed="${v === sec}">${esc(ad)}<b>${n}</b></button>`).join('')}
      </div>`}
      <div class="tablo-kap"><table class="etutler"><thead><tr><th>Tarih</th>${sec ? '' : '<th>Öğretmen</th>'}<th>Ders Saati</th><th>Şube</th><th>Öğrenciler</th><th>Öğrenci Sayısı</th><th>Ders</th><th>Süre</th><th>Alındığı Ders</th><th></th><th></th></tr></thead><tbody>
      ${liste.map(k => `<tr class="acilir" data-ac="${esc(k.id)}" tabindex="0"><td class="t">${tarihYaz(k.tarih)}</td>${sec ? '' : `<td class="ogr">${esc(k.ogretmen)}</td>`}<td class="b" data-b="Ders saati">${esc(k.saat)}</td><td class="sb">${esc([...new Set((k.ogrenciler || []).map(o => o.sube))].join(', '))}</td>
        <td class="o">${esc((k.ogrenciler || []).map(o => o.ad).join(', '))}</td><td class="say">${(k.ogrenciler || []).length}</td><td class="d">${dersCip(k, dersAd(k.ders))}</td><td class="b" data-b="Süre">${sureYaz(dersBirim(k))}</td><td class="b" data-b="Alındığı ders">${esc(k.alinanDers)}</td><td class="b">${notVar(k) ? '<span class="etiket n">Not</span>' : ''}</td><td class="islem">${duzenler(k) ? `<button type="button" class="btn danger" data-sil="${esc(k.id)}">Sil</button>` : ''}<span class="ac">Aç ›</span></td></tr>`).join('')
        || '<tr><td colspan="11" class="bos">Kayıt yok.</td></tr>'}
      </tbody>${liste.length ? `<tfoot><tr><td colspan="${sec ? 4 : 5}">Toplam · ${liste.length} etüt</td><td data-b="Öğrenci">${liste.reduce((t, k) => t + (k.ogrenciler || []).length, 0)}</td><td></td><td>${sureYaz(liste.reduce((t, k) => t + dersBirim(k), 0))}</td><td colspan="3"></td></tr></tfoot>` : ''}</table></div>
    </div>
    ${bolumOzetGorur(bolum) ? bolumOzet(bolum) : ''}`;
  kok.querySelectorAll('[data-bolum]').forEach(b => b.addEventListener('click', () => { S.bolum = b.dataset.bolum; S.ogrtSec = null; bireyselCiz(); }));
  kok.querySelectorAll('[data-ogrt]').forEach(b => b.addEventListener('click', () => { S.ogrtSec = b.dataset.ogrt; bireyselCiz(); }));
  const oz = E('ozDonem'); if (oz) oz.addEventListener('change', e => { S.ozDonem = e.target.value; bireyselCiz(); });
  E('biYeni').addEventListener('click', () => kayitAc(null, { tur: 'bireysel', ogretmen: S.tumYetki && sec ? sec : undefined }));
  acmaBagla(kok);
  kok.querySelectorAll('[data-sil]').forEach(b => {
    b.addEventListener('keydown', e => e.stopPropagation()); // Enter satırı da açmasın
    b.addEventListener('click', async e => {
      e.stopPropagation();
      if (!b.dataset.onay) { b.dataset.onay = '1'; b.textContent = 'Silinsin mi?'; return; }
      b.disabled = true; if (!await etutSil(bul(b.dataset.sil))) b.disabled = false;
    });
  });
}

/* ---------- Bölüm özeti: bölüm başkanı kendi bölümünü, yönetici ve müdür yardımcısı hepsini görür ---------- */
const bolumOzetGorur = bolum => kapsam() === 'hepsi' || bbBolum() === bolum;
// Süre ders birimiyle tutulur ('1', '0.5', '2'). Eski dakikalı kayıt: 20 dk ve altı yarım ders, gerisi ve boş 1 ders.
const dersBirim = k => { const n = parseFloat(String(k.sure || '').replace(',', '.')); return !n ? 1 : n >= 5 ? (n <= 20 ? 0.5 : 1) : n; };
const sureYaz = n => `${String(Math.round(n * 10) / 10).replace('.', ',')} ders`;
function bolumOzet(bolum) {
  const donem = S.ozDonem || 'hepsi', t = bugun(), d = new Date(); d.setDate(d.getDate() - (d.getDay() + 6) % 7);
  const bas = { hafta: yerelGun(d), ay: t.slice(0, 8) + '01', hepsi: '' }[donem];
  const kayit = S.etutler.filter(k => k.bolum === bolum && (k.tarih || '') >= bas);
  const ozet = (anahtar) => {
    const m = new Map();
    for (const k of kayit) { const a = anahtar(k); const x = m.get(a) || { n: 0, dk: 0, nes: 0, ogr: new Set(), son: '' };
      if (nesMi(k)) x.nes++; else { x.n++; x.dk += dersBirim(k); } (k.ogrenciler || []).forEach(o => x.ogr.add(o.id)); if ((k.tarih || '') > x.son) x.son = k.tarih; m.set(a, x); }
    return [...m.entries()].sort((a, b) => b[1].dk - a[1].dk || b[1].nes - a[1].nes || a[0].localeCompare(b[0], 'tr'));
  };
  const etut = kayit.filter(k => !nesMi(k)), toplamDk = etut.reduce((t, k) => t + dersBirim(k), 0), ogrSay = new Set(kayit.flatMap(k => (k.ogrenciler || []).map(o => o.id))).size;
  const kadroAdlar = S.kadro.filter(k => k.bolum === bolum).map(k => k.ad);
  const ogrt = ozet(k => k.ogretmen); kadroAdlar.forEach(a => { if (!ogrt.some(([x]) => x === a)) ogrt.push([a, { n: 0, dk: 0, nes: 0, ogr: new Set(), son: '' }]); });
  const satir = ([ad, x]) => `<tr><td>${esc(ad)}</td><td>${x.n}</td><td>${sureYaz(x.dk)}</td><td>${x.nes}</td><td>${x.ogr.size}</td><td>${tarihYaz(x.son) || '—'}</td></tr>`;
  const bas2 = ilk => `<thead><tr><th>${ilk}</th><th>Etüt</th><th>Toplam Ders</th><th>Farklılaştırma Çalışması</th><th>Öğrenci</th><th>Son Kayıt</th></tr></thead>`;
  return `<div class="kart ozet">
    <div class="satir ara"><h2 style="margin:0">${esc(BOLUMLER.find(b => b[0] === bolum)[1])} · Bölüm Özeti</h2>
      <select id="ozDonem" aria-label="Dönem">${[['hepsi', 'Tüm Kayıtlar'], ['ay', 'Bu Ay'], ['hafta', 'Bu Hafta']].map(([k, a]) => `<option value="${k}"${k === donem ? ' selected' : ''}>${a}</option>`).join('')}</select></div>
    <p class="ipucu">Süre ders olarak toplanır (yarım ders 0,5). Farklılaştırma çalışmaları ayrı sayılır.${etut.some(k => k.nesten) ? ` Eski NES tablosundan aktarılan ${etut.filter(k => k.nesten).length} etüt sayıya dahildir.` : ''}</p>
    <div class="sayilar"><div><b>${etut.length}</b><span>Toplam Etüt</span></div><div><b>${sureYaz(toplamDk)}</b><span>Toplam Ders</span></div><div><b>${kayit.length - etut.length}</b><span>Farklılaştırma Çalışması</span></div>
      <div><b>${ogrSay}</b><span>Farklı Öğrenci</span></div><div><b>${ogrt.filter(([, x]) => x.n).length}</b><span>Etüt Yapan Öğretmen</span></div></div>
    <h3>Derslere Göre</h3>
    <div class="tablo-kap"><table>${bas2('Ders')}<tbody>${ozet(k => dersAd(k.ders)).map(satir).join('') || '<tr><td colspan="6" class="bos">Kayıt yok.</td></tr>'}</tbody></table></div>
    <h3>Öğretmenlere Göre</h3>
    <div class="tablo-kap"><table>${bas2('Öğretmen')}<tbody>${ogrt.map(satir).join('') || '<tr><td colspan="6" class="bos">Kayıt yok.</td></tr>'}</tbody></table></div>
  </div>`;
}

/* ---------- Farklılaştırma çalışması: işaretlenen her çalışmanın açıklama kutusu açılır, işareti kaldırılanınki kaydedilmez ---------- */
const notVeri = () => { const tik = id => E(id).checked, yazi = (t, m) => tik(t) ? E(m).value.trim() : '';
  return { farklilastirma: yazi('farkVar', 'nFark'), ekCalisma: yazi('calisVar', 'nEk'), sbOdev: tik('sbOdev'), sbTakip: tik('sbOdev') && tik('sbTakip'), sbNot: yazi('sbOdev', 'sbNot'),
    ekOdevVar: tik('ekVar'), ekOdev: yazi('ekVar', 'nOdev') }; };

/* ================= Kayıt formu ================= */
const pen = E('kayitPen'), form = E('kayitForm');
E('kDers').innerHTML = DERSLER.map(d => `<option value="${esc(d.k)}">${esc(d.ad)}</option>`).join('');
const TEL = matchMedia('(max-width:700px)'); // index.html'deki telefon ölçüsüyle aynı
// Telefonda yazmadan doldurmak için öneri listeleri dokunmalı düğme olarak da çıkar (bilgisayarda gizli)
const hizli = [['kSaat', 'saatListe'], ['kAlinan', 'alinanListe']].map(([alan, liste]) => {
  const kutu = document.createElement('div'); kutu.className = 'hizli';
  kutu.innerHTML = [...E(liste).options].map(o => `<button type="button">${esc(o.value)}</button>`).join('');
  E(alan).after(kutu);
  const isaretle = () => kutu.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', norm(b.textContent) === norm(E(alan).value)));
  E(alan).addEventListener('input', isaretle);
  kutu.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return;
    E(alan).value = b.getAttribute('aria-pressed') === 'true' ? '' : b.textContent; isaretle(); });
  return { kutu, isaretle };
});
let duzenlenen = null, formTur = 'bireysel', secili = [], silOnay = false, salt = false;
function kayitAc(k, on = {}) {
  if (k === undefined) return;
  duzenlenen = k; silOnay = false;
  const v = k || {};
  const ogretmen = v.ogretmen || on.ogretmen || S.benimAd;
  const ders = v.ders || on.ders || kadroDersi(ogretmen) || (DERS[benimDers()] ? benimDers() : 'MATEMATİK');
  formTur = v.tur || on.tur || 'bireysel'; form.dataset.tur = formTur;
  const nes = formTur === 'nes';
  E('kayitBaslik').textContent = (k ? '' : 'Yeni ') + (nes ? 'Farklılaştırma Çalışması' : 'Bireysel Etüt');
  E('kOgretmen').value = ogretmen; E('kOgretmen').readOnly = !S.tumYetki;
  E('kDers').value = ders;
  E('kTarih').value = v.tarih || bugun(); E('kSaat').value = v.saat || ''; E('kSure').value = String(dersBirim(v)); E('kAlinan').value = v.alinanDers || '';
  const n = v.notlar || {};
  E('farkVar').checked = !!n.farklilastirma; E('calisVar').checked = !!n.ekCalisma;
  E('nFark').value = n.farklilastirma || ''; E('nEk').value = n.ekCalisma || ''; E('nOdev').value = n.ekOdev || '';
  // odevTur/odevDurum: önceki sürümün alanları
  E('sbOdev').checked = !!n.sbOdev || n.odevTur === 'Soru Bankası'; E('sbTakip').checked = !!n.sbTakip; E('sbNot').value = n.sbNot || '';
  E('ekVar').checked = !!n.ekOdevVar || !!n.ekOdev;
  secili = (v.ogrenciler || on.ogrenciler || []).filter(Boolean).map(o => ({ id: o.id, sube: o.sube, no: o.no, ad: o.ad }));
  const benim = benimSiniflar(), secenek = l => l.map(s => `<option>${s}</option>`).join('');
  E('kSube').innerHTML = '<option value="">Şube Seç</option>' + (benim.length ? `<optgroup label="Sınıflarım">${secenek(benim)}</optgroup><optgroup label="Diğer Sınıflar">${secenek(S.subeler.filter(s => !benim.includes(s)))}</optgroup>` : secenek(S.subeler));
  // Öğrencisi belli çalışmada liste kapalı başlar
  E('kSube').value = nes && secili.length ? '' : (secili[0] && secili[0].sube) || aktifSube(); E('kAra').value = '';
  salt = !!k && !duzenler(k); form.classList.toggle('salt', salt);
  form.querySelectorAll('input,select,textarea').forEach(el => el.disabled = salt);
  E('kSalt').hidden = !salt; E('kKaydet').hidden = salt; E('kSil').hidden = !k || salt; E('kSil').textContent = nes ? 'Çalışmayı Sil' : 'Etüdü Sil';
  hizli.forEach(x => { x.kutu.hidden = salt; x.isaretle(); });
  E('kNotlar').hidden = !nes && !notVar(v); // bireysel etüde not girilmez; eskiden girilmiş not kaybolmasın
  E('kNotYok').hidden = !salt || !!notVar(v);
  seciliCiz(); sonucCiz();
  pen.showModal(); pen.scrollTop = 0;
}
function seciliCiz() {
  E('kSecili').innerHTML = secili.map((o, i) => `<span>${esc(o.ad)} <small>${esc(o.sube)}</small>${salt ? '' : `<button type="button" data-cikar="${i}" aria-label="${esc(o.ad)} çıkar">×</button>`}</span>`).join('') || '<small class="bos" style="padding:0">Öğrenci seçilmedi.</small>';
  E('kSecili').querySelectorAll('[data-cikar]').forEach(b => b.addEventListener('click', () => { secili.splice(+b.dataset.cikar, 1); seciliCiz(); sonucCiz(); }));
}
function sonucCiz() {
  const q = E('kAra').value.trim(), sube = E('kSube').value;
  let l = q.length >= 2 ? S.ogrenciler.filter(o => adUyar(o.ad, q)) : sube ? S.ogrenciler.filter(o => o.sube === sube) : [];
  l = l.filter(o => !secili.some(s => s.id === o.id)).slice(0, 60);
  E('kSonuc').hidden = !l.length || salt;
  E('kSonuc').innerHTML = l.map(o => `<button type="button" data-ekle="${esc(o.id)}"><span>${esc(o.ad)}</span><small>${esc(o.sube)} · ${o.no || ''}</small></button>`).join('');
  E('kSonuc').querySelectorAll('[data-ekle]').forEach(b => b.addEventListener('click', () => {
    secili.push(S.ogrenciler.find(o => o.id === b.dataset.ekle)); seciliCiz(); sonucCiz(); if (!TEL.matches) E('kAra').focus(); // telefonda klavye açılmasın
  }));
}
E('kSube').addEventListener('change', sonucCiz);
E('kAra').addEventListener('input', sonucCiz);
E('kAra').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); const b = E('kSonuc').querySelector('button'); if (b) b.click(); } });
form.addEventListener('submit', async e => {
  e.preventDefault();
  const ogretmen = E('kOgretmen').value.trim().replace(/\s+/g, ' '), ders = E('kDers').value, tarih = E('kTarih').value;
  if (!ogretmen || !ders || !tarih) { tost('Öğretmen, ders ve tarih gerekli.'); return; }
  if (!secili.length) { tost('En az bir öğrenci seçin.'); E('kAra').focus(); return; }
  if (!S.tumYetki && ogretmen !== S.benimAd) { tost('Yalnızca kendi adınıza kayıt girebilirsiniz.'); return; }
  const nes = formTur === 'nes', notlar = notVeri();
  if ((E('farkVar').checked && !notlar.farklilastirma) || (E('calisVar').checked && !notlar.ekCalisma)) { tost('İşaretlediğiniz çalışmanın açıklamasını yazın.'); return; }
  if (nes && !notVar({ notlar })) { tost('Yaptığınız çalışmayı işaretleyin.'); return; }
  const veri = {
    tur: formTur, bolum: DERS[ders].bolum, ders, tarih, ogretmen,
    ...(duzenlenen && duzenlenen.nesten ? { nesten: false } : {}), // öğretmen tamamladı: artık olağan bireysel etüt
    ...(nes ? {} : { saat: E('kSaat').value.trim(), sure: E('kSure').value, alinanDers: E('kAlinan').value.trim() }),
    ...(E('kNotlar').hidden ? {} : { notlar }),
    ogrenciler: secili, duzeyler: [...new Set(secili.map(o => String(o.sube || '')[0]))].sort(),
    kontrol: false, kontrolNot: '', guncelleyen: S.ben.email, guncelleme: FV.serverTimestamp(),
  };
  E('kKaydet').disabled = true;
  try {
    const kol = db.collection('etutler'), yeni = { ...veri, olusturan: S.ben.email, olusturma: FV.serverTimestamp() };
    if (!duzenlenen) await kol.add(yeni);
    else if (['ogretmen', 'bolum', 'duzeyler'].every(a => String(duzenlenen[a]) === String(veri[a]))) await kol.doc(duzenlenen.id).update(veri);
    else { // Kaydı görenler değişti: eskisi silinip yenisi açılır, yoksa artık göremeyen kişinin cihazında eski hâli kalır
      const { id, ...eski } = duzenlenen, b = db.batch();
      b.update(kol.doc(id), { silindi: true, guncelleyen: S.ben.email, guncelleme: FV.serverTimestamp() });
      b.set(kol.doc(), { ...eski, ...yeni, olusturan: eski.olusturan || S.ben.email });
      await b.commit();
    }
    pen.close(); tost(nes ? 'Kaydedildi' : 'Kaydedildi. NES kısmında da görünür.');
  } catch (er) { tost('Kaydedilemedi (' + (er.code || er.message) + ')'); }
  E('kKaydet').disabled = false;
});
E('kSil').addEventListener('click', async () => {
  if (!silOnay) { silOnay = true; E('kSil').textContent = 'Silmek için tekrar basın'; return; }
  if (await etutSil(duzenlenen)) pen.close();
});

/* ================= Duyuru ================= */
// Öğretmen ve bölüm başkanına girişte çıkar. "Anladım" bu cihazda kapatır; "Kapat" bir sonraki girişte yeniden gösterir.
const DUYURU = 'duyuru-1';
let duyuruldu = false;
function duyuruAc() {
  if (duyuruldu || !['ben', 'bolum'].includes(kapsam()) || kal.al(DUYURU, '')) return;
  duyuruldu = true;
  const adres = (S.kadro.find(k => norm(k.ad) === 'BATIKAN ÖZTUNALI') || {}).email;
  E('duyuruAdres').textContent = adres ? ' (' + adres + ')' : '';
  setTimeout(() => { if (!document.querySelector('dialog[open]')) E('duyuruPen').showModal(); }, Math.max(0, 1400 - performance.now())); // açılış animasyonu bitsin
}
E('duyuruTamam').addEventListener('click', () => { kal.koy(DUYURU, '1'); E('duyuruPen').close(); });

/* ================= Geri bildirim ================= */
E('fbBtn').addEventListener('click', () => { E('fbMesaj').value = ''; E('fbPen').showModal(); });
E('fbForm').addEventListener('submit', async e => {
  e.preventDefault();
  const mesaj = E('fbMesaj').value.trim(); if (mesaj.length < 5) { tost('Lütfen mesajınızı yazın.'); return; }
  try { await db.collection('geribildirim').add({ ad: S.benimAd, email: S.ben.email, mesaj, at: FV.serverTimestamp() }); E('fbPen').close(); tost('Teşekkürler, iletildi'); }
  catch (er) { tost('Gönderilemedi (' + (er.code || er.message) + ')'); }
});

/* ================= Yönetici ================= */
const dersSec = (sec, ekstra = '') => `<select ${ekstra}>${DERSLER.map(d => `<option value="${esc(d.k)}"${d.k === sec ? ' selected' : ''}>${esc(d.ad)}</option>`).join('')}<option value="DİĞER"${sec === 'DİĞER' ? ' selected' : ''}>Diğer</option></select>`;
const rolSec = (sec, ekstra = '') => `<select ${ekstra}>${Object.entries(ROL).map(([k, a]) => `<option value="${k}"${k === sec ? ' selected' : ''}>${a}</option>`).join('')}</select>`;
const zaman = t => t && t.toDate ? t.toDate().toLocaleString('tr-TR', { dateStyle: 'short', timeStyle: 'short' }) : '';
E('yonBtn').addEventListener('click', () => { kadroCiz(); E('yonPen').showModal(); });
function yoneticiDinle() {
  db.collection('talepler').onSnapshot(qs => { S.talepler = qs.docs.map(d => ({ id: d.id, ...d.data() })); talepCiz(); }, hata);
  db.collection('uyeler').onSnapshot(qs => { S.uyeler = qs.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => a.ad.localeCompare(b.ad, 'tr')); uyeCiz(); }, hata);
  db.collection('geribildirim').orderBy('at', 'desc').limit(100).onSnapshot(qs => { S.fb = qs.docs.map(d => ({ id: d.id, ...d.data() })); fbCiz(); }, hata);
  db.collection('ayarlar').doc('bildirim').get().then(s => { E('bildirimEposta').value = s.exists ? (s.data().email || '') : ''; });
}
function talepCiz() {
  const n = S.talepler.length;
  [E('talepSayi'), E('talepSayi2')].forEach(r => { r.hidden = !n; r.textContent = n; });
  E('talepListe').innerHTML = S.talepler.map(t => `<div class="yon-satir" data-id="${esc(t.id)}">
      <div class="grow"><b>${esc(t.ad)}</b> <span class="etiket">${esc(ROL[t.gorev] || '')}</span><br><small>${esc(t.email)} · ${esc(dersAd(t.ders))} · ${zaman(t.at)}</small></div>
      <input value="${esc(kadroAdi(t.ad) || t.ad)}" list="kadroListe" aria-label="Sistemdeki adı" data-f="ad">${dersSec(t.ders, 'data-f="ders" aria-label="Branş"')}${rolSec(t.gorev, 'data-f="rol" aria-label="Rol"')}
      <button type="button" class="btn small primary" data-onay>Onayla</button><button type="button" class="btn small danger" data-red>Reddet</button></div>`).join('') || '<p class="bos">Bekleyen talep yok.</p>';
  E('talepListe').querySelectorAll('.yon-satir').forEach(r => {
    const t = S.talepler.find(x => x.id === r.dataset.id), f = k => r.querySelector(`[data-f="${k}"]`).value.trim().replace(/\s+/g, ' ');
    r.querySelector('[data-onay]').addEventListener('click', async () => {
      const ad = f('ad'), ders = f('ders'), rol = f('rol'), bolum = (DERS[ders] || {}).bolum || '';
      if (!ad) { tost('Ad boş olamaz'); return; }
      const b = db.batch();
      b.set(db.collection('uyeler').doc(t.id), { email: t.email, ad, ders, bolum, rol, at: FV.serverTimestamp(), onaylayan: S.ben.email });
      b.delete(db.collection('talepler').doc(t.id));
      if (rol !== 'my' && !S.kadro.some(k => k.ad === ad)) b.set(db.collection('ayarlar').doc('genel'), { kadro: [...S.kadro, { ad, ders, bolum }] }, { merge: true });
      try { await b.commit(); tost(ad + ' onaylandı'); } catch (e) { tost('İşlem yapılamadı (' + (e.code || e.message) + ')'); }
    });
    r.querySelector('[data-red]').addEventListener('click', async () => {
      try { await db.collection('talepler').doc(t.id).delete(); tost('Talep silindi'); } catch { tost('İşlem yapılamadı'); }
    });
  });
}
function uyeCiz() {
  E('uyeListe').innerHTML = S.uyeler.map(u => `<div class="yon-satir" data-id="${esc(u.id)}"><div class="grow"><b>${esc(u.ad)}</b><br><small>${esc(u.email)} · ${esc(dersAd(u.ders))}</small></div>
      ${rolSec(u.rol, 'data-f="rol" aria-label="Rol"')}<button type="button" class="btn small danger" data-kaldir>Erişimi Kaldır</button></div>`).join('') || '<p class="bos">Henüz onaylı kişi yok.</p>';
  E('uyeListe').querySelectorAll('.yon-satir').forEach(r => {
    const id = r.dataset.id;
    r.querySelector('[data-f="rol"]').addEventListener('change', async e => {
      try { await db.collection('uyeler').doc(id).update({ rol: e.target.value }); tost('Rol güncellendi'); } catch { tost('İşlem yapılamadı'); }
    });
    const b = r.querySelector('[data-kaldir]'); let onay = false;
    b.addEventListener('click', async () => {
      if (!onay) { onay = true; b.textContent = 'Emin misiniz? Tekrar basın'; return; }
      const u = S.uyeler.find(x => x.id === id), e = String(u.email || '').toLowerCase();
      // Kadroda işaretlenmezse kişi bir sonraki girişte kendiliğinden yeniden üye olurdu
      const kadro = S.kadro.map(k => String(k.email || '').toLowerCase() === e ? { ...k, erisimYok: true } : k);
      try { await db.collection('uyeler').doc(id).delete(); await db.collection('izinli').doc(e).delete();
        if (kadro.some(k => k.erisimYok)) await db.collection('ayarlar').doc('genel').set({ kadro }, { merge: true }); tost('Erişim kaldırıldı'); } catch { tost('İşlem yapılamadı'); }
    });
  });
}
let kadroTaslak = [];
function kadroCiz() { kadroTaslak = S.kadro.map(k => ({ ...k })); kadroTaslakCiz(); }
function kadroTaslakCiz() {
  E('kadroDuzen').innerHTML = kadroTaslak.map((k, i) => `<div class="yon-satir" data-i="${i}"><input value="${esc(k.ad)}" data-f="ad" aria-label="Ad soyad" class="grow">${dersSec(k.ders, 'data-f="ders" aria-label="Branş"')}<button type="button" class="btn small danger" data-sil>Sil</button></div>`).join('');
  E('kadroDuzen').querySelectorAll('.yon-satir').forEach(r => {
    const k = kadroTaslak[+r.dataset.i];
    r.querySelector('[data-f="ad"]').addEventListener('input', e => { k.ad = e.target.value; });
    r.querySelector('[data-f="ders"]').addEventListener('change', e => { k.ders = e.target.value; });
    r.querySelector('[data-sil]').addEventListener('click', () => { kadroTaslak.splice(+r.dataset.i, 1); kadroTaslakCiz(); });
  });
}
E('kadroEkle').addEventListener('click', () => { kadroTaslak.push({ ad: '', ders: 'MATEMATİK' }); kadroTaslakCiz(); E('kadroDuzen').lastElementChild.querySelector('input').focus(); });
// Kadrodaki her e-posta için izinli/{email}; kadrodan çıkan ya da erişimi kaldırılan (erisimYok) silinir
async function izinliEsitle(kadro) {
  const b = db.batch(), var_ = new Set();
  for (const k of kadro) { const e = String(k.email || '').trim().toLowerCase(); if (!e || k.erisimYok) continue;
    var_.add(e); b.set(db.collection('izinli').doc(e), { ad: k.ad, ders: k.ders || '', bolum: k.bolum || '', rol: k.rol || 'ogretmen', duzey: k.duzey || '' }); }
  (await db.collection('izinli').get()).forEach(d => { if (!var_.has(d.id)) b.delete(d.ref); });
  await b.commit();
}
E('kadroKaydet').addEventListener('click', async () => {
  const kadro = kadroTaslak.map(k => ({ ...k, ad: k.ad.trim().replace(/\s+/g, ' '), ders: k.ders, bolum: (DERS[k.ders] || {}).bolum || '' })).filter(k => k.ad);
  try { await db.collection('ayarlar').doc('genel').set({ kadro }, { merge: true }); await izinliEsitle(kadro); tost('Öğretmen listesi kaydedildi'); } catch (e) { tost('Kaydedilemedi (' + (e.code || e.message) + ')'); }
});
function fbCiz() {
  E('fbListe').innerHTML = S.fb.map(f => `<div class="yon-satir" data-id="${esc(f.id)}"><div class="grow"><b>${esc(f.ad)}</b> <small>${esc(f.email)} · ${zaman(f.at)}</small><br>${esc(f.mesaj)}</div><button type="button" class="btn small danger" data-sil>Sil</button></div>`).join('') || '<p class="bos">Geri Bildirim yok.</p>';
  E('fbListe').querySelectorAll('[data-sil]').forEach(b => b.addEventListener('click', async () => {
    try { await db.collection('geribildirim').doc(b.closest('.yon-satir').dataset.id).delete(); } catch { tost('İşlem yapılamadı'); }
  }));
}
E('bildirimKaydet').addEventListener('click', async () => {
  try { await db.collection('ayarlar').doc('bildirim').set({ email: E('bildirimEposta').value.trim() }); tost('Kaydedildi'); } catch { tost('Kaydedilemedi'); }
});

/* ================= Kurulum (PWA) ================= */

(() => {
  if (matchMedia('(display-mode: standalone)').matches || navigator.standalone === true) return; // zaten uygulama olarak açık
  const kutu = E('kurKutu'), ipucu = E('kurIpucu'), kurulu = () => kal.al('kurulu', '') === '1';
  const goster = v => { kutu.hidden = E('kurUst').hidden = !v; };
  let istem = null;
  ipucu.textContent = /iphone|ipad|ipod/i.test(navigator.userAgent)
    ? 'Safari\'de Paylaş düğmesine, sonra "Ana Ekrana Ekle"ye dokunun.'
    : 'Tarayıcı menüsünden (⋮) "Uygulamayı yükle" ya da "Ana ekrana ekle" seçeneğini seçin.';
  goster(!kurulu());
  // Tarayıcı bu olayı yalnız kurulu değilken gönderir; kaldırılmışsa kutu geri gelir
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); istem = e; kal.koy('kurulu', ''); goster(true); });
  window.addEventListener('appinstalled', () => { kal.koy('kurulu', '1'); goster(false); tost('Uygulama kuruldu. Simgesinden açabilirsiniz.', 5000); });
  document.querySelectorAll('[data-kur]').forEach(b => b.addEventListener('click', () => {
    if (istem) { istem.prompt(); istem = null; return; } // istem bir kez kullanılır; vazgeçilirse tarayıcı yenisini gönderir
    if (b.id === 'kurUst') tost(ipucu.textContent, 8000); else ipucu.hidden = !ipucu.hidden;
  }));
})();
})();
