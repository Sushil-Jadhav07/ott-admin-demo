const LOGO = "/imaxx/brand/imaxx-tv-logo.webp";

/**
 * The IMAXX TV logo (supplied PNG, served as a transparent WebP). It is one 1000px square, so these wrappers crop
 * out the part needed with CSS instead of keeping extra files.
 */
export function LogoCrop({ part, height, className = "" }) {
  const c = part === "icon" ? { w: 715, h: 715, x: 160, y: 15 } : { w: 735, h: 980, x: 160, y: 15 };
  return (
    <span aria-hidden className={`relative block shrink-0 overflow-hidden ${className}`} style={{ height, width: `calc(${height} * ${c.w / c.h})` }}>
      <img src={LOGO} alt="" className="absolute max-w-none" style={{ width: `${(1000 / c.w) * 100}%`, left: `-${(c.x / c.w) * 100}%`, top: `-${(c.y / c.h) * 100}%` }} />
    </span>
  );
}

/** Header lockup, identical in structure to the Viewer's: logo mark + condensed wordmark. Colours come from tokens so it reads in both themes. */
export function Brand() {
  return (
    <span className="inline-flex items-center gap-2 sm:gap-2.5">
      <LogoCrop part="icon" height="40px" />
      <span className="font-brand text-[22px] leading-none tracking-[0.07em] text-text sm:text-[26px]">IMAXX<span className="ml-1.5 text-amber-ink">ADMIN</span></span>
    </span>
  );
}
