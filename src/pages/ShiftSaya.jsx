import { useMemo } from 'react';
import { ShoppingCart, ArrowLeftRight, Calculator, Coins, QrCode, UtensilsCrossed, Wallet, Clock, Receipt, KeyRound } from 'lucide-react';
import { useApp } from '../state/store.jsx';
import { BadgeChannel, Kosong, cx } from '../components/ui.jsx';
import { formatRupiah as rp, formatTanggal, formatWaktu } from '../lib/format.js';
import { LABEL_METODE, selesai, isOnline } from '../lib/calc.js';
import { ringkasTutupToko } from '../lib/pembukuan.js';

/**
 * Dashboard Ringkas khusus Shift Kasir (tanpa data HPP, margin, profit bersih, maupun anomali AI).
 * Fokus pada kelancaran operasional shift saat ini & serah terima ganti shift yang mudah.
 */
export default function ShiftSaya({ buka, today, bukaGantiShift }) {
  const { data, akunAktif } = useApp();
  const nama = akunAktif?.nama || 'Kasir';

  const shiftHari = useMemo(() => (data.shiftKas || []).filter((s) => s.tanggal === today), [data.shiftKas, today]);
  const shiftAktif = useMemo(() => [...shiftHari].reverse().find((s) => s.status === 'buka'), [shiftHari]);
  const ringkas = useMemo(() => ringkasTutupToko(data, today), [data, today]);
  const trxHari = useMemo(() => (data.transaksi || []).filter((t) => t.tanggal === today).sort((a, b) => b.waktu.localeCompare(a.waktu)), [data.transaksi, today]);
  const trxSaya = useMemo(() => trxHari.filter((t) => selesai(t) && (t.olehNama === nama || !t.olehNama)), [trxHari, nama]);
  const omzetSaya = useMemo(() => trxSaya.reduce((s, t) => s + t.omzet, 0), [trxSaya]);
  const openBills = data.pesananTahan || [];
  const pettyHari = useMemo(() => (data.kasLaci || []).filter((k) => k.tanggal === today), [data.kasLaci, today]);
  const pettyKeluar = pettyHari.filter((k) => k.jenis === 'keluar').reduce((s, k) => s + k.nominal, 0);

  return (
    <div className="px-3 md:px-6 py-5 pb-12 max-w-5xl mx-auto space-y-5">
      {/* Banner Halo & Status Shift */}
      <section className="hero-samudra rounded-[20px] p-5 sm:p-6">
        <div className="relative z-10 flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-bold tracking-wide text-[#E0F2FE]">
              Ringkasan Shift Kasir · {formatTanggal(today)}
            </p>
            <h1 className="text-2xl sm:text-3xl font-extrabold pt-0.5 text-white">Halo, {nama}</h1>
            <p className="text-sm text-[#E0F2FE] flex items-center gap-1.5">
              <KeyRound size={15} aria-hidden="true" />
              {shiftAktif
                ? `Shift aktif sejak ${formatWaktu(shiftAktif.waktuBuka)} · Modal laci ${rp(shiftAktif.modalAwal)}`
                : 'Shift hari ini belum dibuka. Buka shift dulu di Kasir atau mulai serah terima.'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="press min-h-11 px-4 rounded-lg bg-white text-brand-700 font-extrabold text-sm inline-flex items-center gap-1.5" onClick={() => buka('kasir')}>
              <ShoppingCart size={16} aria-hidden="true" />Buka Kasir
            </button>
            {bukaGantiShift && (
              <button type="button" className="press min-h-11 px-4 rounded-lg bg-[#072A4D]/50 hover:bg-[#072A4D]/70 text-white border border-white/30 font-bold text-sm inline-flex items-center gap-1.5" onClick={bukaGantiShift}>
                <ArrowLeftRight size={16} aria-hidden="true" />Ganti Shift
              </button>
            )}
          </div>
        </div>
      </section>

      {/* 4 Kartu Operasional Shift (tanpa HPP/Laba) */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3.5" aria-label="Ringkasan operasional shift">
        <div className="card card-hover p-4">
          <p className="text-xs font-bold text-muted flex items-center gap-1.5"><Receipt size={15} className="text-brand-700" aria-hidden="true" />Penjualan Shift Anda</p>
          <p className="num text-xl sm:text-2xl font-extrabold text-ink mt-2">{rp(omzetSaya)}</p>
          <p className="text-xs text-muted mt-0.5">{trxSaya.length} transaksi selesai</p>
        </div>
        <div className="card card-hover p-4">
          <p className="text-xs font-bold text-muted flex items-center gap-1.5"><Coins size={15} className="text-lagoon-700" aria-hidden="true" />Tunai Hari Ini</p>
          <p className="num text-xl sm:text-2xl font-extrabold text-ink mt-2">{rp(ringkas.tunai)}</p>
          <p className="text-xs text-muted mt-0.5">Total penjualan tunai toko</p>
        </div>
        <div className="card card-hover p-4">
          <p className="text-xs font-bold text-muted flex items-center gap-1.5"><QrCode size={15} className="text-brand-700" aria-hidden="true" />QRIS & Online</p>
          <p className="num text-xl sm:text-2xl font-extrabold text-ink mt-2">{rp(ringkas.qris + ringkas.online)}</p>
          <p className="text-xs text-muted mt-0.5">QRIS {rp(ringkas.qris)} · Ojol {rp(ringkas.online)}</p>
        </div>
        <div className="card card-hover p-4">
          <p className="text-xs font-bold text-muted flex items-center gap-1.5"><UtensilsCrossed size={15} className="text-warn-700" aria-hidden="true" />Open Bill & Petty Cash</p>
          <p className="num text-xl sm:text-2xl font-extrabold text-ink mt-2">{openBills.length} meja</p>
          <p className="text-xs text-muted mt-0.5">Petty cash keluar {rp(pettyKeluar)}</p>
        </div>
      </section>

      {/* Aksi Cepat Shift */}
      <section className="grid sm:grid-cols-3 gap-3.5">
        <button type="button" className="card card-hover press p-4 text-left flex items-center gap-3.5" onClick={bukaGantiShift}>
          <span className="grid place-items-center size-11 rounded-2xl bg-brand-50 text-brand-700 shrink-0"><ArrowLeftRight size={20} /></span>
          <span><b className="block text-sm text-ink">Ganti Shift Kasir</b><span className="text-xs text-muted">Serah terima uang laci ke kasir berikutnya</span></span>
        </button>
        <button type="button" className="card card-hover press p-4 text-left flex items-center gap-3.5" onClick={() => buka('riwayat')}>
          <span className="grid place-items-center size-11 rounded-2xl bg-lagoon-50 text-lagoon-700 shrink-0"><Calculator size={20} /></span>
          <span><b className="block text-sm text-ink">Tutup Shift & Kirim WA</b><span className="text-xs text-muted">Hitung uang laci & kirim rekap ke Owner</span></span>
        </button>
        <button type="button" className="card card-hover press p-4 text-left flex items-center gap-3.5" onClick={() => buka('kasir')}>
          <span className="grid place-items-center size-11 rounded-2xl bg-warn-50 text-warn-700 shrink-0"><Wallet size={20} /></span>
          <span><b className="block text-sm text-ink">Catat Petty Cash</b><span className="text-xs text-muted">Pengeluaran laci (es batu, plastik, parkir)</span></span>
        </button>
      </section>

      {/* Riwayat Shift Hari Ini */}
      {shiftHari.length > 0 && (
        <section className="card p-4 space-y-2.5">
          <h2 className="font-extrabold text-sm flex items-center gap-2"><Clock size={17} className="text-brand-700" />Riwayat Pergantian Shift Hari Ini</h2>
          <ul className="divide-y divide-line text-sm">
            {shiftHari.map((s) => (
              <li key={s.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-bold">{s.namaKasir || (s.olehBuka === 'kasir' ? 'Kasir' : 'Owner')} {s.penerimaShift && <span className="text-muted font-normal">→ {s.penerimaShift}</span>}</p>
                  <p className="text-xs text-muted">Buka {formatWaktu(s.waktuBuka)}{s.waktuTutup ? ` · Tutup ${formatWaktu(s.waktuTutup)}` : ''} {s.catatanBuka ? `· ${s.catatanBuka}` : ''}</p>
                </div>
                <div className="text-right">
                  <span className={cx('text-xs font-extrabold rounded-full px-2.5 py-0.5', s.status === 'buka' ? 'bg-brand-50 text-brand-700' : 'bg-soft text-muted')}>
                    {s.status === 'buka' ? 'AKTIF' : 'SELESAI'}
                  </span>
                  <p className="text-xs text-muted num mt-0.5">Modal {rp(s.modalAwal)}{s.uangDiserahkan != null ? ` · Serah ${rp(s.uangDiserahkan)}` : ''}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Transaksi Terakhir Hari Ini */}
      <section className="card p-4 space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="font-extrabold text-sm">Transaksi Terakhir Hari Ini ({trxHari.length})</h2>
          <button type="button" className="text-xs font-bold text-brand-700 hover:underline" onClick={() => buka('riwayat')}>Lihat semua →</button>
        </div>
        {trxHari.length === 0 ? (
          <Kosong icon={Receipt} judul="Belum ada transaksi hari ini" teks="Mulai catat pesanan pelanggan di halaman Kasir." />
        ) : (
          <ul className="divide-y divide-line text-sm">
            {trxHari.slice(0, 8).map((t) => {
              const v = t.status === 'void';
              return (
                <li key={t.id} className="py-2.5 flex items-center gap-3">
                  <span className="num text-xs text-muted w-11">{formatWaktu(t.waktu)}</span>
                  <div className="flex-1 min-w-0">
                    <p className={cx('font-semibold truncate', v && 'line-through text-muted')}>{t.items.map((i) => `${i.qty}× ${i.nama}`).join(', ')}</p>
                    <p className="text-xs text-muted flex items-center gap-1.5 mt-0.5">
                      <BadgeChannel ch={t.channel} kecil />{LABEL_METODE[t.metodeBayar]}{t.olehNama ? ` · ${t.olehNama}` : ''}{v && <b className="text-danger">VOID</b>}
                    </p>
                  </div>
                  <span className={cx('num font-bold', v && 'line-through text-muted')}>{rp(t.omzet)}</span>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
