// Sanitasi input pengguna (bagian 5A.8). Modul murni.

/** Batas panjang teks. */
export const BATAS = { nama: 60, bahan: 60, kategori: 30, catatan: 200, namaToko: 60, alamat: 120, footer: 120, alasan: 140, kodeOrder: 30, orang: 40 };
/** Batas angka. */
export const ANGKA = { qtyMin: 1, qtyMaks: 999, nominalMaks: 1_000_000_000, persenMaks: 100 };

// Karakter kontrol (C0/C1), tak terlihat (zero-width, BOM, word joiner, soft hyphen) dan pembalik arah teks (bidi).
const KONTROL = /[\u0000-\u001F\u007F-\u009F]/g;
const TAK_TERLIHAT = /[\u00AD\u200B-\u200F\u2028\u2029\u2060-\u2064\u206A-\u206F\uFEFF]/g;
const BIDI = /[\u202A-\u202E\u2066-\u2069]/g;

/**
 * Bersihkan teks: buang karakter kontrol/tak terlihat/bidi, ratakan spasi, trim, potong ke panjang maks.
 * @param {unknown} v
 * @param {number} maks
 * @returns {string}
 */
export function bersihkanTeks(v, maks = 60) {
  const s = typeof v === 'string' ? v : v == null ? '' : String(v);
  return s.replace(KONTROL, ' ').replace(TAK_TERLIHAT, '').replace(BIDI, '').replace(/\s+/g, ' ').trim().slice(0, maks);
}

/**
 * Bilangan bulat dalam rentang [min, max]; NaN/Infinity/teks -> null (ditolak).
 * @returns {number|null}
 */
export function angkaBulat(v, min, max) {
  if (typeof v === 'string' && v.trim() === '') return null;
  const n = Number(v);
  if (!Number.isFinite(n)) return null;
  const r = Math.round(n);
  if (r < min || r > max) return null;
  return r;
}

/** Nominal Rupiah 0..1 miliar (tidak valid -> 0). */
export const nominalAman = (v) => angkaBulat(v, 0, ANGKA.nominalMaks) ?? 0;
/** Persen 0..100 (tidak valid -> null). */
export const persenAman = (v) => { const n = Number(v); return Number.isFinite(n) && n >= 0 && n <= 100 ? n : null; };
/** Qty 1..999. */
export const qtyAman = (v) => angkaBulat(v, ANGKA.qtyMin, ANGKA.qtyMaks);
