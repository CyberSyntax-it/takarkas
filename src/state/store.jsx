import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { bacaBrankas, tulisBrankas, hapusSemua, bacaTebak, tulisTebak, bacaTampilan, tulisTampilan } from '../lib/storage.js';
import { kalibrasiIterasi, buatDEK, bungkusDEK, bukaDEK, jadikanTakBisaDiekspor, enkripsiJSON, dekripsiTeks, buatKodePemulihan, normalisasiKode, ITERASI_MIN } from '../lib/security/crypto.js';
import { cekKekuatanPin, catatGagal, catatBerhasil, sisaJeda } from '../lib/security/auth.js';
import { can } from '../lib/security/roles.js';
import { bersihkanTeks, BATAS } from '../lib/security/sanitize.js';
import { validasiData } from '../lib/security/backupSchema.js';
import { tambahLog } from '../lib/security/auditLog.js';
import { terapkanAksi, PerluPersetujuan } from '../lib/aksi.js';
import { dataKosong } from '../lib/model.js';
import { buatDataDemo } from '../lib/seed.js';
import { todayKey } from '../lib/tanggal.js';
import { uid } from '../lib/ids.js';

const Ctx = createContext(null);
/** Hook akses state aplikasi. */
export const useApp = () => useContext(Ctx);

/** Ambil daftar profil non-rahasia (Owner + daftar Kasir) dari brankas. */
function ekstrakProfil(b) {
  if (!b) return [];
  const list = [{ id: 'pemilik', nama: 'Owner', peran: 'pemilik' }];
  if (Array.isArray(b.kasirList)) {
    for (const k of b.kasirList) {
      if (k && k.id && k.key) list.push({ id: k.id, nama: k.nama || 'Kasir', peran: 'kasir' });
    }
  }
  if (b.keys?.kasir) {
    list.push({ id: 'kasir-umum', nama: b.namaKasirUmum || 'Kasir', peran: 'kasir' });
  }
  return list;
}

/** Ambil daftar entri kunci (termasuk wrapped DEK) untuk verifikasi PIN. */
function daftarKunciProfil(b) {
  if (!b) return [];
  const out = [];
  if (b.keys?.pemilik) out.push({ id: 'pemilik', nama: 'Owner', peran: 'pemilik', key: b.keys.pemilik });
  if (Array.isArray(b.kasirList)) {
    for (const k of b.kasirList) {
      if (k && k.id && k.key) out.push({ id: k.id, nama: k.nama || 'Kasir', peran: 'kasir', key: k.key });
    }
  }
  if (b.keys?.kasir) out.push({ id: 'kasir-umum', nama: b.namaKasirUmum || 'Kasir', peran: 'kasir', key: b.keys.kasir });
  return out;
}

/**
 * Penyedia state: sesi (hanya di memori), brankas terenkripsi (Owner + Multi-Kasir),
 * aksi lewat reducer + can(), dan persetujuan PIN Owner.
 */
export function AppProvider({ children }) {
  const awal = useMemo(() => bacaBrankas(), []);
  const [fase, setFase] = useState(awal.status === 'ok' ? 'kunci' : awal.status === 'kosong' ? 'setup' : awal.status);
  const brankasRef = useRef(awal.brankas || null);
  const [versiBrankas, setVersiBrankas] = useState(0);
  const dekRef = useRef(null);          // CryptoKey non-extractable, hanya di memori
  const dekPulihRef = useRef(null);     // DEK sementara setelah kode pemulihan
  const [peran, setPeran] = useState(null);
  const [akunAktif, setAkunAktif] = useState(null); // { id, nama, peran }
  const [data, setData] = useState(null);
  const dataRef = useRef(null);
  const peranRef = useRef(null);
  const akunRef = useRef(null);
  const [tampilan, setTampilanState] = useState(bacaTampilan);
  const [toasts, setToasts] = useState([]);
  const [simpanGagal, setSimpanGagal] = useState(null);
  const [permintaan, setPermintaan] = useState(null); // {judul, resolve}
  const timer = useRef(null);
  const antrianLog = useRef(Promise.resolve());
  const dataAwalRef = useRef(null);

  const pasangData = useCallback((d) => { dataRef.current = d; setData(d); }, []);
  peranRef.current = peran;
  akunRef.current = akunAktif;

  const daftarProfil = useMemo(() => ekstrakProfil(brankasRef.current), [versiBrankas]); // eslint-disable-line react-hooks/exhaustive-deps
  const daftarKasir = useMemo(() => daftarProfil.filter((p) => p.peran === 'kasir'), [daftarProfil]);
  const adaPinKasir = daftarKasir.length > 0;
  const infoBrankas = useMemo(() => {
    const b = brankasRef.current;
    if (!b) return null;
    return { versi: b.v || 2, kdf: b.kdf?.nama || 'PBKDF2-SHA256', iter: b.kdf?.iter || ITERASI_MIN, jumlahProfil: daftarProfil.length, dibuat: b.dibuat || '' };
  }, [versiBrankas, daftarProfil.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const siarkanKeamanan = useCallback((jenis) => {
    try {
      const ch = new BroadcastChannel('takarkas-sec');
      ch.postMessage({ jenis, waktu: Date.now() });
      ch.close();
    } catch { /* BroadcastChannel tidak didukung */ }
  }, []);

  /** Cek apakah PIN bentrok dengan akun lain agar tidak tertukar saat login otomatis. */
  const pinDipakaiAkunLain = useCallback(async (pin, kecualiId = null) => {
    const semua = daftarKunciProfil(brankasRef.current);
    for (const p of semua) {
      if (p.id === kecualiId) continue;
      try { await bukaDEK(p.key, pin, false, { minIter: ITERASI_MIN }); return p.nama; } catch { /* tidak cocok */ }
    }
    return null;
  }, []);

  /* ---------- Toast ---------- */
  const tutupToast = useCallback((id) => setToasts((t) => t.filter((x) => x.id !== id)), []);
  /** Tampilkan toast. opsi: {tipe:'sukses'|'error'|'info'|'peringatan', aksi:{label, fn}} */
  const toast = useCallback((pesan, opsi = {}) => {
    const id = uid('t');
    setToasts((t) => [...t.slice(-2), { id, pesan, tipe: opsi.tipe || 'sukses', aksi: opsi.aksi || null }]);
    return id;
  }, []);

  /* ---------- Preferensi tampilan per perangkat ---------- */
  const setTampilan = useCallback((patch) => setTampilanState((p) => { const n = { ...p, ...patch }; tulisTampilan(n); return n; }), []);
  useEffect(() => { document.documentElement.dataset.teks = tampilan.teks || 'normal'; }, [tampilan.teks]);

  /* ---------- Simpan terenkripsi (debounce ~300 ms, paksa saat tab disembunyikan) ---------- */
  const simpanSekarang = useCallback(async () => {
    clearTimeout(timer.current); timer.current = null;
    const d = dataRef.current, dek = dekRef.current, b = brankasRef.current;
    if (!d || !dek || !b) return true;
    try {
      const box = await enkripsiJSON(dek, d);
      const baru = { ...b, data: box };
      const r = tulisBrankas(baru);
      if (!r.ok) { setSimpanGagal(r.alasan); return false; }
      brankasRef.current = baru; setSimpanGagal(null);
      return true;
    } catch { setSimpanGagal('gagal'); return false; }
  }, []);
  const jadwalSimpan = useCallback(() => { clearTimeout(timer.current); timer.current = setTimeout(simpanSekarang, 300); }, [simpanSekarang]);
  useEffect(() => {
    const flush = () => { if (timer.current) simpanSekarang(); };
    const vis = () => { if (document.visibilityState === 'hidden') flush(); };
    document.addEventListener('visibilitychange', vis);
    window.addEventListener('pagehide', flush);
    return () => { document.removeEventListener('visibilitychange', vis); window.removeEventListener('pagehide', flush); };
  }, [simpanSekarang]);

  /** Tambah entri log (hash chain) berurutan. */
  const catatLog = useCallback((entri) => {
    antrianLog.current = antrianLog.current.then(async () => {
      if (!dataRef.current) return;
      let log = dataRef.current.log;
      for (const e of entri) {
        log = await tambahLog(log, { peran: e.peran || peranRef.current, aksi: e.aksi, detail: e.detail, waktu: e.waktu });
      }
      pasangData({ ...dataRef.current, log });
      jadwalSimpan();
    }).catch(() => {});
    return antrianLog.current;
  }, [pasangData, jadwalSimpan]);

  /* ---------- Verifikasi PIN Owner (dengan anti-tebak yang sama) ---------- */
  const cekPinPemilik = useCallback(async (pin) => {
    const s = bacaTebak();
    if (sisaJeda(s, Date.now()) > 0) return { ok: false, jeda: sisaJeda(s, Date.now()) };
    try {
      await bukaDEK(brankasRef.current.keys.pemilik, pin, false, { minIter: ITERASI_MIN });
      tulisTebak(catatBerhasil());
      return { ok: true };
    } catch {
      const n = catatGagal(s, Date.now()); tulisTebak(n);
      catatLog([{ aksi: 'PIN Owner salah', detail: `[${akunRef.current?.nama || 'Kasir'}] Saat meminta persetujuan` }]);
      return { ok: false, jeda: sisaJeda(n, Date.now()) };
    }
  }, [catatLog]);

  /** Minta persetujuan PIN Owner untuk SATU aksi. Resolve true/false. */
  const mintaPersetujuan = useCallback((judul) => new Promise((resolve) => setPermintaan({ judul, resolve })), []);
  const jawabPersetujuan = useCallback((ok) => { setPermintaan((p) => { p?.resolve(ok); return null; }); }, []);

  /**
   * Jalankan aksi lewat reducer (yang memanggil can()). Bila perlu persetujuan, tampilkan modal PIN Owner dulu.
   * @returns {Promise<{ok:boolean, hasil?:any, pesan?:string}>}
   */
  const jalankan = useCallback(async (aksi, opsi = {}) => {
    if (!dataRef.current || !peranRef.current) return { ok: false };
    const namaAkun = akunRef.current?.nama || (peranRef.current === 'kasir' ? 'Kasir' : 'Owner');
    const ctx = { peran: peranRef.current, namaAkun, today: todayKey(), sekarang: new Date(), disetujui: false };
    let r;
    try {
      r = terapkanAksi(dataRef.current, aksi, ctx);
    } catch (e) {
      if (e instanceof PerluPersetujuan) {
        const ok = await mintaPersetujuan(e.message);
        if (!ok) return { ok: false, batal: true };
        try { r = terapkanAksi(dataRef.current, aksi, { ...ctx, disetujui: true, sekarang: new Date() }); } catch (e2) {
          if (!opsi.diam) toast(e2.message, { tipe: 'error' });
          return { ok: false, pesan: e2.message };
        }
        if (ctx.peran === 'kasir') r.log.push({ aksi: 'Persetujuan Owner', detail: `Owner menyetujui (${namaAkun}): ${e.message}`, peran: 'pemilik' });
      } else {
        if (!opsi.diam) toast(e.message || 'Aksi tidak bisa diproses.', { tipe: 'error' });
        return { ok: false, pesan: e.message };
      }
    }
    pasangData(r.data);
    jadwalSimpan();
    if (r.log.length) catatLog(r.log);
    return { ok: true, hasil: r.hasil };
  }, [mintaPersetujuan, pasangData, jadwalSimpan, catatLog, toast]);

  /** Periksa izin non-data (unduh backup, cetak) termasuk persetujuan PIN. */
  const izinkan = useCallback(async (aksi, judul) => {
    const i = can(peranRef.current, aksi);
    if (i === true) return true;
    if (i === 'persetujuan') return mintaPersetujuan(judul);
    toast('Aksi ini hanya untuk Owner.', { tipe: 'error' });
    return false;
  }, [mintaPersetujuan, toast]);

  /* ---------- Sesi ---------- */
  const mulaiSesi = useCallback(async (role, dek, d, catatan, profil) => {
    const ak = profil || { id: role === 'pemilik' ? 'pemilik' : 'kasir-umum', nama: role === 'pemilik' ? 'Owner' : 'Kasir', peran: role };
    dekRef.current = dek;
    peranRef.current = role;
    akunRef.current = ak;
    setPeran(role);
    setAkunAktif(ak);
    pasangData(d);
    setFase('buka');
    const t = bacaTebak();
    tulisTebak(catatBerhasil());
    const entri = t.riwayat.map((w) => ({ aksi: 'Login gagal', detail: 'PIN salah', waktu: w, peran: 'sistem' }));
    entri.push({ aksi: 'Login berhasil', detail: catatan || `Masuk sebagai ${ak.nama} (${role === 'pemilik' ? 'Owner' : 'Kasir'})`, peran: role });
    await catatLog(entri);
  }, [pasangData, catatLog]);

  /**
   * Buat toko baru: DEK acak dibungkus PIN Owner, Kasir awal (opsional), dan Kode Pemulihan.
   */
  const buatToko = useCallback(async ({ namaToko, pinPemilik, pinKasir, namaKasir, demo }) => {
    const iter = await kalibrasiIterasi();
    const dekX = await buatDEK();
    const kode = buatKodePemulihan();
    const keys = { pemilik: await bungkusDEK(dekX, pinPemilik, iter), pemulihan: await bungkusDEK(dekX, kode, iter) };
    const kasirList = [];
    if (pinKasir) {
      kasirList.push({
        id: 'ksr-1',
        nama: bersihkanTeks(namaKasir || 'Kasir Pagi', BATAS.orang) || 'Kasir Pagi',
        key: await bungkusDEK(dekX, pinKasir, iter),
      });
    }
    const dek = await jadikanTakBisaDiekspor(dekX);
    const sumber = dataAwalRef.current ? { ...dataAwalRef.current, pengaturan: { ...dataAwalRef.current.pengaturan, namaToko: namaToko || dataAwalRef.current.pengaturan.namaToko } } : demo ? buatDataDemo(namaToko) : dataKosong(namaToko);
    const d = validasiData(sumber).data;
    dataAwalRef.current = null;
    const b = { v: 2, app: 'TakarKas', kdf: { nama: 'PBKDF2-SHA256', iter }, keys, kasirList, data: await enkripsiJSON(dek, d), dibuat: new Date().toISOString() };
    const r = tulisBrankas(b);
    if (!r.ok) throw new Error(r.alasan === 'penuh' ? 'PENUH' : 'GAGAL');
    brankasRef.current = b;
    setVersiBrankas((v) => v + 1);
    setTampilan({ namaToko: d.pengaturan.namaToko, turSelesai: false });
    return { kode, masuk: () => mulaiSesi('pemilik', dek, d, demo ? 'Toko dibuat dengan data contoh' : 'Toko dibuat', { id: 'pemilik', nama: 'Owner', peran: 'pemilik' }) };
  }, [mulaiSesi, setTampilan]);

  /** Buka kunci dengan PIN (bisa memilih profil spesifik atau langsung ketik PIN). */
  const bukaKunci = useCallback(async (pin, targetId = null) => {
    const s = bacaTebak();
    if (sisaJeda(s, Date.now()) > 0) return { ok: false, jeda: sisaJeda(s, Date.now()) };
    const b = brankasRef.current;
    const semua = daftarKunciProfil(b);
    const kandidat = targetId ? semua.filter((x) => x.id === targetId) : semua;
    for (const p of kandidat) {
      let dek;
      try { dek = await bukaDEK(p.key, pin, false, { minIter: ITERASI_MIN }); } catch { continue; }
      let d;
      try { d = validasiData(JSON.parse(await dekripsiTeks(dek, b.data))).data; } catch { setFase('rusak'); return { ok: false, rusak: true }; }
      await mulaiSesi(p.peran, dek, d, null, { id: p.id, nama: p.nama, peran: p.peran });
      return { ok: true, profil: { id: p.id, nama: p.nama, peran: p.peran } };
    }
    const n = catatGagal(s, Date.now()); tulisTebak(n);
    return { ok: false, jeda: sisaJeda(n, Date.now()), gagal: n.gagal };
  }, [mulaiSesi]);

  /**
   * Ganti akun cepat / Ganti Shift Kasir tanpa harus logout-login manual.
   * Jika `serahTerima` diisi, mencatat serah terima uang laci dan membuka shift baru atas nama penerima!
   */
  const gantiAkunCepat = useCallback(async ({ pin, targetId, serahTerima = null }) => {
    const s = bacaTebak();
    if (sisaJeda(s, Date.now()) > 0) return { ok: false, jeda: sisaJeda(s, Date.now()), pesan: `Tunggu ${sisaJeda(s, Date.now())} detik.` };
    const b = brankasRef.current;
    const semua = daftarKunciProfil(b);
    const kandidat = targetId ? semua.filter((x) => x.id === targetId) : semua;
    let cocok = null;
    for (const p of kandidat) {
      try { await bukaDEK(p.key, pin, false, { minIter: ITERASI_MIN }); cocok = p; break; } catch { /* lanjut */ }
    }
    if (!cocok) {
      const n = catatGagal(s, Date.now()); tulisTebak(n);
      catatLog([{ aksi: 'Ganti akun gagal', detail: `[${akunRef.current?.nama || 'Akun'}] PIN salah` }]);
      return { ok: false, jeda: sisaJeda(n, Date.now()), pesan: 'PIN salah.' };
    }
    tulisTebak(catatBerhasil());
    const lamaNama = akunRef.current?.nama || (peranRef.current === 'kasir' ? 'Kasir' : 'Owner');
    if (serahTerima) {
      const r = await jalankan({
        type: 'shift.serahTerima',
        uangDiserahkan: serahTerima.uangDiserahkan,
        penerimaNama: cocok.nama,
        penerimaPeran: cocok.peran,
        catatan: serahTerima.catatan || '',
      }, { diam: true });
      if (!r.ok) return { ok: false, pesan: r.pesan || 'Gagal menyimpan serah terima shift.' };
    }
    const profilBaru = { id: cocok.id, nama: cocok.nama, peran: cocok.peran };
    peranRef.current = cocok.peran;
    akunRef.current = profilBaru;
    setPeran(cocok.peran);
    setAkunAktif(profilBaru);
    await catatLog([{
      aksi: serahTerima ? 'Ganti shift selesai' : 'Ganti akun cepat',
      detail: `${lamaNama} -> ${cocok.nama} (${cocok.peran === 'pemilik' ? 'Owner' : 'Kasir'})`,
      peran: cocok.peran,
    }]);
    await simpanSekarang();
    return { ok: true, profil: profilBaru };
  }, [catatLog, jalankan, simpanSekarang]);

  /** Lupa PIN: buka dengan Kode Pemulihan, lalu wajib membuat PIN Owner baru. */
  const bukaDenganKode = useCallback(async (kode) => {
    const s = bacaTebak();
    if (sisaJeda(s, Date.now()) > 0) return { ok: false, jeda: sisaJeda(s, Date.now()) };
    try {
      dekPulihRef.current = await bukaDEK(brankasRef.current.keys.pemulihan, normalisasiKode(kode), true, { minIter: ITERASI_MIN });
      tulisTebak(catatBerhasil());
      setFase('pin-baru');
      return { ok: true };
    } catch {
      const n = catatGagal(s, Date.now()); tulisTebak(n);
      return { ok: false, jeda: sisaJeda(n, Date.now()) };
    }
  }, []);
  const simpanPinBaruPemulihan = useCallback(async (pinBaru) => {
    const dekX = dekPulihRef.current;
    if (!dekX) return false;
    const b = brankasRef.current;
    const baru = { ...b, keys: { ...b.keys, pemilik: await bungkusDEK(dekX, pinBaru, b.kdf?.iter) } };
    if (!tulisBrankas(baru).ok) return false;
    brankasRef.current = baru;
    setVersiBrankas((v) => v + 1);
    const dek = await jadikanTakBisaDiekspor(dekX);
    dekPulihRef.current = null;
    let d;
    try { d = validasiData(JSON.parse(await dekripsiTeks(dek, baru.data))).data; } catch { setFase('rusak'); return false; }
    await mulaiSesi('pemilik', dek, d, 'Masuk dengan Kode Pemulihan; PIN Owner baru dibuat', { id: 'pemilik', nama: 'Owner', peran: 'pemilik' });
    return true;
  }, [mulaiSesi]);

  /** Kunci: simpan, lalu buang data & kunci dari memori dan DOM, serta kunci tab lain. */
  const kunci = useCallback(async (alasan = 'Dikunci', dariTabLain = false) => {
    if (!dariTabLain && dataRef.current) { await catatLog([{ aksi: alasan, detail: `[${akunRef.current?.nama || 'Akun'}]` }]); await simpanSekarang(); }
    clearTimeout(timer.current); timer.current = null;
    dekRef.current = null; peranRef.current = null; akunRef.current = null;
    pasangData(null); setPeran(null); setAkunAktif(null); setPermintaan(null);
    setFase('kunci');
    if (!dariTabLain) siarkanKeamanan('kunci');
  }, [catatLog, simpanSekarang, pasangData, siarkanKeamanan]);

  /* Sinkronisasi kunci lintas-tab: bila satu tab mengunci, ganti PIN, atau reset, tab lain langsung terkunci. */
  useEffect(() => {
    let ch;
    try {
      ch = new BroadcastChannel('takarkas-sec');
      ch.onmessage = (e) => {
        const j = e.data?.jenis;
        if (j === 'kunci' || j === 'pin-berubah') {
          const fresh = bacaBrankas();
          if (fresh.status === 'ok') { brankasRef.current = fresh.brankas; setVersiBrankas((n) => n + 1); }
          if (peranRef.current) kunci('Terkunci (sinkronisasi tab lain)', true);
        } else if (j === 'reset') {
          dekRef.current = null; peranRef.current = null; akunRef.current = null; brankasRef.current = null;
          pasangData(null); setPeran(null); setAkunAktif(null); setFase('setup');
        }
      };
    } catch { /* BroadcastChannel tidak didukung */ }
    return () => { try { ch?.close(); } catch { /* */ } };
  }, [kunci, pasangData]);

  /* Kunci otomatis: tidak ada aktivitas X menit, atau tab disembunyikan > 5 menit. */
  const menit = data?.pengaturan?.autoKunciMenit ?? 5;
  useEffect(() => {
    if (fase !== 'buka') return undefined;
    let t, sembunyiSejak = 0;
    const reset = () => { clearTimeout(t); t = setTimeout(() => kunci('Terkunci otomatis (tidak ada aktivitas)'), menit * 60000); };
    const vis = () => {
      if (document.visibilityState === 'hidden') sembunyiSejak = Date.now();
      else if (sembunyiSejak && Date.now() - sembunyiSejak > 5 * 60000) kunci('Terkunci otomatis (tab disembunyikan)');
      else reset();
    };
    const ev = ['pointerdown', 'keydown', 'wheel', 'touchstart'];
    ev.forEach((e) => window.addEventListener(e, reset, { passive: true }));
    document.addEventListener('visibilitychange', vis);
    reset();
    return () => { clearTimeout(t); ev.forEach((e) => window.removeEventListener(e, reset)); document.removeEventListener('visibilitychange', vis); };
  }, [fase, menit, kunci]);

  /* ---------- Kelola PIN Owner & Multi-Kasir ---------- */
  const verifikasiOwnerDEK = useCallback(async (pinPemilik, konteks) => {
    if (can(peranRef.current, 'pin.ganti') === false) return { ok: false, pesan: 'Hanya Owner.' };
    const s = bacaTebak();
    if (sisaJeda(s, Date.now()) > 0) return { ok: false, pesan: `Terlalu banyak PIN salah. Coba lagi dalam ${sisaJeda(s, Date.now())} detik.` };
    try {
      const dekX = await bukaDEK(brankasRef.current.keys.pemilik, pinPemilik, true, { minIter: ITERASI_MIN });
      tulisTebak(catatBerhasil());
      return { ok: true, dekX };
    } catch {
      tulisTebak(catatGagal(s, Date.now()));
      catatLog([{ aksi: 'PIN Owner salah', detail: konteks }]);
      return { ok: false, pesan: 'PIN Owner salah.' };
    }
  }, [catatLog]);

  const gantiPin = useCallback(async ({ pinPemilik, target, pinBaru }) => {
    if (pinBaru != null) {
      const aturan = target === 'pemilik' ? { min: 6, max: 6 } : { min: 4, max: 6 };
      const cek = cekKekuatanPin(pinBaru, aturan);
      if (!cek.ok) return { ok: false, pesan: cek.pesan };
      const bentrok = await pinDipakaiAkunLain(pinBaru, target === 'pemilik' ? 'pemilik' : 'kasir-umum');
      if (bentrok) return { ok: false, pesan: `PIN sudah dipakai oleh akun "${bentrok}". Gunakan PIN yang berbeda.` };
    }
    const v = await verifikasiOwnerDEK(pinPemilik, 'Saat ganti PIN');
    if (!v.ok) return v;
    const b = brankasRef.current;
    const keys = { ...b.keys };
    if (pinBaru == null) delete keys[target]; else keys[target] = await bungkusDEK(v.dekX, pinBaru, b.kdf?.iter);
    const baru = { ...b, keys };
    if (!tulisBrankas(baru).ok) return { ok: false, pesan: 'Gagal menyimpan. Penyimpanan penuh?' };
    brankasRef.current = baru;
    setVersiBrankas((n) => n + 1);
    siarkanKeamanan('pin-berubah');
    catatLog([{ aksi: pinBaru == null ? 'PIN Kasir dihapus' : target === 'pemilik' ? 'PIN Owner diganti' : 'PIN Kasir diatur', detail: '[Owner]' }]);
    return { ok: true };
  }, [verifikasiOwnerDEK, catatLog, pinDipakaiAkunLain, siarkanKeamanan]);

  const tambahKasir = useCallback(async ({ pinPemilik, nama, pinBaru }) => {
    const nm = bersihkanTeks(nama, BATAS.orang);
    if (!nm) return { ok: false, pesan: 'Nama kasir wajib diisi.' };
    const cek = cekKekuatanPin(pinBaru, { min: 4, max: 6 });
    if (!cek.ok) return { ok: false, pesan: cek.pesan };
    const bentrok = await pinDipakaiAkunLain(pinBaru);
    if (bentrok) return { ok: false, pesan: `PIN sudah dipakai oleh "${bentrok}". Gunakan PIN unik agar tidak tertukar.` };
    const v = await verifikasiOwnerDEK(pinPemilik, 'Saat tambah akun kasir');
    if (!v.ok) return v;
    const b = brankasRef.current;
    const list = Array.isArray(b.kasirList) ? [...b.kasirList] : [];
    if (list.length >= 10) return { ok: false, pesan: 'Maksimal 10 akun kasir di perangkat ini.' };
    if (list.some((x) => x.nama.toLowerCase() === nm.toLowerCase())) return { ok: false, pesan: `Kasir "${nm}" sudah ada.` };
    const rec = { id: uid('ksr-'), nama: nm, key: await bungkusDEK(v.dekX, pinBaru, b.kdf?.iter) };
    const baru = { ...b, kasirList: [...list, rec] };
    if (!tulisBrankas(baru).ok) return { ok: false, pesan: 'Gagal menyimpan. Penyimpanan penuh?' };
    brankasRef.current = baru;
    setVersiBrankas((n) => n + 1);
    siarkanKeamanan('pin-berubah');
    catatLog([{ aksi: 'Akun kasir ditambah', detail: `[Owner] ${nm}` }]);
    return { ok: true, kasir: { id: rec.id, nama: rec.nama, peran: 'kasir' } };
  }, [verifikasiOwnerDEK, catatLog, pinDipakaiAkunLain, siarkanKeamanan]);

  /** Ganti nama kasir langsung (tanpa perlu PIN ulang karena tidak mengubah kunci enkripsi). Khusus Owner. */
  const gantiNamaKasir = useCallback(({ id, nama }) => {
    if (peranRef.current !== 'pemilik') return { ok: false, pesan: 'Hanya Owner yang bisa mengubah nama kasir.' };
    const nm = bersihkanTeks(nama, BATAS.orang);
    if (!nm) return { ok: false, pesan: 'Nama kasir tidak boleh kosong.' };
    const b = brankasRef.current;
    if (!b) return { ok: false, pesan: 'Brankas tidak tersedia.' };
    if (id === 'kasir-umum') {
      const baru = { ...b, namaKasirUmum: nm };
      if (!tulisBrankas(baru).ok) return { ok: false, pesan: 'Gagal menyimpan.' };
      brankasRef.current = baru;
      setVersiBrankas((n) => n + 1);
      catatLog([{ aksi: 'Nama kasir diubah', detail: `[Owner] Kasir -> ${nm}` }]);
      return { ok: true };
    }
    const list = Array.isArray(b.kasirList) ? b.kasirList : [];
    const target = list.find((x) => x.id === id);
    if (!target) return { ok: false, pesan: 'Akun kasir tidak ditemukan.' };
    if (list.some((x) => x.id !== id && x.nama.toLowerCase() === nm.toLowerCase())) {
      return { ok: false, pesan: `Nama "${nm}" sudah dipakai kasir lain.` };
    }
    const baru = { ...b, kasirList: list.map((x) => (x.id === id ? { ...x, nama: nm } : x)) };
    if (!tulisBrankas(baru).ok) return { ok: false, pesan: 'Gagal menyimpan.' };
    brankasRef.current = baru;
    setVersiBrankas((n) => n + 1);
    catatLog([{ aksi: 'Nama kasir diubah', detail: `[Owner] ${target.nama} -> ${nm}` }]);
    return { ok: true };
  }, [catatLog]);

  const ubahKasir = useCallback(async ({ pinPemilik, id, nama, pinBaru }) => {
    if (pinBaru) {
      const cek = cekKekuatanPin(pinBaru, { min: 4, max: 6 });
      if (!cek.ok) return { ok: false, pesan: cek.pesan };
      const bentrok = await pinDipakaiAkunLain(pinBaru, id);
      if (bentrok) return { ok: false, pesan: `PIN sudah dipakai oleh "${bentrok}". Gunakan PIN unik.` };
    }
    const v = await verifikasiOwnerDEK(pinPemilik, 'Saat ubah akun kasir');
    if (!v.ok) return v;
    const b = brankasRef.current;
    const nm = bersihkanTeks(nama, BATAS.orang);
    if (id === 'kasir-umum') {
      const keys = { ...b.keys };
      if (pinBaru) keys.kasir = await bungkusDEK(v.dekX, pinBaru, b.kdf?.iter);
      const baru = { ...b, keys };
      if (!tulisBrankas(baru).ok) return { ok: false, pesan: 'Gagal menyimpan.' };
      brankasRef.current = baru;
      setVersiBrankas((n) => n + 1);
      catatLog([{ aksi: 'PIN Kasir diubah', detail: '[Owner] Kasir Umum' }]);
      return { ok: true };
    }
    const list = Array.isArray(b.kasirList) ? [...b.kasirList] : [];
    const target = list.find((x) => x.id === id);
    if (!target) return { ok: false, pesan: 'Akun kasir tidak ditemukan.' };
    const updated = {
      ...target,
      nama: nm || target.nama,
      key: pinBaru ? await bungkusDEK(v.dekX, pinBaru, b.kdf?.iter) : target.key,
    };
    const baru = { ...b, kasirList: list.map((x) => (x.id === id ? updated : x)) };
    if (!tulisBrankas(baru).ok) return { ok: false, pesan: 'Gagal menyimpan.' };
    brankasRef.current = baru;
    setVersiBrankas((n) => n + 1);
    catatLog([{ aksi: 'Akun kasir diubah', detail: `[Owner] ${updated.nama}${pinBaru ? ' (PIN diperbarui)' : ''}` }]);
    return { ok: true };
  }, [verifikasiOwnerDEK, catatLog]);

  const hapusKasir = useCallback(async ({ pinPemilik, id }) => {
    const v = await verifikasiOwnerDEK(pinPemilik, 'Saat hapus akun kasir');
    if (!v.ok) return v;
    const b = brankasRef.current;
    let baru;
    let namaHapus = 'Kasir';
    if (id === 'kasir-umum') {
      const keys = { ...b.keys };
      delete keys.kasir;
      baru = { ...b, keys };
    } else {
      const list = Array.isArray(b.kasirList) ? b.kasirList : [];
      const t = list.find((x) => x.id === id);
      namaHapus = t?.nama || 'Kasir';
      baru = { ...b, kasirList: list.filter((x) => x.id !== id) };
    }
    if (!tulisBrankas(baru).ok) return { ok: false, pesan: 'Gagal menyimpan.' };
    brankasRef.current = baru;
    setVersiBrankas((n) => n + 1);
    catatLog([{ aksi: 'Akun kasir dihapus', detail: `[Owner] ${namaHapus}` }]);
    return { ok: true };
  }, [verifikasiOwnerDEK, catatLog]);

  /** Hapus semua data perangkat (lupa PIN tanpa kode/backup, atau data rusak). */
  const resetPerangkat = useCallback(() => {
    clearTimeout(timer.current);
    hapusSemua();
    brankasRef.current = null; dekRef.current = null; peranRef.current = null; akunRef.current = null;
    pasangData(null); setPeran(null); setAkunAktif(null);
    setVersiBrankas((n) => n + 1);
    setTampilanState(bacaTampilan());
    siarkanKeamanan('reset');
    setFase('setup');
  }, [pasangData, siarkanKeamanan]);

  /** Dari layar rusak / lupa PIN: data backup yang sudah divalidasi dipakai untuk membuat toko baru dengan PIN baru. */
  const mulaiDariBackup = useCallback((d) => {
    clearTimeout(timer.current);
    hapusSemua();
    brankasRef.current = null; dekRef.current = null;
    dataAwalRef.current = d;
    setVersiBrankas((n) => n + 1);
    setFase('setup');
  }, []);
  const adaDataAwal = !!dataAwalRef.current;
  const value = {
    ambil: () => dataRef.current, fase, peran, akunAktif, daftarProfil, daftarKasir, infoBrankas, data, tampilan, setTampilan,
    toast, toasts, tutupToast, simpanGagal, simpanSekarang,
    jalankan, izinkan, catatLog, cekPinPemilik, permintaan, jawabPersetujuan,
    buatToko, bukaKunci, gantiAkunCepat, bukaDenganKode, simpanPinBaruPemulihan, kunci,
    gantiPin, tambahKasir, gantiNamaKasir, ubahKasir, hapusKasir, adaPinKasir, resetPerangkat, mulaiDariBackup, adaDataAwal,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
