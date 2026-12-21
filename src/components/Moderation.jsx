import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Star } from "lucide-react";
import { useState } from "react";
import { Badge, Button, ConfirmDialog, EmptyState, ErrorState, Skeleton, statusTone, useToast } from "@/ui";
import { api, errMsg, fmtDateTime } from "@/lib/client";
import { PageHead, Tabs } from "./ui";

export function Moderation() {
  const qc = useQueryClient(); const { toast } = useToast();
  const q = useQuery({ queryKey: ["moderation"], queryFn: api.getModeration });
  const [tab, setTab] = useState("titles"); const [p, setP] = useState(null);
  const run = async (reason) => {
    if (!p) return;
    if (p.kind === "title") await api.moderateTitle(p.id, { action: p.action , reason });
    else if (p.kind === "review") await api.moderateReview(p.id, { action: p.action , reason });
    else await api.moderateReport(p.id, { action: p.action , reason });
    toast(`${p.label} done`); qc.invalidateQueries({ queryKey: ["moderation"] }); qc.invalidateQueries({ queryKey: ["titles"] });
  };
  const d = q.data;
  return (
    <>
      <PageHead title="Moderation" sub="Titles submitted for review, flagged reviews and viewer reports. Every decision needs a reason and is saved in the audit log." />
      <Tabs label="Moderation queues" value={tab} onChange={setTab} items={[["titles", `Titles (${d?.titles.length ?? 0})`], ["reviews", `Reviews (${d?.reviews.length ?? 0})`], ["reports", `Reports (${d?.reports.filter((r) => r.status === "open").length ?? 0} open)`]]} />
      {q.isLoading ? <Skeleton className="h-64" /> : q.error ? <ErrorState message={errMsg(q.error)} onRetry={() => q.refetch()} /> : d && (
        <>
          {tab === "titles" && (!d.titles.length ? <EmptyState title="Nothing waiting for review">Titles submitted by creators appear here.</EmptyState> : <ul className="grid gap-3">{d.titles.map((t) => (
            <li key={t.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-surface p-3"><img src={t.poster} alt="" className="h-20 w-14 rounded object-cover" /><div className="min-w-0 flex-1"><p className="font-medium">{t.name} <Badge tone={statusTone(t.status)}>{t.status}</Badge></p><p className="text-sm text-muted">{t.creatorName ?? "IMAXX"} · {t.ageRating === 0 ? "U" : `${t.ageRating}+`} · {t.genres.join(", ")}</p>{t.problems.length > 0 && <p className="text-xs text-warn">Not ready: {t.problems.join("; ")}</p>}</div>
              <Button size="sm" onClick={() => setP({ kind: "title", id: t.id, action: "approve", label: "Approve and publish", name: t.name })}>Approve</Button><Button size="sm" variant="danger" onClick={() => setP({ kind: "title", id: t.id, action: "reject", label: "Reject", name: t.name })}>Reject</Button></li>))}</ul>)}
          {tab === "reviews" && (!d.reviews.length ? <EmptyState title="No reviews to check" /> : <ul className="grid gap-3">{d.reviews.map((r) => (
            <li key={r.id} className="rounded-xl border border-line bg-surface p-3" data-testid="review-row"><div className="flex flex-wrap items-center gap-2"><span className="font-medium">{r.author}</span><span className="flex" aria-label={`${r.rating} out of 5`}>{Array.from({ length: r.rating }).map((_, i) => <Star key={i} className="size-3.5 fill-amber text-amber-ink" />)}</span><span className="text-sm text-muted">on {r.titleName}</span><Badge tone={statusTone(r.status)}>{r.status}</Badge><span className="ml-auto text-xs text-dim">{fmtDateTime(r.createdAt)}</span></div>
              <p className="mt-1 text-sm">{r.body}</p>{r.moderation && <p className="mt-1 text-xs text-dim">{r.moderation.by}: {r.moderation.reason}</p>}
              <div className="mt-2 flex gap-2">{r.status !== "visible" && <Button size="sm" variant="secondary" onClick={() => setP({ kind: "review", id: r.id, action: "approve", label: "Show review", name: r.author })}>Show</Button>}{r.status !== "hidden" && <Button size="sm" variant="danger" onClick={() => setP({ kind: "review", id: r.id, action: "hide", label: "Hide review", name: r.author })}>Hide</Button>}</div></li>))}</ul>)}
          {tab === "reports" && (!d.reports.length ? <EmptyState title="No reports">Viewer reports about titles and reviews show up here.</EmptyState> : <ul className="grid gap-3">{d.reports.map((r) => (
            <li key={r.id} className="rounded-xl border border-line bg-surface p-3" data-testid="report-row"><div className="flex flex-wrap items-center gap-2"><Badge tone={statusTone(r.status === "open" ? "pending" : r.status)}>{r.status}</Badge><span className="font-medium">{r.targetKind}: {r.targetName ?? r.targetId}</span><span className="text-sm text-muted">reported by {r.reporter ?? "a viewer"} · {r.reason}</span><span className="ml-auto text-xs text-dim">{fmtDateTime(r.createdAt)}</span></div>
              {r.details && <p className="mt-1 text-sm">{r.details}</p>}{r.handledBy && <p className="mt-1 text-xs text-dim">{r.handledBy}: {r.handleReason}</p>}
              {r.status === "open" && <div className="mt-2 flex gap-2"><Button size="sm" variant="danger" onClick={() => setP({ kind: "report", id: r.id, action: "action", label: r.targetKind === "title" ? "Take action (unpublish title)" : "Take action (hide review)", name: r.targetName ?? r.targetId })}>Take action</Button><Button size="sm" variant="secondary" onClick={() => setP({ kind: "report", id: r.id, action: "dismiss", label: "Dismiss report", name: r.targetName ?? r.targetId })}>Dismiss</Button></div>}</li>))}</ul>)}
        </>)}
      <ConfirmDialog open={!!p} onClose={() => setP(null)} title={`${p?.label}: ${p?.name}`} description="The reason is saved with the decision and shown in the audit log." confirmLabel={p?.label ?? "Confirm"} danger={p?.action === "reject" || p?.action === "hide" || p?.action === "action"} requireReason onConfirm={(reason) => run(reason ?? "")} />
    </>
  );
}
