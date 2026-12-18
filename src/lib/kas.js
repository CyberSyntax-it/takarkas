// Rekap kas Tutup Kasir. Modul murni.
import { toInt, toMoney } from './format.js';
import { selesai, isOnline } from './calc.js';

/** Pecahan uang untuk fitur "Hitung pecahan". */
export const PECAHAN = [100000, 50000, 20000, 10000, 5000, 2000, 1000, 500, 200, 100];

/** Jumlah uang dari hitungan lembar per pecahan. */
export function totalPecahan(hitung = {}) {
  return PECAHAN.reduce((s, p) => s + p * Math.min(Math.max(0, toInt(hitung[p])), 9999), 0);
}

/** COCOK bila 0, LEBIH bila > 0, KURANG bila < 0. */
export function statusSelisih(s) {
  return s === 0 ? 'COCOK' : s > 0 ? 'LEBIH' : 'KURANG';
}

/**
 * Ekspektasi Kas Tunai = Modal Awal + transaksi TUNAI offline (selesai) + Kas Masuk Laci + Pelunasan Piutang Tunai
 *                        - Opex tunai - Kas Keluar Laci - Bayar Utang Tunai.
 * Selisih = Fisik - Ekspektasi.
 * Contoh: 200.000 + 85.000 - 15.000 = 270.000; fisik 265.000 -> KURANG 5.000.
 */
export function hitungKas({ tanggal, modalAwal = 0, uangFisik = 0, transaksi = [], opex = [], kasLaci = [], kasbon = [] }) {
  const hari = transaksi.filter((t) => selesai(t) && t.tanggal === tanggal);
  const tunai = hari.filter((t) => t.channel === 'offline' && t.metodeBayar === 'tunai');
  const opexTunai = opex.filter((o) => o.tanggal === tanggal && o.metode === 'tunai');
  const laciHari = (kasLaci || []).filter((k) => k && k.tanggal === tanggal);
  const kasMasuk = laciHari.filter((k) => k.jenis === 'masuk');
  const kasKeluar = laciHari.filter((k) => k.jenis === 'keluar');

  let totalBayarPiutangTunai = 0, jumlahBayarPiutangTunai = 0;
  let totalBayarUtangTunai = 0, jumlahBayarUtangTunai = 0;
  for (const kb of kasbon || []) {
    if (!kb || kb.status === 'batal') continue;
    for (const p of kb.pembayaran || []) {
      if (p.tanggal !== tanggal || p.metode !== 'tunai') continue;
      if (kb.tipe === 'piutang') { totalBayarPiutangTunai += toMoney(p.nominal); jumlahBayarPiutangTunai++; }
      else if (kb.tipe === 'utang') { totalBayarUtangTunai += toMoney(p.nominal); jumlahBayarUtangTunai++; }
    }
  }

  const totalTunai = tunai.reduce((s, t) => s + toInt(t.omzet), 0);
  const totalOpexTunai = opexTunai.reduce((s, o) => s + toMoney(o.nominal), 0);
  const totalKasMasuk = kasMasuk.reduce((s, k) => s + toMoney(k.nominal), 0);
  const totalKasKeluar = kasKeluar.reduce((s, k) => s + toMoney(k.nominal), 0);
  const totalKasbonHari = hari.filter((t) => t.channel === 'offline' && t.metodeBayar === 'kasbon').reduce((s, t) => s + toInt(t.omzet), 0);

  const ekspektasi = toMoney(modalAwal) + totalTunai + totalKasMasuk + totalBayarPiutangTunai - totalOpexTunai - totalKasKeluar - totalBayarUtangTunai;
  const selisih = toMoney(uangFisik) - ekspektasi;
  return {
    tanggal, modalAwal: toMoney(modalAwal), uangFisik: toMoney(uangFisik),
    totalTunai, jumlahTunai: tunai.length,
    totalOpexTunai, jumlahOpexTunai: opexTunai.length,
    totalKasMasuk, jumlahKasMasuk: kasMasuk.length,
    totalKasKeluar, jumlahKasKeluar: kasKeluar.length,
    totalBayarPiutangTunai, jumlahBayarPiutangTunai,
    totalBayarUtangTunai, jumlahBayarUtangTunai,
    totalKasbonHari,
    totalQris: hari.filter((t) => t.channel === 'offline' && t.metodeBayar === 'qris').reduce((s, t) => s + toInt(t.omzet), 0),
    totalOnline: hari.filter((t) => isOnline(t.channel)).reduce((s, t) => s + toInt(t.omzet) - toInt(t.komisi), 0),
    ekspektasi, selisih, status: statusSelisih(selisih),
  };
}
