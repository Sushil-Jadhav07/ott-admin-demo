import { useQuery } from "@tanstack/react-query";
import { Coins, Download, PlayCircle, Share2, Users } from "lucide-react";
import { useState } from "react";
import { Badge, Input, Menu, Segmented, Skeleton, ErrorState, Table, Td, Th, THead, Tr } from "@/ui";
import { api, errMsg, money } from "@/lib/client";
import { Donut, Funnel, LineChart } from "@/components/charts";
import { Card, PageHead, Stat } from "@/components/ui";

const day = (offset) => new Date(Date.now() - offset * 864e5).toISOString().slice(0, 10);
const RANGES = [{ value: "7", label: "7D", aria: "Last 7 days" }, { value: "30", label: "30D", aria: "Last 30 days" }, { value: "90", label: "90D", aria: "Last 90 days" }] ;
const EXPORTS = [["revenue", "Revenue"], ["titles", "Titles"], ["subscriptions", "Subscriptions"], ["referrals", "Referrals"]] ;

export default function Overview() {
  const [from, setFrom] = useState(day(30)); const [to, setTo] = useState(day(0));
  const q = useQuery({ queryKey: ["analytics", from, to], queryFn: () => api.getAnalytics({ from, to }) });
  const preset = (d) => { setFrom(day(d)); setTo(day(0)); };
  // Highlight a preset only while the dates still match it exactly.
  const active = RANGES.find((r) => to === day(0) && from === day(Number(r.value)))?.value ?? null;
  const a = q.data;
  const topMax = Math.max(1, ...(a?.topTitles.map((t) => t.hours) ?? [1]));
  return (
    <>
      <PageHead title="Overview" sub="Performance and engagement across your OTT platform. Demo data: 30 days are seeded."
        actions={
          <div className="flex w-full flex-wrap items-center gap-3 sm:w-auto">
            <Segmented label="Date range" value={active} onChange={(v) => preset(Number(v))} options={RANGES} />
            <label className="flex min-w-[9.5rem] flex-1 items-center gap-2 text-sm text-muted sm:flex-none">From<Input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} className="h-10 min-w-0 flex-1 sm:w-40 sm:flex-none" /></label>
            <label className="flex min-w-[9.5rem] flex-1 items-center gap-2 text-sm text-muted sm:flex-none">To<Input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} className="h-10 min-w-0 flex-1 sm:w-40 sm:flex-none" /></label>
            <Menu trigger={<><Download className="size-4" aria-hidden />Export CSV</>} items={EXPORTS.map(([r, l]) => ({ label: l, href: api.exportUrl(r, { from, to }) }))} />
          </div>} />
      {q.isLoading ? <div className="grid gap-4 sm:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-24" />)}</div> : q.error ? <ErrorState message={errMsg(q.error)} onRetry={() => q.refetch()} /> : a && (
        <>
          <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4" data-testid="kpis">
            <Stat icon={<Coins className="size-6" />} label="Revenue" value={money(a.kpis.revenue)} sub={`${a.kpis.transactions} payments, ${money(a.kpis.refunds)} refunded`} />
            <Stat icon={<Users className="size-6" />} label="Active subscribers" value={a.kpis.activeSubscribers} sub={`${a.kpis.newSubscribers} new, ${a.kpis.cancellations} cancelled`} />
            <Stat icon={<PlayCircle className="size-6" />} label="Watch hours" value={Math.round(a.kpis.watchHours).toLocaleString("en-IN")} />
            <Stat icon={<Share2 className="size-6" />} label="Referrals" value={a.kpis.referrals} sub={`${a.kpis.qualifiedReferrals} rewarded`} />
          </div>
          <div className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-2">
            <Card title="Revenue per day"><LineChart label="Revenue per day" yLabel="Revenue (₹)" data={a.series.map((s) => [s.date, s.revenue])} format={(n) => (n >= 1000 ? `${Math.round(n / 100) / 10}k` : String(Math.round(n)))} /></Card>
            <Card title="Watch hours per day"><LineChart label="Watch hours per day" tone={2} yLabel="Watch hours" data={a.series.map((s) => [s.date, s.watchHours])} /></Card>
          </div>
          <div className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-4 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
            <Card title="Top titles by watch hours">
              {a.topTitles.length ? (
                <Table caption="Top titles by watch hours" className="border-0" tableClassName="min-w-0 sm:min-w-[26rem]">
                  <THead><Th className="w-8">#</Th><Th>Title</Th><Th className="hidden sm:table-cell">Type</Th><Th className="text-right">Watch hours</Th></THead>
                  <tbody>{a.topTitles.slice(0, 5).map((t, i) => (
                    <Tr key={t.id}><Td className="text-dim tabular-nums">{i + 1}</Td>
                      <Td className="w-full max-w-0"><span className="flex min-w-0 items-center gap-3 font-medium"><img src={t.poster} alt="" className="size-9 shrink-0 rounded-md bg-surface-3 object-cover" /><span className="truncate">{t.name}</span></span></Td>
                      <Td className="hidden sm:table-cell"><Badge tone={t.type === "movie" ? "amber" : "ok"}>{t.type === "movie" ? "Movie" : "Series"}</Badge></Td>
                      <Td className="whitespace-nowrap"><span className="flex items-center justify-end gap-3"><span className="font-semibold tabular-nums">{t.hours}</span><span aria-hidden className="hidden h-2 w-24 shrink-0 sm:block rounded-full bg-surface-3"><span className="block h-full rounded-full bg-amber" style={{ width: `${(t.hours / topMax) * 100}%` }} /></span></span></Td></Tr>))}</tbody>
                </Table>) : <p className="text-sm text-muted">No views in this range.</p>}
            </Card>
            <div className="grid min-w-0 content-start gap-4">
            <Card title="Subscribers by plan">{a.planMix.length ? <Donut centerLabel="Subscribers" rows={a.planMix.map((p) => ({ label: p.name, value: p.count }))} /> : <p className="text-sm text-muted">No subscribers.</p>}</Card>
            <Card title="Referral funnel"><Funnel steps={[{ label: "Invited", value: a.referralFunnel.invited }, { label: "Verified", value: a.referralFunnel.verified }, { label: "Rewarded", value: a.referralFunnel.qualified }]} /></Card>
            </div>
          </div>
        </>)}
    </>
  );
}
