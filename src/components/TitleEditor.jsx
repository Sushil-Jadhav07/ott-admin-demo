import { zodResolver } from "@hookform/resolvers/zod";
import { AGE_RATINGS, GENRES, LANGUAGES, TitleInput } from "@/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, ArrowLeft, CalendarClock, CloudDownload, Plus, Trash2, Upload } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { useEffect, useRef, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { Badge, Button, ConfirmDialog, Dialog, ErrorState, Field, Input, Notice, Select, Skeleton, statusTone, Switch, Table, Td, Textarea, Th, THead, Tr, useToast } from "@/ui";
import { api, errMsg, fmtDateTime, toLocalInput, useStaff } from "@/lib/client";
import { Card, PageHead } from "./ui";

const STYLES = ["rain", "city", "desert", "sea", "abstract", "kids", "noir"] ;
const ASPECTS = ["16:9", "2.39:1", "4:3", "9:16", "1:1"]; const AUDIO_TYPES = ["Stereo", "5.1 Surround", "Dolby Atmos (native device only)"];
const num = (v) => (v === "" || v == null ? undefined : Number(v));

function CheckGroup({ label, options, value, onChange }) {
  return (
    <fieldset className="grid gap-1.5"><legend className="text-[13px] font-medium text-muted">{label}</legend>
      <div className="flex flex-wrap gap-1.5">{options.map((o) => { const on = value.includes(o); return <label key={o} className={`inline-flex h-8 cursor-pointer items-center rounded-full border px-3 text-sm has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-amber ${on ? "border-amber bg-amber/15 text-amber-ink" : "border-line text-muted"}`}><input type="checkbox" className="sr-only" checked={on} onChange={() => onChange(on ? value.filter((x) => x !== o) : [...value, o])} />{o}</label>; })}</div></fieldset>
  );
}

/** Optional: base URL of a Viewer deployment that reads the same catalogue (for the "open title page" link). */
const viewerUrl = (import.meta.env.VITE_VIEWER_URL ?? "").replace(/\/$/, "");

export function TitleEditor({ id }) {
  const qc = useQueryClient(); const navigate = useNavigate(); const { toast } = useToast(); const { can } = useStaff();
  const q = useQuery({ queryKey: ["title", id], queryFn: () => api.getTitle(id), retry: false });
  const media = useQuery({ queryKey: ["media"], queryFn: api.listMedia });
  const f = useForm({ resolver: zodResolver(TitleInput)  });
  const [dlg, setDlg] = useState(null);
  const [when, setWhen] = useState(toLocalInput()); const [epEdit, setEpEdit] = useState(null);
  useEffect(() => { if (q.data) f.reset(q.data.title); }, [q.data, f]);
  const refresh = () => { qc.invalidateQueries({ queryKey: ["title", id] }); qc.invalidateQueries({ queryKey: ["titles"] }); };
  const save = useMutation({ mutationFn: (v) => api.updateTitle(id, v ), onSuccess: () => { toast("Saved"); refresh(); }, onError: (e) => toast(errMsg(e), "bad") });
  const publish = useMutation({ mutationFn: () => api.publishTitle(id), onSuccess: (r) => { toast(r.message); refresh(); }, onError: (e) => toast(errMsg(e), "bad") });
  const art = useMutation({ mutationFn: async ({ file, field }) => { const fd = new FormData(); fd.set("file", file); fd.set("kind", "image"); const r = await api.uploadMedia(fd); f.setValue(field, r.url, { shouldDirty: true }); }, onError: (e) => toast(errMsg(e), "bad"), onSuccess: () => toast("Artwork uploaded. Save to apply.") });
  const saveEp = useMutation({ mutationFn: (e) => (e.id ? api.updateEpisode(e.id, e) : api.createEpisode(id, e)), onSuccess: () => { setEpEdit(null); refresh(); toast("Episode saved"); }, onError: (e) => toast(errMsg(e), "bad") });
  const delEp = useMutation({ mutationFn: api.deleteEpisode, onSuccess: () => { refresh(); toast("Episode deleted"); } });
  const dirty = Object.keys(f.formState.dirtyFields).length > 0; // isDirty also trips on unregistered keys, so use per-field state
  const w = f.watch(); const poster = useRef(null); const back = useRef(null);
  if (q.isLoading) return <Skeleton className="h-96" />;
  if (q.error) return <ErrorState message={errMsg(q.error)} onRetry={() => q.refetch()} />;
  const d = q.data; const t = d.title; const err = f.formState.errors;
  const vids = (media.data?.items ?? []).filter((m) => m.kind === "video");
  return (
    <>
      <Link to={`/content?type=${t.type}`} className="mb-3 inline-flex items-center gap-1 text-sm text-muted hover:text-text"><ArrowLeft className="size-4" aria-hidden />{t.type === "movie" ? "Movies" : "Series"}</Link>
      <PageHead title={t.name} sub={`Last updated ${fmtDateTime(t.updatedAt)}`} actions={<><Badge tone={statusTone(t.status)}>{t.status}</Badge></>} />
      <div className="grid gap-4 xl:grid-cols-[1fr_22rem]">
        <form onSubmit={f.handleSubmit((v) => save.mutate(v), () => toast("Fix the highlighted fields", "bad"))} className="grid gap-4" noValidate aria-label="Title details">
          <Card title="Basics" actions={can("content.write") && <Button type="button" size="sm" variant="secondary" onClick={() => setDlg("tmdb")}><CloudDownload className="size-4" aria-hidden />Import from TMDB</Button>}>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Name" error={err.name?.message} className="sm:col-span-2">{(p) => <Input {...p} {...f.register("name")} />}</Field>
              <Field label="Tagline" className="sm:col-span-2">{(p) => <Input {...p} {...f.register("tagline")} />}</Field>
              <Field label="Synopsis" error={err.synopsis?.message} className="sm:col-span-2">{(p) => <Textarea {...p} rows={4} {...f.register("synopsis")} />}</Field>
              <Field label="Year" error={err.year?.message}>{(p) => <Input {...p} type="number" {...f.register("year", { valueAsNumber: true })} />}</Field>
              <Field label={t.type === "movie" ? "Runtime (minutes)" : "Typical episode length (minutes)"} error={err.runtimeMin?.message}>{(p) => <Input {...p} type="number" {...f.register("runtimeMin", { valueAsNumber: true })} />}</Field>
              <Field label="Age rating" error={err.ageRating?.message}>{(p) => <Controller control={f.control} name="ageRating" render={({ field }) => <Select {...p} value={String(field.value)} onChange={(v) => field.onChange(Number(v))} options={AGE_RATINGS.map((a) => ({ value: String(a), label: a === 0 ? "U (all ages)" : `${a}+` }))} />} />}</Field>
              <Field label="Director or showrunner">{(p) => <Input {...p} {...f.register("director")} />}</Field>
              <Field label="Original language">{(p) => <Controller control={f.control} name="language" render={({ field }) => <Select {...p} value={field.value} onChange={field.onChange} options={[...LANGUAGES]} />} />}</Field>
              <div className="flex items-end"><Controller control={f.control} name="kids" render={({ field }) => <Switch checked={!!field.value} onChange={field.onChange} label="Kids title" description="Shown on Kids profiles if the age rating allows" />} /></div>
              <div className="sm:col-span-2"><Controller control={f.control} name="genres" render={({ field }) => <CheckGroup label="Genres" options={GENRES} value={field.value ?? []} onChange={field.onChange} />} />{err.genres && <p role="alert" className="mt-1 text-xs text-bad">{err.genres.message}</p>}</div>
            </div>
          </Card>
          <Card title="Languages, audio and video format">
            <div className="grid gap-4">
              <Controller control={f.control} name="audioLanguages" render={({ field }) => <CheckGroup label="Audio languages (must match the tracks in the attached media)" options={LANGUAGES} value={field.value ?? []} onChange={field.onChange} />} />
              <Controller control={f.control} name="subtitleLanguages" render={({ field }) => <CheckGroup label="Subtitle languages (each needs an approved subtitle file before publishing)" options={LANGUAGES} value={field.value ?? []} onChange={field.onChange} />} />
              <Controller control={f.control} name="aspectRatios" render={({ field }) => <CheckGroup label="Aspect ratios" options={ASPECTS} value={field.value ?? []} onChange={field.onChange} />} />
              <Controller control={f.control} name="audioTypes" render={({ field }) => <CheckGroup label="Audio formats (labels only; the browser plays stereo)" options={AUDIO_TYPES} value={field.value ?? []} onChange={field.onChange} />} />
              <div className="grid gap-3 sm:grid-cols-2"><Field label="Intro starts at (seconds)">{(p) => <Input {...p} type="number" step="0.1" {...f.register("introStartSec", { setValueAs: num })} />}</Field><Field label="Intro ends at (seconds)">{(p) => <Input {...p} type="number" step="0.1" {...f.register("introEndSec", { setValueAs: num })} />}</Field></div>
            </div>
          </Card>
          <Card title="Access and pricing">
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Who can watch" className="sm:col-span-3">{(p) => <Controller control={f.control} name="access" render={({ field }) => <Select {...p} value={field.value} onChange={field.onChange} options={[{ value: "free", label: "Free for everyone" }, { value: "subscription", label: "Subscribers (plan required)" }, { value: "rent_buy", label: "Rent or buy (pay per title)" }]} />} />}</Field>
              {w.access === "rent_buy" && <>
                <Field label="Rent price (₹)" error={err.rentPrice?.message}>{(p) => <Input {...p} type="number" {...f.register("rentPrice", { setValueAs: num })} />}</Field>
                <Field label="Buy price (₹)" error={err.buyPrice?.message}>{(p) => <Input {...p} type="number" {...f.register("buyPrice", { setValueAs: num })} />}</Field>
                <Field label="Rental window (hours)" hint="Starts when payment succeeds">{(p) => <Input {...p} type="number" {...f.register("rentHours", { valueAsNumber: true })} />}</Field></>}
              <div className="sm:col-span-3"><Controller control={f.control} name="downloadable" render={({ field }) => <Switch checked={!!field.value} onChange={field.onChange} label="Allow downloads" description="Only turn on when the rights holder allows offline viewing" />} /></div>
            </div>
          </Card>
          <Card title="Artwork">
            <div className="grid gap-4 sm:grid-cols-[8rem_1fr]"><img src={w.poster || t.poster} alt="Poster preview" className="w-32 rounded-lg" />
              <div className="grid gap-3"><div className="grid gap-3 sm:grid-cols-2"><Field label="Generated art style">{(p) => <Controller control={f.control} name="artStyle" render={({ field }) => <Select {...p} value={field.value} onChange={field.onChange} options={[...STYLES]} />} />}</Field><Field label="Colour (0 to 360)">{(p) => <Input {...p} type="number" min={0} max={360} {...f.register("artHue", { valueAsNumber: true })} />}</Field></div>
                <p className="text-xs text-dim">Changing style or colour regenerates the original poster and backdrop when you save. Or upload your own (PNG, JPG or WebP, under 3 MB).</p>
                <div className="flex flex-wrap gap-2">{([["poster", poster], ["backdrop", back]] ).map(([k, ref]) => <span key={k}><input ref={ref} type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" aria-label={`Upload ${k}`} onChange={(e) => { const fl = e.target.files?.[0]; if (fl) art.mutate({ file: fl, field: k }); e.target.value = ""; }} /><Button type="button" variant="secondary" size="sm" loading={art.isPending} onClick={() => ref.current?.click()}><Upload className="size-4" aria-hidden />Upload {k}</Button></span>)}</div></div></div>
          </Card>
          {t.type === "movie" && <Card title="Video">
            <div className="grid gap-3 sm:grid-cols-2"><Field label="Main video" hint="Pick from the media library">{(p) => <Controller control={f.control} name="mediaId" render={({ field }) => <Select {...p} value={field.value ?? ""} onChange={(v) => field.onChange(v || undefined)} options={[{ value: "", label: "None attached" }, ...vids.map((m) => ({ value: m.id, label: `${m.name} (${m.renditions.map((r) => r.label).join(", ")})` }))]} />} />}</Field>
              <Field label="Trailer">{(p) => <Controller control={f.control} name="trailerMediaId" render={({ field }) => <Select {...p} value={field.value ?? ""} onChange={(v) => field.onChange(v || undefined)} options={[{ value: "", label: "None" }, ...vids.map((m) => ({ value: m.id, label: m.name }))]} />} />}</Field></div></Card>}
          {can("content.write") && <div className="sticky bottom-3 z-10 flex justify-end gap-2 rounded-xl border border-line bg-bg/95 p-3 backdrop-blur"><Button type="button" variant="ghost" onClick={() => f.reset(t)} disabled={!dirty}>Discard changes</Button><Button type="submit" loading={save.isPending} disabled={!dirty}>Save changes</Button></div>}
        </form>

        <div className="grid content-start gap-4">
          <Card title="Publishing">
            <p className="text-sm text-muted">Status: <Badge tone={statusTone(t.status)}>{t.status}</Badge>{t.status === "scheduled" && ` goes live ${fmtDateTime(t.publishAt)}`}</p>
            {t.moderation && <Notice tone="warn" className="mt-3" title={`Moderation: ${t.moderation.by}`}>{t.moderation.reason}</Notice>}
            {d.problems.length > 0 ? <ul className="mt-3 grid gap-1.5" aria-label="Problems to fix before publishing">{d.problems.map((p) => <li key={p} className="flex gap-2 text-sm text-warn"><AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />{p}</li>)}</ul> : <p className="mt-3 text-sm text-ok">Ready to publish.</p>}
            <div className="mt-4 grid gap-2">
              {can("content.write") && t.status !== "published" && <Button onClick={() => publish.mutate()} loading={publish.isPending} disabled={dirty}>{can("content.publish") ? "Publish now" : "Submit for review"}</Button>}
              {can("content.publish") && t.status !== "published" && <Button variant="secondary" onClick={() => { setWhen(toLocalInput()); setDlg("schedule"); }} disabled={dirty}><CalendarClock className="size-4" aria-hidden />Schedule</Button>}
              {can("content.publish") && t.status === "published" && <Button variant="danger" onClick={() => setDlg("unpublish")}>Unpublish</Button>}
              {dirty && <p className="text-xs text-dim">Save your changes first.</p>}
              {can("content.write") && t.status !== "published" && <Button variant="ghost" onClick={() => setDlg("delete")}><Trash2 className="size-4" aria-hidden />Delete title</Button>}
            </div>
            {t.status === "published" && (viewerUrl ? <p className="mt-3 text-xs text-dim">Viewer site: <a className="text-amber-ink underline" href={`${viewerUrl}/title/${t.id}`} target="_blank" rel="noreferrer">open title page</a></p> : <p className="mt-3 text-xs text-dim">Published in this demo. Set NEXT_PUBLIC_VIEWER_URL to link to a Viewer deployment that reads the same catalogue.</p>)}
          </Card>
          {d.subtitles.length > 0 && <Card title="Subtitles on the attached video"><ul className="grid gap-1.5 text-sm">{d.subtitles.map((s) => <li key={s.id} className="flex items-center justify-between"><span>{s.label}{s.ai && " (AI draft)"}</span><Badge tone={s.status === "approved" ? "ok" : "warn"}>{s.status}</Badge></li>)}</ul><Link className="mt-2 inline-block text-sm text-amber-ink hover:underline" href="/media">Review in media library</Link></Card>}
        </div>
      </div>

      {t.type === "series" && (
        <section className="mt-6" aria-labelledby="eps-h">
          <div className="mb-3 flex items-center justify-between"><h2 id="eps-h" className="font-display text-3xl">Seasons and episodes</h2>{can("content.write") && <Button size="sm" onClick={() => setEpEdit({ season: d.episodes.at(-1)?.season ?? 1, number: (d.episodes.filter((e) => e.season === (d.episodes.at(-1)?.season ?? 1)).length || 0) + 1, name: "", synopsis: "", durationMin: 40, status: "draft" })}><Plus className="size-4" aria-hidden />Add episode</Button>}</div>
          {d.episodes.length === 0 ? <Notice tone="warn">A series needs at least one published episode with video before it can be published.</Notice> : (
            <Table caption="Episodes"><THead><Th>Season</Th><Th>No.</Th><Th>Name</Th><Th>Video</Th><Th>Status</Th><Th><span className="sr-only">Actions</span></Th></THead><tbody>
              {d.episodes.map((e) => <Tr key={e.id}><Td>{e.season}</Td><Td>{e.number}</Td><Td>{e.name}</Td><Td className="text-muted">{vids.find((m) => m.id === e.mediaId)?.name ?? <span className="text-warn">None</span>}</Td><Td><Badge tone={statusTone(e.status)}>{e.status}</Badge></Td>
                <Td className="text-right">{can("content.write") && <><Button size="sm" variant="ghost" onClick={() => setEpEdit(e)}>Edit</Button><Button size="sm" variant="ghost" aria-label={`Delete episode ${e.name}`} onClick={() => delEp.mutate(e.id)}><Trash2 className="size-4" /></Button></>}</Td></Tr>)}</tbody></Table>)}
        </section>)}

      <Dialog open={!!epEdit} onClose={() => setEpEdit(null)} title={epEdit?.id ? "Edit episode" : "Add episode"} footer={<><Button variant="ghost" onClick={() => setEpEdit(null)}>Cancel</Button><Button loading={saveEp.isPending} onClick={() => epEdit && saveEp.mutate(epEdit)}>Save episode</Button></>}>
        {epEdit && <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Season">{(p) => <Input {...p} type="number" min={1} value={epEdit.season ?? 1} onChange={(e) => setEpEdit({ ...epEdit, season: Number(e.target.value) })} />}</Field>
          <Field label="Episode number">{(p) => <Input {...p} type="number" min={1} value={epEdit.number ?? 1} onChange={(e) => setEpEdit({ ...epEdit, number: Number(e.target.value) })} />}</Field>
          <Field label="Name" className="sm:col-span-2">{(p) => <Input {...p} value={epEdit.name ?? ""} onChange={(e) => setEpEdit({ ...epEdit, name: e.target.value })} />}</Field>
          <Field label="Synopsis" className="sm:col-span-2">{(p) => <Textarea {...p} rows={2} value={epEdit.synopsis ?? ""} onChange={(e) => setEpEdit({ ...epEdit, synopsis: e.target.value })} />}</Field>
          <Field label="Length (minutes)">{(p) => <Input {...p} type="number" value={epEdit.durationMin ?? 40} onChange={(e) => setEpEdit({ ...epEdit, durationMin: Number(e.target.value) })} />}</Field>
          <Field label="Status">{(p) => <Select {...p} value={epEdit.status ?? "draft"} onChange={(v) => setEpEdit({ ...epEdit, status: v  })} options={[{ value: "draft", label: "Draft" }, { value: "published", label: "Published" }]} />}</Field>
          <Field label="Video" className="sm:col-span-2">{(p) => <Select {...p} value={epEdit.mediaId ?? ""} onChange={(v) => setEpEdit({ ...epEdit, mediaId: v || undefined })} options={[{ value: "", label: "None" }, ...vids.map((m) => ({ value: m.id, label: m.name }))]} />}</Field></div>}
      </Dialog>
      <ConfirmDialog open={dlg === "unpublish"} onClose={() => setDlg(null)} title={`Unpublish ${t.name}?`} description="Viewers can no longer find or play it, and anyone watching is stopped at their next check-in." confirmLabel="Unpublish" danger requireReason reasonLabel="Reason (saved in the audit log)" onConfirm={async (reason) => { await api.unpublishTitle(id, reason ?? ""); toast("Unpublished"); refresh(); }} />
      <ConfirmDialog open={dlg === "delete"} onClose={() => setDlg(null)} title={`Delete ${t.name}?`} description="This removes the title and its episodes. It cannot be undone." confirmLabel="Delete title" danger onConfirm={async () => { await api.deleteTitle(id); toast("Title deleted"); qc.invalidateQueries({ queryKey: ["titles"] }); navigate(`/content?type=${t.type}`); }} />
      <Dialog open={dlg === "schedule"} onClose={() => setDlg(null)} title="Schedule publishing" description="The title publishes by itself at this time (checked whenever the catalogue is loaded)." footer={<><Button variant="ghost" onClick={() => setDlg(null)}>Cancel</Button><Button onClick={async () => { try { await api.scheduleTitle(id, new Date(when).toISOString()); toast("Scheduled"); setDlg(null); refresh(); } catch (e) { toast(errMsg(e), "bad"); } }}>Schedule</Button></>}>
        <Field label="Publish at">{(p) => <Input {...p} type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />}</Field></Dialog>
      <TmdbDialog open={dlg === "tmdb"} onClose={() => setDlg(null)} onPick={(it) => { f.setValue("name", it.name, { shouldDirty: true }); f.setValue("synopsis", it.synopsis || w.synopsis, { shouldDirty: true }); f.setValue("year", it.year || w.year, { shouldDirty: true }); if (it.genres.length) f.setValue("genres", it.genres.filter((g) => GENRES.includes(g)).length ? it.genres.filter((g) => GENRES.includes(g)) : w.genres, { shouldDirty: true }); setDlg(null); toast("Metadata imported. Review it, then save."); }} />
    </>
  );
}

function TmdbDialog({ open, onClose, onPick }) {
  const [text, setText] = useState(""); const [go, setGo] = useState("");
  const q = useQuery({ queryKey: ["tmdb", go], queryFn: () => api.tmdbSearch(go), enabled: open && go.length > 1 });
  return (
    <Dialog open={open} onClose={onClose} title="Import metadata from TMDB" description="Read-only lookup. Only text fields are copied; artwork stays the original IMAXX art. Falls back to sample data when TMDB is not configured." className="max-w-2xl">
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); setGo(text.trim()); }}><Input aria-label="Search TMDB" placeholder="Search a movie or series" value={text} onChange={(e) => setText(e.target.value)} autoFocus /><Button type="submit">Search</Button></form>
      {q.isFetching && <Skeleton className="mt-3 h-24" />}{q.error && <p role="alert" className="mt-3 text-sm text-bad">{errMsg(q.error)}</p>}
      {q.data && <><p className="mt-3 text-xs text-dim">{q.data.source === "tmdb" ? "Results from TMDB." : `Sample results. ${q.data.note ?? ""}`}</p>
        <ul className="mt-2 grid max-h-72 gap-2 overflow-y-auto">{q.data.items.length === 0 && <li className="text-sm text-muted">No matches.</li>}{q.data.items.map((it) => <li key={it.externalId}><button onClick={() => onPick(it)} className="w-full rounded-lg border border-line p-3 text-left hover:border-amber"><span className="font-medium">{it.name}</span> <span className="text-sm text-muted">{it.year} · {it.type}</span><span className="mt-1 line-clamp-2 block text-sm text-muted">{it.synopsis}</span></button></li>)}</ul></>}
    </Dialog>
  );
}
