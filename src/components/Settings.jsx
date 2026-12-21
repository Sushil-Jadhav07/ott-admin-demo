import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Badge, Button, ConfirmDialog, ErrorState, Notice, Skeleton, useToast } from "@/ui";
import { api, errMsg, useStaff } from "@/lib/client";
import { Card, PageHead } from "./ui";

export function Settings() {
  const { toast } = useToast(); const { can } = useStaff();
  const q = useQuery({ queryKey: ["settings"], queryFn: api.getSettings }); const [reset, setReset] = useState(false);
  if (q.isLoading) return <Skeleton className="h-64" />;
  if (q.error) return <ErrorState message={errMsg(q.error)} onRetry={() => q.refetch()} />;
  const d = q.data;
  return (
    <>
      <PageHead title="Settings" sub="Environment-level switches. Optional add-ons are off by default and are changed in the environment, not here." />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Optional add-ons"><p className="mb-3 text-sm text-muted">Set <code className="rounded bg-surface-3 px-1">IMAXX_OPTIONAL_FEATURES</code> (comma separated ids) and restart both apps to turn one on.</p>
          <ul className="grid gap-2">{d.optionalMeta.map((o) => <li key={o.id} className="flex items-start justify-between gap-3 rounded-lg border border-line p-3 text-sm"><span><span className="font-medium">{o.label}</span><span className="block text-xs text-dim">id: {o.id} · needs {o.dependsOn}</span></span><Badge tone={d.optional[o.id] ? "ok" : "neutral"}>{d.optional[o.id] ? "on" : "off"}</Badge></li>)}</ul></Card>
        <div className="grid content-start gap-4">
          <Card title="Integrations"><ul className="grid gap-2 text-sm"><li className="flex justify-between"><span>TMDB metadata lookup</span><Badge tone={d.tmdbEnabled ? "ok" : "neutral"}>{d.tmdbEnabled ? "configured" : "sample data"}</Badge></li><li className="flex justify-between"><span>Payments, auth, WhatsApp, transcoding, AI subtitles</span><Badge tone="warn">simulated</Badge></li></ul></Card>
          <Card title="Demo data"><p className="mb-1 text-sm text-muted">Shared database used by both apps:</p><p className="break-all rounded bg-surface-3 p-2 text-xs">{d.db}</p>
            {can("roles.write") && <><Button className="mt-3" variant="danger" onClick={() => setReset(true)}>Reset demo data</Button><p className="mt-2 text-xs text-dim">Restores the seed content for both apps. You will be signed out.</p></>}</Card>
          <Notice tone="info">Real provider credentials (payments, WhatsApp, TMDB, AI) never belong in this demo UI. Add them server-side only.</Notice>
        </div></div>
      <ConfirmDialog open={reset} onClose={() => setReset(false)} title="Reset all demo data?" description="Everything created in this session is deleted, including titles, purchases and tickets." confirmLabel="Reset" danger onConfirm={async () => { await api.resetDemo(); toast("Demo data reset"); window.location.assign("/login"); }} />
    </>
  );
}
