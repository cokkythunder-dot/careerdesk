import type { Metadata } from "next";
import Link from "next/link";
import { StaffFilters } from "@/components/staff-filters";
import { Empty, StageBadge } from "@/components/ui";
import { need, read, supabase } from "@/lib/server";
import { showDate, type Counts, type StaffRow } from "@/lib/types";

export const metadata: Metadata = { title: "Applications" };
const GROUPS: Record<string, (r: StaffRow) => boolean> = { completed: (r) => r.stage === "accepted" || r.stage === "rejected", unassigned: (r) => !r.assignee };
export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string; stage?: string }> }) {
  await need("staff");
  const { q = "", stage = "" } = await searchParams, db = await supabase(), group = Object.hasOwn(GROUPS, stage) ? GROUPS[stage] : null;
  const [found, [c]] = await Promise.all([read<StaffRow[]>(db.rpc("staff_list_applications", { p_search: String(q).slice(0, 150), p_stage: group ? "" : String(stage) })), read<Counts[]>(db.rpc("staff_stage_counts"))]);
  const rows = group ? found.filter(group) : found;
  const th = "pb-3 pr-4 text-left text-[13px] font-semibold text-muted";
  return <><div className="mb-4 grid items-end gap-3 desk:mb-5 desk:grid-cols-[1fr_432px]"><div><h1>Applications</h1><p className="sub mt-1">All incoming applications by stage.</p></div><StaffFilters q={String(q)} stage={String(stage)} counts={c} /></div>
    <dl className="mb-5 hidden grid-cols-4 gap-5 desk:grid">{([["Submitted", c.submitted], ["Under Review", c.under_review], ["Document Revision", c.document_revision], ["Completed", c.completed]] as const).map(([k, n]) =>
      <div key={k} className="card px-5 py-5 desk:p-5"><dt className="sub">{k}</dt><dd className="mt-1 text-[28px] leading-none font-bold">{n}</dd></div>)}</dl>
    {!rows.length ? <Empty>{q || stage ? "No application matches this search." : "No applications yet. They appear here when a User submits one."}</Empty> : <>
      <div className="card hidden px-3 pt-4 pb-1 desk:block desk:px-3 desk:pt-5 desk:pb-1"><table className="w-full"><thead><tr><th className={`${th} pl-3`}>User</th><th className={th}>Position</th><th className={th}>Submitted</th><th className={th}>Stage</th><th className={th}>Assigned to</th><th><span className="sr-only">Action</span></th></tr></thead>
        <tbody>{rows.map((r) => <tr key={r.id} className="h-[61px] border-t border-line [&>td]:pr-4"><td className="max-w-44 truncate pl-3">{r.full_name}</td><td className="max-w-64 truncate">{r.position}</td><td className="whitespace-nowrap">{showDate(r.submitted_on)}</td><td><StageBadge stage={r.stage} /></td><td className="max-w-40 truncate">{r.assignee ?? "Unassigned"}</td>
          <td className="text-right"><Link className="btn-line min-h-8" href={`/staff/applications/${r.id}`} aria-label={`Review ${r.full_name}, ${r.position}`}>Review</Link></td></tr>)}</tbody></table></div>
      <ul className="grid gap-3 desk:hidden">{rows.map((r) => <li key={r.id}><Link href={`/staff/applications/${r.id}`} className="card block"><span className="flex items-start justify-between gap-2"><b className="min-w-0 font-semibold break-words">{r.full_name}</b><StageBadge stage={r.stage} /></span>
        <span className="mt-1 block break-words">{r.position}</span><span className="sub mt-1 block">{showDate(r.submitted_on)} · {r.assignee ?? "Unassigned"}</span></Link></li>)}</ul></>}</>;
}
