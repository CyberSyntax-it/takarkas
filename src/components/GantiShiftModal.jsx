import { useMemo, useState } from 'react';
import { ArrowLeftRight, Lock, ShieldCheck, User, KeyRound, CircleCheck, UserPlus } from 'lucide-react';
import { useApp } from '../state/store.jsx';
import { Modal, Field, Segmen, InputUang, cx } from './ui.jsx';
import { formatRupiah as rp } from '../lib/format.js';

/**
 * Modal Ganti Shift Kasir (Serah Terima Laci + Pindah Akun 1 Langkah) & Ganti Akun Cepat / Kunci.
 */
export default function GantiShiftModal({ open, onClose, today, bukaKelolaKasir }) {
  const { data, peran, akunAktif, daftarProfil, gantiAkunCepat, kunci, toast } = useApp();
  const [mode, setMode] = useState('shift'); // 'shift' | 'akun'
  const lain = useMemo(() => daftarProfil.filter((p) => p.id !== akunAktif?.id), [daftarProfil, akunAktif]);
  const [targetId, setTargetId] = useState(() => lain[0]?.id || daftarProfil[0]?.id || 'pemilik');
  const [pin, setPin] = useState('');
  const [uangSerah, setUangSerah] = useState(() => data?.pengaturan?.modalAwalLaci || 0);
  const [catatan, setCatatan] = useState('');
  const [err, setErr] = useState('');
  const [sibuk, setSibuk] = useState(false);

  const shiftAktif = useMemo(() => (data?.shiftKas || []).find((s) => s.tanggal === today && s.status === 'buka'), [data?.shiftKas, today]);
  const targetProfil = daftarProfil.find((p) => p.id === targetId) || daftarProfil[0];

  const jalankanPindah = async (e) => {
    e?.preventDefault();
    setErr('');
    if (!/^\d{4,6}$/.test(pin)) { setErr('Masukkan PIN akun tujuan (4–6 angka).'); return; }
    setSibuk(true);
    const r = await gantiAkunCepat({
      pin,
      targetId,
      serahTerima: mode === 'shift' ? { uangDiserahkan: uangSerah, catatan } : null,
    });
    setSibuk(false);
    if (!r.ok) { setErr(r.pesan || 'PIN salah.'); setPin(''); return; }
    toast(mode === 'shift'
      ? `Serah terima shift selesai! Sekarang aktif: ${r.profil.nama} (modal laci ${rp(uangSerah)}).`
      : `Berhasil beralih ke akun ${r.profil.nama}.`);
    setPin('');
    onClose();
  };

  return (
    <Modal open={open} onClose={onClose} title="Ganti Shift & Akun" subtitle={`Saat ini masuk sebagai ${akunAktif?.nama || (peran === 'kasir' ? 'Kasir' : 'Owner')}`} size="md">
      <div className="space-y-4">
        <Segmen label="Mode ganti akun" value={mode} onChange={(v) => { setMode(v); setErr(''); }} className="w-full"
          opsi={[{ value: 'shift', label: 'Serah Terima Shift Kasir' }, { value: 'akun', label: 'Ganti Akun Cepat' }]} />

        {daftarProfil.length <= 1 && (
          <div className="rounded-2xl border border-brand-100 bg-brand-50 p-3.5 text-sm space-y-2">
            <p className="font-bold text-brand-700">Belum ada akun Kasir terpisah</p>
            <p className="text-xs text-muted">Buat akun kasir (mis. <b>Kasir Pagi</b>, <b>Kasir Sore</b>) dengan PIN masing-masing agar kasir bisa ganti shift mudah tanpa melihat HPP & laba bersih.</p>
            {peran === 'pemilik' && bukaKelolaKasir && (
              <button type="button" className="btn-primary min-h-10 text-xs" onClick={() => { onClose(); bukaKelolaKasir(); }}>
                <UserPlus size={15} />Buat Akun Kasir di Pengaturan
              </button>
            )}
          </div>
        )}

        <form onSubmit={jalankanPindah} className="space-y-3.5" noValidate>
          {mode === 'shift' && (
            <div className="rounded-2xl bg-soft/70 border border-line p-3.5 space-y-3">
              <p className="text-xs font-bold text-muted flex items-center gap-1.5">
                <KeyRound size={14} className="text-brand-700" />
                {shiftAktif ? `Shift saat ini dibuka oleh ${shiftAktif.namaKasir || 'Kasir'} (modal ${rp(shiftAktif.modalAwal)})` : 'Uang tunai laci yang diserahterimakan ke shift berikutnya'}
              </p>
              <Field label="Uang tunai di laci yang diserahkan" htmlFor="gs-uang" help="Otomatis menjadi modal awal shift kasir berikutnya.">
                <InputUang id="gs-uang" value={uangSerah} onChange={setUangSerah} />
              </Field>
              <Field label="Catatan serah terima (opsional)" htmlFor="gs-cat">
                <input id="gs-cat" className="input" maxLength={140} placeholder="mis. Uang receh cukup, stok es batu aman" value={catatan} onChange={(e) => setCatatan(e.target.value)} />
              </Field>
            </div>
          )}

          <div>
            <p className="field-label">{mode === 'shift' ? 'Pilih penerima shift berikutnya' : 'Pilih akun tujuan'}</p>
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Pilih akun tujuan">
              {daftarProfil.map((p) => {
                const aktif = targetId === p.id;
                const sendiri = p.id === akunAktif?.id;
                return (
                  <button key={p.id} type="button" role="radio" aria-checked={aktif} onClick={() => { setTargetId(p.id); setErr(''); setPin(''); }}
                    className={cx('press inline-flex items-center gap-2 rounded-xl border px-3.5 min-h-11 text-sm font-bold',
                      aktif ? 'bg-brand-700 text-white border-brand-700' : 'bg-card border-line-strong text-ink hover:bg-soft')}>
                    {p.peran === 'pemilik' ? <ShieldCheck size={15} /> : <User size={15} />}
                    <span>{p.nama}{sendiri ? ' (saat ini)' : ''}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <Field label={`Masukkan PIN ${targetProfil?.nama || 'Akun'}`} htmlFor="gs-pin" error={err}>
            <input id="gs-pin" type="password" inputMode="numeric" autoComplete="off" className="input num tracking-[0.4em]"
              placeholder={targetProfil?.peran === 'pemilik' ? '6 angka' : '4–6 angka'}
              value={pin} onChange={(e) => { setPin(e.target.value.replace(/\D/g, '').slice(0, 6)); setErr(''); }} />
          </Field>

          <button type="submit" className="btn-primary w-full min-h-13" disabled={sibuk || pin.length < 4}>
            {mode === 'shift' ? <><CircleCheck size={18} />{sibuk ? 'Memproses…' : `Serah Terima & Masuk sebagai ${targetProfil?.nama}`}</>
              : <><ArrowLeftRight size={18} />{sibuk ? 'Memeriksa PIN…' : `Beralih ke ${targetProfil?.nama}`}</>}
          </button>
        </form>

        <div className="pt-3 border-t border-line">
          <button type="button" className="btn-outline w-full min-h-11 text-sm" onClick={() => { onClose(); kunci('Dikunci manual (Ganti Akun)'); }}>
            <Lock size={16} />Kunci Layar (Kembali ke Layar Pilih Profil)
          </button>
        </div>
      </div>
    </Modal>
  );
}
