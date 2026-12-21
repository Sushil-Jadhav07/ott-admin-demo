import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Radio, Square } from "lucide-react";
import { useState } from "react";
import { Badge, Button, ConfirmDialog, Dialog, EmptyState, ErrorState, Field, Input, Notice, Select, Skeleton, statusTone, Table, Td, Textarea, Th, THead, Tr, useToast } from "@/ui";
import { api, errMsg, fmtDate, fmtDateTime, toLocalInput, useStaff } from "@/lib/client";
import { PageHead } from "./ui";

export function Creators() {
  const qc = useQueryClient(); const { me } = useStaff();
  const q = useQuery({ queryKey: ["creators"], queryFn: api.getCreators });
  const [act, setAct] = useState(null);
  const items = q.data?.items ?? [];
  return (
    <>
      <PageHead title="Creator management" sub="Approve creators, suspend access and see how their titles and live streams perform. Creators sign in here with a scoped role and only see their own work." />
      {q.isLoading ? <Skeleton className="h-48" /> : q.error ? <ErrorState message={errMsg(q.error)} onRetry={() => q.refetch()} /> : !items.length ? <EmptyState title="No creators yet" /> : (
        <Table caption="Creators"><THead><Th>Creator</Th><Th>Status</Th><Th>Titles</Th><Th>Watch hours</Th><Th>Live</Th><Th><span className="sr-only">Actions</span></Th></THead><tbody>
          {items.map((c) => <Tr key={c.id} data-testid="creator-row"><Td><span className="inline-block size-2.5 rounded-full align-middle" style={{ background: c.color }} /> <span className="font-medium">{c.name}</span><span className="block text-xs text-dim">{c.email} · joined {fmtDate(c.joinedAt)}</span></Td><Td><Badge tone={statusTone(c.status)}>{c.status}</Badge></Td>
            <Td>{c.stats.published} live / {c.stats.titles}{c.stats.submitted > 0 && <span className="text-warn"> · {c.stats.submitted} to review</span>}</Td><Td>{c.stats.watchHours.toFixed(1)} h · {c.stats.views} views</Td><Td>{c.stats.liveStreams} streams · peak {c.stats.peakViewers}</Td>
            <Td className="text-right">{c.status !== "approved" && <Button size="sm" variant="secondary" onClick={() => setAct({ id: c.id, name: c.name, status: "approved" })}>Approve</Button>}{c.status !== "suspended" && <Button size="sm" variant="ghost" onClick={() => setAct({ id: c.id, name: c.name, status: "suspended" })}>Suspend</Button>}</Td></Tr>)}</tbody></Table>)}
      {me?.creator && <Notice className="mt-4" tone="info">You are signed in as {me.creator.name}. Only your own titles and streams are shown.</Notice>}
      <ConfirmDialog open={!!act} onClose={() => setAct(null)} title={`${act?.status === "approved" ? "Approve" : "Suspend"} ${act?.name}?`} description={act?.status === "suspended" ? "Their staff login is disabled and they cannot start streams." : "They can submit titles and schedule live streams."} confirmLabel={act?.status === "approved" ? "Approve" : "Suspend"} danger={act?.status === "suspended"} requireReason onConfirm={async (reason) => { await api.setCreatorStatus(act.id, { status: act.status, reason: reason ?? "" }); qc.invalidateQueries({ queryKey: ["creators"] }); }} />
    </>
  );
}

export function LiveAdmin() {
  const qc = useQueryClient(); const { toast } = useToast(); const { can, me } = useStaff();
  const q = useQuery({ queryKey: ["live"], queryFn: api.getLive, refetchInterval: 5000 });
  const [open, setOpen] = useState(false); const [del, setDel] = useState(null);
  const [f, setF] = useState({ title: "", description: "", creatorId: "", scheduledAt: toLocalInput(), mediaId: "media-a", ageRating: 0 });
  const act = useMutation({ mutationFn: ({ id, a }) => api.liveAction(id, a), onSuccess: (_r, v) => { toast(v.a === "start" ? "Stream is live" : v.a === "stop" ? "Stream ended" : "Marked offline"); qc.invalidateQueries({ queryKey: ["live"] }); }, onError: (e) => toast(errMsg(e), "bad") });
  const create = useMutation({ mutationFn: () => api.createLive({ ...f, creatorId: f.creatorId || q.data.creators[0]?.id, scheduledAt: new Date(f.scheduledAt).toISOString() }), onSuccess: () => { toast("Stream scheduled"); setOpen(false); qc.invalidateQueries({ queryKey: ["live"] }); }, onError: (e) => toast(errMsg(e), "bad") });
  const d = q.data;
  return (
    <>
      <PageHead title="Live streams" sub="Schedule streams and start or stop them. Viewers can only watch. They get no broadcast controls. Streams loop a bundled sample clip in this demo." actions={can("live.write") && <Button onClick={() => { setF({ ...f, creatorId: d?.creators[0]?.id ?? "", scheduledAt: toLocalInput() }); setOpen(true); }}><Plus className="size-4" aria-hidden />Schedule a stream</Button>} />
      {q.isLoading ? <Skeleton className="h-48" /> : q.error ? <ErrorState message={errMsg(q.error)} onRetry={() => q.refetch()} /> : !d.items.length ? <EmptyState title="No streams yet">Schedule one to get started.</EmptyState> : (
        <ul className="grid gap-3 lg:grid-cols-2">{d.items.map((l) => (
          <li key={l.id} className="rounded-xl border border-line bg-surface p-4" data-testid="live-row"><div className="flex items-start gap-3"><img src={l.poster} alt="" className="h-20 w-32 rounded object-cover" /><div className="min-w-0 flex-1"><p className="font-medium">{l.title} <Badge tone={l.status === "live" ? "bad" : statusTone(l.status)}>{l.status}</Badge></p><p className="text-sm text-muted">{l.creatorName} · {fmtDateTime(l.scheduledAt)}</p><p className="text-xs text-dim">Peak viewers {l.peakViewers}</p></div></div>
            {can("live.write") && <div className="mt-3 flex gap-2">{l.status !== "live" && l.status !== "ended" && <Button size="sm" onClick={() => act.mutate({ id: l.id, a: "start" })}><Radio className="size-4" aria-hidden />Start</Button>}{l.status === "live" && <Button size="sm" variant="danger" onClick={() => act.mutate({ id: l.id, a: "stop" })}><Square className="size-4" aria-hidden />Stop</Button>}{l.status === "live" && <Button size="sm" variant="secondary" onClick={() => act.mutate({ id: l.id, a: "offline" })}>Go offline</Button>}{l.status !== "live" && <Button size="sm" variant="ghost" onClick={() => setDel(l.id)}>Delete</Button>}</div>}</li>))}</ul>)}
      {me?.creator && <p className="mt-4 text-xs text-dim">Showing streams for {me.creator.name} only.</p>}
      <Dialog open={open} onClose={() => setOpen(false)} title="Schedule a live stream" footer={<><Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button><Button loading={create.isPending} onClick={() => create.mutate()}>Schedule</Button></>}>
        <div className="grid gap-3">
          <Field label="Title">{(p) => <Input {...p} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />}</Field>
          <Field label="Description">{(p) => <Textarea {...p} rows={2} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />}</Field>
          <Field label="Creator">{(p) => <Select {...p} value={f.creatorId} onChange={(v) => setF({ ...f, creatorId: v })} options={(d?.creators ?? []).map((c) => ({ value: c.id, label: c.name }))} />}</Field>
          <Field label="Starts at">{(p) => <Input {...p} type="datetime-local" value={f.scheduledAt} onChange={(e) => setF({ ...f, scheduledAt: e.target.value })} />}</Field>
          <Field label="Source video">{(p) => <Select {...p} value={f.mediaId} onChange={(v) => setF({ ...f, mediaId: v })} options={(d?.media ?? []).map((m) => ({ value: m.id, label: m.name }))} />}</Field>
          <Field label="Age rating">{(p) => <Select {...p} value={String(f.ageRating)} onChange={(v) => setF({ ...f, ageRating: Number(v) })} options={[0, 7, 13, 16, 18].map((a) => ({ value: String(a), label: a === 0 ? "U" : `${a}+` }))} />}</Field>
        </div></Dialog>
      <ConfirmDialog open={!!del} onClose={() => setDel(null)} title="Delete this stream?" description="The stream is removed from the schedule." confirmLabel="Delete" danger onConfirm={async () => { await api.deleteLive(del); qc.invalidateQueries({ queryKey: ["live"] }); }} />
    </>
  );
}
