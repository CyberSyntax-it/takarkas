// Klasifikasi Menu Engineering (aturan 70% Kasavana-Smith). Modul murni.
import { toInt } from './format.js';
import { hitungHPP, hitungMargin, selesai } from './calc.js';

/** Label & saran aksi tiap kategori (bagian 4 Modul C). */
export const KUADRAN = {
  bintang: { label: 'Menu Bintang', saran: 'Pertahankan kualitas dan jadikan menu andalan.' },
  jebakan: { label: 'Menu Jebakan', saran: 'Laku keras tapi untungnya tipis. Pertimbangkan naikkan harga jual atau evaluasi biaya bahan.' },
  potensial: { label: 'Menu Potensial', saran: 'Untung besar tapi kurang laku. Cocok dijadikan paket bundling atau promo kasir.' },
  evaluasi: { label: 'Perlu Dievaluasi', saran: 'Kurang laku dan untungnya tipis. Pertimbangkan ganti resep, harga, atau tarik dari menu.' },
};

/**
 * Klasifikasikan semua produk aktif pada periode [start..end].
 * Penjualan tinggi: volume >= 70% x (total volume / jumlah produk). Margin tipis: margin offline < ambang.
 * Produk dengan volume 0 tetap diklasifikasikan. Bila total volume 0 -> kosong: true.
 * @returns {{totalVolume:number, batasVolume:number, kosong:boolean, hasil:{id:string,nama:string,kategori:string,volume:number,margin:number,hpp:number,untungPorsi:number,kuadran:string}[]}}
 */
export function klasifikasiMenu(produk = [], transaksi = [], start, end, ambangMargin = 30) {
  const vol = new Map(produk.map((p) => [p.id, 0]));
  let totalVolume = 0;
  for (const t of transaksi) {
    if (!selesai(t) || t.tanggal < start || t.tanggal > end) continue;
    for (const it of t.items || []) {
      const q = Math.max(0, toInt(it.qty));
      if (!vol.has(it.produkId)) continue; // produk yang sudah dihapus tidak ikut dihitung
      totalVolume += q;
      vol.set(it.produkId, vol.get(it.produkId) + q);
    }
  }
  const batasVolume = produk.length ? 0.7 * (totalVolume / produk.length) : 0;
  const hasil = produk.map((p) => {
    const hpp = hitungHPP(p);
    const margin = hitungMargin(p.hargaOffline, hpp);
    const volume = vol.get(p.id) || 0;
    const tinggi = totalVolume > 0 && volume >= batasVolume;
    const tipis = margin < ambangMargin;
    return { id: p.id, nama: p.nama, kategori: p.kategori, volume, margin, hpp, untungPorsi: toInt(p.hargaOffline) - hpp,
      kuadran: tinggi ? (tipis ? 'jebakan' : 'bintang') : (tipis ? 'evaluasi' : 'potensial') };
  });
  return { totalVolume, batasVolume, hasil, kosong: totalVolume === 0 };
}
