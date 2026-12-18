import { describe, it, expect } from 'vitest';
import { formatRupiah, parseRupiah, ceilTo } from '../src/lib/format.js';
import { hitungHPP, hitungMargin, hargaDariMargin, hargaOnline, hitungKomisi, hitungTransaksi, ringkasPeriode, simulasiPorsi, biayaDariBeli, nilaiDiskon } from '../src/lib/calc.js';
import { hitungKas, totalPecahan } from '../src/lib/kas.js';
import { klasifikasiMenu } from '../src/lib/menuEngineering.js';
import { normalisasiNomor, buatLinkWA } from '../src/lib/whatsapp.js';
import { buatCsvLaporan, selTeks } from '../src/lib/csv.js';
import { buatDataDemo } from '../src/lib/seed.js';
import { todayKey, addDays, judulTanggal } from '../src/lib/tanggal.js';

describe('format', () => {
  it('formatRupiah & parseRupiah', () => {
    expect(formatRupiah(25000)).toBe('Rp 25.000');
    expect(formatRupiah(-5000)).toBe('-Rp 5.000');
    expect(parseRupiah('Rp 25.000')).toBe(25000);
    expect(parseRupiah('')).toBe(0);
    expect(parseRupiah('-12abc')).toBe(12);
    expect(parseRupiah(undefined)).toBe(0);
  });
  it('pembulatan ke atas kelipatan 500', () => {
    expect(ceilTo(14600)).toBe(15000);
    expect(ceilTo(15000.0000001)).toBe(15000);
    expect(ceilTo(0)).toBe(0);
  });
});

describe('harga & margin (bagian 3)', () => {
  it('Contoh A: HPP 8.000, margin 50%', () => {
    expect(hargaDariMargin(8000, 50)).toBe(16000);
    expect(hargaOnline(16000, 0.2)).toBe(20000);
    const s = simulasiPorsi(20000, 8000, 0.2);
    expect([s.komisi, s.terima, s.untung]).toEqual([4000, 16000, 8000]);
  });
  it('Contoh B: HPP 7.300, margin 50%', () => {
    expect(hargaDariMargin(7300, 50)).toBe(15000);
    expect(hitungMargin(15000, 7300)).toBeCloseTo(51.33, 1);
    expect(hargaOnline(15000, 0.2)).toBe(19000);
    const s = simulasiPorsi(19000, 7300, 0.2);
    expect([s.komisi, s.terima, s.untung]).toEqual([3800, 15200, 7900]);
  });
  it('margin aman untuk HPP 0 dan harga 0; target dibatasi 0-90%', () => {
    expect(hitungMargin(10000, 0)).toBe(100);
    expect(hitungMargin(0, 5000)).toBe(0);
    expect(hargaDariMargin(1000, 99)).toBe(10000);
    expect(hargaDariMargin(1000, -10)).toBe(1000);
    expect(Number.isNaN(hitungMargin('', ''))).toBe(false);
  });
  it('hitungKomisi & HPP & bantu hitung', () => {
    expect(hitungKomisi(37500, 0.2)).toBe(7500);
    expect(hitungKomisi(12345, 0.2)).toBe(2469);
    expect(hitungKomisi(10000, 0)).toBe(0);
    expect(hitungHPP({ bahan: [{ biaya: 2700 }, { biaya: 'x' }], biayaTambahan: 300 })).toBe(3000);
    expect(biayaDariBeli(180000, 1000, 18)).toBe(3240);
  });
  it('transaksi: diskon tidak melebihi subtotal', () => {
    const h = hitungTransaksi({ items: [{ qty: 2, harga: 20000, hpp: 8000 }], diskon: 0, komisiRate: 0.2 });
    expect([h.omzet, h.hpp, h.komisi, h.laba]).toEqual([40000, 16000, 8000, 16000]);
    expect(hitungTransaksi({ items: [{ qty: 1, harga: 5000, hpp: 1 }], diskon: 9e9 }).omzet).toBe(0);
    expect(nilaiDiskon(20000, { tipe: 'persen', nilai: 10 })).toBe(2000);
  });
  it('ringkasPeriode mengecualikan void', () => {
    const tx = [
      { status: 'selesai', tanggal: '2026-12-09', waktu: '2026-12-09T03:00:00Z', channel: 'gofood', omzet: 20000, hpp: 8000, komisi: 4000, items: [{ qty: 1 }] },
      { status: 'void', tanggal: '2026-12-09', waktu: '2026-12-09T03:00:00Z', channel: 'offline', omzet: 99999, hpp: 1, komisi: 0, items: [] },
    ];
    const r = ringkasPeriode(tx, [{ tanggal: '2026-12-09', nominal: 3000 }], '2026-12-09', '2026-12-09');
    expect([r.omzet, r.labaKotor, r.opex, r.labaBersih, r.jumlah]).toEqual([20000, 8000, 3000, 5000, 1]);
  });
});

describe('kas', () => {
  it('contoh bagian 3: KURANG Rp5.000; void & QRIS tidak masuk laci', () => {
    const tx = [
      { status: 'selesai', tanggal: 'T', channel: 'offline', metodeBayar: 'tunai', omzet: 85000 },
      { status: 'void', tanggal: 'T', channel: 'offline', metodeBayar: 'tunai', omzet: 50000 },
      { status: 'selesai', tanggal: 'T', channel: 'offline', metodeBayar: 'qris', omzet: 30000 },
    ];
    const ox = [{ tanggal: 'T', metode: 'tunai', nominal: 15000 }, { tanggal: 'T', metode: 'nontunai', nominal: 50000 }];
    const k = hitungKas({ tanggal: 'T', modalAwal: 200000, uangFisik: 265000, transaksi: tx, opex: ox });
    expect([k.ekspektasi, k.selisih, k.status]).toEqual([270000, -5000, 'KURANG']);
    expect(hitungKas({ tanggal: 'T', modalAwal: 200000, uangFisik: 270000, transaksi: tx, opex: ox }).status).toBe('COCOK');
    expect(hitungKas({ tanggal: 'T', modalAwal: 200000, uangFisik: 271000, transaksi: tx, opex: ox }).status).toBe('LEBIH');
    expect(totalPecahan({ 100000: 2, 50000: 1, 500: 3 })).toBe(251500);
  });
});

describe('menu engineering', () => {
  const P = (id, harga, hpp) => ({ id, nama: id, hargaOffline: harga, bahan: [{ biaya: hpp }], biayaTambahan: 0 });
  it('4 kuadran + volume 0 tetap diklasifikasikan', () => {
    const produk = [P('a', 10000, 4000), P('b', 10000, 8000), P('c', 10000, 4000), P('d', 10000, 9000)];
    const tx = [{ status: 'selesai', tanggal: 'T', items: [{ produkId: 'a', qty: 10 }, { produkId: 'b', qty: 10 }, { produkId: 'c', qty: 1 }] }];
    const m = klasifikasiMenu(produk, tx, 'T', 'T', 30);
    expect(Object.fromEntries(m.hasil.map((h) => [h.id, h.kuadran]))).toEqual({ a: 'bintang', b: 'jebakan', c: 'potensial', d: 'evaluasi' });
    expect(klasifikasiMenu(produk, [], 'T', 'T').kosong).toBe(true);
  });
  it('data demo mengisi keempat kategori pada periode 7 hari', () => {
    const d = buatDataDemo('Uji');
    const today = todayKey();
    const m = klasifikasiMenu(d.produk, d.transaksi, addDays(today, -6), today, 30);
    const k = new Set(m.hasil.map((h) => h.kuadran));
    expect([...k].sort()).toEqual(['bintang', 'evaluasi', 'jebakan', 'potensial']);
    expect(m.hasil.find((h) => h.id === 'demo-roti').kuadran).toBe('jebakan');
    expect(m.hasil.find((h) => h.id === 'demo-kentang').kuadran).toBe('evaluasi');
    expect(d.transaksi.filter((t) => t.tanggal === today).length).toBe(5);
    expect(d.pesanan.filter((p) => p.status === 'menunggu').length).toBe(0);
    expect(d.produk.find((p) => p.id === 'demo-kopsu').hargaOnline).toBe(22500);
  });
});

describe('whatsapp', () => {
  it('normalisasiNomor', () => {
    expect(normalisasiNomor('0812-3456-789')).toEqual({ ok: true, nomor: '628123456789' });
    expect(normalisasiNomor('+62 812 3456 7890')).toEqual({ ok: true, nomor: '6281234567890' });
    expect(normalisasiNomor('62 812-3456-7890').nomor).toBe('6281234567890');
    expect(normalisasiNomor('12345').ok).toBe(false);
    expect(normalisasiNomor('0812345678901234').ok).toBe(false);
    expect(normalisasiNomor('abc').ok).toBe(false);
  });
  it('link hanya ke wa.me dengan teks ter-encode', () => {
    const url = buatLinkWA('628123456789', 'Total: Rp 10.000 & terima kasih');
    expect(url).toBe('https://wa.me/628123456789?text=Total%3A%20Rp%2010.000%20%26%20terima%20kasih');
    expect(buatLinkWA('javascript:alert(1)', 'x')).toBe('https://wa.me/?text=x');
  });
});

describe('csv', () => {
  it('BOM, pemisah ;, escape, injeksi rumus, total', () => {
    expect(selTeks('=HYPERLINK("http://x","klik")')).toBe(`"'=HYPERLINK(""http://x"",""klik"")"`);
    expect(selTeks('+1')).toBe("'+1");
    expect(selTeks('-2')).toBe("'-2");
    expect(selTeks('@a')).toBe("'@a");
    expect(selTeks('a;b')).toBe('"a;b"');
    const d = buatDataDemo('Uji');
    const today = todayKey();
    d.transaksi[d.transaksi.length - 1].status = 'void';
    const csv = buatCsvLaporan(d, today, today);
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    const baris = csv.trim().split('\r\n');
    const total = baris[baris.length - 1].split(';').map(Number);
    const r = ringkasPeriode(d.transaksi, d.opex, today, today);
    expect(total).toEqual([r.omzet, r.hpp, r.komisi, r.opex, r.labaBersih]);
    expect(csv).toContain(';void;');
  });
});

describe('tanggal', () => {
  it('judul grup', () => {
    expect(judulTanggal('2026-12-08', '2026-12-09')).toBe('Kemarin');
    expect(judulTanggal('2026-12-07', '2026-12-09')).toBe('Sen, 7 Des');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  });
});
