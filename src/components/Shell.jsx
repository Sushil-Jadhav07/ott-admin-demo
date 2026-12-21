import { useQueryClient } from "@tanstack/react-query";
import { BarChart3, Clapperboard, CreditCard, Film, Gift, HardDrive, LayoutDashboard, LifeBuoy, LogOut, Menu, Radio, Settings, ShieldCheck, Users, UserCog, UserSquare2, X, Home } from "lucide-react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useEffect, useState } from "react";
import { Button, ErrorState, Skeleton, ThemeToggle } from "@/ui";
import { Brand } from "./Brand";
import { api, errMsg, useStaff } from "@/lib/client";

const NAV = [
  { href: "/", label: "Overview", icon: LayoutDashboard, perm: "analytics.read", group: "Insights" },
  { href: "/content?type=movie", label: "Movies", icon: Film, perm: "content.read", group: "Catalogue" },
  { href: "/content?type=series", label: "Series", icon: Clapperboard, perm: "content.read", group: "Catalogue" },
  { href: "/media", label: "Media library", icon: HardDrive, perm: "content.read", group: "Catalogue" },
  { href: "/home-builder", label: "Home page builder", icon: Home, perm: "home.write", group: "Catalogue" },
  { href: "/moderation", label: "Moderation", icon: ShieldCheck, perm: "moderation.write", group: "Community" },
  { href: "/creators", label: "Creators", icon: UserSquare2, perm: "creators.write", group: "Community" },
  { href: "/live", label: "Live streams", icon: Radio, perm: "live.write", group: "Community" },
  { href: "/users", label: "Users", icon: Users, perm: "users.read", group: "People" },
  { href: "/access", label: "Roles and audit", icon: UserCog, perm: "roles.write", group: "People" },
  { href: "/pricing", label: "Pricing and offers", icon: CreditCard, perm: "pricing.write", group: "Money" },
  { href: "/transactions", label: "Transactions", icon: BarChart3, perm: "finance.read", group: "Money" },
  { href: "/rewards", label: "Rewards and referrals", icon: Gift, perm: "rewards.write", group: "Money" },
  { href: "/support", label: "Notifications and support", icon: LifeBuoy, perm: "support.write", group: "Support" },
  { href: "/settings", label: "Settings", icon: Settings, perm: "settings.read", group: "System" },
];
/** The first nav page a staff member may open (used after sign-in and for denied pages). */
export const firstAllowed = (perms) => NAV.find((n) => perms.includes(n.perm))?.href ?? "/denied";
export const permForPath = (path) => {
  if (path === "/") return "analytics.read";
  const hit = NAV.filter((n) => n.href !== "/").find((n) => path === n.href.split("?")[0] || path.startsWith(n.href.split("?")[0] + "/"));
  return hit?.perm ?? null;
};

export function Shell({ children }) {
  const { pathname: path, search } = useLocation(); const navigate = useNavigate(); const qc = useQueryClient();
  const { me, loading, signedIn, can, error, refetch } = useStaff();
  const [open, setOpen] = useState(false);
  const isLogin = path === "/login";
  useEffect(() => { if (!loading && !signedIn && !isLogin) navigate("/login", { replace: true }); }, [loading, signedIn, isLogin, navigate]);
  useEffect(() => setOpen(false), [path]);
  if (isLogin) return <main id="main">{children}</main>;
  if (error) return <div className="mx-auto max-w-xl p-8"><ErrorState message={errMsg(error)} onRetry={() => refetch()} /></div>;
  if (loading || !signedIn || !me) return <div className="p-8"><Skeleton className="h-10 w-64" /><Skeleton className="mt-4 h-72" /></div>;
  const items = NAV.filter((n) => can(n.perm));
  const groups = [...new Set(items.map((i) => i.group))];
  const need = permForPath(path);
  const cur = (href) => { const [p, q] = href.split("?"); return p === "/" ? path === "/" : path.startsWith(p) && (!q || search.includes(q)); };
  const nav = (
    <nav aria-label="Admin sections" className="grid gap-5">
      {groups.map((g) => (
        <div key={g}><p className="px-3 pb-1 text-xs font-semibold text-dim">{g}</p>
          <ul className="grid gap-0.5">{items.filter((i) => i.group === g).map((i) => (
            <li key={i.href}><Link to={i.href} aria-current={cur(i.href) ? "page" : undefined} className={`flex h-10 items-center gap-2.5 rounded-lg px-3 text-sm transition-colors ${cur(i.href) ? "bg-amber/20 font-semibold text-amber-ink" : "text-muted hover:bg-text/6 hover:text-text"}`}><i.icon className="size-[18px]" aria-hidden />{i.label}</Link></li>))}</ul></div>))}
    </nav>
  );
  const initials = me.staff.name.split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
  const signOut = async () => { await api.logout(); qc.clear(); navigate("/login", { replace: true }); };
  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-line bg-sidebar/95 px-4 backdrop-blur lg:px-6">
        <button aria-label="Open menu" aria-expanded={open} onClick={() => setOpen(true)} className="grid size-10 place-items-center rounded-md hover:bg-text/10 lg:hidden"><Menu className="size-5" /></button>
        <Link to="/" aria-label="IMAXX Admin home" className="rounded-md"><Brand /></Link>
        <div className="ml-auto flex items-center gap-3">
          <ThemeToggle />
          <div className="flex items-center gap-2.5">
            <span aria-hidden className="grid size-9 place-items-center rounded-full bg-amber/20 text-sm font-bold text-amber-ink">{initials}</span>
            <span className="hidden text-sm leading-tight md:block"><span className="block font-medium">{me.staff.name}</span><span className="block text-xs text-dim">{me.role.name}</span></span>
          </div>
        </div>
      </header>
      {open && <div className="fixed inset-0 z-40 lg:hidden"><button aria-label="Close menu" className="absolute inset-0 bg-black/70" onClick={() => setOpen(false)} /><div className="scrollbar-none absolute inset-y-0 left-0 w-72 overflow-y-auto border-r border-line bg-sidebar p-4"><button aria-label="Close menu" onClick={() => setOpen(false)} className="mb-3 grid size-9 place-items-center rounded-md hover:bg-text/10"><X className="size-5" /></button>{nav}
        <Button variant="ghost" size="sm" className="mt-6" onClick={signOut}><LogOut className="size-4" aria-hidden />Sign out</Button></div></div>}
      <div className="lg:grid lg:grid-cols-[16rem_1fr]">
        <aside className="scrollbar-none sticky top-16 hidden h-[calc(100dvh-4rem)] overflow-y-auto border-r border-line bg-sidebar p-4 lg:block">
          {nav}
          <div className="mt-8 border-t border-line pt-4 text-sm"><p className="px-3 font-medium" data-testid="staff-name">{me.staff.name}</p><p className="px-3 text-xs text-dim">{me.role.name}{me.creator ? ` · ${me.creator.name}` : ""}</p>
            <Button variant="ghost" size="sm" className="mt-2" onClick={signOut}><LogOut className="size-4" aria-hidden />Sign out</Button></div>
        </aside>
        <main id="main" className="min-w-0 p-4 sm:p-6 lg:p-8">
          {need && !can(need) ? <div className="mx-auto max-w-lg py-16"><ErrorState title="You do not have access to this page" message={`The ${me.role.name} role does not include "${need}". Ask a Super admin to change your role.`} /><Link to={firstAllowed(me.permissions)} className="mt-4 inline-block text-amber-ink hover:underline">Go to a page you can open</Link></div> : children}
        </main>
      </div>
    </div>
  );
}
