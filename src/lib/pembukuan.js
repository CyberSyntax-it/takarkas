// Mesin Pembukuan Otomatis, Laporan Laba Rugi (P&L), Break-Even Point (BEP), dan Ringkasan Kasbon. Modul murni.
import { toInt, toMoney } from './format.js';
import { addDays, daftarTanggal } from './tanggal.js';
import { ringkasPeriode, hitungHPP, selesai, isOnline, LABEL_CHANNEL, LABEL_METODE, CHANNELS } from './calc.js';
import { hitungKas } from './kas.js';

const dalam = (k, a, b) => k >= a && k <= b;

/**
 * Bangun Buku Kas / Jurnal Otomatis untuk periode [start..end].
 * Setiap transaksi, opex, petty cash laci, dan pembayaran utang/piutang otomatis tercatat tanpa input ulang.
 */
export function buatJurnalOtomatis(data, start, end) {
  const entri = [];

  for (const t of data.transaksi || []) {
    if (!selesai(t) || !dalam(t.tanggal, start, end)) continue;
    const ringkasItem = (t.items || []).map((i) => `${i.qty}x ${i.nama}`).join(', ');
    if (t.metodeBayar === 'kasbon') {
      // Penjualan kredit: omzet tercatat sebagai piutang, uang DP tercatat lewat entri pembayaran kasbon.
      entri.push({
        id: `j-trx-${t.id}`, tanggal: t.tanggal, waktu: t.waktu, sumber: 'Penjualan Kasbon',
        akun: 'Piutang', arah: 'masuk', arusKas: false,
        nominal: toInt(t.omzet), potongan: 0, bersih: toInt(t.omzet),
        keterangan: `${t.id} · ${ringkasItem}${t.catatan ? ` (${t.catatan})` : ''}`,
        refId: t.id,
      });
    } else if (isOnline(t.channel)) {
      const bersih = toInt(t.omzet) - toInt(t.komisi);
      entri.push({
        id: `j-trx-${t.id}`, tanggal: t.tanggal, waktu: t.waktu, sumber: `Penjualan ${LABEL_CHANNEL[t.channel]}`,
        akun: 'Platform', arah: 'masuk', arusKas: true,
        nominal: toInt(t.omzet), potongan: toInt(t.komisi), bersih,
        keterangan: `${t.id}${t.kodeOrder ? ` (${t.kodeOrder})` : ''} · ${ringkasItem}`,
        refId: t.id,
      });
    } else {
      const akun = t.metodeBayar === 'qris' ? 'Rekening' : 'Kas Laci';
      entri.push({
        id: `j-trx-${t.id}`, tanggal: t.tanggal, waktu: t.waktu, sumber: `Penjualan ${LABEL_METODE[t.metodeBayar]}`,
        akun, arah: 'masuk', arusKas: true,
        nominal: toInt(t.omzet), potongan: 0, bersih: toInt(t.omzet),
        keterangan: `${t.id} · ${ringkasItem}${t.catatan ? ` (${t.catatan})` : ''}`,
        refId: t.id,
      });
    }
  }

  for (const o of data.opex || []) {
    if (!o || !dalam(o.tanggal, start, end)) continue;
    entri.push({
      id: `j-opx-${o.id}`, tanggal: o.tanggal, waktu: o.waktu || `${o.tanggal}T12:00:00.000Z`,
      sumber: `Opex · ${o.kategori || 'Lainnya'}`,
      akun: o.metode === 'nontunai' ? 'Rekening' : 'Kas Laci',
      arah: 'keluar', arusKas: true,
      nominal: toMoney(o.nominal), potongan: 0, bersih: toMoney(o.nominal),
      keterangan: o.nama, refId: o.id,
    });
  }

  for (const k of data.kasLaci || []) {
    if (!k || !dalam(k.tanggal, start, end)) continue;
    entri.push({
      id: `j-kl-${k.id}`, tanggal: k.tanggal, waktu: k.waktu || `${k.tanggal}T12:00:00.000Z`,
      sumber: k.jenis === 'masuk' ? `Kas Masuk · ${k.kategori}` : `Petty Cash · ${k.kategori}`,
      akun: 'Kas Laci', arah: k.jenis === 'masuk' ? 'masuk' : 'keluar', arusKas: true,
      nominal: toMoney(k.nominal), potongan: 0, bersih: toMoney(k.nominal),
      keterangan: k.keterangan, refId: k.id,
    });
  }

  for (const kb of data.kasbon || []) {
    if (!kb || kb.status === 'batal') continue;
    for (const p of kb.pembayaran || []) {
      if (!dalam(p.tanggal, start, end)) continue;
      const isPiutang = kb.tipe === 'piutang';
      entri.push({
        id: `j-kb-${kb.id}-${p.id}`, tanggal: p.tanggal, waktu: p.waktu || `${p.tanggal}T12:00:00.000Z`,
        sumber: isPiutang ? 'Terima Kasbon' : 'Bayar Utang Supplier',
        akun: p.metode === 'nontunai' ? 'Rekening' : 'Kas Laci',
        arah: isPiutang ? 'masuk' : 'keluar', arusKas: true,
        nominal: toMoney(p.nominal), potongan: 0, bersih: toMoney(p.nominal),
        keterangan: `${kb.namaPihak}${p.catatan ? ` · ${p.catatan}` : ''}`,
        refId: kb.id,
      });
    }
  }

  entri.sort((a, b) => a.tanggal.localeCompare(b.tanggal) || (a.waktu || '').localeCompare(b.waktu || ''));

  let saldoBerjalan = 0;
  let totalMasuk = 0, totalKeluar = 0;
  const perAkun = { 'Kas Laci': 0, Rekening: 0, Platform: 0, Piutang: 0 };

  const baris = entri.map((e) => {
    if (e.arusKas) {
      const delta = e.arah === 'masuk' ? e.bersih : -e.bersih;
      saldoBerjalan += delta;
      if (e.arah === 'masuk') totalMasuk += e.bersih; else totalKeluar += e.bersih;
      if (e.akun in perAkun) perAkun[e.akun] += delta;
    } else if (e.akun === 'Piutang') {
      perAkun.Piutang += e.bersih;
    }
    return { ...e, saldoBerjalan };
  });

  return {
    baris,
    totalMasuk,
    totalKeluar,
    arusKasBersih: totalMasuk - totalKeluar,
    perAkun,
    jumlahEntri: baris.length,
  };
}

/**
 * Laporan Laba Rugi (Income Statement / P&L) lengkap untuk periode [start..end].
 */
export function hitungLabaRugi(data, start, end) {
  const r = ringkasPeriode(data.transaksi || [], data.opex || [], start, end);
  const jumlahHari = Math.max(1, daftarTanggal(start, end).length);
  const hariKerja = Math.max(1, toInt(data.pengaturan?.hariKerjaBulan) || 30);

  // Rincian opex per kategori
  const opexPerKategori = {};
  for (const o of data.opex || []) {
    if (!o || !dalam(o.tanggal, start, end)) continue;
    const kat = o.kategori || 'Lainnya';
    opexPerKategori[kat] = (opexPerKategori[kat] || 0) + toMoney(o.nominal);
  }

  // Beban rutin bulanan aktif & pro-rata periode
  const rutinAktif = (data.bebanRutin || []).filter((b) => b && b.aktif !== false);
  const totalBebanRutinBulanan = rutinAktif.reduce((s, b) => s + toMoney(b.nominalBulanan), 0);
  const bebanRutinHarian = Math.round(totalBebanRutinBulanan / hariKerja);
  const bebanRutinProrata = Math.round((totalBebanRutinBulanan * jumlahHari) / hariKerja);

  // Penjualan bruto = omzet + diskon
  const penjualanBruto = r.omzet + r.diskon;
  const marginKotorPersen = r.omzet > 0 ? (r.labaKotor / r.omzet) * 100 : 0;
  const marginBersihPersen = r.omzet > 0 ? (r.labaBersih / r.omzet) * 100 : 0;
  const labaBersihDenganRutin = r.labaBersih - bebanRutinProrata;
  const marginBersihDenganRutin = r.omzet > 0 ? (labaBersihDenganRutin / r.omzet) * 100 : 0;

  // Estimasi PPh Final UMKM 0,5% (PP 55/2022)
  const pphFinalEstimasi = Math.round(r.omzet * 0.005);
  const proyeksiOmzetTahunan = Math.round((r.omzet / jumlahHari) * 365);

  const perChannel = CHANNELS.map((c) => ({
    channel: c,
    label: LABEL_CHANNEL[c],
    ...r.perChannel[c],
  }));

  return {
    start, end, jumlahHari,
    penjualanBruto,
    diskon: r.diskon,
    omzet: r.omzet,
    hpp: r.hpp,
    komisi: r.komisi,
    labaKotor: r.labaKotor,
    marginKotorPersen,
    opex: r.opex,
    opexPerKategori,
    labaBersih: r.labaBersih,
    marginBersihPersen,
    totalBebanRutinBulanan,
    bebanRutinHarian,
    bebanRutinProrata,
    labaBersihDenganRutin,
    marginBersihDenganRutin,
    jumlahTransaksi: r.jumlah,
    totalPorsi: r.qty,
    rataRataTransaksi: r.rataRata,
    pphFinalEstimasi,
    proyeksiOmzetTahunan,
    bebasPphOp: proyeksiOmzetTahunan <= 500_000_000,
    perChannel,
  };
}

/**
 * Hitung Break-Even Point (BEP) bulanan & harian serta progres balik modal hari ini dan 30 hari terakhir.
 */
export function hitungBEP(data, today) {
  const hariKerja = Math.max(1, toInt(data.pengaturan?.hariKerjaBulan) || 30);
  const rutinAktif = (data.bebanRutin || []).filter((b) => b && b.aktif !== false);
  const bebanTetapBulanan = rutinAktif.reduce((s, b) => s + toMoney(b.nominalBulanan), 0);

  // Gunakan data 30 hari terakhir untuk rasio margin kontribusi & laba per porsi aktual
  const awal30 = addDays(today, -(hariKerja - 1));
  const r30 = ringkasPeriode(data.transaksi || [], data.opex || [], awal30, today);
  const rHari = ringkasPeriode(data.transaksi || [], data.opex || [], today, today);

  // Biaya tetap efektif: gunakan beban rutin bulanan; jika kosong, pakai opex 30 hari agar BEP tetap bermakna
  const sumberBiayaTetap = bebanTetapBulanan > 0 ? 'bebanRutin' : r30.opex > 0 ? 'opexAktual' : 'kosong';
  const totalTetapBulanan = bebanTetapBulanan > 0 ? bebanTetapBulanan : r30.opex;
  const biayaTetapHarian = Math.round(totalTetapBulanan / hariKerja);

  // Margin kontribusi rata-rata (dari penjualan 30 hari, atau fallback rata-rata katalog)
  let rasioMarginKontribusi = 0;
  let rataLabaPerPorsi = 0;
  let sumberMargin = 'aktual';

  if (r30.omzet > 0 && r30.labaKotor > 0 && r30.qty > 0) {
    rasioMarginKontribusi = r30.labaKotor / r30.omzet;
    rataLabaPerPorsi = Math.round(r30.labaKotor / r30.qty);
  } else if ((data.produk || []).length > 0) {
    sumberMargin = 'katalog';
    const valid = data.produk.filter((p) => p.hargaOffline > hitungHPP(p));
    if (valid.length > 0) {
      const sumHarga = valid.reduce((s, p) => s + toInt(p.hargaOffline), 0);
      const sumLaba = valid.reduce((s, p) => s + (toInt(p.hargaOffline) - hitungHPP(p)), 0);
      rasioMarginKontribusi = sumHarga > 0 ? sumLaba / sumHarga : 0;
      rataLabaPerPorsi = Math.round(sumLaba / valid.length);
    }
  }

  const bisaHitung = totalTetapBulanan > 0 && rasioMarginKontribusi > 0 && rataLabaPerPorsi > 0;
  const bepOmzetBulanan = bisaHitung ? Math.ceil(totalTetapBulanan / rasioMarginKontribusi) : 0;
  const bepOmzetHarian = bisaHitung ? Math.ceil(biayaTetapHarian / rasioMarginKontribusi) : 0;
  const bepPorsiBulanan = bisaHitung ? Math.ceil(totalTetapBulanan / rataLabaPerPorsi) : 0;
  const bepPorsiHarian = bisaHitung ? Math.ceil(biayaTetapHarian / rataLabaPerPorsi) : 0;

  const progresHariPersen = bepOmzetHarian > 0 ? Math.min(999, (rHari.omzet / bepOmzetHarian) * 100) : 0;
  const kurangOmzetHari = Math.max(0, bepOmzetHarian - rHari.omzet);
  const surplusOmzetHari = Math.max(0, rHari.omzet - bepOmzetHarian);
  const kurangPorsiHari = Math.max(0, bepPorsiHarian - rHari.qty);
  const tercapaiHari = bisaHitung && rHari.omzet >= bepOmzetHarian;

  const progresBulanPersen = bepOmzetBulanan > 0 ? Math.min(999, (r30.omzet / bepOmzetBulanan) * 100) : 0;
  const tercapaiBulan = bisaHitung && r30.omzet >= bepOmzetBulanan;

  return {
    bisaHitung,
    sumberBiayaTetap,
    sumberMargin,
    hariKerja,
    bebanTetapBulanan,
    totalTetapBulanan,
    biayaTetapHarian,
    rasioMarginKontribusi,
    rataLabaPerPorsi,
    bepOmzetBulanan,
    bepOmzetHarian,
    bepPorsiBulanan,
    bepPorsiHarian,
    omzetHariIni: rHari.omzet,
    porsiHariIni: rHari.qty,
    progresHariPersen,
    kurangOmzetHari,
    surplusOmzetHari,
    kurangPorsiHari,
    tercapaiHari,
    omzetPeriodeBulan: r30.omzet,
    porsiPeriodeBulan: r30.qty,
    progresBulanPersen,
    tercapaiBulan,
  };
}

/**
 * Ringkasan Buku Kasbon (Piutang Pelanggan & Utang Supplier) termasuk status jatuh tempo.
 */
export function ringkasKasbon(kasbon = [], today) {
  const aktif = (kasbon || []).filter((k) => k && k.status !== 'batal');
  const h3 = addDays(today, 3);
  const r = {
    totalPiutang: 0, sisaPiutang: 0, jumlahPiutangAktif: 0,
    totalUtang: 0, sisaUtang: 0, jumlahUtangAktif: 0,
    terlambat: [], jatuhTempoSegera: [],
  };
  for (const k of aktif) {
    const sisa = Math.max(0, toMoney(k.total) - toMoney(k.dibayar));
    if (k.tipe === 'piutang') {
      r.totalPiutang += toMoney(k.total);
      if (sisa > 0 && k.status !== 'lunas') { r.sisaPiutang += sisa; r.jumlahPiutangAktif++; }
    } else {
      r.totalUtang += toMoney(k.total);
      if (sisa > 0 && k.status !== 'lunas') { r.sisaUtang += sisa; r.jumlahUtangAktif++; }
    }
    if (sisa > 0 && k.status !== 'lunas' && k.jatuhTempo) {
      if (k.jatuhTempo < today) r.terlambat.push({ ...k, sisa });
      else if (k.jatuhTempo <= h3) r.jatuhTempoSegera.push({ ...k, sisa });
    }
  }
  r.terlambat.sort((a, b) => a.jatuhTempo.localeCompare(b.jatuhTempo));
  r.jatuhTempoSegera.sort((a, b) => a.jatuhTempo.localeCompare(b.jatuhTempo));
  return r;
}

/**
 * Posisi Keuangan Ringkas UMKM (Snapshot Aset Kas/Piutang vs Kewajiban Utang).
 */
export function posisiKeuanganRingkas(data, today) {
  const shiftHari = (data.shiftKas || []).find((s) => s.tanggal === today && s.status === 'buka');
  const modal = shiftHari ? shiftHari.modalAwal : (data.pengaturan?.modalAwalLaci || 0);
  const kasHari = hitungKas({
    tanggal: today, modalAwal: modal, uangFisik: 0,
    transaksi: data.transaksi || [], opex: data.opex || [],
    kasLaci: data.kasLaci || [], kasbon: data.kasbon || [],
  });
  const kb = ringkasKasbon(data.kasbon || [], today);
  const semuaJurnal = buatJurnalOtomatis(data, '2000-01-01', today);
  return {
    kasLaciHariIni: kasHari.ekspektasi,
    saldoRekeningTercatat: semuaJurnal.perAkun.Rekening,
    saldoPlatformTercatat: semuaJurnal.perAkun.Platform,
    piutangPelanggan: kb.sisaPiutang,
    utangSupplier: kb.sisaUtang,
    posisiBersih: kasHari.ekspektasi + semuaJurnal.perAkun.Rekening + semuaJurnal.perAkun.Platform + kb.sisaPiutang - kb.sisaUtang,
  };
}

/**
 * Kantong Dana Otomatis: memisahkan saldo/omzet ke 4 pos (Modal Putar, Operasional, Profit, Dana Darurat).
 * Menjamin jumlah seluruh kantong sama persis dengan nominal dasar (tidak selisih pembulatan).
 */
export function hitungKantongDana(nominalDasar, aturan = { modalPutar: 60, operasional: 20, profit: 15, darurat: 5 }) {
  const dasar = Math.max(0, toInt(nominalDasar));
  const pos = [
    { key: 'modalPutar', label: 'Modal Putar (Belanja Bahan)', persen: toInt(aturan?.modalPutar ?? 60), warna: '#0369A1' },
    { key: 'operasional', label: 'Operasional (Sewa, Listrik, Gaji)', persen: toInt(aturan?.operasional ?? 20), warna: '#0284C7' },
    { key: 'profit', label: 'Profit / Laba Pemilik', persen: toInt(aturan?.profit ?? 15), warna: '#0EA5E9' },
    { key: 'darurat', label: 'Dana Darurat & Cadangan', persen: toInt(aturan?.darurat ?? 5), warna: '#38BDF8' },
  ];
  let terpakai = 0;
  const hasil = pos.map((p, idx) => {
    const nominal = idx === pos.length - 1 ? Math.max(0, dasar - terpakai) : Math.round((dasar * p.persen) / 100);
    terpakai += nominal;
    return { ...p, nominal };
  });
  return { dasar, kantong: hasil, totalPersen: pos.reduce((s, p) => s + p.persen, 0) };
}

/**
 * Estimasi Pajak UMKM (PPh Final 0,5% PP 55/2022) untuk bulan berjalan (YYYY-MM-01..today) dan akumulasi tahun berjalan.
 */
export function hitungPajakBulanan(data, today) {
  const awalBulan = `${today.slice(0, 7)}-01`;
  const awalTahun = `${today.slice(0, 4)}-01-01`;
  const rBulan = ringkasPeriode(data.transaksi || [], data.opex || [], awalBulan, today);
  const rTahun = ringkasPeriode(data.transaksi || [], data.opex || [], awalTahun, today);
  const pphBulan = Math.round(rBulan.omzet * 0.005);
  const batasBebas = 500_000_000;
  const kenaPajakTahun = Math.max(0, rTahun.omzet - batasBebas);
  const persenBatas = Math.min(100, (rTahun.omzet / batasBebas) * 100);
  return {
    awalBulan, today,
    omzetBulan: rBulan.omzet,
    pphBulan,
    omzetTahun: rTahun.omzet,
    batasBebas,
    kenaPajakTahun,
    persenBatas,
    bebasPajakOp: rTahun.omzet <= batasBebas,
  };
}

/**
 * Ringkasan Tutup Toko Harian lengkap untuk Laporan WA Otomatis ke Pemilik (Omzet, Tunai vs QRIS/Online/Kasbon, Produk Terlaris).
 */
export function ringkasTutupToko(data, tanggal) {
  const hari = (data.transaksi || []).filter((t) => selesai(t) && t.tanggal === tanggal);
  const r = ringkasPeriode(data.transaksi || [], data.opex || [], tanggal, tanggal);
  let tunai = 0, qris = 0, online = 0, kasbon = 0;
  const petaProduk = new Map();
  for (const t of hari) {
    if (t.metodeBayar === 'tunai') tunai += toInt(t.omzet);
    else if (t.metodeBayar === 'qris') qris += toInt(t.omzet);
    else if (t.metodeBayar === 'kasbon') kasbon += toInt(t.omzet);
    else if (isOnline(t.channel)) online += toInt(t.omzet) - toInt(t.komisi);
    for (const it of t.items || []) {
      petaProduk.set(it.nama, (petaProduk.get(it.nama) || 0) + toInt(it.qty));
    }
  }
  const terlaris = [...petaProduk.entries()]
    .map(([nama, qty]) => ({ nama, qty }))
    .sort((a, b) => b.qty - a.qty)
    .slice(0, 3);
  return {
    tanggal,
    omzet: r.omzet,
    labaBersih: r.labaBersih,
    jumlahTransaksi: r.jumlah,
    totalPorsi: r.qty,
    tunai, qris, online, kasbon,
    opex: r.opex,
    terlaris,
  };
}
