import { useCallback, useEffect, useMemo, useState, lazy, Suspense } from 'react';
import { LayoutDashboard, ShoppingCart, Calculator, History, BookOpen, Bell, Settings, Lock, WifiOff, DatabaseBackup, Smartphone, TriangleAlert, Sparkles, X, Bot, Clock, ArrowLeftRight, ShieldCheck, User } from 'lucide-react';
import { useApp } from './state/store.jsx';
import { Logo, Toaster, cx, Konfirmasi } from './components/ui.jsx';
import { Setup, LayarKunci, LayarMasalah, PinBaru } from './pages/Kunci.jsx';
import Kasir from './pages/Kasir.jsx';
import Riwayat from './pages/Riwayat.jsx';
import Tur from './components/Tur.jsx';
import Persetujuan from './components/Persetujuan.jsx';
import GantiShiftModal from './components/GantiShiftModal.jsx';
import { BackupModal } from './components/Backup.jsx';
import { useInstall } from './lib/pwa.js';
import { bolehHalaman, can } from './lib/security/roles.js';
import { todayKey } from './lib/tanggal.js';
import { ringkasKasbon } from './lib/pembukuan.js';

const Dashboard = lazy(() => import('./pages/Dashboard.jsx'));
const ShiftSaya = lazy(() => import('./pages/ShiftSaya.jsx'));
const Hpp = lazy(() => import('./pages/Hpp.jsx'));
const Pembukuan = lazy(() => import('./pages/Pembukuan.jsx'));
const Pengaturan = lazy(() => import('./pages/Pengaturan.jsx'));
const AsistenAI = lazy(() => import('./components/AsistenAI.jsx'));

/** Menu utama. Kasir melihat Shift Saya, Kasir & Riwayat; Owner melihat Dashboard, Kasir, HPP, Pembukuan & Riwayat. */
export const MENU = [
  { id: 'dashboard', label: 'Dashboard', panjang: 'Dashboard & Menu Engineering', sub: 'Ringkasan hari ini', icon: LayoutDashboard, hanyaPeran: 'pemilik' },
  { id: 'shift', label: 'Shift Saya', panjang: 'Ringkasan Shift Saya', sub: 'Penjualan shift & ganti kasir', icon: Clock, hanyaPeran: 'kasir' },
  { id: 'kasir', label: 'Kasir', panjang: 'Kasir & Omnichannel Hub', sub: 'Jualan & pesanan online', icon: ShoppingCart },
  { id: 'hpp', label: 'HPP', panjang: 'Kalkulator HPP & Katalog', sub: 'Hitung modal & atur harga', icon: Calculator },
  { id: 'pembukuan', label: 'Pembukuan', panjang: 'Pembukuan, BEP & Kasbon', sub: 'Jurnal otomatis, Laba Rugi & Kasbon', icon: BookOpen },
  { id: 'riwayat', label: 'Riwayat', panjang: 'Riwayat, Kas Laci & Tutup Shift', sub: 'Transaksi, petty cash & tutup kasir', icon: History },
];
/** Rute hash yang dikenal (whitelist). */
function bacaHash() {
  const h = (window.location.hash || '').replace(/^#\/?/, '').split(/[/?#]/)[0];
  return MENU.some((m) => m.id === h) ? h : null;
}
function useOnline() {
  const [on, setOn] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine !== false));
  useEffect(() => {
    const a = () => setOn(true), b = () => setOn(false);
    window.addEventListener('online', a); window.addEventListener('offline', b);
    return () => { window.removeEventListener('online', a); window.removeEventListener('offline', b); };
  }, []);
  return on;
}
/** "Hari ini" dihitung ulang tiap 30 detik (aman melewati tengah malam). */
function useHariIni() {
  const [t, setT] = useState(todayKey);
  useEffect(() => { const id = setInterval(() => setT(todayKey()), 30000); return () => clearInterval(id); }, []);
  return t;
}

export default function App() {
  const { fase } = useApp();
  return (
    <>
      <Toaster />
      {fase === 'buka' ? <Utama /> : fase === 'setup' ? <Setup /> : fase === 'kunci' ? <LayarKunci /> : fase === 'pin-baru' ? <PinBaru /> : <LayarMasalah jenis={fase} />}
    </>
  );
}

function Utama() {
  const { peran, akunAktif, data, kunci, tampilan, setTampilan, simpanGagal, toast, jalankan } = useApp();
  const online = useOnline();
  const install = useInstall();
  const today = useHariIni();
  const boleh = useMemo(() => MENU.filter((m) => bolehHalaman(peran, m.id) && (!m.hanyaPeran || m.hanyaPeran === peran)), [peran]);
  const beranda = peran === 'kasir' ? 'kasir' : data.produk.length ? 'dashboard' : 'hpp';
  const [halaman, setHalaman] = useState(() => { const h = bacaHash(); return h && bolehHalaman(peran, h) ? h : beranda; });
  const [pengaturan, setPengaturan] = useState(false);
  const [gantiShift, setGantiShift] = useState(false);
  const [backup, setBackup] = useState(false);
  const [kasirTab, setKasirTab] = useState('jual');
  const [pembukuanTab, setPembukuanTab] = useState('jurnal');
  const [fokusProduk, setFokusProduk] = useState(null);
  const [tur, setTur] = useState(false);
  const [tanyaNol, setTanyaNol] = useState(false);
  const [ai, setAi] = useState(null); // null | 'tanya' | 'prediksi' | 'saran' | 'janggal'
  const bolehAI = can(peran, 'ai.lihat') === true;
  const pemilik = peran === 'pemilik';

  // Router hash dengan penjaga peran: rute terlarang dialihkan ke halaman yang boleh.
  const buka = useCallback((id, sub) => {
    if (!bolehHalaman(peran, id)) { toast('Halaman ini khusus Pemilik.', { tipe: 'peringatan' }); id = peran === 'kasir' ? 'kasir' : 'dashboard'; }
    if (id === 'pembukuan' && sub) setPembukuanTab(sub);
    setHalaman(id);
    const target = `#/${id}`;
    if (window.location.hash !== target) { try { window.history.replaceState(null, '', target); } catch { window.location.hash = target; } }
    try { document.getElementById('konten')?.scrollTo({ top: 0 }); } catch { /* */ }
  }, [peran, toast]);
  useEffect(() => {
    const f = () => { const h = bacaHash(); if (h && h !== halaman) buka(h); else if (!h) buka(halaman); };
    window.addEventListener('hashchange', f);
    return () => window.removeEventListener('hashchange', f);
  }, [halaman, buka]);
  useEffect(() => { if (bacaHash() !== halaman) { try { window.history.replaceState(null, '', `#/${halaman}`); } catch { /* */ } } }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Alihkan otomatis bila peran berganti (mis. Owner -> Kasir lewat Ganti Shift) dan halaman saat ini terlarang.
  useEffect(() => {
    if (!bolehHalaman(peran, halaman) || (peran === 'pemilik' && halaman === 'shift')) {
      buka(peran === 'kasir' ? 'kasir' : 'dashboard');
    }
  }, [peran, halaman, buka]);

  // Tur singkat: setelah PIN dibuat, saat sudah ada menu dan Kasir dibuka.
  const adaMenu = data.produk.length > 0;
  useEffect(() => { if (!tampilan.turSelesai && adaMenu && halaman === 'kasir') setTur(true); }, [tampilan.turSelesai, adaMenu, halaman]);
  // Pintasan kunci: Ctrl+Shift+L.
  useEffect(() => {
    const f = (e) => { if ((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === 'L' || e.key === 'l')) { e.preventDefault(); kunci('Dikunci (pintasan keyboard)'); } };
    window.addEventListener('keydown', f);
    return () => window.removeEventListener('keydown', f);
  }, [kunci]);

  const menunggu = data.pesanan.filter((p) => p.status === 'menunggu').length;
  const kasbonTelat = useMemo(() => ringkasKasbon(data.kasbon, today).terlambat.length, [data.kasbon, today]);
  const menu = MENU.find((m) => m.id === halaman);
  const banner = pemilik && data.meta.demo && !data.meta.bannerTutup;
  const props = { buka, kasirTab, setKasirTab, fokusProduk, setFokusProduk, today, bukaAI: bolehAI ? setAi : null, bukaGantiShift: () => setGantiShift(true) };

  return (
    <div className="h-dvh-safe flex bg-bg">
      <a href="#konten" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[80] focus:rounded-lg focus:bg-brand-700 focus:px-4 focus:py-2.5 focus:text-sm focus:font-bold focus:text-white focus:shadow-lg">
        Lewati ke konten utama
      </a>
      <aside className="hidden md:flex flex-col shrink-0 border-r border-line bg-card w-[92px] lg:w-[258px] pt-safe">
        <div className="h-16 flex items-center justify-center lg:justify-start lg:px-5 border-b border-line">
          <span className="lg:hidden"><Logo size={38} withText={false} /></span>
          <span className="hidden lg:inline-flex"><Logo size={38} subText={data.pengaturan.namaToko} /></span>
        </div>
        <nav aria-label="Menu utama" className="flex-1 p-2.5 lg:p-3.5 space-y-1 overflow-y-auto">
          <p className="hidden lg:block px-3 pb-1.5 pt-1 text-[11px] font-bold text-muted">{pemilik ? 'Operasional & Keuangan' : 'Menu Kasir'}</p>
          {boleh.map((m) => {
            const aktif = halaman === m.id;
            return (
              <a key={m.id} href={`#/${m.id}`} data-tour={`nav-${m.id}`} aria-current={aktif ? 'page' : undefined} onClick={(e) => { e.preventDefault(); buka(m.id); }}
                className={cx('press relative flex flex-col lg:flex-row items-center gap-1 lg:gap-3 rounded-xl px-2 lg:px-3.5 py-2.5 lg:py-3 min-h-12 transition-colors',
                  aktif ? 'bg-brand-50 text-brand-700 border border-[#BAE6FD]' : 'text-muted hover:bg-soft hover:text-ink border border-transparent')}>
                {aktif && <span className="hidden lg:block absolute left-0 top-2.5 bottom-2.5 w-1 rounded-r-full bg-brand-700" aria-hidden="true" />}
                <span className="relative"><m.icon size={20} strokeWidth={aktif ? 2.5 : 2} aria-hidden="true" />
                  {m.id === 'kasir' && menunggu > 0 && <span className="lg:hidden absolute -top-1.5 -right-2.5 min-w-5 h-5 px-1 rounded-full bg-danger text-white text-[11px] font-bold grid place-items-center">{menunggu}</span>}
                  {m.id === 'pembukuan' && kasbonTelat > 0 && <span className="lg:hidden absolute -top-1.5 -right-2.5 min-w-5 h-5 px-1 rounded-full bg-warn-700 text-white text-[11px] font-bold grid place-items-center">{kasbonTelat}</span>}</span>
                <span className={cx('text-[11px] lg:text-[14px] text-center lg:text-left leading-tight', aktif ? 'font-extrabold' : 'font-semibold')}>{m.label}</span>
                {m.id === 'kasir' && menunggu > 0 && <span className="hidden lg:grid ml-auto min-w-6 h-6 px-1.5 rounded-full bg-danger text-white text-xs font-bold place-items-center" aria-label={`${menunggu} pesanan menunggu`}>{menunggu}</span>}
                {m.id === 'pembukuan' && kasbonTelat > 0 && <span className="hidden lg:grid ml-auto min-w-6 h-6 px-1.5 rounded-full bg-warn-700 text-white text-xs font-bold place-items-center" aria-label={`${kasbonTelat} kasbon lewat jatuh tempo`}>{kasbonTelat}</span>}
              </a>
            );
          })}
        </nav>
        <div className="p-2.5 lg:p-3.5 space-y-2 border-t border-line">
          {install.bisa && <button type="button" className="press w-full flex flex-col lg:flex-row items-center gap-1 lg:gap-2.5 rounded-xl px-2 lg:px-3 py-2 min-h-11 text-muted hover:bg-soft hover:text-ink" onClick={install.pasang}><Smartphone size={18} aria-hidden="true" /><span className="text-[11px] lg:text-xs font-bold text-center">Pasang Aplikasi</span></button>}
          {pemilik && <button type="button" className="press w-full flex flex-col lg:flex-row items-center gap-1 lg:gap-2.5 rounded-xl px-2 lg:px-3 py-2 min-h-11 text-muted hover:bg-soft hover:text-ink" onClick={() => setBackup(true)}><DatabaseBackup size={18} aria-hidden="true" /><span className="text-[11px] lg:text-xs font-bold text-center">Backup & Pulihkan</span></button>}
          <div className="hidden lg:block rounded-xl bg-soft border border-line p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className={cx('inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-bold', pemilik ? 'bg-[#072A4D] text-[#E0F2FE]' : 'bg-lagoon-50 text-lagoon-700')}>
                {pemilik ? <ShieldCheck size={12} aria-hidden="true" /> : <User size={12} aria-hidden="true" />}{pemilik ? 'Owner' : 'Kasir'}
              </span>
              <span className="text-[11px] font-bold text-lagoon-700">Sesi aktif</span>
            </div>
            <p className="text-sm font-extrabold text-ink truncate">{akunAktif?.nama || (pemilik ? 'Owner' : 'Kasir')}</p>
            <button type="button" className="btn-primary w-full min-h-10 py-1.5 text-xs" onClick={() => setGantiShift(true)}>
              <ArrowLeftRight size={14} aria-hidden="true" />Ganti Shift / Akun
            </button>
          </div>
        </div>
      </aside>

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 glass-bar border-b border-line pt-safe">
          <div className="h-16 flex items-center gap-2 px-3 md:px-6">
            <div className="min-w-0 flex-1">
              <p className="font-extrabold text-[15px] md:text-base leading-tight truncate text-ink">{menu.panjang || data.pengaturan.namaToko}</p>
              <p className="text-xs text-muted truncate">{data.pengaturan.namaToko} · {halaman === 'dashboard' ? 'Ringkasan & pembukuan lokal' : menu.sub}</p>
            </div>
            {!online && <span className="hidden sm:inline-flex items-center gap-1.5 rounded-lg bg-soft border border-line px-3 py-1.5 text-xs font-bold text-muted" role="status"><WifiOff size={14} aria-hidden="true" />Offline, tersimpan lokal</span>}
            {!online && <span className="sm:hidden grid place-items-center size-11 rounded-lg bg-soft text-muted" role="status" aria-label="Offline, semua tersimpan di perangkat"><WifiOff size={16} aria-hidden="true" /></span>}
            {bolehAI && <button type="button" className="press min-h-11 px-3 rounded-lg bg-[#072A4D] text-white hover:bg-[#0B4F8A] text-xs font-bold inline-flex items-center gap-1.5" onClick={() => setAi('tanya')} aria-label="Asisten AI" title="Asisten AI"><Bot size={16} className="text-[#7DD3FC]" aria-hidden="true" /><span className="hidden lg:inline">Asisten AI</span></button>}
            <button type="button" className="press min-h-11 px-3 rounded-lg border border-line-strong bg-brand-50 text-brand-700 hover:bg-brand-100 text-xs font-bold inline-flex items-center gap-1.5"
              onClick={() => setGantiShift(true)} aria-label="Ganti Shift atau Akun" title="Ganti Shift / Akun">
              {pemilik ? <ShieldCheck size={15} aria-hidden="true" /> : <User size={15} aria-hidden="true" />}
              <span className="hidden sm:inline max-w-[115px] truncate">{akunAktif?.nama || (pemilik ? 'Owner' : 'Kasir')}</span>
              <ArrowLeftRight size={13} aria-hidden="true" />
            </button>
            <button type="button" className="btn-icon relative" onClick={() => { setKasirTab('online'); buka('kasir'); }} aria-label={menunggu ? `Pesanan online, ${menunggu} menunggu` : 'Pesanan online'}>
              <Bell size={20} aria-hidden="true" />{menunggu > 0 && <span className="absolute top-1 right-1 min-w-5 h-5 px-1 rounded-full bg-danger text-white text-[11px] font-bold grid place-items-center">{menunggu}</span>}
            </button>
            {can(peran, 'pengaturan.kasir') === true && <button type="button" className="btn-icon" onClick={() => setPengaturan(true)} aria-label={pemilik ? 'Pengaturan' : 'Pengaturan Printer & Suara'}><Settings size={20} aria-hidden="true" /></button>}
            <button type="button" className="btn-icon text-muted hover:text-ink" onClick={() => kunci('Dikunci manual')} aria-label="Kunci aplikasi (Ctrl+Shift+L)" title="Kunci (Ctrl+Shift+L)"><Lock size={19} aria-hidden="true" /></button>
          </div>
          {banner && (
            <div className="bg-warn-50 border-t border-warn-100 px-3 md:px-5 py-1.5 text-sm text-warn-700 flex items-center gap-2">
              <Sparkles size={16} className="shrink-0" aria-hidden="true" /><span className="flex-1"><b>Mode Data Contoh.</b> <span className="hidden sm:inline">Angka di aplikasi masih data demo.</span></span>
              <button type="button" className="font-bold underline underline-offset-2 min-h-9 px-1" onClick={() => setTanyaNol(true)}>Mulai dari nol</button>
              <button type="button" className="btn-icon min-h-9 min-w-9 text-warn-700" aria-label="Tutup banner data contoh" onClick={() => jalankan({ type: 'meta.tutupBanner' })}><X size={16} /></button>
            </div>
          )}
          {simpanGagal && (
            <div className="bg-warn-50 border-t border-warn-100 px-4 py-2 text-sm text-warn-700 font-semibold flex items-center gap-2" role="alert">
              <TriangleAlert size={16} aria-hidden="true" />{simpanGagal === 'penuh' ? 'Penyimpanan perangkat penuh. Buat backup lalu hapus data lama.' : 'Perubahan terakhir belum tersimpan. Coba lagi atau buat backup.'}
              {pemilik && <button type="button" className="ml-auto underline min-h-9" onClick={() => setBackup(true)}>Backup</button>}
            </div>
          )}
        </header>

        <main className="flex-1 min-h-0 overflow-y-auto overscroll-contain" id="konten">
          <Suspense fallback={null}>
            {halaman === 'kasir' && <Kasir {...props} />}
            {halaman === 'shift' && !pemilik && <ShiftSaya {...props} />}
            {halaman === 'riwayat' && <Riwayat {...props} />}
            {halaman === 'dashboard' && bolehHalaman(peran, 'dashboard') && <Dashboard {...props} />}
            {halaman === 'hpp' && bolehHalaman(peran, 'hpp') && <Hpp {...props} />}
            {halaman === 'pembukuan' && bolehHalaman(peran, 'pembukuan') && <Pembukuan {...props} key={pembukuanTab} subTabAwal={pembukuanTab} />}
          </Suspense>
        </main>

        <nav aria-label="Menu utama" className="md:hidden sticky bottom-0 z-30 bg-card border-t border-line pb-safe">
          <div className="flex px-1">
            {boleh.map((m) => {
              const aktif = halaman === m.id;
              return (
                <a key={m.id} href={`#/${m.id}`} data-tour={`nav-${m.id}`} aria-current={aktif ? 'page' : undefined} onClick={(e) => { e.preventDefault(); buka(m.id); }}
                  className={cx('press flex-1 flex flex-col items-center justify-center gap-0.5 min-h-16 pt-1.5 pb-1', aktif ? 'text-brand-700' : 'text-muted')}>
                  <span className={cx('relative grid place-items-center h-8 w-14 rounded-full transition-colors', aktif && 'bg-brand-100')}>
                    <m.icon size={20} strokeWidth={aktif ? 2.5 : 2} aria-hidden="true" />
                    {m.id === 'kasir' && menunggu > 0 && <span className="absolute -top-1 right-1 min-w-5 h-5 px-1 rounded-full bg-danger text-white text-[11px] font-bold grid place-items-center" aria-label={`${menunggu} pesanan menunggu`}>{menunggu}</span>}
                    {m.id === 'pembukuan' && kasbonTelat > 0 && <span className="absolute -top-1 right-1 min-w-5 h-5 px-1 rounded-full bg-warn-700 text-white text-[11px] font-bold grid place-items-center" aria-label={`${kasbonTelat} kasbon lewat jatuh tempo`}>{kasbonTelat}</span>}
                  </span>
                  <span className={cx('text-[11px] leading-tight', aktif ? 'font-extrabold' : 'font-semibold')}>{m.label}</span>
                </a>
              );
            })}
          </div>
        </nav>
      </div>

      <Suspense fallback={null}>
        {pengaturan && <Pengaturan onClose={() => setPengaturan(false)} bukaBackup={() => { setPengaturan(false); setBackup(true); }} install={install}
          ulangTur={() => { setPengaturan(false); if (!adaMenu) { toast('Tambahkan minimal satu menu dulu, lalu tur bisa dimulai.', { tipe: 'info' }); buka('hpp'); return; } setTampilan({ turSelesai: false }); buka('kasir'); setKasirTab('jual'); setTur(true); }} />}
      </Suspense>
      {gantiShift && <GantiShiftModal open onClose={() => setGantiShift(false)} today={today} bukaKelolaKasir={() => setPengaturan(true)} />}
      {pemilik && <BackupModal open={backup} onClose={() => setBackup(false)} />}
      <Konfirmasi open={tanyaNol} onClose={() => setTanyaNol(false)} judul="Mulai dari nol?" pesan="Semua menu, transaksi, pesanan, pengeluaran, dan rekap contoh dihapus. PIN dan nama toko tetap." labelYa="Hapus Data Contoh"
        onYa={async () => { setTanyaNol(false); const r = await jalankan({ type: 'data.mulaiNol' }); if (r.ok) { toast('Data contoh dihapus. Tambahkan menu Anda.'); buka('hpp'); } }} />
      <Suspense fallback={null}>{ai && bolehAI && <AsistenAI tabAwal={ai} onClose={() => setAi(null)} buka={buka} setFokusProduk={setFokusProduk} today={today} />}</Suspense>
      <Persetujuan />
      {tur && <Tur peran={peran} buka={buka} setKasirTab={setKasirTab} onSelesai={() => { setTur(false); setTampilan({ turSelesai: true }); }} />}
    </div>
  );
}
