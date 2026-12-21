import { ApiClientError, createAdminApi } from "@/api-client";
import { demoFetch } from "@/demo/transport";
import { useQuery } from "@tanstack/react-query";

/** The dashboard talks to the in-page demo backend (src/demo). To use a real API: createAdminApi({ baseUrl: "https://..." }) with no fetcher. */
export const api = createAdminApi({ fetcher: demoFetch });
export const errMsg = (e) => (e instanceof Error ? e.message : "Something went wrong. Try again.");
export const errCode = (e) => (e instanceof ApiClientError ? e.code : undefined);
export const money = (n) => `₹${Math.round(n).toLocaleString("en-IN")}`;
export const fmtDate = (iso) => (iso ? new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "");
export const fmtDateTime = (iso) => (iso ? new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "");
export const toLocalInput = (iso) => { const d = iso ? new Date(iso) : new Date(Date.now() + 3600e3); const p = (n) => String(n).padStart(2, "0"); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`; };

export function useStaff() {
  const q = useQuery({ queryKey: ["admin-me"], queryFn: api.getMe, staleTime: 30_000 });
  const me = q.data && q.data.signedIn ? q.data : undefined;
  const can = (p) => !!me?.permissions.includes(p);
  return { me, loading: q.isLoading, signedIn: q.data?.signedIn === true, can, error: q.error, refetch: q.refetch };
}
