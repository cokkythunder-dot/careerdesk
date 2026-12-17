"use client";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { post, values } from "./client";
import { Field, Problem } from "./ui";

export function AuthForm({ mode }: { mode: "signin" | "signup" }) {
  const up = mode === "signup";
  const [busy, setBusy] = useState(false), [error, setError] = useState(""), [done, setDone] = useState("");
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const v = values(e.currentTarget);
    if (up && v.password !== v.confirm) return setError("The passwords do not match.");
    setBusy(true); setError(""); setDone("");
    try { const r = await post(`/api/auth/${mode}`, v); if (r.to) { window.location.href = r.to; return; } setDone(r.message); }
    catch (x) { setError((x as Error).message); }
    setBusy(false);
  }
  return <main className="flex min-h-dvh flex-col items-center justify-center px-4 py-8">
    <div className={`w-full desk:rounded-[14px] desk:border desk:border-line desk:bg-white desk:p-10 ${up ? "max-w-[586px]" : "max-w-[450px]"}`}>
      <p className="text-2xl font-bold text-brand">CareerDesk</p>
      <h1 className="mt-4 text-[22px] desk:text-2xl">{up ? "Create your account" : "Sign in"}</h1>
      <p className="sub mt-1 mb-5">{up ? "Use your email to apply and track your applications." : "Track your applications in one place."}</p>
      <form onSubmit={submit} className="grid gap-4">
        {up ? <div className="grid gap-4 desk:grid-cols-2">
          <Field label="Full name" name="full_name" autoComplete="name" required maxLength={120} />
          <Field label="Student ID (NIM), optional" name="student_number" maxLength={30} pattern="[A-Za-z0-9.\/\-]{3,30}" title="3 to 30 letters, numbers, dots, slashes or dashes" />
          <Field className="desk:col-span-2" label="Email" name="email" type="email" autoComplete="email" required />
          <Field label="Password" name="password" type="password" autoComplete="new-password" required minLength={8} maxLength={72} hint="At least 8 characters" />
          <Field label="Confirm password" name="confirm" type="password" autoComplete="new-password" required minLength={8} />
        </div> : <>
          <Field label="Email" name="email" type="email" autoComplete="email" required />
          <Field label="Password" name="password" type="password" autoComplete="current-password" required />
        </>}
        <Problem>{error}</Problem>
        {done && <p role="status" className="rounded-lg bg-[#d4f2df] px-3 py-2 text-sm font-medium text-[#14653a]">{done}</p>}
        <button className="btn w-full" disabled={busy}>{busy ? "Please wait…" : up ? "Create account" : "Sign in"}</button>
      </form>
      {!up && <p className="mt-4 text-center text-[13px] text-muted">Staff and Users use the same login. Role is set by your account.</p>}
    </div>
    <p className="sub mt-5">{up ? "Already have an account? " : "Don't have an account? "}<Link className="link" href={up ? "/login" : "/signup"}>{up ? "Sign in" : "Sign up"}</Link></p>
  </main>;
}
