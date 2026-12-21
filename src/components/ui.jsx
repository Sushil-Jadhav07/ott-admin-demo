export const PageHead = ({ title, sub, actions }) => (
  <div className="mb-6 flex flex-wrap items-end justify-between gap-3"><div><h1 className="font-display text-3xl leading-tight sm:text-4xl">{title}</h1>{sub && <p className="mt-1 max-w-2xl text-sm text-muted">{sub}</p>}</div>{actions && <div className="flex flex-wrap gap-2">{actions}</div>}</div>
);
export const Card = ({ title, children, className = "", actions }) => (
  <section className={`rounded-2xl border border-line bg-surface p-5 shadow-card ${className}`}>{(title || actions) && <div className="mb-3 flex items-center justify-between gap-2">{title && <h2 className="text-base font-semibold">{title}</h2>}{actions}</div>}{children}</section>
);
export function Tabs({ value, onChange, items, label }) {
  return <div role="tablist" aria-label={label} className="mb-5 flex flex-wrap gap-2">{items.map(([k, l]) => <button key={k} role="tab" aria-selected={value === k} onClick={() => onChange(k)} className={`h-9 rounded-full border px-4 text-sm font-medium ${value === k ? "border-amber bg-amber/15 text-amber-ink" : "border-line text-muted hover:text-text"}`}>{l}</button>)}</div>;
}
export const Stat = ({ label, value, sub, icon }) => (
  <div className="flex min-w-0 flex-col items-start gap-3 rounded-2xl border border-line bg-surface p-4 shadow-card sm:flex-row sm:items-center sm:gap-4 sm:p-5">
    {icon && <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-xl sm:size-12 bg-amber/15 text-amber-ink">{icon}</span>}
    <div className="min-w-0"><p className="text-sm text-muted">{label}</p><p className="mt-0.5 truncate font-display text-3xl leading-tight tabular-nums">{value}</p>{sub && <p className="mt-0.5 truncate text-xs text-dim">{sub}</p>}</div>
  </div>
);
