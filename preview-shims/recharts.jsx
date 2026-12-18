// Pratinjau saja: subset kecil API Recharts (BarChart bertumpuk) agar bisa dibangun tanpa internet.
// Proyek asli memakai paket `recharts` yang sesungguhnya.
import { Children, cloneElement, isValidElement, useEffect, useRef, useState } from 'react';

export function ResponsiveContainer({ children }) {
  const ref = useRef(null);
  const [ukuran, setUkuran] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const ro = new ResizeObserver(() => setUkuran({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return <div ref={ref} style={{ width: '100%', height: '100%', position: 'relative' }}>{ukuran.w > 0 && cloneElement(children, { width: ukuran.w, height: ukuran.h })}</div>;
}
export function CartesianGrid() { return null; }
export function XAxis() { return null; }
export function YAxis() { return null; }
export function Tooltip() { return null; }
export function Legend() { return null; }
export function Bar() { return null; }
export function Cell() { return null; }
export function Pie() { return null; }

function niceMax(v) {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= v) return m * p;
  return 10 * p;
}

export function BarChart({ data = [], width = 300, height = 200, margin = {}, children }) {
  const [aktif, setAktif] = useState(null);
  const kids = Children.toArray(children).filter(isValidElement);
  const ambil = (T) => kids.find((k) => k.type === T)?.props;
  const xa = ambil(XAxis) || {}, ya = ambil(YAxis) || {}, tt = ambil(Tooltip), lg = ambil(Legend);
  const bars = kids.filter((k) => k.type === Bar).map((k) => k.props);
  const legendH = lg ? 28 : 0;
  const m = { top: 8, right: 8, left: 0, bottom: 0, ...margin };
  const yw = ya.width ?? 48;
  const x0 = m.left + yw, x1 = width - m.right, y0 = m.top, y1 = height - m.bottom - 22 - legendH;
  const totals = data.map((d) => (bars.some((b) => b.stackId) ? bars.reduce((s, b) => s + (Number(d[b.dataKey]) || 0), 0) : Math.max(0, ...bars.map((b) => Number(d[b.dataKey]) || 0))));
  const max = niceMax(Math.max(0, ...totals));
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => t * max);
  const sy = (v) => y1 - (v / max) * (y1 - y0);
  const bw = (x1 - x0) / Math.max(1, data.length);
  const barW = Math.min(bars[0]?.maxBarSize ?? 40, bw * 0.7);
  const fmtY = ya.tickFormatter || String;
  const langkah = Math.max(1, Math.ceil((data.length * 34) / Math.max(1, x1 - x0)));
  const fmt = tt?.formatter || ((v, n) => [v, n]);
  return (
    <div style={{ position: 'relative', width, height }} onMouseLeave={() => setAktif(null)}>
      <svg width={width} height={height - legendH} role="img" aria-label="Grafik batang">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={x0} x2={x1} y1={sy(t)} y2={sy(t)} stroke="#E2E8F0" />
            <text x={x0 - 6} y={sy(t)} textAnchor="end" dominantBaseline="middle" fontSize="12" fill="#475569">{fmtY(t)}</text>
          </g>
        ))}
        {data.map((d, i) => {
          let acc = 0;
          const cx = x0 + bw * i + bw / 2;
          const grup = !bars.some((b) => b.stackId);
          const lebar = grup ? Math.min(barW / bars.length, bars[0]?.maxBarSize ?? 40) : barW;
          return (
            <g key={i} onMouseEnter={() => setAktif(i)} onClick={() => setAktif(i)}>
              {aktif === i && <rect x={x0 + bw * i} y={y0} width={bw} height={y1 - y0} fill="#F1F5F9" />}
              {bars.map((b, j) => {
                const v = Math.max(0, Number(d[b.dataKey]) || 0);
                if (grup) { const x = cx - (lebar * bars.length) / 2 + j * lebar; return v > 0 ? <rect key={b.dataKey} x={x + 1} y={sy(v)} width={Math.max(1, lebar - 2)} height={Math.max(0, y1 - sy(v))} fill={b.fill} rx="2" /> : null; }
                const yTop = sy(acc + v), yBot = sy(acc);
                acc += v;
                return v > 0 ? <rect key={b.dataKey} x={cx - barW / 2} y={yTop} width={barW} height={Math.max(0, yBot - yTop)} fill={b.fill} /> : null;
              })}
              <rect x={x0 + bw * i} y={y0} width={bw} height={y1 - y0} fill="transparent" />
              {i % langkah === 0 && <text x={cx} y={y1 + 16} textAnchor="middle" fontSize="12" fill="#475569">{d[xa.dataKey]}</text>}
            </g>
          );
        })}
      </svg>
      {lg && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 14px', justifyContent: 'center', fontSize: 13 }}>
          {bars.map((b) => <span key={b.dataKey} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><span style={{ width: 10, height: 10, background: b.fill, display: 'inline-block' }} />{b.name || b.dataKey}</span>)}
        </div>
      )}
      {tt && aktif != null && data[aktif] && (
        <div style={{ position: 'absolute', top: 4, left: Math.min(Math.max(x0, x0 + bw * aktif + bw / 2 - 80), width - 170), width: 160, background: '#fff', border: '1px solid #E2E8F0', borderRadius: 12, padding: '8px 10px', fontSize: 13, boxShadow: '0 8px 24px rgb(15 23 42 / .1)', pointerEvents: 'none' }}>
          <div style={{ fontWeight: 700, marginBottom: 4 }}>{tt.labelFormatter ? tt.labelFormatter(data[aktif][xa.dataKey]) : data[aktif][xa.dataKey]}</div>
          {bars.map((b) => { const [v, n] = fmt(Number(data[aktif][b.dataKey]) || 0, b.name || b.dataKey); return <div key={b.dataKey} style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}><span style={{ color: b.fill, fontWeight: 600 }}>{n}</span><span style={{ fontVariantNumeric: 'tabular-nums' }}>{v}</span></div>; })}
        </div>
      )}
    </div>
  );
}

/** Donut sederhana (PieChart + Pie + Cell). */
export function PieChart({ width = 200, height = 200, children }) {
  const [aktif, setAktif] = useState(null);
  const kids = Children.toArray(children).filter(isValidElement);
  const pie = kids.find((k) => k.type === Pie)?.props;
  const tt = kids.find((k) => k.type === Tooltip)?.props;
  if (!pie) return null;
  const sel = Children.toArray(pie.children).filter(isValidElement).map((c) => c.props.fill);
  const data = pie.data || [];
  const total = data.reduce((s, d) => s + (Number(d[pie.dataKey]) || 0), 0) || 1;
  const R = Math.min(width, height) / 2 - 2;
  const pr = (v) => (typeof v === 'string' && v.endsWith('%') ? (parseFloat(v) / 100) * R : Number(v) || 0);
  const ro = pr(pie.outerRadius ?? '90%'), ri = pr(pie.innerRadius ?? 0);
  const cx = width / 2, cy = height / 2;
  let a0 = -Math.PI / 2;
  const busur = data.map((d, i) => {
    const v = Number(d[pie.dataKey]) || 0;
    const a1 = a0 + (v / total) * Math.PI * 2;
    const p = (r, a) => `${cx + r * Math.cos(a)} ${cy + r * Math.sin(a)}`;
    const besar = a1 - a0 > Math.PI ? 1 : 0;
    const dd = v >= total ? `M ${p(ro, 0)} A ${ro} ${ro} 0 1 1 ${p(ro, Math.PI)} A ${ro} ${ro} 0 1 1 ${p(ro, 0)} M ${p(ri, 0)} A ${ri} ${ri} 0 1 0 ${p(ri, Math.PI)} A ${ri} ${ri} 0 1 0 ${p(ri, 0)}`
      : `M ${p(ro, a0)} A ${ro} ${ro} 0 ${besar} 1 ${p(ro, a1)} L ${p(ri, a1)} A ${ri} ${ri} 0 ${besar} 0 ${p(ri, a0)} Z`;
    a0 = a1;
    return <path key={i} d={dd} fill={sel[i] || '#999'} stroke="#fff" strokeWidth="2" fillRule="evenodd" onMouseEnter={() => setAktif(i)} onClick={() => setAktif(i)} />;
  });
  const fmt = tt?.formatter || ((v, n) => [v, n]);
  return (
    <div style={{ position: 'relative', width, height }} onMouseLeave={() => setAktif(null)}>
      <svg width={width} height={height} role="img" aria-label="Grafik donat">{busur}</svg>
      {tt && aktif != null && data[aktif] && (() => { const [v, n] = fmt(Number(data[aktif][pie.dataKey]) || 0, data[aktif][pie.nameKey]); return <div style={{ position: 'absolute', top: 4, left: 4, background: '#fff', border: '1px solid #E2E8F0', borderRadius: 12, padding: '6px 10px', fontSize: 13, pointerEvents: 'none' }}><b>{n}</b> {v}</div>; })()}
    </div>
  );
}
