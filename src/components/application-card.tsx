"use client";
import { useState, type FormEvent } from "react";
import { DOC_TYPES, DOCS, STAGES, showDate, today, type Application, type Cv, type Doc, type DocType, type Stage } from "@/lib/types";
import { act, uploadPdf, useSave, values } from "./client";
import { Area, Badge, Confirm, Field, FileButton, Problem, Select, StageBadge } from "./ui";

type Step = { label: string; date: string; done: boolean };
function steps(a: Application): Step[] {
  const last = (s: Stage) => a.history.findLast((h) => h.to_stage === s)?.stage_date;
  const final = a.stage === "accepted" || a.stage === "rejected";
  const end: Step = { label: final ? STAGES[a.stage] : "Accepted / Rejected", done: final, date: final ? showDate(last(a.stage)) : "Pending" };
  const first: Step = { label: "Submitted", done: true, date: showDate(last("submitted")) };
  if (a.tracked_by === "self") {
    const on = final || a.stage === "under_review", when = last("under_review");
    return [first, { label: "Under Review", done: on && (!final || !!when), date: on ? (when ? showDate(when) : "Not recorded") : "Pending" }, end];
  }
  const review = last("under_review"), revision = last("document_revision");
  return [first, { label: "Under Review", done: !!review, date: review ? showDate(review) : "Pending" },
    { label: "Document Revision", done: !!revision, date: revision ? showDate(revision) : final ? "Not needed" : "Pending" }, end];
}
function Tracker({ a }: { a: Application }) {
  return <ol className="mt-5 grid gap-3 desk:auto-cols-fr desk:grid-flow-col desk:gap-0">{steps(a).map((s, i) =>
    <li key={i} className="flex items-center gap-3 desk:flex-col desk:gap-0 desk:text-center">
      <span aria-hidden className={`flex size-8 shrink-0 items-center justify-center rounded-full border-2 text-sm font-semibold desk:size-9 ${s.done ? "border-brand bg-brand text-white" : "border-field text-muted"}`}>{i + 1}</span>
      <span><span className="block font-semibold desk:mt-2">{s.label}</span><span className="block text-sm text-muted desk:mt-1">{s.date}</span></span></li>)}</ol>;
}

/** One document: open it, add it or replace it. */
export function DocumentRow({ type, doc, applicationId, editable, cvs }: { type: DocType; doc?: Doc; applicationId: string; editable: boolean; cvs: Cv[] }) {
  const { busy, error, save } = useSave();
  const missing = doc?.state === "missing";
  return <li className="py-1.5"><div className="flex flex-wrap items-center justify-between gap-2">
    <span className="min-w-0">{DOCS[type]}{doc && <a className="link block truncate text-sm" href={`/api/open/document/${doc.id}`} target="_blank" rel="noreferrer">{doc.original_name}</a>}</span>
    <span className="flex flex-wrap items-center gap-2">{missing && <Badge tone="amber">Missing</Badge>}
      {editable && <FileButton busy={busy} label={`${doc ? "Replace" : "Upload"} ${DOCS[type]}`} onFile={(f) => save(() => uploadPdf(f, { application_id: applicationId, type }), `${DOCS[type]} uploaded.`)}>{doc ? "Replace" : "Upload"}</FileButton>}</span></div>
    {editable && type === "cv" && cvs.length > 0 && <UseCv cvs={cvs} applicationId={applicationId} />}<Problem>{error}</Problem></li>;
}
export function UseCv({ cvs, applicationId }: { cvs: Cv[]; applicationId: string }) {
  const { busy, error, save } = useSave();
  const [cv, setCv] = useState(cvs.find((c) => c.is_main)?.id ?? cvs[0].id);
  return <div className="mt-2 flex items-center gap-2"><select aria-label="Saved CV" className="input min-h-9 py-1.5 text-sm" value={cv} onChange={(e) => setCv(e.target.value)}>
    {cvs.map((c) => <option key={c.id} value={c.id}>{c.name}{c.is_main ? " (main)" : ""}</option>)}</select>
    <button type="button" className="btn-line shrink-0 px-3 text-sm" disabled={busy} onClick={() => save(() => act("use_cv", { application_id: applicationId, cv_id: cv }), "CV added.")}>Use saved CV</button><Problem>{error}</Problem></div>;
}

export function ApplicationCard({ a, cvs }: { a: Application; cvs: Cv[] }) {
  const own = a.tracked_by === "self", { busy, error, save } = useSave();
  const [form, setForm] = useState<"" | "stage" | "edit" | "docs">("");
  const noted = a.history.findLast((h) => h.note), flagged = a.documents.filter((d) => d.state === "missing");
  const revision = a.stage === "document_revision", since = a.history.findLast((h) => h.to_stage === "document_revision")?.changed_at;
  const replaceable = (d?: Doc) => own || (revision && !!d && (d.state === "missing" || (!!since && d.uploaded_at! > since)));
  const send = (name: string, message: string) => async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const v = values(e.currentTarget);
    if (await save(() => act(name, { ...v, id: a.id }), message)) setForm("");
  };
  return <article className="grid gap-5 desk:grid-cols-2" aria-label={`${a.position} at ${a.company}`}>
    <section className="card desk:col-span-2">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0"><h2 className="text-lg font-bold break-words">{a.position}</h2><p className="sub break-words">{a.company} · Submitted {showDate(a.submitted_on)}</p></div>
        <div className="flex flex-wrap gap-2"><Badge>{own ? "Personal" : "Career Center"}</Badge><StageBadge stage={a.stage} /></div></div>
      <Tracker a={a} />
      {own && <div className="mt-5 border-t border-line pt-3">
        {!form && <div className="flex flex-wrap items-center gap-x-5 gap-y-1"><button type="button" className="btn-line" onClick={() => setForm("stage")}>Update stage</button>
          <button type="button" className="btn-text" onClick={() => setForm("edit")}>Edit details</button>
          <Confirm label="Delete" question="Delete this application and its files?" busy={busy} onYes={() => save(() => act("delete_application", { id: a.id }), "Application deleted.")} /></div>}
        {form === "stage" && <form onSubmit={send("personal_stage", "Stage updated.")} className="grid gap-4 desk:grid-cols-2">
          <Select label="New stage" name="stage" defaultValue={a.stage} options={(["submitted", "under_review", "accepted", "rejected"] as const).map((s) => [s, STAGES[s]])} />
          <Field label="Date" name="date" type="date" required defaultValue={today()} max={today()} />
          <Area className="desk:col-span-2" label="Note, optional" name="note" rows={3} maxLength={2000} />
          <FormButtons busy={busy} save="Save Update" cancel={() => setForm("")} /></form>}
        {form === "edit" && <form onSubmit={send("edit_personal", "Details saved.")} className="grid gap-4 desk:grid-cols-2">
          <Field label="Position" name="position" required maxLength={150} defaultValue={a.position} /><Field label="Company / program" name="company" required maxLength={150} defaultValue={a.company} />
          <Area className="desk:col-span-2" label="Motivation, optional" name="motivation" maxLength={3000} defaultValue={a.motivation} />
          <FormButtons busy={busy} save="Save" cancel={() => setForm("")} /></form>}
        <Problem>{error}</Problem></div>}
    </section>
    <section className="card"><h2>{own ? "My note" : "Staff note"}</h2>
      <p className="mt-2 break-words whitespace-pre-line">{noted ? noted.note : <span className="text-muted">{own ? "No note yet." : "No note from staff yet."}</span>}</p>
      {noted && <p className="sub mt-1">{STAGES[noted.to_stage]}, {showDate(noted.stage_date)}</p>}</section>
    <section className="card"><h2>Documents</h2>
      {revision || form === "docs" ? <ul className="mt-2">{DOC_TYPES.map((t) => { const d = a.documents.find((x) => x.type === t);
        return <DocumentRow key={t} type={t} doc={d} applicationId={a.id} editable={!!replaceable(d)} cvs={cvs} />; })}</ul>
        : <p className="mt-2">{a.documents.length ? a.documents.map((d, i) => <span key={d.id}>{i > 0 && " · "}<a className="link" href={`/api/open/document/${d.id}`} target="_blank" rel="noreferrer">{DOCS[d.type]}</a></span>) : <span className="text-muted">No documents added.</span>}</p>}
      {own ? <button type="button" className="btn-text mt-1" onClick={() => setForm(form === "docs" ? "" : "docs")}>{form === "docs" ? "Done" : "Change documents"}</button>
        : !revision ? <p className="sub mt-1">All received</p>
        : <div className="mt-3 grid gap-3"><p className="sub">{flagged.length ? `Replace ${flagged.length === 1 ? "the flagged document" : "every flagged document"}, then resubmit.` : "Everything is replaced. Resubmit to continue your review."}</p>
          <button type="button" className="btn" disabled={busy || flagged.length > 0} onClick={() => save(() => act("resubmit", { id: a.id }), "Application resubmitted.")}>Resubmit</button><Problem>{error}</Problem></div>}
    </section>
  </article>;
}
export const FormButtons = ({ busy, save, cancel }: { busy: boolean; save: string; cancel: () => void }) =>
  <div className="col-span-full flex flex-wrap gap-3"><button className="btn" disabled={busy}>{busy ? "Saving…" : save}</button><button type="button" className="btn-line min-h-11" onClick={cancel}>Cancel</button></div>;
