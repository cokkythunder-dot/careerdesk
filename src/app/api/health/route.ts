import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import pkg from "../../../../package.json";

export const dynamic = "force-dynamic";

/** Public health check for uptime monitors. Shows no user data. */
export async function GET() {
  const started = Date.now();
  const url = process.env.SUPABASE_URL!, key = process.env.SUPABASE_PUBLISHABLE_KEY!;
  const check = async (fn: () => Promise<boolean>) => { try { return (await fn()) ? "ok" : "down"; } catch { return "down"; } };
  const [auth, database] = await Promise.all([
    check(async () => (await fetch(`${url}/auth/v1/health`, { headers: { apikey: key }, cache: "no-store", signal: AbortSignal.timeout(5000) })).ok),
    check(async () => !(await createClient(url, key, { auth: { persistSession: false } }).rpc("student_number_taken", { p_number: "health-check" })).error),
  ]);
  const ok = auth === "ok" && database === "ok";
  return NextResponse.json(
    { status: ok ? "ok" : "degraded", version: pkg.version, checks: { auth, database }, responseMs: Date.now() - started, time: new Date().toISOString() },
    { status: ok ? 200 : 503, headers: { "Cache-Control": "no-store" } },
  );
}
