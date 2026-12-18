import { useEffect, useId, useRef, useState, useCallback } from 'react';
import { X, CircleHelp, Delete, CircleCheck, TriangleAlert, CircleX, Info, CirclePlus } from 'lucide-react';
import { useApp } from '../state/store.jsx';
import { LABEL_CHANNEL } from '../lib/calc.js';
import { formatAngka, parseRupiah } from '../lib/format.js';

export const cx = (...a) => a.filter(Boolean).join(' ');

/* ---------------- Logo resmi TakarKas: gelas takar, gelombang samudra & koin emas ---------------- */
export function Logo({ size = 40, withText = true, subText = '', hero = false, inverted = false, className = '' }) {
  return (
    <span className={cx('inline-flex items-center gap-2.5', className)}>
      <img
        src="./icons/takarkas-logo.png"
        width={size}
        height={size}
        alt={withText ? '' : 'Logo TakarKas'}
        aria-hidden={withText || undefined}
        decoding={hero ? 'sync' : 'async'}
        className="shrink-0 object-contain rounded-[22%] select-none"
        style={{ width: size, height: size }}
      />
      {withText && (
        <span className="leading-tight">
          <span className={cx('block text-lg font-extrabold tracking-tight', inverted ? 'text-white' : 'text-ink')}>
            Takar<span className={inverted ? 'text-[#7DD3FC]' : 'text-brand-700'}>Kas</span>
          </span>
          {subText && (
            <span className={cx('block text-xs font-semibold truncate max-w-[155px]', inverted ? 'text-[#E0F2FE]' : 'text-muted')}>
              {subText}
            </span>
          )}
        </span>
      )}
    </span>
  );
}

/* ---------------- Modal / Bottom sheet dengan kunci fokus ---------------- */
const FOKUS = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

export function Modal({ open, onClose, title, subtitle, children, footer, size = 'md', labelTutup = 'Tutup', full = false }) {
  const ref = useRef(null);
  const idJudul = useId();
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  useEffect(() => {
    if (!open) return undefined;
    const prevFocus = document.activeElement;
    const el = ref.current;
    const auto = el?.querySelector('[data-autofocus]') || el?.querySelector(FOKUS);
    setTimeout(() => auto?.focus?.({ preventScroll: true }), 30);
    const onKey = (e) => {
      if (e.key === 'Escape') { e.stopPropagation(); onCloseRef.current?.(); }
      if (e.key === 'Tab' && el) {
        const f = [...el.querySelectorAll(FOKUS)].filter((x) => x.offsetParent !== null);
        if (!f.length) return;
        const first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    el?.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      el?.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
      try { prevFocus?.focus?.({ preventScroll: true }); } catch { /* elemen hilang */ }
    };
  }, [open]);
  if (!open) return null;
  const lebar = { sm: 'md:max-w-md', md: 'md:max-w-lg', lg: 'md:max-w-2xl', xl: 'md:max-w-4xl' }[size];
  return (
    <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center" role="presentation">
      <div className="absolute inset-0 bg-[#072A4D]/45 backdrop-blur-[3px] anim-fade" onClick={() => onCloseRef.current?.()} aria-hidden="true" />
      <div ref={ref} role="dialog" aria-modal="true" aria-labelledby={idJudul}
        className={cx('relative w-full bg-card border border-line shadow-[var(--shadow-lift)] anim-sheet flex flex-col',
          full ? 'h-dvh-safe md:h-auto md:max-h-[92dvh] md:rounded-[24px]' : 'max-h-[92dvh] rounded-t-[24px] md:rounded-[24px]', lebar)}>
        <div className="flex items-start gap-3 px-5 pt-4 pb-3 border-b border-line pt-safe">
          <div className="md:hidden absolute left-1/2 -translate-x-1/2 top-2 h-1.5 w-10 rounded-full bg-line-strong" aria-hidden="true" />
          <div className="flex-1 min-w-0 pt-1.5">
            <h2 id={idJudul} className="text-lg font-bold leading-tight">{title}</h2>
            {subtitle && <p className="text-sm text-muted mt-0.5">{subtitle}</p>}
          </div>
          <button type="button" className="btn-icon -mr-2" onClick={() => onCloseRef.current?.()} aria-label={labelTutup}><X size={22} /></button>
        </div>
        <div className="flex-1 overflow-y-auto overscroll-contain px-5 py-4">{children}</div>
        {footer && <div className="border-t border-line px-5 py-3 pb-[max(12px,env(safe-area-inset-bottom))] bg-card md:rounded-b-[20px]">{footer}</div>}
      </div>
    </div>
  );
}

/** Konfirmasi untuk aksi yang tidak bisa dibalik. "Batal" selalu di kiri. */
export function Konfirmasi({ open, onClose, onYa, judul, pesan, labelYa, bahaya = true, children, yaDisabled }) {
  return (
    <Modal open={open} onClose={onClose} title={judul} size="sm"
      footer={<div className="flex gap-3"><button type="button" className="btn-outline flex-1" onClick={onClose}>Batal</button>
        <button type="button" className={cx(bahaya ? 'btn-danger' : 'btn-primary', 'flex-1')} onClick={onYa} disabled={yaDisabled}>{labelYa}</button></div>}>
      {pesan && <p className="text-ink">{pesan}</p>}
      {children}
    </Modal>
  );
}

/* ---------------- Toast (aria-live, 4 detik, jeda saat hover/fokus) ---------------- */
const IKON_TOAST = { sukses: CircleCheck, error: CircleX, info: Info, peringatan: TriangleAlert };
const WARNA_TOAST = { sukses: 'text-[#7DD3FC]', error: 'text-[#FDA4AF]', info: 'text-[#CBD5E1]', peringatan: 'text-[#FCD34D]' };
function SatuToast({ t, tutup }) {
  const [jeda, setJeda] = useState(false);
  useEffect(() => {
    if (jeda) return undefined;
    const id = setTimeout(() => tutup(t.id), t.aksi ? 6000 : 4000);
    return () => clearTimeout(id);
  }, [jeda, t, tutup]);
  const I = IKON_TOAST[t.tipe] || Info;
  return (
    <div className="pointer-events-auto anim-toast w-full max-w-md flex items-center gap-3 rounded-2xl bg-[#072A4D] border border-[#38BDF8]/30 text-white pl-4 pr-2 py-2 shadow-[var(--shadow-lift)] min-h-14"
      onMouseEnter={() => setJeda(true)} onMouseLeave={() => setJeda(false)} onFocus={() => setJeda(true)} onBlur={() => setJeda(false)}>
      <I size={22} className={cx('shrink-0', WARNA_TOAST[t.tipe])} aria-hidden="true" />
      <p className="flex-1 text-[15px] leading-snug py-1">{t.pesan}</p>
      {t.aksi && <button type="button" className="press min-h-11 px-3 rounded-xl font-bold text-[#7DD3FC] hover:bg-white/10" onClick={() => { t.aksi.fn(); tutup(t.id); }}>{t.aksi.label}</button>}
      <button type="button" className="press min-h-11 min-w-11 grid place-items-center rounded-xl hover:bg-white/10" aria-label="Tutup pesan" onClick={() => tutup(t.id)}><X size={18} /></button>
    </div>
  );
}
export function Toaster() {
  const { toasts, tutupToast } = useApp();
  return (
    <div className="toaster fixed top-0 inset-x-0 md:left-auto md:right-0 md:w-[440px] z-[70] flex flex-col items-center md:items-end gap-2 px-3 pt-[max(12px,env(safe-area-inset-top))] pointer-events-none" aria-live="polite" role="status">
      {toasts.map((t) => <SatuToast key={t.id} t={t} tutup={tutupToast} />)}
    </div>
  );
}

/* ---------------- Numpad (dipakai ulang: PIN & Uang Diterima) ---------------- */
export function Numpad({ onDigit, onHapus, kiriBawah, disabled, besar = false, labelKiri }) {
  const k = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];
  const tinggi = besar ? 'h-16' : 'h-14';
  const kelas = cx('press rounded-2xl bg-card border border-line text-2xl font-bold num text-ink hover:bg-brand-50 hover:border-[#7DD3FC] shadow-xs', tinggi, 'disabled:opacity-40');
  return (
    <div className="grid grid-cols-3 gap-2" role="group" aria-label="Papan angka">
      {k.map((d) => <button key={d} type="button" className={kelas} disabled={disabled} onClick={() => onDigit(d)}>{d}</button>)}
      {kiriBawah ? <button type="button" className={cx(kelas, 'text-lg')} disabled={disabled} onClick={kiriBawah} aria-label={labelKiri}>{labelKiri === '000' ? '000' : labelKiri}</button> : <span />}
      <button type="button" className={kelas} disabled={disabled} onClick={() => onDigit('0')}>0</button>
      <button type="button" className={cx(kelas, 'grid place-items-center')} disabled={disabled} onClick={onHapus} aria-label="Hapus satu angka"><Delete size={26} /></button>
    </div>
  );
}

/* ---------------- Bantuan "?" untuk istilah ---------------- */
export function Bantu({ teks, label = 'Apa ini?', terang = false }) {
  const [buka, setBuka] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!buka) return undefined;
    const tutup = (e) => { if (!ref.current?.contains(e.target)) setBuka(false); };
    const esc = (e) => { if (e.key === 'Escape') setBuka(false); };
    document.addEventListener('pointerdown', tutup);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', tutup); document.removeEventListener('keydown', esc); };
  }, [buka]);
  return (
    <span ref={ref} className="relative inline-flex align-middle">
      <button type="button" className={cx('press inline-grid place-items-center min-w-8 min-h-8 -my-1.5 rounded-full', terang ? 'text-white/80 hover:text-white hover:bg-white/10' : 'text-muted-lg hover:text-ink hover:bg-soft')}
        aria-label={label} aria-expanded={buka} onClick={(e) => { e.stopPropagation(); setBuka((b) => !b); }}>
        <CircleHelp size={17} />
      </button>
      {buka && (
        <span role="tooltip" className="absolute z-40 left-1/2 -translate-x-1/2 top-full mt-1 w-64 max-w-[80vw] rounded-xl bg-ink text-white text-sm font-normal leading-snug p-3 shadow-[var(--shadow-lift)] anim-fade text-left normal-case">
          {teks}
        </span>
      )}
    </span>
  );
}
export const ISTILAH = {
  hpp: 'HPP (modal per porsi) = total biaya bahan dan biaya tambahan untuk membuat satu porsi.',
  margin: 'Margin = berapa persen dari harga jual yang menjadi untung. Contoh: jual Rp10.000, modal Rp6.000, margin 40%.',
  komisi: 'Potongan aplikasi = bagian yang diambil GoFood/GrabFood/ShopeeFood dari setiap pesanan, biasanya 20%.',
  opex: 'Biaya harian (Opex) = pengeluaran operasional di luar bahan menu: es batu, gas, upah, listrik, sewa.',
  labaTransaksi: 'Untung satu transaksi sebelum biaya harian: omzet - modal bahan - potongan aplikasi.',
  labaBersih: 'Untung bersih riil = omzet - modal bahan - potongan aplikasi - biaya harian. Ini uang yang benar-benar jadi milik Anda.',
  omzet: 'Omzet = total uang penjualan setelah diskon, sebelum dikurangi modal dan biaya.',
};

/* ---------------- Empty state ---------------- */
export function Kosong({ icon: I, judul, teks, aksi }) {
  return (
    <div className="flex flex-col items-center text-center px-6 py-10">
      <div className="grid place-items-center size-16 rounded-2xl bg-soft text-muted-lg mb-4"><I size={30} aria-hidden="true" /></div>
      <p className="font-bold text-ink">{judul}</p>
      {teks && <p className="text-sm text-muted mt-1 max-w-xs">{teks}</p>}
      {aksi && <div className="mt-4">{aksi}</div>}
    </div>
  );
}

/* ---------------- Badge ---------------- */
const GAYA_CH = {
  offline: 'bg-slate-100 text-slate-700 border-slate-300',
  gofood: 'bg-[#DCFCE7] text-[#166534] border-[#86EFAC]',
  grabfood: 'bg-[#14532D] text-white border-[#14532D]',
  shopeefood: 'bg-[#FFEDD5] text-[#9A3412] border-[#FDBA74]',
};
export function BadgeChannel({ ch, kecil }) {
  return <span className={cx('inline-flex items-center rounded-md border font-bold whitespace-nowrap', kecil ? 'text-[11px] px-1.5 py-0.5' : 'text-xs px-2 py-0.5', GAYA_CH[ch] || GAYA_CH.offline)}>{LABEL_CHANNEL[ch] || ch}</span>;
}
export function BadgeStatusKas({ status }) {
  const g = { COCOK: ['bg-brand-50 text-brand-700 border-brand-100', CircleCheck], LEBIH: ['bg-[#ECFEFF] text-[#0E7490] border-[#A5F3FC]', CirclePlus], KURANG: ['bg-danger-50 text-danger border-[#FECDD3]', TriangleAlert] }[status] || [];
  const I = g[1] || Info;
  return <span className={cx('inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-extrabold tracking-wide', g[0])}><I size={14} aria-hidden="true" />{status}</span>;
}

/* ---------------- Kontrol bersegmen ---------------- */
export function Segmen({ value, onChange, opsi, label, className }) {
  return (
    <div role="radiogroup" aria-label={label} className={cx('inline-flex rounded-xl bg-card border border-line-strong p-1 gap-1', className)}>
      {opsi.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={value === o.value}
          className={cx('press min-h-10 px-3.5 rounded-lg text-sm font-bold whitespace-nowrap flex-1', value === o.value ? 'bg-brand-700 text-white' : 'text-muted hover:text-ink hover:bg-soft')}
          onClick={() => onChange(o.value)}>{o.label}</button>
      ))}
    </div>
  );
}

/* ---------------- Input uang (inputmode numeric, ribuan) ---------------- */
export function InputUang({ value, onChange, id, invalid, className, ...rest }) {
  const tampil = value ? formatAngka(value) : '';
  return (
    <div className={cx('relative', className)}>
      <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted font-semibold pointer-events-none">Rp</span>
      <input id={id} inputMode="numeric" autoComplete="off" className="input pl-11 num font-semibold" value={tampil} aria-invalid={invalid || undefined}
        onChange={(e) => onChange(parseRupiah(e.target.value))} {...rest} />
    </div>
  );
}

/* ---------------- Ubin inisial produk ---------------- */
const PALET = [
  ['#F5E6D3', '#7C4A1E'], ['#DCFCE7', '#166534'], ['#FFE4E6', '#9F1239'], ['#FEF3C7', '#92400E'],
  ['#E0E7FF', '#3730A3'], ['#CCFBF1', '#115E59'], ['#FCE7F3', '#9D174D'], ['#E2E8F0', '#334155'],
];
const URUT_KATEGORI = { Kopi: 0, 'Non-Kopi': 1, Makanan: 3, Camilan: 2 };
export function warnaKategori(kategori = '') {
  if (kategori in URUT_KATEGORI) return PALET[URUT_KATEGORI[kategori]];
  let h = 0;
  for (const c of kategori) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return PALET[4 + (h % 4)];
}
export function Ubin({ nama, kategori, size = 44, className }) {
  const [bg, fg] = warnaKategori(kategori);
  return <span aria-hidden="true" className={cx('grid place-items-center rounded-xl font-extrabold shrink-0', className)} style={{ background: bg, color: fg, width: size, height: size, fontSize: size * 0.42 }}>{(nama || '?').trim().charAt(0).toUpperCase()}</span>;
}

/* ---------------- Penunjuk langkah ---------------- */
export function Langkah({ daftar, aktif }) {
  return (
    <ol className="flex items-center gap-2 text-sm min-w-0 flex-wrap" aria-label="Langkah">
      {daftar.map((l, i) => {
        const n = i + 1, sudah = n < aktif, kini = n === aktif;
        return (
          <li key={l} className="flex items-center gap-2 min-w-0" aria-current={kini ? 'step' : undefined}>
            <span className={cx('grid place-items-center size-7 rounded-full text-xs font-bold shrink-0', sudah ? 'bg-brand-700 text-white' : kini ? 'bg-ink text-white' : 'bg-soft text-muted')}>{sudah ? '✓' : n}</span>
            <span className={cx('truncate', kini ? 'font-bold text-ink' : 'text-muted hidden sm:inline')}>{l}</span>
            {n < daftar.length && <span className="w-3 sm:w-4 h-px bg-line-strong shrink-0" aria-hidden="true" />}
          </li>
        );
      })}
    </ol>
  );
}

/** Field berlabel. */
export function Field({ label, htmlFor, help, error, children, bantu, className }) {
  return (
    <div className={className}>
      <label htmlFor={htmlFor} className="field-label">{label}{bantu && <> <Bantu teks={bantu} /></>}</label>
      {children}
      {error ? <p className="mt-1 text-sm font-semibold text-danger" role="alert">{error}</p> : help ? <p className="field-help">{help}</p> : null}
    </div>
  );
}

/** Salin teks ke clipboard dengan fallback. */
export async function salinTeks(teks) {
  try { await navigator.clipboard.writeText(teks); return true; } catch { /* fallback */ }
  try {
    const ta = document.createElement('textarea');
    ta.value = teks; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch { return false; }
}

/** Unduh file; mengembalikan false bila diblokir (mis. di pratinjau). */
export function unduh(namaFile, isi, tipe = 'text/plain') {
  if (import.meta.env?.PREVIEW) return false; // pratinjau: unduhan diblokir, pakai Salin
  try {
    const url = URL.createObjectURL(new Blob([isi], { type: tipe }));
    const a = document.createElement('a');
    a.href = url; a.download = namaFile; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    return true;
  } catch { return false; }
}

/** Hook: lebar layar >= breakpoint. */
export function useMedia(query) {
  const get = useCallback(() => { try { return window.matchMedia(query).matches; } catch { return false; } }, [query]);
  const [m, setM] = useState(get);
  useEffect(() => {
    let mq;
    try { mq = window.matchMedia(query); } catch { return undefined; }
    const f = () => setM(mq.matches);
    mq.addEventListener?.('change', f);
    return () => mq.removeEventListener?.('change', f);
  }, [query]);
  return m;
}
