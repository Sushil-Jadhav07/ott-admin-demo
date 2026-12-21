import { cn } from "./cn";

/** Small pill switch for a handful of exclusive options (7D / 30D / 90D). value may match none (custom range). */
export function Segmented({ label, value, onChange, options, className }) {
  return (
    <div role="radiogroup" aria-label={label} className={cn("inline-flex items-center gap-0.5 rounded-full border border-line bg-surface p-0.5", className)}>
      {options.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={value === o.value} aria-label={o.aria} onClick={() => onChange(o.value)}
          className={cn("h-9 rounded-full px-3.5 text-sm font-medium transition-colors", value === o.value ? "bg-amber text-on-amber shadow-sm" : "text-muted hover:text-text")}>{o.label}</button>
      ))}
    </div>
  );
}
