import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Lock, ShieldCheck, KeyRound, DatabaseBackup, TriangleAlert, LoaderCircle, Copy, Printer, Store, Sparkles, PackageOpen, User } from 'lucide-react';
import { useApp } from '../state/store.jsx';
import { Logo, Numpad, Modal, cx, Field, salinTeks } from '../components/ui.jsx';
import { PilihBackup, RingkasanBackup } from '../components/Backup.jsx';
import { cekKekuatanPin, sisaJeda, sisaPercobaan } from '../lib/security/auth.js';
import { formatKode, normalisasiKode } from '../lib/security/crypto.js';
import { bacaTebak } from '../lib/storage.js';

/**
 * Masukan PIN dengan numpad layar + keyboard fisik. Titik indikator, tanpa menampilkan angka.
 * Kirim otomatis saat panjang maks; untuk PIN lebih pendek tersedia tombol kirim di numpad.
 */
export function MasukanPin({ min = 6, max = 6, onKirim, disabled, pesan, salah, label, labelKirim = 'Masuk' }) {
  const [pin, setPin] = useState('');
  const ref = useRef('');
  const set = (v) => { ref.current = v; setPin(v); };
  const kirim = () => { const v = ref.current; if (v.length < min) return; onKirim(v, () => set('')); };
  const tambah = (d) => {
    if (disabled || ref.current.length >= max) return;
    const v = ref.current + d; set(v);
    if (v.length === max) setTimeout(kirim, 60);
  };
  const hapus = () => set(ref.current.slice(0, -1));
  const tombol = useRef(null);
  tombol.current = (e) => {
    if (e.target.closest?.('input,textarea,[role=dialog]')) return;
    if (/^\d$/.test(e.key)) tambah(e.key);
    else if (e.key === 'Backspace') hapus();
    else if (e.key === 'Enter') kirim();
  };
  useEffect(() => {
    const k = (e) => tombol.current(e);
    const p = (e) => {
      if (disabled || e.target.closest?.('input,textarea,[role=dialog]')) return;
      const digits = (e.clipboardData?.getData('text') || '').replace(/\D/g, '').slice(0, max);
      if (!digits) return;
      e.preventDefault();
      set(digits);
      if (digits.length >= min) setTimeout(kirim, 60);
    };
    window.addEventListener('keydown', k);
    window.addEventListener('paste', p);
    return () => { window.removeEventListener('keydown', k); window.removeEventListener('paste', p); };
  }, [disabled, max, min]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div>
      <p className="text-center font-bold text-ink" id="label-pin">{label}</p>
      <input type="password" inputMode="numeric" autoComplete="current-password" className="sr-only" aria-labelledby="label-pin" value={pin} readOnly tabIndex={-1} />
      <div className={cx('flex justify-center gap-2.5 my-4', salah && 'anim-shake')} aria-hidden="true">
        {Array.from({ length: max }, (_, i) => (
          <span key={i} className={cx('size-10 rounded-lg border-2 grid place-items-center transition-colors duration-150',
            i < pin.length ? 'bg-brand-700 border-brand-700 text-white' : i < min ? 'border-line-strong bg-soft/60' : 'border-dashed border-line-strong bg-card')}>
            {i < pin.length && <span className="size-2.5 rounded-full bg-white" />}
          </span>
        ))}
      </div>
      <p className={cx('min-h-5 text-center text-sm font-semibold mb-2.5', salah ? 'text-danger' : 'text-muted')} role="status" aria-live="polite">{pesan}</p>
      <Numpad onDigit={tambah} onHapus={hapus} disabled={disabled} kiriBawah={min < max ? kirim : undefined} labelKiri={labelKirim} />
    </div>
  );
}

function Rangka({ children, split = false }) {
  if (!split) {
    return (
      <main className="h-dvh-safe overflow-y-auto bg-gradient-to-b from-[#EBF6FF] via-[#F2F8FD] to-[#E0F2FE] relative">
        <svg className="pointer-events-none fixed inset-x-0 bottom-0 w-full h-36 opacity-55" viewBox="0 0 1440 160" preserveAspectRatio="none" aria-hidden="true">
          <path fill="#BAE6FD" d="M0,96L60,101.3C120,107,240,117,360,112C480,107,600,85,720,80C840,75,960,85,1080,96C1200,107,1320,117,1380,122.7L1440,128L1440,160L0,160Z" />
          <path fill="#7DD3FC" fillOpacity="0.45" d="M0,128L80,117.3C160,107,320,85,480,90.7C640,96,800,128,960,133.3C1120,139,1280,117,1360,106.7L1440,96L1440,160L0,160Z" />
        </svg>
        <div className="relative z-10 min-h-full flex flex-col items-center justify-center px-5 py-8 pt-safe pb-safe">
          <div className="w-full max-w-sm">{children}</div>
        </div>
      </main>
    );
  }
  return (
    <main className="h-dvh-safe overflow-y-auto lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.08fr)] bg-bg">
      <section className="hidden lg:flex flex-col justify-between hero-samudra p-12 relative">
        <div className="relative z-10 space-y-8 max-w-lg">
          <div className="flex items-center gap-4">
            <img
              src="./icons/takarkas-logo.png"
              width={76}
              height={76}
              alt="Logo TakarKas: gelas takar, gelombang samudra, dan koin emas"
              decoding="sync"
              className="size-[76px] rounded-[20px] ring-2 ring-white/25 shadow-lg shrink-0"
            />
            <div>
              <p className="text-3xl font-extrabold tracking-tight text-white">Takar<span className="text-[#7DD3FC]">Kas</span></p>
              <p className="text-sm font-semibold text-[#E0F2FE] mt-0.5">Kasir, Kalkulator HPP & Pembukuan UMKM</p>
            </div>
          </div>
          <div className="space-y-3">
            <h2 className="text-4xl font-extrabold leading-[1.12] tracking-tight text-white">Takar modal dengan presisi, jaga arus kas tetap tenang.</h2>
            <p className="text-[15px] text-[#E0F2FE] leading-relaxed">Data usaha terenkripsi AES-256 langsung di perangkat Anda. Pisahkan akses Owner dan Kasir dengan PIN cepat tanpa perlu login email.</p>
          </div>
          <ul className="space-y-3 pt-1 border-t border-white/15">
            {[
              [ShieldCheck, 'Brankas AES-256 & Log Audit Hash-Chain', 'Setiap pembatalan struk, ganti shift, dan perubahan harga tercatat otomatis bersama nama akun.'],
              [User, 'Multi-Kasir & Ganti Shift Satu Langkah', 'Kelola akun Kasir Pagi dan Kasir Sore dengan nama yang dapat diubah langsung dari Home.'],
              [Sparkles, 'Pembukuan Otomatis, Kantong Dana & Pajak 0,5%', 'Catat kas laci, target BEP harian, Buku Kasbon WA, dan Kartu Stamp Digital dalam satu aplikasi.'],
            ].map(([I, j, t]) => (
              <li key={j} className="flex items-start gap-3.5 pt-2">
                <I size={20} className="text-[#7DD3FC] shrink-0 mt-0.5" aria-hidden="true" />
                <div><p className="text-sm font-bold text-white">{j}</p><p className="text-xs text-[#E0F2FE] mt-0.5 leading-relaxed">{t}</p></div>
              </li>
            ))}
          </ul>
        </div>
        <p className="relative z-10 text-xs text-[#E0F2FE] flex items-center gap-1.5"><Lock size={14} aria-hidden="true" />Offline-First · Enkripsi AES-256 lokal · Kunci otomatis lintas-tab</p>
      </section>

      <section className="relative min-h-full overflow-y-auto flex flex-col items-center px-5 py-6 pt-safe pb-safe bg-bg">
        <div className="w-full max-w-md my-auto">{children}</div>
      </section>
    </main>
  );
}

/* ================= WIZARD PERTAMA KALI ================= */
export function Setup() {
  const { buatToko, adaDataAwal } = useApp();
  const [langkah, setLangkah] = useState(1);
  const [nama, setNama] = useState('');
  const [namaKasir, setNamaKasir] = useState('Kasir Pagi');
  const [mode, setMode] = useState('nol');
  const [pin1, setPin1] = useState('');
  const [pinPemilik, setPinPemilik] = useState('');
  const [pesan, setPesan] = useState('');
  const [salah, setSalah] = useState(false);
  const [sibuk, setSibuk] = useState(false);
  const [errSimpan, setErrSimpan] = useState('');
  const [hasil, setHasil] = useState(null); // {kode, masuk}
  const [simpan, setSimpan] = useState(false);
  const [lanjutMasuk, setLanjutMasuk] = useState(false);

  const gagal = (msg, reset) => { setPesan(msg); setSalah(true); setTimeout(() => setSalah(false), 400); reset(); };
  const selesai = async (pinKasir) => {
    setSibuk(true); setErrSimpan('');
    try {
      setHasil(await buatToko({ namaToko: nama.trim() || 'Toko Saya', pinPemilik, pinKasir, namaKasir: namaKasir.trim() || 'Kasir Pagi', demo: mode === 'demo' }));
      setLangkah(5);
    } catch (e) {
      setErrSimpan(e.message === 'PENUH' ? 'Penyimpanan perangkat penuh. Hapus data browser lain lalu coba lagi.' : e.message === 'KONTEKS_TIDAK_AMAN' ? 'Buka TakarKas lewat alamat https:// agar enkripsi bisa berjalan.' : 'Gagal menyimpan. Pastikan browser tidak dalam mode penyamaran, lalu coba lagi.');
    } finally { setSibuk(false); }
  };

  return (
    <Rangka>
      <div className="flex justify-center mb-6"><Logo size={44} /></div>
      {sibuk ? (
        <div className="card p-8 text-center" role="status">
          <LoaderCircle className="mx-auto animate-spin text-brand" size={36} aria-hidden="true" />
          <p className="font-bold mt-4">Menyiapkan brankas terenkripsi…</p>
          <p className="text-sm text-muted mt-1">Bisa beberapa detik di HP lama.</p>
        </div>
      ) : langkah === 1 ? (
        <form className="card p-5" onSubmit={(e) => { e.preventDefault(); setLangkah(2); }}>
          <h1 className="text-xl font-extrabold">Selamat datang</h1>
          <p className="text-muted text-sm mt-1 mb-5">Kasir & hitung untung untuk warung Anda. Semua data terenkripsi di perangkat ini.</p>
          <Field label="Nama toko" htmlFor="nama-toko">
            <input id="nama-toko" className="input" value={nama} maxLength={60} autoFocus placeholder="mis. Kedai Kopi Lereng" onChange={(e) => setNama(e.target.value)} />
          </Field>
          {adaDataAwal ? (
            <p className="mt-4 rounded-xl bg-brand-50 border border-brand-100 p-3 text-sm">Data dari backup sudah siap. Buat PIN baru untuk menguncinya.</p>
          ) : (
            <fieldset className="mt-4 space-y-2">
              <legend className="field-label">Mulai dengan</legend>
              {[['nol', PackageOpen, 'Menu kosong', 'Tambahkan menu Anda sendiri.'], ['demo', Sparkles, 'Data contoh', '6 menu kedai kopi dan transaksi seminggu, untuk mencoba dulu.']].map(([v, I, j, t]) => (
                <label key={v} className={cx('flex gap-3 rounded-xl border p-3 cursor-pointer', mode === v ? 'border-brand bg-brand-50' : 'border-line')}>
                  <input type="radio" name="mode" className="mt-1 size-5 accent-[#0369A1]" checked={mode === v} onChange={() => setMode(v)} />
                  <span><b className="flex items-center gap-1.5"><I size={16} aria-hidden="true" />{j}</b><span className="text-sm text-muted">{t}</span></span>
                </label>
              ))}
            </fieldset>
          )}
          <button type="submit" className="btn-primary w-full mt-5 min-h-14">Lanjut Buat PIN</button>
        </form>
      ) : langkah === 2 ? (
        <div className="card p-5">
          <p className="flex items-center gap-2 text-brand-700 font-bold text-sm mb-1"><ShieldCheck size={18} aria-hidden="true" />Langkah 1 dari 3 · PIN Pemilik</p>
          <p className="text-sm text-muted mb-2">6 angka untuk membuka semua menu. Jangan berikan ke kasir.</p>
          <MasukanPin key={pin1 ? 'ulang' : 'baru'} label={pin1 ? 'Ulangi PIN yang sama' : 'Buat PIN Pemilik'} pesan={pesan} salah={salah}
            onKirim={(v, reset) => {
              if (!pin1) {
                const c = cekKekuatanPin(v);
                if (!c.ok) return gagal(c.pesan, reset);
                setPin1(v); setPesan(''); return undefined;
              }
              if (v !== pin1) { setPin1(''); return gagal('PIN tidak sama. Silakan buat ulang.', reset); }
              setPinPemilik(v); setPin1(''); setPesan(''); setLangkah(3); return undefined;
            }} />
        </div>
      ) : langkah === 3 ? (
        <div className="card p-5">
          <p className="flex items-center gap-2 font-bold text-sm mb-1"><KeyRound size={18} aria-hidden="true" />Langkah 2 dari 3 · PIN Kasir (opsional)</p>
          <p className="text-sm text-muted mb-4">Kasir hanya bisa membuka Kasir dan Riwayat hari ini, tanpa melihat modal dan untung.</p>
          {errSimpan && <p className="text-danger text-sm font-semibold mb-3" role="alert">{errSimpan}</p>}
          <div className="flex flex-col gap-3">
            <button type="button" className="btn-primary min-h-14" onClick={() => setLangkah(4)}>Buat PIN Kasir</button>
            <button type="button" className="btn-outline" onClick={() => selesai(null)}>Lewati, saya bekerja sendiri</button>
          </div>
        </div>
      ) : langkah === 4 ? (
        <div className="card p-5">
          <p className="flex items-center gap-2 font-bold text-sm mb-2"><KeyRound size={18} aria-hidden="true" />Akun Kasir Pertama (PIN 4–6 angka)</p>
          {!pin1 && (
            <Field label="Nama akun kasir" htmlFor="setup-nama-kasir" className="mb-3">
              <input id="setup-nama-kasir" className="input" maxLength={40} placeholder="mis. Kasir Pagi / Budi" value={namaKasir} onChange={(e) => setNamaKasir(e.target.value)} />
            </Field>
          )}
          <MasukanPin key={pin1 ? 'ulang' : 'baru'} min={4} max={6} labelKirim="Lanjut" label={pin1 ? `Ulangi PIN ${namaKasir || 'Kasir'}` : `Buat PIN ${namaKasir || 'Kasir'}`} pesan={pesan || 'PIN 4 atau 5 angka: ketuk Lanjut. Kasir lain bisa ditambah di Pengaturan.'} salah={salah}
            onKirim={(v, reset) => {
              if (!pin1) {
                const c = cekKekuatanPin(v, { min: 4, max: 6 });
                if (!c.ok) return gagal(c.pesan, reset);
                if (v === pinPemilik) return gagal('PIN Kasir harus berbeda dari PIN Pemilik.', reset);
                setPin1(v); setPesan(''); return undefined;
              }
              if (v !== pin1) { setPin1(''); return gagal('PIN tidak sama. Silakan buat ulang.', reset); }
              selesai(v); return undefined;
            }} />
          <button type="button" className="btn-ghost w-full mt-3" onClick={() => { setLangkah(3); setPin1(''); setPesan(''); }}>Batal</button>
        </div>
      ) : (
        <div className="card p-5">
          <p className="flex items-center gap-2 font-bold text-sm mb-1 text-brand-700"><ShieldCheck size={18} aria-hidden="true" />Langkah 3 dari 3 · Kode Pemulihan</p>
          <p className="text-sm text-muted">Kode ini membuka data bila PIN Pemilik lupa. <b className="text-ink">Hanya ditampilkan sekali.</b> Tulis di kertas atau simpan di tempat aman. Tanpa PIN dan tanpa kode ini, data hanya bisa kembali dari file backup.</p>
          <p className="my-4 rounded-xl bg-soft border border-line p-4 text-center font-mono text-xl font-bold tracking-wider break-all select-all" aria-label="Kode pemulihan">{formatKode(hasil.kode)}</p>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" className="btn-outline" onClick={async () => setSimpan((await salinTeks(formatKode(hasil.kode))) || simpan)}><Copy size={17} aria-hidden="true" />Salin</button>
            <button type="button" className="btn-outline" onClick={() => { try { window.print(); } catch { /* */ } }}><Printer size={17} aria-hidden="true" />Cetak</button>
          </div>
          {createPortal(<div className="laporan-cetak"><p>Kode Pemulihan TakarKas: {nama || 'Toko Saya'}</p><p style={{ fontSize: 22, fontFamily: 'monospace' }}>{formatKode(hasil.kode)}</p></div>, document.body)}
          <label className="mt-4 flex items-start gap-3 cursor-pointer min-h-11">
            <input type="checkbox" className="mt-1 size-5 accent-[#0369A1]" checked={lanjutMasuk} onChange={(e) => setLanjutMasuk(e.target.checked)} />
            <span className="font-semibold">Saya sudah menyimpannya</span>
          </label>
          <button type="button" className="btn-primary w-full mt-3 min-h-14" disabled={!lanjutMasuk} onClick={() => hasil.masuk()}>Masuk ke TakarKas</button>
        </div>
      )}
      <p className="text-xs text-muted text-center mt-5 flex items-center justify-center gap-1.5"><Lock size={13} aria-hidden="true" />Data dienkripsi dan tidak dikirim keluar perangkat.</p>
    </Rangka>
  );
}

/* ================= LAYAR KUNCI (PILIH PROFIL + PIN) ================= */
export function LayarKunci() {
  const { bukaKunci, tampilan, daftarProfil } = useApp();
  const [pilihId, setPilihId] = useState(null); // null = deteksi otomatis dari PIN
  const [pesan, setPesan] = useState('');
  const [salah, setSalah] = useState(false);
  const [sibuk, setSibuk] = useState(false);
  const [lambat, setLambat] = useState(false);
  const [jeda, setJeda] = useState(() => sisaJeda(bacaTebak(), Date.now()));
  const [lupa, setLupa] = useState(false);
  const profilAktif = daftarProfil.find((p) => p.id === pilihId) || null;

  useEffect(() => {
    if (jeda <= 0) return undefined;
    const t = setInterval(() => { const s = sisaJeda(bacaTebak(), Date.now()); setJeda(s); if (!s) setPesan(''); }, 1000);
    return () => clearInterval(t);
  }, [jeda]);
  const coba = async (pin, reset) => {
    setSibuk(true);
    const t = setTimeout(() => setLambat(true), 300);
    const r = await bukaKunci(pin, pilihId);
    clearTimeout(t); setLambat(false); setSibuk(false);
    if (r.ok || r.rusak) return;
    reset();
    setSalah(true); setTimeout(() => setSalah(false), 400);
    try { navigator.vibrate?.([30, 40, 30]); } catch { /* */ }
    setJeda(r.jeda || 0);
    setPesan(r.jeda ? 'PIN salah. Terlalu banyak percobaan.' : `PIN salah${profilAktif ? ` untuk ${profilAktif.nama}` : ''}. Sisa ${sisaPercobaan(bacaTebak())} percobaan.`);
  };
  return (
    <Rangka split>
      <div className="flex flex-col items-center mb-4">
        <img
          src="./icons/takarkas-logo.png"
          width={68}
          height={68}
          alt="Logo TakarKas"
          decoding="sync"
          className="size-[68px] rounded-[17px] shadow-[var(--shadow-ocean)] mb-2.5"
        />
        <h1 className="text-2xl font-extrabold text-center text-ink tracking-tight">{tampilan.namaToko || 'TakarKas'}</h1>
        <p className="text-sm text-muted mt-1 text-center flex items-center gap-1.5"><Lock size={14} aria-hidden="true" />Brankas terkunci. Pilih profil lalu masukkan PIN.</p>
      </div>

      {daftarProfil.length > 1 && (
        <div className="grid grid-cols-3 gap-2.5 mb-4" role="radiogroup" aria-label="Pilih profil login">
          {daftarProfil.map((p) => {
            const aktif = pilihId === p.id;
            const isOwner = p.peran === 'pemilik';
            return (
              <button key={p.id} type="button" role="radio" aria-checked={aktif} onClick={() => { setPilihId(aktif ? null : p.id); setPesan(''); }}
                className={cx('press flex flex-col items-center gap-1.5 rounded-xl border p-3 min-h-[88px] text-center transition-colors',
                  aktif ? 'bg-brand-50 border-brand-700 ring-2 ring-brand-700/20' : 'bg-card border-line-strong hover:border-brand-700')}>
                <span className={cx('grid place-items-center size-10 rounded-full text-xs font-extrabold text-white',
                  isOwner ? 'bg-[#072A4D]' : aktif ? 'bg-brand-700' : 'bg-lagoon-700')}>
                  {isOwner ? <ShieldCheck size={18} aria-hidden="true" /> : p.nama.trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase()}
                </span>
                <span className="text-xs font-extrabold text-ink truncate w-full">{p.nama}</span>
                <span className={cx('text-[11px] font-bold', aktif ? 'text-brand-700' : 'text-muted')}>{isOwner ? 'Pemilik' : 'Kasir'}</span>
              </button>
            );
          })}
        </div>
      )}

      <div className="card p-5 sm:p-6">
        <MasukanPin min={profilAktif?.peran === 'pemilik' ? 6 : 4} max={6}
          label={jeda > 0 ? `Coba lagi dalam ${jeda >= 60 ? `${Math.ceil(jeda / 60)} menit` : `${jeda} detik`}` : profilAktif ? `PIN untuk ${profilAktif.nama}` : 'Masukkan PIN'}
          pesan={lambat ? 'Memeriksa PIN…' : pesan} salah={salah} disabled={sibuk || jeda > 0} onKirim={coba} />
      </div>
      <button type="button" className="btn-ghost w-full mt-3 text-muted text-sm" onClick={() => setLupa(true)}>Lupa PIN?</button>
      {lupa && <LupaPin onClose={() => setLupa(false)} />}
    </Rangka>
  );
}

function LupaPin({ onClose }) {
  const { bukaDenganKode, resetPerangkat, mulaiDariBackup } = useApp();
  const [mode, setMode] = useState(null);
  const [kode, setKode] = useState('');
  const [err, setErr] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const [ketik, setKetik] = useState('');
  const [staged, setStaged] = useState(null);
  const pakaiKode = async (e) => {
    e.preventDefault();
    if (normalisasiKode(kode).length !== 20) { setErr('Kode pemulihan terdiri dari 20 huruf/angka.'); return; }
    setSibuk(true);
    const r = await bukaDenganKode(kode);
    setSibuk(false);
    if (!r.ok) setErr(r.jeda ? `Kode salah. Terlalu banyak percobaan, tunggu ${r.jeda} detik.` : 'Kode salah.');
  };
  return (
    <Modal open onClose={onClose} title="Lupa PIN" size="md">
      {!mode && (
        <div className="space-y-3">
          <p className="text-sm text-muted">Data terkunci dengan PIN. Pilih cara membukanya:</p>
          {[['kode', KeyRound, 'text-brand-700', 'Pakai Kode Pemulihan', 'Kode 20 huruf yang ditampilkan saat toko dibuat.'],
            ['backup', DatabaseBackup, 'text-ink', 'Pulihkan dari file backup', 'Data perangkat ini diganti isi backup, lalu buat PIN baru.'],
            ['reset', TriangleAlert, 'text-danger', 'Mulai dari awal', 'Semua data di perangkat ini dihapus permanen.']].map(([m, I, w, j, t]) => (
            <button key={m} type="button" className="card press w-full p-4 text-left flex gap-3 hover:border-line-strong" onClick={() => setMode(m)}>
              <I className={cx('shrink-0', w)} aria-hidden="true" /><span><b className="block">{j}</b><span className="text-sm text-muted">{t}</span></span>
            </button>
          ))}
        </div>
      )}
      {mode === 'kode' && (
        <form onSubmit={pakaiKode} className="space-y-4">
          <Field label="Kode Pemulihan" htmlFor="kode-pulih" error={err}>
            <input id="kode-pulih" className="input font-mono uppercase tracking-wider" autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder="XXXXX-XXXXX-XXXXX-XXXXX" value={kode} onChange={(e) => { setKode(e.target.value.slice(0, 30)); setErr(''); }} autoFocus />
          </Field>
          <div className="flex gap-3"><button type="button" className="btn-outline" onClick={() => setMode(null)}>Batal</button><button type="submit" className="btn-primary flex-1" disabled={sibuk}>{sibuk ? 'Memeriksa…' : 'Buka dengan Kode'}</button></div>
        </form>
      )}
      {mode === 'backup' && (staged ? (
        <div className="space-y-4">
          <RingkasanBackup h={staged} />
          <p className="text-sm">Data lama di perangkat ini akan dihapus dan diganti backup. Setelah itu Anda membuat PIN dan kode pemulihan baru.</p>
          <div className="flex gap-3"><button type="button" className="btn-outline flex-1" onClick={() => setStaged(null)}>Batal</button><button type="button" className="btn-danger flex-1" onClick={() => mulaiDariBackup(staged.data)}>Pakai Backup Ini</button></div>
        </div>
      ) : <PilihBackup onSiap={setStaged} />)}
      {mode === 'reset' && (
        <div>
          <p className="text-sm">Ketik <b>HAPUS</b> untuk menghapus semua produk, transaksi, dan pengaturan di perangkat ini.</p>
          <Field label="Ketik HAPUS" htmlFor="ketik-hapus" className="mt-3"><input id="ketik-hapus" className="input" value={ketik} onChange={(e) => setKetik(e.target.value)} autoComplete="off" /></Field>
          <div className="flex gap-3 mt-4"><button type="button" className="btn-outline flex-1" onClick={() => setMode(null)}>Batal</button><button type="button" className="btn-danger flex-1" disabled={ketik.trim().toUpperCase() !== 'HAPUS'} onClick={resetPerangkat}>Hapus Semua</button></div>
        </div>
      )}
    </Modal>
  );
}

/** Setelah Kode Pemulihan benar: wajib membuat PIN Pemilik baru. */
export function PinBaru() {
  const { simpanPinBaruPemulihan } = useApp();
  const [pin1, setPin1] = useState('');
  const [pesan, setPesan] = useState('');
  const [salah, setSalah] = useState(false);
  const gagal = (m, reset) => { setPesan(m); setSalah(true); setTimeout(() => setSalah(false), 400); reset(); };
  return (
    <Rangka>
      <div className="flex justify-center mb-6"><Logo size={44} /></div>
      <div className="card p-5">
        <p className="flex items-center gap-2 text-brand-700 font-bold text-sm mb-1"><ShieldCheck size={18} aria-hidden="true" />Kode benar · Buat PIN Pemilik baru</p>
        <MasukanPin key={pin1 ? 'u' : 'b'} label={pin1 ? 'Ulangi PIN baru' : 'PIN Pemilik baru'} pesan={pesan} salah={salah}
          onKirim={async (v, reset) => {
            if (!pin1) { const c = cekKekuatanPin(v); if (!c.ok) return gagal(c.pesan, reset); setPin1(v); setPesan(''); return; }
            if (v !== pin1) { setPin1(''); return gagal('PIN tidak sama. Silakan buat ulang.', reset); }
            setPesan('Menyimpan…');
            if (!(await simpanPinBaruPemulihan(v))) gagal('Gagal menyimpan. Coba lagi.', reset);
          }} />
      </div>
    </Rangka>
  );
}

/* ================= DATA RUSAK / PENYIMPANAN TIDAK TERSEDIA ================= */
export function LayarMasalah({ jenis }) {
  const { resetPerangkat, mulaiDariBackup } = useApp();
  const [mode, setMode] = useState(null);
  const [ketik, setKetik] = useState('');
  const [staged, setStaged] = useState(null);
  if (jenis === 'tidak-tersedia') {
    return (
      <Rangka>
        <div className="card p-6 text-center">
          <Store className="mx-auto text-muted-lg" size={36} aria-hidden="true" />
          <h1 className="font-extrabold text-lg mt-3">Penyimpanan tidak bisa dipakai</h1>
          <p className="text-sm text-muted mt-2">Browser menolak menyimpan data (mungkin mode penyamaran). Buka TakarKas di browser biasa agar penjualan tidak hilang.</p>
          <button type="button" className="btn-primary w-full mt-5" onClick={() => window.location.reload()}>Coba Lagi</button>
        </div>
      </Rangka>
    );
  }
  return (
    <Rangka>
      <div className="card p-5">
        <TriangleAlert className="text-warn" size={32} aria-hidden="true" />
        <h1 className="font-extrabold text-lg mt-2">Data tidak valid atau rusak</h1>
        <p className="text-sm text-muted mt-1">Data di perangkat ini tidak bisa dibuka atau sudah diubah dari luar aplikasi. Tidak ada yang kami timpa. Pilih cara memperbaikinya:</p>
        {!mode && (
          <div className="flex flex-col gap-3 mt-4">
            <button type="button" className="btn-primary" onClick={() => setMode('backup')}>Pulihkan dari Backup</button>
            <button type="button" className="btn-danger" onClick={() => setMode('reset')}>Reset</button>
          </div>
        )}
        {mode === 'backup' && <div className="mt-4">{staged ? (
          <div className="space-y-3"><RingkasanBackup h={staged} /><button type="button" className="btn-primary w-full" onClick={() => mulaiDariBackup(staged.data)}>Pakai Backup Ini</button></div>
        ) : <PilihBackup onSiap={setStaged} />}</div>}
        {mode === 'reset' && (
          <div className="mt-4">
            <Field label="Ketik HAPUS untuk mulai dari awal" htmlFor="ketik-reset"><input id="ketik-reset" className="input" value={ketik} onChange={(e) => setKetik(e.target.value)} /></Field>
            <div className="flex gap-3 mt-3"><button type="button" className="btn-outline flex-1" onClick={() => setMode(null)}>Batal</button><button type="button" className="btn-danger flex-1" disabled={ketik.trim().toUpperCase() !== 'HAPUS'} onClick={resetPerangkat}>Reset</button></div>
          </div>
        )}
      </div>
    </Rangka>
  );
}
