import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Search } from "lucide-react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useState } from "react";
import { Badge, Button, EmptyState, ErrorState, Input, Select, Skeleton, statusTone, Table, Td, Th, THead, Tr, useToast } from "@/ui";
import { api, errMsg, fmtDate, useStaff } from "@/lib/client";
import { PageHead } from "./ui";

export function ContentList() {
  const [sp] = useSearchParams(); const type = (sp.get("type") === "series" ? "series" : "movie") ;
  const navigate = useNavigate(); const qc = useQueryClient(); const { toast } = useToast(); const { can, me } = useStaff();
  const [status, setStatus] = useState(""); const [text, setText] = useState("");
  const q = useQuery({ queryKey: ["titles", type, status, text], queryFn: () => api.listTitles({ type, status: status || undefined, q: text || undefined }) });
  const create = useMutation({
    mutationFn: () => api.createTitle({ type, name: `Untitled ${type}`, synopsis: "Add a short synopsis for this title.", year: new Date().getFullYear(), runtimeMin: type === "movie" ? 90 : 0, ageRating: 13, genres: ["Drama"], language: "English", access: "subscription" }),
    onSuccess: (t) => { qc.invalidateQueries({ queryKey: ["titles"] }); navigate(`/content/${t.id}`); }, onError: (e) => toast(errMsg(e), "bad"),
  });
  const label = type === "movie" ? "Movies" : "Series";
  return (
    <>
      <PageHead title={label} sub={me?.creator ? `Showing only titles from ${me.creator.name}.` : `Create, edit, schedule and publish ${label.toLowerCase()}. Publishing validates media, rating, pricing and subtitle approval.`}
        actions={can("content.write") && <Button onClick={() => create.mutate()} loading={create.isPending}><Plus className="size-4" aria-hidden />New {type}</Button>} />
      <div className="mb-4 flex flex-wrap gap-3">
        <div className="relative"><Search className="pointer-events-none absolute left-3 top-3 size-4 text-dim" aria-hidden /><Input aria-label="Search titles" placeholder="Search by name" className="pl-9" value={text} onChange={(e) => setText(e.target.value)} /></div>
        <Select aria-label="Filter by status" value={status} onChange={setStatus} className="w-44" options={[{ value: "", label: "All statuses" }, ...["draft", "submitted", "scheduled", "published", "unpublished", "rejected"].map((s) => ({ value: s, label: s[0].toUpperCase() + s.slice(1) }))]} />
      </div>
      {q.isLoading ? <Skeleton className="h-64" /> : q.error ? <ErrorState message={errMsg(q.error)} onRetry={() => q.refetch()} /> : !q.data.items.length ? <EmptyState title={`No ${label.toLowerCase()} found`}>Change the filters or create a new {type}.</EmptyState> : (
        <Table caption={`${label} catalogue`}><THead><Th>Title</Th><Th>Status</Th><Th>Access</Th><Th>Rating</Th>{type === "series" && <Th>Episodes</Th>}<Th>Updated</Th></THead><tbody>
          {q.data.items.map((t) => <Tr key={t.id}><Td><Link to={`/content/${t.id}`} className="flex items-center gap-3 font-medium hover:text-amber-ink"><img src={t.poster} alt="" className="h-12 w-8 rounded object-cover" />{t.name}</Link>{t.creatorName && <span className="ml-11 text-xs text-dim">{t.creatorName}</span>}</Td>
            <Td><Badge tone={statusTone(t.status)}>{t.status}</Badge>{t.status === "scheduled" && <span className="ml-1 text-xs text-dim">{fmtDate(t.publishAt)}</span>}</Td><Td className="text-muted">{t.access === "rent_buy" ? "Rent / buy" : t.access}</Td><Td>{t.ageRating === 0 ? "U" : `${t.ageRating}+`}</Td>{type === "series" && <Td>{t.episodeCount}</Td>}<Td className="text-muted">{fmtDate(t.updatedAt)}</Td></Tr>)}</tbody></Table>)}
    </>
  );
}
