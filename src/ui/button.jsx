import { forwardRef } from "react";
import { Loader2 } from "lucide-react";
import { cn } from "./cn";

const base = "inline-flex items-center justify-center gap-2 rounded-md font-semibold whitespace-nowrap select-none transition-colors disabled:opacity-50 disabled:pointer-events-none";
const variants = {
  primary: "bg-amber text-on-amber hover:bg-amber-hover active:bg-amber-deep",
  secondary: "bg-surface-3 text-text hover:bg-surface-2 hover:border-amber/40 border border-line",
  outline: "border border-text/40 text-text hover:bg-text/10",
  ghost: "text-muted hover:text-text hover:bg-text/8",
  danger: "bg-bad/15 text-bad border border-bad/40 hover:bg-bad/25",
};
const sizes = { sm: "h-8 px-3 text-[13px]", md: "h-10 px-4 text-sm", lg: "h-12 px-6 text-base" };

/** Class string so links (next/link) can look like buttons. */
export const buttonClass = (variant = "primary", size = "md", extra) => cn(base, variants[variant], sizes[size], extra);

export const Button = forwardRef(function Button({ variant = "primary", size = "md", loading, className, children, disabled, type = "button", ...rest }, ref) {
  return (
    <button ref={ref} type={type} disabled={disabled || loading} aria-busy={loading || undefined} className={cn(buttonClass(variant, size), className)} {...rest}>
      {loading && <Loader2 className="size-4 animate-spin" aria-hidden />}
      {children}
    </button>
  );
});
