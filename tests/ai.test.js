import { describe, it, expect } from 'vitest';
import { buatDataDemo } from '../src/lib/seed.js';
import { dataKosong } from '../src/lib/model.js';
import { todayKey, addDays, isoDari } from '../src/lib/tanggal.js';
import { ramalDeret, prediksiPenjualan, saranBelanja } from '../src/lib/ai/prediksi.js';
import { zRobust, median, deteksiKejanggalan } from '../src/lib/ai/anomali.js';
import { saranHarga, saranPaket } from '../src/lib/ai/saran.js';
import { jawab, normalisasi, cariProduk, bacaPeriode } from '../src/lib/ai/chat.js';
import { ringkasPeriode } from '../src/lib/calc.js';

const today = todayKey();
const demo = () => buatDataDemo('Uji');

describe('prediksi', () => {
  it('deret datar diramal mendekati nilainya; pola mingguan dikenali', () => {
    const tgl = Array.from({ length: 28 }, (_, i) => addDays('2026-11-01', i));
    const datar = tgl.map(() => 10);
    expect(Math.round(ramalDeret(datar, tgl, '2026-11-29').nilai)).toBe(10);
    const musim = tgl.map((k) => ([0, 6].includes(new Date(`${k}T12:00:00Z`).getUTCDay()) ? 20 : 10));
    const sabtu = ramalDeret(musim, tgl, '2026-11-28'), senin = ramalDeret(musim, tgl, '2026-11-30');
    expect(sabtu.nilai).toBeGreaterThan(senin.nilai * 1.4);
    expect(ramalDeret([], [], '2026-11-01').nilai).toBe(0);
  });
  it('data kurang dari 5 hari -> tidak cukup; demo -> cukup dengan angka wajar', () => {
    expect(prediksiPenjualan(dataKosong('x'), today).cukup).toBe(false);
    const r = prediksiPenjualan(demo(), today);
    expect(r.cukup).toBe(true);
    expect(r.totalPorsi).toBeGreaterThan(0);
    for (const m of r.menu) { expect(m.bawah <= m.porsi && m.porsi <= m.atas).toBe(true); expect(Number.isFinite(m.porsi)).toBe(true); }
    expect(r.menu[0].porsi >= r.menu[r.menu.length - 1].porsi).toBe(true);
  });
  it('belanja bahan memakai takaran kemasan bila ada', () => {
    const d = demo();
    d.produk[0].bahan[1].beli = { harga: 18000, isi: 1000, pakai: 150, satuan: 'ml' };
    const r = prediksiPenjualan(d, today, 7);
    const b = saranBelanja(d, r);
    const susu = b.find((x) => x.nama.startsWith('Susu UHT'));
    expect(b.length).toBeGreaterThan(0);
    expect(susu.biaya).toBeGreaterThan(0);
  });
});

describe('kejanggalan', () => {
  it('skor-z robust & median', () => {
    expect(median([1, 3, 2])).toBe(2);
    expect(zRobust(100, [10, 11, 9, 10, 12, 10])).toBeGreaterThan(3.5);
    expect(Math.abs(zRobust(10, [10, 11, 9, 10, 12, 10]))).toBeLessThan(1);
  });
  it('mendeteksi void berulang dan kas kurang berulang', () => {
    const d = demo();
    d.transaksi.filter((t) => t.tanggal === today).slice(0, 3).forEach((t) => { t.status = 'void'; t.alasanVoid = 'x'; t.oleh = 'kasir'; });
    d.tutupKas.slice(-3).forEach((k) => { k.status = 'KURANG'; k.selisih = -10000; k.oleh = 'kasir'; });
    const a = deteksiKejanggalan(d, today);
    expect(a.some((x) => x.id.startsWith('void-'))).toBe(true);
    expect(a.some((x) => x.id === 'kas-kurang')).toBe(true);
    expect(a[0].tingkat).toBe('bahaya');
  });
  it('omzet anjlok terdeteksi', () => {
    const d = demo();
    // tambah 3 minggu riwayat stabil lalu kosongkan kemarin
    for (let i = 8; i <= 34; i++) { const tgl = addDays(today, -i); for (let j = 0; j < 4; j++) d.transaksi.push({ id: `X-${i}-${j}`, tanggal: tgl, waktu: isoDari(tgl, 10, j), channel: 'offline', metodeBayar: 'tunai', items: [{ produkId: 'demo-kopsu', nama: 'Kopi', qty: 2, harga: 18000, hpp: 7500 }], diskon: 0, omzet: 36000, hpp: 15000, komisi: 0, laba: 21000, status: 'selesai', oleh: 'kasir' }); }
    const kemarin = addDays(today, -1);
    d.transaksi = d.transaksi.filter((t) => t.tanggal !== kemarin);
    d.transaksi.push({ id: 'Y', tanggal: kemarin, waktu: isoDari(kemarin, 10), channel: 'offline', metodeBayar: 'tunai', items: [{ produkId: 'demo-tehtarik', nama: 'Teh', qty: 1, harga: 10000, hpp: 3900 }], diskon: 0, omzet: 10000, hpp: 3900, komisi: 0, laba: 6100, status: 'selesai', oleh: 'kasir' });
    expect(deteksiKejanggalan(d, today).some((x) => x.id === `omzet-turun-${kemarin}`)).toBe(true);
  });
});

describe('saran harga & paket', () => {
  it('menu margin tipis disarankan naik, maksimal 20% sekali jalan', () => {
    const s = saranHarga(demo(), today);
    const roti = s.find((x) => x.id === 'demo-roti');
    expect(roti.jenis).toBe('naik');
    expect(roti.hargaBaru).toBeGreaterThan(14000);
    expect(roti.hargaBaru).toBeLessThan(14000 * 1.2 + 500);
    expect(s.find((x) => x.id === 'demo-kentang')).toBeTruthy();
  });
  it('paket dari pasangan yang sering dibeli bersama', () => {
    const p = saranPaket(demo(), today);
    for (const x of p) { expect(x.bersama).toBeGreaterThan(2); expect(x.hargaPaket).toBeLessThan(x.hargaNormal); expect(x.margin).toBeGreaterThan(29); }
  });
});

describe('chat NLU', () => {
  const d = demo();
  it('normalisasi singkatan & akhiran', () => {
    expect(normalisasi('Brp OMSETNYA hr ini??')).toBe('berapa omzet hari ini');
    expect(bacaPeriode('untung minggu lalu', today).label).toBe('minggu lalu');
    expect(bacaPeriode('kemarin', today).start).toBe(addDays(today, -1));
  });
  it('mengenali menu walau salah ketik', () => {
    expect(cariProduk(normalisasi('untung roti bakar brp'), d.produk).id).toBe('demo-roti');
    expect(cariProduk(normalisasi('harga amerikano'), d.produk).id).toBe('demo-americano');
    expect(cariProduk(normalisasi('menu kopi apa'), d.produk)).toBe(null);
  });
  it('niat & angka jawaban sama dengan calc.js', () => {
    const r = ringkasPeriode(d.transaksi, d.opex, today, today);
    const j = jawab('untung hari ini berapa?', d, today);
    expect(j.niat).toBe('untung');
    expect(j.baris[0]).toContain(new Intl.NumberFormat('id-ID').format(Math.abs(r.labaBersih)));
    const cases = [['menu apa paling laku minggu ini', 'terlaris'], ['prediksi penjualan besok', 'prediksi'], ['harga apa yang perlu dinaikkan', 'harga'], ['ada transaksi janggal?', 'janggal'], ['potongan gofood berapa', 'komisi'], ['jam berapa paling ramai', 'jam'], ['bandingkan minggu ini dengan minggu lalu', 'banding'], ['saran paket bundling', 'paket'], ['uang di laci harusnya berapa', 'kas'], ['menu apa yang kurang laku', 'sepi'], ['modal kopi susu gula aren', 'produk'], ['halo', 'bantuan'], ['menu jebakan apa saja', 'menuEng'], ['biaya harian minggu ini', 'opex']];
    for (const [q, n] of cases) expect(jawab(q, d, today).niat).toBe(n);
  });
  it('katalog kosong dan masukan aneh tidak crash', () => {
    expect(jawab('untung?', dataKosong('x'), today).baris[0]).toContain('Katalog masih kosong');
    expect(jawab('', d, today).niat).toBe('kosong');
    expect(jawab('<img src=x onerror=alert(1)>'.repeat(50), d, today).baris.length).toBeGreaterThan(0);
  });
});
