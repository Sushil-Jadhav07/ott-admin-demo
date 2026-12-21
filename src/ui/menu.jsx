import { ChevronDown } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { cn } from "./cn";

/** Button + popup list of actions, built from divs. Escape closes, arrow keys move, Tab leaves. */
export function Menu({ trigger, items, align = "right", className }) {
  const [open, setOpen] = useState(false); const id = useId();
  const root = useRef(null); const btn = useRef(null); const list = useRef(null);
  useEffect(() => {
    if (!open) return;
    const away = (e) => { if (!root.current?.contains(e.target)) setOpen(false); };
    document.addEventListener("pointerdown", away);
    list.current?.querySelector("[role=menuitem]")?.focus();
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);
  const onKey = (e) => {
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); setOpen(false); btn.current?.focus(); return; }
    if (e.key === "Tab") { setOpen(false); return; }
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp" && e.key !== "Home" && e.key !== "End") return;
    e.preventDefault();
    const els = [...(list.current?.querySelectorAll("[role=menuitem]") ?? [])]; if (!els.length) return;
    const i = els.indexOf(document.activeElement);
    els[e.key === "Home" ? 0 : e.key === "End" ? els.length - 1 : (i + (e.key === "ArrowDown" ? 1 : -1) + els.length) % els.length].focus();
  };
  const itemCls = "flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-text/90 transition-colors hover:bg-amber/12 hover:text-text focus-visible:bg-amber/12 focus-visible:outline-none";
  return (
    <div ref={root} className={cn("relative", className)} onKeyDown={onKey}>
      <button ref={btn} type="button" aria-haspopup="menu" aria-expanded={open} aria-controls={open ? id : undefined} onClick={() => setOpen((v) => !v)}
        className="inline-flex h-10 items-center gap-2 rounded-lg bg-amber px-4 text-sm font-semibold text-on-amber shadow-sm transition-colors hover:bg-amber-hover">
        {trigger}<ChevronDown aria-hidden className={cn("size-4 transition-transform duration-150", open && "rotate-180")} />
      </button>
      {open && (
        <div ref={list} id={id} role="menu" className={cn("absolute top-full z-50 mt-2 min-w-52 rounded-xl border border-line bg-surface-2 p-1.5 shadow-pop animate-[imaxx-pop_.14s_ease-out]", align === "right" ? "right-0" : "left-0")}>
          {items.map((it) => it.href
            ? <a key={it.label} role="menuitem" href={it.href} onClick={() => setOpen(false)} className={itemCls}>{it.icon}{it.label}</a>
            : <button key={it.label} type="button" role="menuitem" onClick={() => { setOpen(false); it.onSelect?.(); }} className={itemCls}>{it.icon}{it.label}</button>)}
        </div>
      )}
    </div>
  );
}
