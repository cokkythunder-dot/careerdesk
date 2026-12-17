"use client";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { Counts } from "@/lib/types";

export function StaffFilters({ q, stage, counts: c }: { q: string; stage: string; counts: Counts }) {
  const router = useRouter(), path = usePathname(), [text, setText] = useState(q), first = useRef(true);
  const go = (t: string, s: string) => { const p = new URLSearchParams(); if (t.trim()) p.set("q", t.trim()); if (s) p.set("stage", s); router.replace(`${path}${p.size ? `?${p}` : ""}`, { scroll: false }); };
  useEffect(() => { if (first.current) { first.current = false; return; } const timer = setTimeout(() => go(text, stage), 300); return () => clearTimeout(timer); }, [text]); // eslint-disable-line react-hooks/exhaustive-deps
  const chips: [string, string, string][] = [["", "All", "bg-[#e6eaf2] text-[#374052]"], ["submitted", `Submitted ${c.submitted}`, "bg-[#e6eaf2] text-[#374052]"], ["under_review", `Under Review ${c.under_review}`, "bg-[#dbe6ff] text-[#1e3fae]"], ["document_revision", `Revisions ${c.document_revision}`, "bg-[#ffeac6] text-[#7a4300]"], ["completed", `Completed ${c.completed}`, "bg-[#d4f2df] text-[#14653a]"]];
  return <div className="grid min-w-0 gap-3 desk:grid-cols-[240fr_180fr]"><input type="search" aria-label="Search name or position" placeholder="Search name or position" className="input" value={text} maxLength={150} onChange={(e) => setText(e.target.value)} />
    <select aria-label="Stage" className="input hidden desk:block" value={stage} onChange={(e) => go(text, e.target.value)}>{[["", "All stages"], ["submitted", "Submitted"], ["under_review", "Under Review"], ["document_revision", "Document Revision"], ["accepted", "Accepted"], ["rejected", "Rejected"], ["completed", "Completed"], ["unassigned", "Unassigned"]].map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
    <div role="group" aria-label="Stage" className="flex flex-wrap gap-2 desk:hidden">{chips.map(([v, t, tone]) => <button key={v} type="button" aria-pressed={stage === v} onClick={() => go(text, v)} className={`badge min-h-8 ${tone} ${stage === v ? "ring-2 ring-brand" : ""}`}>{t}</button>)}</div></div>;
}
