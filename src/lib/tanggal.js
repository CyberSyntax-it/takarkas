// Tanggal lokal zona Asia/Jakarta. Kunci tanggal: "YYYY-MM-DD". Modul murni.

const TZ = 'Asia/Jakarta';
const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const HARI = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

let partsFmt = null;
try {
  partsFmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  });
} catch { partsFmt = null; }

function parts(d) {
  if (partsFmt) {
    const o = {};
    for (const p of partsFmt.formatToParts(d)) o[p.type] = p.value;
    return { y: +o.year, m: +o.month, d: +o.day, h: +o.hour, min: +o.minute };
  }
  return { y: d.getFullYear(), m: d.getMonth() + 1, d: d.getDate(), h: d.getHours(), min: d.getMinutes() };
}

const pad = (n, w = 2) => String(n).padStart(w, '0');

/** Kunci tanggal untuk sebuah waktu (default: sekarang). Dihitung ulang setiap dipanggil. */
export function dateKey(d = new Date()) {
  const p = parts(d instanceof Date ? d : new Date(d));
  return `${p.y}-${pad(p.m)}-${pad(p.d)}`;
}
export const todayKey = () => dateKey(new Date());

/** "14:32" (24 jam) dari ISO. */
export function jam(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '--:--';
  const p = parts(d);
  return `${pad(p.h)}:${pad(p.min)}`;
}

/** Parse kunci tanggal menjadi Date UTC tengah hari (aman untuk aritmetika hari). */
function keyToUTC(key) {
  const [y, m, d] = String(key).split('-').map(Number);
  return new Date(Date.UTC(y || 1970, (m || 1) - 1, d || 1, 12));
}
export function isDateKey(s) {
  return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(keyToUTC(s).getTime());
}

export function addDays(key, n) {
  const d = keyToUTC(key);
  d.setUTCDate(d.getUTCDate() + n);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

/** Jumlah hari inklusif antara dua kunci. */
export function daysBetween(a, b) {
  return Math.round((keyToUTC(b) - keyToUTC(a)) / 86400000) + 1;
}

/** "9 Des 2026" */
export function tglPanjang(key) {
  const d = keyToUTC(key);
  return `${d.getUTCDate()} ${BULAN[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}
/** "7 Des" */
export function tglPendek(key) {
  const d = keyToUTC(key);
  return `${d.getUTCDate()} ${BULAN[d.getUTCMonth()]}`;
}
/** Judul grup: "Hari ini", "Kemarin", "Sen, 7 Des" (+ tahun bila beda tahun). */
export function judulTanggal(key, today = todayKey()) {
  if (key === today) return 'Hari ini';
  if (key === addDays(today, -1)) return 'Kemarin';
  const d = keyToUTC(key);
  const base = `${HARI[d.getUTCDay()]}, ${d.getUTCDate()} ${BULAN[d.getUTCMonth()]}`;
  return key.slice(0, 4) === today.slice(0, 4) ? base : `${base} ${d.getUTCFullYear()}`;
}
/** "3–9 Des 2026" atau "9 Des 2026". */
export function labelRentang(start, end) {
  if (start === end) return tglPanjang(end);
  const a = keyToUTC(start), b = keyToUTC(end);
  if (a.getUTCFullYear() === b.getUTCFullYear()) {
    if (a.getUTCMonth() === b.getUTCMonth()) return `${a.getUTCDate()}–${tglPanjang(end)}`;
    return `${tglPendek(start)} – ${tglPanjang(end)}`;
  }
  return `${tglPanjang(start)} – ${tglPanjang(end)}`;
}

/** Rentang periode berakhir hari ini: 'hari' | '7' | '30'. */
export function rentangPeriode(periode, today = todayKey()) {
  const n = periode === '30' ? 30 : periode === '7' ? 7 : 1;
  return { start: addDays(today, -(n - 1)), end: today };
}

/** Daftar kunci tanggal dari start..end. */
export function daftarTanggal(start, end) {
  const out = [];
  let k = start;
  for (let i = 0; i < 400 && k <= end; i++) { out.push(k); k = addDays(k, 1); }
  return out;
}

/** "baru saja", "2 mnt lalu", "1 jam lalu". */
export function relatif(iso, now = Date.now()) {
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return '';
  const s = Math.max(0, Math.round((now - t) / 1000));
  if (s < 45) return 'baru saja';
  const m = Math.round(s / 60);
  if (m < 60) return `${m} mnt lalu`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} jam lalu`;
  return `${Math.floor(h / 24)} hari lalu`;
}

/** Jam (0-23) zona Jakarta dari ISO. */
export function jamKe(iso) {
  return parts(new Date(iso)).h;
}

/** Buat ISO untuk tanggal kunci + jam/menit zona Jakarta (UTC+7, tanpa DST). */
export function isoDari(key, h, m = 0) {
  const [y, mo, d] = key.split('-').map(Number);
  return new Date(Date.UTC(y, mo - 1, d, h - 7, m)).toISOString();
}
