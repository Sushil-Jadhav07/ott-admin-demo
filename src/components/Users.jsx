import { PERMISSIONS } from "@/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useEffect, useState } from "react";
import { Badge, Button, ConfirmDialog, Dialog, EmptyState, ErrorState, Field, Input, Notice, Select, Skeleton, statusTone, Table, Td, Th, THead, Tr, useToast } from "@/ui";
import { api, errMsg, fmtDate, fmtDateTime, money, useStaff } from "@/lib/client";
import { Card, PageHead, Tabs } from "./ui";

export function Users() {
  const qc = useQueryClient(); const { can } = useStaff();
  const [text, setText] = useState(""); const [sel, setSel] = useState(null); const [act, setAct] = useState(null);
  const q = useQuery({ queryKey: ["users", text], queryFn: () => api.getUsers(text) });
  const one = useQuery({ queryKey: ["user", sel], queryFn: () => api.getUser(sel), enabled: !!sel });
  return (
    <>
      <PageHead title="Users" sub="Look up viewer accounts, plans and devices. Suspending an account signs the person out everywhere." />
      <div className="mb-4 max-w-sm"><Input aria-label="Search users" placeholder="Search by name or email" value={text} onChange={(e) => setText(e.target.value)} /></div>
      {q.isLoading ? <Skeleton className="h-64" /> : q.error ? <ErrorState message={errMsg(q.error)} onRetry={() => q.refetch()} /> : !q.data.items.length ? <EmptyState title="No users match" /> : (
        <Table caption="Viewer accounts"><THead><Th>Name</Th><Th>Plan</Th><Th>Status</Th><Th>Profiles</Th><Th>Joined</Th><Th><span className="sr-only">Actions</span></Th></THead><tbody>
          {q.data.items.map((u) => <Tr key={u.id}><Td><button className="text-left hover:text-amber-ink" onClick={() => setSel(u.id)}><span className="font-medium">{u.name}</span><span className="block text-xs text-dim">{u.email}</span></button></Td><Td className="text-muted">{u.plan ?? "None"}{u.subStatus && ` (${u.subStatus})`}</Td><Td><Badge tone={statusTone(u.status)}>{u.status}</Badge></Td><Td>{u.profiles}</Td><Td className="text-muted">{fmtDate(u.createdAt)}</Td>
            <Td className="text-right">{can("users.write") && (u.status === "active" ? <Button size="sm" variant="ghost" onClick={() => setAct({ id: u.id, name: u.name, to: "suspended" })}>Suspend</Button> : <Button size="sm" variant="secondary" onClick={() => setAct({ id: u.id, name: u.name, to: "active" })}>Reinstate</Button>)}</Td></Tr>)}</tbody></Table>)}
      <Dialog open={!!sel} onClose={() => setSel(null)} title={one.data?.user.name ?? "User"} description={one.data?.user.email} className="max-w-3xl">
        {one.isLoading ? <Skeleton className="h-40" /> : one.data && (
          <div className="grid gap-4 text-sm">
            <p>Plan: <strong>{one.data.plan ? `${one.data.plan.name} ${one.data.plan.period}` : "None"}</strong> {one.data.subscription && <Badge tone={statusTone(one.data.subscription.status)}>{one.data.subscription.status}</Badge>} · Coins: <strong>{one.data.coins}</strong> · Tickets: {one.data.tickets}</p>
            <div><h3 className="mb-1 font-semibold">Profiles</h3><p className="text-muted">{one.data.profiles.map((p) => `${p.name}${p.kids ? " (kids)" : ""}`).join(", ")}</p></div>
            <div><h3 className="mb-1 font-semibold">Devices</h3><ul className="text-muted">{one.data.devices.map((d) => <li key={d.id}>{d.name} · {d.kind} · last seen {fmtDateTime(d.lastActive)}</li>)}</ul></div>
            <div><h3 className="mb-1 font-semibold">Payments</h3>{one.data.transactions.length ? <ul className="text-muted">{one.data.transactions.map((t) => <li key={t.id}>{fmtDate(t.createdAt)} · {t.targetName} · {money(t.amount)} · {t.status}</li>)}</ul> : <p className="text-muted">None</p>}</div>
          </div>)}
      </Dialog>
      <ConfirmDialog open={!!act} onClose={() => setAct(null)} title={`${act?.to === "suspended" ? "Suspend" : "Reinstate"} ${act?.name}?`} description={act?.to === "suspended" ? "They are signed out and cannot sign in until reinstated." : "They can sign in again."} confirmLabel={act?.to === "suspended" ? "Suspend" : "Reinstate"} danger={act?.to === "suspended"} requireReason onConfirm={async (reason) => { await api.setUserStatus(act.id, { status: act.to, reason: reason ?? "" }); qc.invalidateQueries({ queryKey: ["users"] }); }} />
    </>
  );
}

export function Access() {
  const qc = useQueryClient(); const { toast } = useToast();
  const [tab, setTab] = useState("staff");
  const q = useQuery({ queryKey: ["staff"], queryFn: api.getStaff });
  const audit = useQuery({ queryKey: ["audit"], queryFn: api.getAudit, enabled: tab === "audit", refetchInterval: tab === "audit" ? 8000 : false });
  const [roleId, setRoleId] = useState("role-content"); const [perms, setPerms] = useState([]); const [open, setOpen] = useState(false);
  const [nf, setNf] = useState({ name: "", email: "", password: "", roleId: "role-support", creatorId: "" });
  const roles = q.data?.roles ?? []; const role = roles.find((r) => r.id === roleId);
  useEffect(() => { if (role) setPerms(role.permissions); }, [role]);
  const upd = useMutation({ mutationFn: ({ id, ...b }) => api.updateStaff(id, b), onSuccess: () => { toast("Staff member updated"); qc.invalidateQueries({ queryKey: ["staff"] }); }, onError: (e) => toast(errMsg(e), "bad") });
  const saveRole = useMutation({ mutationFn: () => api.saveRole(roleId, perms), onSuccess: () => { toast("Role saved. It applies on their next page load."); qc.invalidateQueries({ queryKey: ["staff"] }); }, onError: (e) => toast(errMsg(e), "bad") });
  const create = useMutation({ mutationFn: () => api.createStaff({ ...nf, creatorId: nf.creatorId || undefined }), onSuccess: () => { toast("Staff member added"); setOpen(false); qc.invalidateQueries({ queryKey: ["staff"] }); }, onError: (e) => toast(errMsg(e), "bad") });
  return (
    <>
      <PageHead title="Roles and audit" sub="Who can sign in to this dashboard, what each role may do, and a record of every change. Permissions are checked on every action, and hidden from the menu when not allowed." actions={tab === "staff" && <Button onClick={() => setOpen(true)}><Plus className="size-4" aria-hidden />Add staff member</Button>} />
      <Tabs label="Access sections" value={tab} onChange={setTab} items={[["staff", "Staff"], ["roles", "Roles"], ["audit", "Audit history"]]} />
      {q.isLoading ? <Skeleton className="h-48" /> : q.error ? <ErrorState message={errMsg(q.error)} onRetry={() => q.refetch()} /> : (
        <>
          {tab === "staff" && <Table caption="Staff"><THead><Th>Name</Th><Th>Role</Th><Th>Status</Th><Th><span className="sr-only">Actions</span></Th></THead><tbody>{q.data.items.map((s) => <Tr key={s.id}><Td><span className="font-medium">{s.name}</span><span className="block text-xs text-dim">{s.email}</span></Td>
            <Td><Select variant="compact" aria-label={`Role for ${s.name}`} className="w-48" value={s.roleId} onChange={(v) => upd.mutate({ id: s.id, roleId: v })} options={roles.map((r) => ({ value: r.id, label: r.name }))} /></Td><Td><Badge tone={statusTone(s.status)}>{s.status}</Badge></Td>
            <Td className="text-right"><Button size="sm" variant="ghost" onClick={() => upd.mutate({ id: s.id, status: s.status === "active" ? "disabled" : "active" })}>{s.status === "active" ? "Disable" : "Enable"}</Button></Td></Tr>)}</tbody></Table>}
          {tab === "roles" && <Card><Field label="Role">{(p) => <Select {...p} value={roleId} onChange={setRoleId} options={roles.map((r) => ({ value: r.id, label: r.name }))} />}</Field>
            <p className="mt-2 text-sm text-muted">{role?.description}{role?.scoped && " Scoped roles only see their own creator's data."}</p>
            <fieldset className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3"><legend className="mb-2 text-sm font-medium">Permissions</legend>{PERMISSIONS.map((p) => <label key={p} className="flex items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-amber" checked={perms.includes(p)} disabled={role?.id === "role-super"} onChange={(e) => setPerms(e.target.checked ? [...perms, p] : perms.filter((x) => x !== p))} />{p}</label>)}</fieldset>
            <Button className="mt-4" onClick={() => saveRole.mutate()} loading={saveRole.isPending} disabled={role?.id === "role-super"}>Save role</Button></Card>}
          {tab === "audit" && (audit.isLoading ? <Skeleton className="h-48" /> : audit.error ? <ErrorState message={errMsg(audit.error)} /> : <Table caption="Audit history"><THead><Th>When</Th><Th>Who</Th><Th>Action</Th><Th>Detail</Th></THead><tbody>{audit.data.items.map((a) => <Tr key={a.id}><Td className="whitespace-nowrap text-muted">{fmtDateTime(a.at)}</Td><Td>{a.staffName}</Td><Td><Badge>{a.action}</Badge> <span className="text-xs text-dim">{a.entity} {a.entityId}</span></Td><Td className="text-muted">{a.detail}</Td></Tr>)}</tbody></Table>)}
        </>)}
      <Dialog open={open} onClose={() => setOpen(false)} title="Add staff member" footer={<><Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button><Button loading={create.isPending} onClick={() => create.mutate()}>Add</Button></>}>
        <div className="grid gap-3"><Field label="Name">{(p) => <Input {...p} value={nf.name} onChange={(e) => setNf({ ...nf, name: e.target.value })} />}</Field><Field label="Work email">{(p) => <Input {...p} type="email" value={nf.email} onChange={(e) => setNf({ ...nf, email: e.target.value })} />}</Field><Field label="Temporary password" hint="At least 8 characters. Demo only.">{(p) => <Input {...p} type="password" value={nf.password} onChange={(e) => setNf({ ...nf, password: e.target.value })} />}</Field>
          <Field label="Role">{(p) => <Select {...p} value={nf.roleId} onChange={(v) => setNf({ ...nf, roleId: v })} options={roles.map((r) => ({ value: r.id, label: r.name }))} />}</Field>
          {roles.find((r) => r.id === nf.roleId)?.scoped && <Field label="Creator">{(p) => <Select {...p} value={nf.creatorId} onChange={(v) => setNf({ ...nf, creatorId: v })} options={[{ value: "", label: "Choose a creator" }, ...(q.data?.creators ?? []).map((c) => ({ value: c.id, label: c.name }))]} />}</Field>}
          <Notice tone="info">Demo accounts only. Real staff sign-in would use your identity provider.</Notice></div></Dialog>
    </>
  );
}
