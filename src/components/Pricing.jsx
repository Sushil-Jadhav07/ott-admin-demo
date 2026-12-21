import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, Plus } from "lucide-react";
import { useState } from "react";
import { Badge, Button, buttonClass, ConfirmDialog, Dialog, EmptyState, ErrorState, Field, Input, Select, Skeleton, statusTone, Switch, Table, Td, Th, THead, Tr, useToast } from "@/ui";
import { api, errMsg, fmtDate, money, useStaff } from "@/lib/client";
import { PageHead, Tabs } from "./ui";

export function Pricing() {
  const qc = useQueryClient(); const { toast } = useToast();
  const [tab, setTab] = useState("plans");
  const q = useQuery({ queryKey: ["pricing"], queryFn: api.getPricing });
  const [plan, setPlan] = useState(null); const [coupon, setCoupon] = useState(false);
  const [cf, setCf] = useState({ code: "", kind: "percent" , value: 10, appliesTo: "all" , maxUses: 100, expiresAt: "", description: "" });
  const savePlan = useMutation({ mutationFn: (p) => api.savePlan(p.id, { price: p.price, introPrice: p.introPrice || undefined, introCycles: p.introCycles, trialDays: p.trialDays, screens: p.screens, devices: p.devices, active: p.active }), onSuccess: () => { toast("Plan saved. Existing subscribers keep their current price until renewal."); setPlan(null); qc.invalidateQueries({ queryKey: ["pricing"] }); }, onError: (e) => toast(errMsg(e), "bad") });
  const mk = useMutation({ mutationFn: () => api.createCoupon({ ...cf, expiresAt: cf.expiresAt ? new Date(cf.expiresAt).toISOString() : undefined }), onSuccess: () => { toast("Coupon created"); setCoupon(false); qc.invalidateQueries({ queryKey: ["pricing"] }); }, onError: (e) => toast(errMsg(e), "bad") });
  const tog = useMutation({ mutationFn: ({ code, active }) => api.setCoupon(code, active), onSuccess: () => qc.invalidateQueries({ queryKey: ["pricing"] }) });
  const d = q.data;
  return (
    <>
      <PageHead title="Pricing and offers" sub="Plans, intro prices, free trials, coupons and the rent or buy prices that are set on each title." actions={tab === "coupons" && <Button onClick={() => setCoupon(true)}><Plus className="size-4" aria-hidden />New coupon</Button>} />
      <Tabs label="Pricing sections" value={tab} onChange={setTab} items={[["plans", "Plans"], ["coupons", "Coupons"], ["titles", "Rent and buy prices"]]} />
      {q.isLoading ? <Skeleton className="h-64" /> : q.error ? <ErrorState message={errMsg(q.error)} onRetry={() => q.refetch()} /> : d && (
        <>
          {tab === "plans" && <Table caption="Plans"><THead><Th>Plan</Th><Th>Price</Th><Th>Intro offer</Th><Th>Trial</Th><Th>Screens / devices</Th><Th>Status</Th><Th><span className="sr-only">Edit</span></Th></THead><tbody>{d.plans.map((p) => <Tr key={p.id}><Td className="font-medium">{p.name} <span className="font-normal text-muted">{p.period}</span></Td><Td>{money(p.price)}</Td><Td className="text-muted">{p.introPrice ? `${money(p.introPrice)} for ${p.introCycles} cycle${p.introCycles === 1 ? "" : "s"}` : "None"}</Td><Td>{p.trialDays ? `${p.trialDays} days` : "None"}</Td><Td>{p.screens} / {p.devices}</Td><Td><Badge tone={p.active ? "ok" : "neutral"}>{p.active ? "On sale" : "Hidden"}</Badge></Td><Td className="text-right"><Button size="sm" variant="secondary" onClick={() => setPlan({ ...p })}>Edit</Button></Td></Tr>)}</tbody></Table>}
          {tab === "coupons" && (d.coupons.length ? <Table caption="Coupons"><THead><Th>Code</Th><Th>Discount</Th><Th>Applies to</Th><Th>Used</Th><Th>Expires</Th><Th>Active</Th></THead><tbody>{d.coupons.map((c) => <Tr key={c.code}><Td><span className="font-medium">{c.code}</span><span className="block text-xs text-dim">{c.description}</span></Td><Td>{c.kind === "percent" ? `${c.value}%` : money(c.value)}</Td><Td className="text-muted">{c.appliesTo}</Td><Td>{c.uses} / {c.maxUses}</Td><Td className="text-muted">{c.expiresAt ? <>{fmtDate(c.expiresAt)}{Date.parse(c.expiresAt) < Date.now() && <Badge tone="bad" className="ml-1">expired</Badge>}</> : "Never"}</Td><Td><Switch checked={c.active} onChange={(v) => tog.mutate({ code: c.code, active: v })} label={`${c.code} active`} /></Td></Tr>)}</tbody></Table> : <EmptyState title="No coupons" />)}
          {tab === "titles" && <><p className="mb-3 text-sm text-muted">Edit a title to change its prices. Rental windows start when payment succeeds.</p><Table caption="Pay-per-title prices"><THead><Th>Title</Th><Th>Access</Th><Th>Rent</Th><Th>Buy</Th><Th>Window</Th></THead><tbody>{d.titles.filter((t) => t.access === "rent_buy").map((t) => <Tr key={t.id}><Td><a className="font-medium hover:text-amber-ink" href={`/content/${t.id}`}>{t.name}</a></Td><Td>{t.access}</Td><Td>{t.rentPrice ? money(t.rentPrice) : "No"}</Td><Td>{t.buyPrice ? money(t.buyPrice) : "No"}</Td><Td>{t.rentHours} h</Td></Tr>)}</tbody></Table></>}
        </>)}
      <Dialog open={!!plan} onClose={() => setPlan(null)} title={`Edit ${plan?.name} ${plan?.period}`} footer={<><Button variant="ghost" onClick={() => setPlan(null)}>Cancel</Button><Button loading={savePlan.isPending} onClick={() => savePlan.mutate(plan)}>Save plan</Button></>}>
        {plan && <div className="grid gap-3 sm:grid-cols-2">
          {([["price", "Price (₹)"], ["introPrice", "Intro price (₹)"], ["introCycles", "Intro cycles"], ["trialDays", "Free trial (days)"], ["screens", "Simultaneous screens"], ["devices", "Registered devices"]] ).map(([k, l]) => <Field key={k} label={l}>{(p) => <Input {...p} type="number" min={0} value={plan[k] ?? ""} onChange={(e) => setPlan({ ...plan, [k]: e.target.value === "" ? undefined : Number(e.target.value) })} />}</Field>)}
          <div className="sm:col-span-2"><Switch checked={plan.active} onChange={(v) => setPlan({ ...plan, active: v })} label="On sale" description="Hidden plans cannot be bought, but current subscribers keep them" /></div></div>}
      </Dialog>
      <Dialog open={coupon} onClose={() => setCoupon(false)} title="New coupon" footer={<><Button variant="ghost" onClick={() => setCoupon(false)}>Cancel</Button><Button loading={mk.isPending} onClick={() => mk.mutate()}>Create coupon</Button></>}>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Code" className="sm:col-span-2">{(p) => <Input {...p} value={cf.code} onChange={(e) => setCf({ ...cf, code: e.target.value.toUpperCase() })} />}</Field>
          <Field label="Type">{(p) => <Select {...p} value={cf.kind} onChange={(v) => setCf({ ...cf, kind: v  })} options={[{ value: "percent", label: "Percent off" }, { value: "flat", label: "Flat ₹ off" }]} />}</Field>
          <Field label="Value">{(p) => <Input {...p} type="number" min={1} value={cf.value} onChange={(e) => setCf({ ...cf, value: Number(e.target.value) })} />}</Field>
          <Field label="Applies to">{(p) => <Select {...p} value={cf.appliesTo} onChange={(v) => setCf({ ...cf, appliesTo: v  })} options={[{ value: "all", label: "Everything" }, { value: "plan", label: "Plans" }, { value: "rent", label: "Rentals" }, { value: "buy", label: "Purchases" }]} />}</Field>
          <Field label="Total uses allowed">{(p) => <Input {...p} type="number" min={1} value={cf.maxUses} onChange={(e) => setCf({ ...cf, maxUses: Number(e.target.value) })} />}</Field>
          <Field label="Expires (optional)">{(p) => <Input {...p} type="date" value={cf.expiresAt} onChange={(e) => setCf({ ...cf, expiresAt: e.target.value })} />}</Field>
          <Field label="Note for staff">{(p) => <Input {...p} value={cf.description} onChange={(e) => setCf({ ...cf, description: e.target.value })} />}</Field></div></Dialog>
    </>
  );
}

export function Transactions() {
  const qc = useQueryClient(); const { can } = useStaff();
  const [status, setStatus] = useState(""); const [text, setText] = useState(""); const [ref, setRef] = useState(null);
  const q = useQuery({ queryKey: ["transactions", status, text], queryFn: () => api.getTransactions({ status: status || undefined, q: text || undefined }) });
  return (
    <>
      <PageHead title="Transactions" sub="Payments, renewals and refunds. All payments are simulated. Invoices are labelled DEMO and have no tax value." />
      <div className="mb-4 flex flex-wrap gap-3"><Input aria-label="Search transactions" className="max-w-xs" placeholder="Search by user, item or invoice" value={text} onChange={(e) => setText(e.target.value)} /><Select aria-label="Status" className="w-40" value={status} onChange={setStatus} options={[{ value: "", label: "All statuses" }, { value: "succeeded", label: "Succeeded" }, { value: "failed", label: "Failed" }, { value: "refunded", label: "Refunded" }]} /></div>
      {q.isLoading ? <Skeleton className="h-64" /> : q.error ? <ErrorState message={errMsg(q.error)} onRetry={() => q.refetch()} /> : !q.data.items.length ? <EmptyState title="No transactions match" /> : (
        <Table caption="Transactions"><THead><Th>Date</Th><Th>Customer</Th><Th>Item</Th><Th>Amount</Th><Th>Status</Th><Th><span className="sr-only">Actions</span></Th></THead><tbody>{q.data.items.map((t) => <Tr key={t.id} data-testid="tx-row"><Td className="whitespace-nowrap text-muted">{fmtDate(t.createdAt)}</Td><Td><span className="font-medium">{t.userName}</span><span className="block text-xs text-dim">{t.userEmail}</span></Td><Td>{t.targetName}<span className="block text-xs text-dim">{t.invoiceNo} · {t.kind}</span></Td><Td>{money(t.amount)}</Td><Td><Badge tone={statusTone(t.status)}>{t.status}</Badge>{t.refundReason && <span className="block text-xs text-dim">{t.refundReason}</span>}</Td>
          <Td className="text-right whitespace-nowrap">{t.status !== "failed" && <a className={buttonClass("ghost", "sm")} href={api.invoiceUrl(t.id)} download><Download className="size-4" aria-hidden />Invoice</a>}{can("pricing.write") && t.status === "succeeded" && t.kind !== "refund" && <Button size="sm" variant="ghost" onClick={() => setRef({ id: t.id, name: t.targetName })}>Refund</Button>}</Td></Tr>)}</tbody></Table>)}
      <ConfirmDialog open={!!ref} onClose={() => setRef(null)} title={`Refund ${ref?.name}?`} description="The entitlement or subscription is removed and the viewer is notified. No money moves in the demo." confirmLabel="Refund" danger requireReason onConfirm={async (reason) => { await api.refund(ref.id, reason ?? ""); qc.invalidateQueries({ queryKey: ["transactions"] }); }} />
    </>
  );
}
