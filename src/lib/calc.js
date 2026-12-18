// SUMBER KEBENARAN TUNGGAL semua angka (bagian 3). Dipakai Kasir, Dashboard, Riwayat, CSV, dan Cetak.
import { toInt, toMoney, ceilTo } from './format.js';
import { daftarTanggal, jamKe } from './tanggal.js';

export const CHANNELS = ['offline', 'gofood', 'grabfood', 'shopeefood'];
export const PLATFORM = ['gofood', 'grabfood', 'shopeefood'];
export const LABEL_CHANNEL = { offline: 'Offline', gofood: 'GoFood', grabfood: 'GrabFood', shopeefood: 'ShopeeFood' };
export const LABEL_METODE = { tunai: 'Tunai', qris: 'QRIS', kasbon: 'Kasbon', platform: 'Lewat aplikasi' };
export const KATEGORI_OPEX = ['Operasional', 'Bahan Tambahan', 'Sewa', 'Listrik & Air', 'Gaji', 'Pemasaran', 'Lainnya'];
export const KATEGORI_BEBAN_RUTIN = ['Sewa', 'Gaji', 'Listrik & Air', 'Internet & Software', 'Perawatan', 'Lainnya'];
export const KATEGORI_KAS_MASUK = ['Tambah Kembalian', 'Setoran Modal', 'Pemasukan Lain'];
export const KATEGORI_KAS_KELUAR = ['Beli Plastik/Kemasan', 'Beli Es Batu', 'Parkir & Ongkir', 'Setor Pemilik/Bank', 'Keperluan Laci Lain'];
/** @param {string} ch */
export const isOnline = (ch) => PLATFORM.includes(ch);

/* ---------------- Produk ---------------- */

/**
 * HPP per porsi = jumlah biaya semua bahan + biaya tambahan per porsi.
 * @param {{bahan?: {biaya:number}[], biayaTambahan?: number}} p
 * @returns {number}
 */
export function hitungHPP(p) {
  if (!p) return 0;
  const bahan = Array.isArray(p.bahan) ? p.bahan : [];
  return bahan.reduce((s, b) => s + toMoney(b?.biaya), 0) + toMoney(p.biayaTambahan);
}

/**
 * Rincian porsi tiap bahan terhadap total HPP (untuk batang kecil).
 * @returns {{nama:string, biaya:number, persen:number}[]}
 */
export function rincianBahan(p) {
  const total = hitungHPP(p);
  const baris = [...(p?.bahan || []).map((b) => ({ nama: b.nama || 'Bahan', biaya: toMoney(b.biaya) }))];
  if (toMoney(p?.biayaTambahan)) baris.push({ nama: 'Biaya tambahan', biaya: toMoney(p.biayaTambahan) });
  return baris.map((b) => ({ ...b, persen: total ? (b.biaya / total) * 100 : 0 }));
}

/**
 * Biaya bahan per porsi dari harga beli kemasan: harga / isi x pemakaian.
 * Contoh: 180.000 / 1000 g x 18 g = 3.240.
 */
export function biayaDariBeli(harga, isi, pakai) {
  const h = Number(harga), i = Number(isi), k = Number(pakai);
  if (!(h > 0 && i > 0 && k > 0)) return 0;
  return Math.round((h / i) * k);
}

/**
 * Margin (%) = (Harga - HPP) / Harga x 100, dihitung dari harga jual (bukan markup).
 * Harga 0 menghasilkan 0 (tidak pernah NaN).
 */
export function hitungMargin(harga, hpp) {
  const h = toInt(harga);
  if (h <= 0) return 0;
  return ((h - toInt(hpp)) / h) * 100;
}

/** Batasi target margin ke 0-90%. */
export const clampMargin = (m) => Math.min(Math.max(Number(m) || 0, 0), 90);

/**
 * Harga offline dari target margin m (%): HPP / (1 - m), dibulatkan KE ATAS ke kelipatan Rp500.
 * @param {number} hpp
 * @param {number} m persen 0-90
 */
export function hargaDariMargin(hpp, m) {
  return ceilTo(toInt(hpp) / (1 - clampMargin(m) / 100), 500);
}

/**
 * Harga online = harga offline / (1 - komisi), dibulatkan KE ATAS ke kelipatan Rp500.
 * @param {number} offline
 * @param {number} [komisi] pecahan, default 0.2
 */
export function hargaOnline(offline, komisi = 0.2) {
  const k = Math.min(Math.max(Number(komisi) || 0, 0), 0.9);
  return ceilTo(toInt(offline) / (1 - k), 500);
}

/** Komisi platform = Math.round(omzet x tarif). Offline: 0. */
export function hitungKomisi(omzet, tarif) {
  return Math.round(toInt(omzet) * (Number(tarif) || 0));
}

/**
 * Rincian satu porsi: pelanggan bayar -> potongan -> diterima -> untung.
 */
export function simulasiPorsi(harga, hpp, tarif = 0) {
  const h = toInt(harga);
  const komisi = hitungKomisi(h, tarif);
  const terima = h - komisi;
  return { harga: h, komisi, terima, untung: terima - toInt(hpp), margin: hitungMargin(h, hpp) };
}

/** Tarif komisi (pecahan) channel dari pengaturan (persen). */
export function tarifKomisi(channel, pengaturan) {
  if (!isOnline(channel)) return 0;
  const v = Number(pengaturan?.komisi?.[channel]);
  return (Number.isFinite(v) ? Math.min(Math.max(v, 0), 90) : 20) / 100;
}
/** Tarif tertinggi dari ketiga platform (dipakai untuk satu harga online yang aman). */
export const tarifTertinggi = (pengaturan) => Math.max(...PLATFORM.map((p) => tarifKomisi(p, pengaturan)));

/* ---------------- Transaksi ---------------- */

/**
 * Hitung angka transaksi dari item snapshot.
 * Omzet = Σ(harga x qty) - diskon; HPP = Σ(hpp x qty); Laba = Omzet - HPP - Komisi.
 * @param {{items: {qty:number, harga:number, hpp:number}[], diskon?: number, komisiRate?: number}} t
 */
export function hitungTransaksi({ items = [], diskon = 0, komisiRate = 0 }) {
  let subtotal = 0, hpp = 0, qty = 0;
  for (const it of items) {
    const q = Math.max(0, toInt(it.qty));
    subtotal += toMoney(it.harga) * q;
    hpp += toMoney(it.hpp) * q;
    qty += q;
  }
  const d = Math.min(toMoney(diskon), subtotal);
  const omzet = subtotal - d;
  const komisi = hitungKomisi(omzet, komisiRate);
  return { subtotal, diskon: d, omzet, hpp, komisi, laba: omzet - hpp - komisi, qty };
}

/**
 * Nilai diskon rupiah dari input {tipe:'rp'|'persen', nilai}; tidak pernah melebihi subtotal.
 */
export function nilaiDiskon(subtotal, diskon) {
  if (!diskon || !diskon.nilai) return 0;
  if (diskon.tipe === 'persen') return Math.round((subtotal * Math.min(Math.max(Number(diskon.nilai) || 0, 0), 100)) / 100);
  return Math.min(toMoney(diskon.nilai), subtotal);
}

/** Transaksi dihitung hanya bila berstatus selesai. */
export const selesai = (t) => !!t && t.status === 'selesai';
const dalam = (k, a, b) => k >= a && k <= b;

function nol() { return { omzet: 0, hpp: 0, komisi: 0, labaKotor: 0, jumlah: 0, qty: 0, diskon: 0 }; }
function tambah(acc, t) {
  acc.omzet += toInt(t.omzet); acc.hpp += toInt(t.hpp); acc.komisi += toInt(t.komisi); acc.diskon += toInt(t.diskon);
  acc.labaKotor = acc.omzet - acc.hpp - acc.komisi;
  acc.jumlah += 1;
  acc.qty += (t.items || []).reduce((s, i) => s + toInt(i.qty), 0);
}

/**
 * Ringkasan periode [start..end] dari transaksi SELESAI saja (void dikecualikan).
 * Laba Kotor = Omzet - HPP - Komisi; Laba Bersih Riil = Laba Kotor - Opex.
 */
export function ringkasPeriode(transaksi = [], opex = [], start, end) {
  const total = nol();
  const perChannel = Object.fromEntries(CHANNELS.map((c) => [c, nol()]));
  const perHari = Object.fromEntries(daftarTanggal(start, end).map((k) => [k, nol()]));
  const perJam = Array.from({ length: 24 }, nol);
  for (const t of transaksi) {
    if (!selesai(t) || !dalam(t.tanggal, start, end)) continue;
    tambah(total, t);
    tambah(perChannel[CHANNELS.includes(t.channel) ? t.channel : 'offline'], t);
    if (perHari[t.tanggal]) tambah(perHari[t.tanggal], t);
    const h = jamKe(t.waktu);
    if (h >= 0 && h < 24) tambah(perJam[h], t);
  }
  const opexTotal = opex.filter((o) => o && dalam(o.tanggal, start, end)).reduce((s, o) => s + toMoney(o.nominal), 0);
  return {
    ...total, opex: opexTotal, labaBersih: total.labaKotor - opexTotal,
    rataRata: total.jumlah ? Math.round(total.omzet / total.jumlah) : 0,
    perChannel, perHari, perJam,
  };
}

/**
 * Persentase perubahan dibanding periode sebelumnya. null bila pembanding 0 (tidak tersedia).
 */
export function perubahanPersen(kini, lalu) {
  if (!lalu) return null;
  return ((kini - lalu) / Math.abs(lalu)) * 100;
}
