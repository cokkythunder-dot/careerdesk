"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { DOC_TYPES, DOCS, today, type Application, type Cv, type DocType, type Job, type Me } from "@/lib/types";
import { act, checkPdf, toast, uploadPdf, useSave } from "./client";
import { Area, Badge, Confirm, Field, FileButton, Problem } from "./ui";

export function ApplyForm({ me, cvs, draft, job }: { me: Me; cvs: Cv[]; draft: Application | null; job: Job | null }) {
  const router = useRouter(), { busy, error, save, setError } = useSave();
  const [own, setOwn] = useState(false), [uploading, setUploading] = useState("");
  const [f, setF] = useState({ position: job?.position ?? draft?.position ?? "", company: job?.company ?? draft?.company ?? "", motivation: draft?.motivation ?? "", date: today(), note: "" });
  const [files, setFiles] = useState<Partial<Record<DocType, File>>>({}); // personal applications: sent after saving
  const [cv, setCv] = useState(cvs.find((c) => c.is_main)?.id ?? "");
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const jobId = job?.id ?? (own ? null : draft?.saved_job_id ?? null);
  const saveDraft = async () => (await act("save_draft", { position: f.position, company: f.company, motivation: f.motivation, saved_job_id: jobId })).id as string;
  const docs = draft?.documents ?? [], has = (t: DocType) => docs.find((d) => d.type === t);

  const pick = (type: DocType) => async (file: File) => {
    if (own) { try { await checkPdf(file); setError(""); setFiles({ ...files, [type]: file }); } catch (e) { setError((e as Error).message); } return; }
    setUploading(type);
    await save(async () => uploadPdf(file, { application_id: await saveDraft(), type }), `${DOCS[type]} uploaded.`);
    setUploading("");
  };
  const submit = () => save(async () => {
    if (own) {
      const { id } = await act("create_personal", { ...f, saved_job_id: jobId });
      const failed: string[] = [];
      for (const t of DOC_TYPES) {
        try { if (files[t]) await uploadPdf(files[t], { application_id: id, type: t }); else if (t === "cv" && cv) await act("use_cv", { application_id: id, cv_id: cv }); }
        catch { failed.push(DOCS[t]); }
      }
      toast(failed.length ? `Application saved, but not uploaded: ${failed.join(", ")}. Add it on this page.` : "Application saved.");
    } else {
      const id = await saveDraft();
      if (!has("cv") && cv) await act("use_cv", { application_id: id, cv_id: cv });
      await act("submit", { id });
      toast("Application submitted.");
    }
    router.push("/applications");
  });

  const choice = (value: boolean, title: string, text: string) => <label className={`card flex cursor-pointer gap-3 py-3 desk:py-4 ${own === value ? "border-brand ring-1 ring-brand" : ""}`}>
    <input type="radio" name="method" className="mt-1 accent-brand" checked={own === value} onChange={() => { setOwn(value); setError(""); }} /><span><b className="font-semibold">{title}</b><span className="sub block">{text}</span></span></label>;
  return <form onSubmit={(e) => { e.preventDefault(); submit(); }}>
    <fieldset className="mb-5 grid gap-3 desk:grid-cols-2"><legend className="sr-only">How do you want to track this application?</legend>
      {choice(false, "Send to the Career Center", "Staff review your documents and update the stage.")}{choice(true, "Track it myself", "For an application you made elsewhere. Staff cannot see it.")}</fieldset>
    {job && !own && draft && draft.saved_job_id !== job.id && (draft.position || draft.company) &&
      <p className="mb-5 rounded-lg bg-[#ffeac6] px-4 py-3 text-sm text-[#7a4300]">You already have a draft{draft.position && ` for ${draft.position}`}. Saving here replaces its position and company with this saved job. Its documents stay.</p>}
    <div className="grid items-start gap-5 desk:grid-cols-[630fr_437fr]">
      <div className="card grid gap-4 desk:grid-cols-2">
        {!own && <><Field label="Full name" value={me.full_name} readOnly /><Field label="Student ID (NIM)" value={me.student_number ?? "Not given"} readOnly /></>}
        <Field label="Position" value={f.position} onChange={set("position")} maxLength={150} required={own} /><Field label="Company / program" value={f.company} onChange={set("company")} maxLength={150} required={own} />
        {own && <Field label="Date applied" type="date" value={f.date} max={today()} onChange={set("date")} required />}
        <Area className="desk:col-span-2" label={own ? "Motivation, optional" : "Motivation (short)"} placeholder="Write why you are applying…" value={f.motivation} onChange={set("motivation")} maxLength={3000} />
        {own && <Area className="desk:col-span-2" label="Note, optional" rows={2} value={f.note} onChange={set("note")} maxLength={2000} />}
      </div>
      <div className="card"><h2>{own ? "Documents, optional" : "Required documents"}</h2>
        <ul className="mt-2">{DOC_TYPES.map((t) => { const doc = own ? undefined : has(t), name = own ? files[t]?.name : doc?.original_name;
          return <li key={t} className="py-2"><div className="flex items-center justify-between gap-3"><span>{DOCS[t]}{t !== "recommendation" && " (PDF)"}</span>
            <FileButton busy={uploading === t} label={`${name ? "Replace" : "Upload"} ${DOCS[t]}`} onFile={pick(t)}>{name ? "Replace" : "Upload"}</FileButton></div>
            {name && <div className="mt-1.5 flex max-w-full"><Badge tone="green"><span className="max-w-64 truncate">{doc ? <a href={`/api/open/document/${doc.id}`} target="_blank" rel="noreferrer" className="hover:underline">{name}</a> : name}</span>&nbsp;{own ? "chosen" : "uploaded"}</Badge></div>}
            {t === "cv" && !name && cvs.length > 0 && <div className="mt-2"><select aria-label="Saved CV" className="input min-h-9 py-1.5 text-sm" value={cv} onChange={(e) => setCv(e.target.value)}>
              <option value="">No saved CV</option>{cvs.map((c) => <option key={c.id} value={c.id}>{c.name}{c.is_main ? " (main)" : ""}</option>)}</select><p className="mt-1 text-[13px] text-muted">{own ? "A copy is added when you save." : "A copy is added when you submit."}</p></div>}</li>; })}</ul>
        <p className="mt-1 text-sm text-muted">PDF only, max 5 MB per file.</p></div>
    </div>
    <div className="mt-5 grid gap-3"><Problem>{error}</Problem>
      <div className="flex flex-col-reverse gap-3 desk:flex-row desk:items-center desk:justify-end">
        {!own && draft && <Confirm label="Delete draft" question="Delete the draft and its files?" busy={busy} onYes={async () => { if (await save(() => act("delete_application", { id: draft.id }), "Draft deleted.")) setF({ ...f, position: "", company: "", motivation: "" }); }} />}
        {!own && <button type="button" className="btn-line min-h-11" disabled={busy} onClick={() => save(saveDraft, "Draft saved.")}>Save draft</button>}
        <button className="btn" disabled={busy}>{busy && !uploading ? "Please wait…" : own ? "Save application" : "Submit application"}</button></div></div>
  </form>;
}
