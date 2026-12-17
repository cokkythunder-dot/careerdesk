import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import postgres from "postgres";
export const URL_ = "http://127.0.0.1:54321";
export const sql = postgres("postgresql://postgres@127.0.0.1:54329/careerdesk", { onnotice() {} });
let n = 0;
export const client = () => createClient(URL_, "local-anon-key", { auth: { persistSession: false, autoRefreshToken: false } });
export type Person = { c: SupabaseClient; id: string; email: string; token: string };
export async function person(staff = false): Promise<Person> {
  const c = client(), email = `p${Date.now()}${n++}@example.com`;
  const { data, error } = await c.auth.signUp({ email, password: "password-1", options: { data: { full_name: `Person ${n}`, role: "staff" } } });
  if (error) throw error;
  if (staff) await sql`select private.make_staff(${email})`;
  return { c, id: data.user!.id, email, token: data.session!.access_token };
}
export async function files(p: { token: string }, body: Record<string, unknown>) {
  const r = await fetch(`${URL_}/functions/v1/files`, { method: "POST", headers: { Authorization: `Bearer ${p.token}`, "Content-Type": "application/json" }, body: JSON.stringify(body) });
  return { status: r.status, ...(await r.json()) } as any;
}
export const pdf = (size = 400) => { const b = new Uint8Array(size).fill(32); b.set(new TextEncoder().encode("%PDF-1.4\n")); return b; };
export async function upload(p: Person, where: { application_id?: string; type?: string }, body: Uint8Array = pdf(), extra = {}) {
  const l = await files(p, { action: "upload_link", ...where, size: body.length });
  if (l.status !== 200) return l;
  const put = await fetch(l.url, { method: "PUT", headers: { "Content-Type": "application/pdf" }, body: body as any });
  if (!put.ok) return { status: put.status, message: "upload refused" };
  return { path: l.path, ...(await files(p, { action: "confirm", ...where, path: l.path, name: "file.pdf", ...extra })) };
}
export const TYPES = ["cv", "transcript", "recommendation"];
export async function submitted(p: Person) {
  const { data: id, error } = await p.c.rpc("save_draft", { p_position: "Analyst", p_company: "Acme", p_motivation: "Because", p_saved_job: null });
  if (error) throw error;
  for (const type of TYPES) { const r = await upload(p, { application_id: id, type }); if (r.status !== 200) throw new Error(r.message); }
  const s = await p.c.rpc("submit_application", { p_id: id }); if (s.error) throw s.error;
  return id as string;
}
export const move = (s: Person, id: string, from: string, to: string, note = "", flagged: string[] = []) =>
  s.c.rpc("staff_save_update", { p_id: id, p_expected_stage: from, p_stage: to, p_note: note, p_flagged: flagged });
export const docs = async (p: Person, id: string) => (await p.c.from("documents").select("*").eq("application_id", id)).data!;
export const storedFiles = async (uid: string) => ((await (await fetch(`${URL_}/test/files`)).json()) as string[]).filter((f) => f.includes(uid));
