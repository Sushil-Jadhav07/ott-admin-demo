import { LANGUAGES } from "@/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, FileVideo, Link2, Sparkles, Trash2, Upload } from "lucide-react";
import { useRef, useState } from "react";
import { Badge, Button, ConfirmDialog, Dialog, EmptyState, ErrorState, Field, Input, Notice, Select, Skeleton, statusTone, Textarea, useToast } from "@/ui";
import { api, errMsg, fmtDate, useStaff } from "@/lib/client";

import { Card, PageHead } from "./ui";

/** Reads real dimensions and duration in the browser so renditions are never invented. */
function probeVideo(file) {
  return new Promise((resolve) => {
    const v = document.createElement("video"); const url = URL.createObjectURL(file); v.preload = "metadata";
    const done = (r) => { URL.revokeObjectURL(url); resolve(r); };
    v.onloadedmetadata = () => done({ width: v.videoWidth, height: v.videoHeight, durationSec: Math.round(v.duration || 0) });
    v.onerror = () => done({ width: 0, height: 0, durationSec: 0 }); v.src = url;
  });
}
const ts = (s) => { const m = Math.floor(s / 60); return `${m}:${(s - m * 60).toFixed(1).padStart(4, "0")}`; };

export function MediaLibrary() {
  const qc = useQueryClient(); const { toast } = useToast(); const { can } = useStaff();
  const q = useQuery({ queryKey: ["media"], queryFn: api.listMedia, refetchInterval: 6000 });
  const file = useRef(null);
  const [url, setUrl] = useState(""); const [del, setDel] = useState(null); const [subs, setSubs] = useState(null);
  const refresh = () => qc.invalidateQueries({ queryKey: ["media"] });
  const upload = useMutation({
    mutationFn: async (f) => { const p = await probeVideo(f); const fd = new FormData(); fd.set("file", f); fd.set("kind", "video"); fd.set("name", f.name); fd.set("width", String(p.width)); fd.set("height", String(p.height)); fd.set("durationSec", String(p.durationSec)); return api.uploadMedia(fd); },
    onSuccess: (m) => { toast(m.validation.status === "valid" ? "Uploaded and validated" : "Uploaded, but validation found problems", m.validation.status === "valid" ? "ok" : "bad"); refresh(); }, onError: (e) => toast(errMsg(e), "bad"),
  });
  const link = useMutation({ mutationFn: () => api.linkMedia({ url }), onSuccess: (m) => { toast(m.validation.status === "valid" ? "Link checked" : "Link has problems", m.validation.status === "valid" ? "ok" : "bad"); setUrl(""); refresh(); }, onError: (e) => toast(errMsg(e), "bad") });
  const ms = q.data?.items ?? []; const live = subs ? ms.find((m) => m.id === subs.id) ?? subs : null;
  return (
    <>
      <PageHead title="Media library" sub="Video files for titles, episodes and live streams. Uploads are checked before they are saved." />
      {can("media.write") && (
        <Card className="mb-6" title="Add media">
          <div className="grid gap-4 md:grid-cols-2">
            <div><input ref={file} type="file" accept="video/mp4,video/webm,.mp4,.webm,.m4v" className="sr-only" aria-label="Choose a video file" onChange={(e) => { const f = e.target.files?.[0]; if (f) upload.mutate(f); e.target.value = ""; }} />
              <Button onClick={() => file.current?.click()} loading={upload.isPending}><Upload className="size-4" aria-hidden />Upload a video</Button><p className="mt-2 text-xs text-dim">MP4 or WebM, up to 60 MB. The browser reads the real size and length. Transcoding to other qualities is simulated, so only the uploaded quality is playable.</p></div>
            <form onSubmit={(e) => { e.preventDefault(); if (url) link.mutate(); }} className="flex items-end gap-2"><Field label="Or check a video URL" className="flex-1">{(p) => <Input {...p} type="url" placeholder="https://example.com/video.mp4" value={url} onChange={(e) => setUrl(e.target.value)} />}</Field><Button type="submit" variant="secondary" loading={link.isPending} disabled={!url}><Link2 className="size-4" aria-hidden />Check</Button></form>
          </div></Card>)}
      {q.isLoading ? <Skeleton className="h-64" /> : q.error ? <ErrorState message={errMsg(q.error)} onRetry={() => q.refetch()} /> : !ms.length ? <EmptyState title="No media yet">Upload a video to get started.</EmptyState> : (
        <ul className="grid gap-3" aria-label="Media assets">{ms.map((m) => (
          <li key={m.id} className="rounded-xl border border-line bg-surface p-4" data-testid="media-row">
            <div className="flex flex-wrap items-start gap-3"><FileVideo className="mt-1 size-5 shrink-0 text-amber-ink" aria-hidden />
              <div className="min-w-0 flex-1"><p className="font-medium">{m.name}</p><p className="text-sm text-muted">{m.kind} · {m.source} · {Math.round(m.durationSec)} s · {m.aspectRatio} · added {fmtDate(m.createdAt)} · used by {m.usedBy} {m.usedBy === 1 ? "title" : "titles"}</p>
                <p className="mt-1 flex flex-wrap items-center gap-2 text-sm">Renditions: {m.renditions.length ? m.renditions.map((r) => <Badge key={r.label}>{r.label}</Badge>) : <span className="text-warn">none</span>}<span className="text-dim">Audio: {m.audioTracks.map((a) => a.label).join(", ") || "none"}</span></p>
                <p className="mt-1 flex flex-wrap items-center gap-2 text-sm"><Badge tone={statusTone(m.validation.status)}>{m.validation.status}</Badge><span className="text-muted">{m.validation.messages.join(" · ")}</span></p>
                {m.transcoding.status !== "ready" && <p className="mt-1 text-xs text-warn">{m.transcoding.note}</p>}
              </div>
              <div className="flex gap-2"><Button size="sm" variant="secondary" onClick={() => setSubs(m)}>Subtitles ({m.subtitles.length})</Button>{can("media.write") && <Button size="sm" variant="ghost" aria-label={`Delete ${m.name}`} onClick={() => setDel(m)}><Trash2 className="size-4" /></Button>}</div></div>
          </li>))}</ul>)}
      <ConfirmDialog open={!!del} onClose={() => setDel(null)} title={`Delete ${del?.name}?`} description={del?.usedBy ? `This file is attached to ${del.usedBy} title(s). Detach it first.` : "This removes the file from the library."} confirmLabel="Delete" danger onConfirm={async () => { await api.deleteMedia(del.id); toast("Media deleted"); refresh(); }} />
      <SubtitleDialog media={live} onClose={() => setSubs(null)} onChanged={refresh} canEdit={can("media.write")} />
    </>
  );
}

function SubtitleDialog({ media, onClose, onChanged, canEdit }) {
  const { toast } = useToast(); const [lang, setLang] = useState("Hindi"); const [edit, setEdit] = useState(null); const vtt = useRef(null);
  const gen = useMutation({ mutationFn: () => api.generateSubtitles({ mediaId: media.id, lang }), onSuccess: (t) => { toast("AI draft created. Review and approve it before publishing."); onChanged(); setEdit(t); }, onError: (e) => toast(errMsg(e), "bad") });
  const imp = useMutation({ mutationFn: async (f) => api.importSubtitles({ mediaId: media.id, lang, vtt: await f.text() }), onSuccess: () => { toast("Subtitle file imported as a draft"); onChanged(); }, onError: (e) => toast(errMsg(e), "bad") });
  const save = useMutation({ mutationFn: (t) => api.saveSubtitles(t.id, t.cues), onSuccess: () => { toast("Draft saved"); onChanged(); }, onError: (e) => toast(errMsg(e), "bad") });
  const approve = useMutation({ mutationFn: (id) => api.approveSubtitles(id), onSuccess: () => { toast("Approved. It can now be published."); setEdit(null); onChanged(); }, onError: (e) => toast(errMsg(e), "bad") });
  const del = useMutation({ mutationFn: api.deleteSubtitles, onSuccess: () => { onChanged(); } });
  return (
    <Dialog open={!!media} onClose={onClose} title={`Subtitles: ${media?.name ?? ""}`} description="AI drafts are simulated and always need a person to review and approve them before a title can be published." className="max-w-3xl">
      {media && !edit && <>
        {canEdit && <div className="mb-4 flex flex-wrap items-end gap-2"><Field label="Language">{(p) => <Select {...p} value={lang} onChange={setLang} options={[...LANGUAGES]} />}</Field>
          <Button onClick={() => gen.mutate()} loading={gen.isPending}><Sparkles className="size-4" aria-hidden />Generate AI draft</Button>
          <input ref={vtt} type="file" accept=".vtt,text/vtt" className="sr-only" aria-label="Import a WebVTT file" onChange={(e) => { const f = e.target.files?.[0]; if (f) imp.mutate(f); e.target.value = ""; }} /><Button variant="secondary" onClick={() => vtt.current?.click()} loading={imp.isPending}>Import .vtt</Button></div>}
        {media.subtitles.length === 0 ? <p className="text-sm text-muted">No subtitle tracks yet.</p> : <ul className="grid gap-2">{media.subtitles.map((s) => <li key={s.id} className="flex flex-wrap items-center gap-2 rounded-lg border border-line p-3"><span className="font-medium">{s.label}</span>{s.ai && <Badge tone="info">AI draft</Badge>}<Badge tone={s.status === "approved" ? "ok" : "warn"}>{s.status}</Badge><span className="text-xs text-dim">{s.cues.length} lines{s.approvedBy ? ` · approved by ${s.approvedBy}` : ""}</span>
          <span className="ml-auto flex gap-2"><Button size="sm" variant="secondary" onClick={() => setEdit(s)}>{canEdit ? "Review and edit" : "View"}</Button>{canEdit && <Button size="sm" variant="ghost" aria-label={`Delete ${s.label}`} onClick={() => del.mutate(s.id)}><Trash2 className="size-4" /></Button>}</span></li>)}</ul>}</>}
      {edit && <div>
        <Notice tone={edit.status === "approved" ? "ok" : "warn"} className="mb-3">{edit.status === "approved" ? "Approved. Editing and saving moves it back to draft." : "Draft. Read every line against the audio, fix mistakes, then approve."}</Notice>
        <ul className="grid max-h-80 gap-2 overflow-y-auto pr-1">{edit.cues.map((c, i) => <li key={i} className="grid grid-cols-[5rem_1fr] items-start gap-2"><span className="pt-2 text-xs tabular-nums text-dim">{ts(c.start)} to {ts(c.end)}</span><Textarea aria-label={`Line ${i + 1} text`} rows={2} value={c.text} readOnly={!canEdit} onChange={(e) => setEdit({ ...edit, cues: edit.cues.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)) })} /></li>)}</ul>
        <div className="mt-4 flex flex-wrap justify-end gap-2"><Button variant="ghost" onClick={() => setEdit(null)}>Back</Button>{canEdit && <><Button variant="secondary" loading={save.isPending} onClick={() => save.mutate(edit)}>Save draft</Button><Button loading={approve.isPending} onClick={async () => { await save.mutateAsync(edit).catch(() => null); approve.mutate(edit.id); }}><Check className="size-4" aria-hidden />Approve for publishing</Button></>}</div></div>}
    </Dialog>
  );
}
