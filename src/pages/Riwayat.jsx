import { useMemo, useState } from 'react';
import { Receipt, Download, Trash2, Wallet, Calculator, Ban, MessageCircle, Plus, Minus, Coins, CircleCheck, Printer, Search, Lock, ArrowDownLeft, ArrowUpRight, KeyRound, Bluetooth } from 'lucide-react';
import { useApp } from '../state/store.jsx';
import { Modal, Kosong, BadgeChannel, BadgeStatusKas, Segmen, InputUang, Field, Langkah, cx, unduh, Bantu, ISTILAH, useMedia } from '../components/ui.jsx';
import Struk from '../components/Struk.jsx';
import ReportPrint from '../components/ReportPrint.jsx';
import { formatRupiah as rp, formatAngka, toInt, formatTanggal, formatWaktu } from '../lib/format.js';
import { judulTanggal, addDays, labelRentang, isDateKey } from '../lib/tanggal.js';
import { LABEL_CHANNEL, LABEL_METODE, CHANNELS, KATEGORI_OPEX, KATEGORI_KAS_MASUK, KATEGORI_KAS_KELUAR, selesai } from '../lib/calc.js';
import { hitungKas, PECAHAN, totalPecahan } from '../lib/kas.js';
import { buatCsvLaporan, namaFileCsv } from '../lib/csv.js';
import { buatLinkWA, normalisasiNomor, susunPesanRekap as teksRekapKas } from '../lib/whatsapp.js';
import { ringkasTutupToko } from '../lib/pembukuan.js';
import { buatRekapKasEscPos, cetakThermal } from '../lib/printer.js';
import { can } from '../lib/security/roles.js';
import { uid } from '../lib/ids.js';

export default function Riwayat({ today }) {
  const { data, peran, izinkan, toast, catatLog } = useApp();
  const pemilik = can(peran, 'riwayat.semuaTanggal') === true;
  const [tab, setTab] = useState('transaksi');
  const [mode, setMode] = useState('hari');
  const [hari, setHari] = useState(today);
  const [dari, setDari] = useState(addDays(today, -6));
  const [sampai, setSampai] = useState(today);
  const [pelanggan, setPelanggan] = useState(false);
  const rentang = useMemo(() => {
    if (!pemilik) return { start: today, end: today };
    if (mode === 'hari') return isDateKey(hari) && hari <= today ? { start: hari, end: hari } : { start: today, end: today };
    const a = isDateKey(dari) ? dari : today, b = isDateKey(sampai) ? sampai : today;
    return a <= b ? { start: a, end: b > today ? today : b } : { start: b, end: a > today ? today : a };
  }, [pemilik, mode, hari, dari, sampai, today]);

  const unduhCsv = async () => {
    if (!(await izinkan('laporan.csv'))) return;
    const ok = unduh(namaFileCsv(rentang.start, rentang.end), buatCsvLaporan(data, rentang.start, rentang.end, { denganPelanggan: pelanggan }), 'text/csv;charset=utf-8');
    catatLog([{ aksi: 'Laporan CSV diunduh', detail: labelRentang(rentang.start, rentang.end) }]);
    toast(ok ? 'Laporan CSV diunduh.' : 'Unduhan diblokir di tampilan ini. Buka aplikasi di browser biasa.', { tipe: ok ? 'sukses' : 'peringatan' });
  };
  const cetak = async () => {
    if (!(await izinkan('laporan.cetak'))) return;
    try { window.print(); } catch { toast('Cetak tidak tersedia di tampilan ini.', { tipe: 'peringatan' }); }
  };
  const tabs = [['transaksi', 'Transaksi', Receipt], ['biaya', 'Opex', Wallet], ['kaslaci', 'Kas Laci', Coins], ['tutup', 'Tutup Shift', Calculator]];
  return (
    <div className="px-3 md:px-5 py-3 pb-10 max-w-6xl">
      <div role="tablist" aria-label="Riwayat" className="flex rounded-xl bg-soft p-1 gap-1 w-full sm:w-auto sm:inline-flex mb-4 overflow-x-auto no-scrollbar">
        {tabs.map(([id, label, I]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)}
            className={cx('press flex-1 sm:flex-none min-h-11 px-3 sm:px-4 rounded-lg text-sm font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap', tab === id ? 'bg-card shadow-[var(--shadow-card)]' : 'text-muted')}>
            <I size={17} aria-hidden="true" className="hidden min-[380px]:block" />{label}
          </button>
        ))}
      </div>

      {pemilik ? (
        <div className="card p-3 sm:p-4 mb-4 flex flex-wrap items-end gap-3 min-w-0">
          <Segmen label="Jenis tanggal" value={mode} onChange={setMode} opsi={[{ value: 'hari', label: 'Satu hari' }, { value: 'rentang', label: 'Rentang' }]} />
          {mode === 'hari' ? (
            <Field label="Tanggal" htmlFor="r-hari"><input id="r-hari" type="date" className="input" value={hari} max={today} onChange={(e) => setHari(e.target.value)} /></Field>
          ) : (
            <>
              <Field label="Dari" htmlFor="r-dari"><input id="r-dari" type="date" className="input" value={dari} max={today} onChange={(e) => setDari(e.target.value)} /></Field>
              <Field label="Sampai" htmlFor="r-sampai"><input id="r-sampai" type="date" className="input" value={sampai} max={today} onChange={(e) => setSampai(e.target.value)} /></Field>
            </>
          )}
          <div className="flex flex-wrap gap-2 ml-auto items-center">
            <label className="flex items-center gap-2 text-sm min-h-11 cursor-pointer"><input type="checkbox" className="size-5 accent-[#0369A1]" checked={pelanggan} onChange={(e) => setPelanggan(e.target.checked)} />Sertakan catatan/pelanggan di CSV</label>
            <button type="button" className="btn-outline min-h-11 text-sm" onClick={unduhCsv}><Download size={17} aria-hidden="true" />Download Laporan {rentang.start === rentang.end ? 'Harian' : 'Periode'} (.CSV)</button>
            <button type="button" className="btn-outline min-h-11 text-sm" onClick={cetak}><Printer size={17} aria-hidden="true" />Cetak / Simpan PDF</button>
          </div>
        </div>
      ) : (
        <p className="text-sm text-muted mb-4 flex items-center gap-1.5"><Lock size={14} aria-hidden="true" />Kasir melihat riwayat hari ini ({formatTanggal(today)}).</p>
      )}

      {tab === 'transaksi' && <TabTransaksi start={rentang.start} end={rentang.end} today={today} pemilik={pemilik} />}
      {tab === 'biaya' && <TabOpex start={rentang.start} end={rentang.end} today={today} pemilik={pemilik} />}
      {tab === 'kaslaci' && <TabKasLaci start={rentang.start} end={rentang.end} today={today} pemilik={pemilik} />}
      {tab === 'tutup' && <TabTutupKasir today={today} pemilik={pemilik} tanggalPilih={rentang.end} />}
      {pemilik && <ReportPrint data={data} start={rentang.start} end={rentang.end} />}
    </div>
  );
}

/* =================== TRANSAKSI =================== */
function TabTransaksi({ start, end, today, pemilik }) {
  const { data, akunAktif, catatLog } = useApp();
  const [ch, setCh] = useState('semua');
  const [hanyaSaya, setHanyaSaya] = useState(false);
  const [cari, setCari] = useState('');
  const [batas, setBatas] = useState(150);
  const [struk, setStruk] = useState(null);
  const [voidT, setVoidT] = useState(null);
  const tabel = useMedia('(min-width: 768px)');
  const list = useMemo(() => {
    const q = cari.trim().toLowerCase();
    return data.transaksi.filter((t) =>
      t.tanggal >= start && t.tanggal <= end &&
      (ch === 'semua' || t.channel === ch) &&
      (!hanyaSaya || t.olehNama === akunAktif?.nama) &&
      (!q || t.id.toLowerCase().includes(q) || t.catatan.toLowerCase().includes(q) || t.kodeOrder.toLowerCase().includes(q) || (t.olehNama || '').toLowerCase().includes(q)),
    ).sort((a, b) => b.waktu.localeCompare(a.waktu));
  }, [data.transaksi, start, end, ch, hanyaSaya, akunAktif, cari]);
  const total = useMemo(() => list.filter(selesai).reduce((a, t) => ({ n: a.n + 1, omzet: a.omzet + t.omzet, komisi: a.komisi + t.komisi, hpp: a.hpp + t.hpp, laba: a.laba + t.laba }), { n: 0, omzet: 0, komisi: 0, hpp: 0, laba: 0 }), [list]);
  const grup = useMemo(() => {
    const m = new Map();
    for (const t of list.slice(0, batas)) { if (!m.has(t.tanggal)) m.set(t.tanggal, []); m.get(t.tanggal).push(t); }
    return [...m.entries()];
  }, [list, batas]);
  const totGrup = (tgl) => list.filter((t) => t.tanggal === tgl && selesai(t)).reduce((s, t) => s + t.omzet, 0);
  const bukaStruk = (t) => {
    setStruk(t);
    catatLog([{ aksi: 'Lihat / cetak ulang struk', detail: `[${akunAktif?.nama || (pemilik ? 'Owner' : 'Kasir')}] Membuka struk ${t.id}` }]);
  };
  const Aksi = ({ t }) => (
    <span className="inline-flex gap-1">
      <button type="button" className="btn-ghost min-h-10 px-2.5 text-sm" onClick={() => bukaStruk(t)} aria-label={`Lihat struk ${t.id}`}><Receipt size={16} aria-hidden="true" />Struk</button>
      {t.status !== 'void' && (pemilik || t.tanggal === today) && <button type="button" className="btn-ghost min-h-10 px-2.5 text-sm text-danger hover:bg-danger-50" onClick={() => setVoidT(t)} aria-label={`Void ${t.id}`}><Ban size={16} aria-hidden="true" />Void</button>}
    </span>
  );
  return (
    <div>
      <div className="flex flex-col sm:flex-row gap-3 mb-3">
        <div className="relative sm:w-72">
          <Search size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-lg pointer-events-none" aria-hidden="true" />
          <label htmlFor="cari-trx" className="sr-only">Cari ID atau nama pelanggan</label>
          <input id="cari-trx" type="search" className="input pl-10" placeholder="Cari ID / nama pelanggan" value={cari} onChange={(e) => setCari(e.target.value)} />
        </div>
        <div className="flex gap-2 overflow-x-auto no-scrollbar min-w-0" role="group" aria-label="Filter channel">
          {!pemilik && <button type="button" className="chip" aria-pressed={hanyaSaya} onClick={() => setHanyaSaya((x) => !x)}>Shift saya saja</button>}
          {['semua', ...CHANNELS].map((c) => <button key={c} type="button" className="chip" aria-pressed={ch === c} onClick={() => setCh(c)}>{c === 'semua' ? 'Semua' : LABEL_CHANNEL[c]}</button>)}
        </div>
      </div>
      <p className="text-sm text-muted mb-3">{labelRentang(start, end)} · {list.length} transaksi</p>
      {list.length === 0 ? (
        <div className="card"><Kosong icon={Receipt} judul={start === today && end === today ? 'Belum ada transaksi hari ini' : 'Tidak ada transaksi pada tanggal ini'} teks="Transaksi dari Kasir akan muncul di sini." aksi={<a href="#/kasir" className="btn-primary">Ke Kasir</a>} /></div>
      ) : (
        <div className="space-y-5">
          {grup.map(([tgl, items]) => (
            <section key={tgl} aria-label={judulTanggal(tgl, today)}>
              <div className="flex items-baseline justify-between gap-3 mb-2 px-1">
                <h3 className="font-extrabold">{judulTanggal(tgl, today)} <span className="text-sm font-medium text-muted">· {items.length} transaksi</span></h3>
                <span className="num font-bold">{rp(totGrup(tgl))}</span>
              </div>
              {tabel ? (
                <div className="card overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-soft text-muted text-left"><tr>
                      <th className="px-3 py-2.5 font-semibold">ID</th><th className="px-2 py-2.5 font-semibold">Waktu</th><th className="px-2 py-2.5 font-semibold">Channel</th><th className="px-2 py-2.5 font-semibold">Item</th><th className="px-2 py-2.5 font-semibold">Bayar</th>
                      <th className="px-2 py-2.5 font-semibold text-right">Omzet</th><th className="px-2 py-2.5 font-semibold text-right">Potongan</th>
                      {pemilik && <th className="px-2 py-2.5 font-semibold text-right">HPP</th>}{pemilik && <th className="px-2 py-2.5 font-semibold text-right">Laba Transaksi <Bantu teks={ISTILAH.labaTransaksi} /></th>}
                      <th className="px-2 py-2.5"><span className="sr-only">Aksi</span></th></tr></thead>
                    <tbody className="divide-y divide-line">
                      {items.map((t) => { const v = t.status === 'void'; return (
                        <tr key={t.id} className={cx(v && 'text-muted')}>
                          <td className="px-3 py-2.5 num whitespace-nowrap">{t.id}{v && <span className="ml-1.5 text-[11px] font-extrabold text-danger border border-danger rounded px-1">VOID</span>}</td>
                          <td className="px-2 py-2.5 num">{formatWaktu(t.waktu)}</td>
                          <td className="px-2 py-2.5"><BadgeChannel ch={t.channel} kecil /></td>
                          <td className={cx('px-2 py-2.5 max-w-[240px] truncate', v && 'line-through')}>{t.items.map((i) => `${i.qty}× ${i.nama}`).join(', ')}</td>
                          <td className="px-2 py-2.5 whitespace-nowrap">{LABEL_METODE[t.metodeBayar]}</td>
                          <td className={cx('px-2 py-2.5 text-right num font-semibold', v && 'line-through')}>{rp(t.omzet)}</td>
                          <td className={cx('px-2 py-2.5 text-right num', v && 'line-through', !v && t.komisi > 0 && 'text-warn-700')}>{t.komisi ? `-${rp(t.komisi)}` : '–'}</td>
                          {pemilik && <td className={cx('px-2 py-2.5 text-right num', v && 'line-through')}>{rp(t.hpp)}</td>}
                          {pemilik && <td className={cx('px-2 py-2.5 text-right num font-semibold', v ? 'line-through' : t.laba < 0 ? 'text-danger' : 'text-brand-700')}>{rp(t.laba)}</td>}
                          <td className="px-2 py-1 text-right whitespace-nowrap"><Aksi t={t} /></td>
                        </tr>); })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <ul className="space-y-2">
                  {items.map((t) => { const v = t.status === 'void'; return (
                    <li key={t.id} className="card p-3.5">
                      <div className="flex gap-3 items-start">
                        <span className="num text-sm text-muted w-11 pt-0.5">{formatWaktu(t.waktu)}</span>
                        <span className="flex-1 min-w-0">
                          <span className={cx('block font-semibold', v && 'line-through text-muted')}>{t.items.map((i) => `${i.qty}× ${i.nama}`).join(', ')}</span>
                          <span className="flex flex-wrap items-center gap-1.5 mt-1 text-xs text-muted"><BadgeChannel ch={t.channel} kecil />{LABEL_METODE[t.metodeBayar]} · <span className="num">{t.id}</span>{v && <b className="text-danger">VOID</b>}</span>
                        </span>
                        <span className="text-right">
                          <span className={cx('block num font-bold', v && 'line-through text-muted')}>{rp(t.omzet)}</span>
                          {t.komisi > 0 && <span className="block text-xs num text-warn-700">potongan -{rp(t.komisi)}</span>}
                          {pemilik && !v && <span className={cx('block text-xs num', t.laba < 0 ? 'text-danger' : 'text-brand-700')}>laba {rp(t.laba)}</span>}
                        </span>
                      </div>
                      <div className="flex justify-end mt-1.5"><Aksi t={t} /></div>
                    </li>); })}
                </ul>
              )}
            </section>
          ))}
          {list.length > batas && <button type="button" className="btn-outline w-full" onClick={() => setBatas((b) => b + 300)}>Tampilkan lebih banyak ({list.length - batas} lagi)</button>}
          <div className="card p-4 bg-soft" aria-label="Total sesuai filter">
            <p className="font-bold mb-2">Total sesuai filter <span className="text-sm font-medium text-muted">({total.n} transaksi selesai, void tidak dihitung)</span></p>
            <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
              <div><dt className="text-muted">Omzet</dt><dd className="num font-extrabold text-lg">{rp(total.omzet)}</dd></div>
              <div><dt className="text-muted">Potongan</dt><dd className="num font-bold">{rp(total.komisi)}</dd></div>
              {pemilik && <div><dt className="text-muted">HPP</dt><dd className="num font-bold">{rp(total.hpp)}</dd></div>}
              {pemilik && <div><dt className="text-muted">Laba Transaksi</dt><dd className="num font-bold text-brand-700">{rp(total.laba)}</dd></div>}
            </dl>
          </div>
        </div>
      )}
      {struk && <Struk trx={data.transaksi.find((t) => t.id === struk.id) || struk} onClose={() => setStruk(null)} />}
      {voidT && <DialogVoid t={voidT} onClose={() => setVoidT(null)} />}
    </div>
  );
}

function DialogVoid({ t, onClose }) {
  const { jalankan, toast, peran } = useApp();
  const [alasan, setAlasan] = useState('');
  const [err, setErr] = useState('');
  const ya = async () => {
    if (!alasan.trim()) { setErr('Tulis alasan singkat void.'); return; }
    const r = await jalankan({ type: 'transaksi.void', id: t.id, alasan });
    if (!r.ok) return;
    toast(`Transaksi ${t.id} di-void dan dikeluarkan dari semua total.`, { tipe: 'info' });
    onClose();
  };
  return (
    <Modal open onClose={onClose} title={`Void transaksi ${t.id}?`} subtitle={`${rp(t.omzet)} · ${t.items.length} item. Baris tetap terlihat (dicoret) tetapi tidak dihitung.`} size="sm"
      footer={<div className="flex gap-3"><button type="button" className="btn-outline flex-1" onClick={onClose}>Batal</button><button type="button" className="btn-danger flex-1" onClick={ya}>Void transaksi</button></div>}>
      <div className="flex flex-wrap gap-2 mb-3">{['Salah input menu', 'Pembeli batal', 'Transaksi ganda'].map((a) => <button key={a} type="button" className="chip" aria-pressed={alasan === a} onClick={() => { setAlasan(a); setErr(''); }}>{a}</button>)}</div>
      <Field label="Alasan void" htmlFor="alasan-void" error={err}><input id="alasan-void" className="input" maxLength={140} value={alasan} onChange={(e) => { setAlasan(e.target.value); setErr(''); }} /></Field>
      <p className="field-help">{peran === 'kasir' ? 'Perlu persetujuan PIN Pemilik.' : 'Akan diminta PIN Pemilik untuk konfirmasi.'} Transaksi tidak bisa diedit atau dihapus; void adalah satu-satunya koreksi.</p>
    </Modal>
  );
}

/* =================== OPEX =================== */
const KAT_OPEX = KATEGORI_OPEX;

function TabOpex({ start, end, today, pemilik }) {
  const { data, jalankan, toast, tampilan, setTampilan } = useApp();
  const kosong = () => ({ tanggal: today, nama: '', kategori: KAT_OPEX.includes(tampilan.katOpex) ? tampilan.katOpex : 'Operasional', nominal: 0, metode: 'tunai' });
  const [f, setF] = useState(kosong);
  const [err, setErr] = useState({});
  const set = (k, v) => { setF((x) => ({ ...x, [k]: v })); setErr((e) => ({ ...e, [k]: undefined })); };
  const list = useMemo(() => data.opex.filter((o) => o.tanggal >= start && o.tanggal <= end).sort((a, b) => b.tanggal.localeCompare(a.tanggal) || (b.waktu || '').localeCompare(a.waktu || '')), [data.opex, start, end]);
  const simpan = async (e) => {
    e.preventDefault();
    const er = {};
    if (!f.nama.trim()) er.nama = 'Isi nama pengeluaran, mis. "Beli es batu".';
    if (!(f.nominal > 0)) er.nominal = 'Nominal harus lebih dari Rp 0.';
    if (!isDateKey(f.tanggal) || f.tanggal > today) er.tanggal = 'Pilih tanggal hari ini atau sebelumnya.';
    setErr(er);
    if (Object.keys(er).length) return;
    const id = uid('opx-');
    const r = await jalankan({ type: 'opex.tambah', opex: { ...f, id, tanggal: pemilik ? f.tanggal : today } });
    if (!r.ok) return;
    setTampilan({ katOpex: f.kategori });
    toast(`${r.hasil.nama} ${rp(r.hasil.nominal)} tercatat.`);
    setF({ ...kosong(), kategori: f.kategori, metode: f.metode });
  };
  const hapus = async (o) => {
    const r = await jalankan({ type: 'opex.hapus', id: o.id });
    if (!r.ok) return;
    toast(`${o.nama} dihapus.`, { tipe: 'info', aksi: { label: 'Urungkan', fn: () => jalankan({ type: 'opex.tambah', urungkan: true, opex: o }) } });
  };
  const grup = useMemo(() => { const m = new Map(); for (const o of list) { if (!m.has(o.tanggal)) m.set(o.tanggal, []); m.get(o.tanggal).push(o); } return [...m.entries()]; }, [list]);
  return (
    <div className="grid grid-cols-1 lg:grid-cols-[380px_minmax(0,1fr)] gap-5 items-start">
      <form className="card p-4 lg:sticky lg:top-3" onSubmit={simpan} noValidate>
        <h2 className="font-extrabold">Catat pengeluaran <Bantu teks={ISTILAH.opex} /></h2>
        <p className="text-sm text-muted mb-3">Biaya harian di luar HPP. Opex tunai mengurangi uang yang seharusnya ada di laci.</p>
        <div className="space-y-3">
          <Field label="Nama pengeluaran" htmlFor="opex-nama" error={err.nama}><input id="opex-nama" className="input" maxLength={60} value={f.nama} placeholder="mis. Beli es batu 2 plastik" onChange={(e) => set('nama', e.target.value)} enterKeyHint="next" aria-invalid={!!err.nama || undefined} /></Field>
          <Field label="Nominal" htmlFor="opex-nominal" error={err.nominal}><InputUang id="opex-nominal" value={f.nominal} onChange={(v) => set('nominal', v)} invalid={!!err.nominal} /></Field>
          <div><p className="field-label">Kategori</p><div className="flex flex-wrap gap-2">{KAT_OPEX.map((k) => <button key={k} type="button" className="chip" aria-pressed={f.kategori === k} onClick={() => set('kategori', k)}>{k}</button>)}</div></div>
          <div><p className="field-label">Metode</p><Segmen label="Metode" value={f.metode} onChange={(v) => set('metode', v)} className="w-full" opsi={[{ value: 'tunai', label: 'Tunai (laci)' }, { value: 'nontunai', label: 'Non-Tunai' }]} /></div>
          {pemilik ? <Field label="Tanggal" htmlFor="opex-tgl" error={err.tanggal}><input id="opex-tgl" type="date" className="input" value={f.tanggal} max={today} onChange={(e) => set('tanggal', e.target.value)} /></Field>
            : <p className="text-sm text-muted">Tanggal: hari ini ({formatTanggal(today)})</p>}
        </div>
        <button type="submit" className="btn-primary w-full mt-4 min-h-14">Simpan Pengeluaran</button>
      </form>
      <div>
        {list.length === 0 ? (
          <div className="card"><Kosong icon={Wallet} judul="Belum ada pengeluaran di tanggal ini" teks="Catat es batu, gas, atau token listrik agar Laba Bersih Riil jujur." /></div>
        ) : (
          <div className="space-y-5">
            {grup.map(([tgl, items]) => (
              <section key={tgl}>
                <div className="flex justify-between items-baseline px-1 mb-2"><h3 className="font-extrabold">{judulTanggal(tgl, today)}</h3><span className="num font-bold">{rp(items.reduce((s, o) => s + o.nominal, 0))}</span></div>
                <ul className="card divide-y divide-line">
                  {items.map((o) => (
                    <li key={o.id} className="flex items-center gap-3 px-4 py-3">
                      <div className="flex-1 min-w-0"><p className="font-semibold truncate">{o.nama}</p><p className="text-xs text-muted">{o.kategori} · {o.metode === 'tunai' ? 'Tunai dari laci' : 'Non-Tunai'}</p></div>
                      <span className="num font-semibold">{rp(o.nominal)}</span>
                      {pemilik && <button type="button" className="btn-icon text-danger border border-danger/40 hover:bg-danger-50" aria-label={`Hapus ${o.nama} ${rp(o.nominal)}`} onClick={() => hapus(o)}><Trash2 size={18} /></button>}
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/* =================== ARUS KAS LACI (PETTY CASH) =================== */
function TabKasLaci({ start, end, today, pemilik }) {
  const { data, jalankan, toast } = useApp();
  const [jenis, setJenis] = useState('keluar');
  const [kategori, setKategori] = useState(KATEGORI_KAS_KELUAR[0]);
  const [keterangan, setKeterangan] = useState('');
  const [nominal, setNominal] = useState(0);
  const [tanggal, setTanggal] = useState(today);
  const [err, setErr] = useState('');

  const daftarKat = jenis === 'masuk' ? KATEGORI_KAS_MASUK : KATEGORI_KAS_KELUAR;
  const gantiJenis = (j) => { setJenis(j); setKategori((j === 'masuk' ? KATEGORI_KAS_MASUK : KATEGORI_KAS_KELUAR)[0]); };

  const list = useMemo(() => (data.kasLaci || [])
    .filter((k) => k.tanggal >= start && k.tanggal <= end)
    .sort((a, b) => b.tanggal.localeCompare(a.tanggal) || (b.waktu || '').localeCompare(a.waktu || '')),
  [data.kasLaci, start, end]);

  const totalMasuk = list.filter((k) => k.jenis === 'masuk').reduce((s, k) => s + k.nominal, 0);
  const totalKeluar = list.filter((k) => k.jenis === 'keluar').reduce((s, k) => s + k.nominal, 0);

  const simpan = async (e) => {
    e.preventDefault();
    if (!keterangan.trim()) { setErr('Tulis keterangan, mis. Beli plastik kresek / es batu.'); return; }
    if (!(nominal > 0)) { setErr('Nominal harus lebih dari Rp 0.'); return; }
    const r = await jalankan({ type: 'kasLaci.tambah', kas: { id: uid('kl-'), tanggal: pemilik ? tanggal : today, jenis, kategori, keterangan, nominal } });
    if (!r.ok) return;
    toast(`${jenis === 'masuk' ? 'Kas masuk' : 'Kas keluar'} ${rp(nominal)} tersimpan & langsung mempengaruhi saldo laci.`);
    setKeterangan(''); setNominal(0); setErr('');
  };

  const hapus = async (k) => {
    const r = await jalankan({ type: 'kasLaci.hapus', id: k.id });
    if (r.ok) toast(`Catatan "${k.keterangan}" dihapus.`, { tipe: 'info' });
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[380px_minmax(0,1fr)] gap-5 items-start">
      <form className="card p-4 lg:sticky lg:top-3 space-y-3" onSubmit={simpan} noValidate>
        <div>
          <h2 className="font-extrabold">Arus Kas Laci (Petty Cash)</h2>
          <p className="text-sm text-muted">Catat uang masuk/keluar mendadak dari laci (plastik, es batu, parkir, tambah receh) agar saldo fisik saat Tutup Shift cocok.</p>
        </div>
        <Segmen label="Jenis kas laci" value={jenis} onChange={gantiJenis} className="w-full" opsi={[{ value: 'keluar', label: 'Kas Keluar (-)' }, { value: 'masuk', label: 'Kas Masuk (+)' }]} />
        <div>
          <p className="field-label">Kategori cepat</p>
          <div className="flex flex-wrap gap-1.5">
            {daftarKat.map((c) => <button key={c} type="button" className="chip text-xs" aria-pressed={kategori === c} onClick={() => { setKategori(c); if (!keterangan) setKeterangan(c); }}>{c}</button>)}
          </div>
        </div>
        <Field label="Keterangan" htmlFor="kl-ket"><input id="kl-ket" className="input" maxLength={120} placeholder={jenis === 'keluar' ? 'mis. Beli plastik, parkir, es batu' : 'mis. Tambah uang kembalian'} value={keterangan} onChange={(e) => { setKeterangan(e.target.value); setErr(''); }} /></Field>
        <Field label="Nominal" htmlFor="kl-nom"><InputUang id="kl-nom" value={nominal} onChange={(v) => { setNominal(v); setErr(''); }} /></Field>
        {pemilik && <Field label="Tanggal" htmlFor="kl-tgl"><input id="kl-tgl" type="date" className="input" value={tanggal} max={today} onChange={(e) => setTanggal(e.target.value)} /></Field>}
        {err && <p className="text-sm font-semibold text-danger" role="alert">{err}</p>}
        <button type="submit" className="btn-primary w-full min-h-14">{jenis === 'masuk' ? <ArrowDownLeft size={18} /> : <ArrowUpRight size={18} />}Simpan Kas {jenis === 'masuk' ? 'Masuk' : 'Keluar'}</button>
      </form>

      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div className="card p-3.5"><p className="text-xs text-muted">Total Kas Masuk Laci</p><p className="num text-xl font-extrabold text-brand-700 mt-0.5">+{rp(totalMasuk)}</p></div>
          <div className="card p-3.5"><p className="text-xs text-muted">Total Petty Cash Keluar</p><p className="num text-xl font-extrabold text-danger mt-0.5">-{rp(totalKeluar)}</p></div>
        </div>
        {list.length === 0 ? (
          <div className="card"><Kosong icon={Coins} judul="Belum ada catatan arus kas laci" teks="Catat pengeluaran kecil dari laci (plastik, parkir, es batu) atau tambahan kembalian di sini." /></div>
        ) : (
          <ul className="card divide-y divide-line">
            {list.map((k) => (
              <li key={k.id} className="flex items-center gap-3 px-4 py-3">
                <span className={cx('grid place-items-center size-10 rounded-xl shrink-0', k.jenis === 'masuk' ? 'bg-brand-50 text-brand-700' : 'bg-danger-50 text-danger')}>
                  {k.jenis === 'masuk' ? <ArrowDownLeft size={18} /> : <ArrowUpRight size={18} />}
                </span>
                <div className="flex-1 min-w-0">
                  <p className="font-semibold truncate">{k.keterangan}</p>
                  <p className="text-xs text-muted">{judulTanggal(k.tanggal, today)} · {k.kategori} · oleh {k.oleh === 'kasir' ? 'Kasir' : 'Pemilik'}</p>
                </div>
                <span className={cx('num font-bold', k.jenis === 'masuk' ? 'text-brand-700' : 'text-danger')}>{k.jenis === 'masuk' ? '+' : '-'}{rp(k.nominal)}</span>
                {pemilik && <button type="button" className="btn-icon text-danger hover:bg-danger-50" aria-label={`Hapus ${k.keterangan}`} onClick={() => hapus(k)}><Trash2 size={17} /></button>}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

/* =================== TUTUP KASIR =================== */
function TabTutupKasir({ today, pemilik, tanggalPilih }) {
  const { data, jalankan, toast } = useApp();
  const g = data.pengaturan;
  const shiftHari = useMemo(() => (data.shiftKas || []).find((s) => s.tanggal === (pemilik ? tanggalPilih : today)), [data.shiftKas, pemilik, tanggalPilih, today]);
  const [langkah, setLangkah] = useState(1);
  const [tanggal, setTanggal] = useState(pemilik ? tanggalPilih : today);
  const [modalAwal, setModalAwal] = useState(shiftHari?.modalAwal ?? g.modalAwalLaci ?? 0);
  const [uangFisik, setUangFisik] = useState(0);
  const [pecahan, setPecahan] = useState(false);
  const [hitung, setHitung] = useState({});
  const [catatan, setCatatan] = useState('');
  const [err, setErr] = useState('');
  const [hasil, setHasil] = useState(null);
  const fisik = pecahan ? totalPecahan(hitung) : uangFisik;
  const prediksi = hitungKas({ tanggal, modalAwal, uangFisik: fisik, transaksi: data.transaksi, opex: data.opex, kasLaci: data.kasLaci, kasbon: data.kasbon });
  const ada = data.tutupKas.find((t) => t.tanggal === tanggal);
  const terkunciKasir = !pemilik && ada;
  const shiftTgl = (data.shiftKas || []).find((s) => s.tanggal === tanggal);

  const bukaShiftCepat = async () => {
    const r = await jalankan({ type: 'shift.buka', tanggal, modalAwal, catatanBuka: 'Dibuka dari Tutup Shift' });
    if (r.ok) toast(`Shift ${formatTanggal(tanggal)} dibuka dengan modal laci ${rp(modalAwal)}.`);
  };

  const simpan = async () => {
    const r = await jalankan({ type: 'tutupKas.simpan', tanggal, modalAwal, uangFisik: fisik, catatan });
    if (!r.ok) return;
    if (pemilik) jalankan({ type: 'pengaturan.ubah', patch: { modalAwalLaci: modalAwal }, catat: false });
    setHasil(r.hasil); setLangkah(3);
    toast('Tutup kasir tersimpan.');
  };
  const lanjut = () => {
    if (!isDateKey(tanggal) || tanggal > today) { setErr('Pilih tanggal yang valid.'); return; }
    if (fisik <= 0) { setErr('Masukkan jumlah uang tunai yang Anda hitung di laci.'); return; }
    setErr('');
    if (pemilik) setLangkah(2); else simpan(); // Kasir: hitung buta, langsung kirim
  };
  const ulang = () => { setLangkah(1); setUangFisik(0); setHitung({}); setCatatan(''); setHasil(null); };
  const riwayat = [...data.tutupKas].sort((a, b) => b.tanggal.localeCompare(a.tanggal)).slice(0, 14);
  const rekap = hasil || prediksi;
  const ringkasToko = useMemo(() => ringkasTutupToko(data, rekap.tanggal), [data, rekap.tanggal]);
  const pesanOwner = useMemo(() => teksRekapKas(rekap, g, ringkasToko), [rekap, g, ringkasToko]);
  const kirimWA = () => {
    const n = g.noWaToko ? normalisasiNomor(g.noWaToko) : { ok: false };
    window.open(buatLinkWA(n.ok ? n.nomor : '', pesanOwner), '_blank', 'noopener,noreferrer');
  };
  const cetakRekapThermal = async () => {
    try {
      const bytes = buatRekapKasEscPos(rekap, g);
      const res = await cetakThermal(bytes, g);
      toast(res?.ok ? 'Rekap Tutup Kasir dikirim ke printer thermal.' : (res?.pesan || 'Gagal mencetak.'), { tipe: res?.ok ? 'sukses' : 'error' });
    } catch (e) {
      if (e?.name !== 'NotFoundError') toast(e?.message || 'Gagal cetak thermal.', { tipe: 'error' });
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,560px)_1fr] gap-5 items-start">
      <div className="card p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2 mb-3">
          <Langkah daftar={['Hitung uang', 'Cocokkan', 'Selesai']} aktif={langkah} />
          {shiftTgl ? (
            <span className={cx('text-xs font-bold rounded-full px-2.5 py-1 whitespace-nowrap', shiftTgl.status === 'buka' ? 'bg-brand-50 text-brand-700' : 'bg-soft text-muted')}>
              Shift {shiftTgl.status === 'buka' ? `Buka · ${formatWaktu(shiftTgl.waktuBuka)}` : 'Tutup'}
            </span>
          ) : (
            <button type="button" className="btn-outline min-h-9 px-2.5 text-xs" onClick={bukaShiftCepat}><KeyRound size={14} />Catat Buka Shift</button>
          )}
        </div>
        {terkunciKasir && langkah !== 3 ? (
          <div className="mt-6 text-center">
            <Lock size={36} className="mx-auto text-muted-lg" aria-hidden="true" />
            <p className="font-extrabold mt-2">Kasir hari ini sudah ditutup</p>
            <div className="mt-2 flex justify-center"><BadgeStatusKas status={ada.status} /></div>
            {ada.selisih !== 0 && <p className="num font-bold mt-1">{ada.selisih > 0 ? '+' : ''}{rp(ada.selisih)}</p>}
            <p className="text-sm text-muted mt-2">Hasil terkunci. Koreksi hanya oleh Pemilik dan tercatat di log.</p>
          </div>
        ) : langkah === 1 ? (
          <div className="mt-5 space-y-4">
            {pemilik ? (
              <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-3">
                <Field label="Tanggal" htmlFor="tk-tgl"><input id="tk-tgl" type="date" className="input" value={tanggal} max={today} onChange={(e) => setTanggal(e.target.value)} /></Field>
                <Field label="Modal awal laci" htmlFor="tk-modal" help="Uang kembalian saat buka (opsional)."><InputUang id="tk-modal" value={modalAwal} onChange={setModalAwal} /></Field>
              </div>
            ) : (
              <>
                <p className="text-sm text-muted">Tanggal: hari ini ({formatTanggal(today)}). Hitung uang tunai di laci tanpa melihat angka sistem.</p>
                <Field label="Modal awal laci (opsional)" htmlFor="tk-modal" help="Uang kembalian saat buka."><InputUang id="tk-modal" value={modalAwal} onChange={setModalAwal} /></Field>
              </>
            )}
            {pemilik && ada && <p className="text-sm rounded-xl bg-warn-50 text-warn-700 p-3 font-semibold">Tanggal ini sudah ditutup ({ada.status}). Menyimpan lagi menjadi koreksi Pemilik dan tercatat di log.</p>}
            <div>
              <div className="flex items-center justify-between mb-1.5"><span className="field-label mb-0" id="lbl-fisik">Uang tunai fisik</span>
                <button type="button" className="text-sm font-semibold text-brand-700 underline underline-offset-2 min-h-10" onClick={() => setPecahan((m) => !m)}>{pecahan ? 'Isi total saja' : 'Hitung pecahan'}</button></div>
              {pecahan ? (
                <div className="rounded-xl border border-line divide-y divide-line">
                  {PECAHAN.map((p) => { const n = toInt(hitung[p]); return (
                    <div key={p} className="flex items-center gap-2 px-3 py-1.5">
                      <span className="w-24 num font-semibold flex items-center gap-1.5">{p < 1000 && <Coins size={15} className="text-warn" aria-hidden="true" />}{p < 1000 ? `koin ${formatAngka(p)}` : formatAngka(p)}</span>
                      <div className="flex items-center rounded-xl border border-line-strong">
                        <button type="button" className="press grid place-items-center size-10 rounded-l-xl" aria-label={`Kurangi ${formatAngka(p)}`} onClick={() => setHitung((x) => ({ ...x, [p]: Math.max(0, n - 1) }))}><Minus size={16} /></button>
                        <input className="w-12 text-center num font-bold bg-transparent min-h-10" inputMode="numeric" aria-label={`Jumlah lembar ${formatAngka(p)}`} value={n || ''} onChange={(e) => setHitung((x) => ({ ...x, [p]: Math.min(9999, toInt(e.target.value)) }))} />
                        <button type="button" className="press grid place-items-center size-10 rounded-r-xl" aria-label={`Tambah ${formatAngka(p)}`} onClick={() => setHitung((x) => ({ ...x, [p]: n + 1 }))}><Plus size={16} /></button>
                      </div>
                      <span className="ml-auto num text-sm text-muted">{rp(p * n)}</span>
                    </div>); })}
                  <div className="flex justify-between px-3 py-2.5 bg-soft font-bold rounded-b-xl"><span>Total dihitung</span><span className="num">{rp(fisik)}</span></div>
                </div>
              ) : <InputUang id="tk-fisik" aria-labelledby="lbl-fisik" value={uangFisik} onChange={setUangFisik} />}
            </div>
            {!pemilik && <Field label="Catatan (opsional)" htmlFor="tk-cat"><input id="tk-cat" className="input" maxLength={200} value={catatan} onChange={(e) => setCatatan(e.target.value)} /></Field>}
            {err && <p className="text-sm font-semibold text-danger" role="alert">{err}</p>}
            <button type="button" className="btn-primary w-full min-h-14" onClick={lanjut}>{pemilik ? 'Lanjut Cocokkan' : 'Kirim Hasil Hitung'}</button>
            {!pemilik && <p className="field-help text-center">Setelah dikirim, hasil terkunci dan tidak bisa diulang.</p>}
          </div>
        ) : langkah === 2 ? (
          <div className="mt-5">
            <RincianKas k={prediksi} />
            <Field label="Catatan selisih (opsional)" htmlFor="tk-catatan" className="mt-3"><input id="tk-catatan" className="input" maxLength={200} placeholder="mis. kembalian kurang ke pembeli" value={catatan} onChange={(e) => setCatatan(e.target.value)} /></Field>
            <div className="flex gap-3 mt-5"><button type="button" className="btn-outline" onClick={() => setLangkah(1)}>Kembali</button><button type="button" className="btn-primary flex-1 min-h-14" onClick={simpan}>Tutup Kasir</button></div>
          </div>
        ) : (
          <div className="mt-5">
            <div className="text-center mb-4"><CircleCheck size={48} className="mx-auto text-brand anim-pop" aria-hidden="true" /><p className="font-extrabold text-lg mt-2">Kasir {formatTanggal(rekap.tanggal)} sudah ditutup</p></div>
            <RincianKas k={rekap} />
            <div className="mt-4 rounded-2xl border border-brand-100 bg-brand-50/70 p-4 space-y-2.5">
              <p className="text-sm font-extrabold text-brand-700 flex items-center gap-1.5"><MessageCircle size={17} />Laporan Tutup Toko Otomatis ke Owner</p>
              <dl className="grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-xl bg-white p-2.5"><dt className="text-muted">Total Omzet</dt><dd className="num font-extrabold text-sm">{rp(ringkasToko.omzet)}</dd></div>
                <div className="rounded-xl bg-white p-2.5"><dt className="text-muted">Tunai vs QRIS/Online</dt><dd className="num font-bold">{rp(ringkasToko.tunai)} / {rp(ringkasToko.qris + ringkasToko.online)}</dd></div>
              </dl>
              {ringkasToko.terlaris.length > 0 && (
                <p className="text-xs text-muted"><b>Terlaris:</b> {ringkasToko.terlaris.map((p, i) => `${i + 1}. ${p.nama} (${p.qty})`).join(' · ')}</p>
              )}
              <button type="button" className="btn-primary w-full min-h-12" onClick={kirimWA}><MessageCircle size={18} aria-hidden="true" />Kirim Laporan Tutup Toko ke Owner (WA)</button>
            </div>
            <div className="grid sm:grid-cols-2 gap-2.5 mt-3">
              <button type="button" className="btn-outline" onClick={cetakRekapThermal}><Bluetooth size={17} aria-hidden="true" />Cetak Rekap Thermal</button>
              <button type="button" className="btn-outline" onClick={ulang}>Selesai</button>
            </div>
          </div>
        )}
      </div>
      {pemilik && (
        <section>
          <h3 className="font-extrabold mb-2 px-1">Riwayat tutup kasir</h3>
          {riwayat.length === 0 ? <div className="card"><Kosong icon={Calculator} judul="Belum pernah tutup kasir" teks="Hitung uang laci di akhir hari untuk tahu ada selisih atau tidak." /></div> : (
            <ul className="card divide-y divide-line">
              {riwayat.map((t) => (
                <li key={t.tanggal} className="flex items-center gap-3 px-4 py-3">
                  <div className="flex-1 min-w-0"><p className="font-semibold">{judulTanggal(t.tanggal, today)} <span className="text-xs text-muted font-normal">oleh {t.oleh === 'kasir' ? 'Kasir' : 'Pemilik'}</span></p><p className="text-xs text-muted tabular-nums">Ekspektasi {rp(t.ekspektasi)} · Fisik {rp(t.uangFisik)}</p></div>
                  <div className="text-right"><BadgeStatusKas status={t.status} />{t.selisih !== 0 && <p className={cx('num text-sm font-semibold mt-0.5', t.selisih > 0 ? 'text-[#1D4ED8]' : 'text-danger')}>{t.selisih > 0 ? '+' : ''}{rp(t.selisih)}</p>}</div>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}

function RincianKas({ k }) {
  const warna = k.status === 'COCOK' ? ['bg-brand-50', 'text-brand-700'] : k.status === 'LEBIH' ? ['bg-[#EFF6FF]', 'text-[#1D4ED8]'] : ['bg-danger-50', 'text-danger'];
  return (
    <>
      <dl className="space-y-2 text-[15px]">
        <div className="flex justify-between"><dt className="text-muted">Modal awal laci</dt><dd className="num">{rp(k.modalAwal)}</dd></div>
        <div className="flex justify-between"><dt className="text-muted">+ Tunai offline ({k.jumlahTunai} trx)</dt><dd className="num">{rp(k.totalTunai)}</dd></div>
        {k.totalKasMasuk > 0 && <div className="flex justify-between text-brand-700"><dt>+ Kas masuk laci ({k.jumlahKasMasuk}x)</dt><dd className="num">+{rp(k.totalKasMasuk)}</dd></div>}
        {k.totalBayarPiutangTunai > 0 && <div className="flex justify-between text-brand-700"><dt>+ Pelunasan kasbon tunai ({k.jumlahBayarPiutangTunai}x)</dt><dd className="num">+{rp(k.totalBayarPiutangTunai)}</dd></div>}
        <div className="flex justify-between"><dt className="text-muted">- Opex tunai ({k.jumlahOpexTunai})</dt><dd className="num">-{rp(k.totalOpexTunai)}</dd></div>
        {k.totalKasKeluar > 0 && <div className="flex justify-between text-danger"><dt>- Petty cash laci ({k.jumlahKasKeluar}x)</dt><dd className="num">-{rp(k.totalKasKeluar)}</dd></div>}
        {k.totalBayarUtangTunai > 0 && <div className="flex justify-between text-danger"><dt>- Bayar utang supplier tunai ({k.jumlahBayarUtangTunai}x)</dt><dd className="num">-{rp(k.totalBayarUtangTunai)}</dd></div>}
        <div className="flex justify-between border-t border-line pt-2 font-bold"><dt>Ekspektasi kas tunai sistem</dt><dd className="num">{rp(k.ekspektasi)}</dd></div>
        <div className="flex justify-between font-bold"><dt>Uang tunai fisik</dt><dd className="num">{rp(k.uangFisik)}</dd></div>
      </dl>
      <div className={cx('mt-4 rounded-2xl p-4 flex items-center justify-between gap-3', warna[0])}>
        <div><p className="text-sm font-semibold text-muted">{k.status === 'KURANG' ? 'Selisih (kurang)' : 'Selisih'}</p><p className={cx('num text-3xl font-extrabold', warna[1])}>{k.selisih > 0 ? '+' : ''}{rp(k.selisih)}</p></div>
        <BadgeStatusKas status={k.status} />
      </div>
      <p className="text-sm text-muted mt-3">Tidak masuk laci: QRIS {rp(k.totalQris)} (ke rekening) dan online {rp(k.totalOnline)} (ke akun aplikasi, setelah potongan).</p>
    </>
  );
}
