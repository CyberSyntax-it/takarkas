import { useState } from 'react';
import { Download, Copy, Upload, ShieldCheck, LoaderCircle, TriangleAlert, FileCheck2, RotateCcw, Eraser } from 'lucide-react';
import { useApp } from '../state/store.jsx';
import { Modal, Field, salinTeks, unduh, Segmen, Konfirmasi, cx } from './ui.jsx';
import { buatFileBackup, bacaFileBackup, UKURAN_MAKS, GalatBackup } from '../lib/security/backupSchema.js';
import { buatDataDemo } from '../lib/seed.js';
import { formatTanggal } from '../lib/format.js';
import { todayKey } from '../lib/tanggal.js';

/**
 * Pilih file backup -> (kata sandi bila terenkripsi) -> validasi ketat ke area sementara -> ringkasan.
 * Data lama TIDAK disentuh sampai pengguna menekan tombol konfirmasi di luar komponen ini.
 */
export function PilihBackup({ onSiap }) {
  const [sumber, setSumber] = useState('file');
  const [teks, setTeks] = useState('');
  const [namaFile, setNamaFile] = useState('');
  const [sandi, setSandi] = useState('');
  const [perluSandi, setPerluSandi] = useState(false);
  const [err, setErr] = useState('');
  const [sibuk, setSibuk] = useState(false);

  const bacaFile = (f) => {
    setErr(''); setPerluSandi(false); setSandi('');
    if (!f) return;
    if (f.size > UKURAN_MAKS) { setErr('File terlalu besar (maks 5 MB).'); return; }
    const r = new FileReader();
    r.onload = () => { setTeks(String(r.result || '')); setNamaFile(f.name); };
    r.onerror = () => setErr('File tidak bisa dibaca. Coba pilih ulang.');
    r.readAsText(f);
  };
  const periksa = async (e) => {
    e.preventDefault();
    setErr('');
    if (!teks.trim()) { setErr('Pilih file backup atau tempel isinya dulu.'); return; }
    if (perluSandi && !sandi) { setErr('Masukkan kata sandi backup.'); return; }
    setSibuk(true);
    try {
      const h = await bacaFileBackup(teks, perluSandi ? sandi : null);
      if (h.perluSandi) { setPerluSandi(true); return; }
      onSiap(h);
    } catch (ex) {
      setErr(ex instanceof GalatBackup ? ex.message : 'File tidak valid. Pastikan ini file backup TakarKas.');
    } finally { setSibuk(false); }
  };
  return (
    <form onSubmit={periksa} className="space-y-4" noValidate>
      <Segmen value={sumber} onChange={(v) => { setSumber(v); setPerluSandi(false); }} label="Sumber backup" className="w-full" opsi={[{ value: 'file', label: 'Pilih file' }, { value: 'tempel', label: 'Tempel teks' }]} />
      {sumber === 'file' ? (
        <div>
          <input type="file" accept=".json,application/json" className="sr-only" id="file-backup" onChange={(e) => bacaFile(e.target.files?.[0])} />
          <label htmlFor="file-backup" className="btn-outline w-full cursor-pointer"><Upload size={18} aria-hidden="true" />{namaFile || 'Pilih file backup (.json)'}</label>
        </div>
      ) : (
        <Field label="Isi backup" htmlFor="teks-backup" help="Tempel teks backup yang sebelumnya disalin.">
          <textarea id="teks-backup" className="input min-h-28 py-2 font-mono text-xs" value={teks} onChange={(e) => { setTeks(e.target.value); setPerluSandi(false); }} spellCheck={false} />
        </Field>
      )}
      {perluSandi && (
        <Field label="Kata sandi backup" htmlFor="sandi-pulih" help="Kata sandi yang dibuat saat backup diunduh.">
          <input id="sandi-pulih" type="password" className="input" autoComplete="off" value={sandi} onChange={(e) => setSandi(e.target.value)} autoFocus />
        </Field>
      )}
      {err && <p className="text-sm font-semibold text-danger" role="alert">{err}</p>}
      <button type="submit" className="btn-primary w-full" disabled={sibuk}>{sibuk ? <><LoaderCircle className="animate-spin" size={18} aria-hidden="true" />Memeriksa…</> : 'Periksa Backup'}</button>
    </form>
  );
}

/** Ringkasan isi backup yang sudah lolos validasi. */
export function RingkasanBackup({ h }) {
  return (
    <div className="rounded-xl border border-brand-100 bg-brand-50 p-4 text-sm">
      <p className="font-bold flex items-center gap-2"><FileCheck2 size={18} className="text-brand-700" aria-hidden="true" />Backup valid: {h.ringkasan.toko}</p>
      <ul className="mt-2 space-y-0.5 text-ink">
        <li>{h.ringkasan.produk} produk · {h.ringkasan.transaksi} transaksi · {h.ringkasan.opex} pengeluaran{h.ringkasan.kasbon ? ` · ${h.ringkasan.kasbon} kasbon` : ''}</li>
        <li>Rentang transaksi: {h.ringkasan.dari ? `${formatTanggal(h.ringkasan.dari)} – ${formatTanggal(h.ringkasan.sampai)}` : 'belum ada'}</li>
        {h.dibuat && <li>Dibuat: {formatTanggal(h.dibuat.slice(0, 10))}</li>}
      </ul>
    </div>
  );
}

/** Modal Backup & Pulihkan (hanya Pemilik; unduh & pulihkan butuh PIN Pemilik). */
export function BackupModal({ open, onClose }) {
  const { data, jalankan, izinkan, toast, catatLog } = useApp();
  const [tab, setTab] = useState('unduh');
  const [enkripsi, setEnkripsi] = useState(true);
  const [sandi, setSandi] = useState('');
  const [ulang, setUlang] = useState('');
  const [paham, setPaham] = useState(false);
  const [err, setErr] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const [isi, setIsi] = useState('');
  const [staged, setStaged] = useState(null);
  const [tanya, setTanya] = useState(null);

  const buat = async () => {
    setErr('');
    if (enkripsi) {
      if (sandi.length < 8) { setErr('Kata sandi backup minimal 8 karakter.'); return; }
      if (sandi !== ulang) { setErr('Ulangan kata sandi tidak sama.'); return; }
    } else if (!paham) { setErr('Centang pernyataan bahwa Anda memahami risikonya.'); return; }
    if (!(await izinkan('backup.unduh', 'Unduh backup data toko'))) return;
    setSibuk(true);
    try {
      const f = await buatFileBackup(data, enkripsi ? sandi : null);
      setIsi(f);
      const ok = unduh(`TakarKas_Backup_${todayKey()}.json`, f, 'application/json');
      catatLog([{ aksi: 'Backup dibuat', detail: enkripsi ? 'Terenkripsi kata sandi' : 'TANPA enkripsi' }]);
      toast(ok ? 'File backup diunduh. Simpan di tempat aman.' : 'Unduhan diblokir di sini. Pakai tombol Salin.', { tipe: ok ? 'sukses' : 'peringatan' });
      setSandi(''); setUlang('');
    } finally { setSibuk(false); }
  };
  const pulihkan = async () => {
    const lama = data;
    const r = await jalankan({ type: 'data.pulihkan', data: staged.data });
    if (!r.ok) return;
    setStaged(null); onClose();
    toast('Data dipulihkan dari backup.', { aksi: { label: 'Urungkan', fn: () => jalankan({ type: 'data.urungkan', snapshot: lama }) } });
  };
  const resetData = async (jenis) => {
    setTanya(null);
    const lama = data;
    const r = jenis === 'demo' ? await jalankan({ type: 'data.demo', demo: buatDataDemo(data.pengaturan.namaToko) }) : await jalankan({ type: 'data.mulaiNol' });
    if (!r.ok) return;
    onClose();
    toast(jenis === 'demo' ? 'Data demo dimuat.' : 'Semua data dihapus. Mulai tambahkan menu Anda.', { aksi: { label: 'Urungkan', fn: () => jalankan({ type: 'data.urungkan', snapshot: lama }) } });
  };

  return (
    <Modal open={open} onClose={() => { onClose(); setStaged(null); setErr(''); }} title="Backup & Pulihkan" subtitle="Simpan salinan data agar aman bila HP hilang atau rusak" size="md">
      <Segmen value={tab} onChange={(v) => { setTab(v); setErr(''); }} label="Pilih" className="w-full mb-4" opsi={[{ value: 'unduh', label: 'Unduh Backup' }, { value: 'pulih', label: 'Pulihkan' }, { value: 'data', label: 'Reset' }]} />
      {tab === 'unduh' && (
        <div className="space-y-4">
          <fieldset className="space-y-2">
            <legend className="field-label">Jenis file</legend>
            <label className={cx('flex gap-3 rounded-xl border p-3 cursor-pointer', enkripsi ? 'border-brand bg-brand-50' : 'border-line')}>
              <input type="radio" name="jenis" className="mt-1 size-5 accent-[#0369A1]" checked={enkripsi} onChange={() => setEnkripsi(true)} />
              <span><b className="flex items-center gap-1.5"><ShieldCheck size={16} className="text-brand-700" aria-hidden="true" />Terenkripsi (disarankan)</b><span className="text-sm text-muted">Hanya bisa dibuka dengan kata sandi backup.</span></span>
            </label>
            <label className={cx('flex gap-3 rounded-xl border p-3 cursor-pointer', !enkripsi ? 'border-warn bg-warn-50' : 'border-line')}>
              <input type="radio" name="jenis" className="mt-1 size-5 accent-[#B45309]" checked={!enkripsi} onChange={() => setEnkripsi(false)} />
              <span><b>Tanpa enkripsi</b><span className="block text-sm text-muted">Siapa pun yang memegang file bisa membaca data keuangan Anda.</span></span>
            </label>
          </fieldset>
          {enkripsi ? (
            <div className="grid sm:grid-cols-2 gap-3">
              <Field label="Kata sandi backup" htmlFor="b-sandi" help="Minimal 8 karakter. Jangan sampai lupa."><input id="b-sandi" type="password" className="input" autoComplete="new-password" value={sandi} onChange={(e) => setSandi(e.target.value)} /></Field>
              <Field label="Ulangi kata sandi" htmlFor="b-ulang"><input id="b-ulang" type="password" className="input" autoComplete="new-password" value={ulang} onChange={(e) => setUlang(e.target.value)} /></Field>
            </div>
          ) : (
            <label className="flex gap-3 items-start rounded-xl bg-warn-50 border border-warn-100 p-3 text-sm text-warn-700 font-semibold cursor-pointer">
              <input type="checkbox" className="mt-0.5 size-5 accent-[#B45309]" checked={paham} onChange={(e) => setPaham(e.target.checked)} />
              <span><TriangleAlert size={16} className="inline -mt-0.5 mr-1" aria-hidden="true" />Saya mengerti file ini berisi data keuangan yang terbuka.</span>
            </label>
          )}
          {err && <p className="text-sm font-semibold text-danger" role="alert">{err}</p>}
          <button type="button" className="btn-primary w-full" disabled={sibuk} onClick={buat}>{sibuk ? 'Menyiapkan…' : <><Download size={18} aria-hidden="true" />Unduh Backup (.json)</>}</button>
          {isi && <button type="button" className="btn-outline w-full" onClick={async () => toast((await salinTeks(isi)) ? 'Teks backup disalin.' : 'Gagal menyalin.', { tipe: 'info' })}><Copy size={18} aria-hidden="true" />Salin teks backup terakhir</button>}
        </div>
      )}
      {tab === 'pulih' && (staged ? (
        <div className="space-y-4">
          <RingkasanBackup h={staged} />
          <p className="text-sm">Data sekarang akan diganti seluruhnya. Anda masih bisa menekan <b>Urungkan</b> setelahnya. PIN dan kode pemulihan tetap sama.</p>
          <div className="flex gap-3"><button type="button" className="btn-outline flex-1" onClick={() => setStaged(null)}>Batal</button><button type="button" className="btn-danger flex-1" onClick={pulihkan}>Ganti Data dengan Backup</button></div>
        </div>
      ) : <PilihBackup onSiap={setStaged} />)}
      {tab === 'data' && (
        <div className="space-y-3">
          <button type="button" className="card press w-full p-4 text-left flex gap-3 hover:border-line-strong" onClick={() => setTanya('demo')}>
            <RotateCcw className="text-brand-700 shrink-0" aria-hidden="true" /><span><b className="block">Reset ke Data Demo</b><span className="text-sm text-muted">Ganti semua data dengan 6 menu & transaksi contoh.</span></span>
          </button>
          <button type="button" className="card press w-full p-4 text-left flex gap-3 hover:border-line-strong" onClick={() => setTanya('nol')}>
            <Eraser className="text-danger shrink-0" aria-hidden="true" /><span><b className="block">Mulai dari Nol</b><span className="text-sm text-muted">Hapus semua menu, transaksi, pesanan, pengeluaran, dan rekap.</span></span>
          </button>
        </div>
      )}
      <Konfirmasi open={tanya === 'demo'} onClose={() => setTanya(null)} judul="Reset ke data demo?" pesan="Semua data sekarang diganti data contoh. Bisa diurungkan sesaat setelahnya." labelYa="Muat Data Demo" bahaya={false} onYa={() => resetData('demo')} />
      <Konfirmasi open={tanya === 'nol'} onClose={() => setTanya(null)} judul="Mulai dari nol?" pesan="Semua menu, transaksi, pesanan, pengeluaran, dan rekap tutup kasir dihapus. PIN dan pengaturan toko tetap." labelYa="Hapus Semua Data" onYa={() => resetData('nol')} />
    </Modal>
  );
}
