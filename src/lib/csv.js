// Generator CSV Laporan Harian untuk Excel Indonesia: pemisah ';', BOM UTF-8, angka mentah, tanggal ISO. Modul murni.
import { toInt } from './format.js';
import { formatWaktu } from './format.js';
import { LABEL_CHANNEL, LABEL_METODE, ringkasPeriode, selesai } from './calc.js';
import { buatJurnalOtomatis, hitungLabaRugi } from './pembukuan.js';

const BOM = '\uFEFF';

/**
 * Sel TEKS: cegah injeksi rumus (awalan = + - @ tab CR diberi ') dan escape tanda kutip / baris baru / pemisah.
 * @param {unknown} v
 */
export function selTeks(v) {
  let s = String(v ?? '');
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
/** Sel ANGKA: hanya angka murni (tanpa Rp/titik ribuan). */
export const selAngka = (v) => String(toInt(v));

const baris = (sel) => sel.join(';');

/**
 * Susun CSV laporan untuk rentang tanggal [start..end].
 * Bagian: transaksi, opex, rekap tutup kasir, lalu total di paling bawah. Void dicantumkan tetapi tidak dihitung.
 * @param {{transaksi:any[], opex:any[], tutupKas:any[], pengaturan:any}} data
 * @param {string} start
 * @param {string} end
 * @param {{denganPelanggan?: boolean}} [opsi] catatan/nama pelanggan hanya bila dicentang Pemilik
 * @returns {string}
 */
export function buatCsvLaporan(data, start, end, opsi = {}) {
  const tx = data.transaksi.filter((t) => t.tanggal >= start && t.tanggal <= end).sort((a, b) => a.waktu.localeCompare(b.waktu));
  const ox = data.opex.filter((o) => o.tanggal >= start && o.tanggal <= end).sort((a, b) => a.tanggal.localeCompare(b.tanggal));
  const tk = data.tutupKas.filter((k) => k.tanggal >= start && k.tanggal <= end).sort((a, b) => a.tanggal.localeCompare(b.tanggal));
  const r = ringkasPeriode(data.transaksi, data.opex, start, end);
  const out = [];
  out.push(baris([selTeks('Laporan TakarKas'), selTeks(data.pengaturan.namaToko), selTeks(start === end ? start : `${start} s/d ${end}`)]));
  out.push('');
  out.push(selTeks('TRANSAKSI'));
  const head = ['ID', 'Tanggal', 'Waktu', 'Channel', 'Kode Order', 'Item', 'Metode Bayar', 'Omzet', 'Komisi', 'HPP', 'Laba Transaksi', 'Status', 'Alasan Void'];
  if (opsi.denganPelanggan) head.push('Catatan/Pelanggan');
  out.push(baris(head.map(selTeks)));
  for (const t of tx) {
    const row = [selTeks(t.id), selTeks(t.tanggal), selTeks(formatWaktu(t.waktu)), selTeks(LABEL_CHANNEL[t.channel]), selTeks(t.kodeOrder),
      selTeks(t.items.map((i) => `${i.qty}x ${i.nama}`).join(', ')), selTeks(LABEL_METODE[t.metodeBayar]),
      selAngka(t.omzet), selAngka(t.komisi), selAngka(t.hpp), selAngka(t.laba), selTeks(selesai(t) ? 'selesai' : 'void'), selTeks(t.alasanVoid)];
    if (opsi.denganPelanggan) row.push(selTeks(t.catatan));
    out.push(baris(row));
  }
  out.push('');
  out.push(selTeks('PENGELUARAN OPERASIONAL (OPEX)'));
  out.push(baris(['Tanggal', 'Nama', 'Kategori', 'Metode', 'Nominal'].map(selTeks)));
  for (const o of ox) out.push(baris([selTeks(o.tanggal), selTeks(o.nama), selTeks(o.kategori), selTeks(o.metode === 'tunai' ? 'Tunai' : 'Non-Tunai'), selAngka(o.nominal)]));
  out.push('');
  out.push(selTeks('REKAP TUTUP KASIR'));
  out.push(baris(['Tanggal', 'Modal Awal', 'Ekspektasi', 'Uang Fisik', 'Selisih', 'Status'].map(selTeks)));
  for (const k of tk) out.push(baris([selTeks(k.tanggal), selAngka(k.modalAwal), selAngka(k.ekspektasi), selAngka(k.uangFisik), selAngka(k.selisih), selTeks(k.status)]));
  out.push('');
  out.push(selTeks('TOTAL (transaksi void tidak dihitung)'));
  out.push(baris(['Total Omzet', 'Total HPP', 'Total Komisi', 'Total Opex', 'Laba Bersih Riil'].map(selTeks)));
  out.push(baris([r.omzet, r.hpp, r.komisi, r.opex, r.labaBersih].map(selAngka)));
  return BOM + out.join('\r\n');
}

/** Nama file: TakarKas_Laporan_YYYY-MM-DD.csv (rentang: ..._YYYY-MM-DD_sd_YYYY-MM-DD.csv). */
export function namaFileCsv(start, end) {
  return start === end ? `TakarKas_Laporan_${end}.csv` : `TakarKas_Laporan_${start}_sd_${end}.csv`;
}

/**
 * Export Pembukuan Otomatis Lengkap (Jurnal Buku Kas + Laporan Laba Rugi + Buku Kasbon) untuk Excel Indonesia.
 */
export function buatCsvPembukuan(data, start, end) {
  const jurnal = buatJurnalOtomatis(data, start, end);
  const pl = hitungLabaRugi(data, start, end);
  const kbAktif = (data.kasbon || []).filter((k) => k.status !== 'batal');
  const out = [];
  out.push(baris([selTeks('Pembukuan Otomatis TakarKas'), selTeks(data.pengaturan.namaToko), selTeks(start === end ? start : `${start} s/d ${end}`)]));
  out.push('');
  out.push(selTeks('LAPORAN LABA RUGI (INCOME STATEMENT)'));
  out.push(baris(['Pos', 'Nominal'].map(selTeks)));
  const plBaris = [
    ['Penjualan Bruto', pl.penjualanBruto],
    ['Diskon Penjualan', -pl.diskon],
    ['Pendapatan Bersih (Omzet)', pl.omzet],
    ['Harga Pokok Penjualan (HPP)', -pl.hpp],
    ['Komisi Platform Online', -pl.komisi],
    ['Laba Kotor', pl.labaKotor],
    ['Total Biaya Operasional (Opex)', -pl.opex],
    ['Laba Bersih Riil', pl.labaBersih],
    ['Pro-rata Beban Rutin Bulanan', -pl.bebanRutinProrata],
    ['Laba Bersih (setelah pro-rata beban rutin)', pl.labaBersihDenganRutin],
    ['Estimasi PPh Final UMKM (0,5%)', pl.pphFinalEstimasi],
  ];
  for (const [l, v] of plBaris) out.push(baris([selTeks(l), selAngka(v)]));

  out.push('');
  out.push(selTeks('JURNAL BUKU KAS OTOMATIS'));
  out.push(baris(['Tanggal', 'Waktu', 'Sumber', 'Akun', 'Arah', 'Nominal', 'Potongan', 'Bersih', 'Saldo Berjalan', 'Keterangan'].map(selTeks)));
  for (const b of jurnal.baris) {
    out.push(baris([
      selTeks(b.tanggal), selTeks(formatWaktu(b.waktu)), selTeks(b.sumber), selTeks(b.akun),
      selTeks(b.arusKas ? (b.arah === 'masuk' ? 'Masuk' : 'Keluar') : 'Kredit'),
      selAngka(b.nominal), selAngka(b.potongan), selAngka(b.bersih), selAngka(b.saldoBerjalan), selTeks(b.keterangan),
    ]));
  }
  out.push('');
  out.push(selTeks('BUKU KASBON (PIUTANG & UTANG)'));
  out.push(baris(['Tipe', 'Tanggal', 'Jatuh Tempo', 'Nama Pihak', 'Keterangan', 'Total', 'Dibayar', 'Sisa', 'Status'].map(selTeks)));
  for (const k of kbAktif) {
    out.push(baris([
      selTeks(k.tipe === 'utang' ? 'Utang Supplier' : 'Piutang Pelanggan'), selTeks(k.tanggal), selTeks(k.jatuhTempo || '-'),
      selTeks(k.namaPihak), selTeks(k.keterangan), selAngka(k.total), selAngka(k.dibayar), selAngka(Math.max(0, k.total - k.dibayar)), selTeks(k.status),
    ]));
  }
  return BOM + out.join('\r\n');
}
