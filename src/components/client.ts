"use client";
import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";

export async function post(url: string, body: object = {}) {
  let res: Response;
  try { res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }); }
  catch { throw new Error("No connection. Check your internet and try again."); }
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && !url.startsWith("/api/auth")) { window.location.href = "/login"; }
  if (!res.ok) throw new Error(data.message ?? "Something went wrong. Please try again.");
  return data;
}
export const act = (name: string, body: object = {}) => post(`/api/actions/${name}`, body);

const MAX = 5 * 1024 * 1024;
export async function checkPdf(file: File) {
  if (file.size > MAX) throw new Error("This file is larger than 5 MB.");
  if ((await file.slice(0, 5).text()) !== "%PDF-") throw new Error("This file is not a PDF.");
}
/** Asks for a one-file link, sends the PDF straight to private storage, then has it checked. */
export async function uploadPdf(file: File, target: { application_id?: string; type?: string; cv_name?: string } = {}) {
  await checkPdf(file);
  const { cv_name = "", ...where } = target;
  const { url, path } = await act("upload_link", { ...where, size: file.size });
  const res = await fetch(url, { method: "PUT", headers: { "Content-Type": "application/pdf" }, body: file }).catch(() => null);
  if (!res?.ok) throw new Error("The upload did not finish. Try again.");
  await act("confirm_upload", { ...where, path, name: file.name.slice(0, 300), cv_name });
}

export const toast = (message: string) => window.dispatchEvent(new CustomEvent("toast", { detail: message }));

/** Runs a change, shows its state, then reloads the page's data. */
export function useSave() {
  const router = useRouter();
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  const save = useCallback(async (run: () => Promise<unknown>, done?: string) => {
    setBusy(true); setError("");
    try { await run(); if (done) toast(done); router.refresh(); return true; }
    catch (e) { setError((e as Error).message); return false; }
    finally { setBusy(false); }
  }, [router]);
  return { busy, error, save, setError };
}
export const values = (form: HTMLFormElement) => Object.fromEntries(new FormData(form)) as Record<string, string>;
