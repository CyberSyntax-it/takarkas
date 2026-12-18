// AI di perangkat: prediksi penjualan per menu + saran belanja bahan. Modul murni, tanpa internet.
// Model: Simple Exponential Smoothing (alpha 0.3) x faktor hari-dalam-minggu, interval 80% dari galat historis.
// Akurasi dilaporkan jujur lewat backtest 7 hari terakhir (WAPE).
import { addDays, daftarTanggal } from '../tanggal.js';
import { hitungHPP, selesai } from '../calc.js';

export const ALPHA = 0.3;
export const MIN_HARI = 5;
const JENDELA = 28;

/** Hari dalam minggu (0=Minggu) dari kunci tanggal. */
const hariKe = (k) => new Date(`${k}T12:00:00Z`).getUTCDay();

/**
 * Deret qty harian per produk pada [start..end] (transaksi selesai, semua channel).
 * @returns {Map<string, number[]>} produkId -> qty per hari, urut tanggal
 */
export function deretHarian(transaksi, produkIds, start, end) {
  const tgl = daftarTanggal(start, end);
  const idx = new Map(tgl.map((k, i) => [k, i]));
  const m = new Map(produkIds.map((id) => [id, new Array(tgl.length).fill(0)]));
  for (const t of transaksi) {
    if (!selesai(t) || !idx.has(t.tanggal)) continue;
    for (const it of t.items) if (m.has(it.produkId)) m.get(it.produkId)[idx.get(t.tanggal)] += it.qty;
  }
  return { tanggal: tgl, deret: m };
}

/**
 * Ramal satu deret untuk tanggal target.
 * @param {number[]} y qty harian
 * @param {string[]} tanggal kunci tanggal deret y
 * @param {string} target kunci tanggal yang diramal
 * @returns {{nilai:number, bawah:number, atas:number}}
 */
export function ramalDeret(y, tanggal, target) {
  if (!y.length) return { nilai: 0, bawah: 0, atas: 0 };
  // Faktor hari-dalam-minggu (butuh >= 2 sampel hari yang sama)
  const rata = y.reduce((a, b) => a + b, 0) / y.length;
  const perHari = Array.from({ length: 7 }, () => []);
  y.forEach((v, i) => perHari[hariKe(tanggal[i])].push(v));
  const faktor = (w) => (rata > 0 && perHari[w].length >= 2 ? Math.min(1.8, Math.max(0.5, perHari[w].reduce((a, b) => a + b, 0) / perHari[w].length / rata)) : 1);
  // SES pada deret yang sudah dibersihkan dari pola mingguan
  let level = y[0] / faktor(hariKe(tanggal[0]));
  const galat = [];
  for (let i = 1; i < y.length; i++) {
    const f = faktor(hariKe(tanggal[i]));
    galat.push(y[i] - level * f);
    level = ALPHA * (y[i] / f) + (1 - ALPHA) * level;
  }
  const nilai = Math.max(0, level * faktor(hariKe(target)));
  const sd = galat.length > 1 ? Math.sqrt(galat.reduce((a, e) => a + e * e, 0) / (galat.length - 1)) : nilai * 0.3;
  return { nilai, bawah: Math.max(0, nilai - 1.28 * sd), atas: nilai + 1.28 * sd };
}

/** Hari pertama yang punya transaksi (agar toko baru tidak dianggap punya 28 hari nol). */
function hariPertama(transaksi) {
  let a = null;
  for (const t of transaksi) if (selesai(t) && (!a || t.tanggal < a)) a = t.tanggal;
  return a;
}

/**
 * Prediksi penjualan per menu untuk `horizon` hari mulai besok.
 * Data latih: sampai KEMARIN (hari ini belum lengkap).
 * @returns {{cukup:boolean, hariData:number, butuh?:number, target:string[], menu:{id,nama,kategori,porsi,bawah,atas,omzet}[], totalPorsi:number, totalOmzet:number, akurasi:number|null}}
 */
export function prediksiPenjualan(data, today, horizon = 1) {
  const kemarin = addDays(today, -1);
  const awal = hariPertama(data.transaksi);
  const target = Array.from({ length: horizon }, (_, i) => addDays(today, i + 1));
  if (!awal || awal > kemarin) return { cukup: false, hariData: 0, butuh: MIN_HARI, target, menu: [], totalPorsi: 0, totalOmzet: 0, akurasi: null };
  const start = awal > addDays(kemarin, -(JENDELA - 1)) ? awal : addDays(kemarin, -(JENDELA - 1));
  const { tanggal, deret } = deretHarian(data.transaksi, data.produk.map((p) => p.id), start, kemarin);
  if (tanggal.length < MIN_HARI) return { cukup: false, hariData: tanggal.length, butuh: MIN_HARI - tanggal.length, target, menu: [], totalPorsi: 0, totalOmzet: 0, akurasi: null };

  // Harga rata-rata nyata per porsi (campuran offline & online) di jendela latih
  const harga = new Map();
  for (const t of data.transaksi) {
    if (!selesai(t) || t.tanggal < start || t.tanggal > kemarin) continue;
    for (const it of t.items) { const h = harga.get(it.produkId) || [0, 0]; h[0] += it.harga * it.qty; h[1] += it.qty; harga.set(it.produkId, h); }
  }
  const menu = data.produk.map((p) => {
    const y = deret.get(p.id);
    let porsi = 0, bawah = 0, atas = 0;
    for (const d of target) { const r = ramalDeret(y, tanggal, d); porsi += r.nilai; bawah += r.bawah; atas += r.atas; }
    const h = harga.get(p.id);
    const hargaRata = h && h[1] ? h[0] / h[1] : p.hargaOffline;
    return { id: p.id, nama: p.nama, kategori: p.kategori, porsi, bawah, atas, omzet: Math.round(porsi * hargaRata), hpp: hitungHPP(p) };
  }).sort((a, b) => b.porsi - a.porsi);

  return {
    cukup: true, hariData: tanggal.length, target, menu,
    totalPorsi: menu.reduce((a, m) => a + m.porsi, 0), totalOmzet: menu.reduce((a, m) => a + m.omzet, 0),
    akurasi: ujiAkurasi(data, kemarin, start),
  };
}

/**
 * Backtest: ramal tiap hari pada 7 hari terakhir memakai data sebelum hari itu, bandingkan total porsi.
 * @returns {number|null} akurasi 0..1 (1 - WAPE), null bila data kurang
 */
export function ujiAkurasi(data, kemarin, start) {
  const ids = data.produk.map((p) => p.id);
  let galat = 0, aktual = 0, n = 0;
  for (let i = 6; i >= 0; i--) {
    const d = addDays(kemarin, -i);
    const akhirLatih = addDays(d, -1);
    if (akhirLatih < addDays(start, MIN_HARI - 1)) continue;
    const { tanggal, deret } = deretHarian(data.transaksi, ids, start, akhirLatih);
    const nyata = deretHarian(data.transaksi, ids, d, d).deret;
    let ramal = 0, akt = 0;
    for (const id of ids) { ramal += ramalDeret(deret.get(id), tanggal, d).nilai; akt += nyata.get(id)[0]; }
    galat += Math.abs(ramal - akt); aktual += akt; n++;
  }
  if (!n || !aktual) return null;
  return Math.max(0, 1 - galat / aktual);
}

/**
 * Saran belanja bahan untuk porsi yang diramal (pakai batas atas agar stok tidak kurang).
 * Bila bahan punya data "Bantu hitung" (isi kemasan & pemakaian), dihitung juga jumlah kemasan.
 * @returns {{nama:string, biaya:number, kebutuhan:number|null, satuan:string, kemasan:number|null, isi:number|null}[]}
 */
export function saranBelanja(data, ramalan) {
  const map = new Map();
  for (const m of ramalan.menu) {
    const p = data.produk.find((x) => x.id === m.id);
    if (!p) continue;
    const porsi = Math.ceil(m.atas);
    if (!porsi) continue;
    for (const b of p.bahan) {
      if (!b.biaya) continue;
      const kunci = (b.nama || 'Bahan').trim().toLowerCase();
      const cur = map.get(kunci) || { nama: b.nama || 'Bahan', biaya: 0, kebutuhan: 0, satuan: '', isi: null, punyaTakaran: true };
      cur.biaya += b.biaya * porsi;
      if (b.beli && b.beli.pakai > 0 && b.beli.isi > 0) { cur.kebutuhan += b.beli.pakai * porsi; cur.satuan = b.beli.satuan || cur.satuan; cur.isi = b.beli.isi; } else cur.punyaTakaran = false;
      map.set(kunci, cur);
    }
  }
  return [...map.values()].map((x) => ({
    nama: x.nama, biaya: Math.round(x.biaya), satuan: x.satuan,
    kebutuhan: x.punyaTakaran ? Math.round(x.kebutuhan * 10) / 10 : null,
    isi: x.punyaTakaran ? x.isi : null,
    kemasan: x.punyaTakaran && x.isi ? Math.ceil(x.kebutuhan / x.isi) : null,
  })).sort((a, b) => b.biaya - a.biaya);
}
