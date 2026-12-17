import type { Metadata } from "next";
import Link from "next/link";
import { ApplicationCard } from "@/components/application-card";
import { Empty, PageTitle } from "@/components/ui";
import { need, read, supabase } from "@/lib/server";
import type { Application, Cv } from "@/lib/types";

export const metadata: Metadata = { title: "My Applications" };
export default async function Page() {
  await need("user");
  const db = await supabase();
  const [all, cvs] = await Promise.all([read<Application[]>(db.rpc("my_applications")),
    read<Cv[]>(db.from("cvs").select("id,name,original_name,is_main,created_at").order("created_at"))]);
  const draft = all.find((a) => a.stage === "draft"), list = all.filter((a) => a.stage !== "draft");
  return <>
    <PageTitle title="My Applications">No need to email staff. Your status updates here automatically.</PageTitle>
    {draft && <p className="card mb-5 flex flex-wrap items-center justify-between gap-2 py-3 desk:py-3">
      <span>You have an unfinished draft{draft.position && <> for <b className="font-semibold">{draft.position}</b></>}.</span><Link className="link" href="/apply">Continue draft</Link></p>}
    {list.length ? <div className="grid gap-9">{list.map((a) => <ApplicationCard key={a.id} a={a} cvs={cvs} />)}</div>
      : <Empty action={<Link className="btn" href="/apply">Start an application</Link>}>You have not submitted an application yet.</Empty>}
  </>;
}
