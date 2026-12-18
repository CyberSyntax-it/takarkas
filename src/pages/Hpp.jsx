import { useEffect, useMemo, useState } from 'react';
import { Plus, Search, Pencil, CopyPlus, Trash2, Calculator, TriangleAlert, CircleCheck, Package, X, ArrowRight, FlaskConical, List, ScanBarcode } from 'lucide-react';
import { useApp } from '../state/store.jsx';
import { Kosong, Ubin, InputUang, Field, Bantu, ISTILAH, cx, Konfirmasi, useMedia } from '../components/ui.jsx';
import BarcodeScanner from '../components/BarcodeScanner.jsx';
import { formatRupiah as rp, formatPersen } from '../lib/format.js';
import { hitungHPP, hitungMargin, hargaDariMargin, hargaOnline, simulasiPorsi, tarifKomisi, tarifTertinggi, biayaDariBeli, rincianBahan, clampMargin, LABEL_CHANNEL, PLATFORM } from '../lib/calc.js';
import { uid } from '../lib/ids.js';

const KATEGORI_DASAR = ['Kopi', 'Non-Kopi', 'Makanan', 'Camilan'];
const CONTOH_BAHAN = ['Biji Kopi 18gr', 'Susu UHT 150ml', 'Cup & Sedotan'];

/** Draft kosong untuk mode tambah. */
const draftBaru = (kategori = '') => ({ id: null, nama: '', kategori, barcode: '', bahan: [{ id: uid('b'), nama: '', biaya: 0 }], biayaTambahan: 0, sumber: 'margin', margin: '50', hargaOffline: 0, onlineManual: false, hargaOnline: 0, lacakStok: false, stok: 20, stokMin: 5 });
/** Draft dari produk (mode ubah / duplikat). */
const draftDari = (p, salinan = false) => ({
  id: salinan ? null : p.id, nama: salinan ? `${p.nama} (salinan)`.slice(0, 60) : p.nama, kategori: p.kategori,
  barcode: salinan ? '' : (p.barcode || ''),
  bahan: p.bahan.map((b) => ({ ...b, id: salinan ? uid('b') : b.id })), biayaTambahan: p.biayaTambahan,
  sumber: 'harga', margin: String(Math.round(hitungMargin(p.hargaOffline, hitungHPP(p)))), hargaOffline: p.hargaOffline,
  onlineManual: true, hargaOnline: p.hargaOnline,
  lacakStok: p.stok != null, stok: p.stok ?? 20, stokMin: p.stokMin ?? 5,
});

/** Turunan angka draft: HPP, harga offline/online, simulasi. */
export function hitungDraft(d, g) {
  const hpp = hitungHPP(d);
  const off = d.sumber === 'margin' ? hargaDariMargin(hpp, Number(d.margin) || 0) : d.hargaOffline;
  const k = tarifTertinggi(g);
  const saranOn = hargaOnline(off, k);
  const on = d.onlineManual ? d.hargaOnline : saranOn;
  return { hpp, off, on, k, saranOn, sOff: simulasiPorsi(off, hpp, 0), sOn: simulasiPorsi(on, hpp, k), margin: hitungMargin(off, hpp) };
}

export default function Hpp({ fokusProduk, setFokusProduk }) {
  const { data } = useApp();
  const lebar = useMedia('(min-width: 1536px)');
  const [tab, setTab] = useState(data.produk.length ? 'katalog' : 'racik');
  const [draft, setDraft] = useState(() => draftBaru());

  useEffect(() => {
    if (!fokusProduk) return;
    const p = data.produk.find((x) => x.id === fokusProduk);
    if (p) { setDraft(draftDari(p)); setTab('racik'); }
    setFokusProduk(null);
  }, [fokusProduk, data.produk, setFokusProduk]);

  const muat = (d) => { setDraft(d); setTab('racik'); try { document.getElementById('konten')?.scrollTo({ top: 0 }); } catch { /* */ } };
  const form = <FormRacik draft={draft} setDraft={setDraft} />;
  const katalog = <Katalog onUbah={(p) => muat(draftDari(p))} onDuplikat={(p) => muat(draftDari(p, true))} onBaru={() => muat(draftBaru())} />;

  return (
    <div className="px-3 md:px-5 py-4 pb-10 max-w-[1400px]">
      {lebar ? (
        <div className="grid grid-cols-[minmax(0,560px)_minmax(0,1fr)] gap-6 items-start">{form}{katalog}</div>
      ) : (
        <>
          <div role="tablist" aria-label="Kalkulator HPP" className="flex rounded-xl bg-soft p-1 gap-1 mb-4 sm:inline-flex">
            {[['racik', draft.id ? 'Ubah Produk' : 'Racik HPP', FlaskConical], ['katalog', `Katalog Produk (${data.produk.length})`, List]].map(([id, l, I]) => (
              <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className={cx('press flex-1 min-h-11 px-4 rounded-lg text-sm font-bold inline-flex items-center justify-center gap-2', tab === id ? 'bg-card shadow-[var(--shadow-card)]' : 'text-muted')}><I size={17} aria-hidden="true" />{l}</button>
            ))}
          </div>
          {tab === 'racik' ? form : katalog}
        </>
      )}
    </div>
  );
}

/* ================= Form Racik HPP & Simulasi Harga ================= */
function FormRacik({ draft: d, setDraft }) {
  const { data, jalankan, toast } = useApp();
  const g = data.pengaturan;
  const [err, setErr] = useState({});
  const [kalk, setKalk] = useState(null);
  const [scanOpen, setScanOpen] = useState(false);
  const set = (patch) => { setDraft((x) => ({ ...x, ...patch })); setErr({}); };
  const setBahan = (id, patch) => set({ bahan: d.bahan.map((b) => (b.id === id ? { ...b, ...patch } : b)) });
  const h = hitungDraft(d, g);
  const rincian = rincianBahan(d).filter((b) => b.biaya > 0).sort((a, b) => b.biaya - a.biaya);
  const kategori = useMemo(() => [...new Set([...KATEGORI_DASAR, ...data.produk.map((p) => p.kategori)])], [data.produk]);
  const onlineRendah = h.on < h.off;

  const simpan = async () => {
    const e = {};
    if (!d.nama.trim()) e.nama = 'Nama produk wajib diisi.';
    if (!d.bahan.some((b) => Number(b.biaya) > 0)) e.bahan = 'Isi minimal 1 bahan dengan biaya lebih dari Rp 0.';
    if (h.off <= 0) e.harga = 'Harga jual offline harus lebih dari Rp 0.';
    if (onlineRendah) e.online = 'Harga online tidak boleh lebih rendah dari harga offline.';
    setErr(e);
    if (Object.keys(e).length) return;
    const r = await jalankan({ type: 'produk.simpan', produk: { id: d.id, idBaru: uid('p'), nama: d.nama, kategori: d.kategori, barcode: d.barcode, bahan: d.bahan, biayaTambahan: d.biayaTambahan, hargaOffline: h.off, hargaOnline: h.on, stok: d.lacakStok ? Math.max(0, Number(d.stok) || 0) : null, stokMin: d.lacakStok ? Math.max(0, Number(d.stokMin) || 0) : 5 } });
    if (!r.ok) return;
    toast(d.id ? `${r.hasil.nama} diperbarui di katalog kasir.` : `${r.hasil.nama} ditambahkan ke katalog kasir.`);
    setDraft(draftBaru(r.hasil.kategori));
  };

  return (
    <section className="card p-4 sm:p-5" aria-labelledby="judul-racik">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id="judul-racik" className="text-lg font-extrabold">{d.id ? `Ubah: ${d.nama || 'produk'}` : 'Racik HPP & Tambah Produk'}</h2>
          <p className="text-sm text-muted">Hitung modal per porsi, lalu tentukan harga jual yang aman.</p>
        </div>
        {(d.id || d.nama) && <button type="button" className="btn-ghost min-h-10 text-sm" onClick={() => { setDraft(draftBaru()); setErr({}); }}>{d.id ? 'Batal Edit' : 'Kosongkan'}</button>}
      </div>

      <div className="mt-4 space-y-4">
        <Field label="Nama produk" htmlFor="p-nama" error={err.nama}>
          <input id="p-nama" className="input" maxLength={60} placeholder="mis. Kopi Susu Gula Aren" value={d.nama} onChange={(e) => set({ nama: e.target.value })} enterKeyHint="next" aria-invalid={!!err.nama || undefined} />
        </Field>
        <Field label="Barcode / SKU produk (opsional)" htmlFor="p-barcode" help="Untuk scan cepat lewat kamera HP di Kasir (cocok untuk produk kemasan/botolan).">
          <div className="flex gap-2">
            <input id="p-barcode" className="input num flex-1" maxLength={40} placeholder="mis. 8991002100011" value={d.barcode || ''} onChange={(e) => set({ barcode: e.target.value })} />
            <button type="button" className="btn-outline px-3.5 shrink-0" onClick={() => setScanOpen(true)}><ScanBarcode size={18} aria-hidden="true" />Scan</button>
          </div>
        </Field>
        <div>
          <p className="field-label" id="lbl-kat">Kategori</p>
          <div className="flex flex-wrap gap-2" role="group" aria-labelledby="lbl-kat">
            {kategori.map((k) => <button key={k} type="button" className="chip" aria-pressed={d.kategori === k} onClick={() => set({ kategori: k })}>{k}</button>)}
          </div>
          <Field label="Atau ketik kategori baru" htmlFor="p-kat" className="mt-2"><input id="p-kat" className="input" maxLength={30} value={kategori.includes(d.kategori) ? '' : d.kategori} placeholder="mis. Minuman Segar" onChange={(e) => set({ kategori: e.target.value })} /></Field>
        </div>

        <fieldset>
          <legend className="font-bold">Rincian bahan per porsi <Bantu teks={ISTILAH.hpp} /></legend>
          <p className="text-sm text-muted mb-2">Tahu harga beli kemasannya saja? Ketuk <b>Bantu hitung</b>.</p>
          <ul className="space-y-2">
            {d.bahan.map((b, i) => (
              <li key={b.id} className="rounded-xl border border-line p-2.5">
                <div className="flex flex-wrap sm:flex-nowrap items-end gap-2">
                  <Field label={`Nama bahan ${i + 1}`} htmlFor={`bn-${b.id}`} className="basis-full sm:basis-auto sm:flex-1 min-w-0"><input id={`bn-${b.id}`} className="input" maxLength={60} placeholder={CONTOH_BAHAN[i % 3]} value={b.nama} onChange={(e) => setBahan(b.id, { nama: e.target.value })} /></Field>
                  <Field label="Biaya per porsi" htmlFor={`bb-${b.id}`} className="flex-1 sm:flex-none sm:w-36 min-w-0"><InputUang id={`bb-${b.id}`} value={b.biaya} onChange={(v) => setBahan(b.id, { biaya: v })} /></Field>
                  <button type="button" className={cx('btn-icon shrink-0', kalk === b.id && 'bg-soft')} aria-label={`Bantu hitung biaya ${b.nama || `bahan ${i + 1}`}`} aria-expanded={kalk === b.id} onClick={() => setKalk(kalk === b.id ? null : b.id)}><Calculator size={19} /></button>
                  <button type="button" className="btn-icon shrink-0 text-danger hover:bg-danger-50" aria-label={`Hapus baris ${b.nama || `bahan ${i + 1}`}`} disabled={d.bahan.length <= 1} onClick={() => set({ bahan: d.bahan.filter((x) => x.id !== b.id) })}><X size={19} /></button>
                </div>
                {kalk === b.id && <BantuHitung b={b} onPakai={(biaya, beli) => { setBahan(b.id, { biaya, beli }); setKalk(null); }} />}
              </li>
            ))}
          </ul>
          {err.bahan && <p className="mt-1 text-sm font-semibold text-danger" role="alert">{err.bahan}</p>}
          <button type="button" className="btn-outline mt-2 w-full sm:w-auto" onClick={() => set({ bahan: [...d.bahan, { id: uid('b'), nama: '', biaya: 0 }] })}><Plus size={18} aria-hidden="true" />Tambah Bahan</button>
        </fieldset>
        <Field label="Biaya tambahan / operasional per porsi (opsional)" htmlFor="p-tambahan" help="Listrik, gas, sabun cuci. Perkiraan kasar sudah cukup." className="max-w-xs">
          <InputUang id="p-tambahan" value={d.biayaTambahan} onChange={(v) => set({ biayaTambahan: v })} />
        </Field>

        <div className="rounded-2xl border border-line p-3.5 space-y-2.5">
          <label className="flex items-center gap-3 min-h-10 cursor-pointer">
            <input type="checkbox" className="size-5 accent-[#0369A1]" checked={!!d.lacakStok} onChange={(e) => set({ lacakStok: e.target.checked })} />
            <span><b className="block text-sm">Lacak stok harian (opsional)</b><span className="text-xs text-muted">Stok otomatis berkurang saat terjual di Kasir dan muncul peringatan bila menipis.</span></span>
          </label>
          {d.lacakStok && (
            <div className="grid grid-cols-2 gap-3 pt-1">
              <Field label="Stok saat ini (porsi)" htmlFor="p-stok"><input id="p-stok" inputMode="numeric" className="input num" value={d.stok} onChange={(e) => set({ stok: e.target.value.replace(/\D/g, '').slice(0, 6) })} /></Field>
              <Field label="Peringatan jika stok ≤" htmlFor="p-stokmin"><input id="p-stokmin" inputMode="numeric" className="input num" value={d.stokMin} onChange={(e) => set({ stokMin: e.target.value.replace(/\D/g, '').slice(0, 5) })} /></Field>
            </div>
          )}
        </div>

        {/* Total HPP real-time + rincian bahan termahal */}
        <div className="rounded-2xl bg-soft p-4" aria-live="polite">
          <p className="text-sm text-muted">Total HPP per porsi</p>
          <p className="num text-3xl font-extrabold">{rp(h.hpp)}</p>
          {rincian.length > 0 && (
            <ul className="mt-3 space-y-1.5" aria-label="Porsi tiap bahan terhadap total">
              {rincian.map((b, i) => (
                <li key={i} className="text-sm">
                  <div className="flex justify-between gap-2"><span className="truncate">{b.nama}</span><span className="num text-muted shrink-0">{rp(b.biaya)} · {formatPersen(b.persen, 0)}</span></div>
                  <div className="h-1.5 rounded-full bg-line mt-0.5 overflow-hidden" aria-hidden="true"><div className={cx('h-full rounded-full', i === 0 ? 'bg-warn' : 'bg-[#94A3B8]')} style={{ width: `${b.persen}%` }} /></div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Simulasi harga jual & margin */}
        <fieldset className="space-y-3">
          <legend className="font-bold">Harga jual & margin <Bantu teks={ISTILAH.margin} /></legend>
          <p className="text-sm text-muted -mt-1">Margin dihitung dari harga jual: (harga - modal) ÷ harga.</p>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Target margin cepat">
            {[30, 50, 70].map((m) => <button key={m} type="button" className="chip" aria-pressed={d.sumber === 'margin' && Number(d.margin) === m} onClick={() => set({ sumber: 'margin', margin: String(m) })}>Margin {m}%</button>)}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Target margin" htmlFor="p-margin">
              <div className="relative"><input id="p-margin" className="input num pr-9" inputMode="numeric" value={d.sumber === 'margin' ? d.margin : (h.off ? Math.round(h.margin) : '')}
                onChange={(e) => { const v = e.target.value.replace(/\D/g, '').slice(0, 2); set({ sumber: 'margin', margin: v === '' ? '' : String(clampMargin(v)) }); }} /><span className="absolute right-3 top-1/2 -translate-y-1/2 text-muted font-semibold">%</span></div>
            </Field>
            <Field label="Atau harga jual offline" htmlFor="p-off" error={err.harga}>
              <InputUang id="p-off" value={h.off} onChange={(v) => set({ sumber: 'harga', hargaOffline: v })} invalid={!!err.harga} />
            </Field>
          </div>
        </fieldset>

        <div className="grid sm:grid-cols-2 gap-3">
          <div className="rounded-2xl border border-line p-4">
            <p className="text-sm font-bold">Harga Jual Offline</p>
            <p className="text-xs text-muted">Dine-in / takeaway</p>
            <p className="num text-2xl font-extrabold mt-1">{rp(h.off)}</p>
            <p className="text-sm mt-1">Untung <b className={cx('num', h.sOff.untung < 0 ? 'text-danger' : 'text-brand-700')}>{rp(h.sOff.untung)}</b>/porsi · margin nyata <b className="num">{formatPersen(h.margin)}</b></p>
          </div>
          <div className="rounded-2xl border border-line p-4">
            <p className="text-sm font-bold">Harga Jual Online</p>
            <p className="text-xs text-muted">GoFood / GrabFood / ShopeeFood</p>
            <p className="num text-2xl font-extrabold mt-1">{rp(h.on)}</p>
            <p className="text-sm mt-1 leading-relaxed">Pelanggan bayar <b className="num">{rp(h.on)}</b> → potongan aplikasi <b className="num text-warn-700">{rp(h.sOn.komisi)}</b> → Anda terima <b className="num">{rp(h.sOn.terima)}</b> → untung <b className={cx('num', h.sOn.untung < 0 ? 'text-danger' : 'text-brand-700')}>{rp(h.sOn.untung)}</b></p>
          </div>
        </div>
        <label className="flex items-center gap-3 min-h-11 cursor-pointer">
          <input type="checkbox" className="size-5 accent-[#0369A1]" checked={d.onlineManual} onChange={(e) => set({ onlineManual: e.target.checked, hargaOnline: h.on })} />
          <span className="font-semibold">Atur harga online sendiri</span>
        </label>
        {d.onlineManual && (
          <Field label="Harga online" htmlFor="p-on" error={err.online} help={`Saran agar potongan ${formatPersen(h.k * 100, 0)} tertutup: ${rp(h.saranOn)}`}>
            <InputUang id="p-on" value={d.hargaOnline} onChange={(v) => set({ hargaOnline: v })} invalid={onlineRendah} />
          </Field>
        )}
        {new Set(PLATFORM.map((p) => tarifKomisi(p, g))).size > 1 && (
          <p className="text-xs text-muted">Per platform: {PLATFORM.map((p) => `${LABEL_CHANNEL[p]} untung ${rp(simulasiPorsi(h.on, h.hpp, tarifKomisi(p, g)).untung)}`).join(' · ')}</p>
        )}

        <ul className="space-y-2" aria-live="polite">
          {h.off > 0 && h.off < h.hpp && <Peringatan tipe="rugi" teks={`Rugi: harga ${rp(h.off)} di bawah modal ${rp(h.hpp)}.`} />}
          {h.off >= h.hpp && h.off > 0 && h.margin < g.ambangMarginTipis && <Peringatan tipe="tipis" teks={`Margin tipis: ${formatPersen(h.margin)}, di bawah batas ${g.ambangMarginTipis}%.`} />}
          {onlineRendah && <Peringatan tipe="rugi" teks="Harga online lebih rendah dari harga offline. Ini pasti merugikan setelah potongan aplikasi, jadi tidak bisa disimpan." />}
          {d.onlineManual && !onlineRendah && h.on < h.saranOn && <Peringatan tipe="tipis" teks={`Harga online belum menutup potongan aplikasi. Saran ${rp(h.saranOn)}.`} />}
          {h.off > 0 && h.margin >= g.ambangMarginTipis && !onlineRendah && h.sOn.untung >= h.sOff.untung && <li className="flex gap-2 text-sm font-semibold text-brand-700"><CircleCheck size={17} className="shrink-0" aria-hidden="true" />Harga aman: untung online sama atau lebih besar dari offline.</li>}
        </ul>
      </div>
      <div className="sticky bottom-0 -mx-4 sm:-mx-5 px-4 sm:px-5 pt-3 pb-3 mt-4 bg-card border-t border-line rounded-b-[var(--radius-card)]">
        <button type="button" className="btn-primary w-full min-h-14 text-base" onClick={simpan} disabled={onlineRendah}>Simpan ke Katalog Kasir<ArrowRight size={18} aria-hidden="true" /></button>
        {d.id && <p className="field-help text-center">Perubahan harga perlu konfirmasi PIN Pemilik. Transaksi lama tidak berubah.</p>}
      </div>
      <BarcodeScanner open={scanOpen} onClose={() => setScanOpen(false)} judul="Scan Barcode untuk Produk" onDeteksi={(kode) => { set({ barcode: kode }); setScanOpen(false); toast(`Barcode ${kode} diisikan.`); }} />
    </section>
  );
}

function Peringatan({ tipe, teks }) {
  return <li className={cx('flex gap-2 text-sm font-semibold rounded-xl p-3', tipe === 'rugi' ? 'bg-danger-50 text-danger' : 'bg-warn-50 text-warn-700')} role="alert"><TriangleAlert size={17} className="shrink-0 mt-px" aria-hidden="true" />{teks}</li>;
}

/** Bantu hitung: harga beli kemasan ÷ isi × pemakaian per porsi. */
function BantuHitung({ b, onPakai }) {
  const [harga, setHarga] = useState(b.beli?.harga || 0);
  const [isi, setIsi] = useState(b.beli?.isi ? String(b.beli.isi) : '');
  const [pakai, setPakai] = useState(b.beli?.pakai ? String(b.beli.pakai) : '');
  const [satuan, setSatuan] = useState(b.beli?.satuan || 'gram');
  const hasil = biayaDariBeli(harga, isi, pakai);
  const angka = (v) => v.replace(/[^\d.,]/g, '').replace(',', '.').slice(0, 8);
  return (
    <div className="mt-2.5 rounded-xl bg-soft p-3">
      <p className="text-sm font-semibold mb-2">Bantu hitung dari harga beli</p>
      <div className="grid grid-cols-2 gap-2 items-end">
        <Field label="Harga beli kemasan" htmlFor={`kh-${b.id}`} className="col-span-2"><InputUang id={`kh-${b.id}`} value={harga} onChange={setHarga} placeholder="180.000" /></Field>
        <Field label="Isi kemasan" htmlFor={`ki-${b.id}`}><input id={`ki-${b.id}`} className="input num" inputMode="decimal" value={isi} onChange={(e) => setIsi(angka(e.target.value))} placeholder="1000" /></Field>
        <Field label="Satuan" htmlFor={`ks-${b.id}`}><select id={`ks-${b.id}`} className="input" value={satuan} onChange={(e) => setSatuan(e.target.value)}>{['gram', 'ml', 'pcs', 'lembar', 'sdm'].map((s) => <option key={s}>{s}</option>)}</select></Field>
        <Field label={`Pemakaian per porsi (${satuan})`} htmlFor={`kp-${b.id}`} className="col-span-2"><input id={`kp-${b.id}`} className="input num" inputMode="decimal" value={pakai} onChange={(e) => setPakai(angka(e.target.value))} placeholder="18" /></Field>
      </div>
      <div className="flex items-center justify-between gap-3 mt-3">
        <p className="text-sm">Biaya per porsi: <b className="num">{rp(hasil)}</b></p>
        <button type="button" className="btn-primary min-h-11" disabled={!hasil} onClick={() => onPakai(hasil, { harga, isi: Number(isi), pakai: Number(pakai), satuan })}>Pakai {rp(hasil)}</button>
      </div>
    </div>
  );
}

/* ================= Katalog produk ================= */
function Katalog({ onUbah, onDuplikat, onBaru }) {
  const { data, jalankan, toast } = useApp();
  const g = data.pengaturan;
  const [cari, setCari] = useState('');
  const [kat, setKat] = useState('Semua');
  const [hapus, setHapus] = useState(null);
  const tabel = useMedia('(min-width: 1024px)');
  const kategori = useMemo(() => ['Semua', ...new Set(data.produk.map((p) => p.kategori))], [data.produk]);
  const list = useMemo(() => {
    const q = cari.trim().toLowerCase();
    return data.produk.filter((p) => (kat === 'Semua' || p.kategori === kat) && (!q || p.nama.toLowerCase().includes(q)));
  }, [data.produk, cari, kat]);
  const yaHapus = async () => {
    const p = hapus; setHapus(null);
    const r = await jalankan({ type: 'produk.hapus', id: p.id });
    if (r.ok) toast(`${p.nama} dihapus dari katalog. Riwayat transaksi tidak berubah.`, { tipe: 'info' });
  };
  const badge = (p) => {
    const hpp = hitungHPP(p), m = hitungMargin(p.hargaOffline, hpp);
    if (p.hargaOffline < hpp) return <span className="text-[11px] font-extrabold rounded-md px-1.5 py-0.5 bg-danger-50 text-danger border border-[#FECDD3]">Rugi</span>;
    if (m < g.ambangMarginTipis) return <span className="text-[11px] font-extrabold rounded-md px-1.5 py-0.5 bg-warn-50 text-warn-700 border border-warn-100">Tipis</span>;
    return null;
  };
  const aksi = (p) => (
    <div className="inline-flex gap-1">
      <button type="button" className="btn-icon" onClick={() => onUbah(p)} aria-label={`Edit ${p.nama}`} title="Edit"><Pencil size={18} /></button>
      <button type="button" className="btn-icon" onClick={() => onDuplikat(p)} aria-label={`Duplikat ${p.nama}`} title="Duplikat"><CopyPlus size={18} /></button>
      <button type="button" className="btn-icon text-danger border border-transparent hover:border-danger hover:bg-danger-50 ml-2" onClick={() => setHapus(p)} aria-label={`Hapus ${p.nama}`} title="Hapus"><Trash2 size={18} /></button>
    </div>
  );
  return (
    <section aria-labelledby="judul-katalog">
      <div className="flex flex-wrap items-center gap-3 mb-3">
        <h2 id="judul-katalog" className="text-lg font-extrabold mr-auto">Katalog Produk <span className="text-muted font-semibold text-base">({data.produk.length})</span></h2>
        <button type="button" className="btn-outline min-h-11" onClick={onBaru}><Plus size={18} aria-hidden="true" />Produk Baru</button>
      </div>
      {data.produk.length === 0 ? (
        <div className="card"><Kosong icon={Package} judul="Belum ada menu" teks="Isi form Racik HPP lalu ketuk Simpan ke Katalog Kasir. Menu langsung muncul di Kasir." aksi={<button type="button" className="btn-primary" onClick={onBaru}>Tambah Menu Pertama</button>} /></div>
      ) : (
        <>
          <div className="relative mb-3">
            <Search size={20} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-lg pointer-events-none" aria-hidden="true" />
            <label htmlFor="cari-hpp" className="sr-only">Cari produk</label>
            <input id="cari-hpp" type="search" className="input pl-11" placeholder="Cari produk…" value={cari} onChange={(e) => setCari(e.target.value)} />
          </div>
          <div className="flex gap-2 overflow-x-auto no-scrollbar mb-3" role="group" aria-label="Filter kategori">
            {kategori.map((k) => <button key={k} type="button" className="chip" aria-pressed={kat === k} onClick={() => setKat(k)}>{k}</button>)}
          </div>
          {list.length === 0 ? <div className="card"><Kosong icon={Search} judul="Produk tidak ditemukan" aksi={<button type="button" className="btn-outline" onClick={() => { setCari(''); setKat('Semua'); }}>Tampilkan Semua</button>} /></div> : tabel ? (
            <div className="card overflow-hidden">
              <table className="w-full text-sm">
                <thead className="bg-soft text-muted text-left"><tr>
                  <th className="px-4 py-3 font-semibold">Produk</th><th className="px-2 py-3 font-semibold">Kategori</th>
                  <th className="px-2 py-3 font-semibold text-right">HPP</th><th className="px-2 py-3 font-semibold text-right">Offline</th><th className="px-2 py-3 font-semibold text-right">Online</th>
                  <th className="px-2 py-3 font-semibold text-right">Margin</th><th className="px-4 py-3 font-semibold text-right">Aksi</th></tr></thead>
                <tbody className="divide-y divide-line">
                  {list.map((p) => { const hpp = hitungHPP(p), m = hitungMargin(p.hargaOffline, hpp); return (
                    <tr key={p.id}>
                      <td className="px-4 py-2.5"><div className="flex items-center gap-3"><Ubin nama={p.nama} kategori={p.kategori} size={34} /><div><span className="font-semibold block">{p.nama}</span><span className="flex items-center gap-2 text-[11px]">{p.barcode && <span className="num text-muted">{p.barcode}</span>}{p.stok != null && <span className={cx('font-bold', p.stok === 0 ? 'text-danger' : p.stok <= (p.stokMin ?? 5) ? 'text-warn-700' : 'text-muted')}>Stok: {p.stok}</span>}</span></div></div></td>
                      <td className="px-2 py-2.5 text-muted">{p.kategori}</td>
                      <td className="px-2 py-2.5 text-right num">{rp(hpp)}</td><td className="px-2 py-2.5 text-right num font-semibold">{rp(p.hargaOffline)}</td><td className="px-2 py-2.5 text-right num">{rp(p.hargaOnline)}</td>
                      <td className="px-2 py-2.5 text-right"><span className="inline-flex items-center gap-1.5 justify-end">{badge(p)}<span className="num font-semibold">{formatPersen(m)}</span></span></td>
                      <td className="px-4 py-1.5 text-right whitespace-nowrap">{aksi(p)}</td>
                    </tr>); })}
                </tbody>
              </table>
            </div>
          ) : (
            <ul className="grid sm:grid-cols-2 gap-3">
              {list.map((p) => { const hpp = hitungHPP(p), m = hitungMargin(p.hargaOffline, hpp); return (
                <li key={p.id} className="card p-4">
                  <div className="flex items-start gap-3"><Ubin nama={p.nama} kategori={p.kategori} />
                    <div className="flex-1 min-w-0"><p className="font-bold leading-snug">{p.nama}</p><p className="text-xs text-muted">{p.kategori}{p.stok != null ? ` · Stok ${p.stok}` : ''}</p></div>
                    <span className="flex items-center gap-1.5">{badge(p)}<span className="num font-extrabold">{formatPersen(m)}</span></span></div>
                  <dl className="grid grid-cols-3 gap-2 mt-3 text-sm">
                    <div><dt className="text-xs text-muted">HPP</dt><dd className="num font-semibold">{rp(hpp)}</dd></div>
                    <div><dt className="text-xs text-muted">Offline</dt><dd className="num font-semibold">{rp(p.hargaOffline)}</dd></div>
                    <div><dt className="text-xs text-muted">Online</dt><dd className="num font-semibold">{rp(p.hargaOnline)}</dd></div>
                  </dl>
                  <div className="mt-3 pt-2 border-t border-line flex justify-end">{aksi(p)}</div>
                </li>); })}
            </ul>
          )}
        </>
      )}
      <Konfirmasi open={!!hapus} onClose={() => setHapus(null)} judul={`Hapus ${hapus?.nama || ''}?`} pesan="Produk hilang dari katalog kasir. Riwayat transaksi lama tidak berubah." labelYa={`Hapus ${hapus?.nama || ''}`} onYa={yaHapus} />
    </section>
  );
}

