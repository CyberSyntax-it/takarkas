// AI di perangkat: deteksi kejanggalan dengan statistik robust (median & MAD). Modul murni.
import { addDays, daftarTanggal, tglPendek } from '../tanggal.js';
import { selesai } from '../calc.js';
import { formatRupiah as rp, formatPersen } from '../format.js';

/** Median sebuah larik angka. */
export function median(a) {
  if (!a.length) return 0;
  const s = [...a].sort((x, y) => x - y);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/**
 * Skor-z robust (modified z-score, Iglewicz-Hoaglin): 0.6745 (x - median) / MAD.
 * Bila MAD 0, dipakai rata-rata simpangan absolut agar tidak membagi nol.
 */
export function zRobust(x, sampel) {
  const med = median(sampel);
  let mad = median(sampel.map((v) => Math.abs(v - med)));
  if (!mad) mad = sampel.reduce((a, v) => a + Math.abs(v - med), 0) / (sampel.length || 1) || 1;
  return (0.6745 * (x - med)) / mad;
}

/**
 * Cari kejanggalan pada 7 hari terakhir dibanding 28 hari sebelumnya.
 * @returns {{id:string, tingkat:'bahaya'|'peringatan'|'info', judul:string, detail:string, ke?:string}[]}
 */
export function deteksiKejanggalan(data, today) {
  const hasil = [];
  const kemarin = addDays(today, -1);
  const awalRiwayat = addDays(kemarin, -34);
  const hari = daftarTanggal(awalRiwayat, kemarin);
  const per = Object.fromEntries(hari.map((k) => [k, { omzet: 0, n: 0, voidN: 0, voidRp: 0, diskon: 0, oleh: {} }]));
  for (const t of data.transaksi) {
    const d = per[t.tanggal];
    if (!d) continue;
    if (selesai(t)) { d.omzet += t.omzet; d.n += 1; d.diskon += t.diskon; }
    else { d.voidN += 1; d.voidRp += t.omzet; d.oleh[t.oleh] = (d.oleh[t.oleh] || 0) + 1; }
  }
  const aktif = hari.filter((k) => per[k].n > 0 || per[k].voidN > 0);
  const latih = aktif.filter((k) => k < addDays(kemarin, -6));
  const baru = hari.filter((k) => k >= addDays(kemarin, -6));

  // 1) Omzet harian anjlok / melonjak
  if (latih.length >= 7) {
    const sampel = latih.map((k) => per[k].omzet);
    for (const k of baru) {
      if (!per[k].n && !aktif.includes(k)) continue;
      const z = zRobust(per[k].omzet, sampel);
      if (z <= -3.5) hasil.push({ id: `omzet-turun-${k}`, tingkat: 'peringatan', judul: `Omzet ${tglPendek(k)} anjlok`, detail: `${rp(per[k].omzet)}, jauh di bawah biasanya (median ${rp(median(sampel))}). Cek apakah ada transaksi yang lupa dicatat atau toko tutup lebih awal.`, ke: 'riwayat' });
      else if (z >= 3.5) hasil.push({ id: `omzet-naik-${k}`, tingkat: 'info', judul: `Omzet ${tglPendek(k)} melonjak`, detail: `${rp(per[k].omzet)}, jauh di atas biasanya (median ${rp(median(sampel))}). Cari tahu penyebabnya agar bisa diulang.`, ke: 'riwayat' });
    }
  }

  // 2) Void berulang
  for (const k of [...baru, today]) {
    const d = per[k] || (() => { const x = { n: 0, voidN: 0, voidRp: 0, oleh: {} }; for (const t of data.transaksi) if (t.tanggal === k) { if (selesai(t)) x.n++; else { x.voidN++; x.voidRp += t.omzet; x.oleh[t.oleh] = (x.oleh[t.oleh] || 0) + 1; } } return x; })();
    const rasio = d.voidN / Math.max(1, d.n + d.voidN);
    if (d.voidN >= 3 || (d.voidN >= 2 && rasio > 0.1)) {
      const pelaku = Object.entries(d.oleh).sort((a, b) => b[1] - a[1])[0];
      hasil.push({ id: `void-${k}`, tingkat: 'bahaya', judul: `${d.voidN} transaksi di-void pada ${k === today ? 'hari ini' : tglPendek(k)}`, detail: `Total ${rp(d.voidRp)} (${formatPersen(rasio * 100, 0)} dari transaksi hari itu)${pelaku ? `, sebagian besar oleh ${pelaku[0] === 'kasir' ? 'Kasir' : 'Pemilik'}` : ''}. Periksa alasannya di Riwayat dan Log Aktivitas.`, ke: 'riwayat' });
    }
  }

  // 3) Kas laci sering kurang
  const kas = data.tutupKas.filter((k) => k.tanggal >= addDays(today, -13));
  const kurang = kas.filter((k) => k.status === 'KURANG');
  if (kurang.length >= 2) {
    const total = -kurang.reduce((a, k) => a + k.selisih, 0);
    hasil.push({ id: 'kas-kurang', tingkat: 'bahaya', judul: `Uang laci kurang ${kurang.length} kali dalam 14 hari`, detail: `Total kekurangan ${rp(total)}. ${kurang.filter((k) => k.oleh === 'kasir').length >= 2 ? 'Terjadi pada shift Kasir. ' : ''}Bicarakan dengan kasir dan cek kembalian serta pengeluaran yang belum dicatat.`, ke: 'riwayat' });
  }

  // 4) Diskon tidak wajar
  if (latih.length >= 7) {
    const sampel = latih.map((k) => per[k].diskon);
    for (const k of baru) {
      const v = per[k].diskon;
      if (v >= 20000 && zRobust(v, sampel) >= 3.5) hasil.push({ id: `diskon-${k}`, tingkat: 'peringatan', judul: `Diskon ${tglPendek(k)} tidak biasa`, detail: `Total diskon ${rp(v)}, jauh di atas biasanya (median ${rp(median(sampel))}).`, ke: 'riwayat' });
    }
  }

  // 5) Penjualan menu turun tajam (7 hari terakhir vs rata-rata mingguan 21 hari sebelumnya)
  const qty = (id, a, b) => data.transaksi.reduce((s, t) => (selesai(t) && t.tanggal >= a && t.tanggal <= b ? s + t.items.filter((i) => i.produkId === id).reduce((x, i) => x + i.qty, 0) : s), 0);
  if (latih.length >= 14) {
    for (const p of data.produk) {
      const kini = qty(p.id, addDays(kemarin, -6), kemarin);
      const dulu = qty(p.id, addDays(kemarin, -27), addDays(kemarin, -7)) / 3;
      if (dulu >= 5 && kini < dulu * 0.5) hasil.push({ id: `menu-${p.id}`, tingkat: 'peringatan', judul: `Penjualan ${p.nama} turun ${formatPersen(((dulu - kini) / dulu) * 100, 0)}`, detail: `${kini} porsi minggu ini, biasanya sekitar ${Math.round(dulu)} porsi per minggu. Cek rasa, stok, atau harga.`, ke: 'hpp' });
    }
  }
  const urut = { bahaya: 0, peringatan: 1, info: 2 };
  return hasil.sort((a, b) => urut[a.tingkat] - urut[b.tingkat]);
}
