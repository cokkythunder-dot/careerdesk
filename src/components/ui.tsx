"use client";
import { useEffect, useId, useState, type ComponentProps, type ReactNode } from "react";
import { STAGES, type Stage } from "@/lib/types";

const TONES = { grey: "bg-[#e6eaf2] text-[#374052]", blue: "bg-[#dbe6ff] text-[#1e3fae]", amber: "bg-[#ffeac6] text-[#7a4300]",
  green: "bg-[#d4f2df] text-[#14653a]", red: "bg-[#fde0df] text-[#9b1c1c]" };
export const Badge = ({ tone = "grey", children }: { tone?: keyof typeof TONES; children: ReactNode }) => <span className={`badge ${TONES[tone]}`}>{children}</span>;
const STAGE_TONE: Record<Stage, keyof typeof TONES> = { draft: "grey", submitted: "grey", under_review: "blue", document_revision: "amber", accepted: "green", rejected: "red" };
export const StageBadge = ({ stage }: { stage: Stage }) => <Badge tone={STAGE_TONE[stage]}>{STAGES[stage]}</Badge>;

export function Field({ label, hint, className, ...p }: { label: string; hint?: string } & ComponentProps<"input">) {
  const id = useId();
  return <div className={className}><label className="label" htmlFor={id}>{label}</label>
    <input id={id} className="input" aria-describedby={hint && `${id}h`} {...p} />{hint && <p id={`${id}h`} className="mt-1 text-[13px] text-muted">{hint}</p>}</div>;
}
export function Area({ label, className, rows = 4, ...p }: { label: string } & ComponentProps<"textarea">) {
  const id = useId();
  return <div className={className}><label className="label" htmlFor={id}>{label}</label><textarea id={id} rows={rows} className="input" {...p} /></div>;
}
export function Select({ label, className, options, ...p }: { label: string; options: [string, string][] } & ComponentProps<"select">) {
  const id = useId();
  return <div className={className}><label className="label" htmlFor={id}>{label}</label>
    <select id={id} className="input" {...p}>{options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></div>;
}
export const Problem = ({ children }: { children?: ReactNode }) =>
  children ? <p role="alert" className="rounded-lg bg-[#fde0df] px-3 py-2 text-sm font-medium text-[#9b1c1c]">{children}</p> : null;

export function PageTitle({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return <div className="mb-4 flex flex-wrap items-end justify-between gap-3 desk:mb-5">
    <div><h1>{title}</h1>{children && <p className="sub mt-1">{children}</p>}</div>{action}</div>;
}
export const Empty = ({ children, action }: { children: ReactNode; action?: ReactNode }) =>
  <div className="card py-10 text-center"><p className="sub">{children}</p>{action && <div className="mt-4">{action}</div>}</div>;

/** Deleting asks once more in place. */
export function Confirm({ label, question, onYes, busy }: { label: string; question: string; onYes: () => void; busy?: boolean }) {
  const [ask, setAsk] = useState(false);
  if (!ask) return <button type="button" className="btn-text" onClick={() => setAsk(true)}>{label}</button>;
  return <span className="inline-flex flex-wrap items-center gap-x-3 text-sm">{question}
    <button type="button" autoFocus className="btn-text text-[#9b1c1c]" disabled={busy} onClick={onYes}>Yes, delete</button>
    <button type="button" className="btn-text" onClick={() => setAsk(false)}>Cancel</button></span>;
}
export function FileButton({ children, onFile, busy, label }: { children: ReactNode; onFile: (f: File) => void; busy?: boolean; label: string }) {
  return <label className={`btn-line relative shrink-0 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-brand ${busy ? "opacity-60" : ""}`}>
    {busy ? "Uploading…" : children}
    <input type="file" aria-label={label} accept="application/pdf,.pdf" disabled={busy} className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
      onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) onFile(f); }} /></label>;
}
export function Toaster() {
  const [message, setMessage] = useState("");
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const show = (e: Event) => { setMessage((e as CustomEvent).detail); clearTimeout(timer); timer = setTimeout(() => setMessage(""), 5000); };
    window.addEventListener("toast", show);
    return () => { window.removeEventListener("toast", show); clearTimeout(timer); };
  }, []);
  return <div role="status" className="pointer-events-none fixed inset-x-4 bottom-20 z-30 flex justify-center desk:bottom-8">
    {message && <p className="rounded-lg bg-ink px-4 py-3 text-sm font-medium text-white shadow-lg">{message}</p>}</div>;
}
