import { useMemo, useState } from 'react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, Legend, PieChart, Pie, Cell } from 'recharts';
import { TrendingUp, TrendingDown, Star, TriangleAlert, Sparkles, CircleHelp, Lightbulb, Wallet, ChartColumn, Coins, Package, Receipt, PiggyBank, ArrowUpRight, ArrowDownRight, Info, CircleAlert, Target, HandCoins, ArrowRight, Users, Pencil, Check, X, ArrowLeftRight } from 'lucide-react';
import { useApp } from '../state/store.jsx';
import { Segmen, Kosong, Bantu, ISTILAH, cx, Ubin } from '../components/ui.jsx';
import { formatRupiah as rp, formatPersen, formatAngka, formatRingkas } from '../lib/format.js';
import { rentangPeriode, labelRentang, tglPendek, addDays } from '../lib/tanggal.js';
import { ringkasPeriode, perubahanPersen, CHANNELS, LABEL_CHANNEL } from '../lib/calc.js';
import { klasifikasiMenu, KUADRAN } from '../lib/menuEngineering.js';
import { susunSaran } from '../lib/insights.js';
import { hitungBEP, ringkasKasbon, hitungKantongDana, hitungPajakBulanan } from '../lib/pembukuan.js';
import { KartuAI } from '../components/AsistenAI.jsx';

const WARNA_CH = { offline: '#476582', gofood: '#0D9488', grabfood: '#0F766E', shopeefood: '#EA580C' };
const LABEL_PERIODE = { hari: 'Hari ini', 7: '7 hari', 30: '30 hari' };

export default function Dashboard({ buka, setFokusProduk, today, bukaAI, bukaGantiShift }) {
  const { data, daftarKasir, gantiNamaKasir, toast } = useApp();
  const g = data.pengaturan;
  const [periode, setPeriode] = useState('hari');
  const [periodeME, setPeriodeME] = useState('7');
  const [editKasirId, setEditKasirId] = useState(null);
  const [namaEdit, setNamaEdit] = useState('');
  const { start, end } = rentangPeriode(periode, today);
  const n = periode === 'hari' ? 1 : Number(periode);
  const r = useMemo(() => ringkasPeriode(data.transaksi, data.opex, start, end), [data.transaksi, data.opex, start, end]);
  const lalu = useMemo(() => ringkasPeriode(data.transaksi, data.opex, addDays(start, -n), addDays(start, -1)), [data.transaksi, data.opex, start, n]);
  const adaLalu = lalu.jumlah > 0;
  const rME = rentangPeriode(periodeME, today);
  const me = useMemo(() => klasifikasiMenu(data.produk, data.transaksi, rME.start, rME.end, g.ambangMarginTipis), [data.produk, data.transaksi, rME.start, rME.end, g.ambangMarginTipis]);
  const saran = useMemo(() => susunSaran(data, r, { start, end, today }), [data, r, start, end, today]);
  const bep = useMemo(() => hitungBEP(data, today), [data, today]);
  const kb = useMemo(() => ringkasKasbon(data.kasbon, today), [data.kasbon, today]);
  const pajakBulan = useMemo(() => hitungPajakBulanan(data, today), [data, today]);
  const kantong = useMemo(() => hitungKantongDana(pajakBulan.omzetBulan || r.omzet, g.kantongDana), [pajakBulan.omzetBulan, r.omzet, g.kantongDana]);
  const stokTipis = useMemo(() => data.produk.filter((p) => p.stok != null && p.stok <= (p.stokMin ?? 5)), [data.produk]);
  const aturHarga = (id) => { setFokusProduk(id); buka('hpp'); };
  const lp = LABEL_PERIODE[periode];
  const marginBersih = r.omzet > 0 ? (r.labaBersih / r.omzet) * 100 : 0;

  const grafik = useMemo(() => {
    if (periode === 'hari') {
      const jam = r.perJam.map((v, h) => ({ h, v })).filter((x) => x.v.jumlah > 0).map((x) => x.h);
      const a = jam.length ? Math.min(8, ...jam) : 8, b = jam.length ? Math.max(18, ...jam) : 18;
      return Array.from({ length: b - a + 1 }, (_, i) => { const v = r.perJam[a + i]; return { label: `${String(a + i).padStart(2, '0')}.00`, Omzet: v.omzet, HPP: v.hpp, Laba: v.labaKotor }; });
    }
    return Object.entries(r.perHari).map(([k, v]) => ({ label: tglPendek(k), Omzet: v.omzet, HPP: v.hpp, Laba: v.labaKotor }));
  }, [r, periode]);
  const donut = CHANNELS.map((c) => ({ ch: c, name: LABEL_CHANNEL[c], value: r.perChannel[c].omzet })).filter((x) => x.value > 0);

  const kartu = [
    { k: 'omzet', label: 'Total Omzet', sub: 'uang masuk bruto', v: r.omzet, lalu: lalu.omzet, icon: Coins, bantu: ISTILAH.omzet },
    { k: 'hpp', label: 'Total Modal (HPP)', sub: 'bahan baku', v: r.hpp, lalu: lalu.hpp, icon: Package, bantu: ISTILAH.hpp, turunBaik: true },
    { k: 'opex', label: 'Pengeluaran Operasional', sub: 'biaya harian (opex)', v: r.opex, lalu: lalu.opex, icon: Receipt, bantu: ISTILAH.opex, turunBaik: true },
    { k: 'kotor', label: 'Laba Kotor', sub: 'omzet - modal - potongan aplikasi', v: r.labaKotor, lalu: lalu.labaKotor, icon: Wallet, bantu: 'Laba kotor = omzet - modal bahan - potongan aplikasi, sebelum biaya harian.' },
  ];

  return (
    <div className="px-3 md:px-6 py-5 pb-12 max-w-6xl mx-auto space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-ink">Dashboard Keuangan & Operasional</h1>
          <p className="text-xs sm:text-sm text-muted mt-0.5">{labelRentang(start, end)} · Pembukuan otomatis terenkripsi lokal</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Segmen label="Periode" value={periode} onChange={setPeriode} opsi={[{ value: 'hari', label: 'Hari ini' }, { value: '7', label: '7 hari' }, { value: '30', label: '30 hari' }]} />
          <button type="button" className="btn-primary min-h-11 px-4 text-sm hidden sm:inline-flex" onClick={() => buka('kasir')}>Buka Kasir</button>
        </div>
      </div>

      {/* Hero Samudra: Laba Bersih Riil + 3 Ringkasan Utama */}
      <section aria-label="Ringkasan Laba Bersih Riil"
        className={cx('rounded-[20px] p-5 sm:p-6 relative overflow-hidden', r.labaBersih < 0 ? 'bg-gradient-to-br from-[#991B1B] to-[#DC2626] text-white shadow-[var(--shadow-lift)]' : 'hero-samudra')}>
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-1.5">
            <p className="text-xs font-bold tracking-wide text-[#E0F2FE] flex items-center gap-1.5">
              <PiggyBank size={15} aria-hidden="true" />Laba Bersih Riil ({lp}) <Bantu teks={ISTILAH.labaBersih} terang />
            </p>
            <p className="num font-extrabold tracking-tight text-[clamp(2.1rem,5.5vw,3rem)] leading-none pt-1 text-white">{rp(r.labaBersih)}</p>
            <p className="text-xs sm:text-sm text-[#E0F2FE] flex flex-wrap items-center gap-x-2 gap-y-1 pt-0.5">
              <span className="inline-flex items-center gap-1 font-bold text-white">
                {r.labaBersih < 0 ? <TrendingDown size={15} aria-hidden="true" /> : <TrendingUp size={15} aria-hidden="true" />}
                Margin Bersih {formatPersen(marginBersih, 1)}
              </span>
              <span aria-hidden="true">·</span>
              <span>Laba kotor {rp(r.labaKotor)} - opex {rp(r.opex)}</span>
              <span aria-hidden="true">·</span>
              <span>Est. PPh Final 0,5% bulan ini: <b className="text-white num">{rp(pajakBulan.pphBulan)}</b></span>
            </p>
            {periode !== 'hari' && <Banding kini={r.labaBersih} lalu={lalu.labaBersih} ada={adaLalu} terang />}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 lg:w-[460px] shrink-0">
            {[
              ['Omzet Kotor', r.omzet, `${r.jumlah} transaksi`],
              ['Total HPP', r.hpp, 'Modal bahan'],
              ['Opex Rutin', r.opex, 'Biaya harian'],
            ].map(([label, val, sub]) => (
              <div key={label} className="rounded-xl bg-[#072A4D]/45 border border-white/20 px-3.5 py-2.5 flex sm:block items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold text-[#E0F2FE]">{label}</p>
                  <p className="text-[11px] text-[#E0F2FE] sm:hidden">{sub}</p>
                </div>
                <p className="num text-base sm:text-lg font-extrabold text-white sm:mt-0.5">{rp(val)}</p>
                <p className="hidden sm:block text-[11px] text-[#E0F2FE] truncate">{sub}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 4 Kartu Metrik Operasional (tanpa nested icon box berlebihan) */}
      <section aria-label="Kartu metrik" className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        {kartu.map((c) => (
          <div key={c.k} className="card card-hover p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold text-muted flex items-center gap-1.5"><c.icon size={15} className="text-brand-700 shrink-0" aria-hidden="true" />{c.label}</p>
              <Bantu teks={c.bantu} />
            </div>
            <p className="num text-xl sm:text-2xl font-extrabold text-ink mt-2">{rp(c.v)}</p>
            <p className="text-xs text-muted mt-0.5">{lp} · {c.sub}</p>
            {periode !== 'hari' && <Banding kini={c.v} lalu={c.lalu} ada={adaLalu} turunBaik={c.turunBaik} />}
          </div>
        ))}
      </section>

      {/* Ringkasan Pembukuan Otomatis: Target BEP Harian & Buku Kasbon */}
      <section aria-label="Ringkasan BEP dan Kasbon" className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="card card-hover p-5 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-extrabold text-sm flex items-center gap-2 text-ink">
              <Target size={17} className="text-brand-700" aria-hidden="true" />
              Target Balik Modal (BEP) Hari Ini
            </h2>
            <button type="button" className="text-xs font-bold text-brand-700 inline-flex items-center gap-1 hover:underline min-h-8 px-1" onClick={() => buka('pembukuan', 'bep')}>Atur Beban</button>
          </div>
          {bep.bisaHitung ? (
            <>
              <div className="flex justify-between text-xs font-semibold">
                <span className="text-muted">Omzet {rp(bep.omzetHariIni)} / target {rp(bep.bepOmzetHarian)}</span>
                <span className={cx('num font-extrabold', bep.tercapaiHari ? 'text-lagoon-700' : 'text-warn-700')}>{formatPersen(bep.progresHariPersen, 0)}</span>
              </div>
              <div className="h-3 rounded-full bg-soft overflow-hidden border border-line">
                <div className={cx('h-full rounded-full transition-all', bep.tercapaiHari ? 'bg-lagoon-700' : 'bg-warn')} style={{ width: `${Math.min(100, bep.progresHariPersen)}%` }} />
              </div>
              <p className="text-xs text-muted">
                {bep.tercapaiHari ? `Sudah balik modal! Surplus +${rp(bep.surplusOmzetHari)} hari ini.` : `Kurang ${rp(bep.kurangOmzetHari)} (sekitar ${bep.kurangPorsiHari} porsi lagi) agar sewa, listrik & gaji tertutup.`}
              </p>
            </>
          ) : (
            <p className="text-xs text-muted">Catat sewa, listrik, dan gaji di <b>Pembukuan → Beban Rutin & BEP</b> untuk melihat target balik modal harian otomatis.</p>
          )}
        </div>

        <div className="card card-hover p-5 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-extrabold text-sm flex items-center gap-2 text-ink">
              <HandCoins size={17} className="text-warn-700" aria-hidden="true" />
              Buku Kasbon (Piutang & Utang)
            </h2>
            <button type="button" className="text-xs font-bold text-brand-700 inline-flex items-center gap-1 hover:underline min-h-8 px-1" onClick={() => buka('pembukuan', 'kasbon')}>Buka Kasbon</button>
          </div>
          <div className="grid grid-cols-2 gap-2.5 text-sm">
            <div className="rounded-xl bg-warn-50 border border-warn-100 px-3.5 py-2.5">
              <p className="text-xs font-bold text-warn-700">Piutang Pelanggan</p>
              <p className="num font-extrabold text-base text-ink mt-0.5">{rp(kb.sisaPiutang)}</p>
              <p className="text-xs text-muted">{kb.jumlahPiutangAktif} belum lunas</p>
            </div>
            <div className="rounded-xl bg-danger-50 border border-[#FECACA] px-3.5 py-2.5">
              <p className="text-xs font-bold text-danger">Utang Supplier</p>
              <p className="num font-extrabold text-base text-ink mt-0.5">{rp(kb.sisaUtang)}</p>
              <p className="text-xs text-muted">{kb.jumlahUtangAktif} tempo aktif</p>
            </div>
          </div>
          {kb.terlambat.length > 0 && (
            <p className="text-xs font-bold text-danger flex items-center gap-1.5"><TriangleAlert size={14} aria-hidden="true" />{kb.terlambat.length} tagihan lewat jatuh tempo. Kirim pengingat WA di Buku Kasbon.</p>
          )}
        </div>
      </section>

      {/* Kantong Dana Otomatis & Estimasi Pajak UMKM */}
      <section aria-label="Kantong Dana Otomatis" className="card p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-extrabold text-sm text-ink">Kantong Dana Otomatis & Estimasi Pajak UMKM</h2>
            <p className="text-xs text-muted">Pemisahan saldo otomatis dari omzet bulan ini ({rp(pajakBulan.omzetBulan || r.omzet)})</p>
          </div>
          <div className="flex items-center gap-2">
            <span className="rounded-lg bg-warn-50 border border-warn-100 px-2.5 py-1 text-xs font-bold text-warn-700">PPh Final 0,5%: {rp(pajakBulan.pphBulan)}</span>
            <button type="button" className="text-xs font-bold text-brand-700 hover:underline min-h-8 px-1" onClick={() => buka('pembukuan', 'labarugi')}>Lihat detail</button>
          </div>
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
          {kantong.kantong.map((k, idx) => {
            const pal = [
              'bg-[#EBF6FF] border-[#BAE6FD] text-brand-700',
              'bg-[#E0F2FE] border-[#BAE6FD] text-[#0369A1]',
              'bg-lagoon-50 border-[#99F6E4] text-lagoon-700',
              'bg-warn-50 border-warn-100 text-warn-700',
            ][idx % 4];
            return (
              <div key={k.key} className={cx('rounded-xl border px-3.5 py-3', pal)}>
                <p className="text-xs font-bold truncate">{k.label} ({k.persen}%)</p>
                <p className="num text-base sm:text-lg font-extrabold text-ink mt-0.5">{rp(k.nominal)}</p>
              </div>
            );
          })}
        </div>
      </section>

      {stokTipis.length > 0 && (
        <div className="rounded-2xl border border-warn-100 bg-warn-50 px-4 py-3 flex flex-wrap items-center gap-2 text-sm text-warn-700">
          <Package size={17} className="shrink-0" aria-hidden="true" />
          <span className="flex-1"><b>Stok menipis:</b> {stokTipis.slice(0, 3).map((p) => `${p.nama} (${p.stok})`).join(', ')}{stokTipis.length > 3 ? ` +${stokTipis.length - 3} lainnya` : ''}.</span>
          <button type="button" className="font-bold underline" onClick={() => buka('hpp')}>Atur Stok</button>
        </div>
      )}

      {/* Kelola Nama Kasir & Ganti Shift langsung dari Home (Dashboard) */}
      {daftarKasir.length > 0 && (
        <section className="card p-4 space-y-3" aria-label="Tim Kasir dan Shift">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-extrabold text-sm flex items-center gap-1.5"><Users size={17} className="text-brand-700" aria-hidden="true" />Tim Kasir & Shift ({daftarKasir.length})</h2>
              <p className="text-xs text-muted">Ketuk ikon pensil untuk langsung mengganti nama Kasir Pagi / Sore dari Home, atau ganti shift cepat.</p>
            </div>
            {bukaGantiShift && (
              <button type="button" className="btn-outline min-h-10 px-3 text-xs font-bold" onClick={bukaGantiShift}>
                <ArrowLeftRight size={15} />Ganti Shift
              </button>
            )}
          </div>
          <ul className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {daftarKasir.map((k) => {
              const sedangEdit = editKasirId === k.id;
              const simpanNama = () => {
                const r = gantiNamaKasir({ id: k.id, nama: namaEdit });
                if (!r.ok) { toast(r.pesan, { tipe: 'error' }); return; }
                toast(`Nama kasir diganti menjadi "${namaEdit.trim()}".`);
                setEditKasirId(null);
              };
              return (
                <li key={k.id} className="rounded-xl border border-line bg-soft/40 px-3 py-2.5 flex items-center gap-2.5">
                  <span className="grid place-items-center size-9 rounded-full bg-brand-700 text-white font-extrabold text-xs shrink-0">{k.nama.charAt(0).toUpperCase()}</span>
                  {sedangEdit ? (
                    <div className="flex-1 flex items-center gap-1 min-w-0">
                      <input className="input min-h-9 py-1 px-2.5 text-sm flex-1 min-w-0" maxLength={40} value={namaEdit} autoFocus
                        onChange={(e) => setNamaEdit(e.target.value)}
                        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); simpanNama(); } if (e.key === 'Escape') setEditKasirId(null); }} />
                      <button type="button" className="btn-icon min-w-9 min-h-9 text-brand-700" aria-label="Simpan nama" onClick={simpanNama}><Check size={17} /></button>
                      <button type="button" className="btn-icon min-w-9 min-h-9 text-muted" aria-label="Batal" onClick={() => setEditKasirId(null)}><X size={16} /></button>
                    </div>
                  ) : (
                    <>
                      <div className="flex-1 min-w-0">
                        <p className="font-bold text-sm truncate">{k.nama}</p>
                        <p className="text-[11px] text-muted">Akun Kasir · PIN terpisah</p>
                      </div>
                      <button type="button" className="btn-icon min-w-9 min-h-9 text-brand-700 hover:bg-brand-50" aria-label={`Ganti nama ${k.nama}`} title="Ganti nama kasir"
                        onClick={() => { setEditKasirId(k.id); setNamaEdit(k.nama); }}><Pencil size={15} /></button>
                    </>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {bukaAI && data.produk.length > 0 && <KartuAI today={today} bukaAI={bukaAI} />}

      {/* Grafik */}
      {r.jumlah === 0 ? (
        <div className="card"><Kosong icon={ChartColumn} judul={data.produk.length ? `Belum ada transaksi ${periode === 'hari' ? 'hari ini' : 'di periode ini'}` : 'Belum ada menu'} teks={data.produk.length ? 'Grafik omzet dan komposisi channel muncul setelah ada penjualan.' : 'Tambahkan menu di Kalkulator HPP, lalu mulai jualan.'}
          aksi={<button type="button" className="btn-primary" onClick={() => buka(data.produk.length ? 'kasir' : 'hpp')}>{data.produk.length ? 'Mulai jualan di Kasir' : 'Tambah Menu'}</button>} /></div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] gap-4">
          <section className="card p-4 sm:p-5" aria-labelledby="g1">
            <h2 id="g1" className="font-extrabold">Omzet, HPP & Laba {periode === 'hari' ? 'per jam' : 'per hari'}</h2>
            <p className="text-sm text-muted mb-3">{lp}. Laba = laba kotor (sudah dipotong komisi).</p>
            <div className="h-64 sm:h-72 -ml-2">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={grafik} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} barGap={2}>
                  <CartesianGrid vertical={false} stroke="#D7E6F4" />
                  <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: '#425E7C' }} interval="preserveStartEnd" minTickGap={10} />
                  <YAxis tickFormatter={formatRingkas} tickLine={false} axisLine={false} width={48} tick={{ fontSize: 12, fill: '#425E7C' }} />
                  <Tooltip formatter={(v, nm) => [rp(v), nm]} cursor={{ fill: '#E6F1FA' }} contentStyle={{ borderRadius: 12, border: '1px solid #D7E6F4' }} />
                  <Legend iconType="square" wrapperStyle={{ fontSize: 13 }} />
                  <Bar dataKey="Omzet" fill="#0284C7" radius={[6, 6, 0, 0]} maxBarSize={24} />
                  <Bar dataKey="HPP" fill="#94B8D7" radius={[6, 6, 0, 0]} maxBarSize={24} />
                  <Bar dataKey="Laba" fill="#0D9488" radius={[6, 6, 0, 0]} maxBarSize={24} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>
          <section className="card p-4 sm:p-5" aria-labelledby="g2">
            <h2 id="g2" className="font-extrabold">Penjualan per channel</h2>
            <p className="text-sm text-muted mb-1">{lp} · komposisi omzet</p>
            <div className="h-44">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={donut} dataKey="value" nameKey="name" innerRadius="58%" outerRadius="92%" paddingAngle={2} stroke="#fff" strokeWidth={2} isAnimationActive={false}>
                    {donut.map((d) => <Cell key={d.ch} fill={WARNA_CH[d.ch]} />)}
                  </Pie>
                  <Tooltip formatter={(v, nm) => [rp(v), nm]} contentStyle={{ borderRadius: 12, border: '1px solid #E2E8F0' }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <ul className="mt-3 space-y-1.5" aria-label="Keterangan grafik channel">
              {CHANNELS.map((c) => (
                <li key={c} className="flex items-center gap-2 text-sm">
                  <span className="size-3 rounded-sm shrink-0" style={{ background: WARNA_CH[c] }} aria-hidden="true" />
                  <span className="flex-1">{LABEL_CHANNEL[c]}</span>
                  <span className="num font-semibold">{rp(r.perChannel[c].omzet)}</span>
                  <span className="num text-muted w-12 text-right">{formatPersen(r.omzet ? (r.perChannel[c].omzet / r.omzet) * 100 : 0, 0)}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}

      {/* Asisten Keuangan */}
      <section className="card p-4 sm:p-5" aria-labelledby="judul-asisten">
        <h2 id="judul-asisten" className="font-extrabold flex items-center gap-2"><Lightbulb size={20} className="text-warn" aria-hidden="true" />Asisten Keuangan</h2>
        <p className="text-sm text-muted mb-2">Saran terpenting dari angka {lp.toLowerCase()}, dihitung di perangkat.</p>
        <ul className="divide-y divide-line">
          {saran.map((s) => {
            const I = s.tingkat === 'bahaya' ? CircleAlert : s.tingkat === 'peringatan' ? TriangleAlert : Info;
            return (
              <li key={s.id} className="py-3 flex gap-3 items-start">
                <I size={20} className={cx('shrink-0 mt-0.5', s.tingkat === 'bahaya' ? 'text-danger' : s.tingkat === 'peringatan' ? 'text-warn' : 'text-muted-lg')} aria-hidden="true" />
                <p className="flex-1 text-[15px] leading-relaxed"><span className="sr-only">{s.tingkat === 'bahaya' ? 'Penting: ' : s.tingkat === 'peringatan' ? 'Perhatian: ' : 'Info: '}</span>{s.teks}</p>
                {s.aksi && <button type="button" className="btn-outline min-h-10 text-sm px-3 shrink-0" onClick={() => (s.aksi.produkId ? aturHarga(s.aksi.produkId) : buka(s.aksi.ke))}>{s.aksi.label}</button>}
              </li>
            );
          })}
        </ul>
      </section>

      {/* Menu Engineering */}
      <section className="card p-4 sm:p-5" aria-labelledby="judul-me">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 id="judul-me" className="font-extrabold">Asisten Menu Engineering</h2>
            <p className="text-sm text-muted">Periode: {LABEL_PERIODE[periodeME]} ({labelRentang(rME.start, rME.end)}) · laris bila terjual ≥ {formatAngka(Math.ceil(me.batasVolume))} porsi · tipis bila margin &lt; {g.ambangMarginTipis}% <Bantu teks="Aturan 70% Kasavana-Smith: menu disebut laris bila volumenya minimal 70% dari rata-rata porsi per menu pada periode ini." /></p>
          </div>
          <Segmen label="Periode menu engineering" value={periodeME} onChange={setPeriodeME} opsi={[{ value: 'hari', label: 'Hari ini' }, { value: '7', label: '7 hari' }, { value: '30', label: '30 hari' }]} />
        </div>
        {me.kosong ? (
          <Kosong icon={Star} judul="Belum ada penjualan di periode ini" teks="Pilih periode 7 atau 30 hari, atau mulai jualan dulu di Kasir." />
        ) : (
          <div className="grid sm:grid-cols-2 gap-3 mt-4">
            {[['bintang', Star, 'border-brand-100 bg-brand-50/60', 'text-brand-700'], ['jebakan', TriangleAlert, 'border-warn-100 bg-warn-50/70', 'text-warn-700'], ['potensial', Sparkles, 'border-line bg-soft/60', 'text-ink'], ['evaluasi', CircleHelp, 'border-[#FECDD3] bg-danger-50/60', 'text-danger']].map(([kd, I, kelas, warna]) => {
              const isi = me.hasil.filter((h) => h.kuadran === kd).sort((a, b) => b.volume - a.volume);
              return (
                <div key={kd} className={cx('rounded-2xl border p-4', kelas)}>
                  <p className={cx('font-extrabold flex items-center gap-2', warna)}><I size={19} aria-hidden="true" />{KUADRAN[kd].label} <span className="text-sm font-semibold text-muted">({isi.length})</span></p>
                  <p className="text-sm text-muted mt-0.5">{KUADRAN[kd].saran}</p>
                  {isi.length === 0 ? <p className="text-sm text-muted mt-3 italic">Tidak ada menu di kategori ini.</p> : (
                    <ul className="mt-3 space-y-1.5">
                      {isi.map((h) => (
                        <li key={h.id} className="flex items-center gap-2.5 rounded-xl bg-card border border-line px-2.5 py-2">
                          <Ubin nama={h.nama} kategori={h.kategori} size={32} />
                          <span className="flex-1 min-w-0"><span className="block font-semibold text-sm truncate">{h.nama}</span><span className="block text-xs num text-muted">{formatAngka(h.volume)} porsi · margin <span className={h.margin < g.ambangMarginTipis ? 'text-warn-700 font-semibold' : ''}>{formatPersen(h.margin)}</span></span></span>
                          <button type="button" className="btn-outline min-h-10 px-3 text-sm shrink-0" onClick={() => aturHarga(h.id)} aria-label={`Atur harga ${h.nama}`}>Atur Harga</button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

/** Perbandingan dengan periode sebelumnya (naik/turun %). */
function Banding({ kini, lalu, ada, turunBaik = false, terang = false }) {
  if (!ada) return <p className={cx('text-xs mt-1', terang ? 'text-white/75' : 'text-muted')}>Belum ada data periode sebelumnya</p>;
  const p = perubahanPersen(kini, lalu);
  if (p == null) return <p className={cx('text-xs mt-1', terang ? 'text-white/75' : 'text-muted')}>Periode sebelumnya Rp 0</p>;
  const naik = p >= 0;
  const baik = turunBaik ? !naik : naik;
  const I = naik ? ArrowUpRight : ArrowDownRight;
  return (
    <p className={cx('text-xs font-bold mt-1 inline-flex items-center gap-0.5', terang ? 'text-white' : baik ? 'text-brand-700' : 'text-danger')}>
      <I size={14} aria-hidden="true" />{naik ? 'Naik' : 'Turun'} {formatPersen(Math.abs(p), 0)} <span className={cx('font-normal', terang ? 'text-white/80' : 'text-muted')}>vs periode sebelumnya</span>
    </p>
  );
}
