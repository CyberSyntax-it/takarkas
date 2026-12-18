// Validasi skema ketat untuk data dari luar (file backup) dan enkripsi backup. Bagian 5A.7.
// File backup dianggap TIDAK DIPERCAYA: whitelist field, tolak kunci berbahaya, hitung ulang angka turunan.
import { bersihkanTeks, BATAS, angkaBulat } from './sanitize.js';
import { enkripsiDenganSandi, dekripsiDenganSandi, kalibrasiIterasi } from './crypto.js';
import { hitungTransaksi, CHANNELS, PLATFORM } from '../calc.js';
import { isDateKey } from '../tanggal.js';
import { PENGATURAN_AWAL, KERANJANG_KOSONG } from '../model.js';

export const UKURAN_MAKS = 5 * 1024 * 1024; // 5 MB
export const BATAS_REKAMAN = { produk: 1000, transaksi: 100000, pesanan: 100000, opex: 50000, tutupKas: 5000, shiftKas: 5000, kasLaci: 50000, bebanRutin: 200, kasbon: 50000, pesananTahan: 30, pelanggan: 20000, log: 50000 };
const KUNCI_TERLARANG = new Set(['__proto__', 'constructor', 'prototype']);

/** Kesalahan validasi dengan pesan ramah. */
export class GalatBackup extends Error {
  constructor(pesan) { super(pesan); this.name = 'GalatBackup'; }
}
const gagal = (p) => { throw new GalatBackup(p); };

/** JSON.parse yang menolak kunci __proto__/constructor/prototype. */
export function parseAman(teks) {
  try {
    return JSON.parse(teks, (k, v) => {
      if (KUNCI_TERLARANG.has(k)) throw new GalatBackup('File berisi kunci terlarang dan ditolak demi keamanan.');
      return v;
    });
  } catch (e) {
    if (e instanceof GalatBackup) throw e;
    throw new GalatBackup('File tidak bisa dibaca. Pastikan ini file backup TakarKas (.json).');
  }
}

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const teks = (v, maks, wajib = false, nama = 'teks') => {
  if (v == null || v === '') { if (wajib) gagal(`Kolom ${nama} kosong.`); return ''; }
  if (typeof v !== 'string') gagal(`Kolom ${nama} harus berupa teks.`);
  const t = bersihkanTeks(v, maks);
  if (wajib && !t) gagal(`Kolom ${nama} kosong.`);
  return t;
};
const angka = (v, min, max, nama) => {
  if (typeof v !== 'number') gagal(`Kolom ${nama} harus berupa angka.`);
  const n = angkaBulat(v, min, max);
  if (n === null) gagal(`Nilai ${nama} di luar batas.`);
  return n;
};
const enumv = (v, daftar, nama) => (daftar.includes(v) ? v : gagal(`Nilai ${nama} tidak dikenal.`));
const tgl = (v, nama) => (isDateKey(v) ? v : gagal(`Tanggal ${nama} tidak valid.`));
const iso = (v, nama) => (typeof v === 'string' && v.length <= 40 && !Number.isNaN(Date.parse(v)) ? v : gagal(`Waktu ${nama} tidak valid.`));
const larik = (v, nama, maks) => {
  if (!Array.isArray(v)) gagal(`Bagian ${nama} harus berupa daftar.`);
  if (v.length > maks) gagal(`Bagian ${nama} terlalu banyak (maks ${maks}).`);
  return v;
};
function unik(list, kunci, nama) {
  const s = new Set();
  for (const x of list) { if (s.has(x[kunci])) gagal(`Ada ${nama} dengan ID ganda (${x[kunci]}).`); s.add(x[kunci]); }
}

const M = 1_000_000_000;
function item(i, n) {
  if (!isObj(i)) gagal('Item transaksi tidak valid.');
  return { produkId: teks(i.produkId, 40, true, `produkId item ${n}`), nama: teks(i.nama, BATAS.nama, true, 'nama item'), qty: angka(i.qty, 1, 999, 'qty'), harga: angka(i.harga, 0, M, 'harga'), hpp: angka(i.hpp, 0, M, 'hpp') };
}

/**
 * Validasi & bersihkan seluruh data aplikasi. Field tak dikenal dibuang. Angka turunan transaksi dihitung ulang.
 * @param {unknown} raw
 * @returns {{data: object, ringkasan: {produk:number, transaksi:number, opex:number, dari:string, sampai:string, toko:string}}}
 * @throws {GalatBackup}
 */
export function validasiData(raw) {
  if (!isObj(raw)) gagal('Isi backup tidak valid.');
  const p0 = isObj(raw.pengaturan) ? raw.pengaturan : gagal('Bagian pengaturan tidak ada.');
  const kom = isObj(p0.komisi) ? p0.komisi : {};
  const pengaturan = {
    namaToko: teks(p0.namaToko, BATAS.namaToko, true, 'nama toko'),
    alamat: teks(p0.alamat, BATAS.alamat), noWaToko: teks(p0.noWaToko, 20).replace(/[^\d+]/g, ''), footerStruk: teks(p0.footerStruk, BATAS.footer),
    komisi: Object.fromEntries(PLATFORM.map((k) => [k, kom[k] == null ? 20 : angka(kom[k], 0, 90, `komisi ${k}`)])),
    ambangMarginTipis: p0.ambangMarginTipis == null ? PENGATURAN_AWAL.ambangMarginTipis : angka(p0.ambangMarginTipis, 1, 90, 'ambang margin'),
    suaraAktif: p0.suaraAktif !== false, getarAktif: p0.getarAktif !== false,
    autoKunciMenit: p0.autoKunciMenit == null ? 5 : angka(p0.autoKunciMenit, 1, 30, 'kunci otomatis'),
    batasDiskonKasir: p0.batasDiskonKasir == null ? 10 : angka(p0.batasDiskonKasir, 0, 100, 'batas diskon'),
    modalAwalLaci: p0.modalAwalLaci == null ? 0 : angka(p0.modalAwalLaci, 0, M, 'modal awal laci'),
    hariKerjaBulan: p0.hariKerjaBulan == null ? 30 : angka(p0.hariKerjaBulan, 1, 31, 'hari kerja bulan'),
    printerLebar: p0.printerLebar === 80 ? 80 : 58,
    printerMode: p0.printerMode === 'rawbt' ? 'rawbt' : 'bluetooth',
    printerAutoPotong: p0.printerAutoPotong !== false,
    autoTerimaOnline: p0.autoTerimaOnline === true,
    autoTerimaChannel: isObj(p0.autoTerimaChannel)
      ? Object.fromEntries(PLATFORM.map((k) => [k, p0.autoTerimaChannel[k] !== false]))
      : { ...PENGATURAN_AWAL.autoTerimaChannel },
    targetStamp: p0.targetStamp == null ? 10 : angka(p0.targetStamp, 2, 50, 'target stamp'),
    hadiahStamp: teks(p0.hadiahStamp, 80) || PENGATURAN_AWAL.hadiahStamp,
    kantongDana: isObj(p0.kantongDana)
      ? {
          modalPutar: angka(p0.kantongDana.modalPutar ?? 60, 0, 100, 'kantong modal putar'),
          operasional: angka(p0.kantongDana.operasional ?? 20, 0, 100, 'kantong operasional'),
          profit: angka(p0.kantongDana.profit ?? 15, 0, 100, 'kantong profit'),
          darurat: angka(p0.kantongDana.darurat ?? 5, 0, 100, 'kantong darurat'),
        }
      : { ...PENGATURAN_AWAL.kantongDana },
  };

  const produk = larik(raw.produk ?? [], 'produk', BATAS_REKAMAN.produk).map((p) => {
    if (!isObj(p)) gagal('Data produk tidak valid.');
    const stok = p.stok == null || p.stok === '' ? null : angka(p.stok, 0, 999999, 'stok');
    const stokMin = p.stokMin == null ? 5 : angka(p.stokMin, 0, 99999, 'stok minimum');
    return {
      id: teks(p.id, 40, true, 'id produk'), nama: teks(p.nama, BATAS.nama, true, 'nama produk'), kategori: teks(p.kategori, BATAS.kategori) || 'Lainnya',
      barcode: teks(p.barcode, 40),
      bahan: larik(p.bahan ?? [], 'bahan', 50).map((b, i) => {
        if (!isObj(b)) gagal('Data bahan tidak valid.');
        const o = { id: teks(b.id, 40) || `b${i + 1}`, nama: teks(b.nama, BATAS.bahan), biaya: angka(b.biaya, 0, M, 'biaya bahan') };
        if (isObj(b.beli)) o.beli = { harga: angka(b.beli.harga ?? 0, 0, M, 'harga beli'), isi: Math.min(Math.max(Number(b.beli.isi) || 0, 0), 1e7), pakai: Math.min(Math.max(Number(b.beli.pakai) || 0, 0), 1e7), satuan: teks(b.beli.satuan, 10) };
        return o;
      }),
      biayaTambahan: angka(p.biayaTambahan ?? 0, 0, M, 'biaya tambahan'), hargaOffline: angka(p.hargaOffline, 0, M, 'harga offline'), hargaOnline: angka(p.hargaOnline, 0, M, 'harga online'),
      stok, stokMin,
    };
  });
  unik(produk, 'id', 'produk');

  const transaksi = larik(raw.transaksi ?? [], 'transaksi', BATAS_REKAMAN.transaksi).map((t) => {
    if (!isObj(t)) gagal('Data transaksi tidak valid.');
    const channel = enumv(t.channel, CHANNELS, 'channel');
    const metodeBayar = enumv(t.metodeBayar, ['tunai', 'qris', 'kasbon', 'platform'], 'metode bayar');
    if ((channel === 'offline') === (metodeBayar === 'platform')) gagal('Metode bayar tidak sesuai channel.');
    const items = larik(t.items, 'item', 100).map(item);
    if (!items.length) gagal('Transaksi tanpa item.');
    const komisiRate = channel === 'offline' ? 0 : Math.min(Math.max(Number(t.komisiRate) || 0, 0), 0.9);
    const h = hitungTransaksi({ items, diskon: angka(t.diskon ?? 0, 0, M, 'diskon'), komisiRate }); // hitung ulang, jangan percaya file
    const uangDiterima = metodeBayar === 'tunai' ? angka(t.uangDiterima ?? h.omzet, 0, M, 'uang diterima') : metodeBayar === 'kasbon' ? angka(t.uangDiterima ?? 0, 0, h.omzet, 'uang muka') : 0;
    return {
      id: teks(t.id, 40, true, 'id transaksi'), tanggal: tgl(t.tanggal, 'transaksi'), waktu: iso(t.waktu, 'transaksi'), channel, metodeBayar, items,
      diskon: h.diskon, omzet: h.omzet, hpp: h.hpp, komisiRate, komisi: h.komisi, laba: h.laba,
      uangDiterima, kembalian: metodeBayar === 'tunai' ? Math.max(0, uangDiterima - h.omzet) : 0,
      catatan: teks(t.catatan, BATAS.catatan), kodeOrder: teks(t.kodeOrder, BATAS.kodeOrder),
      status: enumv(t.status, ['selesai', 'void'], 'status'), alasanVoid: teks(t.alasanVoid, BATAS.alasan), oleh: t.oleh === 'kasir' ? 'kasir' : 'pemilik',
      ...(t.kasbonId ? { kasbonId: teks(t.kasbonId, 60) } : {}),
      ...(t.pelangganId ? { pelangganId: teks(t.pelangganId, 60) } : {}),
      ...(t.meja ? { meja: teks(t.meja, 30) } : {}),
      ...(t.olehNama ? { olehNama: teks(t.olehNama, BATAS.orang) } : {}),
    };
  });
  unik(transaksi, 'id', 'transaksi');

  const pesanan = larik(raw.pesanan ?? [], 'pesanan', BATAS_REKAMAN.pesanan).map((x) => {
    if (!isObj(x)) gagal('Data pesanan tidak valid.');
    return {
      id: teks(x.id, 60, true, 'id pesanan'), kodeOrder: teks(x.kodeOrder, BATAS.kodeOrder), channel: enumv(x.channel, PLATFORM, 'channel pesanan'),
      namaPemesan: teks(x.namaPemesan, BATAS.orang), namaDriver: teks(x.namaDriver, BATAS.orang), items: larik(x.items, 'item pesanan', 100).map(item),
      waktuMasuk: iso(x.waktuMasuk, 'pesanan'), status: enumv(x.status, ['menunggu', 'diterima', 'ditolak'], 'status pesanan'),
      alasanTolak: teks(x.alasanTolak, BATAS.alasan), transaksiId: teks(x.transaksiId, 40),
      ...(x.otomatis === true ? { otomatis: true } : {}),
    };
  });
  unik(pesanan, 'id', 'pesanan');

  const opex = larik(raw.opex ?? [], 'opex', BATAS_REKAMAN.opex).map((o) => {
    if (!isObj(o)) gagal('Data pengeluaran tidak valid.');
    return { id: teks(o.id, 60, true, 'id pengeluaran'), tanggal: tgl(o.tanggal, 'pengeluaran'), nama: teks(o.nama, BATAS.nama, true, 'nama pengeluaran'), kategori: teks(o.kategori, BATAS.kategori) || 'Lainnya',
      nominal: angka(o.nominal, 1, M, 'nominal pengeluaran'), metode: enumv(o.metode, ['tunai', 'nontunai'], 'metode pengeluaran'), waktu: o.waktu ? iso(o.waktu, 'pengeluaran') : '' };
  });
  unik(opex, 'id', 'pengeluaran');

  const tutupKas = larik(raw.tutupKas ?? [], 'tutup kasir', BATAS_REKAMAN.tutupKas).map((k) => {
    if (!isObj(k)) gagal('Data tutup kasir tidak valid.');
    const uangFisik = angka(k.uangFisik, 0, M, 'uang fisik'), ekspektasi = angka(k.ekspektasi, -M, M, 'ekspektasi');
    const selisih = uangFisik - ekspektasi;
    return { tanggal: tgl(k.tanggal, 'tutup kasir'), modalAwal: angka(k.modalAwal ?? 0, 0, M, 'modal awal'), uangFisik, ekspektasi, selisih,
      status: selisih === 0 ? 'COCOK' : selisih > 0 ? 'LEBIH' : 'KURANG', waktu: k.waktu ? iso(k.waktu, 'tutup kasir') : '', catatan: teks(k.catatan, BATAS.catatan), oleh: k.oleh === 'kasir' ? 'kasir' : 'pemilik', terkunci: k.terkunci === true };
  });
  unik(tutupKas, 'tanggal', 'tutup kasir (tanggal)');

  const shiftKas = larik(raw.shiftKas ?? [], 'shift kasir', BATAS_REKAMAN.shiftKas).map((s) => {
    if (!isObj(s)) gagal('Data shift kasir tidak valid.');
    return {
      id: teks(s.id, 60, true, 'id shift'), tanggal: tgl(s.tanggal, 'shift kasir'),
      waktuBuka: s.waktuBuka ? iso(s.waktuBuka, 'waktu buka shift') : '',
      waktuTutup: s.waktuTutup ? iso(s.waktuTutup, 'waktu tutup shift') : '',
      modalAwal: angka(s.modalAwal ?? 0, 0, M, 'modal awal shift'),
      uangDiserahkan: s.uangDiserahkan == null ? null : angka(s.uangDiserahkan, 0, M, 'uang diserahkan shift'),
      status: enumv(s.status || 'buka', ['buka', 'tutup'], 'status shift'),
      olehBuka: s.olehBuka === 'kasir' ? 'kasir' : 'pemilik',
      namaKasir: teks(s.namaKasir, BATAS.orang),
      penerimaShift: teks(s.penerimaShift, BATAS.orang),
      catatanBuka: teks(s.catatanBuka, BATAS.catatan),
    };
  });
  unik(shiftKas, 'id', 'shift kasir');

  const kasLaci = larik(raw.kasLaci ?? [], 'arus kas laci', BATAS_REKAMAN.kasLaci).map((k) => {
    if (!isObj(k)) gagal('Data arus kas laci tidak valid.');
    return {
      id: teks(k.id, 60, true, 'id kas laci'), tanggal: tgl(k.tanggal, 'kas laci'),
      waktu: k.waktu ? iso(k.waktu, 'kas laci') : '',
      jenis: enumv(k.jenis, ['masuk', 'keluar'], 'jenis kas laci'),
      kategori: teks(k.kategori, BATAS.kategori) || 'Lainnya',
      keterangan: teks(k.keterangan, BATAS.catatan, true, 'keterangan kas laci'),
      nominal: angka(k.nominal, 1, M, 'nominal kas laci'),
      oleh: k.oleh === 'kasir' ? 'kasir' : 'pemilik',
    };
  });
  unik(kasLaci, 'id', 'arus kas laci');

  const bebanRutin = larik(raw.bebanRutin ?? [], 'beban rutin', BATAS_REKAMAN.bebanRutin).map((b) => {
    if (!isObj(b)) gagal('Data beban rutin tidak valid.');
    return {
      id: teks(b.id, 60, true, 'id beban rutin'),
      nama: teks(b.nama, BATAS.nama, true, 'nama beban rutin'),
      kategori: teks(b.kategori, BATAS.kategori) || 'Lainnya',
      nominalBulanan: angka(b.nominalBulanan, 1, M, 'nominal beban rutin'),
      tanggalJatuhTempo: b.tanggalJatuhTempo == null ? 1 : angka(b.tanggalJatuhTempo, 1, 31, 'tanggal jatuh tempo'),
      aktif: b.aktif !== false,
    };
  });
  unik(bebanRutin, 'id', 'beban rutin');

  const kasbon = larik(raw.kasbon ?? [], 'kasbon', BATAS_REKAMAN.kasbon).map((kb) => {
    if (!isObj(kb)) gagal('Data kasbon tidak valid.');
    const total = angka(kb.total, 1, M, 'total kasbon');
    const pembayaran = larik(kb.pembayaran ?? [], 'pembayaran kasbon', 500).map((p, i) => {
      if (!isObj(p)) gagal('Data pembayaran kasbon tidak valid.');
      return {
        id: teks(p.id, 60) || `pay-${i + 1}`,
        tanggal: tgl(p.tanggal, 'pembayaran kasbon'),
        waktu: p.waktu ? iso(p.waktu, 'pembayaran kasbon') : '',
        nominal: angka(p.nominal, 1, M, 'nominal bayar kasbon'),
        metode: enumv(p.metode, ['tunai', 'nontunai'], 'metode bayar kasbon'),
        catatan: teks(p.catatan, BATAS.catatan),
        oleh: p.oleh === 'kasir' ? 'kasir' : 'pemilik',
      };
    });
    const dibayar = Math.min(total, pembayaran.reduce((s, p) => s + p.nominal, 0));
    const status = kb.status === 'batal' ? 'batal' : dibayar >= total ? 'lunas' : dibayar > 0 ? 'sebagian' : 'belum';
    return {
      id: teks(kb.id, 60, true, 'id kasbon'),
      tipe: enumv(kb.tipe, ['piutang', 'utang'], 'tipe kasbon'),
      tanggal: tgl(kb.tanggal, 'kasbon'),
      jatuhTempo: kb.jatuhTempo ? tgl(kb.jatuhTempo, 'jatuh tempo kasbon') : '',
      namaPihak: teks(kb.namaPihak, BATAS.orang, true, 'nama pihak'),
      noWa: teks(kb.noWa, 20).replace(/[^\d+]/g, ''),
      keterangan: teks(kb.keterangan, BATAS.catatan),
      total, dibayar, status,
      transaksiId: teks(kb.transaksiId, 40),
      pembayaran,
      oleh: kb.oleh === 'kasir' ? 'kasir' : 'pemilik',
    };
  });
  unik(kasbon, 'id', 'kasbon');

  const pesananTahan = larik(raw.pesananTahan ?? [], 'pesanan tahan', BATAS_REKAMAN.pesananTahan).map((pt) => {
    if (!isObj(pt)) gagal('Data pesanan tahan tidak valid.');
    const kk = isObj(pt.keranjang) ? pt.keranjang : {};
    return {
      id: teks(pt.id, 60, true, 'id pesanan tahan'),
      label: teks(pt.label, BATAS.nama, true, 'label pesanan tahan'),
      meja: teks(pt.meja, 30),
      namaPelanggan: teks(pt.namaPelanggan, BATAS.orang),
      waktu: pt.waktu ? iso(pt.waktu, 'waktu pesanan tahan') : '',
      keranjang: {
        items: Array.isArray(kk.items) ? kk.items.slice(0, 100).filter(isObj).map((i) => { try { return item(i, 0); } catch { return null; } }).filter(Boolean) : [],
        channel: CHANNELS.includes(kk.channel) ? kk.channel : 'offline',
        diskon: isObj(kk.diskon) ? { tipe: kk.diskon.tipe === 'persen' ? 'persen' : 'rp', nilai: angkaBulat(kk.diskon.nilai, 0, M) ?? 0 } : { ...KERANJANG_KOSONG.diskon },
        catatan: teks(typeof kk.catatan === 'string' ? kk.catatan : '', BATAS.catatan),
        kodeOrder: teks(typeof kk.kodeOrder === 'string' ? kk.kodeOrder : '', BATAS.kodeOrder),
      },
    };
  });
  unik(pesananTahan, 'id', 'pesanan tahan');

  const pelanggan = larik(raw.pelanggan ?? [], 'pelanggan', BATAS_REKAMAN.pelanggan).map((pl) => {
    if (!isObj(pl)) gagal('Data pelanggan tidak valid.');
    const fav = {};
    if (isObj(pl.menuFavorit)) {
      for (const [k, v] of Object.entries(pl.menuFavorit).slice(0, 100)) {
        const kk = teks(k, BATAS.nama);
        const vv = angkaBulat(v, 0, 999999);
        if (kk && vv) fav[kk] = vv;
      }
    }
    return {
      id: teks(pl.id, 60, true, 'id pelanggan'),
      nama: teks(pl.nama, BATAS.orang, true, 'nama pelanggan'),
      noWa: teks(pl.noWa, 20).replace(/[^\d+]/g, ''),
      jumlahTransaksi: angka(pl.jumlahTransaksi ?? 0, 0, 999999, 'jumlah transaksi pelanggan'),
      totalBelanja: angka(pl.totalBelanja ?? 0, 0, M, 'total belanja pelanggan'),
      stamp: angka(pl.stamp ?? 0, 0, 99999, 'stamp pelanggan'),
      totalRedeem: angka(pl.totalRedeem ?? 0, 0, 99999, 'total redeem'),
      menuFavorit: fav,
      terakhirBeli: pl.terakhirBeli ? tgl(pl.terakhirBeli, 'terakhir beli') : '',
      dibuat: pl.dibuat ? iso(pl.dibuat, 'dibuat pelanggan') : '',
    };
  });
  unik(pelanggan, 'id', 'pelanggan');

  const log = larik(raw.log ?? [], 'log', BATAS_REKAMAN.log).map((e) => {
    if (!isObj(e)) gagal('Data log tidak valid.');
    const s = (v, n) => (typeof v === 'string' && v.length <= n ? v : gagal('Data log tidak valid.'));
    return { waktu: s(e.waktu, 40), peran: s(e.peran, 10), aksi: s(e.aksi, 60), detail: s(e.detail ?? '', 200), prev: s(e.prev, 64), hash: s(e.hash, 64) };
  });

  const k0 = isObj(raw.keranjang) ? raw.keranjang : {};
  const keranjang = {
    items: Array.isArray(k0.items) ? k0.items.slice(0, 100).filter(isObj).map((i) => { try { return item(i, 0); } catch { return null; } }).filter(Boolean) : [],
    channel: CHANNELS.includes(k0.channel) ? k0.channel : 'offline',
    diskon: isObj(k0.diskon) ? { tipe: k0.diskon.tipe === 'persen' ? 'persen' : 'rp', nilai: angkaBulat(k0.diskon.nilai, 0, M) ?? 0 } : { ...KERANJANG_KOSONG.diskon },
    catatan: teks(typeof k0.catatan === 'string' ? k0.catatan : '', BATAS.catatan), kodeOrder: teks(typeof k0.kodeOrder === 'string' ? k0.kodeOrder : '', BATAS.kodeOrder),
  };
  const meta = { demo: raw.meta?.demo === true, bannerTutup: raw.meta?.bannerTutup === true, dibuat: typeof raw.meta?.dibuat === 'string' ? raw.meta.dibuat.slice(0, 40) : '' };

  const tanggal = transaksi.map((t) => t.tanggal).sort();
  return {
    data: { produk, transaksi, pesanan, opex, tutupKas, shiftKas, kasLaci, bebanRutin, kasbon, pesananTahan, pelanggan, log, keranjang, pengaturan, meta },
    ringkasan: { produk: produk.length, transaksi: transaksi.length, opex: opex.length, kasbon: kasbon.length, pelanggan: pelanggan.length, dari: tanggal[0] || '', sampai: tanggal[tanggal.length - 1] || '', toko: pengaturan.namaToko },
  };
}

/** Ambil data yang disimpan ke backup (tanpa keranjang draft). */
const isiBackup = (d) => ({ produk: d.produk, transaksi: d.transaksi, pesanan: d.pesanan, opex: d.opex, tutupKas: d.tutupKas, shiftKas: d.shiftKas || [], kasLaci: d.kasLaci || [], bebanRutin: d.bebanRutin || [], kasbon: d.kasbon || [], pesananTahan: d.pesananTahan || [], pelanggan: d.pelanggan || [], log: d.log, pengaturan: d.pengaturan, meta: d.meta });

/**
 * Buat isi file backup. Default terenkripsi dengan kata sandi; sandi null = TANPA enkripsi (data terbuka).
 * @returns {Promise<string>}
 */
export async function buatFileBackup(data, sandi) {
  const kepala = { format: 'takarkas-backup', versi: 2, dibuat: new Date().toISOString() };
  if (sandi == null) return JSON.stringify({ ...kepala, terenkripsi: false, isi: isiBackup(data) });
  const kripto = await enkripsiDenganSandi(JSON.stringify(isiBackup(data)), sandi, await kalibrasiIterasi());
  return JSON.stringify({ ...kepala, terenkripsi: true, kripto });
}

/** Ukuran teks dalam byte (UTF-8). */
export const ukuranByte = (s) => new TextEncoder().encode(s).length;

/**
 * Baca file backup ke area sementara (staging). Data lama TIDAK disentuh di sini.
 * @param {string} isiFile
 * @param {string|null} sandi wajib bila file terenkripsi
 * @returns {Promise<{perluSandi:true} | {perluSandi:false, data:object, ringkasan:object, dibuat:string}>}
 * @throws {GalatBackup}
 */
export async function bacaFileBackup(isiFile, sandi) {
  if (typeof isiFile !== 'string' || !isiFile.length) gagal('File kosong.');
  if (ukuranByte(isiFile) > UKURAN_MAKS) gagal('File terlalu besar (maks 5 MB).');
  const luar = parseAman(isiFile);
  if (!isObj(luar) || luar.format !== 'takarkas-backup') gagal('Ini bukan file backup TakarKas.');
  let isi;
  if (luar.terenkripsi === true) {
    if (!isObj(luar.kripto)) gagal('File backup rusak.');
    if (!sandi) return { perluSandi: true };
    let teksIsi;
    try { teksIsi = await dekripsiDenganSandi(luar.kripto, sandi); } catch { gagal('Kata sandi backup salah, atau file sudah diubah.'); }
    isi = parseAman(teksIsi);
  } else {
    isi = luar.isi;
  }
  const v = validasiData(isi);
  return { perluSandi: false, ...v, dibuat: typeof luar.dibuat === 'string' ? luar.dibuat.slice(0, 40) : '' };
}
