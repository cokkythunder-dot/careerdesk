import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { NextResponse, type NextRequest } from "next/server";
import { cache } from "react";
import type { Me } from "./types";

export const cookieOptions = { httpOnly: true, sameSite: "lax" as const, secure: process.env.VERCEL === "1", path: "/" };

export async function supabase() {
  const jar = await cookies();
  return createServerClient(process.env.SUPABASE_URL!, process.env.SUPABASE_PUBLISHABLE_KEY!, {
    cookieOptions,
    cookies: {
      getAll: () => jar.getAll(),
      // Server components cannot set cookies; proxy.ts refreshes the session instead.
      setAll: (list) => { try { list.forEach((c) => jar.set(c.name, c.value, c.options)); } catch {} },
    },
  });
}
export type Db = Awaited<ReturnType<typeof supabase>>;

/** The signed-in person, confirmed with Supabase on every request. */
export const me = cache(async (): Promise<Me | null> => {
  const db = await supabase();
  const { data: { user } } = await db.auth.getUser();
  if (!user) return null;
  const { data, error } = await db.from("users").select("id,role,full_name,email,student_number").eq("id", user.id);
  if (error) throw new Error(error.message);
  return (data[0] as Me) ?? null;
});

export const home = (role: Me["role"]) => (role === "staff" ? "/staff/dashboard" : "/dashboard");

/** For pages: sends visitors to Login and the wrong role to its own home. */
export async function need(role: Me["role"]): Promise<Me> {
  const person = await me();
  if (!person) redirect("/login");
  if (person.role !== role) redirect(home(person.role));
  return person;
}

export async function read<T>(query: PromiseLike<{ data: unknown; error: { message: string; code?: string } | null }>): Promise<T> {
  const { data, error } = await query;
  if (error) throw Object.assign(new Error(error.message), { code: error.code });
  return data as T;
}

export class UserError extends Error { constructor(message: string, public status = 400) { super(message); } }

const STATUS: Record<string, number> = { CD400: 400, CD401: 401, CD403: 403, CD404: 404, CD409: 409 };
/** Turns a database or file-service error into one that is safe to show. */
export function explain(error: { code?: string; message: string }): UserError {
  if (error.code && STATUS[error.code]) return new UserError(error.message, STATUS[error.code]);
  if (error.code === "42501") return new UserError("You are not allowed to do this.", 403);
  if (error.code === "23514") return new UserError("Please check the dates, link and text lengths.");
  console.error(error);
  return new UserError("Something went wrong. Please try again.", 500);
}

/** Calls the file service inside Supabase as the signed-in person. */
export async function fileService(db: Db, body: object) {
  const { data: { session } } = await db.auth.getSession();
  if (!session) throw new UserError("Sign in first.", 401);
  const res = await fetch(`${process.env.SUPABASE_URL}/functions/v1/files`, {
    method: "POST", cache: "no-store", body: JSON.stringify(body),
    headers: { "Content-Type": "application/json", apikey: process.env.SUPABASE_PUBLISHABLE_KEY!, Authorization: `Bearer ${session.access_token}` },
  });
  const data = await res.json().catch(() => ({ message: "File service unavailable" }));
  if (!res.ok) throw explain(data);
  return data;
}

/** Wraps an API route: same-site check, JSON parsing and safe errors. */
export async function reply(req: NextRequest, run: (body: any) => Promise<unknown>) {
  try {
    const origin = req.headers.get("origin");
    if (!origin || new URL(origin).host !== req.headers.get("host")) throw new UserError("Request refused.", 403);
    const body = await req.json().catch(() => { throw new UserError("Invalid request."); });
    return NextResponse.json((await run(body)) ?? { ok: true });
  } catch (e) {
    if (!(e instanceof UserError)) console.error(e);
    const known = e instanceof UserError;
    return NextResponse.json({ message: known ? e.message : "Something went wrong. Please try again." }, { status: known ? e.status : 500 });
  }
}
