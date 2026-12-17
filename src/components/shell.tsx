"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Me } from "@/lib/types";
import { post } from "./client";

type Item = { href: string; label: string; icon?: ReactNode };
const svg = (d: ReactNode) => <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{d}</svg>;
const USER: Item[] = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/applications", label: "My Applications", icon: svg(<><path d="M6 3h8l4 4v14H6z" /><path d="M9 11h6M9 15h6" /></>) },
  { href: "/apply", label: "Apply", icon: svg(<><circle cx="12" cy="12" r="9" /><path d="M12 8v8M8 12h8" /></>) },
  { href: "/saved-jobs", label: "Saved Jobs" }, { href: "/plan", label: "Career Plan" },
  { href: "/help", label: "Help", icon: svg(<><circle cx="12" cy="12" r="9" /><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .8-1 1.7M12 17h.01" /></>) },
];
const STAFF: Item[] = [
  { href: "/staff/applications", label: "Applications", icon: svg(<path d="M4 6h16M4 12h16M4 18h16" />) },
  { href: "/staff/dashboard", label: "Dashboard", icon: svg(<><rect x="4" y="4" width="7" height="7" /><rect x="13" y="4" width="7" height="7" /><rect x="4" y="13" width="7" height="7" /><rect x="13" y="13" width="7" height="7" /></>) },
];
const OWN: Item[] = [{ href: "/profile", label: "My Profile" }, { href: "/cvs", label: "My CVs" }];

export function Shell({ me, children }: { me: Me; children: ReactNode }) {
  const path = usePathname(), staff = me.role === "staff", items = staff ? STAFF : USER, own = staff ? [] : OWN;
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    const close = (e: MouseEvent | KeyboardEvent) => { if (e instanceof KeyboardEvent ? e.key === "Escape" : !box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", close); document.addEventListener("keydown", close);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", close); };
  }, []);
  const on = (h: string) => path === h || path.startsWith(`${h}/`);
  const out = async () => { const { to } = await post("/api/auth/signout"); window.location.href = to; };
  const name = staff ? "Career Center Staff" : me.full_name;
  const row = (i: Item) => <Link key={i.href} href={i.href} aria-current={on(i.href) ? "page" : undefined}
    className={`block px-4 py-2.5 hover:bg-page ${on(i.href) ? "font-semibold text-brand" : ""}`}>{i.label}</Link>;

  return <>
    <header className="sticky top-0 z-20 border-b border-line bg-white">
      <div className="mx-auto flex h-14 max-w-[1200px] items-center justify-between gap-6 px-4 desk:h-16 desk:px-10">
        <Link href={staff ? "/staff/applications" : "/applications"} className="text-lg font-bold text-brand">CareerDesk</Link>
        <nav aria-label="Main" className="hidden gap-5 text-[15px] lg:gap-7 font-medium text-muted desk:flex">
          {items.map((i) => <Link key={i.href} href={i.href} aria-current={on(i.href) ? "page" : undefined}
            className={on(i.href) ? "font-semibold text-brand" : "hover:text-ink"}>{i.label}</Link>)}
        </nav>
        <div ref={box} className="relative flex items-center text-[15px] text-muted">
          <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className={`py-2 hover:text-ink ${staff ? "desk:hidden" : ""}`}>
            <span className="desk:hidden">Menu</span><span className="hidden max-w-40 truncate align-bottom desk:inline-block">{name}</span></button>
          {staff && <span className="hidden desk:inline">{name}</span>}
          <span className="mx-1.5 hidden desk:inline">·</span>
          <button type="button" onClick={out} className="hidden py-2 hover:text-ink desk:inline">Sign out</button>
          {open && <div className="absolute top-full right-0 w-56 rounded-xl border border-line bg-white py-2 text-ink shadow-lg">
            <p className="truncate px-4 py-2 text-sm text-muted desk:hidden">{name}</p>
            <div className="desk:hidden">{items.map(row)}</div>{own.map(row)}
            <button type="button" onClick={out} className="block w-full px-4 py-2.5 text-left hover:bg-page desk:hidden">Sign out</button></div>}
        </div>
      </div>
    </header>
    <main className="mx-auto max-w-[1200px] px-4 pt-5 pb-28 desk:px-14 desk:pt-9 desk:pb-16">{children}</main>
    <nav aria-label="Shortcuts" className="fixed inset-x-0 bottom-0 z-20 flex h-14 border-t border-line bg-white desk:hidden">
      {items.filter((i) => i.icon).map((i) => <Link key={i.href} href={i.href} aria-label={i.label} aria-current={on(i.href) ? "page" : undefined}
        className={`flex flex-1 items-center justify-center ${on(i.href) ? "text-brand" : "text-muted"}`}>{i.icon}</Link>)}
    </nav>
  </>;
}
