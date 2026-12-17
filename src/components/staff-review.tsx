"use client";
import Link from "next/link";
import { useState } from "react";
import { DOCS, STAGES, showDate, type StaffDetail, type Stage } from "@/lib/types";
import { act, useSave } from "./client";
import { Area, Badge, Problem, Select, StageBadge } from "./ui";

const NEXT: Partial<Record<Stage, Stage[]>> = { submitted: ["under_review"], under_review: ["document_revision", "accepted", "rejected"] };
export function StaffReview({ a }: { a: StaffDetail }) {
  const next = NEXT[a.stage] ?? [], { busy, error, save } = useSave();
  const [stage, setStage] = useState(next.length === 1 ? next[0] : ""), [note, setNote] = useState(""), [flags, setFlags] = useState<string[]>([]);
  const flagging = a.stage === "under_review";
  const toggle = (id: string) => { const f = flags.includes(id) ? flags.filter((x) => x !== id) : [...flags, id]; setFlags(f); if (f.length) setStage("document_revision"); };
  return <><p className="sub break-words"><Link href="/staff/applications" className="hover:underline">Applications</Link> / {a.full_name}</p><h1 className="mt-0.5 mb-4 break-words desk:mb-5">{a.position} · {a.full_name}</h1>
    <div className="grid items-start gap-5 desk:grid-cols-[630fr_437fr]"><section className="card">
      <div className="flex flex-wrap items-center justify-between gap-2"><h2>Applicant details</h2><StageBadge stage={a.stage} /></div>
      <p className="mt-3">{a.student_number ? `NIM ${a.student_number}` : "No student ID"} · Submitted {showDate(a.submitted_on)}</p><p className="sub mt-1 break-words">{a.company} · Assigned to {a.assignee ?? "nobody yet"}</p>
      <h2 className="mt-4">Motivation</h2><p className="mt-1 break-words whitespace-pre-line">{a.motivation}</p>
      <h2 className="mt-4">Documents</h2><ul className="mt-1">{a.documents.map((d) => { const flagged = d.state === "missing" || flags.includes(d.id);
        return <li key={d.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2"><span className="min-w-0"><a className="link break-all" href={`/api/open/document/${d.id}`} target="_blank" rel="noreferrer">{d.original_name}</a><span className="sub block">{DOCS[d.type]}</span></span>
          <span className="flex items-center gap-4">{flagging && <label className="flex min-h-9 cursor-pointer items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-brand" checked={flags.includes(d.id)} onChange={() => toggle(d.id)} aria-label={`Flag ${DOCS[d.type]}`} />Flag</label>}<Badge tone={flagged ? "amber" : "green"}>{flagged ? "Missing" : "Complete"}</Badge></span></li>; })}</ul>
      <h2 className="mt-4">History</h2><ul className="mt-1 space-y-1.5 text-sm text-muted">{a.history.map((h) => <li key={h.id}>{showDate(h.stage_date)} {STAGES[h.to_stage]} ({h.by}){h.note && <span className="block break-words whitespace-pre-line text-ink">{h.note}</span>}</li>)}</ul></section>
      <section className="card"><h2>Update stage</h2>{next.length ? <form className="mt-3 grid gap-4" onSubmit={(e) => { e.preventDefault(); save(() => act("staff_update", { id: a.id, expected: a.stage, stage, note, flagged: stage === "document_revision" ? flags : [] }), "Update saved."); }}>
        <Select label="New stage" value={stage} required onChange={(e) => { setStage(e.target.value as Stage); if (e.target.value !== "document_revision") setFlags([]); }} options={[...(next.length > 1 ? [["", "Choose a stage"] as [string, string]] : []), ...next.map((s) => [s, STAGES[s]] as [string, string])]} />
        {stage === "document_revision" && !flags.length && <p className="sub">Flag each document the User must replace.</p>}
        <Area label={`Note to User${stage === "document_revision" || stage === "rejected" ? "" : ", optional"}`} value={note} onChange={(e) => setNote(e.target.value)} required={stage === "document_revision" || stage === "rejected"} maxLength={2000} /><Problem>{error}</Problem>
        <button className="btn w-full" disabled={busy}>{busy ? "Saving…" : "Save Update"}</button></form>
        : <p className="sub mt-2">{a.stage === "document_revision" ? "Waiting for the User to replace the flagged documents and resubmit." : "This decision is final."}</p>}</section></div></>;
}
