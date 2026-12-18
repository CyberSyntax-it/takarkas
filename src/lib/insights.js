// Asisten Keuangan: saran berbasis aturan, bahasa awam, maks 3, urut paling penting. Modul murni.
import { formatRupiah as rp, formatPersen } from './format.js';
import { addDays, tglPendek } from './tanggal.js';
import { PLATFORM, LABEL_CHANNEL, CHANNELS, hitungHPP, hitungMargin, simulasiPorsi, tarifTertinggi, hargaOnline, selesai } from './calc.js';
import { ringkasKasbon } from './pembukuan.js';

/**
 * @typedef {{id:string, prioritas:number, tingkat:'bahaya'|'peringatan'|'info', teks:string, aksi?:{label:string, ke:string, produkId?:string}}} Saran
 */

/**
 * Susun saran untuk periode [start..end].
 * @param {object} data data aplikasi
 * @param {object} r hasil ringkasPeriode
 * @param {{start:string, end:string, today:string, maks?:number}} p
 * @returns {Saran[]}
 */
export function susunSaran(data, r, { start, end, today, maks = 3 }) {
  const g = data.pengaturan;
  const s = [];
  const periode = start === end ? 'hari ini' : 'periode ini';

  // (f) produk dengan harga di bawah HPP
  const rugi = data.produk.filter((p) => p.hargaOffline > 0 && p.hargaOffline < hitungHPP(p));
  if (rugi.length) s.push({ id: 'dibawah-hpp', prioritas: 100, tingkat: 'bahaya', teks: `${rugi[0].nama} dijual di bawah modal (harga ${rp(rugi[0].hargaOffline)}, modal ${rp(hitungHPP(rugi[0]))}). Setiap porsi terjual justru rugi.${rugi.length > 1 ? ` Ada ${rugi.length - 1} menu lain juga.` : ''}`, aksi: { label: 'Atur Harga', ke: 'hpp', produkId: rugi[0].id } });

  if (r.jumlah > 0 && r.labaBersih < 0) s.push({ id: 'rugi', prioritas: 95, tingkat: 'bahaya', teks: `${periode === 'hari ini' ? 'Hari ini' : 'Periode ini'} masih rugi ${rp(-r.labaBersih)}: biaya harian ${rp(r.opex)} lebih besar dari untung penjualan ${rp(r.labaKotor)}.`, aksi: { label: 'Lihat Biaya', ke: 'riwayat' } });

  // Kasbon / utang lewat jatuh tempo
  const kb = ringkasKasbon(data.kasbon, today);
  if (kb.terlambat.length > 0) {
    const k0 = kb.terlambat[0];
    s.push({
      id: 'kasbon-telat', prioritas: 92, tingkat: 'peringatan',
      teks: `${kb.terlambat.length} catatan kasbon/utang lewat jatuh tempo (${k0.tipe === 'utang' ? 'Utang ke' : 'Kasbon'} ${k0.namaPihak}: sisa ${rp(k0.sisa)}). Segera tindak lanjuti di Buku Kasbon.`,
      aksi: { label: 'Buku Kasbon', ke: 'pembukuan' },
    });
  }

  // Stok produk menipis / habis
  const stokTipis = (data.produk || []).filter((p) => p.stok != null && p.stok <= (p.stokMin ?? 5));
  if (stokTipis.length > 0) {
    s.push({
      id: 'stok-tipis', prioritas: 84, tingkat: 'peringatan',
      teks: `Stok ${stokTipis[0].nama} tinggal ${stokTipis[0].stok} porsi${stokTipis.length > 1 ? ` (+${stokTipis.length - 1} menu lain menipis)` : ''}. Segera siapkan stok agar tidak kehilangan penjualan.`,
      aksi: { label: 'Atur Stok', ke: 'hpp', produkId: stokTipis[0].id },
    });
  }

  // Pola janggal: void berulang di hari yang sama, selisih kas berulang
  const voidPerHari = {};
  for (const t of data.transaksi) if (t.status === 'void' && t.tanggal >= addDays(today, -6)) voidPerHari[t.tanggal] = (voidPerHari[t.tanggal] || 0) + 1;
  const hariVoid = Object.entries(voidPerHari).find(([, n]) => n >= 3);
  if (hariVoid) s.push({ id: 'void-berulang', prioritas: 90, tingkat: 'peringatan', teks: `Ada ${hariVoid[1]} transaksi dibatalkan (void) pada ${tglPendek(hariVoid[0])}. Cek alasannya di Riwayat dan Log Aktivitas.`, aksi: { label: 'Lihat Riwayat', ke: 'riwayat' } });
  const kurang7 = data.tutupKas.filter((k) => k.tanggal >= addDays(today, -6) && k.status === 'KURANG');
  if (kurang7.length >= 2) s.push({ id: 'kas-berulang', prioritas: 88, tingkat: 'peringatan', teks: `Uang laci KURANG ${kurang7.length} kali dalam 7 hari terakhir (total ${rp(-kurang7.reduce((a, k) => a + k.selisih, 0))}). Perlu dicek bersama kasir.`, aksi: { label: 'Lihat Rekap', ke: 'riwayat' } });

  // (e) tutup kasir terakhir ada selisih
  const tk = [...data.tutupKas].sort((a, b) => b.tanggal.localeCompare(a.tanggal))[0];
  if (tk && tk.selisih !== 0 && kurang7.length < 2) s.push({ id: 'kas', prioritas: 80, tingkat: 'peringatan', teks: `Tutup kasir terakhir (${tglPendek(tk.tanggal)}) ${tk.status} ${rp(Math.abs(tk.selisih))}. Cek kembalian dan biaya yang belum dicatat.`, aksi: { label: 'Lihat Rekap', ke: 'riwayat' } });

  // (d) Opex > 15% omzet
  if (r.omzet > 0 && r.opex / r.omzet > 0.15) s.push({ id: 'opex', prioritas: 70, tingkat: 'peringatan', teks: `Biaya harian ${periode} ${rp(r.opex)} = ${formatPersen((r.opex / r.omzet) * 100, 0)} dari omzet (lebih dari 15%). Cari biaya yang bisa ditekan.` });

  // Harga online belum menutup potongan aplikasi
  const k = tarifTertinggi(g);
  const murah = data.produk.filter((p) => p.hargaOnline < hargaOnline(p.hargaOffline, k));
  if (murah.length) s.push({ id: 'online-murah', prioritas: 65, tingkat: 'peringatan', teks: `Harga online ${murah[0].nama} belum menutup potongan aplikasi ${formatPersen(k * 100, 0)}. Saran: ${rp(hargaOnline(murah[0].hargaOffline, k))}.`, aksi: { label: 'Atur Harga', ke: 'hpp', produkId: murah[0].id } });

  // (a) komisi memakan X% omzet online
  const omzetOn = PLATFORM.reduce((a, c) => a + r.perChannel[c].omzet, 0);
  if (r.komisi > 0) s.push({ id: 'komisi', prioritas: 60, tingkat: 'info', teks: `Potongan aplikasi ${periode} ${rp(r.komisi)}, memakan ${formatPersen((r.komisi / omzetOn) * 100, 0)} dari omzet online ${rp(omzetOn)}. Angka untung di atas sudah dikurangi potongan ini.` });

  // (b) produk paling laku di online tapi untung bersihnya terkecil
  const volOn = {};
  for (const t of data.transaksi) {
    if (!selesai(t) || t.tanggal < start || t.tanggal > end || !PLATFORM.includes(t.channel)) continue;
    for (const it of t.items) volOn[it.produkId] = (volOn[it.produkId] || 0) + it.qty;
  }
  const kandidat = data.produk.filter((p) => volOn[p.id]).map((p) => ({ p, v: volOn[p.id], u: simulasiPorsi(p.hargaOnline, hitungHPP(p), k).untung })).sort((a, b) => b.v - a.v).slice(0, 3).sort((a, b) => a.u - b.u)[0];
  if (kandidat) s.push({ id: 'online-tipis', prioritas: 55, tingkat: 'info', teks: `${kandidat.p.nama} laris di aplikasi ojol (${kandidat.v} porsi) tapi untung bersihnya hanya ${rp(kandidat.u)} per porsi setelah potongan.`, aksi: { label: 'Atur Harga', ke: 'hpp', produkId: kandidat.p.id } });

  // (c) channel dengan laba per transaksi tertinggi
  const terbaik = CHANNELS.map((c) => ({ c, n: r.perChannel[c].jumlah, l: r.perChannel[c].jumlah ? r.perChannel[c].labaKotor / r.perChannel[c].jumlah : 0 })).filter((x) => x.n > 0).sort((a, b) => b.l - a.l)[0];
  if (terbaik && r.jumlah >= 3) s.push({ id: 'channel', prioritas: 40, tingkat: 'info', teks: `Untung per transaksi paling besar ada di ${LABEL_CHANNEL[terbaik.c]}: rata-rata ${rp(terbaik.l)} dari ${terbaik.n} transaksi.` });

  // Tips umum bila data belum cukup
  if (!s.length) {
    if (!data.produk.length) s.push({ id: 'tips-menu', prioritas: 1, tingkat: 'info', teks: 'Mulai dengan menambahkan menu dan rincian bahannya di Kalkulator HPP. Harga jual aman dihitung otomatis.', aksi: { label: 'Tambah Menu', ke: 'hpp' } });
    else if (!r.jumlah) s.push({ id: 'tips-jual', prioritas: 1, tingkat: 'info', teks: 'Belum ada penjualan di periode ini. Catat setiap penjualan di Kasir agar untung terlihat jujur.', aksi: { label: 'Ke Kasir', ke: 'kasir' } });
    else s.push({ id: 'tips-opex', prioritas: 1, tingkat: 'info', teks: 'Catat biaya harian (es batu, gas, listrik) di Riwayat supaya Untung Bersih Riil benar-benar menggambarkan uang yang jadi milik Anda.', aksi: { label: 'Catat Biaya', ke: 'riwayat' } });
  }
  return s.sort((a, b) => b.prioritas - a.prioritas).slice(0, maks);
}

/** Dipakai Kasir/HPP: apakah margin produk tipis. */
export const marginTipis = (p, ambang) => hitungMargin(p.hargaOffline, hitungHPP(p)) < ambang;
