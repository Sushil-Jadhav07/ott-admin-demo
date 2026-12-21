import { LoginStaffInput } from "@/contracts";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Button, Field, Input, Notice } from "@/ui";
import { api, errMsg } from "@/lib/client";
import { firstAllowed } from "@/components/Shell";
import { LogoCrop } from "@/components/Brand";
import { ThemeToggle } from "@/ui";

const DEMO = [
  ["admin@imaxx.demo", "Super admin: everything"], ["content@imaxx.demo", "Content manager"], ["moderator@imaxx.demo", "Moderator"],
  ["support@imaxx.demo", "Support agent"], ["finance@imaxx.demo", "Finance"], ["creator@imaxx.demo", "Creator (Studio Kaveri, scoped)"], ["creator2@imaxx.demo", "Creator (Rooftop Films, scoped)"],
] ;

export default function Login() {
  const navigate = useNavigate(); const qc = useQueryClient(); const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  const f = useForm({ resolver: zodResolver(LoginStaffInput), defaultValues: { email: "", password: "" } });
  const go = async (v) => {
    setErr(""); setBusy(true);
    try { await api.login(v); const me = await api.getMe(); qc.setQueryData(["admin-me"], me); navigate(me.signedIn ? firstAllowed(me.permissions) : "/", { replace: true }); } catch (e) { setErr(errMsg(e)); } finally { setBusy(false); }
  };
  return (
    <div className="relative grid min-h-dvh place-items-center p-4">
      <ThemeToggle className="absolute right-4 top-4" />
      <div className="grid w-full max-w-4xl gap-6 md:grid-cols-2">
        <form onSubmit={f.handleSubmit(go)} className="grid content-start gap-4 rounded-2xl border border-line bg-surface p-6" noValidate>
          <div className="flex items-center gap-4"><LogoCrop part="full" height="120px" /><div><p className="font-brand text-5xl leading-none tracking-[0.07em]">IMAXX<span className="ml-2 text-amber-ink">ADMIN</span></p><p className="mt-1 text-sm text-muted">Staff dashboard</p></div></div><p className="text-sm text-muted">Sign in with a staff account. This is the demo dashboard.</p>
          {err && <Notice tone="bad" title="Sign-in failed">{err}</Notice>}
          <Field label="Work email" error={f.formState.errors.email?.message}>{(p) => <Input {...p} type="email" autoComplete="username" {...f.register("email")} />}</Field>
          <Field label="Password" error={f.formState.errors.password?.message}>{(p) => <Input {...p} type="password" autoComplete="current-password" {...f.register("password")} />}</Field>
          <Button type="submit" size="lg" loading={busy}>Sign in</Button>
        </form>
        <div className="rounded-2xl border border-line bg-surface p-6"><h2 className="font-semibold">Demo staff accounts</h2><p className="mb-3 mt-1 text-sm text-muted">Password for all: <code className="rounded bg-surface-3 px-1.5">admin1234</code>. Each role sees a different menu.</p>
          <ul className="grid gap-1.5">{DEMO.map(([e, l]) => <li key={e}><button type="button" onClick={() => go({ email: e, password: "admin1234" })} className="flex w-full items-center justify-between gap-2 rounded-lg border border-line px-3 py-2 text-left text-sm hover:border-amber"><span>{e}</span><span className="text-xs text-dim">{l}</span></button></li>)}</ul></div>
      </div>
    </div>
  );
}
