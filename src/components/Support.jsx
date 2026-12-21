import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Send } from "lucide-react";
import { useState } from "react";
import { Badge, Button, EmptyState, ErrorState, Field, Input, Notice, Select, Skeleton, statusTone, Textarea, useToast } from "@/ui";
import { api, errMsg, fmtDateTime } from "@/lib/client";
import { Card, PageHead, Tabs } from "./ui";

export function Support() {
  const [tab, setTab] = useState("tickets");
  return (<><PageHead title="Notifications and support" sub="Answer viewer tickets and preview WhatsApp campaigns. Messages are simulated: nothing is sent to a real phone." /><Tabs label="Support sections" value={tab} onChange={setTab} items={[["tickets", "Tickets"], ["campaigns", "WhatsApp campaigns"]]} />{tab === "tickets" ? <Tickets /> : <Campaigns />}</>);
}

function Tickets() {
  const qc = useQueryClient(); const { toast } = useToast();
  const [status, setStatus] = useState(""); const [open, setOpen] = useState(null); const [body, setBody] = useState(""); const [next, setNext] = useState("pending");
  const q = useQuery({ queryKey: ["tickets", status], queryFn: () => api.getTickets(status || undefined), refetchInterval: 10000 });
  const reply = useMutation({ mutationFn: (id) => api.replyTicket(id, { body, status: next }), onSuccess: () => { toast("Reply sent to the viewer"); setBody(""); qc.invalidateQueries({ queryKey: ["tickets"] }); }, onError: (e) => toast(errMsg(e), "bad") });
  const setT = useMutation({ mutationFn: ({ id, ...b }) => api.setTicket(id, b), onSuccess: () => qc.invalidateQueries({ queryKey: ["tickets"] }) });
  return (
    <>
      <div className="mb-4 max-w-48"><Select aria-label="Filter by status" value={status} onChange={setStatus} options={[{ value: "", label: "All tickets" }, ...["open", "pending", "resolved", "closed"].map((s) => ({ value: s, label: s[0].toUpperCase() + s.slice(1) }))]} /></div>
      {q.isLoading ? <Skeleton className="h-48" /> : q.error ? <ErrorState message={errMsg(q.error)} onRetry={() => q.refetch()} /> : !q.data.items.length ? <EmptyState title="No tickets">Tickets viewers raise in the Help centre appear here.</EmptyState> : (
        <ul className="grid gap-3">{q.data.items.map((t) => (
          <li key={t.id} className="rounded-xl border border-line bg-surface" data-testid="admin-ticket">
            <button className="flex w-full flex-wrap items-center gap-2 p-3 text-left" aria-expanded={open === t.id} onClick={() => { setOpen(open === t.id ? null : t.id); setBody(""); }}><span className="font-medium">{t.subject}</span><Badge tone={statusTone(t.status)}>{t.status}</Badge><Badge>{t.category}</Badge><span className="ml-auto text-xs text-dim">{t.userName} · {fmtDateTime(t.updatedAt)}</span></button>
            {open === t.id && <div className="border-t border-line p-3">
              <ul className="grid gap-2">{t.messages.map((m) => <li key={m.id} className={`rounded-lg px-3 py-2 text-sm ${m.from === "staff" ? "ml-8 bg-amber/15" : "mr-8 bg-surface-3"}`}><span className="block text-xs text-dim">{m.author} ({m.from}) · {fmtDateTime(m.at)}</span>{m.body}</li>)}</ul>
              <div className="mt-3 grid gap-2"><Field label="Reply">{(p) => <Textarea {...p} rows={3} value={body} onChange={(e) => setBody(e.target.value)} />}</Field>
                <div className="flex flex-wrap items-end gap-2"><Field label="Set status after reply">{(p) => <Select {...p} value={next} onChange={setNext} options={[{ value: "pending", label: "Waiting for the viewer" }, { value: "resolved", label: "Resolved" }, { value: "closed", label: "Closed" }, { value: "open", label: "Open" }]} />}</Field><Button onClick={() => reply.mutate(t.id)} loading={reply.isPending} disabled={body.trim().length < 2}><Send className="size-4" aria-hidden />Send reply</Button>
                  <Select aria-label="Priority" className="ml-auto w-32" value={t.priority} onChange={(v) => setT.mutate({ id: t.id, priority: v })} options={[{ value: "low", label: "Low" }, { value: "normal", label: "Normal" }, { value: "high", label: "High" }]} /></div></div></div>}
          </li>))}</ul>)}
    </>
  );
}

function Campaigns() {
  const qc = useQueryClient(); const { toast } = useToast();
  const q = useQuery({ queryKey: ["campaigns"], queryFn: api.getNotificationHistory });
  const [f, setF] = useState({ name: "", audience: "all", message: "" });
  const [preview, setPreview] = useState(null);
  const send = useMutation({ mutationFn: (mode) => api.campaign({ ...f, send: mode === "send" }), onSuccess: (r, mode) => { if (mode === "preview") setPreview({ recipients: r.recipients, sample: r.sample ?? [] }); else { toast(`Simulated delivery to ${r.campaign.recipients} opted-in viewers`); setPreview(null); setF({ name: "", audience: "all", message: "" }); qc.invalidateQueries({ queryKey: ["campaigns"] }); } }, onError: (e) => toast(errMsg(e), "bad") });
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title="New campaign">
        <Notice tone="info" className="mb-3">Only viewers who opted in to WhatsApp updates are counted ({q.data?.optedIn ?? "…"} right now). Delivery is simulated: nothing leaves this demo.</Notice>
        <div className="grid gap-3"><Field label="Campaign name">{(p) => <Input {...p} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />}</Field>
          <Field label="Audience">{(p) => <Select {...p} value={f.audience} onChange={(v) => setF({ ...f, audience: v })} options={[{ value: "all", label: "Everyone opted in" }, { value: "premium", label: "Premium subscribers" }, { value: "hindi", label: "Hindi-language viewers" }, { value: "tamil", label: "Tamil-language viewers" }]} />}</Field>
          <Field label="Message" hint={`${f.message.length}/300`}>{(p) => <Textarea {...p} rows={4} maxLength={300} value={f.message} onChange={(e) => setF({ ...f, message: e.target.value })} />}</Field>
          <div className="flex gap-2"><Button variant="secondary" onClick={() => send.mutate("preview")} loading={send.isPending} disabled={f.message.length < 5 || f.name.length < 3}>Preview</Button>{preview && <Button onClick={() => send.mutate("send")} loading={send.isPending}>Send (simulated) to {preview.recipients}</Button>}</div>
          {preview && <div className="rounded-xl bg-[#0b3d2e] p-3 text-sm" aria-label="WhatsApp message preview"><p className="text-xs text-white/60">Preview. {preview.recipients} recipients.</p><p className="mt-1 whitespace-pre-wrap">{f.message}</p>{preview.sample.length > 0 && <p className="mt-2 text-xs text-white/60">e.g. {preview.sample.join(", ")}</p>}</div>}</div></Card>
      <Card title="History">{q.isLoading ? <Skeleton className="h-32" /> : !q.data?.campaigns.length ? <p className="text-sm text-muted">No campaigns yet.</p> : <ul className="grid gap-2">{q.data.campaigns.map((c) => <li key={c.id} className="rounded-lg border border-line p-3 text-sm"><p className="font-medium">{c.name} <Badge tone={c.status === "simulated_sent" ? "ok" : "neutral"}>{c.status === "simulated_sent" ? "simulated sent" : "preview"}</Badge></p><p className="text-muted">{c.audience} · {c.recipients} recipients · {c.staff} · {fmtDateTime(c.createdAt)}</p><p className="mt-1">{c.message}</p></li>)}</ul>}</Card>
    </div>
  );
}
