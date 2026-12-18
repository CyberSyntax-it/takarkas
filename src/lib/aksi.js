// Reducer murni: SEMUA perubahan data lewat sini, dan setiap aksi diperiksa can() (bagian 5A.4).
// Aksi terlarang ditolak walau dipanggil langsung dari kode. Aksi sensitif butuh ctx.disetujui (PIN Pemilik).
import { can } from './security/roles.js';
import { bersihkanTeks, BATAS, nominalAman, qtyAman, angkaBulat } from './security/sanitize.js';
import { hitungHPP, hitungTransaksi, nilaiDiskon, tarifKomisi, isOnline, CHANNELS, PLATFORM, LABEL_CHANNEL, KATEGORI_OPEX, KATEGORI_BEBAN_RUTIN } from './calc.js';
import { hitungKas } from './kas.js';
import { nextTrxId } from './ids.js';
import { formatRupiah as rp } from './format.js';
import { isDateKey } from './tanggal.js';
import { KERANJANG_KOSONG, dataKosong } from './model.js';
import { ID_PRODUK_DEMO } from './seed.js';

/** Aksi ditolak (tidak berizin atau data tidak valid). */
export class AksiDitolak extends Error {
  constructor(pesan, kode = 'DITOLAK') { super(pesan); this.name = 'AksiDitolak'; this.kode = kode; }
}
/** Aksi butuh persetujuan PIN Pemilik. */
export class PerluPersetujuan extends Error {
  constructor(judul) { super(judul); this.name = 'PerluPersetujuan'; this.kode = 'PERLU_PERSETUJUAN'; }
}

/** Pastikan izin; lempar bila ditolak / perlu persetujuan. */
function wajib(ctx, aksi, judul) {
  const izin = can(ctx.peran, aksi);
  if (izin === true) return;
  if (izin === 'persetujuan') { if (ctx.disetujui === true) return; throw new PerluPersetujuan(judul || aksi); }
  throw new AksiDitolak('Aksi ini hanya untuk Pemilik.', 'TIDAK_BERIZIN');
}
const tolak = (p) => { throw new AksiDitolak(p, 'TIDAK_VALID'); };

/** Susun item transaksi dari katalog SAAT INI (harga dari keranjang tidak dipercaya). */
function itemDariKatalog(data, items, channel) {
  if (!Array.isArray(items) || !items.length) tolak('Keranjang masih kosong. Ketuk produk dulu.');
  return items.map((i) => {
    const p = data.produk.find((x) => x.id === i.produkId);
    if (!p) tolak(`Produk "${bersihkanTeks(i.nama, 60)}" sudah tidak ada di katalog. Hapus dari keranjang.`);
    const qty = qtyAman(i.qty) ?? tolak('Jumlah item harus 1 sampai 999.');
    return { produkId: p.id, nama: p.nama, qty, harga: isOnline(channel) ? p.hargaOnline : p.hargaOffline, hpp: hitungHPP(p) };
  });
}

/** Kurangi/kembalikan stok produk yang melacak stok (stok != null). */
function sesuaikanStok(produk, items, arah) {
  const delta = new Map();
  for (const it of items || []) delta.set(it.produkId, (delta.get(it.produkId) || 0) + (Number(it.qty) || 0) * arah);
  return produk.map((p) => {
    if (p.stok == null || !delta.has(p.id)) return p;
    return { ...p, stok: Math.max(0, p.stok + delta.get(p.id)) };
  });
}

/**
 * Terapkan satu aksi.
 * @param {object} data state saat ini (tidak diubah)
 * @param {{type:string, [k:string]:any}} aksi
 * @param {{peran:'pemilik'|'kasir', disetujui?:boolean, sekarang?:Date, today:string}} ctx
 * @returns {{data:object, log:{aksi:string, detail:string}[], hasil?:any}}
 * @throws {AksiDitolak|PerluPersetujuan}
 */
export function terapkanAksi(data, aksi, ctx) {
  const now = ctx.sekarang || new Date();
  const today = ctx.today;
  const g = data.pengaturan;
  const namaAktor = bersihkanTeks(ctx.namaAkun || (ctx.peran === 'kasir' ? 'Kasir' : 'Owner'), BATAS.orang);
  const log = [];
  const L = (a, d = '') => log.push({ aksi: a, detail: d ? `[${namaAktor}] ${d}` : `[${namaAktor}]` });
  const setuju = ctx.disetujui && ctx.peran === 'kasir' ? ' (disetujui Owner)' : '';

  switch (aksi.type) {
    /* ---------- Keranjang ---------- */
    case 'keranjang.set': {
      wajib(ctx, 'keranjang.set');
      const k = aksi.keranjang || KERANJANG_KOSONG;
      const channel = CHANNELS.includes(k.channel) ? k.channel : 'offline';
      const items = (k.items || []).slice(0, 100).map((i) => ({ produkId: String(i.produkId).slice(0, 40), nama: bersihkanTeks(i.nama, BATAS.nama), qty: qtyAman(i.qty) ?? 1, harga: nominalAman(i.harga), hpp: nominalAman(i.hpp) }));
      const diskon = { tipe: k.diskon?.tipe === 'persen' ? 'persen' : 'rp', nilai: k.diskon?.tipe === 'persen' ? Math.min(100, nominalAman(k.diskon?.nilai)) : nominalAman(k.diskon?.nilai) };
      return { data: { ...data, keranjang: { items, channel, diskon, catatan: bersihkanTeks(k.catatan, BATAS.catatan), kodeOrder: bersihkanTeks(k.kodeOrder, BATAS.kodeOrder) } }, log };
    }

    /* ---------- Open Bill (Pesanan Ditahan per Meja / Pelanggan) ---------- */
    case 'pesananTahan.simpan': {
      wajib(ctx, 'pesananTahan.kelola');
      const k = data.keranjang;
      if (!k.items?.length) tolak('Keranjang kosong, tidak ada yang disimpan.');
      const list = data.pesananTahan || [];
      const meja = bersihkanTeks(aksi.meja || '', 30);
      const namaPelanggan = bersihkanTeks(aksi.namaPelanggan || k.catatan || '', BATAS.orang);
      const lama = aksi.id ? list.find((x) => x.id === aksi.id) : (meja ? list.find((x) => x.meja && x.meja.toLowerCase() === meja.toLowerCase()) : null);
      if (!lama && list.length >= 20) tolak('Maksimal 20 Open Bill aktif. Selesaikan salah satu dulu.');
      const label = bersihkanTeks(aksi.label || [meja, namaPelanggan].filter(Boolean).join(' · ') || `Meja #${list.length + 1}`, BATAS.nama);

      let keranjangBill = { ...k, items: k.items.map((i) => ({ ...i })) };
      if (lama && aksi.gabung) {
        const peta = new Map((lama.keranjang?.items || []).map((i) => [i.produkId, { ...i }]));
        for (const it of k.items) {
          const ada = peta.get(it.produkId);
          if (ada) peta.set(it.produkId, { ...ada, qty: Math.min(999, ada.qty + it.qty) });
          else peta.set(it.produkId, { ...it });
        }
        keranjangBill = { ...lama.keranjang, items: [...peta.values()] };
      }

      const rec = {
        id: lama ? lama.id : String(aksi.id || `bill-${now.getTime()}`).slice(0, 60),
        label, meja, namaPelanggan, waktu: lama ? lama.waktu : now.toISOString(),
        keranjang: keranjangBill,
      };
      const nextList = lama ? list.map((x) => (x.id === lama.id ? rec : x)) : [...list, rec];
      return { data: { ...data, pesananTahan: nextList, keranjang: { ...KERANJANG_KOSONG, items: [], diskon: { tipe: 'rp', nilai: 0 } } }, log, hasil: rec };
    }
    case 'pesananTahan.muat': {
      wajib(ctx, 'pesananTahan.kelola');
      const list = data.pesananTahan || [];
      const pt = list.find((x) => x.id === aksi.id) || tolak('Open Bill tidak ditemukan.');
      return { data: { ...data, keranjang: pt.keranjang, pesananTahan: list.filter((x) => x.id !== pt.id) }, log, hasil: pt };
    }
    case 'pesananTahan.hapus': {
      wajib(ctx, 'pesananTahan.kelola');
      const list = data.pesananTahan || [];
      return { data: { ...data, pesananTahan: list.filter((x) => x.id !== aksi.id) }, log };
    }

    /* ---------- Transaksi (mendukung Split Bill & CRM Stamp otomatis) ---------- */
    case 'transaksi.buat': {
      wajib(ctx, 'transaksi.buat');
      const k = data.keranjang;
      const openBill = aksi.openBillId ? (data.pesananTahan || []).find((x) => x.id === aksi.openBillId) : null;
      const sumberK = openBill ? openBill.keranjang : k;
      const channel = CHANNELS.includes(sumberK.channel) ? sumberK.channel : 'offline';
      const isSplit = Array.isArray(aksi.itemsOverride) && aksi.itemsOverride.length > 0;
      const rawItems = isSplit ? aksi.itemsOverride : sumberK.items;
      const items = itemDariKatalog(data, rawItems, channel);
      const subtotal = items.reduce((s, i) => s + i.harga * i.qty, 0);
      const diskon = isOnline(channel) ? 0 : isSplit ? nilaiDiskon(subtotal, aksi.diskonOverride || { tipe: 'rp', nilai: 0 }) : nilaiDiskon(subtotal, sumberK.diskon);
      if (diskon > 0 && subtotal > 0 && (diskon / subtotal) * 100 > g.batasDiskonKasir + 1e-9) wajib(ctx, 'transaksi.diskonLebih', `Diskon ${rp(diskon)} melebihi batas kasir ${g.batasDiskonKasir}%`);
      const metodeBayar = isOnline(channel) ? 'platform' : aksi.metodeBayar === 'qris' ? 'qris' : aksi.metodeBayar === 'kasbon' ? 'kasbon' : 'tunai';
      const komisiRate = tarifKomisi(channel, g);
      const h = hitungTransaksi({ items, diskon, komisiRate });

      let uang = 0;
      let kasbonBaru = null;
      const trxId = nextTrxId(data.transaksi, today);

      if (metodeBayar === 'tunai') {
        uang = nominalAman(aksi.uangDiterima);
        if (uang < h.omzet) tolak(`Uang yang diterima masih kurang ${rp(h.omzet - uang)}.`);
      } else if (metodeBayar === 'kasbon') {
        wajib(ctx, 'kasbon.tambah');
        const info = aksi.kasbon || {};
        const namaPihak = bersihkanTeks(info.namaPihak || sumberK.catatan, BATAS.orang) || tolak('Isi nama pelanggan untuk transaksi kasbon.');
        const dp = Math.min(h.omzet, nominalAman(info.dp));
        if (dp >= h.omzet) tolak('DP sudah penuh. Pilih metode Tunai atau QRIS untuk transaksi lunas.');
        const metodeDp = info.metodeDp === 'nontunai' ? 'nontunai' : 'tunai';
        const jatuhTempo = info.jatuhTempo && isDateKey(info.jatuhTempo) ? info.jatuhTempo : '';
        const noWa = String(info.noWa || '').replace(/[^\d+]/g, '').slice(0, 20);
        uang = metodeDp === 'tunai' ? dp : 0;
        const pembayaran = dp > 0 ? [{ id: `pay-${now.getTime()}`, tanggal: today, waktu: now.toISOString(), nominal: dp, metode: metodeDp, catatan: 'Uang muka (DP) kasir', oleh: ctx.peran }] : [];
        kasbonBaru = {
          id: String(info.id || `kb-${now.getTime()}`).slice(0, 60),
          tipe: 'piutang', tanggal: today, jatuhTempo, namaPihak, noWa,
          keterangan: items.map((i) => `${i.qty}x ${i.nama}`).join(', ').slice(0, BATAS.catatan),
          total: h.omzet, dibayar: dp, status: dp > 0 ? 'sebagian' : 'belum',
          transaksiId: trxId, pembayaran, oleh: ctx.peran,
        };
        L('Kasbon pelanggan', `${namaPihak} ${rp(h.omzet)}${dp > 0 ? ` (DP ${rp(dp)})` : ''} · ${trxId}`);
      }

      // CRM Ringan & Stamp Digital otomatis bila nomor HP pelanggan dicatat
      let pelangganList = data.pelanggan || [];
      let pelangganTerkait = null;
      const pInfo = aksi.pelanggan || null;
      const rawNo = String(pInfo?.noWa || (metodeBayar === 'kasbon' ? aksi.kasbon?.noWa : '') || '').replace(/[^\d+]/g, '');
      const cleanNo = rawNo.startsWith('+') ? rawNo.slice(1) : rawNo;
      const normNo = cleanNo.startsWith('0') ? `62${cleanNo.slice(1)}` : cleanNo;
      if (normNo.length >= 9) {
        const ada = pelangganList.find((x) => {
          const xn = String(x.noWa || '').replace(/\D/g, '');
          const xNorm = xn.startsWith('0') ? `62${xn.slice(1)}` : xn;
          return xNorm === normNo;
        });
        const namaPlg = bersihkanTeks(pInfo?.nama || (metodeBayar === 'kasbon' ? aksi.kasbon?.namaPihak : '') || ada?.nama || `Pelanggan ${normNo.slice(-4)}`, BATAS.orang);
        const fav = { ...(ada?.menuFavorit || {}) };
        for (const it of items) fav[it.nama] = (fav[it.nama] || 0) + it.qty;
        pelangganTerkait = ada
          ? { ...ada, nama: namaPlg || ada.nama, jumlahTransaksi: ada.jumlahTransaksi + 1, totalBelanja: ada.totalBelanja + h.omzet, stamp: ada.stamp + 1, menuFavorit: fav, terakhirBeli: today }
          : { id: `plg-${now.getTime()}`, nama: namaPlg, noWa: normNo, jumlahTransaksi: 1, totalBelanja: h.omzet, stamp: 1, totalRedeem: 0, menuFavorit: fav, terakhirBeli: today, dibuat: now.toISOString() };
        pelangganList = ada ? pelangganList.map((x) => (x.id === ada.id ? pelangganTerkait : x)) : [...pelangganList, pelangganTerkait];
      }

      const mejaTag = bersihkanTeks(aksi.meja || openBill?.meja || '', 30);
      const catatanBase = [mejaTag ? `[${mejaTag}]` : '', isSplit ? 'Split Bill' : '', sumberK.catatan].filter(Boolean).join(' · ');
      const catatanTrx = metodeBayar === 'kasbon' && kasbonBaru
        ? bersihkanTeks(catatanBase ? `${kasbonBaru.namaPihak} · ${catatanBase}` : `Kasbon: ${kasbonBaru.namaPihak}`, BATAS.catatan)
        : bersihkanTeks(catatanBase, BATAS.catatan);

      const t = {
        id: trxId, tanggal: today, waktu: now.toISOString(), channel, metodeBayar, items,
        diskon: h.diskon, omzet: h.omzet, hpp: h.hpp, komisiRate, komisi: h.komisi, laba: h.laba,
        uangDiterima: uang, kembalian: metodeBayar === 'tunai' ? uang - h.omzet : 0,
        catatan: catatanTrx, kodeOrder: isOnline(channel) ? bersihkanTeks(sumberK.kodeOrder, BATAS.kodeOrder) : '',
        status: 'selesai', alasanVoid: '', oleh: ctx.peran, olehNama: namaAktor,
        ...(kasbonBaru ? { kasbonId: kasbonBaru.id } : {}),
        ...(pelangganTerkait ? { pelangganId: pelangganTerkait.id } : {}),
        ...(mejaTag ? { meja: mejaTag } : {}),
      };
      if (diskon > 0 && setuju) L('Persetujuan diskon', `${t.id}: diskon ${rp(diskon)}${setuju}`);

      // Hitung sisa item setelah Split Bill (baik dari keranjang aktif maupun Open Bill)
      const kurangiItems = (asal, dibayar) => {
        const bayarMap = new Map();
        for (const it of dibayar) bayarMap.set(it.produkId, (bayarMap.get(it.produkId) || 0) + it.qty);
        return asal.map((it) => {
          const kur = bayarMap.get(it.produkId) || 0;
          return kur ? { ...it, qty: it.qty - kur } : it;
        }).filter((it) => it.qty > 0);
      };

      let nextKeranjang = data.keranjang;
      let nextOpenBills = data.pesananTahan || [];
      if (openBill) {
        const sisaBill = isSplit ? kurangiItems(openBill.keranjang.items, items) : [];
        nextOpenBills = sisaBill.length
          ? nextOpenBills.map((x) => (x.id === openBill.id ? { ...x, keranjang: { ...x.keranjang, items: sisaBill } } : x))
          : nextOpenBills.filter((x) => x.id !== openBill.id);
      } else if (isSplit) {
        const sisaK = kurangiItems(k.items, items);
        nextKeranjang = sisaK.length ? { ...k, items: sisaK } : { ...KERANJANG_KOSONG, items: [], diskon: { tipe: 'rp', nilai: 0 } };
      } else {
        nextKeranjang = { ...KERANJANG_KOSONG, items: [], diskon: { tipe: 'rp', nilai: 0 } };
      }

      const produkBaru = sesuaikanStok(data.produk, items, -1);
      const kasbonList = kasbonBaru ? [...(data.kasbon || []), kasbonBaru] : (data.kasbon || []);
      return {
        data: { ...data, produk: produkBaru, transaksi: [...data.transaksi, t], kasbon: kasbonList, pelanggan: pelangganList, pesananTahan: nextOpenBills, keranjang: nextKeranjang },
        log,
        hasil: t,
      };
    }
    case 'transaksi.void': {
      const t = data.transaksi.find((x) => x.id === aksi.id) || tolak('Transaksi tidak ditemukan.');
      if (t.status === 'void') tolak('Transaksi ini sudah di-void.');
      const alasan = bersihkanTeks(aksi.alasan, BATAS.alasan) || tolak('Tulis alasan singkat void.');
      if (ctx.peran === 'kasir' && t.tanggal !== today) throw new AksiDitolak('Kasir hanya bisa memproses transaksi hari ini.', 'TIDAK_BERIZIN');
      wajib(ctx, 'transaksi.void', `Void transaksi ${t.id}`);
      L('Void transaksi', `${t.id} ${rp(t.omzet)}: ${alasan}${setuju}`);
      const produkBaru = sesuaikanStok(data.produk, t.items, 1);
      const kasbonBaru = (data.kasbon || []).map((kb) => (kb.transaksiId === t.id ? { ...kb, status: 'batal' } : kb));
      return { data: { ...data, produk: produkBaru, kasbon: kasbonBaru, transaksi: data.transaksi.map((x) => (x.id === t.id ? { ...x, status: 'void', alasanVoid: alasan } : x)) }, log };
    }

    /* ---------- Pesanan online ---------- */
    case 'pesanan.simulasi': {
      wajib(ctx, 'pesanan.simulasi');
      if (!data.produk.length) tolak('Tambah produk dulu di Kalkulator HPP.');
      const channel = PLATFORM.includes(aksi.channel) ? aksi.channel : 'gofood';
      const items = itemDariKatalog(data, aksi.items, channel);
      const ps = { id: String(aksi.id).slice(0, 60), kodeOrder: bersihkanTeks(aksi.kodeOrder, BATAS.kodeOrder), channel, namaPemesan: bersihkanTeks(aksi.namaPemesan, BATAS.orang), namaDriver: bersihkanTeks(aksi.namaDriver, BATAS.orang), items, waktuMasuk: now.toISOString(), status: 'menunggu', alasanTolak: '', transaksiId: '' };

      // Auto Terima Orderan Online bila aktif untuk channel ini dan stok semua item mencukupi
      const chAktif = !g.autoTerimaChannel || g.autoTerimaChannel[channel] !== false;
      if (g.autoTerimaOnline && chAktif && can(ctx.peran, 'pesanan.terima') === true) {
        const stokCukup = items.every((it) => {
          const prod = data.produk.find((p) => p.id === it.produkId);
          return !prod || prod.stok == null || prod.stok >= it.qty;
        });
        if (stokCukup) {
          const komisiRate = tarifKomisi(channel, g);
          const h = hitungTransaksi({ items, diskon: 0, komisiRate });
          const t = {
            id: nextTrxId(data.transaksi, today), tanggal: today, waktu: now.toISOString(), channel, metodeBayar: 'platform', items,
            diskon: 0, omzet: h.omzet, hpp: h.hpp, komisiRate, komisi: h.komisi, laba: h.laba, uangDiterima: 0, kembalian: 0,
            catatan: ps.namaPemesan ? `Pemesan: ${ps.namaPemesan} (Auto-terima)` : 'Auto-terima online',
            kodeOrder: ps.kodeOrder, status: 'selesai', alasanVoid: '', oleh: ctx.peran, olehNama: namaAktor,
          };
          const psDiterima = { ...ps, status: 'diterima', otomatis: true, transaksiId: t.id };
          const produkBaru = sesuaikanStok(data.produk, items, -1);
          L('Auto-terima pesanan online', `${LABEL_CHANNEL[channel]} ${ps.kodeOrder} -> ${t.id} (${rp(h.omzet)})`);
          return {
            data: { ...data, produk: produkBaru, transaksi: [...data.transaksi, t], pesanan: [...data.pesanan, psDiterima] },
            log,
            hasil: { ...psDiterima, transaksi: t, otomatisDiterima: true },
          };
        }
        L('Auto-terima ditunda (stok)', `${LABEL_CHANNEL[channel]} ${ps.kodeOrder}: stok tidak cukup, masuk antrean manual`);
        return { data: { ...data, pesanan: [...data.pesanan, ps] }, log, hasil: { ...ps, stokKurang: true } };
      }
      return { data: { ...data, pesanan: [...data.pesanan, ps] }, log, hasil: ps };
    }
    case 'pesanan.terima': {
      wajib(ctx, 'pesanan.terima');
      const ps = data.pesanan.find((x) => x.id === aksi.id && x.status === 'menunggu') || tolak('Pesanan tidak ditemukan atau sudah diproses.');
      const komisiRate = tarifKomisi(ps.channel, g);
      const h = hitungTransaksi({ items: ps.items, diskon: 0, komisiRate });
      const t = { id: nextTrxId(data.transaksi, today), tanggal: today, waktu: now.toISOString(), channel: ps.channel, metodeBayar: 'platform', items: ps.items,
        diskon: 0, omzet: h.omzet, hpp: h.hpp, komisiRate, komisi: h.komisi, laba: h.laba, uangDiterima: 0, kembalian: 0,
        catatan: ps.namaPemesan ? `Pemesan: ${ps.namaPemesan}` : '', kodeOrder: ps.kodeOrder, status: 'selesai', alasanVoid: '', oleh: ctx.peran, olehNama: namaAktor };
      const produkBaru = sesuaikanStok(data.produk, ps.items, -1);
      return { data: { ...data, produk: produkBaru, transaksi: [...data.transaksi, t], pesanan: data.pesanan.map((x) => (x.id === ps.id ? { ...x, status: 'diterima', transaksiId: t.id } : x)) }, log, hasil: t };
    }
    case 'pesanan.terimaSemua': {
      wajib(ctx, 'pesanan.terima');
      const antrean = data.pesanan.filter((x) => x.status === 'menunggu');
      if (!antrean.length) tolak('Tidak ada pesanan menunggu.');
      let produkCur = data.produk;
      let trxCur = [...data.transaksi];
      const diterimaMap = new Map();
      let dilewatiStok = 0;
      for (const ps of antrean) {
        const chAktif = !aksi.hanyaChannelAktif || !g.autoTerimaChannel || g.autoTerimaChannel[ps.channel] !== false;
        if (!chAktif) continue;
        const stokCukup = ps.items.every((it) => {
          const prod = produkCur.find((p) => p.id === it.produkId);
          return !prod || prod.stok == null || prod.stok >= it.qty;
        });
        if (!stokCukup) { dilewatiStok++; continue; }
        const komisiRate = tarifKomisi(ps.channel, g);
        const h = hitungTransaksi({ items: ps.items, diskon: 0, komisiRate });
        const t = {
          id: nextTrxId(trxCur, today), tanggal: today, waktu: now.toISOString(), channel: ps.channel, metodeBayar: 'platform', items: ps.items,
          diskon: 0, omzet: h.omzet, hpp: h.hpp, komisiRate, komisi: h.komisi, laba: h.laba, uangDiterima: 0, kembalian: 0,
          catatan: ps.namaPemesan ? `Pemesan: ${ps.namaPemesan} (Auto-terima)` : 'Auto-terima online',
          kodeOrder: ps.kodeOrder, status: 'selesai', alasanVoid: '', oleh: ctx.peran, olehNama: namaAktor,
        };
        trxCur.push(t);
        produkCur = sesuaikanStok(produkCur, ps.items, -1);
        diterimaMap.set(ps.id, t);
      }
      if (!diterimaMap.size) tolak('Semua pesanan menunggu terkendala stok atau channel tidak aktif.');
      const pesananBaru = data.pesanan.map((x) => (diterimaMap.has(x.id) ? { ...x, status: 'diterima', otomatis: true, transaksiId: diterimaMap.get(x.id).id } : x));
      L('Terima massal pesanan online', `${diterimaMap.size} pesanan diterima otomatis${dilewatiStok ? `, ${dilewatiStok} ditunda karena stok` : ''}`);
      return { data: { ...data, produk: produkCur, transaksi: trxCur, pesanan: pesananBaru }, log, hasil: { jumlah: diterimaMap.size, dilewatiStok } };
    }
    case 'pesanan.tolak': {
      wajib(ctx, 'pesanan.tolak');
      const ps = data.pesanan.find((x) => x.id === aksi.id && x.status === 'menunggu') || tolak('Pesanan tidak ditemukan atau sudah diproses.');
      const alasan = bersihkanTeks(aksi.alasan, BATAS.alasan) || tolak('Pilih alasan penolakan.');
      L('Pesanan ditolak', `${LABEL_CHANNEL[ps.channel]} ${ps.kodeOrder}: ${alasan}`);
      return { data: { ...data, pesanan: data.pesanan.map((x) => (x.id === ps.id ? { ...x, status: 'ditolak', alasanTolak: alasan } : x)) }, log };
    }

    /* ---------- Produk ---------- */
    case 'produk.simpan': {
      const p = aksi.produk || {};
      const lama = p.id ? data.produk.find((x) => x.id === p.id) : null;
      wajib(ctx, lama ? 'produk.ubah' : 'produk.tambah');
      const nama = bersihkanTeks(p.nama, BATAS.nama) || tolak('Nama produk wajib diisi.');
      const bahan = (p.bahan || []).slice(0, 50).map((b, i) => ({ id: String(b.id || `b${i}`).slice(0, 40), nama: bersihkanTeks(b.nama, BATAS.bahan), biaya: nominalAman(b.biaya), ...(b.beli ? { beli: { harga: nominalAman(b.beli.harga), isi: Math.max(0, Number(b.beli.isi) || 0), pakai: Math.max(0, Number(b.beli.pakai) || 0), satuan: bersihkanTeks(b.beli.satuan, 10) } } : {}) }))
        .filter((b) => b.nama || b.biaya);
      if (!bahan.some((b) => b.biaya > 0)) tolak('Isi minimal 1 bahan dengan biaya lebih dari Rp 0.');
      const hargaOffline = nominalAman(p.hargaOffline), hargaOnline = nominalAman(p.hargaOnline);
      if (hargaOffline <= 0) tolak('Harga jual offline harus lebih dari Rp 0.');
      if (hargaOnline < hargaOffline) tolak('Harga online tidak boleh lebih rendah dari harga offline, karena pasti merugikan setelah potongan aplikasi.');
      const stok = p.stok == null || p.stok === '' ? null : angkaBulat(p.stok, 0, 999999) ?? tolak('Stok harus berupa angka 0 atau lebih.');
      const stokMin = p.stokMin == null || p.stokMin === '' ? 5 : angkaBulat(p.stokMin, 0, 99999) ?? 5;
      const barcode = bersihkanTeks(p.barcode || '', 40);
      const baru = { id: lama ? lama.id : String(p.idBaru || `p${now.getTime()}`).slice(0, 40), nama, kategori: bersihkanTeks(p.kategori, BATAS.kategori) || 'Lainnya', barcode, bahan, biayaTambahan: nominalAman(p.biayaTambahan), hargaOffline, hargaOnline, stok, stokMin };
      if (!lama && data.produk.some((x) => x.id === baru.id)) tolak('ID produk ganda.');
      if (lama && (lama.hargaOffline !== hargaOffline || lama.hargaOnline !== hargaOnline)) {
        wajib(ctx, 'produk.ubahHarga', `Ubah harga ${lama.nama}`);
        L('Harga produk diubah', `${nama}: offline ${rp(lama.hargaOffline)} -> ${rp(hargaOffline)}, online ${rp(lama.hargaOnline)} -> ${rp(hargaOnline)}`);
      } else L(lama ? 'Produk diubah' : 'Produk ditambah', `${nama} (${rp(hargaOffline)} / ${rp(hargaOnline)})`);
      const meta = data.meta.demo ? { ...data.meta, demo: false } : data.meta;
      return { data: { ...data, meta, produk: lama ? data.produk.map((x) => (x.id === lama.id ? baru : x)) : [...data.produk, baru] }, log, hasil: baru };
    }
    case 'produk.hapus': {
      const p = data.produk.find((x) => x.id === aksi.id) || tolak('Produk tidak ditemukan.');
      wajib(ctx, 'produk.hapus', `Hapus ${p.nama}`);
      L('Produk dihapus', p.nama);
      const keranjang = { ...data.keranjang, items: data.keranjang.items.filter((i) => i.produkId !== p.id) };
      return { data: { ...data, meta: { ...data.meta, demo: false }, keranjang, produk: data.produk.filter((x) => x.id !== p.id) }, log };
    }

    /* ---------- Opex ---------- */
    case 'opex.tambah': {
      wajib(ctx, 'opex.tambah');
      const o = aksi.opex || {};
      const tanggal = isDateKey(o.tanggal) ? o.tanggal : tolak('Pilih tanggal yang valid.');
      if (tanggal > today) tolak('Tanggal tidak boleh di masa depan.');
      if (tanggal !== today) wajib(ctx, 'opex.tambahTanggalLain');
      const nama = bersihkanTeks(o.nama, BATAS.nama) || tolak('Isi nama pengeluaran.');
      const nominal = nominalAman(o.nominal);
      if (nominal <= 0) tolak('Nominal harus lebih dari Rp 0.');
      const kategori = KATEGORI_OPEX.includes(o.kategori) ? o.kategori : 'Lainnya';
      const rec = { id: String(o.id || `x${now.getTime()}`).slice(0, 60), tanggal, nama, kategori, nominal, metode: o.metode === 'nontunai' ? 'nontunai' : 'tunai', waktu: now.toISOString() };
      if (data.opex.some((x) => x.id === rec.id)) tolak('Pengeluaran ini sudah tercatat.');
      L(aksi.urungkan ? 'Hapus pengeluaran diurungkan' : 'Pengeluaran dicatat', `${nama} ${rp(nominal)} (${rec.metode === 'tunai' ? 'tunai' : 'non-tunai'})`);
      return { data: { ...data, opex: [...data.opex, rec] }, log, hasil: rec };
    }
    case 'opex.hapus': {
      const o = data.opex.find((x) => x.id === aksi.id) || tolak('Pengeluaran tidak ditemukan.');
      wajib(ctx, 'opex.hapus', `Hapus ${o.nama}`);
      L('Pengeluaran dihapus', `${o.nama} ${rp(o.nominal)} (${o.tanggal})`);
      return { data: { ...data, opex: data.opex.filter((x) => x.id !== o.id) }, log, hasil: o };
    }

    /* ---------- Beban Rutin Bulanan (Fixed Opex untuk Laba Rugi & BEP) ---------- */
    case 'bebanRutin.simpan': {
      wajib(ctx, 'bebanRutin.kelola');
      const b = aksi.beban || {};
      const list = data.bebanRutin || [];
      const lama = b.id ? list.find((x) => x.id === b.id) : null;
      const nama = bersihkanTeks(b.nama, BATAS.nama) || tolak('Isi nama beban rutin (mis. Sewa tempat).');
      const nominalBulanan = nominalAman(b.nominalBulanan);
      if (nominalBulanan <= 0) tolak('Nominal bulanan harus lebih dari Rp 0.');
      const kategori = KATEGORI_BEBAN_RUTIN.includes(b.kategori) ? b.kategori : 'Lainnya';
      const tanggalJatuhTempo = angkaBulat(b.tanggalJatuhTempo ?? 1, 1, 31) ?? 1;
      const rec = { id: lama ? lama.id : String(b.idBaru || `br-${now.getTime()}`).slice(0, 60), nama, kategori, nominalBulanan, tanggalJatuhTempo, aktif: b.aktif !== false };
      L(lama ? 'Beban rutin diubah' : 'Beban rutin ditambah', `${nama} ${rp(nominalBulanan)}/bln`);
      return { data: { ...data, bebanRutin: lama ? list.map((x) => (x.id === lama.id ? rec : x)) : [...list, rec] }, log, hasil: rec };
    }
    case 'bebanRutin.hapus': {
      const list = data.bebanRutin || [];
      const b = list.find((x) => x.id === aksi.id) || tolak('Beban rutin tidak ditemukan.');
      wajib(ctx, 'bebanRutin.hapus', `Hapus beban rutin ${b.nama}`);
      L('Beban rutin dihapus', `${b.nama} ${rp(b.nominalBulanan)}/bln`);
      return { data: { ...data, bebanRutin: list.filter((x) => x.id !== b.id) }, log, hasil: b };
    }

    /* ---------- Buka Shift Kasir, Serah Terima (Ganti Shift) & Arus Kas Laci ---------- */
    case 'shift.buka': {
      wajib(ctx, 'shift.buka');
      const tanggal = isDateKey(aksi.tanggal || today) ? (aksi.tanggal || today) : tolak('Tanggal tidak valid.');
      if (ctx.peran === 'kasir' && tanggal !== today) throw new AksiDitolak('Kasir hanya bisa membuka shift hari ini.', 'TIDAK_BERIZIN');
      const modalAwal = nominalAman(aksi.modalAwal);
      const list = data.shiftKas || [];
      const rec = {
        id: String(aksi.id || `sh-${tanggal}-${now.getTime()}`).slice(0, 60),
        tanggal, waktuBuka: now.toISOString(), waktuTutup: '', modalAwal, uangDiserahkan: null, status: 'buka',
        olehBuka: ctx.peran, namaKasir: namaAktor, penerimaShift: '',
        catatanBuka: bersihkanTeks(aksi.catatanBuka, BATAS.catatan),
      };
      L('Buka shift kasir', `${tanggal}: modal awal laci ${rp(modalAwal)}`);
      const shiftBaru = [...list.filter((s) => !(s.tanggal === tanggal && s.status === 'buka')), rec];
      return { data: { ...data, shiftKas: shiftBaru, pengaturan: { ...g, modalAwalLaci: modalAwal } }, log, hasil: rec };
    }
    case 'shift.serahTerima': {
      wajib(ctx, 'shift.serahTerima');
      const uangDiserahkan = nominalAman(aksi.uangDiserahkan);
      const penerimaNama = bersihkanTeks(aksi.penerimaNama || 'Kasir Berikutnya', BATAS.orang);
      const penerimaPeran = aksi.penerimaPeran === 'pemilik' ? 'pemilik' : 'kasir';
      const catatan = bersihkanTeks(aksi.catatan, BATAS.catatan);
      const list = data.shiftKas || [];
      const tutupLama = list.map((s) => (s.tanggal === today && s.status === 'buka'
        ? { ...s, status: 'tutup', waktuTutup: now.toISOString(), uangDiserahkan, penerimaShift: penerimaNama, catatanBuka: catatan ? `${s.catatanBuka ? `${s.catatanBuka} · ` : ''}Serah terima: ${catatan}` : s.catatanBuka }
        : s));
      const shiftBaruRec = {
        id: String(aksi.id || `sh-${today}-${now.getTime()}`).slice(0, 60),
        tanggal: today, waktuBuka: now.toISOString(), waktuTutup: '', modalAwal: uangDiserahkan, uangDiserahkan: null,
        status: 'buka', olehBuka: penerimaPeran, namaKasir: penerimaNama, penerimaShift: '',
        catatanBuka: catatan || `Serah terima dari ${namaAktor}`,
      };
      L('Serah terima ganti shift', `${namaAktor} -> ${penerimaNama}: uang laci ${rp(uangDiserahkan)}${catatan ? ` (${catatan})` : ''}`);
      return {
        data: { ...data, shiftKas: [...tutupLama, shiftBaruRec], pengaturan: { ...g, modalAwalLaci: uangDiserahkan } },
        log,
        hasil: shiftBaruRec,
      };
    }
    case 'kasLaci.tambah': {
      wajib(ctx, 'kasLaci.tambah');
      const k = aksi.kas || {};
      const tanggal = isDateKey(k.tanggal || today) ? (k.tanggal || today) : tolak('Tanggal tidak valid.');
      if (tanggal > today) tolak('Tanggal tidak boleh di masa depan.');
      if (ctx.peran === 'kasir' && tanggal !== today) throw new AksiDitolak('Kasir hanya bisa mencatat kas laci hari ini.', 'TIDAK_BERIZIN');
      const jenis = k.jenis === 'masuk' ? 'masuk' : 'keluar';
      const keterangan = bersihkanTeks(k.keterangan, BATAS.catatan) || tolak('Isi keterangan kas laci.');
      const nominal = nominalAman(k.nominal);
      if (nominal <= 0) tolak('Nominal harus lebih dari Rp 0.');
      const rec = {
        id: String(k.id || `kl-${now.getTime()}`).slice(0, 60),
        tanggal, waktu: now.toISOString(), jenis,
        kategori: bersihkanTeks(k.kategori, BATAS.kategori) || (jenis === 'masuk' ? 'Tambah Kembalian' : 'Keperluan Laci Lain'),
        keterangan, nominal, oleh: ctx.peran,
      };
      L(jenis === 'masuk' ? 'Kas masuk laci' : 'Kas keluar laci', `${keterangan} ${rp(nominal)}`);
      return { data: { ...data, kasLaci: [...(data.kasLaci || []), rec] }, log, hasil: rec };
    }
    case 'kasLaci.hapus': {
      const list = data.kasLaci || [];
      const k = list.find((x) => x.id === aksi.id) || tolak('Catatan kas laci tidak ditemukan.');
      wajib(ctx, 'kasLaci.hapus', `Hapus kas laci ${k.keterangan}`);
      L('Kas laci dihapus', `${k.jenis} ${k.keterangan} ${rp(k.nominal)}`);
      return { data: { ...data, kasLaci: list.filter((x) => x.id !== k.id) }, log, hasil: k };
    }

    /* ---------- Buku Kasbon (Piutang Pelanggan & Utang Supplier) ---------- */
    case 'kasbon.tambah': {
      const kb = aksi.kasbon || {};
      const tipe = kb.tipe === 'utang' ? 'utang' : 'piutang';
      wajib(ctx, tipe === 'utang' ? 'kasbon.utang' : 'kasbon.tambah');
      const tanggal = isDateKey(kb.tanggal || today) ? (kb.tanggal || today) : tolak('Tanggal tidak valid.');
      if (tanggal > today) tolak('Tanggal tidak boleh di masa depan.');
      const jatuhTempo = kb.jatuhTempo ? (isDateKey(kb.jatuhTempo) ? kb.jatuhTempo : tolak('Tanggal jatuh tempo tidak valid.')) : '';
      const namaPihak = bersihkanTeks(kb.namaPihak, BATAS.orang) || tolak(tipe === 'utang' ? 'Isi nama supplier.' : 'Isi nama pelanggan.');
      const noWa = String(kb.noWa || '').replace(/[^\d+]/g, '').slice(0, 20);
      const keterangan = bersihkanTeks(kb.keterangan, BATAS.catatan) || tolak('Isi keterangan transaksi / barang.');
      const total = nominalAman(kb.total);
      if (total <= 0) tolak('Total nominal harus lebih dari Rp 0.');
      const dp = Math.min(total, nominalAman(kb.dp));
      const metodeDp = kb.metodeDp === 'nontunai' ? 'nontunai' : 'tunai';
      const pembayaran = dp > 0 ? [{ id: `pay-${now.getTime()}`, tanggal, waktu: now.toISOString(), nominal: dp, metode: metodeDp, catatan: 'Uang muka (DP)', oleh: ctx.peran }] : [];
      const rec = {
        id: String(kb.id || `kb-${now.getTime()}`).slice(0, 60),
        tipe, tanggal, jatuhTempo, namaPihak, noWa, keterangan, total, dibayar: dp,
        status: dp >= total ? 'lunas' : dp > 0 ? 'sebagian' : 'belum',
        transaksiId: bersihkanTeks(kb.transaksiId || '', 40), pembayaran, oleh: ctx.peran,
      };
      L(tipe === 'utang' ? 'Utang supplier dicatat' : 'Piutang kasbon dicatat', `${namaPihak} ${rp(total)}${jatuhTempo ? ` (JT ${jatuhTempo})` : ''}`);
      return { data: { ...data, kasbon: [...(data.kasbon || []), rec] }, log, hasil: rec };
    }
    case 'kasbon.bayar': {
      const list = data.kasbon || [];
      const kb = list.find((x) => x.id === aksi.id) || tolak('Catatan kasbon tidak ditemukan.');
      if (kb.status === 'lunas' || kb.status === 'batal') tolak('Catatan ini sudah lunas atau dibatalkan.');
      wajib(ctx, kb.tipe === 'utang' ? 'kasbon.utang' : 'kasbon.bayar');
      const sisa = kb.total - kb.dibayar;
      const nominal = nominalAman(aksi.nominal);
      if (nominal <= 0) tolak('Nominal pembayaran harus lebih dari Rp 0.');
      if (nominal > sisa) tolak(`Pembayaran melebihi sisa tagihan (${rp(sisa)}).`);
      const metode = aksi.metode === 'nontunai' ? 'nontunai' : 'tunai';
      const tanggal = isDateKey(aksi.tanggal || today) ? (aksi.tanggal || today) : today;
      const pay = { id: `pay-${now.getTime()}`, tanggal, waktu: now.toISOString(), nominal, metode, catatan: bersihkanTeks(aksi.catatan, BATAS.catatan), oleh: ctx.peran };
      const dibayar = kb.dibayar + nominal;
      const status = dibayar >= kb.total ? 'lunas' : 'sebagian';
      const baru = { ...kb, dibayar, status, pembayaran: [...(kb.pembayaran || []), pay] };
      L(kb.tipe === 'utang' ? 'Bayar utang supplier' : 'Terima bayar kasbon', `${kb.namaPihak} ${rp(nominal)} (${metode === 'tunai' ? 'tunai' : 'non-tunai'}) · ${status === 'lunas' ? 'LUNAS' : `sisa ${rp(kb.total - dibayar)}`}`);
      return { data: { ...data, kasbon: list.map((x) => (x.id === kb.id ? baru : x)) }, log, hasil: baru };
    }
    case 'kasbon.hapus': {
      const list = data.kasbon || [];
      const kb = list.find((x) => x.id === aksi.id) || tolak('Catatan kasbon tidak ditemukan.');
      wajib(ctx, 'kasbon.hapus', `Hapus ${kb.tipe} ${kb.namaPihak}`);
      L('Kasbon dihapus', `${kb.tipe} ${kb.namaPihak} ${rp(kb.total)}`);
      return { data: { ...data, kasbon: list.filter((x) => x.id !== kb.id) }, log, hasil: kb };
    }

    /* ---------- CRM Ringan & Kartu Stamp Digital ---------- */
    case 'pelanggan.simpan': {
      wajib(ctx, 'pelanggan.kelola');
      const p = aksi.pelanggan || {};
      const list = data.pelanggan || [];
      const lama = p.id ? list.find((x) => x.id === p.id) : null;
      const nama = bersihkanTeks(p.nama, BATAS.orang) || tolak('Nama pelanggan wajib diisi.');
      const rawNo = String(p.noWa || '').replace(/[^\d+]/g, '').slice(0, 20);
      const cleanNo = rawNo.startsWith('+') ? rawNo.slice(1) : rawNo;
      const noWa = cleanNo.startsWith('0') ? `62${cleanNo.slice(1)}` : cleanNo;
      if (noWa.length < 9) tolak('Isi nomor WhatsApp pelanggan yang valid (min. 9 digit).');
      if (!lama && list.some((x) => x.noWa === noWa)) tolak('Nomor WhatsApp ini sudah terdaftar di daftar pelanggan.');
      const stamp = p.stamp == null ? (lama?.stamp ?? 0) : (angkaBulat(p.stamp, 0, 9999) ?? 0);
      const rec = lama
        ? { ...lama, nama, noWa, stamp }
        : { id: String(p.idBaru || `plg-${now.getTime()}`).slice(0, 60), nama, noWa, jumlahTransaksi: 0, totalBelanja: 0, stamp, totalRedeem: 0, menuFavorit: {}, terakhirBeli: '', dibuat: now.toISOString() };
      L(lama ? 'Data pelanggan diubah' : 'Pelanggan baru dicatat', `${nama} (${noWa})`);
      return { data: { ...data, pelanggan: lama ? list.map((x) => (x.id === lama.id ? rec : x)) : [...list, rec] }, log, hasil: rec };
    }
    case 'pelanggan.redeem': {
      wajib(ctx, 'pelanggan.redeem');
      const list = data.pelanggan || [];
      const plg = list.find((x) => x.id === aksi.id) || tolak('Pelanggan tidak ditemukan.');
      const target = Math.max(2, g.targetStamp || 10);
      if (plg.stamp < target) tolak(`Stamp ${plg.nama} baru ${plg.stamp}/${target}. Belum cukup untuk ditukar.`);
      const baru = { ...plg, stamp: plg.stamp - target, totalRedeem: (plg.totalRedeem || 0) + 1 };
      L('Tukar hadiah stamp', `${plg.nama}: tukar ${target} stamp (${g.hadiahStamp || 'Gratis 1 Menu'})`);
      return { data: { ...data, pelanggan: list.map((x) => (x.id === plg.id ? baru : x)) }, log, hasil: baru };
    }
    case 'pelanggan.hapus': {
      const list = data.pelanggan || [];
      const plg = list.find((x) => x.id === aksi.id) || tolak('Pelanggan tidak ditemukan.');
      wajib(ctx, 'pelanggan.hapus', `Hapus pelanggan ${plg.nama}`);
      L('Pelanggan dihapus', `${plg.nama} (${plg.noWa})`);
      return { data: { ...data, pelanggan: list.filter((x) => x.id !== plg.id) }, log, hasil: plg };
    }

    /* ---------- Tutup kasir ---------- */
    case 'tutupKas.simpan': {
      wajib(ctx, 'tutupKas.simpan');
      const tanggal = isDateKey(aksi.tanggal) ? aksi.tanggal : tolak('Pilih tanggal yang valid.');
      if (tanggal > today) tolak('Tanggal tidak boleh di masa depan.');
      const ada = data.tutupKas.find((x) => x.tanggal === tanggal);
      if (ctx.peran === 'kasir') {
        if (tanggal !== today) throw new AksiDitolak('Kasir hanya bisa menutup kasir hari ini.', 'TIDAK_BERIZIN');
        if (ada) throw new AksiDitolak('Kasir hari ini sudah ditutup dan hasilnya terkunci. Koreksi hanya oleh Pemilik.', 'TERKUNCI');
      } else if (ada) wajib(ctx, 'tutupKas.koreksi');
      const kas = hitungKas({ tanggal, modalAwal: aksi.modalAwal, uangFisik: aksi.uangFisik, transaksi: data.transaksi, opex: data.opex, kasLaci: data.kasLaci, kasbon: data.kasbon });
      const rec = { tanggal, modalAwal: kas.modalAwal, uangFisik: kas.uangFisik, ekspektasi: kas.ekspektasi, selisih: kas.selisih, status: kas.status, waktu: now.toISOString(), catatan: bersihkanTeks(aksi.catatan, BATAS.catatan), oleh: ctx.peran, terkunci: true };
      const shiftBaru = (data.shiftKas || []).map((s) => (s.tanggal === tanggal && s.status === 'buka' ? { ...s, status: 'tutup', waktuTutup: now.toISOString() } : s));
      L(ada ? 'Koreksi tutup kasir' : 'Tutup kasir', `${tanggal}: ${kas.status} ${kas.selisih ? rp(kas.selisih) : ''}${ada ? ` (sebelumnya ${ada.status} ${rp(ada.selisih)})` : ''}`);
      return { data: { ...data, shiftKas: shiftBaru, tutupKas: [...data.tutupKas.filter((x) => x.tanggal !== tanggal), rec] }, log, hasil: { ...kas, catatan: rec.catatan } };
    }

    /* ---------- Pengaturan ---------- */
    case 'pengaturan.ubah': {
      const p = aksi.patch || {};
      const kunciPatch = Object.keys(p);
      const hanyaKasirBoleh = kunciPatch.length > 0 && kunciPatch.every((k) => ['suaraAktif', 'getarAktif', 'printerLebar', 'printerMode', 'printerAutoPotong', 'autoTerimaOnline', 'autoTerimaChannel'].includes(k));
      wajib(ctx, hanyaKasirBoleh ? 'pengaturan.ubahPrinterSuara' : 'pengaturan.ubah');
      const baru = { ...g };
      if ('namaToko' in p) baru.namaToko = bersihkanTeks(p.namaToko, BATAS.namaToko) || tolak('Nama toko tidak boleh kosong.');
      if ('alamat' in p) baru.alamat = bersihkanTeks(p.alamat, BATAS.alamat);
      if ('noWaToko' in p) baru.noWaToko = String(p.noWaToko || '').replace(/[^\d+]/g, '').slice(0, 20);
      if ('footerStruk' in p) baru.footerStruk = bersihkanTeks(p.footerStruk, BATAS.footer);
      if ('suaraAktif' in p) baru.suaraAktif = !!p.suaraAktif;
      if ('getarAktif' in p) baru.getarAktif = !!p.getarAktif;
      if ('autoKunciMenit' in p) baru.autoKunciMenit = angkaBulat(p.autoKunciMenit, 1, 30) ?? tolak('Kunci otomatis 1-30 menit.');
      if ('modalAwalLaci' in p) baru.modalAwalLaci = nominalAman(p.modalAwalLaci);
      if ('hariKerjaBulan' in p) baru.hariKerjaBulan = angkaBulat(p.hariKerjaBulan, 1, 31) ?? tolak('Hari kerja per bulan 1-31 hari.');
      if ('printerLebar' in p) baru.printerLebar = p.printerLebar === 80 ? 80 : 58;
      if ('printerMode' in p) baru.printerMode = p.printerMode === 'rawbt' ? 'rawbt' : 'bluetooth';
      if ('printerAutoPotong' in p) baru.printerAutoPotong = !!p.printerAutoPotong;
      if ('autoTerimaOnline' in p) baru.autoTerimaOnline = !!p.autoTerimaOnline;
      if ('autoTerimaChannel' in p && p.autoTerimaChannel && typeof p.autoTerimaChannel === 'object') {
        baru.autoTerimaChannel = Object.fromEntries(PLATFORM.map((k) => [k, p.autoTerimaChannel[k] !== false]));
      }
      if ('targetStamp' in p) baru.targetStamp = angkaBulat(p.targetStamp, 2, 50) ?? tolak('Target stamp harus antara 2–50.');
      if ('hadiahStamp' in p) baru.hadiahStamp = bersihkanTeks(p.hadiahStamp, 80) || 'Gratis 1 Menu Pilihan';
      if ('kantongDana' in p && p.kantongDana) {
        const kd = {
          modalPutar: angkaBulat(p.kantongDana.modalPutar, 0, 100) ?? tolak('Persentase modal putar 0–100%.'),
          operasional: angkaBulat(p.kantongDana.operasional, 0, 100) ?? tolak('Persentase operasional 0–100%.'),
          profit: angkaBulat(p.kantongDana.profit, 0, 100) ?? tolak('Persentase profit 0–100%.'),
          darurat: angkaBulat(p.kantongDana.darurat, 0, 100) ?? tolak('Persentase dana darurat 0–100%.'),
        };
        const sum = kd.modalPutar + kd.operasional + kd.profit + kd.darurat;
        if (sum !== 100) tolak(`Total persentase Kantong Dana harus 100% (saat ini ${sum}%).`);
        baru.kantongDana = kd;
      }
      const sensitif = [];
      if ('komisi' in p) {
        const kom = Object.fromEntries(PLATFORM.map((k) => [k, angkaBulat(p.komisi?.[k], 0, 90) ?? tolak('Potongan aplikasi 0-90%.')]));
        if (JSON.stringify(kom) !== JSON.stringify(g.komisi)) { baru.komisi = kom; sensitif.push(`komisi ${PLATFORM.map((k) => `${LABEL_CHANNEL[k]} ${kom[k]}%`).join(', ')}`); }
      }
      if ('ambangMarginTipis' in p) {
        const v = angkaBulat(p.ambangMarginTipis, 1, 90) ?? tolak('Batas margin tipis 1-90%.');
        if (v !== g.ambangMarginTipis) { baru.ambangMarginTipis = v; sensitif.push(`ambang margin ${v}%`); }
      }
      if ('batasDiskonKasir' in p) {
        const v = angkaBulat(p.batasDiskonKasir, 0, 100) ?? tolak('Batas diskon kasir 0-100%.');
        if (v !== g.batasDiskonKasir) { baru.batasDiskonKasir = v; sensitif.push(`batas diskon kasir ${v}%`); }
      }
      if (sensitif.length) wajib(ctx, 'pengaturan.ubahSensitif', 'Ubah potongan aplikasi / batas');
      if (aksi.catat !== false) L('Pengaturan diubah', sensitif.join('; ') || Object.keys(p).join(', '));
      return { data: { ...data, pengaturan: baru }, log };
    }
    case 'meta.tutupBanner': {
      wajib(ctx, 'meta.tutupBanner');
      return { data: { ...data, meta: { ...data.meta, bannerTutup: true } }, log };
    }

    /* ---------- Data ---------- */
    case 'data.pulihkan': {
      wajib(ctx, 'backup.pulihkan', 'Pulihkan dari backup');
      const d = aksi.data || tolak('Data backup kosong.');
      L('Data dipulihkan dari backup', `${d.produk.length} produk, ${d.transaksi.length} transaksi${setuju}`);
      return { data: { ...d, keranjang: { ...KERANJANG_KOSONG, items: [] }, log: data.log }, log };
    }
    case 'data.urungkan': {
      wajib(ctx, 'data.urungkan');
      const d = aksi.snapshot || tolak('Tidak ada yang bisa diurungkan.');
      L('Pemulihan diurungkan', '');
      return { data: { ...d, log: data.log }, log };
    }
    case 'data.demo': {
      wajib(ctx, 'data.demo', 'Reset ke data demo');
      const d = aksi.demo || tolak('Data demo tidak tersedia.');
      L('Reset ke data demo', '');
      return { data: { ...d, pengaturan: { ...d.pengaturan, autoKunciMenit: g.autoKunciMenit }, log: data.log }, log };
    }
    case 'data.mulaiNol': {
      wajib(ctx, 'data.mulaiNol', 'Mulai dari nol');
      const kosong = dataKosong(g.namaToko);
      L('Mulai dari nol', 'Semua produk, transaksi, pesanan, pengeluaran, kasbon, dan rekap dihapus');
      return { data: { ...kosong, pengaturan: { ...g, modalAwalLaci: 0 }, produk: aksi.simpanProdukSendiri ? data.produk.filter((p) => !ID_PRODUK_DEMO.includes(p.id)) : [], log: data.log }, log };
    }
    case 'log.catat': {
      wajib(ctx, 'log.catat');
      L(bersihkanTeks(aksi.aksi, 60), bersihkanTeks(aksi.detail, 200));
      return { data, log };
    }
    default:
      throw new AksiDitolak('Aksi tidak dikenal.', 'TIDAK_DIKENAL');
  }
}
