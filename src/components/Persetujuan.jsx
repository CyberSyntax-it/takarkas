import { useEffect, useRef, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { useApp } from '../state/store.jsx';
import { Modal, Numpad, cx } from './ui.jsx';

/** Modal "Minta persetujuan Pemilik": PIN Pemilik untuk SATU aksi sensitif (step-up). */
export default function Persetujuan() {
  const { permintaan, jawabPersetujuan, cekPinPemilik, peran } = useApp();
  const [pin, setPin] = useState('');
  const [pesan, setPesan] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const pinRef = useRef('');
  useEffect(() => { pinRef.current = ''; setPin(''); setPesan(''); }, [permintaan]);
  if (!permintaan) return null;
  const set = (v) => { pinRef.current = v; setPin(v); };
  const kirim = async (v) => {
    setSibuk(true);
    const r = await cekPinPemilik(v);
    setSibuk(false);
    if (r.ok) { set(''); jawabPersetujuan(true); return; }
    set('');
    setPesan(r.jeda ? `PIN salah. Terlalu banyak percobaan, tunggu ${r.jeda} detik.` : 'PIN salah.');
    try { navigator.vibrate?.([30, 40, 30]); } catch { /* */ }
  };
  const tambah = (d) => {
    if (sibuk || pinRef.current.length >= 6) return;
    const v = pinRef.current + d; set(v); setPesan('');
    if (v.length === 6) kirim(v);
  };
  return (
    <Modal open onClose={() => jawabPersetujuan(false)} title={peran === 'kasir' ? 'Minta persetujuan Pemilik' : 'Konfirmasi dengan PIN Pemilik'} subtitle={permintaan.judul} size="sm" labelTutup="Batal">
      <div onKeyDown={(e) => { if (/^\d$/.test(e.key)) { e.preventDefault(); tambah(e.key); } else if (e.key === 'Backspace') set(pinRef.current.slice(0, -1)); }}>
        <p className="text-sm text-muted flex items-center gap-2"><ShieldCheck size={18} className="text-brand-700" aria-hidden="true" />Persetujuan hanya berlaku untuk aksi ini.</p>
        <label htmlFor="pin-setuju" className="sr-only">PIN Pemilik</label>
        <input id="pin-setuju" data-autofocus className="sr-only" type="password" inputMode="numeric" autoComplete="off" value={pin} readOnly />
        <div className="flex justify-center gap-3 my-5" aria-hidden="true">
          {Array.from({ length: 6 }, (_, i) => <span key={i} className={cx('size-3.5 rounded-full border-2', i < pin.length ? 'bg-ink border-ink' : 'border-line-strong')} />)}
        </div>
        <p className={cx('min-h-6 text-center text-sm font-semibold mb-2', pesan ? 'text-danger' : 'text-muted')} role={pesan ? 'alert' : undefined}>{sibuk ? 'Memeriksa…' : pesan}</p>
        <Numpad onDigit={tambah} onHapus={() => set(pinRef.current.slice(0, -1))} disabled={sibuk} />
        <button type="button" className="btn-outline w-full mt-3" onClick={() => jawabPersetujuan(false)}>Batal</button>
      </div>
    </Modal>
  );
}
