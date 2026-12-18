import { useMemo, useState } from 'react';
import { BookOpen, FileSpreadsheet, Target, HandCoins, Download, Printer, Plus, Trash2, MessageCircle, CircleCheck, TriangleAlert, Clock, ArrowDownLeft, ArrowUpRight, Search, Building2, CheckCircle2, Pencil, Calculator, ShieldCheck, Award, Gift, PiggyBank, SlidersHorizontal, Star } from 'lucide-react';
import { useApp } from '../state/store.jsx';
import { Modal, Kosong, Segmen, InputUang, Field, cx, unduh, Konfirmasi } from '../components/ui.jsx';
import ReportPrint from '../components/ReportPrint.jsx';
import { formatRupiah as rp, formatPersen, formatAngka, formatTanggal, formatWaktu } from '../lib/format.js';
import { rentangPeriode, labelRentang, addDays, isDateKey } from '../lib/tanggal.js';
import { KATEGORI_BEBAN_RUTIN } from '../lib/calc.js';
import { buatJurnalOtomatis, hitungLabaRugi, hitungBEP, ringkasKasbon, posisiKeuanganRingkas, hitungKantongDana, hitungPajakBulanan } from '../lib/pembukuan.js';
import { buatCsvPembukuan } from '../lib/csv.js';
import { buatLinkWA, normalisasiNomor, susunPesanTagihanKasbon, susunPesanUtangSupplier, susunPesanStamp } from '../lib/whatsapp.js';
import { uid } from '../lib/ids.js';

export default function Pembukuan({ today, subTabAwal }) {
  const { data, izinkan, toast, catatLog } = useApp();
  const [tab, setTab] = useState(subTabAwal || 'jurnal');
  const [periode, setPeriode] = useState('30');
  const [dari, setDari] = useState(addDays(today, -29));
  const [sampai, setSampai] = useState(today);

  const rentang = useMemo(() => {
    if (periode !== 'custom') return rentangPeriode(periode, today);
    const a = isDateKey(dari) ? dari : today, b = isDateKey(sampai) ? sampai : today;
    return a <= b ? { start: a, end: b > today ? today : b } : { start: b, end: a > today ? today : a };
  }, [periode, dari, sampai, today]);

  const kbRingkas = useMemo(() => ringkasKasbon(data.kasbon, today), [data.kasbon, today]);
  const jatuhTempoCount = kbRingkas.terlambat.length + kbRingkas.jatuhTempoSegera.length;

  const unduhCsv = async () => {
    if (!(await izinkan('laporan.csv'))) return;
    const csv = buatCsvPembukuan(data, rentang.start, rentang.end);
    const nama = `TakarKas_Pembukuan_${rentang.start}_sd_${rentang.end}.csv`;
    const ok = unduh(nama, csv, 'text/csv;charset=utf-8');
    catatLog([{ aksi: 'Pembukuan CSV diunduh', detail: labelRentang(rentang.start, rentang.end) }]);
    toast(ok ? 'File Pembukuan Otomatis (.CSV) diunduh.' : 'Unduhan diblokir di tampilan ini.', { tipe: ok ? 'sukses' : 'peringatan' });
  };

  const cetak = async () => {
    if (!(await izinkan('laporan.cetak'))) return;
    try { window.print(); } catch { toast('Cetak tidak tersedia di tampilan ini.', { tipe: 'peringatan' }); }
  };

  const tabs = [
    ['jurnal', 'Buku Kas', BookOpen],
    ['labarugi', 'Laba Rugi & Kantong', FileSpreadsheet],
    ['bep', 'Beban & BEP', Target],
    ['kasbon', 'Kasbon', HandCoins],
    ['crm', 'Pelanggan & Stamp', Award],
  ];

  return (
    <div className="px-3 md:px-5 py-3 pb-10 max-w-6xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div role="tablist" aria-label="Pembukuan Otomatis" className="flex rounded-xl bg-soft p-1 gap-1 w-full lg:w-auto overflow-x-auto no-scrollbar">
          {tabs.map(([id, label, I]) => (
            <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)}
              className={cx('press flex-1 lg:flex-none min-h-11 px-3 sm:px-4 rounded-lg text-sm font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap', tab === id ? 'bg-card shadow-[var(--shadow-card)] text-ink' : 'text-muted')}>
              <I size={17} aria-hidden="true" />{label}
              {id === 'kasbon' && jatuhTempoCount > 0 && <span className="min-w-5 h-5 px-1 rounded-full bg-danger text-white text-[11px] font-bold grid place-items-center">{jatuhTempoCount}</span>}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-outline min-h-11 text-sm" onClick={unduhCsv}><Download size={16} aria-hidden="true" />Export Pembukuan (.CSV)</button>
          <button type="button" className="btn-outline min-h-11 text-sm" onClick={cetak}><Printer size={16} aria-hidden="true" />Cetak PDF</button>
        </div>
      </div>

      {(tab === 'jurnal' || tab === 'labarugi') && (
        <div className="card p-3 sm:p-4 flex flex-wrap items-end gap-3">
          <Segmen label="Periode pembukuan" value={periode} onChange={setPeriode}
            opsi={[{ value: 'hari', label: 'Hari ini' }, { value: '7', label: '7 hari' }, { value: '30', label: '30 hari' }, { value: 'custom', label: 'Custom' }]} />
          {periode === 'custom' && (
            <>
              <Field label="Dari" htmlFor="pb-dari"><input id="pb-dari" type="date" className="input" value={dari} max={today} onChange={(e) => setDari(e.target.value)} /></Field>
              <Field label="Sampai" htmlFor="pb-sampai"><input id="pb-sampai" type="date" className="input" value={sampai} max={today} onChange={(e) => setSampai(e.target.value)} /></Field>
            </>
          )}
          <p className="text-sm text-muted ml-auto">{labelRentang(rentang.start, rentang.end)}</p>
        </div>
      )}

      {tab === 'jurnal' && <TabJurnal data={data} start={rentang.start} end={rentang.end} today={today} />}
      {tab === 'labarugi' && <TabLabaRugi data={data} start={rentang.start} end={rentang.end} today={today} />}
      {tab === 'bep' && <TabBebanBEP data={data} today={today} />}
      {tab === 'kasbon' && <TabKasbon data={data} today={today} />}
      {tab === 'crm' && <TabCRM data={data} today={today} />}
      <ReportPrint data={data} start={rentang.start} end={rentang.end} />
    </div>
  );
}

/* =================== 1. JURNAL / BUKU KAS OTOMATIS =================== */
function TabJurnal({ data, start, end, today }) {
  const [akun, setAkun] = useState('Semua');
  const [arah, setArah] = useState('semua');
  const [cari, setCari] = useState('');
  const jurnal = useMemo(() => buatJurnalOtomatis(data, start, end), [data, start, end]);
  const posisi = useMemo(() => posisiKeuanganRingkas(data, today), [data, today]);

  const list = useMemo(() => {
    const q = cari.trim().toLowerCase();
    return [...jurnal.baris].reverse().filter((b) =>
      (akun === 'Semua' || b.akun === akun) &&
      (arah === 'semua' || b.arah === arah) &&
      (!q || `${b.sumber} ${b.keterangan} ${b.akun}`.toLowerCase().includes(q)),
    );
  }, [jurnal.baris, akun, arah, cari]);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="card p-4">
          <p className="text-xs font-semibold text-muted flex items-center gap-1"><ArrowDownLeft size={15} className="text-brand-700" />Kas Masuk (Periode)</p>
          <p className="num text-xl sm:text-2xl font-extrabold text-brand-700 mt-1">{rp(jurnal.totalMasuk)}</p>
          <p className="text-xs text-muted mt-0.5">Penjualan, kasbon dibayar & kas masuk</p>
        </div>
        <div className="card p-4">
          <p className="text-xs font-semibold text-muted flex items-center gap-1"><ArrowUpRight size={15} className="text-danger" />Kas Keluar (Periode)</p>
          <p className="num text-xl sm:text-2xl font-extrabold text-danger mt-1">{rp(jurnal.totalKeluar)}</p>
          <p className="text-xs text-muted mt-0.5">Opex, petty cash & bayar utang</p>
        </div>
        <div className="card p-4">
          <p className="text-xs font-semibold text-muted">Arus Kas Bersih</p>
          <p className={cx('num text-xl sm:text-2xl font-extrabold mt-1', jurnal.arusKasBersih < 0 ? 'text-danger' : 'text-ink')}>{jurnal.arusKasBersih > 0 ? '+' : ''}{rp(jurnal.arusKasBersih)}</p>
          <p className="text-xs text-muted mt-0.5">{jurnal.jumlahEntri} pencatatan otomatis</p>
        </div>
        <div className="card p-4 bg-brand-50/60 border-brand-100">
          <p className="text-xs font-semibold text-brand-700">Estimasi Kas Laci Hari Ini</p>
          <p className="num text-xl sm:text-2xl font-extrabold text-brand-700 mt-1">{rp(posisi.kasLaciHariIni)}</p>
          <p className="text-xs text-muted mt-0.5">Modal awal + tunai - petty cash/opex</p>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center">
        <div className="relative sm:w-72">
          <Search size={17} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-lg pointer-events-none" />
          <input type="search" className="input pl-10" placeholder="Cari transaksi / keterangan…" value={cari} onChange={(e) => setCari(e.target.value)} />
        </div>
        <div className="flex gap-1.5 overflow-x-auto no-scrollbar" role="group" aria-label="Filter akun">
          {['Semua', 'Kas Laci', 'Rekening', 'Platform', 'Piutang'].map((a) => (
            <button key={a} type="button" className="chip text-xs" aria-pressed={akun === a} onClick={() => setAkun(a)}>{a}</button>
          ))}
        </div>
        <Segmen label="Arah arus kas" value={arah} onChange={setArah} className="sm:ml-auto" opsi={[{ value: 'semua', label: 'Semua' }, { value: 'masuk', label: 'Masuk' }, { value: 'keluar', label: 'Keluar' }]} />
      </div>

      {list.length === 0 ? (
        <div className="card"><Kosong icon={BookOpen} judul="Belum ada catatan pembukuan di filter ini" teks="Setiap penjualan kasir, pesanan online, opex, petty cash, dan pembayaran kasbon otomatis masuk ke sini." /></div>
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-soft text-muted text-left">
              <tr>
                <th className="px-3.5 py-3 font-semibold">Tanggal</th>
                <th className="px-2.5 py-3 font-semibold">Sumber</th>
                <th className="px-2.5 py-3 font-semibold">Akun</th>
                <th className="px-2.5 py-3 font-semibold">Keterangan</th>
                <th className="px-2.5 py-3 font-semibold text-right">Masuk / Keluar</th>
                <th className="px-3.5 py-3 font-semibold text-right">Saldo Kas</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {list.slice(0, 200).map((b) => (
                <tr key={b.id}>
                  <td className="px-3.5 py-2.5 whitespace-nowrap num text-xs text-muted">{formatTanggal(b.tanggal)}<br />{formatWaktu(b.waktu)}</td>
                  <td className="px-2.5 py-2.5 font-semibold whitespace-nowrap">{b.sumber}</td>
                  <td className="px-2.5 py-2.5"><span className={cx('text-xs font-bold rounded-md px-2 py-0.5 whitespace-nowrap', b.akun === 'Kas Laci' ? 'bg-brand-50 text-brand-700' : b.akun === 'Rekening' ? 'bg-[#EFF6FF] text-[#1D4ED8]' : b.akun === 'Piutang' ? 'bg-warn-50 text-warn-700' : 'bg-soft text-ink')}>{b.akun}</span></td>
                  <td className="px-2.5 py-2.5 max-w-[260px] truncate text-muted" title={b.keterangan}>{b.keterangan}</td>
                  <td className={cx('px-2.5 py-2.5 text-right num font-bold whitespace-nowrap', !b.arusKas ? 'text-warn-700' : b.arah === 'masuk' ? 'text-brand-700' : 'text-danger')}>
                    {!b.arusKas ? `${rp(b.bersih)} (kredit)` : `${b.arah === 'masuk' ? '+' : '-'}${rp(b.bersih)}`}
                    {b.potongan > 0 && <span className="block text-[11px] font-normal text-muted">pot. -{rp(b.potongan)}</span>}
                  </td>
                  <td className="px-3.5 py-2.5 text-right num font-semibold whitespace-nowrap">{rp(b.saldoBerjalan)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/* =================== 2. LAPORAN LABA RUGI (P&L), KANTONG DANA & PAJAK UMKM =================== */
function TabLabaRugi({ data, start, end, today }) {
  const { jalankan, toast } = useApp();
  const [sertakanRutin, setSertakanRutin] = useState(true);
  const [basisKantong, setBasisKantong] = useState('omzet'); // 'omzet' | 'arusKas'
  const [editKantong, setEditKantong] = useState(false);
  const aturanAktif = data.pengaturan.kantongDana || { modalPutar: 60, operasional: 20, profit: 15, darurat: 5 };
  const [formK, setFormK] = useState(aturanAktif);

  const pl = useMemo(() => hitungLabaRugi(data, start, end), [data, start, end]);
  const jurnal = useMemo(() => buatJurnalOtomatis(data, start, end), [data, start, end]);
  const posisi = useMemo(() => posisiKeuanganRingkas(data, today), [data, today]);
  const pajakBulan = useMemo(() => hitungPajakBulanan(data, today), [data, today]);
  const dasarKantong = basisKantong === 'omzet' ? pl.omzet : Math.max(0, jurnal.arusKasBersih);
  const kantong = useMemo(() => hitungKantongDana(dasarKantong, aturanAktif), [dasarKantong, aturanAktif]);

  const opexEntries = Object.entries(pl.opexPerKategori).sort((a, b) => b[1] - a[1]);
  const labaAkhir = sertakanRutin ? pl.labaBersihDenganRutin : pl.labaBersih;
  const marginAkhir = sertakanRutin ? pl.marginBersihDenganRutin : pl.marginBersihPersen;

  const totalPersenForm = Number(formK.modalPutar || 0) + Number(formK.operasional || 0) + Number(formK.profit || 0) + Number(formK.darurat || 0);
  const simpanKantong = async () => {
    const r = await jalankan({
      type: 'pengaturan.ubah',
      patch: {
        kantongDana: {
          modalPutar: Number(formK.modalPutar) || 0,
          operasional: Number(formK.operasional) || 0,
          profit: Number(formK.profit) || 0,
          darurat: Number(formK.darurat) || 0,
        },
      },
    });
    if (r.ok) { toast('Persentase Kantong Dana disimpan.'); setEditKantong(false); }
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] gap-5 items-start">
        {/* Laporan Laba Rugi */}
        <section className="card p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-2 border-b border-line pb-3">
            <div>
              <h2 className="text-lg font-extrabold">Laporan Laba Rugi (Income Statement)</h2>
              <p className="text-sm text-muted">{data.pengaturan.namaToko} · {labelRentang(start, end)} ({pl.jumlahHari} hari)</p>
            </div>
            <span className={cx('rounded-xl px-3 py-1.5 text-sm font-extrabold num', labaAkhir < 0 ? 'bg-danger-50 text-danger' : 'bg-brand-50 text-brand-700')}>
              Margin Bersih {formatPersen(marginAkhir)}
            </span>
          </div>

          <label className="flex items-center gap-2.5 text-sm cursor-pointer rounded-xl bg-soft p-3">
            <input type="checkbox" className="size-5 accent-[#0369A1]" checked={sertakanRutin} onChange={(e) => setSertakanRutin(e.target.checked)} />
            <span><b>Hitung pro-rata Beban Rutin Bulanan</b> ({rp(pl.bebanRutinProrata)} untuk {pl.jumlahHari} hari dari total {rp(pl.totalBebanRutinBulanan)}/bln)</span>
          </label>

          <dl className="space-y-2 text-[15px]">
            <div className="text-xs font-extrabold uppercase tracking-wider text-muted pt-1">Pendapatan</div>
            <div className="flex justify-between"><dt>Penjualan Bruto ({pl.jumlahTransaksi} trx · {formatAngka(pl.totalPorsi)} porsi)</dt><dd className="num font-semibold">{rp(pl.penjualanBruto)}</dd></div>
            {pl.diskon > 0 && <div className="flex justify-between text-muted"><dt className="pl-3">(-) Diskon Penjualan</dt><dd className="num">-{rp(pl.diskon)}</dd></div>}
            <div className="flex justify-between font-bold border-t border-line pt-2"><dt>Pendapatan Bersih (Omzet)</dt><dd className="num">{rp(pl.omzet)}</dd></div>

            <div className="text-xs font-extrabold uppercase tracking-wider text-muted pt-3">Harga Pokok & Potongan Channel</div>
            <div className="flex justify-between text-muted"><dt className="pl-3">(-) Harga Pokok Penjualan (HPP Bahan)</dt><dd className="num">-{rp(pl.hpp)}</dd></div>
            <div className="flex justify-between text-muted"><dt className="pl-3">(-) Komisi Platform Online (Ojol)</dt><dd className="num">-{rp(pl.komisi)}</dd></div>
            <div className="flex justify-between font-bold border-t border-line pt-2"><dt>Laba Kotor <span className="text-xs font-normal text-muted">({formatPersen(pl.marginKotorPersen)})</span></dt><dd className="num text-brand-700">{rp(pl.labaKotor)}</dd></div>

            <div className="text-xs font-extrabold uppercase tracking-wider text-muted pt-3">Biaya Operasional (Opex)</div>
            {opexEntries.length === 0 ? (
              <div className="flex justify-between text-muted"><dt className="pl-3">Opex Harian Tercatat</dt><dd className="num">{rp(0)}</dd></div>
            ) : opexEntries.map(([kat, nom]) => (
              <div key={kat} className="flex justify-between text-muted"><dt className="pl-3">(-) {kat}</dt><dd className="num">-{rp(nom)}</dd></div>
            ))}
            <div className="flex justify-between font-semibold border-t border-line pt-1.5"><dt>Laba Bersih Riil (Basis Kas Opex)</dt><dd className={cx('num', pl.labaBersih < 0 ? 'text-danger' : 'text-ink')}>{rp(pl.labaBersih)}</dd></div>

            {sertakanRutin && (
              <div className="flex justify-between text-warn-700"><dt className="pl-3">(-) Pro-rata Beban Rutin ({pl.jumlahHari} hari)</dt><dd className="num">-{rp(pl.bebanRutinProrata)}</dd></div>
            )}

            <div className={cx('mt-3 rounded-2xl p-4 flex items-center justify-between gap-3', labaAkhir < 0 ? 'bg-danger-50 text-danger border border-[#FECACA]' : 'hero-samudra')}>
              <div>
                <p className={cx('text-xs font-bold tracking-wide', labaAkhir < 0 ? 'text-danger' : 'text-[#E0F2FE]')}>{sertakanRutin ? 'Laba Bersih Ekonomis (Setelah Sewa/Gaji)' : 'Laba Bersih Operasional'}</p>
                <p className="num text-2xl sm:text-3xl font-extrabold mt-0.5">{rp(labaAkhir)}</p>
              </div>
              <span className={cx('rounded-lg px-3 py-1 text-xs font-extrabold', labaAkhir < 0 ? 'bg-danger text-white' : 'bg-[#072A4D]/60 text-white border border-white/25')}>{labaAkhir >= 0 ? 'SURPLUS' : 'DEFISIT'}</span>
            </div>
          </dl>
        </section>

        {/* Kolom kanan: Neraca Ringkas + Estimasi Pajak UMKM Bulanan */}
        <div className="space-y-4">
          <section className="card p-5 space-y-3">
            <h3 className="font-extrabold flex items-center gap-2"><Building2 size={18} className="text-brand-700" />Posisi Keuangan Ringkas (Saat Ini)</h3>
            <p className="text-xs text-muted">Ringkasan aset kas, saldo non-tunai, piutang pelanggan, dan kewajiban utang supplier.</p>
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between"><dt className="text-muted">Kas Laci Hari Ini (Estimasi)</dt><dd className="num font-semibold">{rp(posisi.kasLaciHariIni)}</dd></div>
              <div className="flex justify-between"><dt className="text-muted">Saldo Non-Tunai / QRIS Tercatat</dt><dd className="num font-semibold">{rp(posisi.saldoRekeningTercatat)}</dd></div>
              <div className="flex justify-between"><dt className="text-muted">Saldo Platform Online (Bersih)</dt><dd className="num font-semibold">{rp(posisi.saldoPlatformTercatat)}</dd></div>
              <div className="flex justify-between"><dt className="text-muted">Piutang Pelanggan (Kasbon)</dt><dd className="num font-semibold text-warn-700">{rp(posisi.piutangPelanggan)}</dd></div>
              <div className="flex justify-between border-t border-line pt-2"><dt className="text-muted">(-) Utang Supplier Belum Lunas</dt><dd className="num font-semibold text-danger">-{rp(posisi.utangSupplier)}</dd></div>
              <div className="flex justify-between border-t border-line pt-2 font-extrabold text-base"><dt>Posisi Keuangan Bersih</dt><dd className={cx('num', posisi.posisiBersih < 0 ? 'text-danger' : 'text-brand-700')}>{rp(posisi.posisiBersih)}</dd></div>
            </dl>
          </section>

          <section className="hero-samudra rounded-[20px] p-5 space-y-3">
            <p className="text-xs font-bold text-[#E0F2FE] flex items-center gap-1.5">
              <ShieldCheck size={15} aria-hidden="true" />Estimasi Pajak UMKM (PP 55/2022)
            </p>
            <div className="flex items-end justify-between gap-2">
              <div>
                <p className="text-xs font-semibold text-[#E0F2FE]">Sisihkan PPh Final 0,5% Bulan Ini</p>
                <p className="num text-3xl font-extrabold text-white mt-0.5">{rp(pajakBulan.pphBulan)}</p>
              </div>
              <span className="text-xs font-bold rounded-lg bg-[#072A4D]/55 border border-white/20 text-white px-3 py-1">Omzet {rp(pajakBulan.omzetBulan)}</span>
            </div>
            <div>
              <div className="flex justify-between text-xs mb-1.5 text-[#E0F2FE]">
                <span>Akumulasi omzet tahun ini vs batas bebas Rp 500 jt</span>
                <span className="num font-bold text-white">{formatPersen(pajakBulan.persenBatas, 1)}</span>
              </div>
              <div className="h-2 rounded-full bg-white/25 overflow-hidden">
                <div className="h-full rounded-full bg-[#38BDF8]" style={{ width: `${pajakBulan.persenBatas}%` }} />
              </div>
            </div>
            <p className="text-xs text-[#E0F2FE] leading-relaxed">
              {pajakBulan.bebasPajakOp
                ? 'Omzet tahun ini masih di bawah Rp 500 juta (bebas PPh Final bagi UMKM Orang Pribadi sesuai UU HPP). Tetap sisihkan agar arus kas selalu siap saat naik kelas.'
                : `Omzet tahun ini melebihi Rp 500 juta. Bagian kena pajak: ${rp(pajakBulan.kenaPajakTahun)} (tarif 0,5% PP 55/2022).`}
            </p>
          </section>
        </div>
      </div>

      {/* Kantong Dana Otomatis (Pemisahan Saldo UMKM) */}
      <section className="card p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-extrabold flex items-center gap-2"><PiggyBank size={20} className="text-brand-700" />Kantong Dana Otomatis (Alokasi Keuangan UMKM)</h2>
            <p className="text-sm text-muted">Pisahkan uang masuk secara disiplin agar modal belanja tidak tercampur uang pribadi atau operasional.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Segmen label="Basis alokasi" value={basisKantong} onChange={setBasisKantong}
              opsi={[{ value: 'omzet', label: `Dari Omzet (${rp(pl.omzet)})` }, { value: 'arusKas', label: `Dari Arus Kas (${rp(Math.max(0, jurnal.arusKasBersih))})` }]} />
            <button type="button" className="btn-outline min-h-10 px-3 text-xs" onClick={() => { setFormK(aturanAktif); setEditKantong((x) => !x); }}>
              <SlidersHorizontal size={15} />{editKantong ? 'Tutup Atur %' : 'Atur %'}
            </button>
          </div>
        </div>

        {editKantong && (
          <div className="rounded-2xl bg-soft p-4 space-y-3">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[['modalPutar', 'Modal Putar (%)'], ['operasional', 'Operasional (%)'], ['profit', 'Profit Pemilik (%)'], ['darurat', 'Dana Darurat (%)']].map(([k, l]) => (
                <Field key={k} label={l} htmlFor={`kd-${k}`}>
                  <input id={`kd-${k}`} inputMode="numeric" className="input num" value={formK[k]}
                    onChange={(e) => setFormK({ ...formK, [k]: Math.min(100, Number(e.target.value.replace(/\D/g, '')) || 0) })} />
                </Field>
              ))}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className={cx('text-sm font-bold', totalPersenForm === 100 ? 'text-brand-700' : 'text-danger')}>Total alokasi: {totalPersenForm}% {totalPersenForm !== 100 && '(harus tepat 100%)'}</p>
              <button type="button" className="btn-primary min-h-10 px-4 text-sm" disabled={totalPersenForm !== 100} onClick={simpanKantong}>Simpan Persentase</button>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {kantong.kantong.map((k) => (
            <div key={k.key} className="rounded-2xl border border-line p-4 flex flex-col gap-2 bg-card">
              <div className="flex items-center justify-between gap-2">
                <span className="size-3 rounded-full shrink-0" style={{ background: k.warna }} aria-hidden="true" />
                <span className="text-xs font-extrabold rounded-full bg-brand-50 text-brand-700 px-2.5 py-0.5 num">{k.persen}%</span>
              </div>
              <p className="text-sm font-bold leading-snug">{k.label}</p>
              <p className="num text-2xl font-extrabold text-ink mt-auto">{rp(k.nominal)}</p>
              <div className="h-1.5 rounded-full bg-soft overflow-hidden">
                <div className="h-full rounded-full" style={{ width: `${k.persen}%`, background: k.warna }} />
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

/* =================== 3. BEBAN RUTIN & BREAK-EVEN POINT (BEP) =================== */
function TabBebanBEP({ data, today }) {
  const { jalankan, toast } = useApp();
  const bep = useMemo(() => hitungBEP(data, today), [data, today]);
  const list = data.bebanRutin || [];
  const [edit, setEdit] = useState(null);
  const [hapus, setHapus] = useState(null);
  const [f, setF] = useState({ nama: '', kategori: 'Sewa', nominalBulanan: 0, tanggalJatuhTempo: 1, aktif: true });
  const [err, setErr] = useState('');

  const muatEdit = (b) => { setEdit(b); setF({ nama: b.nama, kategori: b.kategori, nominalBulanan: b.nominalBulanan, tanggalJatuhTempo: b.tanggalJatuhTempo, aktif: b.aktif !== false }); setErr(''); };
  const batalEdit = () => { setEdit(null); setF({ nama: '', kategori: 'Sewa', nominalBulanan: 0, tanggalJatuhTempo: 1, aktif: true }); setErr(''); };

  const simpan = async (e) => {
    e.preventDefault();
    if (!f.nama.trim()) { setErr('Isi nama beban rutin (mis. Sewa Ruko).'); return; }
    if (!(f.nominalBulanan > 0)) { setErr('Nominal bulanan harus lebih dari Rp 0.'); return; }
    const r = await jalankan({ type: 'bebanRutin.simpan', beban: { ...f, id: edit?.id, idBaru: uid('br-') } });
    if (r.ok) { toast(edit ? 'Beban rutin diperbarui.' : 'Beban rutin ditambahkan. Target BEP otomatis diperbarui.'); batalEdit(); }
  };

  const catatKeOpex = async (b) => {
    const katOpex = ['Sewa', 'Gaji', 'Listrik & Air'].includes(b.kategori) ? b.kategori : 'Operasional';
    const r = await jalankan({ type: 'opex.tambah', opex: { id: uid('opx-'), tanggal: today, nama: `${b.nama} (Bulanan)`, kategori: katOpex, nominal: b.nominalBulanan, metode: 'nontunai' } });
    if (r.ok) toast(`${b.nama} ${rp(b.nominalBulanan)} dicatat ke Opex hari ini (Non-Tunai).`);
  };

  const toggleAktif = (b) => jalankan({ type: 'bebanRutin.simpan', beban: { ...b, aktif: !b.aktif } });
  const yaHapus = async () => {
    const b = hapus; setHapus(null);
    const r = await jalankan({ type: 'bebanRutin.hapus', id: b.id });
    if (r.ok) toast(`${b.nama} dihapus.`, { tipe: 'info' });
  };

  return (
    <div className="space-y-5">
      {/* Kartu Utama BEP */}
      <section className="card p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-extrabold flex items-center gap-2"><Target size={20} className="text-brand-700" />Analisa Break-Even Point (Balik Modal)</h2>
            <p className="text-sm text-muted">Menghitung target penjualan harian & bulanan agar semua biaya sewa, gaji, dan operasional tertutup.</p>
          </div>
          {bep.bisaHitung && (
            <span className={cx('rounded-xl px-3 py-1.5 text-sm font-extrabold', bep.tercapaiHari ? 'bg-brand-50 text-brand-700' : 'bg-warn-50 text-warn-700')}>
              {bep.tercapaiHari ? 'Hari Ini Sudah BEP!' : `Tercapai ${formatPersen(bep.progresHariPersen, 0)} Hari Ini`}
            </span>
          )}
        </div>

        {!bep.bisaHitung ? (
          <div className="rounded-2xl bg-soft p-4 text-sm text-muted">
            Tambahkan minimal 1 <b>Beban Rutin Bulanan</b> di bawah (mis. sewa, listrik, gaji) dan pastikan sudah ada produk di Katalog HPP untuk menghitung target balik modal otomatis.
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="rounded-2xl bg-gradient-to-br from-[#0369A1] to-[#0284C7] text-white p-4 shadow-[0_4px_14px_rgb(3_105_161/0.2)]">
                <p className="text-xs font-semibold text-white/80">Target BEP Harian (Omzet)</p>
                <p className="num text-2xl font-extrabold mt-1">{rp(bep.bepOmzetHarian)}</p>
                <p className="text-xs text-white/80 mt-1">atau sekitar <b>{formatAngka(bep.bepPorsiHarian)} porsi/hari</b></p>
              </div>
              <div className="rounded-2xl border border-line p-4">
                <p className="text-xs font-semibold text-muted">Target BEP Bulanan</p>
                <p className="num text-2xl font-extrabold mt-1">{rp(bep.bepOmzetBulanan)}</p>
                <p className="text-xs text-muted mt-1">{formatAngka(bep.bepPorsiBulanan)} porsi / {bep.hariKerja} hari</p>
              </div>
              <div className="rounded-2xl border border-line p-4">
                <p className="text-xs font-semibold text-muted">Total Beban Tetap / Bulan</p>
                <p className="num text-2xl font-extrabold mt-1">{rp(bep.totalTetapBulanan)}</p>
                <p className="text-xs text-muted mt-1">± {rp(bep.biayaTetapHarian)} / hari</p>
              </div>
              <div className="rounded-2xl border border-line p-4">
                <p className="text-xs font-semibold text-muted">Margin Kontribusi Rata-rata</p>
                <p className="num text-2xl font-extrabold mt-1">{formatPersen(bep.rasioMarginKontribusi * 100)}</p>
                <p className="text-xs text-muted mt-1">Laba kotor ± {rp(bep.rataLabaPerPorsi)} / porsi</p>
              </div>
            </div>

            {/* Progress Bar BEP Hari Ini & 30 Hari */}
            <div className="grid md:grid-cols-2 gap-4 pt-1">
              <div className="rounded-2xl bg-soft p-4">
                <div className="flex justify-between text-sm font-bold mb-1.5">
                  <span>Progres Balik Modal Hari Ini</span>
                  <span className="num">{rp(bep.omzetHariIni)} / {rp(bep.bepOmzetHarian)}</span>
                </div>
                <div className="h-3 rounded-full bg-line overflow-hidden">
                  <div className={cx('h-full rounded-full transition-all', bep.tercapaiHari ? 'bg-brand-700' : 'bg-warn')} style={{ width: `${Math.min(100, bep.progresHariPersen)}%` }} />
                </div>
                <p className="text-xs text-muted mt-2">
                  {bep.tercapaiHari
                    ? `Mantap! Omzet hari ini sudah melewati titik impas sebesar +${rp(bep.surplusOmzetHari)} (${bep.porsiHariIni} porsi terjual).`
                    : `Kurang ${rp(bep.kurangOmzetHari)} (sekitar ${bep.kurangPorsiHari} porsi lagi) untuk balik modal hari ini.`}
                </p>
              </div>
              <div className="rounded-2xl bg-soft p-4">
                <div className="flex justify-between text-sm font-bold mb-1.5">
                  <span>Progres Balik Modal {bep.hariKerja} Hari Terakhir</span>
                  <span className="num">{rp(bep.omzetPeriodeBulan)} / {rp(bep.bepOmzetBulanan)}</span>
                </div>
                <div className="h-3 rounded-full bg-line overflow-hidden">
                  <div className={cx('h-full rounded-full transition-all', bep.tercapaiBulan ? 'bg-brand-700' : 'bg-[#0F172A]')} style={{ width: `${Math.min(100, bep.progresBulanPersen)}%` }} />
                </div>
                <p className="text-xs text-muted mt-2">
                  Tercapai <b>{formatPersen(bep.progresBulanPersen, 0)}</b> dari target BEP bulanan ({formatAngka(bep.porsiPeriodeBulan)} porsi terjual).
                </p>
              </div>
            </div>
          </>
        )}
      </section>

      {/* Manajemen Beban Rutin Bulanan */}
      <div className="grid grid-cols-1 lg:grid-cols-[380px_minmax(0,1fr)] gap-5 items-start">
        <form className="card p-4 space-y-3" onSubmit={simpan} noValidate>
          <div className="flex items-center justify-between">
            <h3 className="font-extrabold">{edit ? `Edit: ${edit.nama}` : 'Tambah Beban Rutin Bulanan'}</h3>
            {edit && <button type="button" className="btn-ghost min-h-9 text-xs" onClick={batalEdit}>Batal</button>}
          </div>
          <p className="text-xs text-muted">Sewa tempat, gaji karyawan, listrik, air, internet, dan biaya tetap bulanan lainnya.</p>
          <Field label="Nama beban rutin" htmlFor="br-nama"><input id="br-nama" className="input" maxLength={60} placeholder="mis. Sewa Kios / Gaji Barista" value={f.nama} onChange={(e) => { setF({ ...f, nama: e.target.value }); setErr(''); }} /></Field>
          <div>
            <p className="field-label">Kategori</p>
            <div className="flex flex-wrap gap-1.5">
              {KATEGORI_BEBAN_RUTIN.map((k) => <button key={k} type="button" className="chip text-xs" aria-pressed={f.kategori === k} onClick={() => setF({ ...f, kategori: k })}>{k}</button>)}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <Field label="Nominal / bulan" htmlFor="br-nom"><InputUang id="br-nom" value={f.nominalBulanan} onChange={(v) => { setF({ ...f, nominalBulanan: v }); setErr(''); }} /></Field>
            <Field label="Tgl bayar (1-31)" htmlFor="br-tgl"><input id="br-tgl" inputMode="numeric" className="input num" value={f.tanggalJatuhTempo} onChange={(e) => setF({ ...f, tanggalJatuhTempo: Math.min(31, Math.max(1, Number(e.target.value.replace(/\D/g, '')) || 1)) })} /></Field>
          </div>
          {err && <p className="text-sm font-semibold text-danger" role="alert">{err}</p>}
          <button type="submit" className="btn-primary w-full min-h-12"><Plus size={18} />{edit ? 'Simpan Perubahan' : 'Tambah Beban Rutin'}</button>
        </form>

        <section className="space-y-2.5">
          <div className="flex items-baseline justify-between px-1">
            <h3 className="font-extrabold">Daftar Beban Rutin ({list.length})</h3>
            <span className="num font-bold text-sm">Aktif: {rp(bep.bebanTetapBulanan)}/bln</span>
          </div>
          {list.length === 0 ? (
            <div className="card"><Kosong icon={Calculator} judul="Belum ada beban rutin" teks="Masukkan biaya sewa, listrik, air, atau gaji agar target BEP harian otomatis dihitung." /></div>
          ) : (
            <ul className="card divide-y divide-line">
              {list.map((b) => (
                <li key={b.id} className={cx('p-3.5 flex flex-wrap items-center gap-3', !b.aktif && 'opacity-55')}>
                  <input type="checkbox" className="size-5 accent-[#0369A1] cursor-pointer" checked={b.aktif !== false} onChange={() => toggleAktif(b)} aria-label={`Aktifkan ${b.nama}`} />
                  <div className="flex-1 min-w-[160px]">
                    <p className="font-bold">{b.nama}</p>
                    <p className="text-xs text-muted">{b.kategori} · Jatuh tempo tiap tgl {b.tanggalJatuhTempo}</p>
                  </div>
                  <div className="text-right">
                    <p className="num font-extrabold">{rp(b.nominalBulanan)}</p>
                    <p className="text-[11px] text-muted num">± {rp(Math.round(b.nominalBulanan / bep.hariKerja))}/hari</p>
                  </div>
                  <div className="flex items-center gap-1">
                    <button type="button" className="btn-outline min-h-10 px-2.5 text-xs" onClick={() => catatKeOpex(b)} title="Catat pembayaran bulan ini ke Opex hari ini">Catat ke Opex</button>
                    <button type="button" className="btn-icon" aria-label={`Edit ${b.nama}`} onClick={() => muatEdit(b)}><Pencil size={16} /></button>
                    <button type="button" className="btn-icon text-danger hover:bg-danger-50" aria-label={`Hapus ${b.nama}`} onClick={() => setHapus(b)}><Trash2 size={16} /></button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
      <Konfirmasi open={!!hapus} onClose={() => setHapus(null)} judul={`Hapus ${hapus?.nama || ''}?`} pesan="Beban rutin dihapus dari perhitungan BEP. Catatan Opex lama tidak berubah." labelYa="Hapus" onYa={yaHapus} />
    </div>
  );
}

/* =================== 4. BUKU KASBON (PIUTANG PELANGGAN & UTANG SUPPLIER) =================== */
function TabKasbon({ data, today }) {
  const { jalankan, toast } = useApp();
  const g = data.pengaturan;
  const [tipe, setTipe] = useState('piutang');
  const [filterStatus, setFilterStatus] = useState('aktif');
  const [cari, setCari] = useState('');
  const [modalTambah, setModalTambah] = useState(false);
  const [bayarItem, setBayarItem] = useState(null);
  const [hapusItem, setHapusItem] = useState(null);

  const ringkas = useMemo(() => ringkasKasbon(data.kasbon, today), [data.kasbon, today]);
  const list = useMemo(() => {
    const q = cari.trim().toLowerCase();
    return (data.kasbon || [])
      .filter((k) => k && k.status !== 'batal' && k.tipe === tipe)
      .filter((k) => filterStatus === 'semua' ? true : filterStatus === 'lunas' ? k.status === 'lunas' : k.status !== 'lunas')
      .filter((k) => !q || `${k.namaPihak} ${k.keterangan} ${k.noWa}`.toLowerCase().includes(q))
      .sort((a, b) => (a.status === 'lunas' ? 1 : 0) - (b.status === 'lunas' ? 1 : 0) || (a.jatuhTempo || '9999').localeCompare(b.jatuhTempo || '9999') || b.tanggal.localeCompare(a.tanggal));
  }, [data.kasbon, tipe, filterStatus, cari]);

  const ingatkanWA = (kb) => {
    let nomor = '';
    if (kb.noWa) {
      const n = normalisasiNomor(kb.noWa);
      if (n.ok) nomor = n.nomor;
    }
    const teks = kb.tipe === 'utang' ? susunPesanUtangSupplier(kb, g) : susunPesanTagihanKasbon(kb, g);
    const w = window.open(buatLinkWA(nomor, teks), '_blank', 'noopener,noreferrer');
    if (!w) toast('Jendela WhatsApp diblokir browser.', { tipe: 'peringatan' });
  };

  const yaHapus = async () => {
    const k = hapusItem; setHapusItem(null);
    const r = await jalankan({ type: 'kasbon.hapus', id: k.id });
    if (r.ok) toast(`Catatan ${k.namaPihak} dihapus.`, { tipe: 'info' });
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="card p-4 border-warn-100 bg-warn-50/40">
          <p className="text-xs font-semibold text-warn-700">Piutang Pelanggan (Kasbon)</p>
          <p className="num text-xl sm:text-2xl font-extrabold text-warn-700 mt-1">{rp(ringkas.sisaPiutang)}</p>
          <p className="text-xs text-muted mt-0.5">{ringkas.jumlahPiutangAktif} pelanggan belum lunas</p>
        </div>
        <div className="card p-4 border-[#FECDD3] bg-danger-50/40">
          <p className="text-xs font-semibold text-danger">Utang Supplier (Tempo)</p>
          <p className="num text-xl sm:text-2xl font-extrabold text-danger mt-1">{rp(ringkas.sisaUtang)}</p>
          <p className="text-xs text-muted mt-0.5">{ringkas.jumlahUtangAktif} tagihan belum lunas</p>
        </div>
        <div className="card p-4">
          <p className="text-xs font-semibold text-muted flex items-center gap-1"><TriangleAlert size={14} className="text-danger" />Lewat Jatuh Tempo</p>
          <p className={cx('num text-xl sm:text-2xl font-extrabold mt-1', ringkas.terlambat.length ? 'text-danger' : 'text-ink')}>{ringkas.terlambat.length} catatan</p>
          <p className="text-xs text-muted mt-0.5">Perlu segera ditagih / dibayar</p>
        </div>
        <div className="card p-4">
          <p className="text-xs font-semibold text-muted flex items-center gap-1"><Clock size={14} className="text-warn" />Jatuh Tempo ≤ 3 Hari</p>
          <p className="num text-xl sm:text-2xl font-extrabold mt-1">{ringkas.jatuhTempoSegera.length} catatan</p>
          <p className="text-xs text-muted mt-0.5">Siapkan arus kas</p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        <Segmen label="Jenis Buku Kasbon" value={tipe} onChange={setTipe}
          opsi={[{ value: 'piutang', label: `Piutang Pelanggan (${ringkas.jumlahPiutangAktif})` }, { value: 'utang', label: `Utang Supplier (${ringkas.jumlahUtangAktif})` }]} />
        <div className="flex gap-1.5">
          {[['aktif', 'Belum Lunas'], ['lunas', 'Lunas'], ['semua', 'Semua']].map(([v, l]) => (
            <button key={v} type="button" className="chip text-xs" aria-pressed={filterStatus === v} onClick={() => setFilterStatus(v)}>{l}</button>
          ))}
        </div>
        <div className="relative flex-1 min-w-[180px]">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-lg pointer-events-none" />
          <input type="search" className="input pl-9 min-h-11" placeholder="Cari nama / keterangan…" value={cari} onChange={(e) => setCari(e.target.value)} />
        </div>
        <button type="button" className="btn-primary min-h-11" onClick={() => setModalTambah(true)}><Plus size={18} />Catat {tipe === 'piutang' ? 'Kasbon' : 'Utang Supplier'}</button>
      </div>

      {list.length === 0 ? (
        <div className="card"><Kosong icon={HandCoins} judul={tipe === 'piutang' ? 'Tidak ada piutang pelanggan di filter ini' : 'Tidak ada utang supplier di filter ini'}
          teks={tipe === 'piutang' ? 'Kasbon bisa dicatat langsung dari Kasir saat pembayaran atau dari tombol Catat Kasbon.' : 'Catat belanja bahan baku tempo beserta jatuh temponya agar arus kas selalu aman.'}
          aksi={<button type="button" className="btn-primary" onClick={() => setModalTambah(true)}>Catat {tipe === 'piutang' ? 'Kasbon' : 'Utang Supplier'}</button>} /></div>
      ) : (
        <ul className="grid md:grid-cols-2 gap-3">
          {list.map((kb) => {
            const sisa = Math.max(0, kb.total - kb.dibayar);
            const persen = kb.total > 0 ? Math.min(100, (kb.dibayar / kb.total) * 100) : 0;
            const terlambat = kb.status !== 'lunas' && kb.jatuhTempo && kb.jatuhTempo < today;
            const segera = kb.status !== 'lunas' && kb.jatuhTempo && kb.jatuhTempo >= today && kb.jatuhTempo <= addDays(today, 3);
            return (
              <li key={kb.id} className={cx('card p-4 flex flex-col gap-3', terlambat && 'border-danger/60')}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-extrabold text-base truncate">{kb.namaPihak}</p>
                    <p className="text-xs text-muted">{formatTanggal(kb.tanggal)}{kb.noWa ? ` · ${kb.noWa}` : ''}</p>
                  </div>
                  <div className="flex flex-wrap gap-1 justify-end">
                    {kb.status === 'lunas' ? (
                      <span className="inline-flex items-center gap-1 rounded-md bg-brand-50 text-brand-700 border border-brand-100 px-2 py-0.5 text-xs font-extrabold"><CheckCircle2 size={13} />LUNAS</span>
                    ) : terlambat ? (
                      <span className="inline-flex items-center gap-1 rounded-md bg-danger-50 text-danger border border-[#FECDD3] px-2 py-0.5 text-xs font-extrabold"><TriangleAlert size={13} />TERLAMBAT</span>
                    ) : segera ? (
                      <span className="inline-flex items-center gap-1 rounded-md bg-warn-50 text-warn-700 border border-warn-100 px-2 py-0.5 text-xs font-extrabold"><Clock size={13} />SEGERA JT</span>
                    ) : (
                      <span className="inline-flex items-center rounded-md bg-soft text-muted px-2 py-0.5 text-xs font-bold">{kb.status === 'sebagian' ? 'CICILAN' : 'BELUM LUNAS'}</span>
                    )}
                  </div>
                </div>

                <p className="text-sm text-ink bg-soft/70 rounded-xl px-3 py-2">{kb.keterangan}</p>

                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-muted">Dibayar <b className="num text-ink">{rp(kb.dibayar)}</b> / {rp(kb.total)}</span>
                    <span className="font-bold num text-warn-700">{sisa > 0 ? `Sisa ${rp(sisa)}` : 'Lunas'}</span>
                  </div>
                  <div className="h-2 rounded-full bg-line overflow-hidden">
                    <div className={cx('h-full rounded-full', kb.status === 'lunas' ? 'bg-brand-700' : 'bg-warn')} style={{ width: `${persen}%` }} />
                  </div>
                  {kb.jatuhTempo && <p className={cx('text-xs mt-1.5', terlambat ? 'text-danger font-bold' : 'text-muted')}>Jatuh tempo: {formatTanggal(kb.jatuhTempo)}</p>}
                </div>

                {kb.pembayaran?.length > 0 && (
                  <details className="text-xs text-muted">
                    <summary className="cursor-pointer font-semibold hover:text-ink">Riwayat pembayaran ({kb.pembayaran.length})</summary>
                    <ul className="mt-1.5 space-y-1 pl-2 border-l-2 border-line">
                      {kb.pembayaran.map((p) => (
                        <li key={p.id} className="flex justify-between gap-2">
                          <span>{formatTanggal(p.tanggal)} · {p.metode === 'tunai' ? 'Tunai' : 'Non-Tunai'}{p.catatan ? ` (${p.catatan})` : ''}</span>
                          <span className="num font-semibold text-ink">{rp(p.nominal)}</span>
                        </li>
                      ))}
                    </ul>
                  </details>
                )}

                <div className="mt-auto pt-2 border-t border-line flex flex-wrap gap-2 items-center">
                  {kb.status !== 'lunas' && (
                    <button type="button" className="btn-primary min-h-10 px-3.5 text-sm flex-1" onClick={() => setBayarItem(kb)}>
                      <CircleCheck size={16} />{kb.tipe === 'piutang' ? 'Catat Pembayaran' : 'Bayar Utang'}
                    </button>
                  )}
                  {kb.status !== 'lunas' && (
                    <button type="button" className="btn-outline min-h-10 px-3 text-sm" onClick={() => ingatkanWA(kb)}>
                      <MessageCircle size={16} className="text-brand-700" />{kb.tipe === 'utang' ? 'Hubungi WA' : 'Kirim Pengingat WA'}
                    </button>
                  )}
                  <button type="button" className="btn-icon text-danger hover:bg-danger-50 ml-auto" aria-label={`Hapus ${kb.namaPihak}`} onClick={() => setHapusItem(kb)}><Trash2 size={17} /></button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {modalTambah && <ModalTambahKasbon tipeAwal={tipe} today={today} onClose={() => setModalTambah(false)} />}
      {bayarItem && <ModalBayarKasbon kb={bayarItem} today={today} onClose={() => setBayarItem(null)} />}
      <Konfirmasi open={!!hapusItem} onClose={() => setHapusItem(null)} judul={`Hapus catatan ${hapusItem?.namaPihak || ''}?`} pesan="Catatan utang/piutang akan dihapus. Tindakan ini memerlukan PIN Pemilik." labelYa="Hapus" onYa={yaHapus} />
    </div>
  );
}

function ModalTambahKasbon({ tipeAwal, today, onClose }) {
  const { jalankan, toast } = useApp();
  const [f, setF] = useState({ tipe: tipeAwal, namaPihak: '', noWa: '', keterangan: '', total: 0, dp: 0, metodeDp: 'tunai', tanggal: today, jatuhTempo: addDays(today, 7) });
  const [err, setErr] = useState('');
  const simpan = async (e) => {
    e.preventDefault();
    if (!f.namaPihak.trim()) { setErr(f.tipe === 'utang' ? 'Isi nama supplier.' : 'Isi nama pelanggan.'); return; }
    if (!f.keterangan.trim()) { setErr('Isi rincian barang / keterangan.'); return; }
    if (!(f.total > 0)) { setErr('Total nominal harus lebih dari Rp 0.'); return; }
    const r = await jalankan({ type: 'kasbon.tambah', kasbon: { ...f, id: uid('kb-') } });
    if (r.ok) { toast(`${f.tipe === 'utang' ? 'Utang supplier' : 'Piutang kasbon'} ${f.namaPihak} dicatat.`); onClose(); }
  };
  return (
    <Modal open onClose={onClose} title={f.tipe === 'utang' ? 'Catat Utang Supplier (Tempo)' : 'Catat Piutang Pelanggan (Kasbon)'} size="md">
      <form onSubmit={simpan} className="space-y-3" noValidate>
        <Segmen label="Tipe catatan" value={f.tipe} onChange={(v) => setF({ ...f, tipe: v })} className="w-full"
          opsi={[{ value: 'piutang', label: 'Piutang Pelanggan (Kasbon)' }, { value: 'utang', label: 'Utang Supplier (Tempo)' }]} />
        <div className="grid sm:grid-cols-2 gap-3">
          <Field label={f.tipe === 'utang' ? 'Nama supplier' : 'Nama pelanggan'} htmlFor="mk-nama"><input id="mk-nama" className="input" maxLength={40} placeholder={f.tipe === 'utang' ? 'mis. Supplier Biji Kopi' : 'mis. Pak Budi'} value={f.namaPihak} onChange={(e) => { setF({ ...f, namaPihak: e.target.value }); setErr(''); }} /></Field>
          <Field label="No. WhatsApp (opsional)" htmlFor="mk-wa"><input id="mk-wa" className="input num" inputMode="tel" placeholder="0812 3456 7890" value={f.noWa} onChange={(e) => setF({ ...f, noWa: e.target.value.slice(0, 20) })} /></Field>
        </div>
        <Field label="Rincian / keterangan" htmlFor="mk-ket"><input id="mk-ket" className="input" maxLength={200} placeholder={f.tipe === 'utang' ? 'mis. Belanja tempo susu UHT 2 karton' : 'mis. 3x Kopi Susu, 2x Roti Bakar'} value={f.keterangan} onChange={(e) => { setF({ ...f, keterangan: e.target.value }); setErr(''); }} /></Field>
        <div className="grid sm:grid-cols-2 gap-3">
          <Field label="Total tagihan" htmlFor="mk-tot"><InputUang id="mk-tot" value={f.total} onChange={(v) => { setF({ ...f, total: v }); setErr(''); }} /></Field>
          <Field label="DP / Uang muka (opsional)" htmlFor="mk-dp"><InputUang id="mk-dp" value={f.dp} onChange={(v) => setF({ ...f, dp: Math.min(f.total, v) })} /></Field>
        </div>
        {f.dp > 0 && (
          <div><p className="field-label">Metode DP</p><Segmen label="Metode DP" value={f.metodeDp} onChange={(v) => setF({ ...f, metodeDp: v })} className="w-full" opsi={[{ value: 'tunai', label: 'Tunai (Laci)' }, { value: 'nontunai', label: 'Transfer / Non-Tunai' }]} /></div>
        )}
        <div className="grid sm:grid-cols-2 gap-3">
          <Field label="Tanggal transaksi" htmlFor="mk-tgl"><input id="mk-tgl" type="date" className="input" max={today} value={f.tanggal} onChange={(e) => setF({ ...f, tanggal: e.target.value })} /></Field>
          <Field label="Tanggal jatuh tempo" htmlFor="mk-jt"><input id="mk-jt" type="date" className="input" value={f.jatuhTempo} onChange={(e) => setF({ ...f, jatuhTempo: e.target.value })} /></Field>
        </div>
        {err && <p className="text-sm font-semibold text-danger" role="alert">{err}</p>}
        <div className="flex gap-3 pt-2">
          <button type="button" className="btn-outline flex-1" onClick={onClose}>Batal</button>
          <button type="submit" className="btn-primary flex-1">Simpan</button>
        </div>
      </form>
    </Modal>
  );
}

function ModalBayarKasbon({ kb, today, onClose }) {
  const { jalankan, toast } = useApp();
  const sisa = Math.max(0, kb.total - kb.dibayar);
  const [nominal, setNominal] = useState(sisa);
  const [metode, setMetode] = useState('tunai');
  const [catatan, setCatatan] = useState('');
  const [err, setErr] = useState('');
  const simpan = async (e) => {
    e.preventDefault();
    if (!(nominal > 0)) { setErr('Nominal harus lebih dari Rp 0.'); return; }
    if (nominal > sisa) { setErr(`Maksimal ${rp(sisa)}.`); return; }
    const r = await jalankan({ type: 'kasbon.bayar', id: kb.id, nominal, metode, tanggal: today, catatan });
    if (r.ok) { toast(`Pembayaran ${rp(nominal)} tercatat & otomatis masuk Pembukuan.`); onClose(); }
  };
  return (
    <Modal open onClose={onClose} title={kb.tipe === 'piutang' ? `Terima Kasbon · ${kb.namaPihak}` : `Bayar Utang · ${kb.namaPihak}`} subtitle={`Sisa tagihan saat ini: ${rp(sisa)}`} size="sm">
      <form onSubmit={simpan} className="space-y-3" noValidate>
        <Field label="Nominal dibayar" htmlFor="mb-nom"><InputUang id="mb-nom" value={nominal} onChange={(v) => { setNominal(v); setErr(''); }} /></Field>
        <div className="flex flex-wrap gap-1.5">
          <button type="button" className="chip text-xs" onClick={() => setNominal(sisa)}>Lunasi ({rp(sisa)})</button>
          {sisa >= 20000 && <button type="button" className="chip text-xs" onClick={() => setNominal(Math.round(sisa / 2))}>Setengah ({rp(Math.round(sisa / 2))})</button>}
        </div>
        <div>
          <p className="field-label">Sumber / Tujuan Kas</p>
          <Segmen label="Metode pembayaran" value={metode} onChange={setMetode} className="w-full" opsi={[{ value: 'tunai', label: 'Tunai (Laci)' }, { value: 'nontunai', label: 'Transfer / QRIS' }]} />
        </div>
        <Field label="Catatan (opsional)" htmlFor="mb-cat"><input id="mb-cat" className="input" maxLength={120} placeholder="mis. Transfer BCA / cicilan ke-2" value={catatan} onChange={(e) => setCatatan(e.target.value)} /></Field>
        {err && <p className="text-sm font-semibold text-danger" role="alert">{err}</p>}
        <div className="flex gap-3 pt-1">
          <button type="button" className="btn-outline flex-1" onClick={onClose}>Batal</button>
          <button type="submit" className="btn-primary flex-1">Simpan Pembayaran</button>
        </div>
      </form>
    </Modal>
  );
}


/* =================== 5. CRM RINGAN & KARTU STAMP DIGITAL =================== */
function TabCRM({ data }) {
  const { jalankan, toast } = useApp();
  const g = data.pengaturan;
  const target = Math.max(2, g.targetStamp || 10);
  const hadiah = g.hadiahStamp || 'Gratis 1 Menu Pilihan';
  const [cari, setCari] = useState('');
  const [urut, setUrut] = useState('sering'); // 'sering' | 'stamp' | 'belanja'
  const [modalTambah, setModalTambah] = useState(false);
  const [hapusPlg, setHapusPlg] = useState(null);
  const [aturPromo, setAturPromo] = useState(false);
  const [fPromo, setFPromo] = useState({ targetStamp: String(target), hadiahStamp: hadiah });

  const semua = data.pelanggan || [];
  const siapTukar = semua.filter((p) => p.stamp >= target);
  const topPelanggan = [...semua].sort((a, b) => b.jumlahTransaksi - a.jumlahTransaksi)[0];

  const list = useMemo(() => {
    const q = cari.trim().toLowerCase();
    return semua
      .filter((p) => !q || `${p.nama} ${p.noWa}`.toLowerCase().includes(q))
      .sort((a, b) =>
        urut === 'stamp' ? b.stamp - a.stamp
          : urut === 'belanja' ? b.totalBelanja - a.totalBelanja
          : b.jumlahTransaksi - a.jumlahTransaksi || b.totalBelanja - a.totalBelanja,
      );
  }, [semua, cari, urut]);

  const kirimStamp = (plg) => {
    const n = normalisasiNomor(plg.noWa);
    const teks = susunPesanStamp(plg, g);
    const w = window.open(buatLinkWA(n.ok ? n.nomor : '', teks), '_blank', 'noopener,noreferrer');
    if (!w) toast('Jendela WhatsApp diblokir browser.', { tipe: 'peringatan' });
  };

  const tukarHadiah = async (plg) => {
    const r = await jalankan({ type: 'pelanggan.redeem', id: plg.id });
    if (r.ok) toast(`Selamat! ${plg.nama} menukar ${target} stamp untuk "${hadiah}".`);
  };

  const simpanPromo = async () => {
    const r = await jalankan({ type: 'pengaturan.ubah', patch: { targetStamp: Number(fPromo.targetStamp) || 10, hadiahStamp: fPromo.hadiahStamp } });
    if (r.ok) { toast('Aturan Kartu Stamp Digital diperbarui.'); setAturPromo(false); }
  };

  const yaHapus = async () => {
    const p = hapusPlg; setHapusPlg(null);
    const r = await jalankan({ type: 'pelanggan.hapus', id: p.id });
    if (r.ok) toast(`Pelanggan ${p.nama} dihapus.`, { tipe: 'info' });
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="card p-4">
          <p className="text-xs font-semibold text-muted">Total Pelanggan</p>
          <p className="num text-2xl font-extrabold mt-1">{semua.length} orang</p>
          <p className="text-xs text-muted mt-0.5">Tercatat otomatis dari Kasir</p>
        </div>
        <div className="card p-4 bg-brand-50/60 border-brand-100">
          <p className="text-xs font-semibold text-brand-700 flex items-center gap-1"><Gift size={14} />Siap Tukar Hadiah</p>
          <p className="num text-2xl font-extrabold text-brand-700 mt-1">{siapTukar.length} orang</p>
          <p className="text-xs text-muted mt-0.5">Stamp ≥ {target} ({hadiah})</p>
        </div>
        <div className="card p-4">
          <p className="text-xs font-semibold text-muted flex items-center gap-1"><Star size={14} className="text-warn" />Pelanggan Terloyal</p>
          <p className="font-extrabold text-base truncate mt-1">{topPelanggan ? topPelanggan.nama : 'Belum ada'}</p>
          <p className="text-xs text-muted mt-0.5">{topPelanggan ? `${topPelanggan.jumlahTransaksi}× beli · ${rp(topPelanggan.totalBelanja)}` : 'Catat no. HP di Kasir'}</p>
        </div>
        <div className="card p-4 flex flex-col justify-between">
          <div>
            <p className="text-xs font-semibold text-muted">Aturan Stamp Aktif</p>
            <p className="font-extrabold text-sm mt-0.5">Beli {target} → {hadiah}</p>
          </div>
          <button type="button" className="text-xs font-bold text-brand-700 text-left mt-1.5 hover:underline" onClick={() => setAturPromo((x) => !x)}>
            {aturPromo ? 'Tutup pengaturan stamp' : 'Ubah target & hadiah →'}
          </button>
        </div>
      </div>

      {aturPromo && (
        <div className="card p-4 bg-soft/70 flex flex-wrap items-end gap-3">
          <Field label="Jumlah stamp untuk hadiah" htmlFor="crm-target" className="w-44">
            <input id="crm-target" inputMode="numeric" className="input num" value={fPromo.targetStamp} onChange={(e) => setFPromo({ ...fPromo, targetStamp: e.target.value.replace(/\D/g, '').slice(0, 2) })} />
          </Field>
          <Field label="Nama hadiah" htmlFor="crm-hadiah" className="flex-1 min-w-[200px]">
            <input id="crm-hadiah" className="input" maxLength={80} value={fPromo.hadiahStamp} onChange={(e) => setFPromo({ ...fPromo, hadiahStamp: e.target.value })} />
          </Field>
          <button type="button" className="btn-primary min-h-12" onClick={simpanPromo}>Simpan Aturan</button>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[200px]">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-lg pointer-events-none" />
          <input type="search" className="input pl-9 min-h-11" placeholder="Cari nama atau no. WhatsApp…" value={cari} onChange={(e) => setCari(e.target.value)} />
        </div>
        <Segmen label="Urutkan pelanggan" value={urut} onChange={setUrut}
          opsi={[{ value: 'sering', label: 'Paling Sering' }, { value: 'stamp', label: 'Stamp Terbanyak' }, { value: 'belanja', label: 'Total Belanja' }]} />
        <button type="button" className="btn-primary min-h-11" onClick={() => setModalTambah(true)}><Plus size={18} />Tambah Pelanggan</button>
      </div>

      {list.length === 0 ? (
        <div className="card"><Kosong icon={Award} judul="Belum ada pelanggan terdaftar" teks='Masukkan nomor HP pelanggan di chip "Stamp WA" saat transaksi di Kasir, atau tambah manual di sini.' aksi={<button type="button" className="btn-primary" onClick={() => setModalTambah(true)}>Tambah Pelanggan</button>} /></div>
      ) : (
        <ul className="grid md:grid-cols-2 gap-3">
          {list.map((p) => {
            const favs = Object.entries(p.menuFavorit || {}).sort((a, b) => b[1] - a[1]).slice(0, 2);
            const penuh = p.stamp >= target;
            return (
              <li key={p.id} className={cx('card p-4 flex flex-col gap-3', penuh && 'border-brand ring-1 ring-brand/40')}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-extrabold text-base truncate">{p.nama}</p>
                    <p className="text-xs text-muted num">{p.noWa} · {p.jumlahTransaksi}× transaksi · Total {rp(p.totalBelanja)}</p>
                  </div>
                  <span className={cx('rounded-full px-2.5 py-1 text-xs font-extrabold num whitespace-nowrap', penuh ? 'bg-brand-700 text-white' : 'bg-brand-50 text-brand-700')}>
                    {p.stamp} / {target} Stamp
                  </span>
                </div>

                {/* Visual Kartu Stamp Digital */}
                <div className="rounded-xl bg-brand-50/60 border border-brand-100 p-3">
                  <div className="flex flex-wrap gap-1.5">
                    {Array.from({ length: Math.min(target, 15) }, (_, i) => (
                      <span key={i} className={cx('size-6 rounded-full grid place-items-center text-[11px] font-bold', i < p.stamp ? 'bg-brand-700 text-white shadow-xs' : 'bg-white border border-line-strong text-muted')}>
                        {i < p.stamp ? '✓' : i + 1}
                      </span>
                    ))}
                  </div>
                  <p className="text-xs text-muted mt-2">
                    {penuh ? `🎉 Stamp penuh! Siap tukar: ${hadiah}` : `${target - p.stamp} stamp lagi untuk ${hadiah}`}
                    {p.totalRedeem > 0 && ` · Sudah tukar ${p.totalRedeem}×`}
                  </p>
                </div>

                {favs.length > 0 && (
                  <p className="text-xs text-muted">
                    <b>Menu favorit:</b> {favs.map(([nm, q]) => `${nm} (${q}×)`).join(' · ')}
                  </p>
                )}

                <div className="mt-auto pt-2 border-t border-line flex flex-wrap gap-2 items-center">
                  {penuh && (
                    <button type="button" className="btn-primary min-h-10 px-3 text-sm flex-1" onClick={() => tukarHadiah(p)}><Gift size={16} />Tukar Hadiah</button>
                  )}
                  <button type="button" className={cx('btn-outline min-h-10 px-3 text-sm', !penuh && 'flex-1')} onClick={() => kirimStamp(p)}>
                    <MessageCircle size={16} className="text-brand-700" />Kirim Stamp WA
                  </button>
                  <button type="button" className="btn-icon text-danger hover:bg-danger-50 ml-auto" aria-label={`Hapus ${p.nama}`} onClick={() => setHapusPlg(p)}><Trash2 size={17} /></button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {modalTambah && <ModalTambahPelanggan onClose={() => setModalTambah(false)} />}
      <Konfirmasi open={!!hapusPlg} onClose={() => setHapusPlg(null)} judul={`Hapus pelanggan ${hapusPlg?.nama || ''}?`} pesan="Riwayat transaksi lama tetap aman, hanya data kartu stamp pelanggan yang dihapus." labelYa="Hapus" onYa={yaHapus} />
    </div>
  );
}

function ModalTambahPelanggan({ onClose }) {
  const { jalankan, toast } = useApp();
  const [nama, setNama] = useState('');
  const [noWa, setNoWa] = useState('');
  const [stamp, setStamp] = useState('0');
  const [err, setErr] = useState('');
  const simpan = async (e) => {
    e.preventDefault();
    if (!nama.trim()) { setErr('Nama pelanggan wajib diisi.'); return; }
    const n = normalisasiNomor(noWa);
    if (!n.ok) { setErr(n.pesan); return; }
    const r = await jalankan({ type: 'pelanggan.simpan', pelanggan: { idBaru: uid('plg-'), nama, noWa: n.nomor, stamp: Number(stamp) || 0 } });
    if (r.ok) { toast(`Pelanggan ${nama} ditambahkan ke Kartu Stamp Digital.`); onClose(); }
  };
  return (
    <Modal open onClose={onClose} title="Tambah Pelanggan & Kartu Stamp" size="sm">
      <form onSubmit={simpan} className="space-y-3" noValidate>
        <Field label="Nama pelanggan" htmlFor="tp-nama"><input id="tp-nama" className="input" maxLength={40} placeholder="mis. Kak Rina" value={nama} onChange={(e) => { setNama(e.target.value); setErr(''); }} /></Field>
        <Field label="Nomor WhatsApp" htmlFor="tp-wa"><input id="tp-wa" className="input num" inputMode="tel" placeholder="0812 3456 7890" value={noWa} onChange={(e) => { setNoWa(e.target.value.slice(0, 20)); setErr(''); }} /></Field>
        <Field label="Stamp awal (opsional)" htmlFor="tp-stamp"><input id="tp-stamp" inputMode="numeric" className="input num" value={stamp} onChange={(e) => setStamp(e.target.value.replace(/\D/g, '').slice(0, 3))} /></Field>
        {err && <p className="text-sm font-semibold text-danger" role="alert">{err}</p>}
        <div className="flex gap-3 pt-1">
          <button type="button" className="btn-outline flex-1" onClick={onClose}>Batal</button>
          <button type="submit" className="btn-primary flex-1">Simpan</button>
        </div>
      </form>
    </Modal>
  );
}
