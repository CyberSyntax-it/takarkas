import { useEffect, useMemo, useRef, useState } from 'react';
import { Search, Minus, Plus, Trash2, ShoppingCart, QrCode, Inbox, Bike, Clock, CircleCheck, Percent, StickyNote, BellRing, Package, Volume2, VolumeX, History, PlayCircle, Wallet, ArrowDownLeft, ArrowUpRight, BookOpenCheck, KeyRound, ScanBarcode, UtensilsCrossed, Split, Award, Users, Zap, Receipt } from 'lucide-react';
import { useApp } from '../state/store.jsx';
import { Modal, Numpad, Kosong, BadgeChannel, Segmen, Ubin, InputUang, Field, cx, Bantu, ISTILAH } from '../components/ui.jsx';
import Struk from '../components/Struk.jsx';
import BarcodeScanner from '../components/BarcodeScanner.jsx';
import { formatRupiah as rp, formatPersen, formatWaktu, toMoney } from '../lib/format.js';
import { relatif, dateKey, todayKey, addDays } from '../lib/tanggal.js';
import { hitungTransaksi, nilaiDiskon, tarifKomisi, hitungHPP, hitungMargin, isOnline, LABEL_CHANNEL, CHANNELS, KATEGORI_KAS_MASUK, KATEGORI_KAS_KELUAR } from '../lib/calc.js';
import { can } from '../lib/security/roles.js';
import { getar } from '../lib/feedback.js';
import { bunyiPesanan } from '../lib/sound.js';
import { kodeOrderAcak, uid } from '../lib/ids.js';

const hargaUntuk = (p, ch) => (isOnline(ch) ? p.hargaOnline : p.hargaOffline);
const NOMINAL_CEPAT = [20000, 50000, 100000];
const MEJA_CEPAT = ['Meja 1', 'Meja 2', 'Meja 3', 'Meja 4', 'Meja 5', 'Meja 6', 'Takeaway'];

/** Ringkasan keranjang (pakai rumus calc.js yang sama dengan transaksi). */
function useRingkas(k, g) {
  return useMemo(() => {
    const subtotal = k.items.reduce((s, i) => s + i.harga * i.qty, 0);
    const diskon = isOnline(k.channel) ? 0 : nilaiDiskon(subtotal, k.diskon);
    const komisiRate = tarifKomisi(k.channel, g);
    const h = hitungTransaksi({ items: k.items, diskon, komisiRate });
    return { ...h, komisiRate, jumlahItem: k.items.reduce((s, i) => s + i.qty, 0), persenDiskon: subtotal ? (h.diskon / subtotal) * 100 : 0 };
  }, [k, g]);
}

export default function Kasir({ kasirTab, setKasirTab, today }) {
  const { data, jalankan, ambil, toast, peran, tampilan, setTampilan } = useApp();
  const g = data.pengaturan;
  const k = data.keranjang;
  const lihatLaba = can(peran, 'angka.modalLaba') === true;
  const tglHariIni = today || todayKey();
  const [cari, setCari] = useState('');
  const [kat, setKat] = useState('Semua');
  const [sheet, setSheet] = useState(false);
  const [bayarSheet, setBayarSheet] = useState(false);
  const [metode, setMetode] = useState(tampilan.metodeTerakhir === 'qris' ? 'qris' : 'tunai');
  const [uang, setUang] = useState(0);
  const [kasbonForm, setKasbonForm] = useState({ namaPihak: '', noWa: '', dp: 0, metodeDp: 'tunai', jatuhTempo: addDays(tglHariIni, 7) });
  const [pelangganForm, setPelangganForm] = useState({ noWa: '', nama: '' });
  const [struk, setStruk] = useState(null);
  const [modalShift, setModalShift] = useState(false);
  const [modalPetty, setModalPetty] = useState(false);
  const [modalOpenBills, setModalOpenBills] = useState(false);
  const [modalSimpanBill, setModalSimpanBill] = useState(false);
  const [splitTarget, setSplitTarget] = useState(null); // null | { openBill: object | null, items: [], channel: string }
  const [scanOpen, setScanOpen] = useState(false);
  const cariRef = useRef(null);
  const ringkas = useRingkas(k, g);
  const menunggu = data.pesanan.filter((p) => p.status === 'menunggu');
  const openBills = data.pesananTahan || [];
  const shiftAktif = useMemo(() => (data.shiftKas || []).find((s) => s.tanggal === tglHariIni && s.status === 'buka'), [data.shiftKas, tglHariIni]);
  const produkBerBarcode = useMemo(() => data.produk.filter((p) => p.barcode), [data.produk]);

  const kategori = useMemo(() => ['Semua', ...new Set(data.produk.map((p) => p.kategori))], [data.produk]);
  const tampil = useMemo(() => {
    const q = cari.trim().toLowerCase();
    return data.produk.filter((p) => (kat === 'Semua' || p.kategori === kat) && (!q || p.nama.toLowerCase().includes(q) || (p.barcode && p.barcode.toLowerCase().includes(q))));
  }, [data.produk, cari, kat]);
  const qtyDi = useMemo(() => Object.fromEntries(k.items.map((i) => [i.produkId, i.qty])), [k.items]);

  /** Ubah keranjang dari data TERBARU (aman untuk ketukan cepat). */
  const setK = (fn) => jalankan({ type: 'keranjang.set', keranjang: fn(ambil().keranjang) });
  const tambah = (p) => {
    const qSekarang = qtyDi[p.id] || 0;
    if (p.stok != null && qSekarang >= p.stok) {
      toast(`Stok ${p.nama} tinggal ${p.stok} porsi.`, { tipe: 'peringatan' });
      getar(g.getarAktif, 'error');
      return;
    }
    getar(g.getarAktif, 'tambah');
    setK((kk) => {
      const ada = kk.items.find((i) => i.produkId === p.id);
      return { ...kk, items: ada ? kk.items.map((i) => (i.produkId === p.id ? { ...i, qty: Math.min(i.qty + 1, 999) } : i)) : [...kk.items, { produkId: p.id, nama: p.nama, qty: 1, harga: hargaUntuk(p, kk.channel), hpp: hitungHPP(p) }] };
    });
  };
  const ubahQty = (id, d) => setK((kk) => ({ ...kk, items: kk.items.map((i) => (i.produkId === id ? { ...i, qty: Math.max(1, Math.min(999, i.qty + d)) } : i)) }));
  const hapusItem = (id) => {
    const lama = ambil().keranjang;
    const it = lama.items.find((i) => i.produkId === id);
    setK((kk) => ({ ...kk, items: kk.items.filter((i) => i.produkId !== id) }));
    toast(`${it?.nama || 'Item'} dihapus dari keranjang.`, { tipe: 'info', aksi: { label: 'Urungkan', fn: () => jalankan({ type: 'keranjang.set', keranjang: lama }) } });
  };
  const gantiChannel = (ch) => setK((kk) => ({ ...kk, channel: ch, kodeOrder: isOnline(ch) ? kk.kodeOrder : '', items: kk.items.map((i) => { const p = data.produk.find((x) => x.id === i.produkId); return p ? { ...i, harga: hargaUntuk(p, ch) } : i; }) }));
  const pilihMetode = (m) => { setMetode(m); if (m !== 'kasbon') setTampilan({ metodeTerakhir: m }); };

  const prosesBarcode = (kode) => {
    const clean = String(kode || '').trim().toLowerCase();
    const p = data.produk.find((x) => (x.barcode && x.barcode.toLowerCase() === clean) || x.id.toLowerCase() === clean);
    setScanOpen(false);
    if (!p) {
      toast(`Barcode "${kode}" belum terdaftar di Katalog HPP.`, { tipe: 'peringatan' });
      getar(g.getarAktif, 'error');
      return;
    }
    tambah(p);
    bunyiPesanan(g.suaraAktif);
    toast(`Scan berhasil: +1 ${p.nama}`);
  };

  /** Proses & Bayar. uangPas = bayar langsung dengan nominal total. */
  const proses = async (uangPas = false) => {
    if (!k.items.length) { toast('Keranjang masih kosong. Ketuk produk dulu.', { tipe: 'peringatan' }); return; }
    const online = isOnline(k.channel);
    const m = online ? 'platform' : metode;
    const nominal = uangPas ? ringkas.omzet : uang;
    if (m === 'tunai' && nominal < ringkas.omzet) { toast(`Uang yang diterima masih kurang ${rp(ringkas.omzet - nominal)}.`, { tipe: 'error' }); getar(g.getarAktif, 'error'); return; }
    if (m === 'kasbon') {
      const nama = (kasbonForm.namaPihak || k.catatan || '').trim();
      if (!nama) { toast('Isi nama pelanggan untuk mencatat kasbon.', { tipe: 'error' }); getar(g.getarAktif, 'error'); return; }
      if (kasbonForm.dp >= ringkas.omzet) { toast('DP sudah sama/lebih dari total. Pilih Tunai atau QRIS.', { tipe: 'peringatan' }); return; }
    }
    const r = await jalankan({
      type: 'transaksi.buat', metodeBayar: m, uangDiterima: nominal,
      ...(m === 'kasbon' ? { kasbon: { ...kasbonForm, namaPihak: (kasbonForm.namaPihak || k.catatan).trim() } } : {}),
      ...(pelangganForm.noWa.trim() ? { pelanggan: pelangganForm } : {}),
    });
    if (!r.ok) { getar(g.getarAktif, 'error'); return; }
    getar(g.getarAktif, 'sukses');
    setUang(0);
    setKasbonForm({ namaPihak: '', noWa: '', dp: 0, metodeDp: 'tunai', jatuhTempo: addDays(tglHariIni, 7) });
    setPelangganForm({ noWa: '', nama: '' });
    setBayarSheet(false); setSheet(false);
    setStruk({ trx: r.hasil, sukses: true });
  };
  const mulaiBayarHP = () => {
    if (!k.items.length) { toast('Keranjang masih kosong. Ketuk produk dulu.', { tipe: 'peringatan' }); return; }
    if (isOnline(k.channel)) { proses(); return; }
    setSheet(false); setBayarSheet(true);
  };

  const simulasi = async () => {
    const ch = ['gofood', 'grabfood', 'shopeefood'][Math.floor(Math.random() * 3)];
    const n = 1 + Math.floor(Math.random() * 3);
    const map = new Map();
    for (let i = 0; i < n && data.produk.length; i++) {
      const p = data.produk[Math.floor(Math.random() * data.produk.length)];
      map.set(p.id, { produkId: p.id, nama: p.nama, qty: (map.get(p.id)?.qty || 0) + 1 });
    }
    const NAMA = ['Rina', 'Budi', 'Sinta', 'Agus', 'Dewi', 'Fajar', 'Lia', 'Yoga', 'Putri', 'Hendra'];
    const DRV = ['Pak Joko', 'Mas Andi', 'Pak Udin', 'Mas Bayu', 'Pak Rahmat'];
    const r = await jalankan({ type: 'pesanan.simulasi', id: uid('ord-'), channel: ch, kodeOrder: kodeOrderAcak(ch), namaPemesan: NAMA[Math.floor(Math.random() * NAMA.length)], namaDriver: DRV[Math.floor(Math.random() * DRV.length)], items: [...map.values()] });
    if (!r.ok) return;
    bunyiPesanan(g.suaraAktif); getar(g.getarAktif, 'pesanan');
    if (r.hasil?.otomatisDiterima && r.hasil.transaksi) {
      toast(`Auto-terima ${LABEL_CHANNEL[ch]} ${r.hasil.kodeOrder} (${rp(r.hasil.transaksi.omzet)})`, {
        tipe: 'sukses',
        aksi: { label: 'Struk', fn: () => setStruk({ trx: r.hasil.transaksi, sukses: false }) },
      });
    } else if (r.hasil?.stokKurang) {
      toast(`${LABEL_CHANNEL[ch]} ${r.hasil.kodeOrder} masuk antrean (stok tidak cukup untuk auto-terima).`, {
        tipe: 'peringatan',
        aksi: { label: 'Lihat', fn: () => setKasirTab('online') },
      });
    } else {
      toast(`Pesanan Baru ${LABEL_CHANNEL[ch]} ${r.hasil.kodeOrder}`, { tipe: 'info', aksi: { label: 'Lihat', fn: () => setKasirTab('online') } });
    }
  };

  // Pintasan keyboard: "/" cari, Ctrl+Enter bayar.
  const pintas = useRef(null);
  pintas.current = (e) => {
    if (document.querySelector('[role="dialog"]')) return;
    const diInput = e.target.closest?.('input,textarea,select');
    if (e.key === '/' && !diInput) { e.preventDefault(); setKasirTab('jual'); setTimeout(() => cariRef.current?.focus(), 0); }
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); if (window.innerWidth >= 1024) proses(); else mulaiBayarHP(); }
  };
  useEffect(() => { const f = (e) => pintas.current(e); window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f); }, []);

  const panel = {
    k, setK, ringkas, ubahQty, hapusItem, gantiChannel, lihatLaba, g,
    pelangganList: data.pelanggan || [], pelangganForm, setPelangganForm,
    bukaSimpanBill: () => { setSheet(false); setModalSimpanBill(true); },
    bukaSplitKeranjang: () => { setSheet(false); setSplitTarget({ openBill: null, items: k.items, channel: k.channel }); },
  };
  return (
    <div className="h-full flex flex-col">
      <div className="px-3 md:px-5 pt-3 flex flex-wrap items-center gap-2">
        <div role="tablist" aria-label="Kasir" className="inline-flex rounded-xl bg-soft p-1 gap-1 flex-1 sm:flex-none">
          {[['jual', 'Katalog Kasir', ShoppingCart], ['online', 'Pesanan Online', Bike]].map(([id, label, I]) => (
            <button key={id} role="tab" type="button" aria-selected={kasirTab === id} onClick={() => setKasirTab(id)}
              className={cx('press flex-1 sm:flex-none min-h-11 px-3 sm:px-4 rounded-lg text-sm font-bold inline-flex items-center justify-center gap-2', kasirTab === id ? 'bg-card shadow-[var(--shadow-card)] text-ink' : 'text-muted')}>
              <I size={18} aria-hidden="true" className="hidden min-[400px]:block" />{label}
              {id === 'online' && g.autoTerimaOnline && <span className="rounded-md bg-lagoon-50 text-lagoon-700 px-1.5 py-0.5 text-[10px] font-extrabold">AUTO</span>}
              {id === 'online' && menunggu.length > 0 && <span className="min-w-5 h-5 px-1 rounded-full bg-danger text-white text-[11px] grid place-items-center" aria-label={`${menunggu.length} menunggu`}>{menunggu.length}</span>}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-1.5 ml-auto">
          <button type="button" onClick={() => setModalOpenBills(true)}
            className={cx('press min-h-11 px-3 rounded-xl border text-xs sm:text-sm font-bold inline-flex items-center gap-1.5', openBills.length > 0 ? 'border-brand-700 bg-brand-700 text-white' : 'border-line-strong bg-card text-ink hover:bg-soft')}>
            <UtensilsCrossed size={15} aria-hidden="true" />Open Bill {openBills.length > 0 && `(${openBills.length})`}
          </button>
          <button type="button" onClick={() => setModalShift(true)}
            className={cx('press min-h-11 px-3 rounded-xl border text-xs sm:text-sm font-bold inline-flex items-center gap-1.5', shiftAktif ? 'border-brand-100 bg-brand-50 text-brand-700' : 'border-warn-100 bg-warn-50 text-warn-700')}>
            <KeyRound size={15} aria-hidden="true" />{shiftAktif ? `Shift · ${rp(shiftAktif.modalAwal)}` : 'Buka Shift'}
          </button>
          <button type="button" className="btn-outline min-h-11 px-3 text-xs sm:text-sm" onClick={() => setModalPetty(true)}><Wallet size={16} aria-hidden="true" /><span>Petty Cash</span></button>
          {can(peran, 'pengaturan.ubah') === true && (
            <button type="button" className="btn-icon" aria-label={g.suaraAktif ? 'Matikan suara notifikasi' : 'Nyalakan suara notifikasi'} aria-pressed={!g.suaraAktif}
              onClick={() => jalankan({ type: 'pengaturan.ubah', patch: { suaraAktif: !g.suaraAktif }, catat: false })}>{g.suaraAktif ? <Volume2 size={20} /> : <VolumeX size={20} />}</button>
          )}
          <button type="button" className="btn-outline min-h-11 px-3 text-xs sm:text-sm" onClick={simulasi}><BellRing size={16} aria-hidden="true" /><span className="hidden sm:inline">Simulasi Order Online</span><span className="sm:hidden">Simulasi</span></button>
        </div>
      </div>

      {kasirTab === 'online' ? (
        <PesananOnline lihatLaba={lihatLaba} setStruk={setStruk} />
      ) : (
        <div className="flex-1 min-h-0 flex">
          <section className="flex-1 min-w-0 flex flex-col" aria-label="Katalog kasir">
            <div className="px-3 md:px-5 pt-3 space-y-3">
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Search size={20} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-lg pointer-events-none" aria-hidden="true" />
                  <label htmlFor="cari-produk" className="sr-only">Cari produk atau barcode</label>
                  <input id="cari-produk" ref={cariRef} type="search" className="input pl-11 pr-12" placeholder="Cari menu atau scan barcode…" value={cari} enterKeyHint="done"
                    onChange={(e) => setCari(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey) {
                        const exact = data.produk.find((x) => x.barcode && x.barcode.toLowerCase() === cari.trim().toLowerCase());
                        if (exact) { e.preventDefault(); tambah(exact); setCari(''); return; }
                        if (tampil[0]) { e.preventDefault(); tambah(tampil[0]); }
                      }
                      if (e.key === 'Escape') setCari('');
                    }} />
                  <kbd className="hidden lg:block absolute right-3 top-1/2 -translate-y-1/2 rounded-md border border-line px-1.5 text-xs text-muted font-sans">/</kbd>
                </div>
                <button type="button" className="btn-primary px-3.5 shrink-0" onClick={() => setScanOpen(true)} aria-label="Scan barcode lewat kamera">
                  <ScanBarcode size={20} aria-hidden="true" /><span className="hidden sm:inline text-sm">Scan Barcode</span>
                </button>
              </div>
              {data.produk.length > 0 && (
                <div className="flex gap-2 overflow-x-auto no-scrollbar -mx-3 px-3 md:mx-0 md:px-0 pb-1" role="group" aria-label="Kategori">
                  {kategori.map((x) => <button key={x} type="button" className="chip" aria-pressed={kat === x} onClick={() => setKat(x)}>{x}</button>)}
                </div>
              )}
            </div>
            <div className="flex-1 px-3 md:px-5 pt-3 pb-28 lg:pb-6">
              {data.produk.length === 0 ? (
                <div className="card"><Kosong icon={Package} judul="Katalog masih kosong" teks={peran === 'pemilik' ? 'Tambahkan menu di Kalkulator HPP. Menu yang disimpan langsung muncul di sini.' : 'Minta Pemilik menambahkan menu terlebih dulu.'}
                  aksi={peran === 'pemilik' && <a href="#/hpp" className="btn-primary">Tambah Menu di Kalkulator HPP</a>} /></div>
              ) : tampil.length === 0 ? (
                <Kosong icon={Search} judul="Menu tidak ditemukan" teks={`Tidak ada menu dengan kata "${cari}".`} aksi={<button type="button" className="btn-outline" onClick={() => { setCari(''); setKat('Semua'); }}>Tampilkan Semua</button>} />
              ) : (
                <div data-tour="produk" className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-6 gap-2.5">
                  {tampil.map((p) => {
                    const q = qtyDi[p.id] || 0;
                    const m = hitungMargin(p.hargaOffline, hitungHPP(p));
                    const habis = p.stok != null && p.stok <= 0;
                    const tipisStok = p.stok != null && p.stok > 0 && p.stok <= (p.stokMin ?? 5);
                    return (
                      <button key={p.id} type="button" onClick={() => tambah(p)} aria-label={`${p.nama}, ${rp(hargaUntuk(p, k.channel))}${q ? `, ${q} di keranjang` : ''}`}
                        className={cx('press card card-hover relative text-left p-3.5 min-h-[132px] flex flex-col gap-2', q && 'border-brand ring-2 ring-brand/25 bg-brand-50/35', habis && 'opacity-55')}>
                        <span className="flex items-start justify-between gap-1.5">
                          <span className="inline-flex items-center gap-1.5">
                            <Ubin nama={p.nama} kategori={p.kategori} size={36} />
                          </span>
                          <span className="flex flex-col items-end gap-1">
                            {lihatLaba && <span className={cx('text-[10px] font-extrabold rounded-full px-2 py-0.5 num', m < 0 ? 'bg-danger-50 text-danger' : m < g.ambangMarginTipis ? 'bg-warn-50 text-warn-700' : 'bg-brand-50 text-brand-700')}>{formatPersen(m, 0)}</span>}
                            {p.stok != null && <span className={cx('text-[10px] font-extrabold rounded-full px-2 py-0.5 num', habis ? 'bg-danger text-white' : tipisStok ? 'bg-warn-50 text-warn-700' : 'bg-lagoon-50 text-lagoon-700')}>{habis ? 'Habis' : `Stok ${p.stok}`}</span>}
                          </span>
                        </span>
                        <span className="font-bold leading-snug line-clamp-2 text-[14px] text-ink">{p.nama}</span>
                        <span className="mt-auto flex items-center justify-between gap-2 pt-1">
                          <span className="num font-extrabold text-[15px] text-brand-700">{rp(hargaUntuk(p, k.channel))}</span>
                          <span className="grid place-items-center size-7 rounded-lg bg-brand-700 text-white shrink-0" aria-hidden="true"><Plus size={15} strokeWidth={2.8} /></span>
                        </span>
                        {q > 0 && <span className="absolute -top-2 -right-2 min-w-7 h-7 px-1.5 rounded-full bg-[#072A4D] text-white text-xs font-extrabold grid place-items-center num anim-pop shadow-md ring-2 ring-white" aria-hidden="true">{q}</span>}
                      </button>
                    );
                  })}
                </div>
              )}
              <p className="hidden lg:block text-xs text-muted mt-4">Pintasan: <kbd className="font-sans">/</kbd> cari/scan · <kbd className="font-sans">Enter</kbd> tambah hasil teratas · <kbd className="font-sans">Ctrl+Enter</kbd> bayar · <kbd className="font-sans">Ctrl+Shift+L</kbd> kunci</p>
            </div>
          </section>

          {/* Panel keranjang (tablet lanskap & desktop) */}
          <aside className="hidden lg:flex w-[400px] shrink-0 border-l border-line bg-card flex-col min-h-0" aria-label="Keranjang">
            <div className="flex-1 min-h-0 overflow-y-auto p-4"><IsiKeranjang {...panel} /></div>
            <div className="border-t border-line p-4 max-h-[55%] overflow-y-auto">
              <BagianBayar ringkas={ringkas} online={isOnline(k.channel)} channel={k.channel} metode={metode} setMetode={pilihMetode} uang={uang} setUang={setUang} kasbonForm={kasbonForm} setKasbonForm={setKasbonForm} today={tglHariIni} kosong={!k.items.length} onProses={proses} />
            </div>
          </aside>

          {/* Bar ringkas di HP & tablet potret */}
          <div className="lg:hidden fixed inset-x-0 bottom-[calc(68px+env(safe-area-inset-bottom))] md:bottom-0 md:left-[92px] z-20 px-3 pb-2 pointer-events-none">
            <div className="pointer-events-auto hero-samudra rounded-2xl flex items-center gap-2 p-2.5 pl-3.5">
              <button type="button" className="press flex-1 min-w-0 flex items-center gap-3 text-left min-h-12 rounded-xl" onClick={() => setSheet(true)} aria-label={`Buka keranjang, ${ringkas.jumlahItem} item, total ${rp(ringkas.omzet)}`}>
                <span className="relative grid place-items-center size-10 rounded-xl bg-white/15 text-white"><ShoppingCart size={20} aria-hidden="true" />
                  {ringkas.jumlahItem > 0 && <span className="absolute -top-1.5 -right-1.5 min-w-5 h-5 px-1 rounded-full bg-[#38BDF8] text-[#072A4D] text-[11px] font-extrabold grid place-items-center">{ringkas.jumlahItem}</span>}</span>
                <span className="min-w-0">
                  <span className="block text-xs text-[#E0F2FE] font-semibold">Keranjang ({ringkas.jumlahItem}){isOnline(k.channel) ? ` · ${LABEL_CHANNEL[k.channel]}` : ''}</span>
                  <span className="block num font-extrabold text-lg leading-tight text-white">{rp(ringkas.omzet)}</span>
                </span>
              </button>
              <button type="button" data-tour="bayar" className="press min-h-12 px-5 rounded-lg bg-white text-brand-700 font-extrabold text-sm disabled:opacity-45" onClick={mulaiBayarHP} disabled={!k.items.length}>{isOnline(k.channel) ? 'Simpan' : 'Bayar'}</button>
            </div>
          </div>
        </div>
      )}

      <Modal open={sheet} onClose={() => setSheet(false)} title={`Keranjang (${ringkas.jumlahItem})`} size="md"
        footer={<button type="button" className="btn-primary w-full min-h-14 text-base" disabled={!k.items.length} onClick={mulaiBayarHP}>{isOnline(k.channel) ? `Simpan Pesanan ${LABEL_CHANNEL[k.channel]}` : `Lanjut Bayar ${rp(ringkas.omzet)}`}</button>}>
        <IsiKeranjang {...panel} />
      </Modal>
      <Modal open={bayarSheet} onClose={() => setBayarSheet(false)} title="Pembayaran" size="md">
        <BagianBayar numpad ringkas={ringkas} online={false} channel={k.channel} metode={metode} setMetode={pilihMetode} uang={uang} setUang={setUang} kasbonForm={kasbonForm} setKasbonForm={setKasbonForm} today={tglHariIni} kosong={!k.items.length} onProses={proses} />
      </Modal>
      {struk && <Struk trx={struk.trx} sukses={struk.sukses} onClose={() => { setStruk(null); setTimeout(() => cariRef.current?.focus?.({ preventScroll: true }), 50); }} />}
      {modalShift && <ModalBukaShift shiftAktif={shiftAktif} modalBawaan={g.modalAwalLaci} today={tglHariIni} onClose={() => setModalShift(false)} />}
      {modalPetty && <ModalPettyCash today={tglHariIni} onClose={() => setModalPetty(false)} />}
      {modalSimpanBill && <ModalSimpanOpenBill openBills={openBills} catatanAwal={k.catatan} onClose={() => setModalSimpanBill(false)} />}
      {modalOpenBills && <ModalDaftarOpenBill list={openBills} onClose={() => setModalOpenBills(false)} onSplit={(pt) => { setModalOpenBills(false); setSplitTarget({ openBill: pt, items: pt.keranjang?.items || [], channel: pt.keranjang?.channel || 'offline' }); }} />}
      {splitTarget && <ModalSplitBill target={splitTarget} today={tglHariIni} onClose={() => setSplitTarget(null)} onSukses={(trx) => { setSplitTarget(null); setStruk({ trx, sukses: true }); }} />}
      <BarcodeScanner open={scanOpen} onClose={() => setScanOpen(false)} onDeteksi={prosesBarcode} contohProduk={produkBerBarcode} />
    </div>
  );
}

/* ---------------- Modal Simpan Open Bill (Meja / Nama Pelanggan) ---------------- */
function ModalSimpanOpenBill({ openBills, catatanAwal, onClose }) {
  const { jalankan, toast } = useApp();
  const [meja, setMeja] = useState('Meja 1');
  const [nama, setNama] = useState(catatanAwal || '');
  const adaDiMeja = openBills.find((b) => b.meja && b.meja.toLowerCase() === meja.trim().toLowerCase());
  const simpan = async (gabung = false) => {
    const r = await jalankan({ type: 'pesananTahan.simpan', meja: meja.trim(), namaPelanggan: nama.trim(), gabung });
    if (r.ok) {
      toast(gabung ? `Item ditambahkan ke Open Bill ${r.hasil.label}.` : `Open Bill "${r.hasil.label}" disimpan.`);
      onClose();
    }
  };
  return (
    <Modal open onClose={onClose} title="Simpan sebagai Open Bill" subtitle="Simpan pesanan meja atau pelanggan sebelum dibayar. Bisa di-Split Bill nanti." size="sm">
      <div className="space-y-3">
        <div>
          <p className="field-label">Pilih cepat nomor meja</p>
          <div className="flex flex-wrap gap-1.5">
            {MEJA_CEPAT.map((m) => {
              const isi = openBills.some((b) => b.meja?.toLowerCase() === m.toLowerCase());
              return <button key={m} type="button" className="chip text-xs" aria-pressed={meja === m} onClick={() => setMeja(m)}>{m}{isi ? ' •' : ''}</button>;
            })}
          </div>
        </div>
        <Field label="Nomor Meja / Label" htmlFor="ob-meja"><input id="ob-meja" className="input" maxLength={30} placeholder="mis. Meja 7 / Teras" value={meja} onChange={(e) => setMeja(e.target.value)} /></Field>
        <Field label="Nama Pelanggan (opsional)" htmlFor="ob-nama"><input id="ob-nama" className="input" maxLength={40} placeholder="mis. Kak Dila" value={nama} onChange={(e) => setNama(e.target.value)} /></Field>
        {adaDiMeja && (
          <p className="text-xs rounded-xl bg-brand-50 text-brand-700 p-3 font-semibold">
            {adaDiMeja.label} sudah punya Open Bill ({adaDiMeja.keranjang.items.length} menu). Anda bisa langsung menggabungkan item tambahan ini ke meja tersebut.
          </p>
        )}
        <div className="flex gap-2.5 pt-1">
          <button type="button" className="btn-outline flex-1" onClick={onClose}>Batal</button>
          {adaDiMeja ? (
            <button type="button" className="btn-primary flex-1" onClick={() => simpan(true)}>Gabung ke {meja}</button>
          ) : (
            <button type="button" className="btn-primary flex-1" onClick={() => simpan(false)}>Simpan Open Bill</button>
          )}
        </div>
      </div>
    </Modal>
  );
}

/* ---------------- Modal Daftar Open Bill Aktif ---------------- */
function ModalDaftarOpenBill({ list, onClose, onSplit }) {
  const { jalankan, toast } = useApp();
  const muat = async (pt) => {
    const r = await jalankan({ type: 'pesananTahan.muat', id: pt.id });
    if (r.ok) { toast(`Open Bill "${pt.label}" dimuat ke keranjang kasir.`); onClose(); }
  };
  const hapus = async (pt) => {
    const r = await jalankan({ type: 'pesananTahan.hapus', id: pt.id });
    if (r.ok) toast(`Open Bill "${pt.label}" dihapus.`, { tipe: 'info' });
  };
  return (
    <Modal open onClose={onClose} title={`Open Bill Aktif (${list.length})`} subtitle="Pesanan meja/pelanggan yang belum dibayar. Bisa dilanjutkan penuh atau Split Bill." size="md">
      {list.length === 0 ? <Kosong icon={UtensilsCrossed} judul="Belum ada Open Bill aktif" teks='Tambah menu di keranjang lalu ketuk "Open Bill" untuk menyimpan pesanan meja sebelum dibayar.' /> : (
        <ul className="space-y-3">
          {list.map((pt) => {
            const total = (pt.keranjang?.items || []).reduce((s, i) => s + i.harga * i.qty, 0);
            const qtyTotal = (pt.keranjang?.items || []).reduce((s, i) => s + i.qty, 0);
            return (
              <li key={pt.id} className="rounded-2xl border border-line p-3.5 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-extrabold truncate flex items-center gap-1.5">
                      {pt.meja && <span className="text-xs rounded-md bg-brand-50 text-brand-700 px-2 py-0.5">{pt.meja}</span>}
                      <span>{pt.namaPelanggan || pt.label}</span>
                    </p>
                    <p className="text-xs text-muted mt-0.5">{qtyTotal} item · dibuka {formatWaktu(pt.waktu)}</p>
                  </div>
                  <p className="num font-extrabold text-base">{rp(total)}</p>
                </div>
                <p className="text-xs text-muted bg-soft/70 rounded-xl px-3 py-2">{(pt.keranjang?.items || []).map((i) => `${i.qty}× ${i.nama}`).join(', ')}</p>
                <div className="flex flex-wrap gap-2">
                  <button type="button" className="btn-primary min-h-10 px-3 text-xs sm:text-sm flex-1" onClick={() => muat(pt)}><PlayCircle size={15} />Bayar Semua / Edit</button>
                  <button type="button" className="btn-outline min-h-10 px-3 text-xs sm:text-sm flex-1" onClick={() => onSplit(pt)}><Split size={15} />Split Bill</button>
                  <button type="button" className="btn-icon text-danger hover:bg-danger-50" aria-label={`Hapus ${pt.label}`} onClick={() => hapus(pt)}><Trash2 size={17} /></button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Modal>
  );
}

/* ---------------- Modal Split Bill (Pecah per Item atau Bagi Rata) ---------------- */
function ModalSplitBill({ target, today, onClose, onSukses }) {
  const { jalankan, toast } = useApp();
  const [modeSplit, setModeSplit] = useState('item'); // 'item' | 'rata'
  const [jumlahOrang, setJumlahOrang] = useState(2);
  const [pilih, setPilih] = useState(() => Object.fromEntries(target.items.map((i) => [i.produkId, Math.min(1, i.qty)])));
  const [metode, setMetode] = useState('tunai');
  const [uang, setUang] = useState(0);
  const [noWa, setNoWa] = useState('');
  const [err, setErr] = useState('');

  const totalSemua = target.items.reduce((s, i) => s + i.harga * i.qty, 0);
  const itemsTerpilih = target.items
    .map((i) => ({ ...i, qty: Math.min(i.qty, Math.max(0, pilih[i.produkId] || 0)) }))
    .filter((i) => i.qty > 0);
  const totalSplit = itemsTerpilih.reduce((s, i) => s + i.harga * i.qty, 0);
  const perOrang = Math.ceil(totalSemua / Math.max(2, jumlahOrang));

  const bayarSplit = async (uangPas = false) => {
    if (!itemsTerpilih.length) { setErr('Pilih minimal 1 item untuk dibayar.'); return; }
    const nom = uangPas ? totalSplit : uang;
    if (metode === 'tunai' && nom < totalSplit) { setErr(`Uang diterima masih kurang ${rp(totalSplit - nom)}.`); return; }
    const r = await jalankan({
      type: 'transaksi.buat',
      metodeBayar: metode,
      uangDiterima: metode === 'tunai' ? nom : 0,
      itemsOverride: itemsTerpilih,
      openBillId: target.openBill?.id || null,
      meja: target.openBill?.meja || '',
      ...(noWa.trim() ? { pelanggan: { noWa: noWa.trim() } } : {}),
    });
    if (!r.ok) return;
    toast(`Split Bill ${rp(totalSplit)} lunas! Sisa item tetap tersimpan.`);
    onSukses(r.hasil);
  };

  return (
    <Modal open onClose={onClose} title={`Split Bill${target.openBill ? ` · ${target.openBill.label}` : ''}`} subtitle={`Total tagihan penuh: ${rp(totalSemua)}`} size="md">
      <div className="space-y-4">
        <Segmen label="Mode Split Bill" value={modeSplit} onChange={setModeSplit} className="w-full"
          opsi={[{ value: 'item', label: 'Pecah per Item (Bayar Terpisah)' }, { value: 'rata', label: 'Hitung Bagi Rata' }]} />

        {modeSplit === 'rata' ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold flex items-center gap-1.5"><Users size={16} />Dibagi untuk:</span>
              {[2, 3, 4, 5, 6].map((n) => <button key={n} type="button" className="chip" aria-pressed={jumlahOrang === n} onClick={() => setJumlahOrang(n)}>{n} Orang</button>)}
            </div>
            <div className="rounded-2xl bg-gradient-to-br from-[#0369A1] to-[#0284C7] text-white p-4 text-center">
              <p className="text-xs font-semibold text-white/80">Tagihan per orang ({jumlahOrang} orang)</p>
              <p className="num text-3xl font-extrabold mt-1">{rp(perOrang)}</p>
              <p className="text-xs text-white/80 mt-1">Dari total {rp(totalSemua)} (dibulatkan ke atas per orang)</p>
            </div>
            <p className="text-xs text-muted">Tip: untuk mencatat pembayaran terpisah dengan struk masing-masing, pilih tab <b>Pecah per Item</b> di atas.</p>
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-xs text-muted">Pilih jumlah item yang dibayar pelanggan ini. Item yang belum dipilih tetap tersimpan di {target.openBill ? 'Open Bill' : 'keranjang'}.</p>
            <ul className="divide-y divide-line rounded-2xl border border-line">
              {target.items.map((it) => {
                const q = pilih[it.produkId] || 0;
                return (
                  <li key={it.produkId} className="flex items-center gap-2.5 p-3">
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-sm truncate">{it.nama}</p>
                      <p className="text-xs text-muted num">{rp(it.harga)} · tersedia {it.qty}</p>
                    </div>
                    <div className="flex items-center rounded-xl border border-line-strong">
                      <button type="button" className="press grid place-items-center size-10" disabled={q <= 0} onClick={() => { setPilih((p) => ({ ...p, [it.produkId]: Math.max(0, q - 1) })); setErr(''); }}><Minus size={15} /></button>
                      <span className="w-8 text-center num font-bold text-sm">{q}</span>
                      <button type="button" className="press grid place-items-center size-10" disabled={q >= it.qty} onClick={() => { setPilih((p) => ({ ...p, [it.produkId]: Math.min(it.qty, q + 1) })); setErr(''); }}><Plus size={15} /></button>
                    </div>
                  </li>
                );
              })}
            </ul>
            <div className="rounded-xl bg-soft p-3 flex justify-between items-baseline">
              <span className="text-sm font-bold">Total Bagian Ini</span>
              <span className="num text-xl font-extrabold text-brand-700">{rp(totalSplit)}</span>
            </div>
            <Segmen label="Metode bayar split" value={metode} onChange={setMetode} className="w-full" opsi={[{ value: 'tunai', label: 'Tunai' }, { value: 'qris', label: 'QRIS' }]} />
            {metode === 'tunai' && (
              <div className="flex gap-2 items-end">
                <Field label="Uang diterima" htmlFor="sp-uang" className="flex-1"><InputUang id="sp-uang" value={uang} onChange={(v) => { setUang(v); setErr(''); }} /></Field>
                <button type="button" className="btn-outline min-h-12 px-3 text-sm" disabled={!totalSplit} onClick={() => bayarSplit(true)}>Uang Pas</button>
              </div>
            )}
            <Field label="No. WA Pelanggan untuk Stamp (opsional)" htmlFor="sp-wa"><input id="sp-wa" className="input num" inputMode="tel" placeholder="0812..." value={noWa} onChange={(e) => setNoWa(e.target.value.slice(0, 20))} /></Field>
            {err && <p className="text-sm font-semibold text-danger" role="alert">{err}</p>}
            <button type="button" className="btn-primary w-full min-h-14" disabled={!totalSplit || (metode === 'tunai' && uang < totalSplit)} onClick={() => bayarSplit(false)}>Bayar Split {rp(totalSplit)}</button>
          </div>
        )}
      </div>
    </Modal>
  );
}

/* ---------------- Modal Buka Shift Kasir ---------------- */
function ModalBukaShift({ shiftAktif, modalBawaan, today, onClose }) {
  const { jalankan, toast } = useApp();
  const [modalAwal, setModalAwal] = useState(shiftAktif?.modalAwal ?? modalBawaan ?? 100000);
  const [catatan, setCatatan] = useState(shiftAktif?.catatanBuka || '');
  const simpan = async () => {
    const r = await jalankan({ type: 'shift.buka', tanggal: today, modalAwal, catatanBuka: catatan });
    if (r.ok) { toast(`Shift kasir dibuka dengan modal laci ${rp(modalAwal)}.`); onClose(); }
  };
  return (
    <Modal open onClose={onClose} title={shiftAktif ? 'Shift Kasir Hari Ini Aktif' : 'Buka Shift Kasir'} subtitle="Catat modal awal (uang kembalian) di laci saat mulai berjualan." size="sm"
      footer={<div className="flex gap-3"><button type="button" className="btn-outline flex-1" onClick={onClose}>Batal</button><button type="button" className="btn-primary flex-1" onClick={simpan}>{shiftAktif ? 'Perbarui Modal Shift' : 'Buka Shift'}</button></div>}>
      <div className="space-y-3">
        {shiftAktif && <p className="text-xs rounded-xl bg-brand-50 text-brand-700 p-3 font-semibold">Dibuka pukul {formatWaktu(shiftAktif.waktuBuka)} oleh {shiftAktif.olehBuka === 'kasir' ? 'Kasir' : 'Pemilik'}.</p>}
        <Field label="Modal awal di laci" htmlFor="sh-modal"><InputUang id="sh-modal" value={modalAwal} onChange={setModalAwal} /></Field>
        <div className="flex flex-wrap gap-2">
          {[50000, 100000, 150000, 200000, 300000, 500000].map((v) => <button key={v} type="button" className="chip num" aria-pressed={modalAwal === v} onClick={() => setModalAwal(v)}>{rp(v)}</button>)}
        </div>
        <Field label="Catatan shift (opsional)" htmlFor="sh-cat"><input id="sh-cat" className="input" maxLength={120} placeholder="mis. Shift pagi, kasir Rina" value={catatan} onChange={(e) => setCatatan(e.target.value)} /></Field>
      </div>
    </Modal>
  );
}

/* ---------------- Modal Petty Cash (Kas Masuk / Keluar Laci) ---------------- */
function ModalPettyCash({ today, onClose }) {
  const { jalankan, toast } = useApp();
  const [jenis, setJenis] = useState('keluar');
  const [kategori, setKategori] = useState(KATEGORI_KAS_KELUAR[0]);
  const [keterangan, setKeterangan] = useState('');
  const [nominal, setNominal] = useState(0);
  const [err, setErr] = useState('');
  const daftarKat = jenis === 'masuk' ? KATEGORI_KAS_MASUK : KATEGORI_KAS_KELUAR;
  const gantiJenis = (j) => { setJenis(j); setKategori((j === 'masuk' ? KATEGORI_KAS_MASUK : KATEGORI_KAS_KELUAR)[0]); };
  const simpan = async (e) => {
    e.preventDefault();
    if (!keterangan.trim()) { setErr('Tulis keterangan singkat (mis. Beli plastik kresek).'); return; }
    if (nominal <= 0) { setErr('Nominal harus lebih dari Rp 0.'); return; }
    const r = await jalankan({ type: 'kasLaci.tambah', kas: { tanggal: today, jenis, kategori, keterangan, nominal } });
    if (r.ok) { toast(`${jenis === 'masuk' ? 'Kas masuk' : 'Petty cash keluar'} ${rp(nominal)} dicatat & otomatis masuk Pembukuan.`); onClose(); }
  };
  return (
    <Modal open onClose={onClose} title="Arus Kas Laci (Petty Cash)" subtitle="Catat uang masuk/keluar mendadak dari laci agar saldo fisik saat tutup kasir tetap cocok." size="sm">
      <form onSubmit={simpan} className="space-y-3" noValidate>
        <Segmen label="Jenis arus kas" value={jenis} onChange={gantiJenis} className="w-full" opsi={[{ value: 'keluar', label: 'Kas Keluar (Laci)' }, { value: 'masuk', label: 'Kas Masuk (Laci)' }]} />
        <div>
          <p className="field-label">Pilih cepat</p>
          <div className="flex flex-wrap gap-1.5">
            {daftarKat.map((c) => <button key={c} type="button" className="chip text-xs" aria-pressed={kategori === c} onClick={() => { setKategori(c); if (!keterangan) setKeterangan(c); }}>{c}</button>)}
          </div>
        </div>
        <Field label="Keterangan" htmlFor="pc-ket"><input id="pc-ket" className="input" maxLength={120} placeholder={jenis === 'keluar' ? 'mis. Beli es batu & plastik' : 'mis. Tambah uang receh kembalian'} value={keterangan} onChange={(e) => { setKeterangan(e.target.value); setErr(''); }} /></Field>
        <Field label="Nominal" htmlFor="pc-nom"><InputUang id="pc-nom" value={nominal} onChange={(v) => { setNominal(v); setErr(''); }} /></Field>
        {err && <p className="text-sm font-semibold text-danger" role="alert">{err}</p>}
        <div className="flex gap-3 pt-1">
          <button type="button" className="btn-outline flex-1" onClick={onClose}>Batal</button>
          <button type="submit" className="btn-primary flex-1">{jenis === 'masuk' ? <ArrowDownLeft size={17} /> : <ArrowUpRight size={17} />}Simpan</button>
        </div>
      </form>
    </Modal>
  );
}

/* ---------------- Isi keranjang ---------------- */
function IsiKeranjang({ k, setK, ringkas, ubahQty, hapusItem, gantiChannel, lihatLaba, g, pelangganList, pelangganForm, setPelangganForm, bukaSimpanBill, bukaSplitKeranjang }) {
  const online = isOnline(k.channel);
  const [diskonBuka, setDiskonBuka] = useState(!!k.diskon?.nilai);
  const [catatanBuka, setCatatanBuka] = useState(!!k.catatan);
  const [crmBuka, setCrmBuka] = useState(!!pelangganForm.noWa);
  const lewatBatas = !online && ringkas.persenDiskon > g.batasDiskonKasir + 1e-9;

  const cocokPlg = useMemo(() => {
    const q = pelangganForm.noWa.replace(/\D/g, '');
    if (!q) return pelangganList.slice(0, 3);
    const qNorm = q.startsWith('0') ? `62${q.slice(1)}` : q;
    return pelangganList.filter((p) => p.noWa.includes(qNorm) || p.nama.toLowerCase().includes(pelangganForm.noWa.toLowerCase())).slice(0, 3);
  }, [pelangganList, pelangganForm.noWa]);

  return (
    <div>
      <p className="text-sm font-semibold mb-2" id="lbl-channel">Pesanan dari</p>
      <div className="grid grid-cols-4 gap-1.5" role="radiogroup" aria-labelledby="lbl-channel">
        {CHANNELS.map((c) => (
          <button key={c} type="button" role="radio" aria-checked={k.channel === c} onClick={() => gantiChannel(c)}
            className={cx('press min-h-11 rounded-lg border text-[12px] font-bold px-1', k.channel === c ? 'bg-ink text-white border-ink' : 'bg-card border-line-strong text-ink hover:bg-soft')}>{LABEL_CHANNEL[c]}</button>
        ))}
      </div>
      {online && <Field label="Kode order aplikasi (opsional)" htmlFor="kode-order" className="mt-3"><input id="kode-order" className="input" placeholder="mis. GF-48213" value={k.kodeOrder} maxLength={30} onChange={(e) => setK((kk) => ({ ...kk, kodeOrder: e.target.value }))} /></Field>}
      <div className="mt-4">
        {k.items.length === 0 ? (
          <Kosong icon={ShoppingCart} judul="Keranjang kosong" teks="Ketuk produk atau scan barcode untuk mulai jualan." />
        ) : (
          <ul className="space-y-2" aria-label="Isi keranjang">{k.items.map((it) => <BarisItem key={it.produkId} it={it} ubahQty={ubahQty} hapusItem={hapusItem} />)}</ul>
        )}
      </div>
      {k.items.length > 0 && (
        <>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {!online && <button type="button" className="chip text-xs" aria-pressed={diskonBuka} onClick={() => setDiskonBuka((b) => !b)}><Percent size={14} aria-hidden="true" />Diskon</button>}
            {!online && <button type="button" className="chip text-xs" aria-pressed={crmBuka} onClick={() => setCrmBuka((b) => !b)}><Award size={14} aria-hidden="true" />Stamp WA</button>}
            <button type="button" className="chip text-xs" aria-pressed={catatanBuka} onClick={() => setCatatanBuka((b) => !b)}><StickyNote size={14} aria-hidden="true" />Catatan</button>
            {!online && <button type="button" className="chip text-xs" onClick={bukaSimpanBill}><UtensilsCrossed size={14} aria-hidden="true" />Open Bill</button>}
            {!online && ringkas.jumlahItem > 1 && <button type="button" className="chip text-xs" onClick={bukaSplitKeranjang}><Split size={14} aria-hidden="true" />Split Bill</button>}
          </div>
          {crmBuka && !online && (
            <div className="mt-3 rounded-xl border border-brand-100 bg-brand-50/60 p-3 space-y-2">
              <p className="text-xs font-bold text-brand-700 flex items-center gap-1"><Award size={14} />Catat No. HP untuk Kartu Stamp (+1 stamp otomatis)</p>
              <div className="grid grid-cols-2 gap-2">
                <input className="input min-h-10 text-sm num" inputMode="tel" placeholder="No. WA 0812…" value={pelangganForm.noWa} onChange={(e) => setPelangganForm((x) => ({ ...x, noWa: e.target.value.slice(0, 20) }))} />
                <input className="input min-h-10 text-sm" maxLength={40} placeholder="Nama (opsional)" value={pelangganForm.nama} onChange={(e) => setPelangganForm((x) => ({ ...x, nama: e.target.value }))} />
              </div>
              {cocokPlg.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {cocokPlg.map((p) => (
                    <button key={p.id} type="button" className="text-[11px] font-semibold rounded-full bg-white border border-brand-100 px-2.5 py-1 hover:bg-brand-50"
                      onClick={() => setPelangganForm({ noWa: p.noWa, nama: p.nama })}>{p.nama} ({p.stamp}/{g.targetStamp || 10})</button>
                  ))}
                </div>
              )}
            </div>
          )}
          {diskonBuka && !online && (
            <div className="mt-3">
              <div className="flex gap-2 items-end">
                <Field label="Diskon" htmlFor="diskon" className="flex-1">
                  {k.diskon.tipe === 'persen' ? (
                    <div className="relative"><input id="diskon" inputMode="numeric" className="input num pr-10" value={k.diskon.nilai || ''} onChange={(e) => setK((kk) => ({ ...kk, diskon: { tipe: 'persen', nilai: Math.min(100, toMoney(e.target.value)) } }))} /><span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-muted font-semibold">%</span></div>
                  ) : <InputUang id="diskon" value={k.diskon.nilai} onChange={(v) => setK((kk) => ({ ...kk, diskon: { tipe: 'rp', nilai: v } }))} />}
                </Field>
                <Segmen label="Jenis diskon" value={k.diskon.tipe} onChange={(t) => setK((kk) => ({ ...kk, diskon: { tipe: t, nilai: 0 } }))} opsi={[{ value: 'rp', label: 'Rp' }, { value: 'persen', label: '%' }]} />
              </div>
              <p className={cx('field-help', lewatBatas && 'text-warn-700 font-semibold')}>{lewatBatas ? `Di atas batas kasir ${g.batasDiskonKasir}%: perlu persetujuan PIN Pemilik saat bayar.` : `Tidak bisa melebihi subtotal. Batas diskon kasir ${g.batasDiskonKasir}%.`}</p>
            </div>
          )}
          {catatanBuka && <Field label="Catatan / nama pelanggan" htmlFor="catatan" className="mt-3"><input id="catatan" className="input" maxLength={200} placeholder="mis. Bu Rina, es sedikit" value={k.catatan} onChange={(e) => setK((kk) => ({ ...kk, catatan: e.target.value }))} /></Field>}
          <dl className="mt-4 pt-3 border-t border-line space-y-1 text-sm">
            <div className="flex justify-between"><dt className="text-muted">Subtotal</dt><dd className="num">{rp(ringkas.subtotal)}</dd></div>
            <div className="flex justify-between"><dt className="text-muted">Diskon</dt><dd className="num">{ringkas.diskon ? `-${rp(ringkas.diskon)}` : rp(0)}</dd></div>
            {online && <div className="flex justify-between text-warn-700"><dt>Potongan aplikasi ({formatPersen(ringkas.komisiRate * 100, 0)}) <Bantu teks={ISTILAH.komisi} /></dt><dd className="num">-{rp(ringkas.komisi)}</dd></div>}
            {lihatLaba && <div className="flex justify-between"><dt className="text-muted">Estimasi modal (HPP) <Bantu teks={ISTILAH.hpp} /></dt><dd className="num">{rp(ringkas.hpp)}</dd></div>}
            {lihatLaba && <div className="flex justify-between"><dt className="text-muted">Estimasi untung</dt><dd className={cx('num font-semibold', ringkas.laba < 0 ? 'text-danger' : 'text-brand-700')}>{rp(ringkas.laba)}</dd></div>}
          </dl>
        </>
      )}
    </div>
  );
}

/** Baris item: stepper -/+, tombol hapus terlihat, dan geser ke kiri untuk hapus. */
function BarisItem({ it, ubahQty, hapusItem }) {
  const [dx, setDx] = useState(0);
  const awal = useRef(null);
  const onDown = (e) => { if (e.target.closest('button')) return; awal.current = { x: e.clientX, y: e.clientY }; };
  const onMove = (e) => {
    if (!awal.current) return;
    const d = e.clientX - awal.current.x;
    if (Math.abs(e.clientY - awal.current.y) > 24 && Math.abs(d) < 24) { awal.current = null; setDx(0); return; }
    setDx(Math.min(0, Math.max(-140, d)));
  };
  const onUp = () => { if (dx < -90) hapusItem(it.produkId); awal.current = null; setDx(0); };
  return (
    <li className="relative overflow-hidden rounded-xl">
      <div className="absolute inset-0 bg-danger flex items-center justify-end pr-5 text-white font-bold gap-2" aria-hidden="true"><Trash2 size={18} />Hapus</div>
      <div className="relative bg-card border border-line rounded-xl p-2.5 flex items-center gap-2 touch-pan-y" style={{ transform: `translateX(${dx}px)`, transition: awal.current ? 'none' : 'transform 160ms' }}
        onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
        <div className="flex-1 min-w-0">
          <p className="font-semibold leading-snug truncate">{it.nama}</p>
          <p className="text-sm text-muted tabular-nums">{rp(it.harga)} × {it.qty} = <b className="text-ink whitespace-nowrap">{rp(it.harga * it.qty)}</b></p>
        </div>
        <div className="flex items-center rounded-xl border border-line-strong">
          <button type="button" className="press grid place-items-center size-11 rounded-l-xl hover:bg-soft disabled:opacity-40" onClick={() => ubahQty(it.produkId, -1)} disabled={it.qty <= 1} aria-label={`Kurangi ${it.nama}`}><Minus size={18} /></button>
          <span className="w-8 text-center num font-bold">{it.qty}</span>
          <button type="button" className="press grid place-items-center size-11 rounded-r-xl hover:bg-soft" onClick={() => ubahQty(it.produkId, 1)} aria-label={`Tambah ${it.nama}`}><Plus size={18} /></button>
        </div>
        <button type="button" className="press grid place-items-center size-11 rounded-xl border border-danger text-danger hover:bg-danger-50" onClick={() => hapusItem(it.produkId)} aria-label={`Hapus ${it.nama} dari keranjang`}><Trash2 size={18} /></button>
      </div>
    </li>
  );
}

/* ---------------- Bagian bayar: Tunai, QRIS, atau Kasbon (Piutang Pelanggan) ---------------- */
function BagianBayar({ ringkas, online, channel, metode, setMetode, uang, setUang, kasbonForm, setKasbonForm, today, kosong, onProses, numpad = false }) {
  const total = ringkas.omzet;
  const kurang = total - uang;
  const uangRef = useRef(uang);
  uangRef.current = uang;
  const set = (v) => { const n = Math.min(Math.max(0, v), 100_000_000); uangRef.current = n; setUang(n); };
  const tombol = useRef(null);
  tombol.current = (e) => {
    if (!numpad || metode !== 'tunai' || e.target.closest?.('input,textarea')) return;
    if (/^\d$/.test(e.key)) set(Number(String(uangRef.current) + e.key));
    else if (e.key === 'Backspace') set(Math.floor(uangRef.current / 10));
    else if (e.key === 'Enter' && !e.target.closest?.('button')) { e.preventDefault(); onProses(); }
  };
  useEffect(() => { const f = (e) => tombol.current(e); window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f); }, []);

  if (online) {
    return (
      <div>
        <div className="flex justify-between items-baseline"><span className="font-bold">Total</span><span className="num text-2xl font-extrabold">{rp(total)}</span></div>
        <p className="text-sm text-muted mt-1">Dibayar lewat aplikasi; uang masuk ke akun {LABEL_CHANNEL[channel]}, bukan ke laci.</p>
        <button type="button" data-tour="bayar" className="btn-primary w-full min-h-14 mt-3 text-base" disabled={kosong} onClick={() => onProses()}>Simpan Pesanan {LABEL_CHANNEL[channel]}</button>
      </div>
    );
  }
  const tunaiKurang = metode === 'tunai' && uang > 0 && uang < total;
  const sisaKasbon = Math.max(0, total - (kasbonForm.dp || 0));
  return (
    <div>
      <div className="flex justify-between items-baseline"><span className="font-bold">Total</span><span className="num text-3xl font-extrabold">{rp(total)}</span></div>
      <Segmen value={metode} onChange={setMetode} label="Metode pembayaran" className="w-full my-3" opsi={[{ value: 'tunai', label: 'Tunai' }, { value: 'qris', label: 'QRIS' }, { value: 'kasbon', label: 'Kasbon' }]} />
      {metode === 'tunai' ? (
        <>
          {numpad ? (
            <div className={cx('rounded-2xl border-2 p-3 flex items-center justify-between gap-3', tunaiKurang ? 'border-danger' : 'border-line')}>
              <span className="text-sm font-semibold text-muted" id="lbl-uang">Uang diterima</span>
              <span className="num text-3xl font-extrabold" aria-labelledby="lbl-uang" aria-live="polite">{rp(uang)}</span>
            </div>
          ) : (
            <Field label="Uang diterima" htmlFor="uang-diterima"><InputUang id="uang-diterima" value={uang} onChange={set} invalid={tunaiKurang} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); onProses(); } }} /></Field>
          )}
          <div className="flex flex-wrap gap-2 mt-3">
            <button type="button" className="press min-h-12 px-4 rounded-xl bg-brand-700 text-white font-bold disabled:opacity-50" disabled={kosong} onClick={() => onProses(true)}>Uang Pas<span className="sr-only"> (langsung bayar)</span></button>
            {NOMINAL_CEPAT.map((s) => <button key={s} type="button" className="chip min-h-12 num" onClick={() => set(s)}>{rp(s)}</button>)}
          </div>
          <p className={cx('mt-2 min-h-6 text-sm font-semibold text-right', tunaiKurang ? 'text-danger' : uang >= total && uang > 0 ? 'text-brand-700' : 'text-muted')} role="status" aria-live="polite">
            {kosong ? '' : uang === 0 ? '"Uang Pas" langsung menyelesaikan pembayaran.' : uang >= total ? `Kembalian ${rp(uang - total)}` : `Kurang ${rp(kurang)}`}
          </p>
          {numpad && <><Numpad onDigit={(d) => set(Number(String(uangRef.current) + d))} onHapus={() => set(Math.floor(uangRef.current / 10))} kiriBawah={() => set(uangRef.current * 1000)} labelKiri="000" /><button type="button" className="btn-ghost w-full mt-1 min-h-10 text-sm text-muted" onClick={() => set(0)}>Kosongkan</button></>}
          <button type="button" data-tour={numpad ? undefined : 'bayar'} className="btn-primary w-full min-h-14 mt-3 text-base" disabled={kosong || uang < total} onClick={() => onProses()}>Proses & Bayar</button>
          {kosong && <p className="field-help text-center">Tambahkan produk ke keranjang dulu.</p>}
        </>
      ) : metode === 'qris' ? (
        <>
          <div className="rounded-2xl border border-line p-5 text-center relative">
            <span className="absolute top-2 right-2 text-[11px] font-bold rounded-md bg-soft text-muted px-2 py-0.5">Simulasi</span>
            <QrCode size={56} className="mx-auto" aria-hidden="true" />
            <p className="font-bold mt-2">Menunggu pembayaran QRIS</p>
            <p className="num text-3xl font-extrabold mt-1">{rp(total)}</p>
            <p className="text-sm text-muted mt-1">Tunjukkan QRIS toko. Ketuk tombol setelah notifikasi uang masuk muncul di aplikasi bank/e-wallet.</p>
          </div>
          <button type="button" data-tour={numpad ? undefined : 'bayar'} className="btn-primary w-full min-h-14 mt-3 text-base" disabled={kosong} onClick={() => onProses()}>Pembayaran sudah masuk</button>
        </>
      ) : (
        <div className="space-y-2.5">
          <div className="rounded-xl bg-warn-50 border border-warn-100 p-3 text-xs text-warn-700 font-semibold flex items-center gap-2">
            <BookOpenCheck size={16} className="shrink-0" aria-hidden="true" />Otomatis tercatat di Buku Kasbon & Pembukuan. Bisa kirim pengingat WA.
          </div>
          <Field label="Nama pelanggan (wajib)" htmlFor="kb-nama"><input id="kb-nama" className="input" maxLength={40} placeholder="mis. Pak Budi / Bu Rina" value={kasbonForm.namaPihak} onChange={(e) => setKasbonForm((x) => ({ ...x, namaPihak: e.target.value }))} /></Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label="No. WA (opsional)" htmlFor="kb-wa"><input id="kb-wa" className="input num" inputMode="tel" placeholder="0812..." value={kasbonForm.noWa} onChange={(e) => setKasbonForm((x) => ({ ...x, noWa: e.target.value.slice(0, 20) }))} /></Field>
            <Field label="Jatuh tempo" htmlFor="kb-jt"><input id="kb-jt" type="date" className="input" min={today} value={kasbonForm.jatuhTempo} onChange={(e) => setKasbonForm((x) => ({ ...x, jatuhTempo: e.target.value }))} /></Field>
          </div>
          <Field label="DP / Uang muka (opsional)" htmlFor="kb-dp"><InputUang id="kb-dp" value={kasbonForm.dp} onChange={(v) => setKasbonForm((x) => ({ ...x, dp: Math.min(total, v) }))} /></Field>
          <div className="flex justify-between text-sm font-bold pt-1">
            <span className="text-muted">Sisa tagihan kasbon</span>
            <span className="num text-warn-700">{rp(sisaKasbon)}</span>
          </div>
          <button type="button" className="btn-primary w-full min-h-14 text-base" disabled={kosong || !kasbonForm.namaPihak.trim()} onClick={() => onProses()}>Catat Kasbon {rp(sisaKasbon)}</button>
        </div>
      )}
    </div>
  );
}

/* ---------------- Pesanan Online (Omnichannel Hub) ---------------- */
const ALASAN = ['Stok habis', 'Toko tutup', 'Lainnya'];

function PesananOnline({ lihatLaba, setStruk }) {
  const { data, jalankan, toast } = useApp();
  const g = data.pengaturan;
  const [sub, setSub] = useState('menunggu');
  const [, detak] = useState(0);
  const [tolak, setTolak] = useState(null);
  const [alasan, setAlasan] = useState('');
  const [lain, setLain] = useState('');
  useEffect(() => { const t = setInterval(() => detak((n) => n + 1), 30000); return () => clearInterval(t); }, []);
  const menunggu = data.pesanan.filter((p) => p.status === 'menunggu').sort((a, b) => a.waktuMasuk.localeCompare(b.waktuMasuk));
  const riwayat = data.pesanan.filter((p) => p.status !== 'menunggu').sort((a, b) => b.waktuMasuk.localeCompare(a.waktuMasuk)).slice(0, 50);
  const today = todayKey();
  const autoOn = g.autoTerimaOnline === true;
  const autoCh = g.autoTerimaChannel || { gofood: true, grabfood: true, shopeefood: true };

  const toggleAuto = async (aktif) => {
    const r = await jalankan({ type: 'pengaturan.ubah', patch: { autoTerimaOnline: aktif } });
    if (!r.ok) return;
    toast(aktif ? 'Auto terima orderan online diaktifkan.' : 'Auto terima orderan online dimatikan.', { tipe: aktif ? 'sukses' : 'info' });
  };
  const toggleChannelAuto = async (ch) => {
    const baru = { ...autoCh, [ch]: autoCh[ch] === false };
    await jalankan({ type: 'pengaturan.ubah', patch: { autoTerimaChannel: baru } });
  };
  const terimaSemua = async () => {
    const r = await jalankan({ type: 'pesanan.terimaSemua' });
    if (!r.ok) return;
    const { jumlah, dilewatiStok } = r.hasil;
    toast(dilewatiStok ? `${jumlah} pesanan diterima. ${dilewatiStok} tetap menunggu karena stok tidak cukup.` : `${jumlah} pesanan online berhasil diterima semua.`);
  };

  const terima = async (ps) => {
    const r = await jalankan({ type: 'pesanan.terima', id: ps.id });
    if (!r.ok) return;
    toast('Pesanan diterima. Struk siap dikirim atau dicetak.');
    setStruk({ trx: r.hasil, sukses: true });
  };
  const konfirmTolak = async () => {
    const a = alasan === 'Lainnya' ? lain.trim() : alasan;
    if (!a) return;
    const r = await jalankan({ type: 'pesanan.tolak', id: tolak.id, alasan: alasan === 'Lainnya' ? `Lainnya: ${a}` : a });
    if (!r.ok) return;
    toast(`Pesanan ${tolak.kodeOrder} ditolak.`, { tipe: 'info' });
    setTolak(null); setAlasan(''); setLain('');
  };

  return (
    <div className="px-3 md:px-5 py-4 pb-10 max-w-3xl w-full space-y-4">
      {/* Panel Kontrol Auto Terima Orderan Online */}
      <section className={cx('card p-4 space-y-3', autoOn && 'border-lagoon-700/50 bg-lagoon-50/35')} aria-label="Auto terima orderan online">
        <label className="flex items-start gap-3 cursor-pointer">
          <span className={cx('grid place-items-center size-10 rounded-xl shrink-0', autoOn ? 'bg-lagoon-700 text-white' : 'bg-soft text-brand-700')}>
            <Zap size={19} aria-hidden="true" />
          </span>
          <span className="flex-1 min-w-0">
            <span className="font-extrabold text-sm text-ink flex items-center gap-2 flex-wrap">
              Auto Terima Orderan Online
              <span className={cx('text-[11px] font-extrabold rounded-md px-2 py-0.5', autoOn ? 'bg-lagoon-50 text-lagoon-700' : 'bg-soft text-muted')}>
                {autoOn ? 'AKTIF' : 'NONAKTIF'}
              </span>
            </span>
            <span className="block text-xs text-muted mt-0.5 leading-relaxed">
              Pesanan masuk langsung diterima, stok dipotong, dan tercatat ke pembukuan otomatis. Jika stok tidak cukup, pesanan tetap masuk antrean manual.
            </span>
          </span>
          <input type="checkbox" role="switch" className="peer sr-only" checked={autoOn} onChange={(e) => toggleAuto(e.target.checked)} />
          <span aria-hidden="true" className="relative mt-1 w-12 h-7 rounded-full bg-line-strong peer-checked:bg-lagoon-700 transition-colors shrink-0 after:absolute after:top-1 after:left-1 after:size-5 after:rounded-full after:bg-white after:shadow after:transition-transform peer-checked:after:translate-x-5" />
        </label>

        {autoOn && (
          <div className="pt-2.5 border-t border-line flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-muted mr-1">Platform aktif:</span>
            {['gofood', 'grabfood', 'shopeefood'].map((ch) => {
              const on = autoCh[ch] !== false;
              return (
                <button key={ch} type="button" className="chip text-xs min-h-9 px-3" aria-pressed={on} onClick={() => toggleChannelAuto(ch)}>
                  {LABEL_CHANNEL[ch]}
                </button>
              );
            })}
          </div>
        )}
      </section>

      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Pesanan online">
        <button type="button" className="chip" aria-pressed={sub === 'menunggu'} onClick={() => setSub('menunggu')}><Inbox size={15} aria-hidden="true" />Menunggu ({menunggu.length})</button>
        <button type="button" className="chip" aria-pressed={sub === 'riwayat'} onClick={() => setSub('riwayat')}><History size={15} aria-hidden="true" />Riwayat pesanan ({riwayat.length})</button>
        {sub === 'menunggu' && menunggu.length > 0 && (
          <button type="button" className="btn-primary min-h-11 px-3.5 text-xs ml-auto" onClick={terimaSemua}>
            <CircleCheck size={16} aria-hidden="true" />Terima Semua ({menunggu.length})
          </button>
        )}
      </div>
      {sub === 'menunggu' ? (menunggu.length === 0 ? (
        <div className="card"><Kosong icon={Inbox} judul="Belum ada pesanan menunggu" teks='Ketuk "Simulasi Order Online" untuk mencoba alur pesanan GoFood, GrabFood, atau ShopeeFood.' /></div>
      ) : (
        <ul className="space-y-3">
          {menunggu.map((ps) => {
            const h = hitungTransaksi({ items: ps.items, komisiRate: tarifKomisi(ps.channel, g) });
            return (
              <li key={ps.id} className="card p-4 anim-sheet">
                <div className="flex items-center gap-2 flex-wrap">
                  <BadgeChannel ch={ps.channel} /><span className="font-bold num">{ps.kodeOrder}</span>
                  <span className="ml-auto text-sm text-muted flex items-center gap-1"><Clock size={14} aria-hidden="true" />{relatif(ps.waktuMasuk)}</span>
                </div>
                <p className="text-sm text-muted mt-1.5">Pemesan <b className="text-ink">{ps.namaPemesan}</b> · Driver <b className="text-ink">{ps.namaDriver}</b></p>
                <ul className="mt-3 space-y-1">{ps.items.map((i) => <li key={i.produkId} className="flex justify-between gap-3"><span><b className="num">{i.qty}×</b> {i.nama}</span><span className="num text-muted">{rp(i.harga * i.qty)}</span></li>)}</ul>
                <dl className="mt-3 pt-3 border-t border-line text-sm space-y-1">
                  <div className="flex justify-between"><dt className="font-semibold">Total bruto</dt><dd className="num font-extrabold text-base">{rp(h.omzet)}</dd></div>
                  <div className="flex justify-between text-warn-700"><dt>Estimasi potongan ({formatPersen(tarifKomisi(ps.channel, g) * 100, 0)})</dt><dd className="num">-{rp(h.komisi)}</dd></div>
                  {lihatLaba && <div className="flex justify-between"><dt className="text-muted">Estimasi laba bersih</dt><dd className={cx('num font-semibold', h.laba < 0 ? 'text-danger' : 'text-brand-700')}>{rp(h.laba)}</dd></div>}
                </dl>
                <div className="mt-4 flex gap-3">
                  <button type="button" className="btn-danger min-h-14 px-5" onClick={() => setTolak(ps)}>Tolak</button>
                  <button type="button" className="btn-primary flex-1 min-h-14 text-base" onClick={() => terima(ps)}><CircleCheck size={20} aria-hidden="true" />Terima Pesanan</button>
                </div>
              </li>
            );
          })}
        </ul>
      )) : riwayat.length === 0 ? (
        <div className="card"><Kosong icon={History} judul="Belum ada riwayat pesanan" teks="Pesanan yang diterima atau ditolak tercatat di sini." /></div>
      ) : (
        <ul className="card divide-y divide-line">
          {riwayat.map((ps) => {
            const trxTerkait = ps.transaksiId ? data.transaksi.find((t) => t.id === ps.transaksiId) : null;
            return (
              <li key={ps.id} className="flex items-center gap-3 px-4 py-3">
                <BadgeChannel ch={ps.channel} kecil />
                <span className="min-w-0 flex-1">
                  <span className="inline-flex items-center gap-1.5 flex-wrap">
                    <span className="num font-semibold">{ps.kodeOrder}</span>
                    {ps.otomatis && <span className="text-[10px] font-extrabold rounded px-1.5 py-0.5 bg-lagoon-50 text-lagoon-700">AUTO</span>}
                    <span className="text-xs text-muted">{dateKey(new Date(ps.waktuMasuk)) === today ? relatif(ps.waktuMasuk) : dateKey(new Date(ps.waktuMasuk))}</span>
                  </span>
                  <span className="block text-sm text-muted truncate">{ps.status === 'ditolak' ? `Alasan: ${ps.alasanTolak}` : `Jadi transaksi ${ps.transaksiId}`}</span>
                </span>
                <span className={cx('text-xs font-bold rounded-md px-2 py-0.5', ps.status === 'ditolak' ? 'bg-danger-50 text-danger' : 'bg-brand-50 text-brand-700')}>{ps.status === 'ditolak' ? 'DITOLAK' : 'DITERIMA'}</span>
                {trxTerkait && (
                  <button type="button" className="btn-icon min-w-10 min-h-10 text-brand-700" aria-label={`Lihat struk ${ps.kodeOrder}`} title="Lihat Struk" onClick={() => setStruk({ trx: trxTerkait, sukses: false })}>
                    <Receipt size={17} aria-hidden="true" />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <Modal open={!!tolak} onClose={() => setTolak(null)} title={`Tolak pesanan ${tolak?.kodeOrder || ''}?`} subtitle="Tidak menjadi transaksi, tetapi tercatat di riwayat pesanan beserta alasannya." size="sm"
        footer={<div className="flex gap-3"><button type="button" className="btn-outline flex-1" onClick={() => setTolak(null)}>Batal</button><button type="button" className="btn-danger flex-1" onClick={konfirmTolak} disabled={!alasan || (alasan === 'Lainnya' && !lain.trim())}>Tolak Pesanan</button></div>}>
        <p className="field-label">Alasan</p>
        <div className="flex flex-wrap gap-2">{ALASAN.map((a) => <button key={a} type="button" className="chip" aria-pressed={alasan === a} onClick={() => setAlasan(a)}>{a}</button>)}</div>
        {alasan === 'Lainnya' && <Field label="Tulis alasan" htmlFor="alasan-lain" className="mt-3"><input id="alasan-lain" className="input" maxLength={120} value={lain} onChange={(e) => setLain(e.target.value)} autoFocus /></Field>}
      </Modal>
    </div>
  );
}
