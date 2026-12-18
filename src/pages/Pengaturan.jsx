import { useEffect, useMemo, useState } from 'react';
import { Store, Bike, Type, ShieldCheck, Database, LifeBuoy, KeyRound, ScrollText, Smartphone, DatabaseBackup, ShieldAlert, Printer, Bluetooth, Unplug, Users, UserPlus, Trash2, Pencil } from 'lucide-react';
import { useApp } from '../state/store.jsx';
import { Modal, Field, Segmen, cx, Bantu, ISTILAH } from '../components/ui.jsx';
import { cekKekuatanPin } from '../lib/security/auth.js';
import { verifikasiRantai } from '../lib/security/auditLog.js';
import { formatTanggal, formatWaktu } from '../lib/format.js';
import { dateKey } from '../lib/tanggal.js';
import { buatTesCetakEscPos, cetakThermal, dukunganBluetooth, hubungkanPrinterBT, infoPrinterBT, putusPrinterBT } from '../lib/printer.js';

function Bagian({ icon: I, judul, children }) {
  return (
    <section className="py-5 first:pt-0 border-b border-line last:border-0" aria-label={judul}>
      <h3 className="font-extrabold flex items-center gap-2 mb-3"><I size={19} className="text-muted-lg" aria-hidden="true" />{judul}</h3>
      {children}
    </section>
  );
}
function Saklar({ label, help, checked, onChange }) {
  return (
    <label className="flex items-center gap-3 min-h-12 cursor-pointer">
      <span className="flex-1"><span className="font-semibold block">{label}</span>{help && <span className="text-sm text-muted">{help}</span>}</span>
      <input type="checkbox" role="switch" className="peer sr-only" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span aria-hidden="true" className="relative w-12 h-7 rounded-full bg-line-strong peer-checked:bg-brand-700 transition-colors peer-focus-visible:ring-4 peer-focus-visible:ring-ink after:absolute after:top-1 after:left-1 after:size-5 after:rounded-full after:bg-white after:shadow after:transition-transform peer-checked:after:translate-x-5" />
    </label>
  );
}
const Persen = ({ id, value, onChange }) => (
  <div className="relative"><input id={id} className="input num pr-9" inputMode="numeric" value={value} onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, 3))} /><span className="absolute right-3 top-1/2 -translate-y-1/2 text-muted font-semibold">%</span></div>
);

/** Pengaturan: Owner melihat semua; Kasir hanya melihat Printer Thermal & Suara/Tampilan. */
export default function Pengaturan({ onClose, bukaBackup, ulangTur, install }) {
  const { data, peran, akunAktif, daftarKasir, infoBrankas, jalankan, toast, tampilan, setTampilan } = useApp();
  const pemilik = peran === 'pemilik';
  const g = data.pengaturan;
  const awal = () => ({ namaToko: g.namaToko, alamat: g.alamat, noWaToko: g.noWaToko, footerStruk: g.footerStruk, hariKerjaBulan: String(g.hariKerjaBulan || 30), targetStamp: String(g.targetStamp || 10), hadiahStamp: g.hadiahStamp || 'Gratis 1 Menu Pilihan', komisi: { ...g.komisi }, ambangMarginTipis: String(g.ambangMarginTipis), batasDiskonKasir: String(g.batasDiskonKasir) });
  const [f, setF] = useState(awal);
  const [err, setErr] = useState('');
  const [dialog, setDialog] = useState(null); // null | 'pemilik' | 'log' | 'tambahKasir' | { tipe:'editKasir', kasir } | { tipe:'hapusKasir', kasir }
  const [btInfo, setBtInfo] = useState(() => infoPrinterBT());
  const [sibukPrint, setSibukPrint] = useState(false);
  const [statusLog, setStatusLog] = useState(null);
  const kotor = pemilik && JSON.stringify(f) !== JSON.stringify(awal());

  useEffect(() => {
    if (!pemilik) return undefined;
    let aktif = true;
    verifikasiRantai(data.log || []).then((res) => { if (aktif) setStatusLog(res); }).catch(() => {});
    return () => { aktif = false; };
  }, [pemilik, data.log]);

  const simpan = async () => {
    if (!f.namaToko.trim()) { setErr('Nama toko tidak boleh kosong.'); return; }
    setErr('');
    const r = await jalankan({ type: 'pengaturan.ubah', patch: { namaToko: f.namaToko, alamat: f.alamat, noWaToko: f.noWaToko, footerStruk: f.footerStruk, hariKerjaBulan: Number(f.hariKerjaBulan) || 30, targetStamp: Number(f.targetStamp) || 10, hadiahStamp: f.hadiahStamp, komisi: Object.fromEntries(Object.entries(f.komisi).map(([k, v]) => [k, Number(v)])), ambangMarginTipis: Number(f.ambangMarginTipis), batasDiskonKasir: Number(f.batasDiskonKasir) } });
    if (r.ok) { setTampilan({ namaToko: f.namaToko.trim() }); toast('Pengaturan tersimpan.'); }
  };
  const langsung = (patch) => jalankan({ type: 'pengaturan.ubah', patch });

  const hubungkanBT = async () => {
    setSibukPrint(true);
    try {
      const h = await hubungkanPrinterBT();
      setBtInfo(infoPrinterBT());
      toast(`Terhubung ke printer: ${h.nama}`);
    } catch (e) {
      if (e?.name !== 'NotFoundError') toast(e?.message || 'Gagal menghubungkan printer Bluetooth.', { tipe: 'error' });
    } finally { setSibukPrint(false); }
  };
  const tesCetak = async () => {
    setSibukPrint(true);
    try {
      const bytes = buatTesCetakEscPos(g);
      const res = await cetakThermal(bytes, g);
      setBtInfo(infoPrinterBT());
      toast(res?.ok ? 'Tes cetak dikirim ke printer thermal.' : (res?.pesan || 'Gagal tes cetak.'), { tipe: res?.ok ? 'sukses' : 'error' });
    } catch (e) {
      if (e?.name !== 'NotFoundError') toast(e?.message || 'Gagal tes cetak thermal.', { tipe: 'error' });
    } finally { setSibukPrint(false); }
  };

  return (
    <Modal open onClose={onClose} title={pemilik ? 'Pengaturan' : 'Pengaturan Kasir'} subtitle={pemilik ? 'Masuk sebagai Owner (Akses Penuh)' : `Masuk sebagai ${akunAktif?.nama || 'Kasir'} · Hanya printer & suara`} size="lg" full
      footer={<div className="flex gap-3 items-center">{err && <p className="text-sm text-danger font-semibold flex-1" role="alert">{err}</p>}<button type="button" className="btn-outline ml-auto" onClick={onClose}>Tutup</button>{pemilik && <button type="button" className="btn-primary min-w-40" disabled={!kotor} onClick={simpan}>Simpan Pengaturan</button>}</div>}>
      {pemilik && (
        <Bagian icon={Store} judul="Toko, struk & stamp">
          <div className="grid sm:grid-cols-2 gap-3">
            <Field label="Nama toko" htmlFor="s-nama"><input id="s-nama" className="input" maxLength={60} value={f.namaToko} onChange={(e) => setF({ ...f, namaToko: e.target.value })} /></Field>
            <Field label="No. WA Owner / toko" htmlFor="s-wa" help="Tujuan laporan tutup toko otomatis."><input id="s-wa" className="input num" inputMode="tel" placeholder="0812 3456 7890" value={f.noWaToko} onChange={(e) => setF({ ...f, noWaToko: e.target.value.slice(0, 20) })} /></Field>
            <Field label="Alamat" htmlFor="s-alamat" className="sm:col-span-2"><input id="s-alamat" className="input" maxLength={120} value={f.alamat} onChange={(e) => setF({ ...f, alamat: e.target.value })} /></Field>
            <Field label="Footer struk" htmlFor="s-footer" className="sm:col-span-2"><input id="s-footer" className="input" maxLength={120} value={f.footerStruk} onChange={(e) => setF({ ...f, footerStruk: e.target.value })} /></Field>
            <Field label="Hari operasional per bulan (untuk BEP)" htmlFor="s-hari" help="Dipakai membagi beban sewa/gaji bulanan menjadi target BEP harian (1–31 hari)."><input id="s-hari" inputMode="numeric" className="input num" value={f.hariKerjaBulan} onChange={(e) => setF({ ...f, hariKerjaBulan: e.target.value.replace(/\D/g, '').slice(0, 2) })} /></Field>
            <Field label="Target Kartu Stamp Digital" htmlFor="s-stamp" help="Mis. 10 = beli 10 kali dapat hadiah."><input id="s-stamp" inputMode="numeric" className="input num" value={f.targetStamp} onChange={(e) => setF({ ...f, targetStamp: e.target.value.replace(/\D/g, '').slice(0, 2) })} /></Field>
            <Field label="Hadiah Stamp Penuh" htmlFor="s-hadiah" className="sm:col-span-2"><input id="s-hadiah" className="input" maxLength={80} placeholder="mis. Gratis 1 Kopi Susu" value={f.hadiahStamp} onChange={(e) => setF({ ...f, hadiahStamp: e.target.value })} /></Field>
          </div>
        </Bagian>
      )}
      <Bagian icon={Printer} judul="Printer Thermal Bluetooth (58mm / 80mm)">
        <p className="text-sm text-muted mb-3">Cetak struk kasir & rekap tutup shift langsung tanpa dialog print browser lewat Web Bluetooth (BLE) atau aplikasi RawBT (Android).</p>
        <div className="grid sm:grid-cols-2 gap-3">
          <div>
            <p className="field-label">Ukuran kertas thermal</p>
            <Segmen label="Ukuran kertas" value={g.printerLebar || 58} onChange={(v) => langsung({ printerLebar: v })} className="w-full" opsi={[{ value: 58, label: '58mm (32 kol)' }, { value: 80, label: '80mm (48 kol)' }]} />
          </div>
          <div>
            <p className="field-label">Mode cetak bawaan</p>
            <Segmen label="Mode cetak" value={g.printerMode || 'bluetooth'} onChange={(v) => langsung({ printerMode: v })} className="w-full" opsi={[{ value: 'bluetooth', label: 'Web Bluetooth' }, { value: 'rawbt', label: 'RawBT Android' }]} />
          </div>
        </div>
        <div className="mt-3">
          <Saklar label="Potong kertas otomatis (auto-cut)" help="Kirim perintah potong ESC/POS di akhir struk (jika printer mendukung)." checked={g.printerAutoPotong !== false} onChange={(v) => langsung({ printerAutoPotong: v })} />
        </div>
        <div className="flex flex-wrap items-center gap-2 mt-3">
          {dukunganBluetooth() && (
            btInfo.terhubung ? (
              <button type="button" className="btn-outline text-danger border-danger/50" onClick={() => { putusPrinterBT(); setBtInfo(infoPrinterBT()); toast('Koneksi printer Bluetooth diputus.', { tipe: 'info' }); }}><Unplug size={17} />Putus ({btInfo.nama})</button>
            ) : (
              <button type="button" className="btn-outline" disabled={sibukPrint} onClick={hubungkanBT}><Bluetooth size={17} />Hubungkan Printer Bluetooth</button>
            )
          )}
          <button type="button" className="btn-primary" disabled={sibukPrint} onClick={tesCetak}><Printer size={17} />Tes Cetak Struk</button>
        </div>
      </Bagian>
      {pemilik && (
        <Bagian icon={Bike} judul="Potongan aplikasi, margin & diskon">
          <p className="text-sm text-muted mb-3">{ISTILAH.komisi} Perubahan bagian ini meminta PIN Owner.</p>
          <div className="grid grid-cols-3 gap-3">
            {[['gofood', 'GoFood'], ['grabfood', 'GrabFood'], ['shopeefood', 'ShopeeFood']].map(([k, l]) => (
              <Field key={k} label={l} htmlFor={`s-${k}`}><Persen id={`s-${k}`} value={String(f.komisi[k])} onChange={(v) => setF({ ...f, komisi: { ...f.komisi, [k]: v } })} /></Field>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-3 mt-3">
            <Field label={<>Ambang margin tipis <Bantu teks={ISTILAH.margin} /></>} htmlFor="s-ambang"><Persen id="s-ambang" value={f.ambangMarginTipis} onChange={(v) => setF({ ...f, ambangMarginTipis: v })} /></Field>
            <Field label="Batas diskon kasir" htmlFor="s-diskon" help="Di atasnya perlu PIN Owner."><Persen id="s-diskon" value={f.batasDiskonKasir} onChange={(v) => setF({ ...f, batasDiskonKasir: v })} /></Field>
          </div>
        </Bagian>
      )}
      <Bagian icon={Type} judul="Tampilan & suara">
        <p className="field-label">Ukuran teks</p>
        <Segmen label="Ukuran teks" value={tampilan.teks || 'normal'} onChange={(v) => setTampilan({ teks: v })} className="w-full sm:w-auto" opsi={[{ value: 'normal', label: 'Normal' }, { value: 'besar', label: 'Besar' }, { value: 'sangat-besar', label: 'Sangat Besar' }]} />
        <div className="mt-3 divide-y divide-line">
          <Saklar label="Auto terima orderan online" help="Pesanan GoFood, GrabFood, dan ShopeeFood otomatis diterima jika stok mencukupi." checked={g.autoTerimaOnline === true} onChange={(v) => langsung({ autoTerimaOnline: v })} />
          <Saklar label="Suara notifikasi" help="Bunyi singkat saat pesanan online masuk." checked={g.suaraAktif} onChange={(v) => langsung({ suaraAktif: v })} />
          <Saklar label="Getar halus" help="Saat tambah item, bayar sukses, dan error." checked={g.getarAktif} onChange={(v) => langsung({ getarAktif: v })} />
        </div>
      </Bagian>
      {pemilik && (
        <Bagian icon={Users} judul="Kelola Akun Kasir (Multi-Kasir & Shift)">
          <p className="text-sm text-muted mb-3">Buat akun per nama karyawan (mis. <b>Kasir Pagi (Budi)</b>, <b>Kasir Sore (Siti)</b>). Kasir tidak bisa melihat HPP, laba bersih, atau pembukuan, dan bisa ganti shift dengan mudah.</p>
          {daftarKasir.length === 0 ? (
            <p className="text-sm rounded-xl bg-soft p-3 text-muted mb-3">Belum ada akun kasir. Tambah akun kasir agar perangkat aman dipakai karyawan.</p>
          ) : (
            <ul className="rounded-2xl border border-line divide-y divide-line mb-3">
              {daftarKasir.map((k) => (
                <li key={k.id} className="flex items-center gap-3 px-3.5 py-2.5">
                  <span className="grid place-items-center size-9 rounded-full bg-brand-50 text-brand-700 font-extrabold text-sm shrink-0">{k.nama.charAt(0).toUpperCase()}</span>
                  <div className="flex-1 min-w-0">
                    <p className="font-bold text-sm truncate">{k.nama}</p>
                    <p className="text-xs text-muted">Role: Kasir · Akses POS, Shift Saya, Petty Cash & Printer</p>
                  </div>
                  <button type="button" className="btn-icon" aria-label={`Ubah ${k.nama}`} onClick={() => setDialog({ tipe: 'editKasir', kasir: k })}><Pencil size={16} /></button>
                  <button type="button" className="btn-icon text-danger hover:bg-danger-50" aria-label={`Hapus ${k.nama}`} onClick={() => setDialog({ tipe: 'hapusKasir', kasir: k })}><Trash2 size={16} /></button>
                </li>
              ))}
            </ul>
          )}
          <button type="button" className="btn-primary" onClick={() => setDialog('tambahKasir')}><UserPlus size={18} />Tambah Akun Kasir</button>
        </Bagian>
      )}
      {pemilik && (
        <Bagian icon={ShieldCheck} judul="Keamanan & Log Aktivitas">
          {infoBrankas && (
            <div className="rounded-xl bg-soft border border-line p-3.5 mb-3 grid sm:grid-cols-3 gap-2.5 text-xs">
              <div>
                <p className="text-muted font-semibold">Enkripsi Brankas</p>
                <p className="font-extrabold text-ink mt-0.5">AES-256-GCM · {infoBrankas.kdf}</p>
                <p className="text-muted num">{Number(infoBrankas.iter).toLocaleString('id-ID')} iterasi</p>
              </div>
              <div>
                <p className="text-muted font-semibold">Integritas Rantai Log</p>
                <p className={cx('font-extrabold mt-0.5', statusLog == null ? 'text-muted' : statusLog.valid ? 'text-lagoon-700' : 'text-danger')}>
                  {statusLog == null ? 'Memverifikasi...' : statusLog.valid ? `Utuh (${(data.log || []).length} entri)` : `Terputus di entri #${statusLog.rusakDi + 1}`}
                </p>
                <p className="text-muted">SHA-256 hash-chain lokal</p>
              </div>
              <div>
                <p className="text-muted font-semibold">Proteksi Sesi</p>
                <p className="font-extrabold text-ink mt-0.5">Kunci otomatis & lintas-tab</p>
                <p className="text-muted">{infoBrankas.jumlahProfil} profil PIN unik aktif</p>
              </div>
            </div>
          )}
          <Field label="Kunci otomatis setelah tidak dipakai" htmlFor="s-auto" className="max-w-xs">
            <select id="s-auto" className="input" value={g.autoKunciMenit} onChange={(e) => langsung({ autoKunciMenit: Number(e.target.value) })}>
              {[1, 2, 5, 10, 15, 30].map((m) => <option key={m} value={m}>{m} menit</option>)}
            </select>
          </Field>
          <div className="flex flex-wrap gap-2 mt-3">
            <button type="button" className="btn-outline" onClick={() => setDialog('pemilik')}><KeyRound size={18} aria-hidden="true" />Ganti PIN Owner</button>
            <button type="button" className="btn-outline" onClick={() => setDialog('log')}><ScrollText size={18} aria-hidden="true" />Log Aktivitas (Audit)</button>
          </div>
          <p className="text-sm text-muted mt-3">Pintasan kunci cepat: Ctrl+Shift+L. Mengunci di satu tab otomatis mengunci tab lain.</p>
        </Bagian>
      )}
      {pemilik && (
        <Bagian icon={Database} judul="Data">
          <button type="button" className="btn-outline" onClick={bukaBackup}><DatabaseBackup size={18} aria-hidden="true" />Backup, Pulihkan & Reset</button>
          <p className="text-sm text-muted mt-2">{data.produk.length} produk · {data.transaksi.length} transaksi · {data.opex.length} pengeluaran · {(data.pelanggan || []).length} pelanggan tersimpan di perangkat ini.</p>
        </Bagian>
      )}
      <Bagian icon={LifeBuoy} judul="Bantuan">
        <div className="flex flex-wrap gap-2">
          {pemilik && <button type="button" className="btn-outline" onClick={ulangTur}>Tur Singkat</button>}
          {install.bisa && <button type="button" className="btn-outline" onClick={install.pasang}><Smartphone size={18} aria-hidden="true" />Pasang di layar utama</button>}
        </div>
        {install.petunjukIOS && <p className="text-sm text-muted mt-2">Di iPhone: ketuk Bagikan di Safari, lalu "Tambah ke Layar Utama".</p>}
        <p className="text-xs text-muted mt-3">TakarKas 3.1 · POS, HPP, Pembukuan Otomatis, CRM Stamp, Multi-Kasir & Printer Thermal.</p>
      </Bagian>
      {dialog === 'pemilik' && <DialogPin target="pemilik" onClose={() => setDialog(null)} />}
      {dialog === 'tambahKasir' && <DialogKelolaKasir mode="tambah" onClose={() => setDialog(null)} />}
      {dialog?.tipe === 'editKasir' && <DialogKelolaKasir mode="edit" kasir={dialog.kasir} onClose={() => setDialog(null)} />}
      {dialog?.tipe === 'hapusKasir' && <DialogKelolaKasir mode="hapus" kasir={dialog.kasir} onClose={() => setDialog(null)} />}
      {dialog === 'log' && <LogAktivitas onClose={() => setDialog(null)} />}
    </Modal>
  );
}

function DialogPin({ target, onClose }) {
  const { gantiPin, adaPinKasir, toast } = useApp();
  const [lama, setLama] = useState('');
  const [baru, setBaru] = useState('');
  const [ulang, setUlang] = useState('');
  const [err, setErr] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const pin = (set) => (e) => set(e.target.value.replace(/\D/g, '').slice(0, 6));
  const jalan = async (hapus = false) => {
    setErr('');
    if (!/^\d{6}$/.test(lama)) { setErr('Masukkan PIN Pemilik saat ini (6 angka).'); return; }
    if (!hapus) {
      const c = cekKekuatanPin(baru, target === 'kasir' ? { min: 4, max: 6 } : {});
      if (!c.ok) { setErr(c.pesan); return; }
      if (baru !== ulang) { setErr('Ulangan PIN tidak sama.'); return; }
      if (target === 'kasir' && baru === lama) { setErr('PIN Kasir harus berbeda dari PIN Pemilik.'); return; }
    }
    setSibuk(true);
    const r = await gantiPin({ pinPemilik: lama, target, pinBaru: hapus ? null : baru });
    setSibuk(false);
    if (!r.ok) { setErr(r.pesan); return; }
    toast(hapus ? 'PIN Kasir dihapus.' : target === 'pemilik' ? 'PIN Pemilik diganti.' : 'PIN Kasir tersimpan.');
    onClose();
  };
  const inp = 'input num tracking-[0.4em]';
  return (
    <Modal open onClose={onClose} title={target === 'pemilik' ? 'Ganti PIN Pemilik' : adaPinKasir ? 'Ubah PIN Kasir' : 'Buat PIN Kasir'} size="sm"
      footer={<div className="flex gap-3"><button type="button" className="btn-outline flex-1" onClick={onClose}>Batal</button><button type="button" className="btn-primary flex-1" disabled={sibuk} onClick={() => jalan(false)}>{sibuk ? 'Menyimpan…' : 'Simpan PIN'}</button></div>}>
      <div className="space-y-3">
        <Field label="PIN Pemilik saat ini" htmlFor="pin-lama"><input id="pin-lama" data-autofocus className={inp} type="password" inputMode="numeric" autoComplete="off" value={lama} onChange={pin(setLama)} /></Field>
        <Field label={target === 'pemilik' ? 'PIN Pemilik baru (6 angka)' : 'PIN Kasir baru (4-6 angka)'} htmlFor="pin-baru"><input id="pin-baru" className={inp} type="password" inputMode="numeric" autoComplete="off" value={baru} onChange={pin(setBaru)} /></Field>
        <Field label="Ulangi PIN baru" htmlFor="pin-ulang"><input id="pin-ulang" className={inp} type="password" inputMode="numeric" autoComplete="off" value={ulang} onChange={pin(setUlang)} /></Field>
        {err && <p className="text-sm font-semibold text-danger" role="alert">{err}</p>}
        {target === 'kasir' && adaPinKasir && <button type="button" className="btn-danger w-full" disabled={sibuk} onClick={() => jalan(true)}>Hapus PIN Kasir</button>}
        <p className="field-help">Mengganti PIN hanya membungkus ulang kunci data; data tidak dienkripsi ulang. Kode pemulihan tetap sama.</p>
      </div>
    </Modal>
  );
}

function LogAktivitas({ onClose }) {
  const { data } = useApp();
  const [rantai, setRantai] = useState(null);
  const [cari, setCari] = useState('');
  const [peran, setPeran] = useState('semua');
  useEffect(() => { let hidup = true; verifikasiRantai(data.log).then((r) => hidup && setRantai(r)).catch(() => hidup && setRantai({ valid: false, rusakDi: -1 })); return () => { hidup = false; }; }, [data.log]);
  const list = useMemo(() => {
    const q = cari.trim().toLowerCase();
    return [...data.log].map((e, i) => ({ ...e, i })).reverse().filter((e) => (peran === 'semua' || e.peran === peran) && (!q || `${e.aksi} ${e.detail}`.toLowerCase().includes(q))).slice(0, 300);
  }, [data.log, cari, peran]);
  return (
    <Modal open onClose={onClose} title="Log Aktivitas" subtitle={`${data.log.length} entri · terbaru di atas`} size="lg">
      <div className={cx('rounded-xl p-3 mb-3 text-sm font-semibold flex items-center gap-2', rantai == null ? 'bg-soft text-muted' : rantai.valid ? 'bg-brand-50 text-brand-700' : 'bg-danger-50 text-danger')} role="status">
        {rantai == null ? 'Memeriksa rantai log…' : rantai.valid ? <><ShieldCheck size={18} aria-hidden="true" />Rantai log valid: tidak ada entri yang diubah atau dihapus.</> : <><ShieldAlert size={18} aria-hidden="true" />Terdeteksi perubahan{rantai.rusakDi >= 0 ? ` mulai entri ke-${rantai.rusakDi + 1}` : ''}.</>}
      </div>
      <div className="flex flex-wrap gap-2 mb-3">
        <label htmlFor="log-cari" className="sr-only">Cari aksi</label>
        <input id="log-cari" type="search" className="input flex-1 min-w-40" placeholder="Cari aksi, mis. void" value={cari} onChange={(e) => setCari(e.target.value)} />
        <Segmen label="Filter peran" value={peran} onChange={setPeran} opsi={[{ value: 'semua', label: 'Semua' }, { value: 'pemilik', label: 'Pemilik' }, { value: 'kasir', label: 'Kasir' }, { value: 'sistem', label: 'Sistem' }]} />
      </div>
      {list.length === 0 ? <p className="text-muted">Tidak ada entri.</p> : (
        <ol className="divide-y divide-line">
          {list.map((l) => (
            <li key={l.i} className={cx('py-2.5 flex gap-3', rantai && !rantai.valid && l.i >= rantai.rusakDi && rantai.rusakDi >= 0 && 'bg-danger-50')}>
              <span className="num text-xs text-muted w-20 shrink-0 pt-0.5">{formatTanggal(dateKey(new Date(l.waktu))).replace(/ \d{4}$/, '')}<br />{formatWaktu(l.waktu)}</span>
              <span className="flex-1 min-w-0"><span className="font-semibold">{l.aksi}</span>{l.detail && <span className="block text-sm text-muted break-words">{l.detail}</span>}</span>
              <span className={cx('text-xs font-bold rounded-md px-2 py-0.5 self-start', l.peran === 'kasir' ? 'bg-soft text-muted' : l.peran === 'pemilik' ? 'bg-brand-50 text-brand-700' : 'bg-warn-50 text-warn-700')}>{l.peran === 'kasir' ? 'Kasir' : l.peran === 'pemilik' ? 'Pemilik' : 'Sistem'}</span>
            </li>
          ))}
        </ol>
      )}
    </Modal>
  );
}


function DialogKelolaKasir({ mode, kasir, onClose }) {
  const { tambahKasir, gantiNamaKasir, ubahKasir, hapusKasir, toast } = useApp();
  const [nama, setNama] = useState(kasir?.nama || '');
  const [pinOwner, setPinOwner] = useState('');
  const [pinBaru, setPinBaru] = useState('');
  const [ulang, setUlang] = useState('');
  const [err, setErr] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const angka = (set) => (e) => { set(e.target.value.replace(/\D/g, '').slice(0, 6)); setErr(''); };
  const inp = 'input num tracking-[0.4em]';
  const perluPinOwner = mode === 'tambah' || mode === 'hapus' || (mode === 'edit' && pinBaru.length > 0);

  const simpan = async () => {
    setErr('');
    if (mode === 'edit' && !pinBaru) {
      if (!nama.trim()) { setErr('Nama akun kasir wajib diisi.'); return; }
      const r = gantiNamaKasir({ id: kasir.id, nama: nama.trim() });
      if (!r.ok) { setErr(r.pesan); return; }
      toast(`Nama kasir berhasil diubah menjadi "${nama.trim()}".`);
      onClose();
      return;
    }
    if (!/^\d{6}$/.test(pinOwner)) { setErr('Masukkan PIN Owner (6 angka) untuk otorisasi.'); return; }
    if (mode === 'hapus') {
      setSibuk(true);
      const r = await hapusKasir({ pinPemilik: pinOwner, id: kasir.id });
      setSibuk(false);
      if (!r.ok) { setErr(r.pesan); return; }
      toast(`Akun kasir "${kasir.nama}" dihapus.`, { tipe: 'info' });
      onClose();
      return;
    }
    if (!nama.trim()) { setErr('Nama akun kasir wajib diisi (mis. Kasir Pagi / Budi).'); return; }
    if (mode === 'tambah' || pinBaru) {
      const c = cekKekuatanPin(pinBaru, { min: 4, max: 6 });
      if (!c.ok) { setErr(c.pesan); return; }
      if (pinBaru !== ulang) { setErr('Ulangan PIN kasir tidak sama.'); return; }
      if (pinBaru === pinOwner) { setErr('PIN kasir harus berbeda dari PIN Owner.'); return; }
    }
    setSibuk(true);
    const r = mode === 'tambah'
      ? await tambahKasir({ pinPemilik: pinOwner, nama: nama.trim(), pinBaru })
      : await ubahKasir({ pinPemilik: pinOwner, id: kasir.id, nama: nama.trim(), pinBaru: pinBaru || null });
    setSibuk(false);
    if (!r.ok) { setErr(r.pesan); return; }
    toast(mode === 'tambah' ? `Akun kasir "${nama.trim()}" dibuat. Siap dipakai login & ganti shift.` : `Akun kasir "${nama.trim()}" diperbarui.`);
    onClose();
  };

  return (
    <Modal open onClose={onClose} title={mode === 'tambah' ? 'Tambah Akun Kasir' : mode === 'hapus' ? `Hapus ${kasir?.nama}?` : `Ubah Akun ${kasir?.nama}`} size="sm"
      footer={<div className="flex gap-3">
        <button type="button" className="btn-outline flex-1" onClick={onClose}>Batal</button>
        <button type="button" className={cx(mode === 'hapus' ? 'btn-danger' : 'btn-primary', 'flex-1')} disabled={sibuk} onClick={simpan}>
          {sibuk ? 'Memproses…' : mode === 'hapus' ? 'Hapus Kasir' : 'Simpan'}
        </button>
      </div>}>
      <div className="space-y-3">
        {mode === 'hapus' ? (
          <p className="text-sm text-muted">Akun <b>{kasir?.nama}</b> tidak akan bisa login lagi. Riwayat transaksi & log aktivitas lama tetap tersimpan.</p>
        ) : (
          <>
            <Field label="Nama kasir / shift" htmlFor="kk-nama" help={mode === 'edit' ? 'Ganti nama langsung tanpa perlu PIN Owner.' : undefined}>
              <input id="kk-nama" data-autofocus className="input" maxLength={40} placeholder="mis. Kasir Pagi (Budi)" value={nama} onChange={(e) => { setNama(e.target.value); setErr(''); }} />
            </Field>
            <div className="flex flex-wrap gap-1.5">
              {['Kasir Pagi', 'Kasir Sore', 'Kasir Malam'].map((p) => (
                <button key={p} type="button" className="chip text-xs" onClick={() => setNama(p)}>{p}</button>
              ))}
            </div>
            <Field label={mode === 'edit' ? 'PIN Kasir baru (kosongkan jika hanya ganti nama)' : 'PIN Kasir (4–6 angka)'} htmlFor="kk-pin">
              <input id="kk-pin" className={inp} type="password" inputMode="numeric" autoComplete="off" value={pinBaru} onChange={angka(setPinBaru)} />
            </Field>
            {(mode === 'tambah' || pinBaru) && (
              <Field label="Ulangi PIN Kasir" htmlFor="kk-ulang">
                <input id="kk-ulang" className={inp} type="password" inputMode="numeric" autoComplete="off" value={ulang} onChange={angka(setUlang)} />
              </Field>
            )}
          </>
        )}
        {perluPinOwner && (
          <Field label="Konfirmasi PIN Owner (6 angka)" htmlFor="kk-owner">
            <input id="kk-owner" className={inp} type="password" inputMode="numeric" autoComplete="off" value={pinOwner} onChange={angka(setPinOwner)} />
          </Field>
        )}
        {err && <p className="text-sm font-semibold text-danger" role="alert">{err}</p>}
      </div>
    </Modal>
  );
}
