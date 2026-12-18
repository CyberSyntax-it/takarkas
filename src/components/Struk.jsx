import { useState } from 'react';
import { MessageCircle, Copy, Printer, Bluetooth, Smartphone, LoaderCircle, Award } from 'lucide-react';
import { useApp } from '../state/store.jsx';
import { Modal, Field, salinTeks, BadgeChannel, Segmen, cx } from './ui.jsx';
import { formatRupiah as rp, formatTanggal, formatWaktu } from '../lib/format.js';
import { LABEL_METODE } from '../lib/calc.js';
import { normalisasiNomor, susunPesanStruk, susunPesanStamp, buatLinkWA } from '../lib/whatsapp.js';
import { buatStrukEscPos, cetakThermal, infoPrinterBT, dukunganBluetooth } from '../lib/printer.js';

/**
 * Struk Digital, Kartu Stamp Digital & Cetak Thermal Bluetooth (58mm/80mm) via Web Bluetooth API atau RawBT Android.
 * Mode sukses menampilkan centang + KEMBALIAN besar seperti e-wallet.
 */
export default function Struk({ trx, onClose, sukses = false }) {
  const { data, akunAktif, catatLog, toast } = useApp();
  const plg = trx?.pelangganId ? (data.pelanggan || []).find((x) => x.id === trx.pelangganId) : null;
  const [no, setNo] = useState(() => plg?.noWa || '');
  const [err, setErr] = useState('');
  const [modeCetak, setModeCetak] = useState(() => data.pengaturan.printerMode || (dukunganBluetooth() ? 'bluetooth' : 'rawbt'));
  const [mencetak, setMencetak] = useState(false);
  const [btInfo, setBtInfo] = useState(() => infoPrinterBT());

  if (!trx) return null;
  const g = data.pengaturan;
  const teks = susunPesanStruk(trx, g);
  const lebarMm = g.printerLebar || 58;
  const targetStamp = Math.max(2, g.targetStamp || 10);

  const kirim = () => {
    let nomor = '';
    if (no.trim()) {
      const n = normalisasiNomor(no);
      if (!n.ok) { setErr(n.pesan); return; }
      nomor = n.nomor;
    }
    setErr('');
    const w = window.open(buatLinkWA(nomor, teks), '_blank', 'noopener,noreferrer');
    if (!w) toast('Jendela WhatsApp diblokir browser. Pakai "Salin teks struk" lalu tempel di WhatsApp.', { tipe: 'peringatan' });
  };

  const kirimStampWA = () => {
    if (!plg) return;
    const n = normalisasiNomor(plg.noWa);
    const pesan = susunPesanStamp(plg, g, { baruDitambah: sukses });
    const w = window.open(buatLinkWA(n.ok ? n.nomor : '', pesan), '_blank', 'noopener,noreferrer');
    if (!w) toast('Jendela WhatsApp diblokir browser.', { tipe: 'peringatan' });
  };

  const cetakLangsung = async () => {
    setMencetak(true);
    try {
      const bytes = buatStrukEscPos(trx, g, { lebar: lebarMm });
      const res = await cetakThermal(bytes, g, modeCetak);
      setBtInfo(infoPrinterBT());
      if (res?.ok) {
        if (!sukses) {
          catatLog([{ aksi: 'Cetak ulang struk', detail: `[${akunAktif?.nama || 'Kasir'}] Mencetak ulang struk ${trx.id} (${lebarMm}mm)` }]);
        }
        toast(modeCetak === 'rawbt' ? `Struk ${lebarMm}mm dikirim ke aplikasi RawBT.` : `Struk ${lebarMm}mm dicetak ke ${res.nama || 'printer thermal'}.`);
      } else {
        toast(res?.pesan || 'Gagal mencetak ke printer thermal.', { tipe: 'error' });
      }
    } catch (e) {
      if (e?.name === 'NotFoundError') {
        toast('Pemilihan printer Bluetooth dibatalkan.', { tipe: 'info' });
      } else {
        toast(e?.message || 'Gagal terhubung ke printer thermal. Coba mode RawBT di Android.', { tipe: 'error' });
      }
    } finally {
      setMencetak(false);
    }
  };

  const tunai = trx.metodeBayar === 'tunai';
  const kasbon = trx.metodeBayar === 'kasbon';
  const sisaKasbon = kasbon ? Math.max(0, (trx.omzet || 0) - (trx.uangDiterima || 0)) : 0;

  return (
    <Modal open onClose={onClose} title={sukses ? 'Transaksi berhasil' : 'Struk Digital & Thermal'} subtitle={`${trx.id} · ${formatWaktu(trx.waktu)}`} size="sm"
      footer={<div className="grid grid-cols-2 gap-3">
        <button type="button" className="btn-outline min-h-14" onClick={kirim}><MessageCircle size={19} aria-hidden="true" />Kirim WA</button>
        <button type="button" className="btn-primary min-h-14 text-base" data-autofocus onClick={onClose}>{sukses ? 'Transaksi Baru' : 'Tutup'}</button>
      </div>}>
      {sukses && (
        <div className="text-center pb-4 mb-4 border-b border-line">
          <svg width="76" height="76" viewBox="0 0 84 84" className="mx-auto anim-pop" aria-hidden="true">
            <circle cx="42" cy="42" r="40" fill={kasbon ? '#FFFBEB' : '#EBF7FF'} /><circle cx="42" cy="42" r="30" fill={kasbon ? '#D97706' : '#0369A1'} />
            <path d="M29 43l9 9 17-19" fill="none" stroke="#fff" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" className="anim-draw" />
          </svg>
          {tunai ? (
            <>
              <p className="mt-3 text-sm font-bold text-muted tracking-wide">KEMBALIAN</p>
              <p className="num text-5xl sm:text-6xl font-extrabold tracking-tight" aria-live="assertive">{rp(trx.kembalian)}</p>
            </>
          ) : kasbon ? (
            <>
              <p className="mt-3 text-sm font-bold text-warn-700 tracking-wide">KASBON TERCATAT (SISA TAGIHAN)</p>
              <p className="num text-4xl sm:text-5xl font-extrabold tracking-tight text-warn-700">{rp(sisaKasbon)}</p>
              {trx.uangDiterima > 0 && <p className="text-xs text-muted mt-1">DP dibayar: {rp(trx.uangDiterima)}</p>}
            </>
          ) : (
            <>
              <p className="mt-3 text-sm font-bold text-muted tracking-wide">{trx.metodeBayar === 'qris' ? 'DIBAYAR LEWAT QRIS' : 'PESANAN ONLINE DITERIMA'}</p>
              <p className="num text-5xl font-extrabold tracking-tight">{rp(trx.omzet)}</p>
            </>
          )}
        </div>
      )}

      {/* Kartu Stamp Digital Pelanggan (jika nomor HP tercatat) */}
      {plg && (
        <div className="rounded-2xl border border-brand-100 bg-gradient-to-br from-[#EBF7FF] to-white p-3.5 mb-4 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-extrabold text-brand-700 flex items-center gap-1.5"><Award size={17} />Kartu Stamp · {plg.nama}</span>
            <span className="text-xs font-extrabold num rounded-full bg-brand-700 text-white px-2.5 py-0.5">{plg.stamp}/{targetStamp}</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {Array.from({ length: Math.min(targetStamp, 15) }, (_, i) => (
              <span key={i} className={cx('size-5 rounded-full grid place-items-center text-[10px] font-bold', i < plg.stamp ? 'bg-brand-700 text-white' : 'bg-white border border-line-strong text-muted')}>{i < plg.stamp ? '✓' : i + 1}</span>
            ))}
          </div>
          <p className="text-xs text-muted">
            {plg.stamp >= targetStamp ? `🎉 Stamp penuh! Pelanggan berhak: ${g.hadiahStamp || 'Gratis 1 Menu'}.` : `${targetStamp - plg.stamp} stamp lagi untuk ${g.hadiahStamp || 'Gratis 1 Menu'}.`}
          </p>
          <button type="button" className="btn-outline w-full min-h-10 text-xs font-bold text-brand-700 border-brand-100" onClick={kirimStampWA}>
            <MessageCircle size={15} />Kirim Notifikasi Stamp ke WA {plg.nama}
          </button>
        </div>
      )}

      {/* Cetak Printer Thermal Bluetooth / RawBT */}
      <div className="rounded-2xl border border-brand-100 bg-brand-50/70 p-3.5 mb-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm font-bold text-brand-700 flex items-center gap-1.5">
            <Printer size={17} aria-hidden="true" />Printer Thermal ({lebarMm}mm)
          </span>
          {btInfo.terhubung && modeCetak === 'bluetooth' && (
            <span className="text-[11px] font-bold rounded-full bg-brand-700 text-white px-2 py-0.5 truncate max-w-[140px]">BT: {btInfo.nama}</span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <Segmen label="Mode cetak thermal" value={modeCetak} onChange={setModeCetak} className="flex-1 bg-white/80"
            opsi={[{ value: 'bluetooth', label: 'Web Bluetooth' }, { value: 'rawbt', label: 'RawBT Android' }]} />
        </div>
        <button type="button" className="btn-primary w-full min-h-12" disabled={mencetak} onClick={cetakLangsung}>
          {mencetak ? <><LoaderCircle size={18} className="animate-spin" aria-hidden="true" />Mencetak ke printer…</>
            : modeCetak === 'rawbt' ? <><Smartphone size={18} aria-hidden="true" />Cetak via RawBT ({lebarMm}mm)</>
            : <><Bluetooth size={18} aria-hidden="true" />Cetak Struk Thermal ({lebarMm}mm)</>}
        </button>
      </div>

      <article className="rounded-2xl border border-dashed border-line-strong p-4 bg-[#FCFCFD]" aria-label="Struk">
        <header className="text-center">
          <p className="font-extrabold">{g.namaToko}</p>
          {g.alamat && <p className="text-xs text-muted">{g.alamat}</p>}
          <p className="text-xs text-muted mt-1 num">{trx.id} · {formatTanggal(trx.tanggal)} {formatWaktu(trx.waktu)}</p>
          <div className="mt-1.5 flex justify-center items-center gap-1.5"><BadgeChannel ch={trx.channel} kecil />{trx.meja && <span className="text-xs font-bold rounded bg-soft px-1.5 py-0.5">{trx.meja}</span>}{trx.kodeOrder && <span className="text-xs num text-muted">{trx.kodeOrder}</span>}</div>
        </header>
        <ul className="mt-3 pt-3 border-t border-dashed border-line-strong space-y-1.5 text-sm">
          {trx.items.map((i) => (
            <li key={i.produkId + i.nama} className="flex justify-between gap-3"><span><span className="num">{i.qty}×</span> {i.nama}<span className="block text-xs text-muted num">@ {rp(i.harga)}</span></span><span className="num">{rp(i.harga * i.qty)}</span></li>
          ))}
        </ul>
        <dl className="mt-3 pt-3 border-t border-dashed border-line-strong space-y-1 text-sm">
          {trx.diskon > 0 && <div className="flex justify-between"><dt>Diskon</dt><dd className="num">-{rp(trx.diskon)}</dd></div>}
          <div className="flex justify-between font-extrabold text-base"><dt>Total</dt><dd className="num">{rp(trx.omzet)}</dd></div>
          <div className="flex justify-between"><dt className="text-muted">Bayar</dt><dd>{LABEL_METODE[trx.metodeBayar]}</dd></div>
          {tunai && <div className="flex justify-between"><dt className="text-muted">Uang diterima</dt><dd className="num">{rp(trx.uangDiterima)}</dd></div>}
          {tunai && <div className="flex justify-between"><dt className="text-muted">Kembalian</dt><dd className="num">{rp(trx.kembalian)}</dd></div>}
          {kasbon && trx.uangDiterima > 0 && <div className="flex justify-between"><dt className="text-muted">DP dibayar</dt><dd className="num">{rp(trx.uangDiterima)}</dd></div>}
          {kasbon && <div className="flex justify-between font-bold text-warn-700"><dt>Sisa kasbon</dt><dd className="num">{rp(sisaKasbon)}</dd></div>}
        </dl>
        {trx.status === 'void' && <p className="mt-2 text-center text-sm font-extrabold text-danger">VOID · {trx.alasanVoid}</p>}
        {g.footerStruk && <p className="mt-3 pt-3 border-t border-dashed border-line-strong text-center text-xs text-muted">{g.footerStruk}</p>}
      </article>
      <Field label="Nomor WhatsApp pembeli" htmlFor="wa-pembeli" error={err} help="Boleh dikosongkan untuk memilih kontak di WhatsApp." className="mt-4">
        <input id="wa-pembeli" className={cx('input num')} inputMode="tel" autoComplete="off" placeholder="0812 3456 7890" value={no} aria-invalid={!!err || undefined}
          onChange={(e) => { setNo(e.target.value.slice(0, 20)); setErr(''); }} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); kirim(); } }} />
      </Field>
      <button type="button" className="btn-ghost w-full mt-2" onClick={async () => toast((await salinTeks(teks.replace(/\*/g, ''))) ? 'Teks struk disalin.' : 'Gagal menyalin.', { tipe: 'info' })}><Copy size={17} aria-hidden="true" />Salin teks struk</button>
    </Modal>
  );
}
