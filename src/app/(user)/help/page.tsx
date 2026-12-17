import type { Metadata } from "next";
import { PageTitle, StageBadge } from "@/components/ui";
import type { Stage } from "@/lib/types";
export const metadata: Metadata = { title: "Help" };
const stages: [Stage, string][] = [["submitted", "The Career Center has your application. Nothing to do yet."], ["under_review", "A staff member is checking your documents."],
  ["document_revision", "Staff flagged a document. Read the staff note, replace the file on My Applications, then select Resubmit."],
  ["accepted", "Your application was accepted. This stage is final."], ["rejected", "Your application was not accepted. The staff note explains why. This stage is final."]];
const Section = ({ title, children }: { title: string; children: React.ReactNode }) => <section className="card"><h2 className="mb-2">{title}</h2>{children}</section>;
export default function Page() {
  return <><PageTitle title="Help">What each stage means and which documents you need.</PageTitle><div className="grid items-start gap-5 desk:grid-cols-2">
    <Section title="Application stages"><dl className="grid gap-3">{stages.map(([s, t]) => <div key={s}><dt><StageBadge stage={s} /></dt><dd className="mt-1">{t}</dd></div>)}</dl></Section>
    <div className="grid gap-5"><Section title="Documents"><ul className="list-disc space-y-1.5 pl-5"><li>Career Center applications need three files: CV, transcript and recommendation letter.</li><li>Each file must be a PDF of at most 5 MB.</li><li>You cannot change documents after submitting, unless staff flag one.</li><li>Only you and Career Center staff can open them.</li></ul></Section>
      <Section title="Two ways to track"><ul className="list-disc space-y-1.5 pl-5"><li><b className="font-semibold">Career Center:</b> staff review the application and update its stage.</li><li><b className="font-semibold">Personal:</b> you record an application made elsewhere and update it yourself. Staff never see it.</li></ul></Section>
      <Section title="Updates and passwords"><ul className="list-disc space-y-1.5 pl-5"><li>CareerDesk does not send email. New stages and notes appear on My Applications.</li><li>If you forget your password, contact your Career Center.</li></ul></Section></div></div></>;
}
