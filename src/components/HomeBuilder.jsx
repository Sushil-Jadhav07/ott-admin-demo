import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { Button, ErrorState, Field, Input, Select, Skeleton, Switch, useToast } from "@/ui";
import { api, errMsg, useStaff } from "@/lib/client";
import { Card, PageHead } from "./ui";

const KINDS = ["continue", "recommended", "trending", "new", "top10", "upcoming", "category"];
const KIND_LABEL = { continue: "Continue watching", recommended: "Recommended", trending: "Trending", new: "New releases", top10: "Top 10", upcoming: "Coming soon", category: "Genre row", banner: "Banner", genres: "Genre chips" };
const STYLES = ["rain", "city", "desert", "sea", "abstract", "kids", "noir"] ;

export function HomeBuilder() {
  const qc = useQueryClient(); const { toast } = useToast(); const { can } = useStaff();
  const q = useQuery({ queryKey: ["home-config"], queryFn: api.getHome });
  const [cfg, setCfg] = useState(null); const [banners, setBanners] = useState([]);
  useEffect(() => { if (q.data) { setCfg(structuredClone(q.data.config)); setBanners(structuredClone(q.data.banners)); } }, [q.data]);
  const save = useMutation({ mutationFn: () => api.saveHome({ config: cfg, banners }), onSuccess: () => { toast("Home page saved"); qc.invalidateQueries({ queryKey: ["home-config"] }); }, onError: (e) => toast(errMsg(e), "bad") });
  if (q.isLoading || !cfg) return <Skeleton className="h-96" />;
  if (q.error) return <ErrorState message={errMsg(q.error)} onRetry={() => q.refetch()} />;
  const d = q.data; const edit = can("home.write");
  const rows = [...cfg.rows].sort((a, b) => a.order - b.order);
  const setRows = (r) => setCfg({ ...cfg, rows: r.map((x, i) => ({ ...x, order: i })) });
  const move = (i, dir) => { const r = [...rows]; const j = i + dir; if (j < 0 || j >= r.length) return; [r[i], r[j]] = [r[j], r[i]]; setRows(r); };
  const upd = (id, p) => setBanners(banners.map((b) => (b.id === id ? { ...b, ...p } : b)));
  const heroes = banners.filter((b) => b.kind === "hero"), promos = banners.filter((b) => b.kind === "promo");
  const addBanner = (kind) => setBanners([...banners, { id: `banner-${Date.now().toString(36)}`, kind, headline: "New banner", subtitle: "Add a short line", ctaLabel: "Watch now", ctaHref: "/browse", image: "", artHue: 210, artStyle: "city", order: banners.length, active: false }]);
  const BannerEditor = ({ b }) => (
    <li className="rounded-lg border border-line p-3" data-testid="banner-editor">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Headline">{(p) => <Input {...p} value={b.headline} onChange={(e) => upd(b.id, { headline: e.target.value })} />}</Field>
        <Field label="Linked title" hint="Used for the Play and More Info buttons">{(p) => <Select {...p} value={b.titleId ?? ""} onChange={(v) => upd(b.id, { titleId: v || undefined })} options={[{ value: "", label: "None" }, ...d.titles.map((t) => ({ value: t.id, label: t.name }))]} />}</Field>
        <Field label="Subtitle" className="sm:col-span-2">{(p) => <Input {...p} value={b.subtitle} onChange={(e) => upd(b.id, { subtitle: e.target.value })} />}</Field>
        <Field label="Button label">{(p) => <Input {...p} value={b.ctaLabel} onChange={(e) => upd(b.id, { ctaLabel: e.target.value })} />}</Field>
        <Field label="Button link">{(p) => <Input {...p} value={b.ctaHref} onChange={(e) => upd(b.id, { ctaHref: e.target.value })} />}</Field>
        <Field label="Art style">{(p) => <Select {...p} value={b.artStyle} onChange={(v) => upd(b.id, { artStyle: v  })} options={[...STYLES]} />}</Field>
        <Field label="Colour (0 to 360)">{(p) => <Input {...p} type="number" min={0} max={360} value={b.artHue} onChange={(e) => upd(b.id, { artHue: Number(e.target.value) })} />}</Field>
      </div>
      <div className="mt-3 flex items-center justify-between"><Switch checked={b.active} onChange={(v) => upd(b.id, { active: v })} label="Show on the home page" /><Button variant="ghost" size="sm" onClick={() => setBanners(banners.filter((x) => x.id !== b.id))}><Trash2 className="size-4" aria-hidden />Remove</Button></div>
    </li>
  );
  return (
    <>
      <PageHead title="Home page builder" sub="Control the hero, the Discover block, the order of rows and promo banners shown on the viewer home page." actions={edit && <Button onClick={() => save.mutate()} loading={save.isPending}>Save home page</Button>} />
      <div className="grid gap-4 xl:grid-cols-2">
        <Card title="Discover block">
          <div className="grid gap-3">
            <Field label="Large feature tile">{(p) => <Select {...p} value={cfg.discover.featureTitleId} onChange={(v) => setCfg({ ...cfg, discover: { ...cfg.discover, featureTitleId: v } })} options={d.titles.map((t) => ({ value: t.id, label: t.name }))} />}</Field>
            <Field label="Feature tile label">{(p) => <Input {...p} value={cfg.discover.featureLabel} onChange={(e) => setCfg({ ...cfg, discover: { ...cfg.discover, featureLabel: e.target.value } })} />}</Field>
            {cfg.discover.shortcuts.map((s, i) => <div key={s.kind} className="grid grid-cols-2 gap-2"><Field label={`${s.kind === "new" ? "New releases" : "Top 10"} label`}>{(p) => <Input {...p} value={s.label} onChange={(e) => setCfg({ ...cfg, discover: { ...cfg.discover, shortcuts: cfg.discover.shortcuts.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)) } })} />}</Field><Field label="Small text">{(p) => <Input {...p} value={s.sub} onChange={(e) => setCfg({ ...cfg, discover: { ...cfg.discover, shortcuts: cfg.discover.shortcuts.map((x, j) => (j === i ? { ...x, sub: e.target.value } : x)) } })} />}</Field></div>)}
          </div>
        </Card>
        <Card title="Row order" actions={edit && <Button size="sm" variant="secondary" onClick={() => setRows([...rows, { id: `row-${Date.now().toString(36)}`, kind: "category", title: "New genre row", genre: "Drama", order: rows.length, visible: true }])}><Plus className="size-4" aria-hidden />Add row</Button>}>
          <ol className="grid gap-2">{rows.map((r, i) => (
            <li key={r.id} className="flex flex-wrap items-center gap-2 rounded-lg border border-line p-2" data-testid="row-editor">
              <span className="flex"><Button size="sm" variant="ghost" aria-label={`Move ${r.title} up`} disabled={i === 0 || !edit} onClick={() => move(i, -1)}><ArrowUp className="size-4" /></Button><Button size="sm" variant="ghost" aria-label={`Move ${r.title} down`} disabled={i === rows.length - 1 || !edit} onClick={() => move(i, 1)}><ArrowDown className="size-4" /></Button></span>
              <Input aria-label="Row title" className="h-9 min-w-0 flex-1" value={r.title} onChange={(e) => setRows(rows.map((x) => (x.id === r.id ? { ...x, title: e.target.value } : x)))} />
              {r.kind === "category" ? <Select variant="compact" aria-label="Genre" className="w-32" value={r.genre ?? ""} onChange={(v) => setRows(rows.map((x) => (x.id === r.id ? { ...x, genre: v } : x)))} options={d.genres} /> : <span className="w-32 text-xs text-dim">{KIND_LABEL[r.kind] ?? r.kind}</span>}
              <input type="checkbox" aria-label={`Show ${r.title}`} className="size-5 accent-amber" checked={r.visible} onChange={(e) => setRows(rows.map((x) => (x.id === r.id ? { ...x, visible: e.target.checked } : x)))} />
              {r.kind === "category" && <Button size="sm" variant="ghost" aria-label={`Delete row ${r.title}`} onClick={() => setRows(rows.filter((x) => x.id !== r.id))}><Trash2 className="size-4" /></Button>}
            </li>))}</ol>
          <p className="mt-3 text-xs text-dim">Tick the box to show a row. Kinds: {KINDS.map((k) => KIND_LABEL[k]).join(", ")}.</p>
        </Card>
      </div>
      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <Card title="Hero banners" actions={edit && <Button size="sm" variant="secondary" onClick={() => addBanner("hero")}><Plus className="size-4" aria-hidden />Add hero</Button>}><ul className="grid gap-3">{heroes.map((b) => <BannerEditor key={b.id} b={b} />)}</ul></Card>
        <Card title="Promo banners" actions={edit && <Button size="sm" variant="secondary" onClick={() => addBanner("promo")}><Plus className="size-4" aria-hidden />Add promo</Button>}><ul className="grid gap-3">{promos.length ? promos.map((b) => <BannerEditor key={b.id} b={b} />) : <li className="text-sm text-muted">No promo banners.</li>}</ul></Card>
      </div>
    </>
  );
}
