// AI di perangkat: asisten tanya-jawab bahasa Indonesia tentang data toko.
// Pemahaman bahasa (NLU) ringan: normalisasi + kamus sinonim/singkatan + skor kata kunci + pencocokan nama menu (fuzzy).
// Jawaban selalu dihitung dari data toko memakai rumus calc.js (tidak mengarang angka). Tanpa internet.
import { addDays, labelRentang } from '../tanggal.js';
import { formatRupiah as rp, formatPersen, formatAngka } from '../format.js';
import { ringkasPeriode, perubahanPersen, hitungHPP, hitungMargin, simulasiPorsi, tarifTertinggi, CHANNELS, PLATFORM, LABEL_CHANNEL, selesai } from '../calc.js';
import { klasifikasiMenu, KUADRAN } from '../menuEngineering.js';
import { hitungKas } from '../kas.js';
import { hitungBEP, ringkasKasbon } from '../pembukuan.js';
import { prediksiPenjualan, saranBelanja } from './prediksi.js';
import { deteksiKejanggalan } from './anomali.js';
import { saranHarga, saranPaket } from './saran.js';

const SINGKATAN = { brp: 'berapa', brapa: 'berapa', gmn: 'bagaimana', gimana: 'bagaimana', untg: 'untung', omset: 'omzet', omsetnya: 'omzet', omzetnya: 'omzet', hr: 'hari', mgg: 'minggu', bln: 'bulan', yg: 'yang', gk: 'tidak', gak: 'tidak', ga: 'tidak', nggak: 'tidak', tdk: 'tidak', dgn: 'dengan', utk: 'untuk', laku: 'laku', laris: 'laris', kmrn: 'kemarin', kemaren: 'kemarin', skrg: 'sekarang', pekan: 'minggu', profit: 'untung', cuan: 'untung', duit: 'uang', bgt: 'banget', hpp: 'hpp', menu2: 'menu' };
const BUANG = new Set(['apa', 'yang', 'di', 'ke', 'dari', 'ini', 'itu', 'saya', 'aku', 'kita', 'toko', 'dong', 'ya', 'kah', 'sih', 'nih', 'tolong', 'coba', 'berapa', 'bagaimana', 'dan', 'atau', 'untuk', 'dengan', 'ada', 'tidak', 'mana', 'paling', 'menu']);

/** Normalisasi kalimat: huruf kecil, buang tanda baca, ganti singkatan, buang akhiran -nya/-kah/-lah. */
export function normalisasi(teks) {
  return String(teks || '').toLowerCase().replace(/[^\p{L}\p{N}\s%]/gu, ' ').split(/\s+/).filter(Boolean)
    .map((w) => SINGKATAN[w] || w).map((w) => (w.length > 5 ? w.replace(/(nya|kah|lah)$/, '') : w)).map((w) => SINGKATAN[w] || w).join(' ');
}

const INTENT = {
  untung: ['untung', 'laba', 'rugi', 'keuntungan', 'hasil bersih', 'pendapatan bersih'],
  omzet: ['omzet', 'penjualan', 'pendapatan', 'pemasukan', 'jualan', 'penghasilan', 'uang masuk', 'terjual'],
  modal: ['modal', 'hpp', 'biaya bahan'],
  opex: ['opex', 'pengeluaran', 'biaya harian', 'biaya operasional', 'biaya'],
  komisi: ['komisi', 'potongan', 'ojol', 'gofood', 'grabfood', 'shopeefood'],
  terlaris: ['terlaris', 'laku', 'laris', 'favorit', 'best seller', 'banyak dibeli', 'populer', 'andalan'],
  sepi: ['kurang laku', 'tidak laku', 'sedikit', 'sepi', 'jarang'],
  menuEng: ['jebakan', 'bintang', 'potensial', 'dievaluasi', 'menu engineering', 'kuadran'],
  prediksi: ['besok', 'prediksi', 'perkiraan', 'ramal', 'minggu depan', 'stok', 'siapkan', 'belanja bahan', 'persiapan', 'perlu beli', 'kulakan'],
  harga: ['harga', 'naikkan', 'naikin', 'mahal', 'murah', 'margin', 'atur harga', 'naik harga'],
  paket: ['paket', 'bundling', 'bundle', 'combo', 'promo', 'dibeli bersama'],
  kas: ['kas', 'laci', 'selisih', 'tutup kasir', 'uang tunai', 'kembalian', 'petty cash'],
  kasbon: ['kasbon', 'utang', 'hutang', 'piutang', 'tempo', 'tagihan', 'belum lunas', 'cicilan'],
  bep: ['bep', 'balik modal', 'impas', 'break even', 'target harian', 'beban rutin', 'sewa'],
  channel: ['channel', 'offline', 'online', 'qris', 'platform', 'aplikasi'],
  jam: ['jam', 'ramai', 'sibuk', 'pukul', 'waktu ramai'],
  janggal: ['janggal', 'aneh', 'curang', 'void', 'anomali', 'mencurigakan', 'kecurangan', 'masalah', 'bocor'],
  banding: ['banding', 'dibanding', 'vs', 'perbandingan', 'naik atau turun', 'minggu lalu'],
  transaksi: ['transaksi', 'pembeli', 'pelanggan', 'struk', 'order'],
  bantuan: ['bisa apa', 'bantuan', 'help', 'contoh', 'cara pakai'],
};

/** Skor setiap niat (intent) berdasarkan kata kunci; frasa lebih panjang berbobot lebih besar. */
export function skorNiat(norm) {
  const t = ` ${norm} `;
  const skor = {};
  for (const [nama, kata] of Object.entries(INTENT)) {
    let s = 0;
    for (const k of kata) if (t.includes(` ${k} `) || (k.length >= 5 && t.includes(k))) s += k.split(' ').length;
    if (s) skor[nama] = s;
  }
  return skor;
}

/** Jarak Levenshtein kecil untuk salah ketik nama menu. */
function lev(a, b) {
  if (Math.abs(a.length - b.length) > 2) return 9;
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}
const kataMirip = (a, b) => a === b || (a.length >= 4 && b.length >= 4 && (a.startsWith(b) || b.startsWith(a))) || (a.length >= 5 && b.length >= 5 && lev(a, b) <= 1);

/** Cari menu yang disebut dalam kalimat (fuzzy). */
export function cariProduk(norm, produk) {
  const kata = norm.split(' ').filter((w) => w.length >= 3 && !BUANG.has(w));
  let best = null, skor = 0;
  for (const p of produk) {
    const namaKata = normalisasi(p.nama).split(' ').filter((w) => w.length >= 3);
    if (!namaKata.length) continue;
    const cocok = namaKata.filter((nk) => kata.some((w) => kataMirip(w, nk))).length;
    const s = cocok / namaKata.length + (norm.includes(normalisasi(p.nama)) ? 1 : 0) + cocok * 0.05;
    if (cocok && s > skor) { skor = s; best = p; }
  }
  return skor >= 0.5 ? best : null;
}

/** Baca periode dari kalimat. */
export function bacaPeriode(norm, today, bawaan = 'hari') {
  const t = ` ${norm} `;
  if (/ minggu lalu /.test(t)) return { start: addDays(today, -13), end: addDays(today, -7), label: 'minggu lalu' };
  if (/ kemarin /.test(t)) return { start: addDays(today, -1), end: addDays(today, -1), label: 'kemarin' };
  if (/ (bulan ini|sebulan|30 hari|bulan) /.test(t)) return { start: addDays(today, -29), end: today, label: '30 hari terakhir' };
  if (/ (minggu ini|seminggu|7 hari|minggu) /.test(t)) return { start: addDays(today, -6), end: today, label: '7 hari terakhir' };
  if (/ (hari ini|sekarang|tadi) /.test(t)) return { start: today, end: today, label: 'hari ini' };
  if (bawaan === '7') return { start: addDays(today, -6), end: today, label: '7 hari terakhir' };
  return { start: today, end: today, label: 'hari ini' };
}

const CONTOH = ['Untung hari ini berapa?', 'Menu apa paling laku minggu ini?', 'Prediksi penjualan besok', 'Harga apa yang perlu dinaikkan?', 'Ada transaksi janggal?', 'Bandingkan minggu ini dengan minggu lalu'];

/**
 * Jawab pertanyaan pemilik.
 * @returns {{baris:string[], saran:string[], aksi?:{label:string, ke:string, produkId?:string}, niat:string}}
 */
export function jawab(pertanyaan, data, today) {
  const norm = normalisasi(pertanyaan);
  if (!norm) return { niat: 'kosong', baris: ['Tulis pertanyaan tentang toko Anda.'], saran: CONTOH.slice(0, 3) };
  const skor = skorNiat(norm);
  const produk = cariProduk(norm, data.produk);
  let niat = Object.entries(skor).sort((a, b) => b[1] - a[1])[0]?.[0] || null;
  if (skor.prediksi && /besok|prediksi|perkiraan|ramal|depan|stok|siapkan|belanja|kulakan/.test(norm)) niat = 'prediksi';
  if (skor.banding && (skor.untung || skor.omzet || /banding|vs/.test(norm))) niat = 'banding';
  if (skor.janggal) niat = 'janggal';
  if (produk && (!niat || ['harga', 'untung', 'modal', 'terlaris', 'omzet'].includes(niat))) niat = 'produk';
  if (!data.produk.length && niat !== 'bantuan') return { niat: 'kosong', baris: ['Katalog masih kosong. Tambahkan menu dan rincian bahannya di Kalkulator HPP dulu, setelah itu saya bisa menghitung untung, menu terlaris, dan prediksi.'], saran: [], aksi: { label: 'Tambah Menu', ke: 'hpp' } };
  const fn = PENJAWAB[niat] || PENJAWAB.bantuan;
  return { niat: niat || 'bantuan', ...fn({ norm, data, today, produk }) };
}

const pct = (a, b) => (b ? formatPersen((a / b) * 100, 0) : '0%');
function arah(kini, lalu) {
  const p = perubahanPersen(kini, lalu);
  if (p == null) return '';
  return ` (${p >= 0 ? 'naik' : 'turun'} ${formatPersen(Math.abs(p), 0)} dari periode sebelumnya)`;
}
function sebelum(per) {
  const n = Math.round((new Date(`${per.end}T12:00:00Z`) - new Date(`${per.start}T12:00:00Z`)) / 864e5) + 1;
  return { start: addDays(per.start, -n), end: addDays(per.start, -1) };
}
function volumeMenu(data, start, end, kanal) {
  const v = new Map(data.produk.map((p) => [p.id, 0]));
  for (const t of data.transaksi) {
    if (!selesai(t) || t.tanggal < start || t.tanggal > end) continue;
    if (kanal === 'online' && !PLATFORM.includes(t.channel)) continue;
    if (kanal === 'offline' && t.channel !== 'offline') continue;
    for (const i of t.items) if (v.has(i.produkId)) v.set(i.produkId, v.get(i.produkId) + i.qty);
  }
  return data.produk.map((p) => ({ p, v: v.get(p.id) })).sort((a, b) => b.v - a.v);
}

const PENJAWAB = {
  untung({ norm, data, today }) {
    const per = bacaPeriode(norm, today);
    const r = ringkasPeriode(data.transaksi, data.opex, per.start, per.end);
    const s = sebelum(per); const l = ringkasPeriode(data.transaksi, data.opex, s.start, s.end);
    return {
      baris: [
        r.labaBersih >= 0 ? `Untung bersih ${per.label}: ${rp(r.labaBersih)}${arah(r.labaBersih, l.labaBersih)}.` : `${per.label[0].toUpperCase() + per.label.slice(1)} masih rugi ${rp(-r.labaBersih)}.`,
        `• Omzet ${rp(r.omzet)} dari ${r.jumlah} transaksi`, `• Modal bahan (HPP) -${rp(r.hpp)}`, `• Potongan aplikasi -${rp(r.komisi)}`, `• Biaya harian (opex) -${rp(r.opex)}`,
        r.omzet ? `Dari setiap Rp 100 omzet, yang jadi untung bersih Rp ${Math.round((r.labaBersih / r.omzet) * 100)}.` : 'Belum ada penjualan di periode ini.',
      ], saran: ['Untung minggu ini?', 'Kenapa untungnya kecil?', 'Harga apa yang perlu dinaikkan?'],
    };
  },
  omzet({ norm, data, today }) {
    const per = bacaPeriode(norm, today);
    const r = ringkasPeriode(data.transaksi, data.opex, per.start, per.end);
    const s = sebelum(per); const l = ringkasPeriode(data.transaksi, data.opex, s.start, s.end);
    const ch = CHANNELS.map((c) => [c, r.perChannel[c].omzet]).filter((x) => x[1]).sort((a, b) => b[1] - a[1]);
    return { baris: [`Omzet ${per.label}: ${rp(r.omzet)}${arah(r.omzet, l.omzet)}.`, `${r.jumlah} transaksi, rata-rata ${rp(r.rataRata)} per transaksi, ${formatAngka(r.qty)} porsi.`, ...ch.map(([c, v]) => `• ${LABEL_CHANNEL[c]}: ${rp(v)} (${pct(v, r.omzet)})`)], saran: ['Untungnya berapa?', 'Jam paling ramai?', 'Channel mana paling untung?'] };
  },
  modal({ norm, data, today }) {
    const per = bacaPeriode(norm, today);
    const r = ringkasPeriode(data.transaksi, data.opex, per.start, per.end);
    const mahal = [...data.produk].sort((a, b) => hitungHPP(b) - hitungHPP(a)).slice(0, 3);
    return { baris: [`Modal bahan terpakai ${per.label}: ${rp(r.hpp)}, yaitu ${pct(r.hpp, r.omzet)} dari omzet.`, 'Menu dengan modal per porsi terbesar:', ...mahal.map((p) => `• ${p.nama}: ${rp(hitungHPP(p))} per porsi`)], saran: ['Harga apa yang perlu dinaikkan?', 'Prediksi belanja bahan besok'] };
  },
  opex({ norm, data, today }) {
    const per = bacaPeriode(norm, today);
    const list = data.opex.filter((o) => o.tanggal >= per.start && o.tanggal <= per.end).sort((a, b) => b.nominal - a.nominal);
    const total = list.reduce((a, o) => a + o.nominal, 0);
    const r = ringkasPeriode(data.transaksi, data.opex, per.start, per.end);
    return { baris: [`Biaya harian (opex) ${per.label}: ${rp(total)}${r.omzet ? `, ${pct(total, r.omzet)} dari omzet` : ''}.`, ...list.slice(0, 5).map((o) => `• ${o.nama}: ${rp(o.nominal)} (${o.metode === 'tunai' ? 'tunai' : 'non-tunai'})`), !list.length ? 'Belum ada biaya yang dicatat. Catat di Riwayat → Opex agar untung bersih jujur.' : ''].filter(Boolean), saran: ['Untung bersih minggu ini?'], aksi: { label: 'Catat Opex', ke: 'riwayat' } };
  },
  komisi({ norm, data, today }) {
    const per = bacaPeriode(norm, today, '7');
    const r = ringkasPeriode(data.transaksi, data.opex, per.start, per.end);
    const on = PLATFORM.reduce((a, c) => a + r.perChannel[c].omzet, 0);
    return { baris: [`Potongan aplikasi ${per.label}: ${rp(r.komisi)}, memakan ${pct(r.komisi, on)} dari omzet online ${rp(on)}.`, ...PLATFORM.filter((c) => r.perChannel[c].jumlah).map((c) => `• ${LABEL_CHANNEL[c]}: omzet ${rp(r.perChannel[c].omzet)}, potongan ${rp(r.perChannel[c].komisi)}, untung ${rp(r.perChannel[c].labaKotor)}`), 'Pastikan harga online sudah dinaikkan untuk menutup potongan ini.'], saran: ['Harga apa yang perlu dinaikkan?', 'Channel mana paling untung?'] };
  },
  terlaris({ norm, data, today }) {
    const per = bacaPeriode(norm, today, '7');
    const kanal = /online|ojol|gofood|grabfood|shopeefood/.test(norm) ? 'online' : /offline|kasir/.test(norm) ? 'offline' : null;
    const v = volumeMenu(data, per.start, per.end, kanal).filter((x) => x.v > 0);
    if (!v.length) return { baris: [`Belum ada penjualan ${per.label}${kanal ? ` di ${kanal}` : ''}.`], saran: ['Menu paling laku 30 hari?'] };
    return { baris: [`Menu terlaris ${per.label}${kanal ? ` (${kanal})` : ''}:`, ...v.slice(0, 5).map((x, i) => `${i + 1}. ${x.p.nama}: ${formatAngka(x.v)} porsi, untung ${rp(x.p.hargaOffline - hitungHPP(x.p))}/porsi`)], saran: ['Menu mana yang jebakan?', 'Menu apa yang kurang laku?', 'Prediksi penjualan besok'] };
  },
  sepi({ norm, data, today }) {
    const per = bacaPeriode(norm, today, '7');
    const v = volumeMenu(data, per.start, per.end).reverse().slice(0, 3);
    return { baris: [`Menu paling jarang dibeli ${per.label}:`, ...v.map((x) => `• ${x.p.nama}: ${formatAngka(x.v)} porsi, margin ${formatPersen(hitungMargin(x.p.hargaOffline, hitungHPP(x.p)))}`), 'Menu jarang laku tapi untung tebal cocok dijadikan paket; yang untungnya tipis sebaiknya dievaluasi.'], saran: ['Saran paket bundling', 'Menu mana yang jebakan?'] };
  },
  menuEng({ data, today }) {
    const me = klasifikasiMenu(data.produk, data.transaksi, addDays(today, -6), today, data.pengaturan.ambangMarginTipis);
    if (me.kosong) return { baris: ['Belum ada penjualan 7 hari terakhir, jadi menu belum bisa dikelompokkan.'], saran: [] };
    return { baris: ['Pengelompokan menu 7 hari terakhir (aturan 70% Kasavana-Smith):', ...Object.keys(KUADRAN).map((k) => { const isi = me.hasil.filter((h) => h.kuadran === k); return isi.length ? `• ${KUADRAN[k].label}: ${isi.map((h) => h.nama).join(', ')}` : null; }).filter(Boolean), `Saran untuk Menu Jebakan: ${KUADRAN.jebakan.saran}`], saran: ['Harga apa yang perlu dinaikkan?', 'Saran paket bundling'], aksi: { label: 'Buka Dashboard', ke: 'dashboard' } };
  },
  prediksi({ norm, data, today }) {
    const h = /minggu depan|seminggu|7 hari/.test(norm) ? 7 : 1;
    const r = prediksiPenjualan(data, today, h);
    if (!r.cukup) return { baris: [`Prediksi butuh riwayat penjualan minimal 5 hari. Saat ini baru ${r.hariData} hari; kurang ${r.butuh} hari lagi.`], saran: ['Menu paling laku minggu ini?'] };
    const bel = saranBelanja(data, r).slice(0, 5);
    return {
      baris: [
        `Perkiraan ${h === 1 ? 'besok' : '7 hari ke depan'}: sekitar ${Math.round(r.totalPorsi)} porsi, omzet sekitar ${rp(Math.round(r.totalOmzet / 1000) * 1000)}.`,
        ...r.menu.filter((m) => m.porsi >= 0.5).slice(0, 5).map((m) => `• ${m.nama}: ${Math.round(m.porsi)} porsi (kisaran ${Math.floor(m.bawah)}–${Math.ceil(m.atas)})`),
        bel.length ? `Siapkan bahan senilai sekitar ${rp(bel.reduce((a, b) => a + b.biaya, 0))}, terbesar: ${bel.slice(0, 3).map((b) => b.nama).join(', ')}.` : '',
        r.akurasi != null ? `Akurasi uji 7 hari terakhir: ${formatPersen(r.akurasi * 100, 0)}. Anggap ini perkiraan, bukan kepastian.` : '',
        r.hariData < 14 ? `Data baru ${r.hariData} hari; perkiraan makin tepat setelah 2–4 minggu pencatatan.` : '',
      ].filter(Boolean), saran: h === 1 ? ['Prediksi minggu depan', 'Belanja bahan apa saja?'] : ['Prediksi besok'],
    };
  },
  harga({ data, today }) {
    const s = saranHarga(data, today).slice(0, 4);
    if (!s.length) return { baris: ['Semua harga sudah di atas batas margin dan harga online sudah menutup potongan aplikasi. Bagus!'], saran: ['Saran paket bundling'] };
    return { baris: ['Saran harga dari data penjualan Anda:', ...s.map((x) => `• ${x.nama}: ${x.jenis === 'promo' ? 'promosikan' : `${rp(x.hargaLama)} → ${rp(x.hargaBaru)}`}. ${x.alasan}${x.dampakMinggu ? ` Perkiraan tambahan untung ${rp(x.dampakMinggu.hati)}–${rp(x.dampakMinggu.optimis)} per minggu.` : ''}`)], saran: ['Saran paket bundling', 'Menu mana yang jebakan?'], aksi: s[0].jenis !== 'promo' ? { label: `Atur Harga ${s[0].nama}`, ke: 'hpp', produkId: s[0].id } : undefined };
  },
  paket({ data, today }) {
    const s = saranPaket(data, today);
    if (!s.length) return { baris: ['Belum ada pasangan menu yang cukup sering dibeli bersama (butuh minimal 3 kali dalam 30 hari dan 10 transaksi).'], saran: ['Menu apa yang kurang laku?'] };
    return { baris: ['Pasangan menu yang sering dibeli bersama (30 hari):', ...s.map((x) => `• ${x.namaA} + ${x.namaB}: dibeli bersama ${x.bersama} kali (${formatAngka(Math.round(x.lift * 10) / 10)}× lebih sering dari kebetulan). Paket ${rp(x.hargaPaket)} (normal ${rp(x.hargaNormal)}), untung ${rp(x.untung)}, margin ${formatPersen(x.margin)}.`)], saran: ['Harga apa yang perlu dinaikkan?'] };
  },
  kas({ data, today }) {
    const k = hitungKas({ tanggal: today, modalAwal: data.pengaturan.modalAwalLaci, uangFisik: 0, transaksi: data.transaksi, opex: data.opex, kasLaci: data.kasLaci, kasbon: data.kasbon });
    const tk = [...data.tutupKas].sort((a, b) => b.tanggal.localeCompare(a.tanggal))[0];
    return {
      baris: [
        `Saat ini seharusnya ada ${rp(k.ekspektasi)} di laci: modal awal ${rp(k.modalAwal)} + tunai ${rp(k.totalTunai)}${k.totalKasMasuk ? ` + kas masuk ${rp(k.totalKasMasuk)}` : ''}${k.totalBayarPiutangTunai ? ` + bayar kasbon ${rp(k.totalBayarPiutangTunai)}` : ''} - opex tunai ${rp(k.totalOpexTunai)}${k.totalKasKeluar ? ` - petty cash ${rp(k.totalKasKeluar)}` : ''}.`,
        `QRIS ${rp(k.totalQris)} masuk rekening dan online ${rp(k.totalOnline)} masuk akun aplikasi (tidak di laci).`,
        tk ? `Tutup kasir terakhir (${labelRentang(tk.tanggal, tk.tanggal)}): ${tk.status}${tk.selisih ? ` ${rp(tk.selisih)}` : ''}.` : 'Belum pernah tutup kasir.',
      ],
      saran: ['Ada transaksi janggal?', 'Siapa saja yang masih kasbon?'],
      aksi: { label: 'Tutup Kasir', ke: 'riwayat' },
    };
  },
  kasbon({ data, today }) {
    const kb = ringkasKasbon(data.kasbon, today);
    const aktif = (data.kasbon || []).filter((x) => x.status !== 'batal' && x.status !== 'lunas');
    if (!aktif.length) return { baris: ['Tidak ada piutang kasbon maupun utang supplier yang belum lunas. Arus kas bersih!'], saran: ['Target BEP hari ini berapa?'], aksi: { label: 'Buka Kasbon', ke: 'pembukuan' } };
    return {
      baris: [
        `Piutang pelanggan (kasbon) belum lunas: ${rp(kb.sisaPiutang)} (${kb.jumlahPiutangAktif} pelanggan).`,
        `Utang supplier (tempo) belum lunas: ${rp(kb.sisaUtang)} (${kb.jumlahUtangAktif} tagihan).`,
        kb.terlambat.length ? `Perhatian: ${kb.terlambat.length} catatan sudah lewat jatuh tempo (${kb.terlambat.slice(0, 2).map((x) => `${x.namaPihak} ${rp(x.sisa)}`).join(', ')}).` : 'Belum ada tagihan yang lewat jatuh tempo.',
      ],
      saran: ['Untung hari ini berapa?', 'Uang di laci harusnya berapa?'],
      aksi: { label: 'Buka Buku Kasbon', ke: 'pembukuan' },
    };
  },
  bep({ data, today }) {
    const b = hitungBEP(data, today);
    if (!b.bisaHitung) return { baris: ['Target BEP belum bisa dihitung. Tambahkan beban rutin bulanan (sewa, gaji, listrik) di Pembukuan → Beban Rutin & BEP.'], saran: ['Untung minggu ini?'], aksi: { label: 'Atur Beban Rutin', ke: 'pembukuan' } };
    return {
      baris: [
        `Target balik modal (BEP) harian: omzet ${rp(b.bepOmzetHarian)} atau sekitar ${formatAngka(b.bepPorsiHarian)} porsi/hari.`,
        `Target BEP bulanan (${b.hariKerja} hari): ${rp(b.bepOmzetBulanan)} untuk menutup beban tetap ${rp(b.totalTetapBulanan)}/bulan.`,
        b.tercapaiHari
          ? `Hari ini sudah tercapai! Omzet ${rp(b.omzetHariIni)} (surplus +${rp(b.surplusOmzetHari)} di atas BEP harian).`
          : `Progres hari ini ${formatPersen(b.progresHariPersen, 0)} (${rp(b.omzetHariIni)}). Kurang ${rp(b.kurangOmzetHari)} atau ± ${formatAngka(b.kurangPorsiHari)} porsi lagi untuk balik modal hari ini.`,
      ],
      saran: ['Untung hari ini berapa?', 'Harga apa yang perlu dinaikkan?'],
      aksi: { label: 'Lihat BEP & Laba Rugi', ke: 'pembukuan' },
    };
  },
  channel({ norm, data, today }) {
    const per = bacaPeriode(norm, today, '7');
    const r = ringkasPeriode(data.transaksi, data.opex, per.start, per.end);
    const ch = CHANNELS.filter((c) => r.perChannel[c].jumlah).map((c) => ({ c, ...r.perChannel[c], per: r.perChannel[c].labaKotor / r.perChannel[c].jumlah })).sort((a, b) => b.per - a.per);
    if (!ch.length) return { baris: [`Belum ada penjualan ${per.label}.`], saran: [] };
    return { baris: [`Untung per transaksi menurut channel (${per.label}):`, ...ch.map((x) => `• ${LABEL_CHANNEL[x.c]}: ${rp(x.per)} per transaksi (${x.jumlah} trx, total untung ${rp(x.labaKotor)})`)], saran: ['Potongan aplikasi minggu ini?'] };
  },
  jam({ norm, data, today }) {
    const per = bacaPeriode(norm, today, '7');
    const r = ringkasPeriode(data.transaksi, data.opex, per.start, per.end);
    const top = r.perJam.map((v, h) => ({ h, n: v.jumlah, o: v.omzet })).filter((x) => x.n).sort((a, b) => b.n - a.n).slice(0, 3);
    if (!top.length) return { baris: [`Belum ada transaksi ${per.label}.`], saran: [] };
    return { baris: [`Jam paling ramai ${per.label}:`, ...top.map((x) => `• ${String(x.h).padStart(2, '0')}.00–${String(x.h + 1).padStart(2, '0')}.00: ${x.n} transaksi, omzet ${rp(x.o)}`), 'Siapkan bahan dan tenaga sebelum jam-jam itu.'], saran: ['Prediksi penjualan besok'] };
  },
  janggal({ data, today }) {
    const a = deteksiKejanggalan(data, today);
    if (!a.length) return { baris: ['Tidak ditemukan pola janggal dalam 7–14 hari terakhir: omzet, void, diskon, dan kas laci terlihat wajar.'], saran: ['Untung hari ini?'] };
    return { baris: [`Ditemukan ${a.length} hal yang perlu dicek:`, ...a.slice(0, 5).map((x) => `• ${x.judul}. ${x.detail}`)], saran: ['Uang di laci seharusnya berapa?'], aksi: { label: 'Buka Riwayat', ke: 'riwayat' } };
  },
  banding({ data, today }) {
    const kini = ringkasPeriode(data.transaksi, data.opex, addDays(today, -6), today);
    const lalu = ringkasPeriode(data.transaksi, data.opex, addDays(today, -13), addDays(today, -7));
    const baris = (l, a, b) => `• ${l}: ${rp(a)} vs ${rp(b)}${perubahanPersen(a, b) == null ? '' : ` (${perubahanPersen(a, b) >= 0 ? '+' : ''}${formatPersen(perubahanPersen(a, b), 0)})`}`;
    return { baris: ['7 hari terakhir dibanding 7 hari sebelumnya:', baris('Omzet', kini.omzet, lalu.omzet), baris('Untung bersih', kini.labaBersih, lalu.labaBersih), baris('Potongan aplikasi', kini.komisi, lalu.komisi), baris('Biaya harian', kini.opex, lalu.opex), `• Transaksi: ${kini.jumlah} vs ${lalu.jumlah}`], saran: ['Menu paling laku minggu ini?'] };
  },
  transaksi({ norm, data, today }) {
    const per = bacaPeriode(norm, today);
    const list = data.transaksi.filter((t) => t.tanggal >= per.start && t.tanggal <= per.end);
    const v = list.filter((t) => t.status === 'void');
    return { baris: [`${list.length - v.length} transaksi selesai ${per.label}${v.length ? `, ${v.length} di-void` : ''}.`, ...CHANNELS.map((c) => [c, list.filter((t) => t.channel === c && selesai(t)).length]).filter((x) => x[1]).map(([c, n]) => `• ${LABEL_CHANNEL[c]}: ${n}`)], saran: ['Omzet hari ini?'], aksi: { label: 'Buka Riwayat', ke: 'riwayat' } };
  },
  produk({ data, today, produk: p }) {
    const hpp = hitungHPP(p);
    const k = tarifTertinggi(data.pengaturan);
    const off = simulasiPorsi(p.hargaOffline, hpp, 0), on = simulasiPorsi(p.hargaOnline, hpp, k);
    const me = klasifikasiMenu(data.produk, data.transaksi, addDays(today, -6), today, data.pengaturan.ambangMarginTipis).hasil.find((h) => h.id === p.id);
    return { baris: [`${p.nama} (${p.kategori}):`, `• Modal per porsi ${rp(hpp)}`, `• Harga kasir ${rp(p.hargaOffline)}: untung ${rp(off.untung)}, margin ${formatPersen(off.margin)}`, `• Harga online ${rp(p.hargaOnline)}: setelah potongan ${formatPersen(k * 100, 0)} untung ${rp(on.untung)}`, me ? `• 7 hari terakhir: ${me.volume} porsi, termasuk ${KUADRAN[me.kuadran].label}` : ''].filter(Boolean), saran: ['Harga apa yang perlu dinaikkan?', 'Menu paling laku minggu ini?'], aksi: { label: `Atur Harga ${p.nama}`, ke: 'hpp', produkId: p.id } };
  },
  bantuan() {
    return { baris: ['Saya asisten AI TakarKas yang berjalan di perangkat ini, tanpa internet. Saya menjawab dari data toko Anda, misalnya:', ...CONTOH.map((c) => `• ${c}`), 'Anda juga bisa menyebut nama menu, misalnya "untung kopi susu berapa?".'], saran: CONTOH.slice(0, 3) };
  },
};
