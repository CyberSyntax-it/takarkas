// Driver Printer Thermal Bluetooth (Web Bluetooth API + RawBT Android) dengan perintah standar ESC/POS (58mm & 80mm).
import { formatRupiah, formatTanggal, formatWaktu } from './format.js';
import { LABEL_CHANNEL, LABEL_METODE } from './calc.js';

const ESC = 0x1b;
const GS = 0x1d;
const LF = 0x0a;

/** Daftar UUID service GATT umum untuk printer thermal BLE (BellaV, Eppos, Panda, RPP02N, MPT-II, Zjiang, dll). */
const BT_SERVICES = [
  '000018f0-0000-1000-8000-00805f9b34fb',
  '0000ff00-0000-1000-8000-00805f9b34fb',
  '0000fee7-0000-1000-8000-00805f9b34fb',
  'e7810a71-73ae-499d-8c15-faa9aef0c3f2',
  '49535343-fe7d-4ae5-8fa9-9fafd205e455',
];

let koneksiAktif = { device: null, characteristic: null };

/** Konversi teks ke ASCII aman untuk printer thermal murah agar tidak mencetak karakter acak. */
export function teksThermalAman(teks) {
  return String(teks ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[×]/g, 'x')
    .replace(/[–—]/g, '-')
    .replace(/[•·]/g, '-')
    .replace(/[^\x20-\x7E\n]/g, '');
}

/** Format 2 kolom (kiri & kanan) sesuai lebar karakter kertas (58mm=32, 80mm=48). */
export function barisDuaKolom(kiri, kanan, lebarKar = 32) {
  const k = teksThermalAman(kiri);
  const r = teksThermalAman(kanan);
  if (k.length + r.length + 1 <= lebarKar) {
    return k + ' '.repeat(lebarKar - k.length - r.length) + r;
  }
  const maksKiri = Math.max(4, lebarKar - r.length - 1);
  return k.slice(0, maksKiri) + ' ' + r;
}

/** Bungkus teks panjang ke beberapa baris sesuai lebar kertas. */
function bungkusBaris(teks, lebarKar = 32) {
  const kata = teksThermalAman(teks).split(/\s+/).filter(Boolean);
  if (!kata.length) return [];
  const hasil = [];
  let baris = '';
  for (const w of kata) {
    if (!baris) baris = w.slice(0, lebarKar);
    else if (baris.length + 1 + w.length <= lebarKar) baris += ' ' + w;
    else { hasil.push(baris); baris = w.slice(0, lebarKar); }
  }
  if (baris) hasil.push(baris);
  return hasil;
}

/** Builder ESC/POS murni -> Uint8Array. */
class EscPosBuilder {
  constructor() { this.chunks = []; }
  raw(...bytes) { this.chunks.push(Uint8Array.from(bytes)); return this; }
  init() { return this.raw(ESC, 0x40); }
  align(pos) { return this.raw(ESC, 0x61, pos === 'center' ? 1 : pos === 'right' ? 2 : 0); }
  bold(on = true) { return this.raw(ESC, 0x45, on ? 1 : 0); }
  size(besar = false) { return this.raw(GS, 0x21, besar ? 0x11 : 0x00); }
  tinggi(on = true) { return this.raw(GS, 0x21, on ? 0x01 : 0x00); }
  line(teks = '') {
    const s = teksThermalAman(teks);
    const bytes = new Uint8Array(s.length + 1);
    for (let i = 0; i < s.length; i++) bytes[i] = s.charCodeAt(i);
    bytes[s.length] = LF;
    this.chunks.push(bytes);
    return this;
  }
  feed(n = 3) { return this.raw(ESC, 0x64, n); }
  cut() { return this.raw(GS, 0x56, 0x41, 0x03); }
  build() {
    const total = this.chunks.reduce((s, c) => s + c.length, 0);
    const out = new Uint8Array(total);
    let offset = 0;
    for (const c of this.chunks) { out.set(c, offset); offset += c.length; }
    return out;
  }
}

/** Jumlah karakter per baris untuk ukuran kertas 58mm atau 80mm. */
export const lebarKarakter = (lebarMm) => (lebarMm === 80 ? 48 : 32);

/**
 * Bangun byte ESC/POS untuk struk transaksi kasir (58mm / 80mm).
 * @returns {Uint8Array}
 */
export function buatStrukEscPos(trx, pengaturan = {}, opsi = {}) {
  const lebarMm = opsi.lebar ?? pengaturan.printerLebar ?? 58;
  const autoPotong = opsi.autoPotong ?? pengaturan.printerAutoPotong ?? true;
  const cols = lebarKarakter(lebarMm);
  const garis = '-'.repeat(cols);
  const rp = (v) => formatRupiah(v).replace(/\s+/g, '');

  const b = new EscPosBuilder().init();
  b.align('center').bold(true).tinggi(true).line(pengaturan.namaToko || 'TakarKas').tinggi(false).bold(false);
  if (pengaturan.alamat) for (const l of bungkusBaris(pengaturan.alamat, cols)) b.line(l);
  if (pengaturan.noWaToko) b.line(`WA: ${pengaturan.noWaToko}`);
  b.line(garis);

  b.align('left');
  b.line(barisDuaKolom(trx.id || '', formatWaktu(trx.waktu), cols));
  b.line(barisDuaKolom(formatTanggal(trx.tanggal), LABEL_CHANNEL[trx.channel] || trx.channel, cols));
  if (trx.kodeOrder) b.line(`Kode Order: ${trx.kodeOrder}`);
  if (trx.catatan) for (const l of bungkusBaris(`Catatan: ${trx.catatan}`, cols)) b.line(l);
  b.line(garis);

  for (const it of trx.items || []) {
    b.bold(true).line(teksThermalAman(it.nama).slice(0, cols)).bold(false);
    b.line(barisDuaKolom(`  ${it.qty} x ${rp(it.harga)}`, rp(it.harga * it.qty), cols));
  }
  b.line(garis);

  if (trx.diskon > 0) b.line(barisDuaKolom('Diskon', `-${rp(trx.diskon)}`, cols));
  b.bold(true).tinggi(true).line(barisDuaKolom('TOTAL', rp(trx.omzet), cols)).tinggi(false).bold(false);
  b.line(barisDuaKolom('Bayar', LABEL_METODE[trx.metodeBayar] || trx.metodeBayar, cols));

  if (trx.metodeBayar === 'tunai') {
    b.line(barisDuaKolom('Diterima', rp(trx.uangDiterima), cols));
    b.bold(true).line(barisDuaKolom('Kembalian', rp(trx.kembalian), cols)).bold(false);
  } else if (trx.metodeBayar === 'kasbon') {
    const dp = trx.uangDiterima || 0;
    const sisa = Math.max(0, (trx.omzet || 0) - dp);
    if (dp > 0) b.line(barisDuaKolom('DP / Dibayar', rp(dp), cols));
    b.bold(true).line(barisDuaKolom('Sisa Kasbon', rp(sisa), cols)).bold(false);
  }

  if (trx.status === 'void') {
    b.line(garis).align('center').bold(true).line('*** TRANSAKSI VOID ***').bold(false);
    if (trx.alasanVoid) b.line(trx.alasanVoid);
  }

  b.line(garis).align('center');
  if (pengaturan.footerStruk) for (const l of bungkusBaris(pengaturan.footerStruk, cols)) b.line(l);
  b.line('Dicetak via TakarKas').feed(4);
  if (autoPotong) b.cut();
  return b.build();
}

/**
 * Bangun byte ESC/POS untuk Rekap Tutup Kasir / Shift.
 */
export function buatRekapKasEscPos(rekap, pengaturan = {}, opsi = {}) {
  const lebarMm = opsi.lebar ?? pengaturan.printerLebar ?? 58;
  const autoPotong = opsi.autoPotong ?? pengaturan.printerAutoPotong ?? true;
  const cols = lebarKarakter(lebarMm);
  const garis = '-'.repeat(cols);
  const rp = (v) => formatRupiah(v).replace(/\s+/g, '');

  const b = new EscPosBuilder().init();
  b.align('center').bold(true).line('REKAP TUTUP KASIR').line(pengaturan.namaToko || 'TakarKas').bold(false);
  b.line(formatTanggal(rekap.tanggal)).line(garis).align('left');
  b.line(barisDuaKolom('Modal Awal', rp(rekap.modalAwal), cols));
  b.line(barisDuaKolom(`+ Tunai (${rekap.jumlahTunai || 0})`, rp(rekap.totalTunai), cols));
  if (rekap.totalKasMasuk > 0) b.line(barisDuaKolom('+ Kas Masuk', rp(rekap.totalKasMasuk), cols));
  if (rekap.totalBayarPiutangTunai > 0) b.line(barisDuaKolom('+ Bayar Kasbon', rp(rekap.totalBayarPiutangTunai), cols));
  if (rekap.totalOpexTunai > 0) b.line(barisDuaKolom('- Opex Tunai', `-${rp(rekap.totalOpexTunai)}`, cols));
  if (rekap.totalKasKeluar > 0) b.line(barisDuaKolom('- Petty Cash', `-${rp(rekap.totalKasKeluar)}`, cols));
  if (rekap.totalBayarUtangTunai > 0) b.line(barisDuaKolom('- Bayar Utang', `-${rp(rekap.totalBayarUtangTunai)}`, cols));
  b.line(garis);
  b.bold(true).line(barisDuaKolom('Ekspektasi Kas', rp(rekap.ekspektasi), cols));
  b.line(barisDuaKolom('Uang Fisik', rp(rekap.uangFisik), cols));
  b.line(barisDuaKolom(`Selisih (${rekap.status})`, `${rekap.selisih > 0 ? '+' : ''}${rp(rekap.selisih)}`, cols)).bold(false);
  b.line(garis);
  b.line(barisDuaKolom('QRIS (Non-laci)', rp(rekap.totalQris || 0), cols));
  b.line(barisDuaKolom('Online (Bersih)', rp(rekap.totalOnline || 0), cols));
  if (rekap.catatan) b.line(garis).line(`Catatan: ${teksThermalAman(rekap.catatan)}`);
  b.line(garis).align('center').line('TakarKas POS').feed(4);
  if (autoPotong) b.cut();
  return b.build();
}

/** Bangun byte ESC/POS untuk tes cetak printer. */
export function buatTesCetakEscPos(pengaturan = {}, opsi = {}) {
  const lebarMm = opsi.lebar ?? pengaturan.printerLebar ?? 58;
  const cols = lebarKarakter(lebarMm);
  const garis = '='.repeat(cols);
  const b = new EscPosBuilder().init();
  b.align('center').bold(true).tinggi(true).line('TES CETAK OK').tinggi(false).bold(false);
  b.line(pengaturan.namaToko || 'TakarKas');
  b.line(`Kertas ${lebarMm}mm (${cols} kolom)`);
  b.line(garis).align('left');
  b.line(barisDuaKolom('Kopi Susu Gula Aren', 'Rp18.000', cols));
  b.line(barisDuaKolom('Roti Bakar Keju', 'Rp14.000', cols));
  b.line(garis).align('center').line('Printer siap digunakan!').feed(4);
  if (pengaturan.printerAutoPotong !== false) b.cut();
  return b.build();
}

/** Konversi Uint8Array ke Base64 (aman untuk browser & Node). */
export function uint8KeBase64(bytes) {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  if (typeof btoa === 'function') return btoa(bin);
  return Buffer.from(bytes).toString('base64');
}

/** Cek apakah browser mendukung Web Bluetooth API. */
export function dukunganBluetooth() {
  return typeof navigator !== 'undefined' && !!navigator.bluetooth && typeof navigator.bluetooth.requestDevice === 'function';
}

/** Info printer Bluetooth yang sedang tersambung di sesi ini. */
export function infoPrinterBT() {
  const d = koneksiAktif.device;
  if (!d || !d.gatt?.connected || !koneksiAktif.characteristic) return { terhubung: false, nama: '' };
  return { terhubung: true, nama: d.name || 'Printer Thermal BT' };
}

/** Putus koneksi printer Bluetooth aktif. */
export function putusPrinterBT() {
  try { koneksiAktif.device?.gatt?.disconnect(); } catch { /* */ }
  koneksiAktif = { device: null, characteristic: null };
}

/** Hubungkan ke printer thermal melalui Web Bluetooth API. */
export async function hubungkanPrinterBT() {
  if (!dukunganBluetooth()) {
    throw new Error('Browser ini belum mendukung Web Bluetooth. Gunakan Chrome/Edge di Android/Desktop, atau pilih mode RawBT.');
  }
  const device = await navigator.bluetooth.requestDevice({
    acceptAllDevices: true,
    optionalServices: BT_SERVICES,
  });
  const server = await device.gatt.connect();
  let characteristic = null;

  for (const uuid of BT_SERVICES) {
    try {
      const service = await server.getPrimaryService(uuid);
      const chars = await service.getCharacteristics();
      characteristic = chars.find((c) => c.properties.writeWithoutResponse || c.properties.write);
      if (characteristic) break;
    } catch { /* lanjut cek service lain */ }
  }
  if (!characteristic) {
    const services = await server.getPrimaryServices();
    for (const srv of services) {
      const chars = await srv.getCharacteristics();
      characteristic = chars.find((c) => c.properties.writeWithoutResponse || c.properties.write);
      if (characteristic) break;
    }
  }
  if (!characteristic) {
    try { device.gatt.disconnect(); } catch { /* */ }
    throw new Error('Perangkat Bluetooth ini tidak memiliki layanan cetak thermal (GATT write). Pastikan memilih printer thermal BLE, atau gunakan mode RawBT untuk printer Bluetooth klasik.');
  }
  device.addEventListener?.('gattserverdisconnected', () => {
    if (koneksiAktif.device === device) koneksiAktif = { device: null, characteristic: null };
  });
  koneksiAktif = { device, characteristic };
  return { nama: device.name || 'Printer Thermal BT' };
}

/** Kirim byte ESC/POS ke printer Bluetooth dengan chunking 100 byte agar buffer printer stabil. */
export async function cetakBluetooth(bytes) {
  if (!infoPrinterBT().terhubung) await hubungkanPrinterBT();
  const ch = koneksiAktif.characteristic;
  const CHUNK = 100;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    const slice = bytes.slice(i, i + CHUNK);
    if (ch.properties.writeWithoutResponse && typeof ch.writeValueWithoutResponse === 'function') {
      await ch.writeValueWithoutResponse(slice);
    } else {
      await ch.writeValue(slice);
    }
    await new Promise((r) => setTimeout(r, 20));
  }
  return { ok: true, nama: koneksiAktif.device?.name || 'Printer Thermal' };
}

/**
 * Cetak lewat aplikasi pendamping RawBT (Android) menggunakan skema intent `rawbt:base64,...`.
 * Cocok untuk printer thermal Bluetooth klasik (SPP) maupun USB OTG di Android.
 */
export function buatUrlRawBT(bytes) {
  return `rawbt:base64,${uint8KeBase64(bytes)}`;
}

export function cetakRawBT(bytes) {
  const url = buatUrlRawBT(bytes);
  try {
    window.location.href = url;
    return { ok: true };
  } catch {
    return { ok: false, pesan: 'Gagal membuka aplikasi RawBT. Pastikan aplikasi RawBT sudah terpasang di HP Android.' };
  }
}

/** Cetak terpadu sesuai mode di pengaturan ('bluetooth' | 'rawbt'). */
export async function cetakThermal(bytes, pengaturan = {}, modePaksa) {
  const mode = modePaksa || pengaturan.printerMode || 'bluetooth';
  if (mode === 'rawbt') return cetakRawBT(bytes);
  return cetakBluetooth(bytes);
}
