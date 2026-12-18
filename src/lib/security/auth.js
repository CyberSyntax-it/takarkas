// Kekuatan PIN dan anti-tebak (throttling). Fungsi murni; penyimpanan disuntikkan dari luar.

/**
 * Validasi PIN.
 * Tolak: bukan angka, panjang salah, semua digit sama (111111), urutan naik/turun (123456, 654321),
 * dan pola berulang (121212, 123123).
 * @param {string} pin
 * @param {{min?:number, max?:number}} [opsi] Pemilik 6-6, Kasir 4-6
 * @returns {{ok:true} | {ok:false, pesan:string}}
 */
export function cekKekuatanPin(pin, { min = 6, max = 6 } = {}) {
  const p = String(pin ?? '');
  if (!/^\d+$/.test(p) || p.length < min || p.length > max) {
    return { ok: false, pesan: min === max ? `PIN harus ${min} angka.` : `PIN harus ${min}-${max} angka.` };
  }
  const lemah = 'PIN terlalu mudah ditebak. Hindari angka sama (111111), berurutan (123456), atau berulang (121212).';
  if (/^(\d)\1+$/.test(p)) return { ok: false, pesan: lemah };
  const naik = '0123456789012', turun = '9876543210987';
  if (naik.includes(p) || turun.includes(p)) return { ok: false, pesan: lemah };
  for (const per of [2, 3]) {
    if (p.length > per && p.length % per === 0 && p === p.slice(0, per).repeat(p.length / per)) return { ok: false, pesan: lemah };
  }
  return { ok: true };
}

/** Jeda setelah gagal: 5 gagal -> 30 dtk, lalu 1 mnt, 5 mnt, 15 mnt, maks 1 jam (detik). */
export const JEDA_DETIK = [30, 60, 300, 900, 3600];
export const BATAS_GAGAL = 5;

/** @typedef {{gagal:number, kunciSampai:number, riwayat:string[]}} StatusTebak */
export const STATUS_AWAL = Object.freeze({ gagal: 0, kunciSampai: 0, riwayat: [] });

/**
 * Catat satu kegagalan. Mengembalikan status baru (tidak mengubah argumen).
 * @param {StatusTebak} s
 * @param {number} now ms
 * @returns {StatusTebak}
 */
export function catatGagal(s, now) {
  const gagal = (s?.gagal || 0) + 1;
  let kunciSampai = s?.kunciSampai || 0;
  if (gagal >= BATAS_GAGAL) kunciSampai = now + JEDA_DETIK[Math.min(gagal - BATAS_GAGAL, JEDA_DETIK.length - 1)] * 1000;
  const riwayat = [...(s?.riwayat || []), new Date(now).toISOString()].slice(-20);
  return { gagal, kunciSampai, riwayat };
}
/** Berhasil masuk mereset hitungan. */
export const catatBerhasil = () => ({ ...STATUS_AWAL, riwayat: [] });
/** Sisa detik jeda (0 bila boleh mencoba). */
export function sisaJeda(s, now) {
  return Math.max(0, Math.ceil(((s?.kunciSampai || 0) - now) / 1000));
}
/** Sisa percobaan sebelum jeda berikutnya. */
export function sisaPercobaan(s) {
  const g = s?.gagal || 0;
  return g < BATAS_GAGAL ? BATAS_GAGAL - g : 1;
}
