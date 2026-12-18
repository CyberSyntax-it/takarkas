import { describe, it, expect } from 'vitest';
import { cekKekuatanPin, catatGagal, catatBerhasil, sisaJeda, STATUS_AWAL } from '../src/lib/security/auth.js';
import { can, IZIN, SEMUA_AKSI, bolehHalaman } from '../src/lib/security/roles.js';
import { bersihkanTeks, angkaBulat } from '../src/lib/security/sanitize.js';
import { buatDEK, bungkusDEK, bukaDEK, enkripsiJSON, dekripsiTeks, jadikanTakBisaDiekspor, buatKodePemulihan, ALFABET_PEMULIHAN, keB64, dariB64 } from '../src/lib/security/crypto.js';
import { validasiData, bacaFileBackup, buatFileBackup, parseAman, UKURAN_MAKS } from '../src/lib/security/backupSchema.js';
import { tambahLog, verifikasiRantai } from '../src/lib/security/auditLog.js';
import { terapkanAksi, AksiDitolak, PerluPersetujuan } from '../src/lib/aksi.js';
import { buatDataDemo } from '../src/lib/seed.js';
import { dataKosong } from '../src/lib/model.js';
import { todayKey } from '../src/lib/tanggal.js';

const ITER_UJI = 1000; // iterasi kecil agar tes cepat; aplikasi memakai 210.000-600.000

describe('kekuatan PIN', () => {
  it('menolak PIN lemah', () => {
    for (const p of ['111111', '123456', '654321', '121212', '123123', '12345', 'abcdef', '1234567']) expect(cekKekuatanPin(p).ok).toBe(false);
    expect(cekKekuatanPin('271828').ok).toBe(true);
    expect(cekKekuatanPin('2718', { min: 4, max: 6 }).ok).toBe(true);
    expect(cekKekuatanPin('1212', { min: 4, max: 6 }).ok).toBe(false);
    expect(cekKekuatanPin('1234', { min: 4, max: 6 }).ok).toBe(false);
  });
});

describe('throttling', () => {
  it('5 gagal -> 30 dtk, lalu naik 1 mnt, 5 mnt, 15 mnt, maks 1 jam; bertahan setelah "refresh" (serialisasi)', () => {
    let s = { ...STATUS_AWAL }, now = 1_000_000;
    for (let i = 0; i < 4; i++) s = catatGagal(s, now);
    expect(sisaJeda(s, now)).toBe(0);
    s = catatGagal(s, now);
    expect(sisaJeda(s, now)).toBe(30);
    s = JSON.parse(JSON.stringify(s)); // simulasi refresh: dibaca ulang dari penyimpanan
    expect(sisaJeda(s, now + 10_000)).toBe(20);
    const jeda = [];
    for (let i = 0; i < 5; i++) { now += 4_000_000; s = catatGagal(s, now); jeda.push(sisaJeda(s, now)); }
    expect(jeda).toEqual([60, 300, 900, 3600, 3600]);
    expect(catatBerhasil().gagal).toBe(0);
  });
});

describe('enkripsi', () => {
  it('bolak-balik, dan gagal bila data/IV/kunci diubah satu bit', async () => {
    const dekX = await buatDEK();
    const w = await bungkusDEK(dekX, '271828', ITER_UJI);
    const dek = await bukaDEK(w, '271828');
    const box = await enkripsiJSON(dek, { produk: ['Kopi Susu'] });
    expect(JSON.parse(await dekripsiTeks(dek, box))).toEqual({ produk: ['Kopi Susu'] });
    expect(box.ct.includes('Kopi')).toBe(false);
    const flip = (b64) => { const u = dariB64(b64); u[0] ^= 1; return keB64(u); };
    await expect(dekripsiTeks(dek, { ...box, ct: flip(box.ct) })).rejects.toThrow();
    await expect(dekripsiTeks(dek, { ...box, iv: flip(box.iv) })).rejects.toThrow();
    const lain = await jadikanTakBisaDiekspor(await buatDEK());
    await expect(dekripsiTeks(lain, box)).rejects.toThrow();
    await expect(bukaDEK(w, '271829')).rejects.toThrow();
    const box2 = await enkripsiJSON(dek, { a: 1 });
    expect(box2.iv).not.toBe(box.iv); // IV baru setiap tulis
    // Tolak manipulasi parameter iterasi / salt / iv (downgrade attack)
    await expect(bukaDEK({ ...w, iter: 1 }, '271828', false, { minIter: 210_000 })).rejects.toThrow(/PARAMETER_TIDAK_VALID/);
    await expect(bukaDEK({ ...w, salt: keB64(new Uint8Array(4)) }, '271828')).rejects.toThrow(/PARAMETER_TIDAK_VALID/);
    await expect(bukaDEK({ ...w, iv: keB64(new Uint8Array(4)) }, '271828')).rejects.toThrow(/PARAMETER_TIDAK_VALID/);
  });
  it('DEK sesi tidak bisa diekspor', async () => {
    const d = await jadikanTakBisaDiekspor(await buatDEK());
    expect(d.extractable).toBe(false);
  });
  it('kode pemulihan 20 karakter tanpa karakter ambigu', () => {
    const k = buatKodePemulihan();
    expect(k.length).toBe(20);
    for (const c of k) expect(ALFABET_PEMULIHAN.includes(c)).toBe(true);
    expect(/[01OIL]/.test(k)).toBe(false);
  });
});

describe('peran: can()', () => {
  it('setiap peran x aksi', () => {
    for (const a of SEMUA_AKSI) {
      expect(can('pemilik', a)).not.toBe(false);
      expect([true, false, 'persetujuan']).toContain(can('kasir', a));
      expect(can(null, a)).toBe(false);
      expect(can('tamu', a)).toBe(false);
    }
    expect(can('pemilik', 'aksi.palsu')).toBe(false);
    for (const a of ['produk.tambah', 'produk.ubah', 'produk.ubahHarga', 'produk.hapus', 'backup.pulihkan', 'backup.unduh', 'dashboard.lihat', 'hpp.lihat', 'pengaturan.lihat', 'laporan.csv', 'laporan.cetak', 'log.lihat', 'pin.ganti', 'opex.hapus', 'angka.modalLaba']) expect(can('kasir', a)).toBe(false);
    expect(can('kasir', 'transaksi.void')).toBe('persetujuan');
    expect(can('kasir', 'transaksi.diskonLebih')).toBe('persetujuan');
    expect(bolehHalaman('kasir', 'dashboard')).toBe(false);
    expect(bolehHalaman('kasir', 'kasir')).toBe(true);
    expect(bolehHalaman('pemilik', 'hpp')).toBe(true);
    expect(Object.keys(IZIN).length).toBeGreaterThan(20);
  });
  it('reducer menolak aksi terlarang walau dipanggil langsung', () => {
    const d = buatDataDemo('Uji');
    const today = todayKey();
    const k = { peran: 'kasir', today };
    const p0 = d.produk[0];
    expect(() => terapkanAksi(d, { type: 'produk.simpan', produk: { ...p0, hargaOffline: 1000, hargaOnline: 1000 } }, k)).toThrow(AksiDitolak);
    expect(() => terapkanAksi(d, { type: 'produk.hapus', id: p0.id }, k)).toThrow(AksiDitolak);
    expect(() => terapkanAksi(d, { type: 'data.pulihkan', data: d }, k)).toThrow(AksiDitolak);
    expect(() => terapkanAksi(d, { type: 'opex.hapus', id: d.opex[0].id }, { ...k, disetujui: true })).toThrow(AksiDitolak);
    expect(() => terapkanAksi(d, { type: 'transaksi.void', id: d.transaksi[d.transaksi.length - 1].id, alasan: 'x' }, k)).toThrow(PerluPersetujuan);
    const v = terapkanAksi(d, { type: 'transaksi.void', id: d.transaksi[d.transaksi.length - 1].id, alasan: 'salah input' }, { ...k, disetujui: true });
    expect(v.data.transaksi[v.data.transaksi.length - 1].status).toBe('void');
    expect(() => terapkanAksi(d, { type: 'produk.hapus', id: p0.id }, { peran: 'pemilik', today })).toThrow(PerluPersetujuan);
    expect(() => terapkanAksi(d, { type: 'pengaturan.ubah', patch: { komisi: { gofood: 10, grabfood: 20, shopeefood: 20 } } }, { peran: 'pemilik', today })).toThrow(PerluPersetujuan);
    expect(() => terapkanAksi(d, { type: 'tidak.ada' }, { peran: 'pemilik', today })).toThrow(AksiDitolak);
  });
  it('kasir: diskon di atas batas perlu persetujuan; tutup kasir terkunci; opex hanya hari ini', () => {
    const d = buatDataDemo('Uji');
    const today = todayKey();
    const k = { peran: 'kasir', today };
    const d1 = { ...d, keranjang: { items: [{ produkId: 'demo-kopsu', nama: 'x', qty: 1, harga: 1, hpp: 0 }], channel: 'offline', diskon: { tipe: 'persen', nilai: 20 }, catatan: '', kodeOrder: '' } };
    expect(() => terapkanAksi(d1, { type: 'transaksi.buat', metodeBayar: 'tunai', uangDiterima: 100000 }, k)).toThrow(PerluPersetujuan);
    const ok = terapkanAksi(d1, { type: 'transaksi.buat', metodeBayar: 'tunai', uangDiterima: 100000 }, { ...k, disetujui: true });
    expect(ok.hasil.harga ?? ok.hasil.items[0].harga).toBe(18000); // harga diambil dari katalog, bukan dari keranjang
    expect(ok.hasil.omzet).toBe(14400);
    const t1 = terapkanAksi(d, { type: 'tutupKas.simpan', tanggal: today, modalAwal: 0, uangFisik: 1000 }, k);
    expect(() => terapkanAksi(t1.data, { type: 'tutupKas.simpan', tanggal: today, modalAwal: 0, uangFisik: 2000 }, k)).toThrow(AksiDitolak);
    expect(() => terapkanAksi(d, { type: 'opex.tambah', opex: { tanggal: '2020-01-01', nama: 'x', nominal: 1000 } }, k)).toThrow(AksiDitolak);
    expect(() => terapkanAksi(d, { type: 'transaksi.buat', metodeBayar: 'tunai', uangDiterima: 1 }, { ...k })).toThrow(AksiDitolak);
  });
  it('produk: validasi & harga online tidak boleh di bawah offline', () => {
    const d = dataKosong('Uji');
    const c = { peran: 'pemilik', today: todayKey() };
    expect(() => terapkanAksi(d, { type: 'produk.simpan', produk: { nama: '', bahan: [{ nama: 'a', biaya: 1000 }], hargaOffline: 2000, hargaOnline: 2500 } }, c)).toThrow(/Nama/);
    expect(() => terapkanAksi(d, { type: 'produk.simpan', produk: { nama: 'A', bahan: [{ nama: 'a', biaya: 0 }], hargaOffline: 2000, hargaOnline: 2500 } }, c)).toThrow(/minimal 1 bahan/);
    expect(() => terapkanAksi(d, { type: 'produk.simpan', produk: { nama: 'A', bahan: [{ nama: 'a', biaya: 1000 }], hargaOffline: 2000, hargaOnline: 1500 } }, c)).toThrow(/online/);
    const r = terapkanAksi(d, { type: 'produk.simpan', produk: { idBaru: 'p1', nama: '<img src=x onerror=alert(1)>\u202E', bahan: [{ nama: 'a', biaya: 1000 }], hargaOffline: 2000, hargaOnline: 2500 } }, c);
    expect(r.data.produk[0].nama).toBe('<img src=x onerror=alert(1)>');
  });
});

describe('sanitize', () => {
  it('karakter kontrol, bidi, tak terlihat, batas panjang', () => {
    expect(bersihkanTeks('  Kopi\u0000\u0007  Susu\u200B\u202Egnp  ', 60)).toBe('Kopi Susugnp');
    expect(bersihkanTeks('a\u2066b\u2069c\uFEFF', 60)).toBe('abc');
    expect(bersihkanTeks('x'.repeat(100), 60).length).toBe(60);
    expect(bersihkanTeks(null)).toBe('');
    expect(angkaBulat('abc', 0, 10)).toBe(null);
    expect(angkaBulat(-1, 0, 10)).toBe(null);
    expect(angkaBulat(Infinity, 0, 10)).toBe(null);
    expect(angkaBulat('7', 0, 10)).toBe(7);
  });
});

describe('validasi backup', () => {
  const d = buatDataDemo('Uji');
  it('data demo valid; field asing dibuang; angka turunan dihitung ulang', () => {
    const raw = JSON.parse(JSON.stringify(d));
    raw.produk[0].hacker = 'x';
    raw.transaksi[0].omzet = 999999999;
    const v = validasiData(raw);
    expect('hacker' in v.data.produk[0]).toBe(false);
    expect(v.data.transaksi[0].omzet).toBe(d.transaksi[0].omzet);
    expect(v.ringkasan.produk).toBe(6);
  });
  it('menolak __proto__, tipe salah, ID ganda, file besar, bukan backup', async () => {
    expect(() => parseAman('{"__proto__":{"x":1}}')).toThrow();
    expect(() => parseAman('{"a":{"constructor":{}}}')).toThrow();
    const raw = JSON.parse(JSON.stringify(d));
    raw.produk[0].hargaOffline = '18000';
    expect(() => validasiData(raw)).toThrow(/angka/);
    const raw2 = JSON.parse(JSON.stringify(d));
    raw2.produk.push({ ...raw2.produk[0] });
    expect(() => validasiData(raw2)).toThrow(/ganda/);
    const raw3 = JSON.parse(JSON.stringify(d));
    raw3.transaksi[0].channel = 'tokopedia';
    expect(() => validasiData(raw3)).toThrow(/channel/);
    await expect(bacaFileBackup('x'.repeat(UKURAN_MAKS + 1), null)).rejects.toThrow(/5 MB/);
    await expect(bacaFileBackup('{"format":"lain"}', null)).rejects.toThrow(/bukan/);
  });
  it('backup terenkripsi: sandi salah ditolak, sandi benar pulih penuh; tanpa enkripsi juga bisa', async () => {
    const f = await buatFileBackup(d, 'sandi-rahasia-123');
    expect(f.includes('Kopi Susu')).toBe(false);
    expect((await bacaFileBackup(f, null)).perluSandi).toBe(true);
    await expect(bacaFileBackup(f, 'salah')).rejects.toThrow(/salah/);
    const ok = await bacaFileBackup(f, 'sandi-rahasia-123');
    expect(ok.data.transaksi.length).toBe(d.transaksi.length);
    const terbuka = await bacaFileBackup(await buatFileBackup(d, null), null);
    expect(terbuka.data.produk.length).toBe(6);
  });
});

describe('log hash chain', () => {
  it('valid, lalu terdeteksi berubah setelah satu entri diubah', async () => {
    let log = [];
    log = await tambahLog(log, { peran: 'pemilik', aksi: 'Masuk', detail: '' });
    log = await tambahLog(log, { peran: 'kasir', aksi: 'Void transaksi', detail: 'TK-1' });
    log = await tambahLog(log, { peran: 'pemilik', aksi: 'Harga produk diubah', detail: 'Kopi' });
    expect(await verifikasiRantai(log)).toEqual({ valid: true, rusakDi: -1 });
    const ubah = log.map((e, i) => (i === 1 ? { ...e, detail: 'TK-2' } : e));
    expect(await verifikasiRantai(ubah)).toEqual({ valid: false, rusakDi: 1 });
    expect((await verifikasiRantai(log.filter((_, i) => i !== 1))).valid).toBe(false);
  });
});
