import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Badge, Button, ConfirmDialog, EmptyState, ErrorState, Field, Input, Select, Skeleton, statusTone, useToast } from "@/ui";
import { api, errMsg, fmtDateTime } from "@/lib/client";
import { Bars } from "./charts";
import { Card, PageHead, Stat } from "./ui";

const REWARD_FIELDS = [["signup", "Sign-up bonus"], ["checkin", "Daily check-in"], ["watchPer30Min", "Per 30 min watched"], ["profileComplete", "Profile completed"], ["streak7Bonus", "7-day streak bonus"], ["dailyCap", "Daily earning cap"], ["expiryDays", "Coins expire after (days)"], ["coinValueInr", "Coin value (₹)"]];

export function Rewards() {
  const qc = useQueryClient(); const { toast } = useToast();
  const q = useQuery({ queryKey: ["rewards-cfg"], queryFn: api.getRewards });
  const [rw, setRw] = useState({}); const [rf, setRf] = useState({ qualifyOn: "verified", referrerCoins: 0, inviteeCoins: 0, milestones: [] });
  const [flag, setFlag] = useState(null);
  useEffect(() => { if (q.data) { setRw(q.data.reward); setRf(q.data.referral); } }, [q.data]);
  const save = useMutation({ mutationFn: () => api.saveRewards({ reward: rw, referral: rf }), onSuccess: () => { toast("Rules saved. They apply to new activity."); qc.invalidateQueries({ queryKey: ["rewards-cfg"] }); }, onError: (e) => toast(errMsg(e), "bad") });
  if (q.isLoading) return <Skeleton className="h-96" />;
  if (q.error) return <ErrorState message={errMsg(q.error)} onRetry={() => q.refetch()} />;
  const d = q.data;
  return (
    <>
      <PageHead title="Rewards and referrals" sub="Coin earning rules, referral rewards and suspicious activity. Rules apply to new activity only." actions={<Button onClick={() => save.mutate()} loading={save.isPending}>Save rules</Button>} />
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4"><Stat label="Coins issued" value={d.coinsIssued.toLocaleString("en-IN")} /><Stat label="Invited" value={d.performance.invited} /><Stat label="Verified" value={d.performance.verified} /><Stat label="Rewarded" value={d.performance.qualified} /></div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Coin rules"><div className="grid gap-3 sm:grid-cols-2">{REWARD_FIELDS.map(([k, l]) => <Field key={k} label={l}>{(p) => <Input {...p} type="number" min={0} step={k === "coinValueInr" ? 0.1 : 1} value={rw[k] ?? 0} onChange={(e) => setRw({ ...rw, [k]: Number(e.target.value) })} />}</Field>)}</div></Card>
        <Card title="Referral rules"><div className="grid gap-3 sm:grid-cols-2">
          <Field label="Reward is paid when" className="sm:col-span-2">{(p) => <Select {...p} value={rf.qualifyOn} onChange={(v) => setRf({ ...rf, qualifyOn: v  })} options={[{ value: "verified", label: "The friend verifies their account" }, { value: "plan", label: "The friend buys a plan" }]} />}</Field>
          <Field label="Coins for the referrer">{(p) => <Input {...p} type="number" min={0} value={rf.referrerCoins} onChange={(e) => setRf({ ...rf, referrerCoins: Number(e.target.value) })} />}</Field>
          <Field label="Coins for the friend">{(p) => <Input {...p} type="number" min={0} value={rf.inviteeCoins} onChange={(e) => setRf({ ...rf, inviteeCoins: Number(e.target.value) })} />}</Field>
          {rf.milestones.map((m, i) => <div key={i} className="grid grid-cols-2 gap-2 sm:col-span-2"><Field label="Milestone: friends">{(p) => <Input {...p} type="number" min={1} value={m.count} onChange={(e) => setRf({ ...rf, milestones: rf.milestones.map((x, j) => (j === i ? { ...x, count: Number(e.target.value) } : x)) })} />}</Field><Field label="Bonus coins">{(p) => <Input {...p} type="number" min={0} value={m.bonus} onChange={(e) => setRf({ ...rf, milestones: rf.milestones.map((x, j) => (j === i ? { ...x, bonus: Number(e.target.value) } : x)) })} />}</Field></div>)}
        </div></Card>
        <Card title="Top referrers">{d.performance.topReferrers.length ? <Bars rows={d.performance.topReferrers.map((t) => ({ label: t.name, value: t.qualified }))} /> : <p className="text-sm text-muted">No rewarded referrals yet.</p>}</Card>
        <Card title="Suspicious activity">{d.flags.length === 0 ? <EmptyState title="Nothing flagged" /> : <ul className="grid gap-2">{d.flags.map((f) => <li key={f.id} className="rounded-lg border border-line p-3 text-sm" data-testid="flag"><div className="flex flex-wrap items-center gap-2"><span className="font-medium">{f.userName}</span><Badge tone={statusTone(f.status === "open" ? "pending" : f.status)}>{f.status}</Badge><span className="ml-auto text-xs text-dim">{fmtDateTime(f.at)}</span></div><p className="mt-1 text-muted">{f.reason} · {f.coins} coins</p>
          {f.status === "open" && <div className="mt-2 flex gap-2"><Button size="sm" variant="secondary" onClick={() => setFlag({ id: f.id, action: "clear", name: f.userName })}>Clear</Button><Button size="sm" variant="danger" onClick={() => setFlag({ id: f.id, action: "revoke", name: f.userName })}>Revoke coins</Button></div>}</li>)}</ul>}</Card>
      </div>
      <ConfirmDialog open={!!flag} onClose={() => setFlag(null)} title={`${flag?.action === "clear" ? "Clear flag for" : "Revoke coins from"} ${flag?.name}?`} confirmLabel={flag?.action === "clear" ? "Clear flag" : "Revoke coins"} danger={flag?.action === "revoke"} requireReason onConfirm={async (reason) => { await api.reviewFlag(flag.id, { action: flag.action, reason: reason ?? "" }); qc.invalidateQueries({ queryKey: ["rewards-cfg"] }); }} />
    </>
  );
}
