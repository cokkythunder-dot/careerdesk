"use client";
import Link from "next/link";
import { useState } from "react";
import { showDate, today, type Job } from "@/lib/types";
import { FormButtons } from "./application-card";
import { act, useSave, values } from "./client";
import { Area, Badge, Confirm, Empty, Field, PageTitle, Problem } from "./ui";

function JobForm({ job, close }: { job?: Job; close: () => void }) {
  const { busy, error, save } = useSave();
  return <form className="grid gap-4 desk:grid-cols-2" onSubmit={async (e) => { e.preventDefault(); const v = values(e.currentTarget);
    if (await save(() => act(job ? "edit_job" : "add_job", { ...v, id: job?.id }), "Job saved.")) close(); }}>
    <Field label="Position" name="position" required maxLength={150} defaultValue={job?.position} /><Field label="Company" name="company" required maxLength={150} defaultValue={job?.company} />
    <Field label="Link, optional" name="link" type="url" maxLength={500} placeholder="https://" defaultValue={job?.link} /><Field label="Deadline, optional" name="deadline" type="date" defaultValue={job?.deadline ?? ""} />
    <Area className="desk:col-span-2" label="Note, optional" name="note" rows={2} maxLength={2000} defaultValue={job?.note} />
    <div className="col-span-full"><Problem>{error}</Problem></div><FormButtons busy={busy} save="Save job" cancel={close} /></form>;
}
function JobCard({ job }: { job: Job }) {
  const [edit, setEdit] = useState(false), { busy, error, save } = useSave();
  if (edit) return <li className="card"><JobForm job={job} close={() => setEdit(false)} /></li>;
  const late = !job.applied && !!job.deadline && job.deadline < today();
  return <li className="card"><div className="flex flex-wrap items-start justify-between gap-2"><div className="min-w-0"><h2 className="break-words">{job.position}</h2><p className="sub break-words">{job.company}</p></div>
    {job.applied ? <Badge tone="green">Applied</Badge> : <Badge tone={late ? "amber" : "grey"}>{!job.deadline ? "No deadline" : late ? `Closed ${showDate(job.deadline)}` : `Deadline ${showDate(job.deadline)}`}</Badge>}</div>
    {job.note && <p className="mt-2 text-sm break-words whitespace-pre-line">{job.note}</p>}
    <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1">{!job.applied && <Link className="btn-line" href={`/apply?job=${job.id}`}>Apply</Link>}
      {job.link && <a className="btn-text" href={job.link} target="_blank" rel="noopener noreferrer">Open link</a>}<button type="button" className="btn-text" onClick={() => setEdit(true)}>Edit</button>
      <Confirm label="Delete" question="Delete this saved job?" busy={busy} onYes={() => save(() => act("delete_job", { id: job.id }), "Saved job deleted.")} /></div><Problem>{error}</Problem></li>;
}
export function SavedJobs({ jobs }: { jobs: Job[] }) {
  const [add, setAdd] = useState(false);
  const button = <button type="button" className="btn" onClick={() => setAdd(true)}>Save a job</button>;
  return <><PageTitle title="Saved Jobs" action={!add && jobs.length > 0 && button}>Openings you found elsewhere, nearest deadline first.</PageTitle>
    {add && <div className="card mb-5"><JobForm close={() => setAdd(false)} /></div>}
    {jobs.length ? <ul className="grid gap-4">{jobs.map((j) => <JobCard key={j.id} job={j} />)}</ul> : !add && <Empty action={button}>No saved jobs yet. Keep the link and deadline of any opening here.</Empty>}</>;
}
