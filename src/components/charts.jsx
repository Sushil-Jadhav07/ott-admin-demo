import { useEffect, useId, useRef, useState } from "react";

/* Chart colours come from theme tokens (see ui/styles.css), so every chart follows the light/dark theme. */
const C = { line1: "var(--color-chart-1-line)", fill1: "var(--color-chart-1)", line2: "var(--color-chart-2)", fill2: "var(--color-chart-2)", grid: "var(--color-chart-grid)", axis: "var(--color-muted)" };
const SERIES = [1, 2, 3, 4, 5, 6].map((n) => `var(--color-chart-${n})`);
const shortDate = (iso) => new Date(iso + "T00:00:00Z").toLocaleDateString("en-IN", { day: "2-digit", month: "short", timeZone: "UTC" });

/** Smooth path through points (Catmull-Rom to Bezier). */
function smooth(pts) {
  if (pts.length < 3) return pts.map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ");
  let d = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] ?? p2, t = 0.18;
    const clamp = (v) => Math.min(Math.max(v, Math.min(p1[1], p2[1])), Math.max(p1[1], p2[1])); // no overshoot past the data
    d += ` C${(p1[0] + (p2[0] - p0[0]) * t).toFixed(1)},${clamp(p1[1] + (p2[1] - p0[1]) * t).toFixed(1)} ${(p2[0] - (p3[0] - p1[0]) * t).toFixed(1)},${clamp(p2[1] - (p3[1] - p1[1]) * t).toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
  }
  return d;
}

/** Accessible SVG area chart. `data` is [isoDate, value]. A text summary is in <title>; each point has a native tooltip. */
export function LineChart({ data, label, format = (n) => String(Math.round(n)), tone = 1, yLabel }) {
  const id = useId(); const box = useRef(null); const [W, setW] = useState(640);
  useEffect(() => { const el = box.current; if (!el) return; const ro = new ResizeObserver(([e]) => setW(Math.max(260, Math.round(e.contentRect.width)))); ro.observe(el); return () => ro.disconnect(); }, []);
  const H = W < 420 ? 220 : 260, P = { l: yLabel && W >= 420 ? 58 : 44, r: 12, t: 12, b: 32 };
  // Axis: four equal steps, each a tidy 1, 2, 2.5 or 5 times a power of ten, with the top tick at or above the data.
  const raw = Math.max(1, ...data.map((d) => d[1])) / 4; const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const max = ([1, 2, 2.5, 5, 10].find((m) => m * mag >= raw) ?? 10) * mag * 4;
  const x = (i) => P.l + (data.length < 2 ? 0 : (i / (data.length - 1)) * (W - P.l - P.r));
  const y = (v) => P.t + (1 - v / max) * (H - P.t - P.b);
  const pts = data.map((d, i) => [x(i), y(d[1])] );
  const line = smooth(pts);
  const area = data.length ? `${line} L${x(data.length - 1)},${H - P.b} L${x(0)},${H - P.b} Z` : "";
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => t * max);
  const total = data.reduce((a, d) => a + d[1], 0);
  const every = Math.max(1, Math.ceil(64 / Math.max(1, (W - P.l - P.r) / Math.max(1, data.length - 1)))); // at least ~64px between date labels
  const stroke = tone === 1 ? C.line1 : C.line2; const fill = tone === 1 ? C.fill1 : C.fill2;
  return (
    <figure ref={box}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-labelledby={id} className="w-full">
        <title id={id}>{label}. Total {format(total)} over {data.length} days.</title>
        <defs><linearGradient id={`${id}g`} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor={fill} stopOpacity="0.42" /><stop offset="1" stopColor={fill} stopOpacity="0.02" /></linearGradient></defs>
        {ticks.map((t) => <g key={t}><line x1={P.l} x2={W - P.r} y1={y(t)} y2={y(t)} stroke={C.grid} strokeDasharray={t === 0 ? undefined : "4 4"} /><text x={P.l - 8} y={y(t) + 4} textAnchor="end" fontSize="11" fill={C.axis}>{format(t)}</text></g>)}
        {yLabel && W >= 420 && <text transform={`translate(12 ${(P.t + H - P.b) / 2}) rotate(-90)`} textAnchor="middle" fontSize="11" fill={C.axis}>{yLabel}</text>}
        {data.map((d, i) => (i === data.length - 1 || (i % every === 0 && data.length - 1 - i >= every)) ? <text key={d[0]} x={x(i)} y={H - 8} textAnchor={i === 0 ? "start" : i === data.length - 1 ? "end" : "middle"} fontSize="11" fill={C.axis}>{shortDate(d[0])}</text> : null)}
        <path d={area} fill={`url(#${id}g)`} /><path d={line} fill="none" stroke={stroke} strokeWidth="2.25" strokeLinejoin="round" strokeLinecap="round" />
        {data.length <= 40 && data.map((d, i) => <circle key={d[0]} cx={x(i)} cy={y(d[1])} r="3" fill={stroke} stroke="var(--color-surface)" strokeWidth="1.5"><title>{shortDate(d[0])}: {format(d[1])}</title></circle>)}
      </svg>
    </figure>
  );
}

/** Horizontal bar rows (label, bar, value). */
export function Bars({ rows, format = (n) => String(n) }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return <ul className="grid gap-2">{rows.map((r) => <li key={r.label} className="grid grid-cols-[minmax(0,10rem)_1fr_4rem] items-center gap-2 text-sm"><span className="truncate text-muted">{r.label}</span><span className="h-2.5 rounded-full bg-surface-3"><span className="block h-full rounded-full bg-amber" style={{ width: `${(r.value / max) * 100}%` }} /></span><span className="text-right tabular-nums">{format(r.value)}</span></li>)}</ul>;
}

/** Donut with the total in the middle and a legend beside it. */
export function Donut({ rows, centerLabel }) {
  const total = rows.reduce((a, r) => a + r.value, 0); const R = 52, S = 18, circ = 2 * Math.PI * R;
  let acc = 0;
  return (
    <div className="flex flex-wrap items-center gap-x-8 gap-y-4">
      <svg viewBox="0 0 140 140" role="img" aria-label={`${centerLabel}: ${total} total. ${rows.map((r) => `${r.label} ${r.value}`).join(", ")}`} className="size-40 shrink-0">
        <g transform="rotate(-90 70 70)"><circle cx="70" cy="70" r={R} fill="none" stroke="var(--color-surface-3)" strokeWidth={S} />
        {total > 0 && rows.map((r, i) => { const len = (r.value / total) * circ; const el = <circle key={r.label} cx="70" cy="70" r={R} fill="none" stroke={SERIES[i % SERIES.length]} strokeWidth={S} strokeDasharray={`${Math.max(len - 1.5, 0)} ${circ}`} strokeDashoffset={-acc} />; acc += len; return el; })}</g>
        <g><text x="70" y="72" textAnchor="middle" fontSize="26" fontWeight="700" fill="var(--color-text)">{total}</text><text x="70" y="90" textAnchor="middle" fontSize="10.5" fill="var(--color-muted)">{centerLabel}</text></g>
      </svg>
      <ul className="grid min-w-40 flex-1 gap-1 text-sm">{rows.map((r, i) => <li key={r.label} className="flex items-center gap-2 border-b border-line-soft py-1.5 last:border-0"><span aria-hidden className="size-2.5 rounded-full" style={{ background: SERIES[i % SERIES.length] }} /><span className="min-w-0 flex-1 truncate">{r.label}</span><span className="font-semibold tabular-nums">{r.value}</span></li>)}</ul>
    </div>
  );
}

/** Three-step funnel drawn as narrowing trapezoids, with the counts listed alongside. */
export function Funnel({ steps }) {
  const w = [100, 80, 60];
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-4">
      <ol className="grid min-w-48 flex-1 justify-items-center gap-1" aria-label="Referral funnel">
        {steps.map((s, i) => (
          <li key={s.label} className="w-full text-center" style={{ maxWidth: `${w[i] ?? 60}%` }}>
            <div className="grid h-[3.6rem] place-content-center leading-tight" style={{ background: `var(--color-funnel-${i + 1})`, color: `var(--color-funnel-${i + 1}-ink)`, clipPath: "polygon(0 0, 100% 0, 92% 100%, 8% 100%)" }}>
              <span className="text-xs font-medium">{s.label}</span><span className="text-xl font-bold tabular-nums">{s.value}</span>
            </div>
          </li>
        ))}
      </ol>
      <ul className="grid min-w-36 flex-1 gap-1 text-sm">{steps.map((s, i) => <li key={s.label} className="flex items-center gap-2 border-b border-line-soft py-1.5 last:border-0"><span aria-hidden className="size-2.5 rounded-full" style={{ background: `var(--color-funnel-${i + 1})` }} /><span className="flex-1">{s.label}</span><span className="font-semibold tabular-nums">{s.value}</span></li>)}</ul>
    </div>
  );
}
