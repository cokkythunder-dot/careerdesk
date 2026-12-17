import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { PageTitle, StageBadge } from "@/components/ui";
import { need, read, supabase } from "@/lib/server";
import { progress, showDate, today, type Application, type Goal, type Job } from "@/lib/types";

export const metadata: Metadata = { title: "My Dashboard" };
const Section = ({ title, href, all, empty, children }: { title: string; href: string; all: string; empty: string; children: ReactNode[] }) =>
  <section className="card"><div className="mb-2 flex items-center justify-between gap-3"><h2>{title}</h2><Link className="link text-sm" href={href}>{all}</Link></div>{children.length ? <ul className="divide-y divide-line">{children}</ul> : <p className="sub">{empty}</p>}</section>;

export default async function Page() {
  await need("user");
  const db = await supabase();
  const [apps, jobs, goals] = await Promise.all([read<Application[]>(db.rpc("my_applications")), read<Job[]>(db.rpc("my_saved_jobs")), read<Goal[]>(db.rpc("my_goals"))]);
  const open = apps.filter((a) => ["submitted", "under_review", "document_revision"].includes(a.stage)), now = today();
  const limit = new Date(Date.parse(now) + 14 * 864e5).toISOString().slice(0, 10), soon = (d: string | null): d is string => !!d && d >= now && d <= limit;
  const due = [...jobs.filter((j) => !j.applied && soon(j.deadline)).map((j) => ({ key: j.id, date: j.deadline!, text: `Apply: ${j.position}, ${j.company}`, href: "/saved-jobs" })),
    ...goals.flatMap((g) => g.tasks.filter((t) => !t.completed_at && soon(t.due_date)).map((t) => ({ key: t.id, date: t.due_date!, text: t.title, href: "/plan" })))].sort((a, b) => a.date.localeCompare(b.date));
  return <><PageTitle title="My Dashboard">Open applications, deadlines in the next 14 days and goal progress.</PageTitle><div className="grid items-start gap-5 desk:grid-cols-2">
    <Section title={`Open applications (${open.length})`} href="/applications" all="See all" empty="No open applications.">{open.map((a) => <li key={a.id} className="flex items-center justify-between gap-3 py-2.5"><span className="min-w-0"><span className="block truncate font-medium">{a.position}</span><span className="sub block truncate">{a.company}</span></span><StageBadge stage={a.stage} /></li>)}</Section>
    <Section title={`Coming deadlines (${due.length})`} href="/saved-jobs" all="Saved jobs" empty="Nothing due in the next 14 days.">{due.map((d) => <li key={d.key} className="flex items-center justify-between gap-3 py-2.5"><Link className="min-w-0 truncate hover:underline" href={d.href}>{d.text}</Link><span className="shrink-0 text-sm font-semibold">{showDate(d.date)}</span></li>)}</Section>
    <Section title={`Goals (${goals.length})`} href="/plan" all="Career plan" empty="No goals yet.">{goals.map((g) => <li key={g.id} className="py-2.5"><span className="flex justify-between gap-3"><span className="truncate">{g.title}</span><span className="text-sm font-semibold">{progress(g)}%</span></span><span className="mt-1.5 block h-2 overflow-hidden rounded-full bg-line"><span className="block h-full bg-brand" style={{ width: `${progress(g)}%` }} /></span></li>)}</Section></div></>;
}
