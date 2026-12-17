"use client";
import { useState } from "react";
import { showDate, type Cv } from "@/lib/types";
import { FormButtons } from "./application-card";
import { act, uploadPdf, useSave, values } from "./client";
import { Badge, Confirm, Empty, Field, FileButton, PageTitle, Problem } from "./ui";

function Row({ cv }: { cv: Cv }) {
  const [edit, setEdit] = useState(false), { busy, error, save } = useSave();
  return <li className="card">{edit ? <form className="grid gap-4" onSubmit={async (e) => { e.preventDefault(); const { name } = values(e.currentTarget); if (await save(() => act("rename_cv", { id: cv.id, name }), "CV renamed.")) setEdit(false); }}>
    <Field label="CV name" name="name" required maxLength={100} autoFocus defaultValue={cv.name} /><FormButtons busy={busy} save="Save" cancel={() => setEdit(false)} /></form>
    : <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2"><div className="min-w-0"><p className="flex flex-wrap items-center gap-2"><a className="link break-words" href={`/api/open/cv/${cv.id}`} target="_blank" rel="noreferrer">{cv.name}</a>{cv.is_main && <Badge tone="green">Main</Badge>}</p>
      <p className="sub break-all">{cv.original_name} · Uploaded {showDate(cv.created_at)}</p></div>
      <div className="flex flex-wrap items-center gap-x-5">{!cv.is_main && <button type="button" className="btn-text" disabled={busy} onClick={() => save(() => act("main_cv", { id: cv.id }), "Main CV changed.")}>Set as main</button>}
        <button type="button" className="btn-text" aria-label={`Rename ${cv.name}`} onClick={() => setEdit(true)}>Rename</button><Confirm label="Delete" question="Delete this CV?" busy={busy} onYes={() => save(() => act("delete_cv", { id: cv.id }), "CV deleted.")} /></div></div>}<Problem>{error}</Problem></li>;
}
export function MyCvs({ cvs }: { cvs: Cv[] }) {
  const { busy, error, save } = useSave(), full = cvs.length >= 5;
  const button = full ? null : <FileButton busy={busy} label="Upload CV" onFile={(f) => save(() => uploadPdf(f), "CV uploaded.")}>Upload CV</FileButton>;
  return <><PageTitle title="My CVs" action={cvs.length > 0 && button}>Keep up to 5 CVs and choose one when you apply. PDF only, max 5 MB per file.</PageTitle>
    <div className="mb-4 empty:hidden"><Problem>{error}</Problem>{full && <p className="sub">You have 5 CVs. Delete one to upload another.</p>}</div>
    {cvs.length ? <ul className="grid gap-3">{cvs.map((c) => <Row key={c.id} cv={c} />)}</ul> : <Empty action={button}>No CVs yet. The first one you upload becomes your main CV.</Empty>}
    {cvs.length > 0 && <p className="sub mt-4">Applications keep their own copy, so changes here never affect what you already sent.</p>}</>;
}
