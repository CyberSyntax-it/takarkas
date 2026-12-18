// AI di perangkat: saran harga per menu dan paket bundling dari pola belanja (association rules). Modul murni.
import { addDays } from '../tanggal.js';
import { ceilTo, formatRupiah as rp, formatPersen } from '../format.js';
import { hitungHPP, hitungMargin, hargaDariMargin, hargaOnline, tarifTertinggi, selesai } from '../calc.js';

/** Asumsi konservatif: tiap kenaikan harga 10% bisa menurunkan penjualan sampai 10%. */
export const ELASTISITAS = 1;
/** Kenaikan maksimal sekali jalan agar pelanggan tidak kaget. */
export const NAIK_MAKS = 0.2;

function volume(data, id, start, end) {
  let v = 0;
  for (const t of data.transaksi) if (selesai(t) && t.tanggal >= start && t.tanggal <= end) for (const i of t.items) if (i.produkId === id) v += i.qty;
  return v;
}

/**
 * Saran harga per menu, dengan perkiraan dampak untung per minggu (skenario optimis & hati-hati).
 * @returns {{id,nama,jenis:'naik'|'online'|'promo', hargaLama:number, hargaBaru:number, online?:number, alasan:string, dampakMinggu:{optimis:number, hati:number}|null}[]}
 */
export function saranHarga(data, today) {
  const g = data.pengaturan;
  const k = tarifTertinggi(g);
  const start = addDays(today, -27);
  const out = [];
  for (const p of data.produk) {
    const hpp = hitungHPP(p);
    const m = hitungMargin(p.hargaOffline, hpp);
    const perMinggu = volume(data, p.id, start, today) / 4;
    if (m < g.ambangMarginTipis || p.hargaOffline < hpp) {
      const target = Math.max(g.ambangMarginTipis + 5, 35);
      let baru = hargaDariMargin(hpp, target);
      const batas = ceilTo(p.hargaOffline * (1 + NAIK_MAKS), 500);
      const bertahap = baru > batas && p.hargaOffline >= hpp;
      if (bertahap) baru = batas;
      const naikPersen = (baru - p.hargaOffline) / p.hargaOffline;
      const vHati = perMinggu * Math.max(0, 1 - ELASTISITAS * naikPersen);
      out.push({
        id: p.id, nama: p.nama, jenis: 'naik', hargaLama: p.hargaOffline, hargaBaru: baru, online: hargaOnline(baru, k),
        alasan: `${p.hargaOffline < hpp ? 'Dijual di bawah modal' : `Margin ${formatPersen(m)} di bawah batas ${g.ambangMarginTipis}%`}. Harga ${rp(baru)} memberi margin ${formatPersen(hitungMargin(baru, hpp))}${bertahap ? ' (dinaikkan bertahap maks 20% agar pelanggan tidak kaget; ulangi bulan depan)' : ''}.`,
        dampakMinggu: perMinggu ? { optimis: Math.round((baru - p.hargaOffline) * perMinggu), hati: Math.round((baru - hpp) * vHati - (p.hargaOffline - hpp) * perMinggu) } : null,
      });
    } else if (p.hargaOnline < hargaOnline(p.hargaOffline, k)) {
      const baru = hargaOnline(p.hargaOffline, k);
      out.push({ id: p.id, nama: p.nama, jenis: 'online', hargaLama: p.hargaOnline, hargaBaru: baru, alasan: `Harga online belum menutup potongan aplikasi ${formatPersen(k * 100, 0)}. Di ${rp(baru)} untung online sama dengan di kasir.`, dampakMinggu: null });
    } else if (m >= 50 && perMinggu < 3 && data.produk.length >= 3) {
      out.push({ id: p.id, nama: p.nama, jenis: 'promo', hargaLama: p.hargaOffline, hargaBaru: p.hargaOffline, alasan: `Untung tebal (${formatPersen(m)}) tapi baru terjual sekitar ${(Math.round(perMinggu * 10) / 10).toLocaleString('id-ID')} porsi per minggu. Tawarkan ke pembeli, taruh di depan, atau jadikan paket.`, dampakMinggu: null });
    }
  }
  const urut = { naik: 0, online: 1, promo: 2 };
  return out.sort((a, b) => urut[a.jenis] - urut[b.jenis] || (b.dampakMinggu?.hati ?? 0) - (a.dampakMinggu?.hati ?? 0));
}

/**
 * Paket bundling dari pasangan menu yang sering dibeli bersama (support, confidence, lift).
 * Harga paket = jumlah harga - 5% (dibulatkan ke bawah Rp500), hanya bila margin paket tetap >= ambang.
 * @returns {{a:string, b:string, namaA:string, namaB:string, bersama:number, lift:number, keyakinan:number, hargaNormal:number, hargaPaket:number, untung:number, margin:number}[]}
 */
export function saranPaket(data, today, maks = 3) {
  const start = addDays(today, -29);
  const trx = data.transaksi.filter((t) => selesai(t) && t.tanggal >= start);
  const N = trx.length;
  if (N < 10) return [];
  const satu = new Map(), dua = new Map();
  for (const t of trx) {
    const ids = [...new Set(t.items.map((i) => i.produkId))].sort();
    ids.forEach((id) => satu.set(id, (satu.get(id) || 0) + 1));
    for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) { const kk = `${ids[i]}|${ids[j]}`; dua.set(kk, (dua.get(kk) || 0) + 1); }
  }
  const P = new Map(data.produk.map((p) => [p.id, p]));
  const out = [];
  for (const [kk, n] of dua) {
    const [a, b] = kk.split('|');
    if (n < 3 || !P.has(a) || !P.has(b)) continue;
    const lift = (n / N) / ((satu.get(a) / N) * (satu.get(b) / N));
    if (lift < 1) continue;
    const pa = P.get(a), pb = P.get(b);
    const normal = pa.hargaOffline + pb.hargaOffline;
    const paket = Math.floor((normal * 0.95) / 500) * 500;
    const hpp = hitungHPP(pa) + hitungHPP(pb);
    const margin = hitungMargin(paket, hpp);
    if (margin < data.pengaturan.ambangMarginTipis) continue;
    out.push({ a, b, namaA: pa.nama, namaB: pb.nama, bersama: n, lift, keyakinan: n / Math.min(satu.get(a), satu.get(b)), hargaNormal: normal, hargaPaket: paket, untung: paket - hpp, margin });
  }
  return out.sort((x, y) => y.bersama * y.lift - x.bersama * x.lift).slice(0, maks);
}
