// localStorage berversi (takarkas:v1:*). Semua baca/tulis dibungkus try/catch; tidak pernah menimpa diam-diam.
// Yang disimpan TERBUKA hanya metadata tanpa rahasia: versi, salt, iterasi, DEK terbungkus, hitungan salah PIN.
import { STATUS_AWAL } from './security/auth.js';

export const KUNCI = {
  brankas: 'takarkas:v1:brankas', // {v, keys:{pemilik,kasir?,pemulihan}, data:{iv,ct}} — data terenkripsi AES-GCM
  tebak: 'takarkas:v1:tebak',     // status anti-tebak PIN (bertahan walau refresh)
  tampilan: 'takarkas:v1:tampilan', // ukuran teks & tur (tidak rahasia)
};

function ls() {
  try { return globalThis.localStorage || null; } catch { return null; }
}

/**
 * Baca brankas.
 * @returns {{status:'kosong'|'ok'|'rusak'|'tidak-tersedia', brankas?:object}}
 */
export function bacaBrankas() {
  const s = ls();
  if (!s) return { status: 'tidak-tersedia' };
  let raw;
  try { raw = s.getItem(KUNCI.brankas); } catch { return { status: 'tidak-tersedia' }; }
  if (raw == null) return { status: 'kosong' };
  try {
    const b = JSON.parse(raw);
    const okKunci = (w) => w && typeof w.salt === 'string' && typeof w.iv === 'string' && typeof w.ct === 'string';
    if (!b || b.v !== 2 || !okKunci(b.keys?.pemilik) || !okKunci(b.keys?.pemulihan) || typeof b.data?.ct !== 'string') return { status: 'rusak' };
    return { status: 'ok', brankas: b };
  } catch {
    return { status: 'rusak' };
  }
}

/**
 * Tulis brankas.
 * @returns {{ok:true} | {ok:false, alasan:'penuh'|'gagal'}}
 */
export function tulisBrankas(b) {
  const s = ls();
  if (!s) return { ok: false, alasan: 'gagal' };
  try {
    s.setItem(KUNCI.brankas, JSON.stringify(b));
    return { ok: true };
  } catch (e) {
    const penuh = e && (e.name === 'QuotaExceededError' || e.code === 22 || e.code === 1014);
    return { ok: false, alasan: penuh ? 'penuh' : 'gagal' };
  }
}

/** Hapus semua kunci TakarKas. */
export function hapusSemua() {
  const s = ls();
  if (!s) return;
  for (const k of Object.values(KUNCI)) { try { s.removeItem(k); } catch { /* abaikan */ } }
}

function bacaObj(k, awal) {
  const s = ls();
  if (!s) return { ...awal };
  try {
    const v = JSON.parse(s.getItem(k) || 'null');
    return v && typeof v === 'object' && !Array.isArray(v) ? { ...awal, ...v } : { ...awal };
  } catch { return { ...awal }; }
}
function tulisObj(k, v) {
  const s = ls();
  if (!s) return false;
  try { s.setItem(k, JSON.stringify(v)); return true; } catch { return false; }
}

/** Status anti-tebak (gagal, kunciSampai, riwayat waktu gagal). */
export const bacaTebak = () => {
  const v = bacaObj(KUNCI.tebak, STATUS_AWAL);
  return { gagal: Math.max(0, Math.floor(Number(v.gagal) || 0)), kunciSampai: Number(v.kunciSampai) || 0, riwayat: Array.isArray(v.riwayat) ? v.riwayat.filter((x) => typeof x === 'string').slice(-20) : [] };
};
export const tulisTebak = (v) => tulisObj(KUNCI.tebak, v);

/** Preferensi tampilan per perangkat. */
export const TAMPILAN_AWAL = { teks: 'normal', turSelesai: false, namaToko: '', metodeTerakhir: 'tunai', katOpex: 'Operasional' };
export const bacaTampilan = () => bacaObj(KUNCI.tampilan, TAMPILAN_AWAL);
export const tulisTampilan = (v) => tulisObj(KUNCI.tampilan, v);
