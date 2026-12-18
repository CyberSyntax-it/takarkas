// Data demo (bagian 7) bertanggal RELATIF hari ini, deterministik (PRNG ber-seed, bukan Math.random).
import { addDays, isoDari, todayKey } from './tanggal.js';
import { hitungHPP, hargaOnline, hitungTransaksi, tarifKomisi } from './calc.js';
import { hitungKas } from './kas.js';
import { dataKosong } from './model.js';

/** Generator pseudo-acak ber-seed (LCG). */
export function prng(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

const b = (id, nama, biaya) => ({ id, nama, biaya });
function produk(id, nama, kategori, bahan, hargaOffline, barcode = '') {
  return { id, nama, kategori, barcode, bahan: bahan.map((x, i) => b(`${id}-b${i + 1}`, x[0], x[1])), biayaTambahan: 0, hargaOffline, hargaOnline: hargaOnline(hargaOffline, 0.2), stok: null, stokMin: 5 };
}

/** 6 produk demo dengan rincian bahan sesuai spesifikasi. */
export function produkDemo() {
  return [
    produk('demo-kopsu', 'Kopi Susu Gula Aren', 'Kopi', [['Espresso / biji kopi 18gr', 2700], ['Susu UHT 150ml', 2250], ['Gula aren', 700], ['Es batu', 300], ['Cup & sedotan', 1200], ['Operasional', 350]], 18000, '8991002100011'),
    produk('demo-americano', 'Americano', 'Kopi', [['Biji kopi 18gr', 2700], ['Air & es', 300], ['Cup & sedotan', 1200], ['Operasional', 300]], 12000, '8991002100028'),
    produk('demo-matcha', 'Matcha Latte', 'Non-Kopi', [['Bubuk matcha', 5500], ['Susu UHT 150ml', 2250], ['Gula', 500], ['Cup & sedotan', 1200], ['Operasional', 350]], 20000, '8991002100035'),
    produk('demo-tehtarik', 'Teh Tarik Dingin', 'Non-Kopi', [['Teh', 600], ['Susu kental manis', 1200], ['Gula', 300], ['Es batu', 300], ['Cup & sedotan', 1200], ['Operasional', 300]], 10000, '8991002100042'),
    produk('demo-roti', 'Roti Bakar Cokelat Keju', 'Makanan', [['Roti', 3000], ['Cokelat', 2500], ['Keju', 2500], ['Margarin', 700], ['Kemasan', 800], ['Gas', 500]], 14000, '8991002100059'),
    produk('demo-kentang', 'Kentang Goreng', 'Camilan', [['Kentang', 4500], ['Minyak', 1000], ['Bumbu', 500], ['Kemasan', 800], ['Operasional', 400]], 9500, '8991002100066'),
  ];
}
/** ID semua produk demo (untuk "Mulai dari nol"). */
export const ID_PRODUK_DEMO = ['demo-kopsu', 'demo-americano', 'demo-matcha', 'demo-tehtarik', 'demo-roti', 'demo-kentang'];

const BOBOT = [['demo-kopsu', 30], ['demo-roti', 27], ['demo-tehtarik', 21], ['demo-matcha', 9], ['demo-kentang', 7], ['demo-americano', 6]];
const NAMA = ['Rina', 'Budi', 'Sinta', 'Agus', 'Dewi', 'Fajar', 'Lia', 'Yoga'];
const DRIVER = ['Pak Joko', 'Mas Andi', 'Pak Udin', 'Mas Bayu', 'Pak Rahmat'];
const PREFIX = { gofood: 'GF', grabfood: 'GB', shopeefood: 'SF' };

/**
 * Bangun data demo: 6 produk, tepat 5 transaksi hari ini, 2 opex hari ini, 6 hari riwayat (3-6 transaksi/hari).
 * Tidak ada pesanan online menunggu.
 * @param {string} namaToko
 */
export function buatDataDemo(namaToko = 'Kedai Kopi Takar') {
  const r = prng(20261209);
  const today = todayKey();
  const d = dataKosong(namaToko);
  d.pengaturan = { ...d.pengaturan, alamat: 'Jl. Contoh No. 12, Bandung' };
  d.produk = produkDemo();
  d.meta = { demo: true, bannerTutup: false, dibuat: new Date().toISOString() };
  const P = Object.fromEntries(d.produk.map((p) => [p.id, p]));
  const urutHari = {};

  const trx = (tgl, h, m, channel, metode, isi, uang) => {
    const online = channel !== 'offline';
    const items = isi.map(([id, qty]) => ({ produkId: id, nama: P[id].nama, qty, harga: online ? P[id].hargaOnline : P[id].hargaOffline, hpp: hitungHPP(P[id]) }));
    const komisiRate = tarifKomisi(channel, d.pengaturan);
    const x = hitungTransaksi({ items, diskon: 0, komisiRate });
    urutHari[tgl] = (urutHari[tgl] || 0) + 1;
    const id = `TK-${tgl.replace(/-/g, '')}-${String(urutHari[tgl]).padStart(3, '0')}`;
    const kodeOrder = online ? `${PREFIX[channel]}-${10000 + Math.floor(r() * 89999)}` : '';
    const uangDiterima = metode === 'tunai' ? (uang || x.omzet) : 0;
    d.transaksi.push({ id, tanggal: tgl, waktu: isoDari(tgl, h, m), channel, metodeBayar: metode, items, diskon: 0, omzet: x.omzet, hpp: x.hpp, komisiRate, komisi: x.komisi, laba: x.laba,
      uangDiterima, kembalian: metode === 'tunai' ? uangDiterima - x.omzet : 0, catatan: '', kodeOrder, status: 'selesai', alasanVoid: '', oleh: 'kasir' });
    if (online) d.pesanan.push({ id: `ord-${id}`, kodeOrder, channel, namaPemesan: NAMA[Math.floor(r() * NAMA.length)], namaDriver: DRIVER[Math.floor(r() * DRIVER.length)], items, waktuMasuk: isoDari(tgl, h, Math.max(0, m - 3)), status: 'diterima', alasanTolak: '', transaksiId: id });
  };
  const pilih = () => {
    let x = r() * 100;
    for (const [id, w] of BOBOT) { x -= w; if (x <= 0) return id; }
    return BOBOT[0][0];
  };

  // 6 hari sebelumnya: 3-6 transaksi per hari
  for (let back = 6; back >= 1; back--) {
    const tgl = addDays(today, -back);
    const n = 3 + Math.floor(r() * 4);
    for (let i = 0; i < n; i++) {
      const h = 8 + Math.floor((i * 12) / n), m = Math.floor(r() * 60);
      const c = r();
      const channel = c < 0.55 ? 'offline' : c < 0.75 ? 'gofood' : c < 0.9 ? 'grabfood' : 'shopeefood';
      const metode = channel !== 'offline' ? 'platform' : r() < 0.65 ? 'tunai' : 'qris';
      const isi = new Map();
      const k = r() < 0.5 ? 1 : 2;
      for (let j = 0; j < k; j++) { const id = pilih(); isi.set(id, (isi.get(id) || 0) + (r() < 0.75 ? 1 : 2)); }
      trx(tgl, h, m, channel, metode, [...isi.entries()]);
    }
    d.opex.push({ id: `opx-${tgl}-1`, tanggal: tgl, nama: 'Beli es batu 2 plastik', kategori: 'Bahan Tambahan', nominal: 15000, metode: 'tunai', waktu: isoDari(tgl, 7, 30) });
    const kas = hitungKas({ tanggal: tgl, modalAwal: 100000, uangFisik: 0, transaksi: d.transaksi, opex: d.opex });
    const geser = back === 1 ? -2000 : 0;
    d.tutupKas.push({ tanggal: tgl, modalAwal: 100000, uangFisik: kas.ekspektasi + geser, ekspektasi: kas.ekspektasi, selisih: geser, status: geser === 0 ? 'COCOK' : 'KURANG', waktu: isoDari(tgl, 21, 15), catatan: '', oleh: 'kasir', terkunci: true });
  }

  // Hari ini: tepat 5 transaksi (Offline Tunai, Offline QRIS, GoFood, GrabFood, ShopeeFood)
  trx(today, 8, 15, 'offline', 'tunai', [['demo-kopsu', 2], ['demo-roti', 1]], 100000);
  trx(today, 9, 40, 'offline', 'qris', [['demo-roti', 1], ['demo-tehtarik', 1]]);
  trx(today, 11, 5, 'gofood', 'platform', [['demo-kopsu', 1], ['demo-roti', 1]]);
  trx(today, 12, 20, 'grabfood', 'platform', [['demo-tehtarik', 2], ['demo-kentang', 1]]);
  trx(today, 13, 45, 'shopeefood', 'platform', [['demo-matcha', 1], ['demo-roti', 1]]);
  d.opex.push({ id: `opx-${today}-1`, tanggal: today, nama: 'Beli es batu 2 plastik', kategori: 'Bahan Tambahan', nominal: 15000, metode: 'tunai', waktu: isoDari(today, 7, 30) });
  d.opex.push({ id: `opx-${today}-2`, tanggal: today, nama: 'Token listrik', kategori: 'Listrik & Air', nominal: 50000, metode: 'nontunai', waktu: isoDari(today, 7, 45) });

  // Shift buka hari ini + contoh petty cash laci
  d.pengaturan.modalAwalLaci = 150000;
  d.shiftKas.push({ id: `sh-${today}-1`, tanggal: today, waktuBuka: isoDari(today, 7, 15), waktuTutup: '', modalAwal: 150000, status: 'buka', olehBuka: 'kasir', catatanBuka: 'Shift pagi' });
  d.kasLaci.push({ id: `kl-${today}-1`, tanggal: today, waktu: isoDari(today, 10, 10), jenis: 'keluar', kategori: 'Beli Plastik/Kemasan', keterangan: 'Beli plastik kresek & tisu', nominal: 8000, oleh: 'kasir' });

  // Beban rutin bulanan untuk BEP & Laba Rugi
  d.bebanRutin.push(
    { id: 'br-sewa', nama: 'Sewa Ruko / Kios', kategori: 'Sewa', nominalBulanan: 1800000, tanggalJatuhTempo: 5, aktif: true },
    { id: 'br-gaji', nama: 'Gaji Barista (1 orang)', kategori: 'Gaji', nominalBulanan: 2100000, tanggalJatuhTempo: 28, aktif: true },
    { id: 'br-listrik', nama: 'Listrik, Air & WiFi', kategori: 'Listrik & Air', nominalBulanan: 450000, tanggalJatuhTempo: 15, aktif: true },
  );

  // Buku Kasbon: contoh piutang pelanggan & utang supplier
  d.kasbon.push(
    {
      id: 'kb-demo-1', tipe: 'piutang', tanggal: addDays(today, -2), jatuhTempo: addDays(today, 1),
      namaPihak: 'Pak Hendra (Kantor Sebelah)', noWa: '081234567890',
      keterangan: '4x Kopi Susu Gula Aren, 2x Roti Bakar', total: 100000, dibayar: 40000, status: 'sebagian',
      transaksiId: '', oleh: 'kasir',
      pembayaran: [{ id: 'pay-demo-1', tanggal: addDays(today, -2), waktu: isoDari(addDays(today, -2), 14, 0), nominal: 40000, metode: 'tunai', catatan: 'DP awal', oleh: 'kasir' }],
    },
    {
      id: 'kb-demo-2', tipe: 'piutang', tanggal: addDays(today, -5), jatuhTempo: addDays(today, -1),
      namaPihak: 'Bu Sari', noWa: '081398765432',
      keterangan: '3x Matcha Latte, 1x Kentang Goreng', total: 69500, dibayar: 0, status: 'belum',
      transaksiId: '', oleh: 'kasir', pembayaran: [],
    },
    {
      id: 'kb-demo-3', tipe: 'utang', tanggal: addDays(today, -3), jatuhTempo: addDays(today, 4),
      namaPihak: 'Roastery Kopi Nusantara', noWa: '081122334455',
      keterangan: 'Belanja tempo biji kopi 3 kg & sirup aren', total: 540000, dibayar: 200000, status: 'sebagian',
      transaksiId: '', oleh: 'pemilik',
      pembayaran: [{ id: 'pay-demo-2', tanggal: addDays(today, -3), waktu: isoDari(addDays(today, -3), 11, 0), nominal: 200000, metode: 'nontunai', catatan: 'Transfer DP', oleh: 'pemilik' }],
    },
  );

  // Contoh Open Bill aktif (Meja 3) untuk demo Open Bill & Split Bill
  d.pesananTahan.push({
    id: 'bill-demo-1', label: 'Meja 3 · Mbak Dila', meja: 'Meja 3', namaPelanggan: 'Mbak Dila',
    waktu: isoDari(today, 14, 5),
    keranjang: {
      channel: 'offline', diskon: { tipe: 'rp', nilai: 0 }, catatan: 'Mbak Dila', kodeOrder: '',
      items: [
        { produkId: 'demo-kopsu', nama: 'Kopi Susu Gula Aren', qty: 2, harga: 18000, hpp: hitungHPP(P['demo-kopsu']) },
        { produkId: 'demo-roti', nama: 'Roti Bakar Cokelat Keju', qty: 1, harga: 14000, hpp: hitungHPP(P['demo-roti']) },
        { produkId: 'demo-matcha', nama: 'Matcha Latte', qty: 1, harga: 20000, hpp: hitungHPP(P['demo-matcha']) },
      ],
    },
  });

  // Contoh CRM Ringan & Kartu Stamp Digital
  d.pelanggan.push(
    {
      id: 'plg-demo-1', nama: 'Kak Rina (Langganan)', noWa: '6281234567801',
      jumlahTransaksi: 12, totalBelanja: 396000, stamp: 10, totalRedeem: 1,
      menuFavorit: { 'Kopi Susu Gula Aren': 11, 'Roti Bakar Cokelat Keju': 5, 'Matcha Latte': 2 },
      terakhirBeli: today, dibuat: isoDari(addDays(today, -20), 9, 0),
    },
    {
      id: 'plg-demo-2', nama: 'Mas Fajar', noWa: '6281398765402',
      jumlahTransaksi: 7, totalBelanja: 218000, stamp: 7, totalRedeem: 0,
      menuFavorit: { 'Americano': 6, 'Kentang Goreng': 4, 'Kopi Susu Gula Aren': 2 },
      terakhirBeli: addDays(today, -1), dibuat: isoDari(addDays(today, -15), 11, 0),
    },
    {
      id: 'plg-demo-3', nama: 'Bu Dewi', noWa: '6285611223303',
      jumlahTransaksi: 4, totalBelanja: 142000, stamp: 4, totalRedeem: 0,
      menuFavorit: { 'Matcha Latte': 5, 'Teh Tarik Dingin': 3 },
      terakhirBeli: addDays(today, -2), dibuat: isoDari(addDays(today, -10), 15, 0),
    },
  );
  return d;
}
