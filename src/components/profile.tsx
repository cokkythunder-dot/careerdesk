"use client";
import { useState } from "react";
import type { Entry, Me } from "@/lib/types";
import { FormButtons } from "./application-card";
import { act, useSave, values } from "./client";
import { Area, Confirm, Field, PageTitle, Problem } from "./ui";

type Type = Entry["type"];
const KINDS: Record<Type, { title: string; one: string; name: string; empty: string }> = {
  education: { title: "Education", one: "education", name: "Degree or program", empty: "Add where you study or studied." },
  experience: { title: "Experience", one: "experience", name: "Role", empty: "Add jobs, internships, projects or volunteering." },
  skill: { title: "Skills", one: "skill", name: "Skill", empty: "Add skills you want to be known for." },
  link: { title: "Links", one: "link", name: "Name", empty: "Add a portfolio, LinkedIn or GitHub page." },
};
const month = (d: string) => new Intl.DateTimeFormat("en-GB", { month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${d}T00:00:00Z`));

function EntryForm({ type, entry, close }: { type: Type; entry?: Entry; close: () => void }) {
  const { busy, error, save } = useSave(), long = type === "education" || type === "experience";
  return <form className="my-2 grid gap-4 desk:grid-cols-2" onSubmit={async (e) => { e.preventDefault(); const v = values(e.currentTarget);
    if (await save(() => act(entry ? "edit_entry" : "add_entry", { ...v, type, id: entry?.id }), "Profile saved.")) close(); }}>
    <Field label={KINDS[type].name} name="title" required maxLength={150} autoFocus defaultValue={entry?.title} />
    {long && <><Field label={type === "education" ? "School or university" : "Organization"} name="organization" maxLength={150} defaultValue={entry?.organization} />
      <Field label="Start date, optional" name="start_date" type="date" defaultValue={entry?.start_date ?? ""} /><Field label="End date, optional" name="end_date" type="date" defaultValue={entry?.end_date ?? ""} hint="Leave empty if it is ongoing" />
      <Area className="desk:col-span-2" label="Description, optional" name="description" rows={3} maxLength={2000} defaultValue={entry?.description} /></>}
    {type === "link" && <Field label="Address" name="url" type="url" required maxLength={500} placeholder="https://" defaultValue={entry?.url} />}
    <div className="col-span-full"><Problem>{error}</Problem></div><FormButtons busy={busy} save="Save" cancel={close} /></form>;
}
function Row({ entry: x }: { entry: Entry }) {
  const [edit, setEdit] = useState(false), { busy, error, save } = useSave();
  if (edit) return <li><EntryForm type={x.type} entry={x} close={() => setEdit(false)} /></li>;
  const when = x.start_date || x.end_date ? `${x.start_date ? month(x.start_date) : ""} – ${x.end_date ? month(x.end_date) : "now"}` : "";
  return <li className="flex flex-wrap items-start justify-between gap-x-4 border-t border-line py-2.5"><div className="min-w-0 flex-1 basis-52">
    <p className="font-semibold break-words">{x.url ? <a className="link" href={x.url} target="_blank" rel="noopener noreferrer">{x.title}</a> : x.title}</p>{(x.organization || when) && <p className="sub">{[x.organization, when].filter(Boolean).join(" · ")}</p>}
    {x.description && <p className="mt-1 text-sm break-words whitespace-pre-line">{x.description}</p>}<Problem>{error}</Problem></div>
    <div className="flex gap-4"><button type="button" className="btn-text" aria-label={`Edit ${x.title}`} onClick={() => setEdit(true)}>Edit</button><Confirm label="Delete" question="Delete this?" busy={busy} onYes={() => save(() => act("delete_entry", { id: x.id }), "Deleted.")} /></div></li>;
}
function Section({ type, entries }: { type: Type; entries: Entry[] }) {
  const [add, setAdd] = useState(false), k = KINDS[type];
  return <section className="card"><div className="mb-2 flex items-center justify-between"><h2>{k.title}</h2>{!add && <button type="button" className="btn-text" onClick={() => setAdd(true)}>Add {k.one}</button>}</div>
    {add && <EntryForm type={type} close={() => setAdd(false)} />}{entries.length ? <ul>{entries.map((e) => <Row key={e.id} entry={e} />)}</ul> : !add && <p className="sub">{k.empty}</p>}</section>;
}
export function Profile({ me, profile, entries }: { me: Me; profile: { summary: string; career_interest: string }; entries: Entry[] }) {
  const { busy, error, save } = useSave();
  return <><PageTitle title="My Profile">{me.full_name} · {me.email}{me.student_number && ` · NIM ${me.student_number}`}</PageTitle>
    <div className="grid items-start gap-5 desk:grid-cols-[437fr_630fr]">
      <form className="card grid gap-4" onSubmit={(e) => { e.preventDefault(); const v = values(e.currentTarget); save(() => act("save_profile", v), "Profile saved."); }}><h2>About me</h2>
        <Field label="Career interest" name="career_interest" maxLength={200} placeholder="For example: data analysis in health care" defaultValue={profile.career_interest} />
        <Area label="Summary" name="summary" rows={6} maxLength={2000} placeholder="Two or three sentences about you" defaultValue={profile.summary} /><Problem>{error}</Problem><button className="btn" disabled={busy}>{busy ? "Saving…" : "Save"}</button></form>
      <div className="grid gap-5">{(Object.keys(KINDS) as Type[]).map((t) => <Section key={t} type={t} entries={entries.filter((e) => e.type === t)} />)}</div></div></>;
}
