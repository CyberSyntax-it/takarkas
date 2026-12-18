// Struk WhatsApp. URL hanya dibangun dari host tetap wa.me. Modul murni.
import { formatRupiah } from './format.js';
import { formatTanggal, formatWaktu } from './format.js';
import { LABEL_CHANNEL, LABEL_METODE } from './calc.js';

/**
 * Normalisasi nomor HP Indonesia: buang spasi/tanda baca; 08 -> 628; +62/62 -> 62.
 * Valid bila hasil 10-14 digit dan diawali 62.
 * @returns {{ok:true, nomor:string} | {ok:false, pesan:string}}
 */
export function normalisasiNomor(input) {
  let n = String(input ?? '').replace(/[^\d+]/g, '');
  if (n.startsWith('+')) n = n.slice(1);
  n = n.replace(/\D/g, '');
  if (n.startsWith('0')) n = '62' + n.slice(1);
  if (!n.startsWith('62') || n.length < 10 || n.length > 14) {
    return { ok: false, pesan: 'Nomor WhatsApp belum benar. Tulis 10-14 angka, contoh 0812 3456 7890.' };
  }
  return { ok: true, nomor: n };
}

/** Susun teks struk terformat (tebal ala WhatsApp dengan *). */
export function susunPesanStruk(t, pengaturan) {
  const g = '--------------------------';
  return [
    `*${pengaturan.namaToko}*`, pengaturan.alamat || null, g,
    `No: ${t.id}`, `${formatTanggal(t.tanggal)} ${formatWaktu(t.waktu)}`,
    `Channel: ${LABEL_CHANNEL[t.channel]}${t.kodeOrder ? ` (${t.kodeOrder})` : ''}`, g,
    ...t.items.map((i) => `${i.qty}x ${i.nama}  ${formatRupiah(i.harga * i.qty)}`), g,
    t.diskon ? `Diskon: -${formatRupiah(t.diskon)}` : null,
    `*Total: ${formatRupiah(t.omzet)}*`,
    `Bayar: ${LABEL_METODE[t.metodeBayar]}`,
    t.metodeBayar === 'tunai' ? `Diterima: ${formatRupiah(t.uangDiterima)}` : null,
    t.metodeBayar === 'tunai' ? `Kembalian: ${formatRupiah(t.kembalian)}` : null,
    t.metodeBayar === 'kasbon' && t.uangDiterima > 0 ? `DP Dibayar: ${formatRupiah(t.uangDiterima)}` : null,
    t.metodeBayar === 'kasbon' ? `*Sisa Kasbon: ${formatRupiah(Math.max(0, t.omzet - (t.uangDiterima || 0)))}*` : null,
    t.status === 'void' ? `VOID: ${t.alasanVoid}` : null, g,
    pengaturan.footerStruk || null,
  ].filter((x) => x != null && x !== '').join('\n');
}

/** Link wa.me. Nomor harus sudah dinormalisasi (hanya digit); boleh kosong untuk memilih kontak. */
export function buatLinkWA(nomor, teks) {
  const n = /^\d{10,14}$/.test(nomor || '') ? nomor : '';
  return `https://wa.me/${n}?text=${encodeURIComponent(teks)}`;
}

/** Teks laporan tutup toko & rekap tutup shift lengkap untuk WhatsApp pemilik usaha. */
export function susunPesanRekap(k, pengaturan, ringkasToko = null) {
  const g = '--------------------------';
  const baris = [
    `*LAPORAN TUTUP TOKO - ${pengaturan.namaToko}*`,
    `Tanggal: ${formatTanggal(k.tanggal)}`,
    g,
  ];
  if (ringkasToko) {
    baris.push(
      `*RINGKASAN PENJUALAN*`,
      `• Total Omzet: *${formatRupiah(ringkasToko.omzet)}* (${ringkasToko.jumlahTransaksi} trx · ${ringkasToko.totalPorsi} porsi)`,
      `• Tunai: ${formatRupiah(ringkasToko.tunai)}`,
      `• QRIS / Non-Tunai: ${formatRupiah(ringkasToko.qris)}`,
      ringkasToko.online > 0 ? `• Online (Bersih): ${formatRupiah(ringkasToko.online)}` : null,
      ringkasToko.kasbon > 0 ? `• Kasbon Baru: ${formatRupiah(ringkasToko.kasbon)}` : null,
    );
    if (ringkasToko.terlaris?.length) {
      baris.push(
        `*PRODUK TERLARIS HARI INI*`,
        ...ringkasToko.terlaris.map((p, i) => `${i + 1}. ${p.nama} (${p.qty} porsi)`),
      );
    }
    baris.push(g, `*REKONSILIASI KAS LACI*`);
  }
  baris.push(
    `Modal awal laci: ${formatRupiah(k.modalAwal)}`,
    `+ Tunai offline: ${formatRupiah(k.totalTunai)} (${k.jumlahTunai} trx)`,
    k.totalKasMasuk > 0 ? `+ Kas masuk laci: ${formatRupiah(k.totalKasMasuk)} (${k.jumlahKasMasuk}x)` : null,
    k.totalBayarPiutangTunai > 0 ? `+ Pelunasan kasbon tunai: ${formatRupiah(k.totalBayarPiutangTunai)}` : null,
    `- Opex tunai: ${formatRupiah(k.totalOpexTunai)}`,
    k.totalKasKeluar > 0 ? `- Petty cash laci: ${formatRupiah(k.totalKasKeluar)} (${k.jumlahKasKeluar}x)` : null,
    k.totalBayarUtangTunai > 0 ? `- Bayar utang tunai: ${formatRupiah(k.totalBayarUtangTunai)}` : null,
    `Ekspektasi kas: ${formatRupiah(k.ekspektasi)}`,
    `Uang fisik: ${formatRupiah(k.uangFisik)}`,
    `Hasil: *${k.status}*${k.selisih ? ` (${k.selisih > 0 ? '+' : ''}${formatRupiah(k.selisih)})` : ''}`,
    k.catatan ? `Catatan: ${k.catatan}` : null,
  );
  return baris.filter(Boolean).join('\n');
}

/** Susun pesan pengingat tagihan kasbon pelanggan (sopan & jelas) untuk WhatsApp. */
export function susunPesanTagihanKasbon(kb, pengaturan) {
  const sisa = Math.max(0, (kb.total || 0) - (kb.dibayar || 0));
  const g = '--------------------------';
  return [
    `Halo Kak *${kb.namaPihak}*,`,
    `Kami dari *${pengaturan.namaToko}* ingin mengingatkan tagihan kasbon Anda:`,
    g,
    `Tanggal: ${formatTanggal(kb.tanggal)}`,
    kb.keterangan ? `Rincian: ${kb.keterangan}` : null,
    `Total: ${formatRupiah(kb.total)}`,
    kb.dibayar > 0 ? `Sudah dibayar: ${formatRupiah(kb.dibayar)}` : null,
    `*Sisa tagihan: ${formatRupiah(sisa)}*`,
    kb.jatuhTempo ? `Jatuh tempo: ${formatTanggal(kb.jatuhTempo)}` : null,
    g,
    `Terima kasih banyak atas kerja samanya. Mohon abaikan pesan ini jika sudah melunasi.`,
  ].filter(Boolean).join('\n');
}

/** Susun pesan konfirmasi utang tempo ke supplier via WhatsApp. */
export function susunPesanUtangSupplier(kb, pengaturan) {
  const sisa = Math.max(0, (kb.total || 0) - (kb.dibayar || 0));
  return [
    `Halo *${kb.namaPihak}*,`,
    `Konfirmasi dari *${pengaturan.namaToko}* mengenai pembelian tempo (${formatTanggal(kb.tanggal)}):`,
    kb.keterangan ? `Rincian: ${kb.keterangan}` : null,
    `Sisa tagihan: *${formatRupiah(sisa)}*${kb.jatuhTempo ? ` (Jatuh tempo ${formatTanggal(kb.jatuhTempo)})` : ''}`,
    `Terima kasih.`,
  ].filter(Boolean).join('\n');
}

/** Susun pesan Kartu Stamp Digital (CRM Loyalitas) untuk dikirim ke WhatsApp pelanggan. */
export function susunPesanStamp(plg, pengaturan, opsi = {}) {
  const target = Math.max(2, pengaturan.targetStamp || 10);
  const hadiah = pengaturan.hadiahStamp || 'Gratis 1 Menu Pilihan';
  const isi = Math.min(plg.stamp, target);
  const visual = '🔵'.repeat(isi) + '⚪'.repeat(Math.max(0, target - isi));
  const kurang = Math.max(0, target - plg.stamp);
  const fav = Object.entries(plg.menuFavorit || {}).sort((a, b) => b[1] - a[1])[0]?.[0];
  const g = '--------------------------';
  return [
    `Halo Kak *${plg.nama}*! 💙`,
    `Terima kasih sudah berbelanja di *${pengaturan.namaToko}*.`,
    g,
    `*KARTU STAMP DIGITAL*`,
    visual,
    `Progress: *${plg.stamp} / ${target} Stamp*${opsi.baruDitambah ? ' (+1 stamp baru!)' : ''}`,
    kurang === 0
      ? `🎉 *SELAMAT!* Stamp Anda sudah penuh dan siap ditukar: *${hadiah}*!`
      : `Kumpulkan *${kurang} stamp lagi* untuk mendapatkan *${hadiah}*!`,
    fav ? `Menu favorit Anda: ${fav}` : null,
    g,
    `Sampai jumpa lagi di *${pengaturan.namaToko}*!`,
  ].filter(Boolean).join('\n');
}
