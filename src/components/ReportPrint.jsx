import { createPortal } from 'react-dom';
import { formatRupiah as rp, formatTanggal, formatWaktu } from '../lib/format.js';
import { LABEL_CHANNEL, LABEL_METODE } from '../lib/calc.js';
import { hitungLabaRugi, ringkasKasbon } from '../lib/pembukuan.js';
import { labelRentang } from '../lib/tanggal.js';

/**
 * Laporan cetak A4: disembunyikan di layar, tampil saat window.print() (lihat @media print di index.css).
 * Dirender ke body lewat portal agar hanya laporan ini yang tercetak.
 */
export default function ReportPrint({ data, start, end }) {
  const tx = data.transaksi.filter((t) => t.tanggal >= start && t.tanggal <= end).sort((a, b) => a.waktu.localeCompare(b.waktu));
  const ox = data.opex.filter((o) => o.tanggal >= start && o.tanggal <= end);
  const tk = data.tutupKas.filter((k) => k.tanggal >= start && k.tanggal <= end).sort((a, b) => a.tanggal.localeCompare(b.tanggal));
  const pl = hitungLabaRugi(data, start, end);
  const kb = ringkasKasbon(data.kasbon, end);
  const g = data.pengaturan;
  return createPortal(
    <div className="laporan-cetak" aria-hidden="true">
      <header style={{ borderBottom: '2px solid #000', paddingBottom: 6, marginBottom: 10 }}>
        <h1 style={{ fontSize: '16pt', fontWeight: 800, margin: 0 }}>{g.namaToko}</h1>
        {g.alamat && <p style={{ margin: 0 }}>{g.alamat}</p>}
        <p style={{ margin: 0 }}>Laporan Pembukuan & Laba Rugi ({start === end ? 'Harian' : 'Periode'}): {labelRentang(start, end)} · dicetak {formatTanggal(end)}</p>
      </header>
      <section>
        <h2 style={{ fontSize: '12pt', fontWeight: 700 }}>Ringkasan Laba Rugi</h2>
        <table><tbody>
          {[
            ['Penjualan Bruto', pl.penjualanBruto],
            ['Diskon Penjualan', -pl.diskon],
            ['Pendapatan Bersih (Omzet)', pl.omzet],
            ['Total Modal Bahan (HPP)', -pl.hpp],
            ['Total Potongan Aplikasi', -pl.komisi],
            ['Laba Kotor', pl.labaKotor],
            ['Pengeluaran Operasional (Opex)', -pl.opex],
            ['Laba Bersih Riil', pl.labaBersih],
            ['Pro-rata Beban Rutin Bulanan', -pl.bebanRutinProrata],
            ['Laba Bersih (Setelah Beban Rutin)', pl.labaBersihDenganRutin],
            ['Estimasi PPh Final UMKM (0,5%)', pl.pphFinalEstimasi],
          ].map(([l, v]) => (
            <tr key={l}><th>{l}</th><td className="r">{rp(v)}</td></tr>
          ))}
          <tr><th>Jumlah transaksi selesai</th><td className="r">{pl.jumlahTransaksi} ({pl.totalPorsi} porsi)</td></tr>
          <tr><th>Piutang Pelanggan (Kasbon) Aktif</th><td className="r">{rp(kb.sisaPiutang)} ({kb.jumlahPiutangAktif} akun)</td></tr>
          <tr><th>Utang Supplier (Tempo) Aktif</th><td className="r">{rp(kb.sisaUtang)} ({kb.jumlahUtangAktif} akun)</td></tr>
        </tbody></table>
      </section>
      <section style={{ marginTop: 12 }}>
        <h2 style={{ fontSize: '12pt', fontWeight: 700 }}>Transaksi</h2>
        <table>
          <thead><tr><th>ID</th><th>Waktu</th><th>Channel</th><th>Item</th><th>Bayar</th><th className="r">Omzet</th><th className="r">Komisi</th><th className="r">HPP</th><th className="r">Laba</th></tr></thead>
          <tbody>
            {tx.map((t) => (
              <tr key={t.id} style={t.status === 'void' ? { textDecoration: 'line-through', color: '#666' } : undefined}>
                <td>{t.id}{t.status === 'void' ? ' (VOID)' : ''}</td><td>{start === end ? formatWaktu(t.waktu) : `${t.tanggal} ${formatWaktu(t.waktu)}`}</td><td>{LABEL_CHANNEL[t.channel]}</td>
                <td>{t.items.map((i) => `${i.qty}x ${i.nama}`).join(', ')}</td><td>{LABEL_METODE[t.metodeBayar]}</td>
                <td className="r">{rp(t.omzet)}</td><td className="r">{rp(t.komisi)}</td><td className="r">{rp(t.hpp)}</td><td className="r">{rp(t.laba)}</td>
              </tr>
            ))}
            {!tx.length && <tr><td colSpan={9}>Tidak ada transaksi.</td></tr>}
          </tbody>
        </table>
      </section>
      <section style={{ marginTop: 12 }}>
        <h2 style={{ fontSize: '12pt', fontWeight: 700 }}>Pengeluaran Operasional</h2>
        <table>
          <thead><tr><th>Tanggal</th><th>Nama</th><th>Kategori</th><th>Metode</th><th className="r">Nominal</th></tr></thead>
          <tbody>
            {ox.map((o) => <tr key={o.id}><td>{o.tanggal}</td><td>{o.nama}</td><td>{o.kategori}</td><td>{o.metode === 'tunai' ? 'Tunai' : 'Non-Tunai'}</td><td className="r">{rp(o.nominal)}</td></tr>)}
            {!ox.length && <tr><td colSpan={5}>Tidak ada pengeluaran.</td></tr>}
          </tbody>
        </table>
      </section>
      <section style={{ marginTop: 12 }}>
        <h2 style={{ fontSize: '12pt', fontWeight: 700 }}>Rekap Tutup Kasir</h2>
        <table>
          <thead><tr><th>Tanggal</th><th className="r">Modal Awal</th><th className="r">Ekspektasi</th><th className="r">Uang Fisik</th><th className="r">Selisih</th><th>Status</th></tr></thead>
          <tbody>
            {tk.map((k) => <tr key={k.tanggal}><td>{k.tanggal}</td><td className="r">{rp(k.modalAwal)}</td><td className="r">{rp(k.ekspektasi)}</td><td className="r">{rp(k.uangFisik)}</td><td className="r">{rp(k.selisih)}</td><td>{k.status}</td></tr>)}
            {!tk.length && <tr><td colSpan={6}>Belum ada rekap tutup kasir.</td></tr>}
          </tbody>
        </table>
      </section>
      <section style={{ marginTop: 28, display: 'flex', justifyContent: 'space-between' }}>
        {['Kasir', 'Pemilik'].map((p) => (
          <div key={p} style={{ width: '40%', textAlign: 'center' }}>
            <p style={{ margin: 0 }}>{p}</p>
            <div style={{ height: 60 }} />
            <p style={{ margin: 0, borderTop: '1px solid #000' }}>(nama & tanda tangan)</p>
          </div>
        ))}
      </section>
    </div>,
    document.body,
  );
}
