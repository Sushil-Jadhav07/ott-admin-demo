import { cn } from "./cn";

export function Table({ children, className, caption, tableClassName }) {
  return (
    <div className={cn("relative overflow-x-auto rounded-lg border border-line", className)}>
      <table className={cn("w-full min-w-[40rem] border-collapse text-left text-sm", tableClassName)}>{caption && <caption className="sr-only">{caption}</caption>}{children}</table>
    </div>
  );
}
export const THead = ({ children }) => <thead className="bg-surface-2 text-[12px] font-semibold text-muted"><tr>{children}</tr></thead>;
export const Th = ({ className, ...p }) => <th scope="col" className={cn("px-3 py-2.5 font-semibold", className)} {...p} />;
export const Tr = ({ className, ...p }) => <tr className={cn("border-t border-line-soft hover:bg-text/[0.04]", className)} {...p} />;
export const Td = ({ className, ...p }) => <td className={cn("px-3 py-2.5 align-middle", className)} {...p} />;
