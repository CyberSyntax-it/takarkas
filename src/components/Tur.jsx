import { useEffect, useLayoutEffect, useState } from 'react';

/** Tur singkat 3 langkah (coach mark). Langkah 3 hanya untuk Pemilik. */
export default function Tur({ peran, buka, setKasirTab, onSelesai }) {
  const langkah = [
    { target: 'produk', judul: 'Ketuk produk', teks: 'Ketuk kartu produk untuk menambahkannya ke keranjang. Ketuk lagi untuk menambah jumlah.' },
    { target: 'bayar', judul: 'Ketuk Bayar', teks: 'Pilih Tunai atau QRIS. Untuk uang pas cukup ketuk "Uang Pas" lalu Bayar.' },
    ...(peran === 'pemilik' ? [{ target: 'nav-dashboard', judul: 'Lihat untung hari ini', teks: 'Dashboard menunjukkan untung bersih setelah modal, potongan aplikasi, dan biaya harian.' }] : []),
  ];
  const [i, setI] = useState(0);
  const [rect, setRect] = useState(null);

  useEffect(() => { buka('kasir'); setKasirTab('jual'); }, [buka, setKasirTab]);

  useLayoutEffect(() => {
    let raf;
    const ukur = () => {
      const els = [...document.querySelectorAll(`[data-tour="${langkah[i].target}"]`)].filter((e) => e.offsetParent !== null || e.getClientRects().length);
      const el = els[0];
      if (el) {
        const r = el.getBoundingClientRect();
        setRect({ x: r.left, y: r.top, w: r.width, h: r.height });
      } else setRect(null);
      raf = requestAnimationFrame(ukur);
    };
    ukur();
    return () => cancelAnimationFrame(raf);
  }, [i]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const esc = (e) => { if (e.key === 'Escape') onSelesai(); };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [onSelesai]);

  const L = langkah[i];
  const pad = 6;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
  const vw = typeof window !== 'undefined' ? window.innerWidth : 400;
  const bawah = rect ? rect.y + rect.h / 2 < vh / 2 : true;
  const kartuTop = rect ? (bawah ? Math.min(rect.y + rect.h + 14, vh - 230) : Math.max(rect.y - 200, 12)) : vh / 2 - 100;
  const kartuLeft = Math.min(Math.max(12, (rect ? rect.x + rect.w / 2 : vw / 2) - 160), vw - 332);

  return (
    <div className="fixed inset-0 z-[55]" role="dialog" aria-modal="true" aria-labelledby="tur-judul">
      {rect ? (
        <div className="absolute rounded-2xl pointer-events-none transition-all duration-200"
          style={{ left: rect.x - pad, top: rect.y - pad, width: rect.w + pad * 2, height: rect.h + pad * 2, boxShadow: '0 0 0 9999px rgb(12 35 64 / .55), 0 0 0 3px #7DD3FC inset' }} />
      ) : <div className="absolute inset-0 bg-ink/55" />}
      <div className="absolute w-[320px] max-w-[calc(100vw-24px)] card p-4 anim-fade" style={{ top: kartuTop, left: Math.max(12, kartuLeft) }}>
        <p className="text-xs font-bold text-brand-700">Langkah {i + 1} dari {langkah.length}</p>
        <h2 id="tur-judul" className="font-extrabold text-lg mt-0.5">{L.judul}</h2>
        <p className="text-sm text-muted mt-1">{L.teks}</p>
        <div className="flex gap-2 mt-4">
          <button type="button" className="btn-ghost flex-1 min-h-11" onClick={onSelesai}>Lewati</button>
          <button type="button" className="btn-primary flex-1 min-h-11" autoFocus onClick={() => (i + 1 < langkah.length ? setI(i + 1) : onSelesai())}>{i + 1 < langkah.length ? 'Lanjut' : 'Selesai'}</button>
        </div>
      </div>
    </div>
  );
}
