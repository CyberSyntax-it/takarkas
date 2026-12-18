// Helper format & parse angka/uang/tanggal. Modul murni (tanpa React, tanpa DOM).
import { tglPanjang, jam } from './tanggal.js';

/** Batas nominal uang yang diterima aplikasi (Rp 1 miliar). */
export const NOMINAL_MAKS = 1_000_000_000;

/**
 * Ubah nilai apa pun menjadi bilangan bulat aman. NaN/Infinity/teks kosong menjadi 0.
 * @param {unknown} v
 * @returns {number}
 */
export function toInt(v) {
  if (typeof v === 'string') v = v.replace(/[^\d-]/g, '');
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? n : 0;
}

/**
 * Bilangan bulat Rupiah >= 0 dengan batas atas (default Rp 1 miliar).
 * @param {unknown} v
 * @param {number} [max]
 * @returns {number}
 */
export function toMoney(v, max = NOMINAL_MAKS) {
  return Math.min(Math.max(toInt(v), 0), max);
}

/**
 * Baca teks input uang ("Rp 25.000", "25.000", "") menjadi angka. Huruf & tanda minus dibuang.
 * Kolom kosong = 0, tidak pernah NaN.
 * @param {string|number|null|undefined} teks
 * @returns {number}
 */
export function parseRupiah(teks) {
  if (typeof teks === 'number') return toMoney(teks);
  const digit = String(teks ?? '').replace(/\D/g, '').slice(0, 10);
  return toMoney(digit === '' ? 0 : digit);
}

const fmt = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 });

/**
 * Format Rupiah: "Rp 25.000"; negatif "-Rp 5.000".
 * @param {number} n
 * @returns {string}
 */
export function formatRupiah(n) {
  const v = toInt(n);
  return (v < 0 ? '-' : '') + 'Rp ' + fmt.format(Math.abs(v));
}

/** Angka dengan titik ribuan tanpa "Rp": "25.000". */
export function formatAngka(n) {
  return fmt.format(toInt(n));
}

/**
 * Persen gaya Indonesia: "51,3%". Nilai tidak valid menjadi "0%".
 * @param {number} n
 * @param {number} [digit]
 */
export function formatPersen(n, digit = 1) {
  if (!Number.isFinite(n)) return '0%';
  return n.toLocaleString('id-ID', { minimumFractionDigits: 0, maximumFractionDigits: digit }) + '%';
}

/** Ringkas untuk sumbu grafik: "1,2 jt", "500 rb". */
export function formatRingkas(v) {
  const a = Math.abs(v);
  if (a >= 1e6) return `${(v / 1e6).toLocaleString('id-ID', { maximumFractionDigits: 1 })} jt`;
  if (a >= 1e3) return `${Math.round(v / 1e3)} rb`;
  return String(Math.round(v));
}

/**
 * Bulatkan KE ATAS ke kelipatan step (default Rp500). Epsilon menahan galat floating point.
 * @param {number} n
 * @param {number} [step]
 */
export function ceilTo(n, step = 500) {
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.ceil(n / step - 1e-9) * step;
}

/** "9 Des 2026" dari kunci tanggal YYYY-MM-DD. */
export const formatTanggal = tglPanjang;
/** "14:32" (24 jam, zona Asia/Jakarta) dari ISO. */
export const formatWaktu = jam;
