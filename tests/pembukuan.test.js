import { describe, it, expect } from 'vitest';
import { hitungKas } from '../src/lib/kas.js';
import { buatJurnalOtomatis, hitungLabaRugi, hitungBEP, ringkasKasbon, posisiKeuanganRingkas, hitungKantongDana, hitungPajakBulanan, ringkasTutupToko } from '../src/lib/pembukuan.js';
import { buatStrukEscPos, buatRekapKasEscPos, buatTesCetakEscPos, buatUrlRawBT, barisDuaKolom, teksThermalAman } from '../src/lib/printer.js';
import { susunPesanTagihanKasbon, susunPesanStamp, susunPesanRekap } from '../src/lib/whatsapp.js';
import { buatCsvPembukuan } from '../src/lib/csv.js';
import { terapkanAksi, AksiDitolak } from '../src/lib/aksi.js';
import { validasiData } from '../src/lib/security/backupSchema.js';
import { can, canViewHpp, canViewPembukuan, canViewFullDashboard, canExportBackup, canManageUsers, canEditPrinterSound, bolehHalaman } from '../src/lib/security/roles.js';
import { buatDataDemo } from '../src/lib/seed.js';
import { jawab } from '../src/lib/ai/chat.js';
import { todayKey, addDays } from '../src/lib/tanggal.js';

const today = todayKey();

describe('Shift, Petty Cash & Rekonsiliasi Kas Laci', () => {
  it('hitungKas memperhitungkan petty cash masuk/keluar dan pembayaran kasbon tunai (non-tunai tidak masuk laci)', () => {
    const tx = [
      { status: 'selesai', tanggal: today, channel: 'offline', metodeBayar: 'tunai', omzet: 100000 },
      { status: 'selesai', tanggal: today, channel: 'offline', metodeBayar: 'kasbon', omzet: 50000 },
    ];
    const ox = [{ tanggal: today, metode: 'tunai', nominal: 15000 }];
    const kasLaci = [
      { tanggal: today, jenis: 'masuk', nominal: 50000, kategori: 'Tambah Kembalian', keterangan: 'Receh' },
      { tanggal: today, jenis: 'keluar', nominal: 10000, kategori: 'Beli Plastik/Kemasan', keterangan: 'Plastik' },
    ];
    const kasbon = [
      { tipe: 'piutang', status: 'sebagian', pembayaran: [{ tanggal: today, metode: 'tunai', nominal: 20000 }, { tanggal: today, metode: 'nontunai', nominal: 15000 }] },
      { tipe: 'utang', status: 'sebagian', pembayaran: [{ tanggal: today, metode: 'tunai', nominal: 30000 }] },
    ];
    // Ekspektasi = 200.000 (modal) + 100.000 (tunai) + 50.000 (kas masuk) + 20.000 (bayar kasbon tunai)
    //              - 15.000 (opex tunai) - 10.000 (petty keluar) - 30.000 (bayar utang tunai) = 315.000
    const k = hitungKas({ tanggal: today, modalAwal: 200000, uangFisik: 315000, transaksi: tx, opex: ox, kasLaci, kasbon });
    expect(k.ekspektasi).toBe(315000);
    expect(k.selisih).toBe(0);
    expect(k.status).toBe('COCOK');
  });

  it('buka shift, petty cash, dan tutup shift menutup status shift aktif', () => {
    const d = buatDataDemo('Kedai Uji');
    const ctx = { peran: 'kasir', today };
    const r1 = terapkanAksi(d, { type: 'shift.buka', tanggal: today, modalAwal: 250000, catatanBuka: 'Pagi' }, ctx);
    expect(r1.hasil.modalAwal).toBe(250000);
    expect(r1.data.shiftKas.some((s) => s.tanggal === today && s.status === 'buka' && s.modalAwal === 250000)).toBe(true);

    const r2 = terapkanAksi(r1.data, { type: 'kasLaci.tambah', kas: { tanggal: today, jenis: 'keluar', kategori: 'Parkir & Ongkir', keterangan: 'Parkir galon', nominal: 5000 } }, ctx);
    expect(r2.data.kasLaci.length).toBe(d.kasLaci.length + 1);

    const r3 = terapkanAksi(r2.data, { type: 'tutupKas.simpan', tanggal: today, modalAwal: 250000, uangFisik: 250000 }, ctx);
    expect(r3.data.shiftKas.every((s) => s.tanggal !== today || s.status === 'tutup')).toBe(true);
  });
});

describe('Pembukuan Otomatis, Laba Rugi & BEP', () => {
  it('jurnal otomatis mencatat semua transaksi, opex, petty cash & pembayaran kasbon secara kronologis', () => {
    const d = buatDataDemo('Kedai Uji');
    const j = buatJurnalOtomatis(d, addDays(today, -6), today);
    expect(j.jumlahEntri).toBeGreaterThan(10);
    expect(j.totalMasuk).toBeGreaterThan(0);
    expect(j.totalKeluar).toBeGreaterThan(0);
    expect(j.arusKasBersih).toBe(j.totalMasuk - j.totalKeluar);
    const akhir = j.baris[j.baris.length - 1];
    expect(akhir.saldoBerjalan).toBe(j.arusKasBersih);
  });

  it('hitungLabaRugi & hitungBEP menghitung laba bersih, pro-rata beban rutin, BEP omzet/porsi, dan PPh 0,5%', () => {
    const d = buatDataDemo('Kedai Uji');
    const pl = hitungLabaRugi(d, addDays(today, -6), today);
    expect(pl.omzet).toBeGreaterThan(0);
    expect(pl.labaKotor).toBe(pl.omzet - pl.hpp - pl.komisi);
    expect(pl.labaBersih).toBe(pl.labaKotor - pl.opex);
    expect(pl.totalBebanRutinBulanan).toBe(4350000);
    expect(pl.bebanRutinProrata).toBe(Math.round((4350000 * 7) / 30));
    expect(pl.labaBersihDenganRutin).toBe(pl.labaBersih - pl.bebanRutinProrata);
    expect(pl.pphFinalEstimasi).toBe(Math.round(pl.omzet * 0.005));

    const bep = hitungBEP(d, today);
    expect(bep.bisaHitung).toBe(true);
    expect(bep.bepOmzetHarian).toBeGreaterThan(0);
    expect(bep.bepPorsiHarian).toBeGreaterThan(0);
    expect(bep.bepOmzetBulanan).toBeGreaterThan(bep.totalTetapBulanan);

    const pos = posisiKeuanganRingkas(d, today);
    expect(pos.piutangPelanggan).toBe(129500); // 60.000 + 69.500
    expect(pos.utangSupplier).toBe(340000);    // 540.000 - 200.000

    const csv = buatCsvPembukuan(d, addDays(today, -6), today);
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv).toContain('LAPORAN LABA RUGI');
    expect(csv).toContain('JURNAL BUKU KAS OTOMATIS');
    expect(csv).toContain('BUKU KASBON');
  });
});

describe('Buku Kasbon, Stok Produk & WhatsApp Tagihan', () => {
  it('checkout kasbon membuat piutang, mengurangi stok, dan void membatalkan kasbon + mengembalikan stok', () => {
    const d = buatDataDemo('Kedai Uji');
    d.produk[0] = { ...d.produk[0], stok: 10, stokMin: 3 };
    d.keranjang = {
      items: [{ produkId: d.produk[0].id, nama: d.produk[0].nama, qty: 2, harga: d.produk[0].hargaOffline, hpp: 7500 }],
      channel: 'offline', diskon: { tipe: 'rp', nilai: 0 }, catatan: '', kodeOrder: '',
    };
    const ctx = { peran: 'kasir', today };
    const r1 = terapkanAksi(d, {
      type: 'transaksi.buat', metodeBayar: 'kasbon',
      kasbon: { namaPihak: 'Pak Anton', noWa: '081234567890', dp: 10000, metodeDp: 'tunai', jatuhTempo: addDays(today, 5) },
    }, ctx);
    expect(r1.hasil.metodeBayar).toBe('kasbon');
    expect(r1.hasil.omzet).toBe(36000);
    expect(r1.data.produk[0].stok).toBe(8);
    const kb = r1.data.kasbon.find((x) => x.transaksiId === r1.hasil.id);
    expect(kb).toBeTruthy();
    expect(kb.dibayar).toBe(10000);
    expect(kb.status).toBe('sebagian');

    // Pesan WA tagihan kasbon
    const msg = susunPesanTagihanKasbon(kb, d.pengaturan);
    expect(msg).toContain('Pak Anton');
    expect(msg).toContain('26.000');

    // Bayar sisa kasbon
    const rBayar = terapkanAksi(r1.data, { type: 'kasbon.bayar', id: kb.id, nominal: 26000, metode: 'nontunai', tanggal: today }, ctx);
    expect(rBayar.hasil.status).toBe('lunas');

    // Void transaksi awal mengembalikan stok & membatalkan kasbon terkait
    const rVoid = terapkanAksi(r1.data, { type: 'transaksi.void', id: r1.hasil.id, alasan: 'Batal beli' }, { ...ctx, disetujui: true });
    expect(rVoid.data.produk[0].stok).toBe(10);
    expect(rVoid.data.kasbon.find((x) => x.id === kb.id).status).toBe('batal');
  });

  it('kasir tidak boleh menambah utang supplier atau melihat halaman pembukuan', () => {
    const d = buatDataDemo('Kedai Uji');
    expect(can('kasir', 'pembukuan.lihat')).toBe(false);
    expect(can('kasir', 'kasbon.utang')).toBe(false);
    expect(() => terapkanAksi(d, { type: 'kasbon.tambah', kasbon: { tipe: 'utang', namaPihak: 'PT Kopi', keterangan: 'Biji', total: 100000 } }, { peran: 'kasir', today })).toThrow(AksiDitolak);
  });

  it('ringkasKasbon mendeteksi tagihan terlambat & jatuh tempo segera', () => {
    const d = buatDataDemo('Kedai Uji');
    const rk = ringkasKasbon(d.kasbon, today);
    expect(rk.terlambat.length).toBe(1);
    expect(rk.terlambat[0].namaPihak).toBe('Bu Sari');
    expect(rk.jatuhTempoSegera.length).toBe(1);
  });
});

describe('Printer Thermal ESC/POS (58mm & 80mm)', () => {
  it('membangun byte ESC/POS valid untuk struk, rekap kas, tes cetak & RawBT URI', () => {
    const d = buatDataDemo('Kedai Kopi Takar');
    const trx = d.transaksi[d.transaksi.length - 1];
    const b58 = buatStrukEscPos(trx, d.pengaturan, { lebar: 58 });
    const b80 = buatStrukEscPos(trx, d.pengaturan, { lebar: 80 });
    expect(b58 instanceof Uint8Array).toBe(true);
    expect(b58[0]).toBe(0x1b);
    expect(b58[1]).toBe(0x40);
    const teks58 = new TextDecoder().decode(b58);
    expect(teks58).toContain('Kedai Kopi Takar');
    expect(teks58).toContain('TOTAL');
    expect(b80.length).toBeGreaterThan(b58.length); // 48 kolom lebih lebar dari 32 kolom

    const uri = buatUrlRawBT(b58);
    expect(uri.startsWith('rawbt:base64,')).toBe(true);

    const tes = buatTesCetakEscPos(d.pengaturan, { lebar: 58 });
    expect(new TextDecoder().decode(tes)).toContain('TES CETAK OK');

    const rekap = buatRekapKasEscPos({ tanggal: today, modalAwal: 100000, totalTunai: 50000, totalOpexTunai: 10000, ekspektasi: 140000, uangFisik: 140000, selisih: 0, status: 'COCOK' }, d.pengaturan);
    expect(new TextDecoder().decode(rekap)).toContain('REKAP TUTUP KASIR');
    expect(barisDuaKolom('Kopi', 'Rp18.000', 32).length).toBe(32);
    expect(teksThermalAman('Kopi × 2 – Enak')).toBe('Kopi x 2 - Enak');
  });
});

describe('Validasi Backup & AI Chat NLU Baru', () => {
  it('validasiData mempertahankan data baru dan kompatibel dengan backup versi lama', () => {
    const d = buatDataDemo('Kedai Uji');
    const v = validasiData(JSON.parse(JSON.stringify(d)));
    expect(v.data.bebanRutin.length).toBe(3);
    expect(v.data.kasbon.length).toBe(3);
    expect(v.data.kasLaci.length).toBe(1);
    expect(v.data.shiftKas.length).toBe(1);

    // Backup versi lama tanpa field baru tetap valid
    const lama = JSON.parse(JSON.stringify(d));
    delete lama.shiftKas; delete lama.kasLaci; delete lama.bebanRutin; delete lama.kasbon; delete lama.pesananTahan;
    const vLama = validasiData(lama);
    expect(vLama.data.kasbon).toEqual([]);
    expect(vLama.data.bebanRutin).toEqual([]);
  });

  it('AI chat mengenali pertanyaan kasbon dan target BEP', () => {
    const d = buatDataDemo('Kedai Uji');
    const jKasbon = jawab('siapa saja yang masih kasbon?', d, today);
    expect(jKasbon.niat).toBe('kasbon');
    expect(jKasbon.baris[0]).toContain('129.500');

    const jBep = jawab('target bep balik modal hari ini berapa?', d, today);
    expect(jBep.niat).toBe('bep');
    expect(jBep.baris[0]).toContain('porsi/hari');
  });
});


describe('Open Bill, Split Bill, CRM Stamp, Kantong Dana & Laporan Owner', () => {
  it('Open Bill per meja + gabung pesanan + Split Bill per item menyisakan item belum dibayar', () => {
    const d = buatDataDemo('Kedai Uji');
    const ctx = { peran: 'kasir', today };
    const d1 = {
      ...d,
      keranjang: {
        channel: 'offline', diskon: { tipe: 'rp', nilai: 0 }, catatan: 'Budi', kodeOrder: '',
        items: [
          { produkId: 'demo-kopsu', nama: 'Kopi Susu Gula Aren', qty: 2, harga: 18000, hpp: 7500 },
          { produkId: 'demo-roti', nama: 'Roti Bakar Cokelat Keju', qty: 1, harga: 14000, hpp: 10000 },
        ],
      },
    };
    const rBill = terapkanAksi(d1, { type: 'pesananTahan.simpan', meja: 'Meja 5', namaPelanggan: 'Budi' }, ctx);
    expect(rBill.hasil.meja).toBe('Meja 5');
    expect(rBill.data.keranjang.items.length).toBe(0);

    // Split Bill: bayar 1x Kopi Susu saja dari Meja 5
    const rSplit = terapkanAksi(rBill.data, {
      type: 'transaksi.buat', metodeBayar: 'tunai', uangDiterima: 20000,
      openBillId: rBill.hasil.id,
      itemsOverride: [{ produkId: 'demo-kopsu', nama: 'Kopi Susu Gula Aren', qty: 1, harga: 18000, hpp: 7500 }],
    }, ctx);
    expect(rSplit.hasil.omzet).toBe(18000);
    expect(rSplit.hasil.meja).toBe('Meja 5');
    const sisaBill = rSplit.data.pesananTahan.find((x) => x.id === rBill.hasil.id);
    expect(sisaBill).toBeTruthy();
    expect(sisaBill.keranjang.items.find((i) => i.produkId === 'demo-kopsu').qty).toBe(1);
    expect(sisaBill.keranjang.items.find((i) => i.produkId === 'demo-roti').qty).toBe(1);
  });

  it('CRM Ringan & Kartu Stamp otomatis bertambah saat transaksi, bisa tukar hadiah & susun pesan WA', () => {
    const d = buatDataDemo('Kedai Uji');
    const ctx = { peran: 'kasir', today };
    const d1 = {
      ...d,
      keranjang: {
        channel: 'offline', diskon: { tipe: 'rp', nilai: 0 }, catatan: '', kodeOrder: '',
        items: [{ produkId: 'demo-kopsu', nama: 'Kopi Susu Gula Aren', qty: 1, harga: 18000, hpp: 7500 }],
      },
    };
    const rTrx = terapkanAksi(d1, {
      type: 'transaksi.buat', metodeBayar: 'qris',
      pelanggan: { noWa: '0812-9999-8888', nama: 'Kak Sinta' },
    }, ctx);
    const plg = rTrx.data.pelanggan.find((p) => p.noWa === '6281299998888');
    expect(plg).toBeTruthy();
    expect(plg.stamp).toBe(1);
    expect(plg.menuFavorit['Kopi Susu Gula Aren']).toBe(1);

    const pesan = susunPesanStamp(plg, rTrx.data.pengaturan, { baruDitambah: true });
    expect(pesan).toContain('Kak Sinta');
    expect(pesan).toContain('1 / 10 Stamp');

    // Tukar hadiah pelanggan demo yang sudah 10/10 stamp
    const rRedeem = terapkanAksi(rTrx.data, { type: 'pelanggan.redeem', id: 'plg-demo-1' }, ctx);
    expect(rRedeem.hasil.stamp).toBe(0);
    expect(rRedeem.hasil.totalRedeem).toBe(2);
  });

  it('Kantong Dana otomatis totalnya presisi, Pajak Bulanan 0,5% & Laporan Tutup Toko Owner lengkap', () => {
    const d = buatDataDemo('Kedai Uji');
    const kd = hitungKantongDana(1234567, { modalPutar: 60, operasional: 20, profit: 15, darurat: 5 });
    const sum = kd.kantong.reduce((s, x) => s + x.nominal, 0);
    expect(sum).toBe(1234567);
    expect(kd.totalPersen).toBe(100);

    // Tolak kantong dana jika total != 100%
    expect(() => terapkanAksi(d, { type: 'pengaturan.ubah', patch: { kantongDana: { modalPutar: 50, operasional: 20, profit: 10, darurat: 5 } } }, { peran: 'pemilik', today })).toThrow(AksiDitolak);

    const pjk = hitungPajakBulanan(d, today);
    expect(pjk.omzetBulan).toBeGreaterThan(0);
    expect(pjk.pphBulan).toBe(Math.round(pjk.omzetBulan * 0.005));

    const rt = ringkasTutupToko(d, today);
    expect(rt.terlaris.length).toBeGreaterThan(0);
    const kas = hitungKas({ tanggal: today, modalAwal: 150000, uangFisik: 180000, transaksi: d.transaksi, opex: d.opex, kasLaci: d.kasLaci, kasbon: d.kasbon });
    const waOwner = susunPesanRekap(kas, d.pengaturan, rt);
    expect(waOwner).toContain('LAPORAN TUTUP TOKO');
    expect(waOwner).toContain('PRODUK TERLARIS HARI INI');
    expect(waOwner).toContain('REKONSILIASI KAS LACI');

    // Validasi backup mempertahankan pelanggan & barcode produk
    const v = validasiData(JSON.parse(JSON.stringify(d)));
    expect(v.data.pelanggan.length).toBe(3);
    expect(v.data.produk[0].barcode).toBe('8991002100011');
  });
});


describe('Multi-Kasir RBAC, Pengaturan Terbatas Kasir & Serah Terima Shift', () => {
  it('helper izin eksplisit memisahkan Kasir vs Owner dengan ketat', () => {
    expect(canViewHpp('pemilik')).toBe(true);
    expect(canViewHpp('kasir')).toBe(false);
    expect(canViewPembukuan('pemilik')).toBe(true);
    expect(canViewPembukuan('kasir')).toBe(false);
    expect(canViewFullDashboard('pemilik')).toBe(true);
    expect(canViewFullDashboard('kasir')).toBe(false);
    expect(canExportBackup('pemilik')).toBe(true);
    expect(canExportBackup('kasir')).toBe(false);
    expect(canManageUsers('pemilik')).toBe(true);
    expect(canManageUsers('kasir')).toBe(false);
    expect(canEditPrinterSound('kasir')).toBe(true);
    expect(bolehHalaman('kasir', 'shift')).toBe(true);
    expect(bolehHalaman('kasir', 'hpp')).toBe(false);
    expect(bolehHalaman('kasir', 'pembukuan')).toBe(false);
  });

  it('kasir boleh ubah printer/suara tetapi ditolak bila mencoba ubah nama toko/komisi', () => {
    const d = buatDataDemo('Kedai Uji');
    const ctx = { peran: 'kasir', namaAkun: 'Kasir Budi', today };
    const ok = terapkanAksi(d, { type: 'pengaturan.ubah', patch: { printerLebar: 80, suaraAktif: false } }, ctx);
    expect(ok.data.pengaturan.printerLebar).toBe(80);
    expect(ok.data.pengaturan.suaraAktif).toBe(false);
    expect(() => terapkanAksi(d, { type: 'pengaturan.ubah', patch: { namaToko: 'Toko Palsu' } }, ctx)).toThrow(AksiDitolak);
  });

  it('serah terima ganti shift menutup shift lama, membuka shift kasir baru, dan mencatat nama di log', () => {
    const d = buatDataDemo('Kedai Uji');
    const ctx = { peran: 'kasir', namaAkun: 'Kasir Pagi (Budi)', today };
    const r = terapkanAksi(d, {
      type: 'shift.serahTerima',
      uangDiserahkan: 275000,
      penerimaNama: 'Kasir Sore (Siti)',
      penerimaPeran: 'kasir',
      catatan: 'Uang receh cukup',
    }, ctx);
    expect(r.hasil.namaKasir).toBe('Kasir Sore (Siti)');
    expect(r.hasil.modalAwal).toBe(275000);
    expect(r.data.pengaturan.modalAwalLaci).toBe(275000);
    expect(r.data.shiftKas.filter((s) => s.tanggal === today && s.status === 'buka').length).toBe(1);
    expect(r.log[0].detail).toContain('Kasir Pagi (Budi)');
    expect(r.log[0].detail).toContain('Kasir Sore (Siti)');
  });
});

describe('Auto Terima Orderan Online', () => {
  it('otomatis menerima order online saat aktif, menjaga stok habis, dan mendukung terima semua', () => {
    const d0 = buatDataDemo('Kedai Uji');
    const ctx = { peran: 'kasir', namaAkun: 'Kasir Pagi (Budi)', today };
    // Kasir boleh mengaktifkan auto terima online + atur channel
    const on = terapkanAksi(d0, {
      type: 'pengaturan.ubah',
      patch: { autoTerimaOnline: true, autoTerimaChannel: { gofood: true, grabfood: false, shopeefood: true } },
    }, ctx);
    expect(on.data.pengaturan.autoTerimaOnline).toBe(true);
    expect(on.data.pengaturan.autoTerimaChannel.grabfood).toBe(false);

    const p0 = on.data.produk[0];
    const trxAwal = on.data.transaksi.length;

    // 1. GoFood aktif & stok cukup -> langsung diterima otomatis & jadi transaksi
    const rAuto = terapkanAksi(on.data, {
      type: 'pesanan.simulasi', id: 'ord-auto-1', channel: 'gofood', kodeOrder: 'GF-11111',
      namaPemesan: 'Rina', namaDriver: 'Pak Joko', items: [{ produkId: p0.id, nama: p0.nama, qty: 2 }],
    }, ctx);
    expect(rAuto.hasil.otomatisDiterima).toBe(true);
    expect(rAuto.hasil.status).toBe('diterima');
    expect(rAuto.hasil.otomatis).toBe(true);
    expect(rAuto.data.transaksi.length).toBe(trxAwal + 1);

    // 2. GrabFood dinonaktifkan di filter -> tetap masuk antrean menunggu
    const rOffCh = terapkanAksi(rAuto.data, {
      type: 'pesanan.simulasi', id: 'ord-wait-1', channel: 'grabfood', kodeOrder: 'GB-22222',
      namaPemesan: 'Dedi', namaDriver: 'Mas Bayu', items: [{ produkId: p0.id, nama: p0.nama, qty: 1 }],
    }, ctx);
    expect(rOffCh.hasil.status).toBe('menunggu');
    expect(rOffCh.hasil.otomatisDiterima).toBeUndefined();

    // 3. Pengaman stok habis -> tetap menunggu walau channel aktif
    const dStokTipis = { ...rOffCh.data, produk: rOffCh.data.produk.map((x) => (x.id === p0.id ? { ...x, stok: 1 } : x)) };
    const rStok = terapkanAksi(dStokTipis, {
      type: 'pesanan.simulasi', id: 'ord-stok-1', channel: 'gofood', kodeOrder: 'GF-33333',
      namaPemesan: 'Lia', namaDriver: 'Pak Udin', items: [{ produkId: p0.id, nama: p0.nama, qty: 3 }],
    }, ctx);
    expect(rStok.hasil.status).toBe('menunggu');
    expect(rStok.hasil.stokKurang).toBe(true);

    // 4. Terima semua: menerima ord-wait-1 (qty 1 <= stok 1), menunda ord-stok-1 (qty 3 > stok 0)
    const rSemua = terapkanAksi(rStok.data, { type: 'pesanan.terimaSemua' }, ctx);
    expect(rSemua.hasil.jumlah).toBe(1);
    expect(rSemua.hasil.dilewatiStok).toBe(1);
  });
});
