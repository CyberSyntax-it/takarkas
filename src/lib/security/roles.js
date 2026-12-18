// Satu-satunya penentu izin: can(peran, aksi). Dipanggil reducer di setiap aksi (bagian 5A.4).

/** Nilai izin: true = boleh, false = tidak boleh, 'persetujuan' = perlu PIN Pemilik untuk SATU aksi itu. */
const B = { pemilik: true, kasir: true };
const P = { pemilik: true, kasir: false };
const PP = { pemilik: 'persetujuan', kasir: false };

export const IZIN = Object.freeze({
  // Halaman & tampilan
  'dashboard.lihat': P, 'dashboard.shift': B, 'hpp.lihat': P, 'kasir.lihat': B, 'riwayat.lihat': B, 'pembukuan.lihat': P,
  'riwayat.semuaTanggal': P, 'angka.modalLaba': P, 'pengaturan.lihat': P, 'pengaturan.kasir': B, 'log.lihat': P,
  'laporan.csv': P, 'laporan.cetak': P, 'tutupKas.lihatEkspektasi': P,
  // Asisten AI di perangkat (memakai angka modal & laba)
  'ai.lihat': P,
  // Kasir & pesanan
  'keranjang.set': B, 'transaksi.buat': B,
  'transaksi.diskonLebih': { pemilik: true, kasir: 'persetujuan' },
  'transaksi.void': { pemilik: 'persetujuan', kasir: 'persetujuan' },
  'pesanan.simulasi': B, 'pesanan.terima': B, 'pesanan.tolak': B,
  'pesananTahan.kelola': B,
  'struk.cetakUlang': B,
  // Produk
  'produk.tambah': P, 'produk.ubah': P, 'produk.ubahHarga': PP, 'produk.hapus': PP,
  // Opex, beban rutin, kas laci, shift & kasbon
  'opex.tambah': B, 'opex.tambahTanggalLain': P, 'opex.hapus': PP,
  'bebanRutin.kelola': P, 'bebanRutin.hapus': PP,
  'shift.buka': B, 'shift.serahTerima': B,
  'kasLaci.tambah': B, 'kasLaci.hapus': PP,
  'kasbon.tambah': B, 'kasbon.bayar': B, 'kasbon.utang': P, 'kasbon.hapus': PP,
  'pelanggan.kelola': B, 'pelanggan.redeem': B, 'pelanggan.hapus': PP,
  'tutupKas.simpan': B, 'tutupKas.koreksi': P,
  // Pengaturan, pengguna & data
  'pengaturan.ubah': P, 'pengaturan.ubahPrinterSuara': B, 'pengaturan.ubahSensitif': PP,
  'pengguna.kelola': PP,
  'backup.unduh': PP, 'backup.pulihkan': PP, 'data.urungkan': P, 'data.demo': PP, 'data.mulaiNol': PP,
  'pin.ganti': PP, 'meta.tutupBanner': P, 'log.catat': B,
});

/** Daftar semua aksi yang dikenal. */
export const SEMUA_AKSI = Object.keys(IZIN);

/**
 * Periksa izin.
 * @param {'pemilik'|'kasir'|null} peran
 * @param {string} aksi
 * @returns {true|false|'persetujuan'} aksi tak dikenal atau peran kosong selalu false
 */
export function can(peran, aksi) {
  const rule = IZIN[aksi];
  if (!rule || (peran !== 'pemilik' && peran !== 'kasir')) return false;
  return rule[peran];
}

/** Halaman (hash) yang boleh dibuka tiap peran. */
export const HALAMAN = {
  dashboard: 'dashboard.lihat',
  shift: 'dashboard.shift',
  kasir: 'kasir.lihat',
  hpp: 'hpp.lihat',
  pembukuan: 'pembukuan.lihat',
  riwayat: 'riwayat.lihat',
};
export const bolehHalaman = (peran, id) => !!HALAMAN[id] && can(peran, HALAMAN[id]) === true;

/** Helper izin eksplisit agar mudah dipakai di seluruh komponen UI & audit. */
export const canViewHpp = (peran) => can(peran, 'hpp.lihat') === true;
export const canViewPembukuan = (peran) => can(peran, 'pembukuan.lihat') === true;
export const canViewFullDashboard = (peran) => can(peran, 'dashboard.lihat') === true;
export const canDeleteTransaction = (peran) => can(peran, 'transaksi.void') !== false;
export const canExportBackup = (peran) => can(peran, 'backup.unduh') !== false;
export const canManageUsers = (peran) => can(peran, 'pengguna.kelola') !== false;
export const canEditPrinterSound = (peran) => can(peran, 'pengaturan.ubahPrinterSuara') === true;
