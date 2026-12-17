import type { Metadata } from "next";
import Link from "next/link";
import { PageTitle } from "@/components/ui";
import { need, read, supabase } from "@/lib/server";
import type { Counts } from "@/lib/types";
export const metadata: Metadata = { title: "Dashboard" };
export default async function Page() {
  await need("staff");
  const [c] = await read<Counts[]>((await supabase()).rpc("staff_stage_counts"));
  const cards: [string, number, string][] = [["Unassigned", c.unassigned, "unassigned"], ["Submitted", c.submitted, "submitted"], ["Under Review", c.under_review, "under_review"], ["Document Revision", c.document_revision, "document_revision"], ["Completed", c.completed, "completed"]];
  return <><PageTitle title="Dashboard">Select a number to see those applications.</PageTitle><div className="grid grid-cols-2 gap-3 desk:grid-cols-5 desk:gap-5">{cards.map(([t, n, s]) =>
    <Link key={s} href={`/staff/applications?stage=${s}`} className="card hover:border-brand desk:p-5"><span className="sub block">{t}</span><span className="mt-1 block text-[28px] leading-none font-bold">{n}</span></Link>)}</div></>;
}
