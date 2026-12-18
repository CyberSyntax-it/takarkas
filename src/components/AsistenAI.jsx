import { useEffect, useMemo, useRef, useState } from 'react';
import { Sparkles, SendHorizontal, TrendingUp, Lightbulb, ShieldAlert, MessageSquareText, CircleAlert, TriangleAlert, Info, ShoppingBasket, Package, CircleCheck, Cpu } from 'lucide-react';
import { useApp } from '../state/store.jsx';
import { Modal, Segmen, Kosong, cx, Ubin } from './ui.jsx';
import { formatRupiah as rp, formatPersen, formatAngka } from '../lib/format.js';
import { labelRentang } from '../lib/tanggal.js';
import { jawab } from '../lib/ai/chat.js';
import { prediksiPenjualan, saranBelanja } from '../lib/ai/prediksi.js';
import { saranHarga, saranPaket } from '../lib/ai/saran.js';
import { deteksiKejanggalan } from '../lib/ai/anomali.js';

/**
 * Asisten AI TakarKas (khusus Pemilik). Semua analisis berjalan di perangkat: statistik & aturan,
 * tanpa internet dan tanpa mengirim data. Riwayat chat hanya di memori (hilang saat terkunci).
 */
export default function AsistenAI({ onClose, buka, setFokusProduk, today, tabAwal = 'tanya' }) {
  const [tab, setTab] = useState(tabAwal);
  const ke = (a) => { onClose(); if (a.produkId) { setFokusProduk(a.produkId); buka('hpp'); } else buka(a.ke); };
  return (
    <Modal open onClose={onClose} title={<span className="inline-flex items-center gap-2"><Sparkles size={20} className="text-brand-700" aria-hidden="true" />Asisten AI</span>} subtitle="Berjalan di perangkat · tanpa internet · data tidak dikirim ke mana pun" size="xl" full>
      <Segmen label="Fitur AI" value={tab} onChange={setTab} className="w-full mb-4 overflow-x-auto no-scrollbar"
        opsi={[{ value: 'tanya', label: 'Tanya' }, { value: 'prediksi', label: 'Prediksi' }, { value: 'saran', label: 'Saran' }, { value: 'janggal', label: 'Janggal' }]} />
      {tab === 'tanya' && <Tanya today={today} ke={ke} />}
      {tab === 'prediksi' && <Prediksi today={today} />}
      {tab === 'saran' && <Saran today={today} ke={ke} />}
      {tab === 'janggal' && <Janggal today={today} ke={ke} />}
      <p className="mt-6 text-xs text-muted flex items-start gap-1.5"><Cpu size={14} className="shrink-0 mt-px" aria-hidden="true" />AI ini memakai statistik dan aturan (bukan model bahasa online), jadi jalan tanpa sinyal. Angka prediksi adalah perkiraan, bukan kepastian.</p>
    </Modal>
  );
}

/* ---------------- Chat ---------------- */
function Gelembung({ m, ke, kirim }) {
  if (m.dari === 'anda') return <li className="flex justify-end"><p className="max-w-[85%] rounded-2xl rounded-br-md bg-ink text-white px-4 py-2.5 text-[15px] break-words">{m.teks}</p></li>;
  return (
    <li className="flex gap-2.5">
      <span className="grid place-items-center size-8 shrink-0 rounded-full bg-brand-50 text-brand-700" aria-hidden="true"><Sparkles size={16} /></span>
      <div className="max-w-[88%] min-w-0">
        <div className="rounded-2xl rounded-tl-md bg-soft border border-line px-4 py-3 text-[15px] leading-relaxed space-y-1">
          {m.baris.map((b, i) => (b.startsWith('• ') || /^\d+\. /.test(b)
            ? <p key={i} className="pl-4 -indent-3 tabular-nums">{b}</p>
            : <p key={i} className={cx('tabular-nums', i === 0 && 'font-semibold')}>{b}</p>))}
        </div>
        {(m.aksi || m.saran?.length > 0) && (
          <div className="flex flex-wrap gap-2 mt-2">
            {m.aksi && <button type="button" className="btn-primary min-h-10 px-3 text-sm" onClick={() => ke(m.aksi)}>{m.aksi.label}</button>}
            {m.saran?.map((s) => <button key={s} type="button" className="chip text-[13px]" onClick={() => kirim(s)}>{s}</button>)}
          </div>
        )}
      </div>
    </li>
  );
}

function Tanya({ today, ke }) {
  const { data } = useApp();
  const [pesan, setPesan] = useState(() => [{ id: 0, dari: 'ai', ...jawab('bantuan', data, today) }]);
  const [teks, setTeks] = useState('');
  const akhir = useRef(null);
  const input = useRef(null);
  useEffect(() => { akhir.current?.scrollIntoView({ block: 'end', behavior: 'smooth' }); }, [pesan]);
  const kirim = (q) => {
    const tanya = String(q ?? teks).slice(0, 300).trim();
    if (!tanya) return;
    const j = jawab(tanya, data, today);
    setPesan((p) => [...p, { id: p.length, dari: 'anda', teks: tanya }, { id: p.length + 1, dari: 'ai', ...j }].slice(-40));
    setTeks('');
    input.current?.focus({ preventScroll: true });
  };
  return (
    <div className="flex flex-col">
      <ul className="space-y-4 min-h-[240px]" aria-live="polite" aria-label="Percakapan dengan Asisten AI">
        {pesan.map((m) => <Gelembung key={m.id} m={m} ke={ke} kirim={kirim} />)}
        <li ref={akhir} aria-hidden="true" />
      </ul>
      <form className="sticky bottom-0 bg-card pt-3 mt-4 border-t border-line flex gap-2" onSubmit={(e) => { e.preventDefault(); kirim(); }}>
        <label htmlFor="tanya-ai" className="sr-only">Pertanyaan untuk Asisten AI</label>
        <input id="tanya-ai" ref={input} data-autofocus className="input flex-1" maxLength={300} autoComplete="off" placeholder="Tanya, mis. untung minggu ini berapa?" value={teks} onChange={(e) => setTeks(e.target.value)} enterKeyHint="send" />
        <button type="submit" className="btn-primary min-w-12 px-4" aria-label="Kirim pertanyaan" disabled={!teks.trim()}><SendHorizontal size={20} aria-hidden="true" /></button>
      </form>
    </div>
  );
}

/* ---------------- Prediksi penjualan & belanja bahan ---------------- */
function Prediksi({ today }) {
  const { data } = useApp();
  const [h, setH] = useState(1);
  const r = useMemo(() => prediksiPenjualan(data, today, h), [data, today, h]);
  const belanja = useMemo(() => (r.cukup ? saranBelanja(data, r) : []), [data, r]);
  if (!r.cukup) return <Kosong icon={TrendingUp} judul="Data penjualan belum cukup" teks={`Prediksi butuh riwayat minimal 5 hari. Saat ini baru ${r.hariData} hari, kurang ${r.butuh} hari lagi. Terus catat penjualan di Kasir.`} />;
  const maks = Math.max(1, ...r.menu.map((m) => m.atas));
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmen label="Rentang prediksi" value={String(h)} onChange={(v) => setH(Number(v))} opsi={[{ value: '1', label: 'Besok' }, { value: '7', label: '7 hari ke depan' }]} />
        <p className="text-sm text-muted">{labelRentang(r.target[0], r.target[r.target.length - 1])} · dilatih dari {r.hariData} hari data</p>
      </div>
      <div className="grid grid-cols-1 min-[480px]:grid-cols-3 gap-3">
        <div className="card p-4"><p className="text-sm text-muted">Perkiraan porsi</p><p className="num text-2xl font-extrabold">{formatAngka(Math.round(r.totalPorsi))}</p></div>
        <div className="card p-4"><p className="text-sm text-muted">Perkiraan omzet</p><p className="num text-2xl font-extrabold">{rp(Math.round(r.totalOmzet / 1000) * 1000)}</p></div>
        <div className="card p-4"><p className="text-sm text-muted">Akurasi uji 7 hari</p><p className="num text-2xl font-extrabold">{r.akurasi == null ? '–' : formatPersen(r.akurasi * 100, 0)}</p><p className="text-xs text-muted">{r.hariData < 14 ? 'Makin tepat setelah 2–4 minggu data' : 'Dari backtest 7 hari terakhir'}</p></div>
      </div>
      <section aria-labelledby="pr-menu">
        <h3 id="pr-menu" className="font-extrabold mb-2">Perkiraan per menu</h3>
        <ul className="card divide-y divide-line">
          {r.menu.map((m) => (
            <li key={m.id} className="flex items-center gap-3 px-4 py-2.5">
              <Ubin nama={m.nama} kategori={m.kategori} size={32} />
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-sm truncate">{m.nama}</p>
                <div className="relative h-2 mt-1.5 rounded-full bg-soft" aria-hidden="true">
                  <div className="absolute h-full rounded-full bg-brand-100" style={{ left: `${(m.bawah / maks) * 100}%`, width: `${Math.max(2, ((m.atas - m.bawah) / maks) * 100)}%` }} />
                  <div className="absolute top-1/2 -translate-y-1/2 size-3 rounded-full bg-brand-700" style={{ left: `calc(${(m.porsi / maks) * 100}% - 6px)` }} />
                </div>
              </div>
              <p className="text-right text-sm"><b className="num text-base">{Math.round(m.porsi)}</b> porsi<span className="block text-xs text-muted num">kisaran {Math.floor(m.bawah)}–{Math.ceil(m.atas)}</span></p>
            </li>
          ))}
        </ul>
      </section>
      <section aria-labelledby="pr-belanja">
        <h3 id="pr-belanja" className="font-extrabold flex items-center gap-2"><ShoppingBasket size={18} aria-hidden="true" />Saran belanja bahan</h3>
        <p className="text-sm text-muted mb-2">Dihitung dari batas atas perkiraan agar stok tidak kurang. Total sekitar <b className="num text-ink">{rp(belanja.reduce((a, b) => a + b.biaya, 0))}</b>.</p>
        {belanja.length === 0 ? <p className="text-sm text-muted">Belum ada bahan yang perlu disiapkan.</p> : (
          <ul className="card divide-y divide-line">
            {belanja.map((b) => (
              <li key={b.nama} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                <span className="flex-1 min-w-0 truncate font-semibold">{b.nama}</span>
                {b.kemasan != null ? <span className="text-muted num">{formatAngka(b.kebutuhan)} {b.satuan} ≈ {b.kemasan} kemasan</span> : null}
                <span className="num font-semibold w-24 text-right">{rp(b.biaya)}</span>
              </li>
            ))}
          </ul>
        )}
        {belanja.some((b) => b.kemasan == null) && <p className="text-xs text-muted mt-2">Isi "Bantu hitung" (isi kemasan & pemakaian per porsi) di Kalkulator HPP agar jumlah kemasan ikut dihitung.</p>}
      </section>
    </div>
  );
}

/* ---------------- Saran harga & paket ---------------- */
function Saran({ today, ke }) {
  const { data } = useApp();
  const harga = useMemo(() => saranHarga(data, today), [data, today]);
  const paket = useMemo(() => saranPaket(data, today), [data, today]);
  const label = { naik: ['Naikkan harga', 'bg-warn-50 text-warn-700'], online: ['Perbaiki harga online', 'bg-warn-50 text-warn-700'], promo: ['Promosikan', 'bg-brand-50 text-brand-700'] };
  return (
    <div className="space-y-6">
      <section aria-labelledby="sr-harga">
        <h3 id="sr-harga" className="font-extrabold flex items-center gap-2"><Lightbulb size={18} className="text-warn" aria-hidden="true" />Saran harga per menu</h3>
        <p className="text-sm text-muted mb-3">Perkiraan dampak memakai penjualan 4 minggu terakhir. Skenario hati-hati menganggap penjualan turun seiring kenaikan harga.</p>
        {harga.length === 0 ? <div className="card"><Kosong icon={CircleCheck} judul="Harga sudah sehat" teks="Semua margin di atas batas dan harga online menutup potongan aplikasi." /></div> : (
          <ul className="space-y-3">
            {harga.map((s) => (
              <li key={s.id + s.jenis} className="card p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={cx('text-xs font-bold rounded-md px-2 py-0.5', label[s.jenis][1])}>{label[s.jenis][0]}</span>
                  <b>{s.nama}</b>
                  {s.jenis !== 'promo' && <span className="ml-auto num font-extrabold">{rp(s.hargaLama)} → {rp(s.hargaBaru)}</span>}
                </div>
                <p className="text-sm mt-1.5">{s.alasan}</p>
                {s.online && <p className="text-sm text-muted mt-1">Harga online ikut menjadi {rp(s.online)}.</p>}
                {s.dampakMinggu && <p className="text-sm mt-1.5 font-semibold text-brand-700 tabular-nums">Tambahan untung sekitar {rp(s.dampakMinggu.hati)} – {rp(s.dampakMinggu.optimis)} per minggu</p>}
                {s.jenis !== 'promo' && <button type="button" className="btn-outline min-h-10 px-3 text-sm mt-3" onClick={() => ke({ ke: 'hpp', produkId: s.id })}>Atur Harga di Kalkulator HPP</button>}
              </li>
            ))}
          </ul>
        )}
      </section>
      <section aria-labelledby="sr-paket">
        <h3 id="sr-paket" className="font-extrabold flex items-center gap-2"><Package size={18} aria-hidden="true" />Saran paket bundling</h3>
        <p className="text-sm text-muted mb-3">Dari pasangan menu yang paling sering dibeli dalam satu transaksi (30 hari). Harga paket = harga normal − 5%, margin tetap di atas batas.</p>
        {paket.length === 0 ? <p className="text-sm text-muted card p-4">Belum ada pasangan menu yang cukup sering dibeli bersama (minimal 3 kali dari 10 transaksi atau lebih).</p> : (
          <ul className="grid sm:grid-cols-2 gap-3">
            {paket.map((x) => (
              <li key={x.a + x.b} className="card p-4">
                <p className="font-bold">{x.namaA} + {x.namaB}</p>
                <p className="text-sm text-muted">Dibeli bersama {x.bersama} kali · {formatAngka(Math.round(x.lift * 10) / 10)}× lebih sering dari kebetulan</p>
                <p className="mt-2 num"><span className="line-through text-muted text-sm">{rp(x.hargaNormal)}</span> <b className="text-lg">{rp(x.hargaPaket)}</b></p>
                <p className="text-sm text-brand-700 font-semibold num">Untung {rp(x.untung)} per paket · margin {formatPersen(x.margin)}</p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

/* ---------------- Kejanggalan ---------------- */
function Janggal({ today, ke }) {
  const { data } = useApp();
  const list = useMemo(() => deteksiKejanggalan(data, today), [data, today]);
  if (!list.length) return <div className="card"><Kosong icon={ShieldAlert} judul="Tidak ada pola janggal" teks="Omzet, void, diskon, kas laci, dan penjualan per menu dalam 7–14 hari terakhir terlihat wajar." /></div>;
  return (
    <div>
      <p className="text-sm text-muted mb-3">Dideteksi dengan skor-z robust (median & MAD) terhadap 4 minggu sebelumnya, plus aturan void, diskon, dan selisih kas.</p>
      <ul className="space-y-3">
        {list.map((x) => {
          const I = x.tingkat === 'bahaya' ? CircleAlert : x.tingkat === 'peringatan' ? TriangleAlert : Info;
          return (
            <li key={x.id} className={cx('card p-4 border-l-4', x.tingkat === 'bahaya' ? 'border-l-danger' : x.tingkat === 'peringatan' ? 'border-l-warn' : 'border-l-line-strong')}>
              <p className="font-bold flex items-center gap-2"><I size={18} className={x.tingkat === 'bahaya' ? 'text-danger' : x.tingkat === 'peringatan' ? 'text-warn' : 'text-muted-lg'} aria-hidden="true" />{x.judul}</p>
              <p className="text-sm mt-1">{x.detail}</p>
              {x.ke && <button type="button" className="btn-outline min-h-10 px-3 text-sm mt-3" onClick={() => ke({ ke: x.ke })}>{x.ke === 'hpp' ? 'Buka Kalkulator HPP' : 'Buka Riwayat'}</button>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Kartu ringkas untuk Dashboard. */
export function KartuAI({ today, bukaAI }) {
  const { data } = useApp();
  const r = useMemo(() => prediksiPenjualan(data, today, 1), [data, today]);
  const janggal = useMemo(() => deteksiKejanggalan(data, today), [data, today]);
  const harga = useMemo(() => saranHarga(data, today).filter((s) => s.jenis !== 'promo'), [data, today]);
  return (
    <section className="hero-samudra rounded-[20px] p-5" aria-labelledby="judul-ai">
      <div className="relative z-10 flex flex-wrap items-center gap-3">
        <div className="mr-auto space-y-0.5">
          <p className="text-xs font-bold text-[#E0F2FE] flex items-center gap-1.5">
            <Sparkles size={14} aria-hidden="true" />Analisis lokal di perangkat
          </p>
          <h2 id="judul-ai" className="text-base sm:text-lg font-extrabold text-white">Rekomendasi & Prediksi Bisnis Hari Ini</h2>
        </div>
        <button type="button" className="press min-h-11 px-4 rounded-lg bg-white text-brand-700 font-extrabold text-sm inline-flex items-center gap-1.5" onClick={() => bukaAI('tanya')}>
          <MessageSquareText size={16} aria-hidden="true" />Tanya Asisten AI
        </button>
      </div>
      <div className="relative z-10 grid grid-cols-1 sm:grid-cols-3 gap-3 mt-4">
        <button type="button" className="press text-left rounded-xl bg-[#072A4D]/45 border border-white/20 hover:bg-[#072A4D]/65 p-3.5 transition-colors" onClick={() => bukaAI('prediksi')}>
          <p className="text-xs font-semibold text-[#E0F2FE] flex items-center gap-1.5"><TrendingUp size={14} aria-hidden="true" />Prediksi besok</p>
          <p className="font-extrabold text-sm sm:text-base text-white num mt-1">{r.cukup ? `${Math.round(r.totalPorsi)} porsi · ${rp(Math.round(r.totalOmzet / 1000) * 1000)}` : `Butuh ${r.butuh} hari data lagi`}</p>
        </button>
        <button type="button" className="press text-left rounded-xl bg-[#072A4D]/45 border border-white/20 hover:bg-[#072A4D]/65 p-3.5 transition-colors" onClick={() => bukaAI('saran')}>
          <p className="text-xs font-semibold text-[#E0F2FE] flex items-center gap-1.5"><Lightbulb size={14} aria-hidden="true" />Saran harga</p>
          <p className="font-extrabold text-sm sm:text-base text-white mt-1">{harga.length ? `${harga.length} menu perlu disesuaikan` : 'Harga sudah sehat'}</p>
        </button>
        <button type="button" className="press text-left rounded-xl bg-[#072A4D]/45 border border-white/20 hover:bg-[#072A4D]/65 p-3.5 transition-colors" onClick={() => bukaAI('janggal')}>
          <p className="text-xs font-semibold text-[#E0F2FE] flex items-center gap-1.5"><ShieldAlert size={14} aria-hidden="true" />Kejanggalan</p>
          <p className={cx('font-extrabold text-sm sm:text-base mt-1', janggal.some((x) => x.tingkat === 'bahaya') ? 'text-[#FDE68A]' : 'text-white')}>{janggal.length ? `${janggal.length} hal perlu dicek` : 'Semua pola wajar'}</p>
        </button>
      </div>
    </section>
  );
}
