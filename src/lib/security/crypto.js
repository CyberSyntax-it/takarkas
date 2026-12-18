// Kriptografi HANYA lewat Web Crypto (bagian 5A.6). Tidak ada algoritma buatan sendiri.
// Skema amplop: satu kunci data (DEK) AES-GCM 256 acak, dibungkus (wrapKey) terpisah oleh kunci turunan
// PIN Pemilik, PIN Kasir, dan Kode Pemulihan (PBKDF2-HMAC-SHA256, salt acak 16 byte).

export const ITERASI_TARGET = 600_000; // rekomendasi OWASP
export const ITERASI_MIN = 210_000;
const enc = new TextEncoder();
const dec = new TextDecoder();

function subtle() {
  const s = globalThis.crypto && globalThis.crypto.subtle;
  if (!s) throw new Error('KONTEKS_TIDAK_AMAN'); // Web Crypto hanya ada di HTTPS/localhost
  return s;
}
const acak = (n) => globalThis.crypto.getRandomValues(new Uint8Array(n));

/** Uint8Array/ArrayBuffer -> base64. */
export function keB64(buf) {
  const u = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(s);
}
/** base64 -> Uint8Array. */
export function dariB64(s) {
  const b = atob(String(s));
  const u = new Uint8Array(b.length);
  for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
  return u;
}

/**
 * Pilih jumlah iterasi: 600.000 bila perangkat cukup cepat; bila diperkirakan > 1 detik,
 * diturunkan seperlunya tetapi tidak pernah di bawah 210.000.
 * @returns {Promise<number>}
 */
export async function kalibrasiIterasi() {
  try {
    const uji = 60_000;
    const base = await subtle().importKey('raw', enc.encode('uji-kalibrasi'), 'PBKDF2', false, ['deriveBits']);
    const t0 = performance.now();
    await subtle().deriveBits({ name: 'PBKDF2', salt: acak(16), iterations: uji, hash: 'SHA-256' }, base, 256);
    const perkiraan = ((performance.now() - t0) / uji) * ITERASI_TARGET;
    if (perkiraan <= 1000) return ITERASI_TARGET;
    return Math.max(ITERASI_MIN, Math.floor((ITERASI_TARGET * 1000) / perkiraan / 10_000) * 10_000);
  } catch {
    return ITERASI_TARGET;
  }
}

/** Kunci pembungkus (KEK) dari rahasia (PIN / kode pemulihan / kata sandi backup). */
async function turunkanKunci(rahasia, salt, iterasi, pakai) {
  const base = await subtle().importKey('raw', enc.encode(String(rahasia)), 'PBKDF2', false, ['deriveKey']);
  return subtle().deriveKey({ name: 'PBKDF2', salt, iterations: iterasi, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, pakai);
}

/** DEK sementara yang bisa diekspor, hanya untuk dibungkus saat setup / ganti PIN. */
export function buatDEK() {
  return subtle().generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
}

/** Salin DEK menjadi CryptoKey NON-extractable untuk dipakai di memori sesi. */
export async function jadikanTakBisaDiekspor(dek) {
  const raw = new Uint8Array(await subtle().exportKey('raw', dek));
  try { return await subtle().importKey('raw', raw, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']); } finally { raw.fill(0); }
}

/**
 * Bungkus DEK dengan rahasia. Hasil berisi metadata (tidak rahasia).
 * @returns {Promise<{salt:string, iv:string, ct:string, iter:number}>}
 */
export async function bungkusDEK(dek, rahasia, iterasi = ITERASI_TARGET) {
  const salt = acak(16), iv = acak(12);
  const kek = await turunkanKunci(rahasia, salt, iterasi, ['wrapKey']);
  const ct = await subtle().wrapKey('raw', dek, kek, { name: 'AES-GCM', iv });
  return { salt: keB64(salt), iv: keB64(iv), ct: keB64(ct), iter: iterasi };
}

/**
 * Buka DEK. Gagal (melempar) bila rahasia salah atau parameter kripto dimanipulasi.
 * @param {boolean} [bisaDiekspor] true hanya untuk membungkus ulang (ganti PIN)
 * @param {{minIter?:number}} [opsi]
 */
export async function bukaDEK(w, rahasia, bisaDiekspor = false, opsi = {}) {
  const minIter = opsi.minIter ?? 1000;
  const iter = Number(w?.iter ?? ITERASI_TARGET);
  if (!Number.isInteger(iter) || iter < minIter || iter > 5_000_000) throw new Error('PARAMETER_TIDAK_VALID');
  const salt = dariB64(w?.salt || '');
  const iv = dariB64(w?.iv || '');
  if (salt.length !== 16 || iv.length !== 12) throw new Error('PARAMETER_TIDAK_VALID');
  const kek = await turunkanKunci(rahasia, salt, iter, ['unwrapKey']);
  return subtle().unwrapKey('raw', dariB64(w.ct), kek, { name: 'AES-GCM', iv }, { name: 'AES-GCM' }, bisaDiekspor, ['encrypt', 'decrypt']);
}

/** Enkripsi objek dengan IV acak 12 byte BARU setiap penulisan. */
export async function enkripsiJSON(dek, obj) {
  const iv = acak(12);
  const ct = await subtle().encrypt({ name: 'AES-GCM', iv }, dek, enc.encode(JSON.stringify(obj)));
  return { iv: keB64(iv), ct: keB64(ct) };
}
/** Dekripsi; melempar bila data/IV/kunci berubah (terdeteksi oleh AES-GCM). */
export async function dekripsiTeks(dek, box) {
  const iv = dariB64(box?.iv || '');
  if (iv.length !== 12) throw new Error('PARAMETER_TIDAK_VALID');
  const pt = await subtle().decrypt({ name: 'AES-GCM', iv }, dek, dariB64(box.ct));
  return dec.decode(pt);
}

/** Enkripsi teks dengan kata sandi (untuk file backup). */
export async function enkripsiDenganSandi(teks, sandi, iterasi = ITERASI_TARGET) {
  const salt = acak(16), iv = acak(12);
  const k = await turunkanKunci(sandi, salt, iterasi, ['encrypt']);
  const ct = await subtle().encrypt({ name: 'AES-GCM', iv }, k, enc.encode(teks));
  return { salt: keB64(salt), iv: keB64(iv), ct: keB64(ct), iter: iterasi };
}
/** Dekripsi teks dengan kata sandi; melempar bila sandi salah. */
export async function dekripsiDenganSandi(box, sandi) {
  const iter = Number(box.iter);
  if (!Number.isInteger(iter) || iter < ITERASI_MIN || iter > 5_000_000) throw new Error('PARAMETER_TIDAK_VALID');
  const k = await turunkanKunci(sandi, dariB64(box.salt), iter, ['decrypt']);
  return dec.decode(await subtle().decrypt({ name: 'AES-GCM', iv: dariB64(box.iv) }, k, dariB64(box.ct)));
}

/* ---------------- Kode Pemulihan ---------------- */
/** Alfabet tanpa karakter ambigu (tanpa 0/O, 1/I/L). */
export const ALFABET_PEMULIHAN = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

/** Kode acak 20 karakter (rejection sampling agar distribusi rata). */
export function buatKodePemulihan() {
  const n = ALFABET_PEMULIHAN.length;
  const batas = 256 - (256 % n);
  let out = '';
  while (out.length < 20) {
    for (const b of acak(32)) {
      if (b < batas && out.length < 20) out += ALFABET_PEMULIHAN[b % n];
    }
  }
  return out;
}
/** Tampilkan berkelompok: ABCDE-FGHJK-MNPQR-STUVW. */
export const formatKode = (k) => k.match(/.{1,5}/g).join('-');
/** Normalisasi masukan pengguna (huruf besar, buang pemisah). */
export const normalisasiKode = (k) => String(k || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

/** SHA-256 hex (untuk hash chain log). */
export async function sha256Hex(teks) {
  const h = await subtle().digest('SHA-256', enc.encode(teks));
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
