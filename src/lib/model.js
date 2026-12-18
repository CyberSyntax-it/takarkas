// Bentuk data aplikasi dan nilai bawaan. Modul murni.

/** Pengaturan bawaan (bagian 3 & 5). */
export const PENGATURAN_AWAL = Object.freeze({
  namaToko: 'Toko Saya',
  alamat: '',
  noWaToko: '',
  footerStruk: 'Terima kasih, sampai jumpa lagi!',
  komisi: { gofood: 20, grabfood: 20, shopeefood: 20 },
  ambangMarginTipis: 30,
  suaraAktif: true,
  getarAktif: true,
  autoKunciMenit: 5,
  batasDiskonKasir: 10,
  modalAwalLaci: 0,
  hariKerjaBulan: 30,
  printerLebar: 58,
  printerMode: 'bluetooth',
  printerAutoPotong: true,
  autoTerimaOnline: false,
  autoTerimaChannel: { gofood: true, grabfood: true, shopeefood: true },
  targetStamp: 10,
  hadiahStamp: 'Gratis 1 Menu Pilihan',
  kantongDana: { modalPutar: 60, operasional: 20, profit: 15, darurat: 5 },
});

/** Keranjang kosong (draft kasir; ikut terenkripsi). */
export const KERANJANG_KOSONG = Object.freeze({ items: [], channel: 'offline', diskon: { tipe: 'rp', nilai: 0 }, catatan: '', kodeOrder: '' });

/**
 * Data kosong untuk toko baru (menu kosong).
 * @param {string} [namaToko]
 */
export function dataKosong(namaToko) {
  return {
    produk: [], transaksi: [], pesanan: [], opex: [], tutupKas: [],
    shiftKas: [], kasLaci: [], bebanRutin: [], kasbon: [], pesananTahan: [], pelanggan: [],
    log: [],
    keranjang: { ...KERANJANG_KOSONG, items: [] },
    pengaturan: { ...PENGATURAN_AWAL, komisi: { ...PENGATURAN_AWAL.komisi }, autoTerimaChannel: { ...PENGATURAN_AWAL.autoTerimaChannel }, kantongDana: { ...PENGATURAN_AWAL.kantongDana }, namaToko: (namaToko || PENGATURAN_AWAL.namaToko).slice(0, 60) },
    meta: { demo: false, bannerTutup: false, dibuat: new Date().toISOString() },
  };
}
