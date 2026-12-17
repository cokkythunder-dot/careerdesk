import type { Metadata } from "next";
import { ApplyForm } from "@/components/apply-form";
import { PageTitle } from "@/components/ui";
import { need, read, supabase } from "@/lib/server";
import type { Application, Cv, Job } from "@/lib/types";

export const metadata: Metadata = { title: "Submit Application" };
export default async function Page({ searchParams }: { searchParams: Promise<{ job?: string }> }) {
  const person = await need("user"), db = await supabase(), { job } = await searchParams;
  const [all, cvs, jobs] = await Promise.all([read<Application[]>(db.rpc("my_applications")),
    read<Cv[]>(db.from("cvs").select("id,name,original_name,is_main,created_at").order("created_at")), read<Job[]>(db.rpc("my_saved_jobs"))]);
  const draft = all.find((a) => a.stage === "draft") ?? null, from = jobs.find((j) => j.id === job && !j.applied) ?? null;
  return <><PageTitle title="Submit Application">Fill in your details and upload the required documents once. You can follow the status afterwards.</PageTitle>
    <ApplyForm key={from?.id ?? "none"} me={person} cvs={cvs} draft={draft} job={from} /></>;
}
