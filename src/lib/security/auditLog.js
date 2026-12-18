// Log aktivitas append-only dengan hash chain SHA-256 (tamper-EVIDENT, bukan tamper-PROOF). Bagian 5A.10.
import { sha256Hex } from './crypto.js';
import { bersihkanTeks } from './sanitize.js';

export const HASH_AWAL = '0'.repeat(64);

/** Hash satu entri yang mengikat hash entri sebelumnya. */
export function hashEntri(prev, e) {
  return sha256Hex(JSON.stringify([prev, e.waktu, e.peran, e.aksi, e.detail]));
}

/**
 * Tambah entri di ujung log (tanpa mengubah array lama).
 * @param {{waktu:string, peran:string, aksi:string, detail:string, hash:string, prev:string}[]} log
 * @param {{peran:string, aksi:string, detail?:string, waktu?:string}} entri JANGAN berisi PIN/kunci
 */
export async function tambahLog(log, entri) {
  const prev = log.length ? log[log.length - 1].hash : HASH_AWAL;
  const e = {
    waktu: entri.waktu || new Date().toISOString(),
    peran: entri.peran === 'kasir' ? 'kasir' : entri.peran === 'pemilik' ? 'pemilik' : 'sistem',
    aksi: bersihkanTeks(entri.aksi, 60),
    detail: bersihkanTeks(entri.detail, 200),
  };
  return [...log, { ...e, prev, hash: await hashEntri(prev, e) }];
}

/**
 * Verifikasi seluruh rantai.
 * @returns {Promise<{valid:boolean, rusakDi:number}>} rusakDi = indeks entri pertama yang tidak cocok (-1 bila valid)
 */
export async function verifikasiRantai(log) {
  let prev = HASH_AWAL;
  for (let i = 0; i < log.length; i++) {
    const e = log[i];
    if (e.prev !== prev || e.hash !== (await hashEntri(prev, e))) return { valid: false, rusakDi: i };
    prev = e.hash;
  }
  return { valid: true, rusakDi: -1 };
}
