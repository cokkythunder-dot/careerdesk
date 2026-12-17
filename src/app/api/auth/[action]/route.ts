import type { NextRequest } from "next/server";
import { z } from "zod";
import { home, reply, supabase, UserError } from "@/lib/server";
import type { Me } from "@/lib/types";

const email = z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address."));
const signUp = z.object({
  full_name: z.string().trim().min(1, "Full name is required.").max(120, "Full name is too long."),
  student_number: z.string().trim().regex(/^([A-Za-z0-9./-]{3,30})?$/, "Enter a valid student ID, or leave it empty."),
  email, password: z.string().min(8, "Use at least 8 characters for the password.").max(72, "Use at most 72 characters for the password."), confirm: z.string(),
}).refine((v) => v.password === v.confirm, "The passwords do not match.");
const signIn = z.object({ email, password: z.string().min(1, "Password is required.").max(200) });

export const POST = (req: NextRequest, { params }: { params: Promise<{ action: string }> }) => reply(req, async (body) => {
  const { action } = await params;
  const db = await supabase();
  const check = <T extends z.ZodType>(schema: T) => {
    const r = schema.safeParse(body);
    if (!r.success) throw new UserError(r.error.issues[0].message);
    return r.data;
  };
  if (action === "signout") { await db.auth.signOut({ scope: "local" }); return { to: "/login" }; }
  if (action === "signup") {
    const v = check(signUp);
    if (v.student_number) {
      const { data, error } = await db.rpc("student_number_taken", { p_number: v.student_number });
      if (error) throw new Error(error.message);
      if (data) throw new UserError("This student ID already has an account. Sign in instead.", 409);
    }
    const { data, error } = await db.auth.signUp({ email: v.email, password: v.password,
      options: { data: { full_name: v.full_name, student_number: v.student_number } } });
    // With email confirmation on, Supabase answers a duplicate with a user that has no identities.
    if (error?.code === "user_already_exists" || (data.user && !data.session && data.user.identities?.length === 0))
      throw new UserError("This email already has an account. Sign in instead.", 409);
    if (error?.code === "weak_password") throw new UserError("Choose a stronger password with at least 8 characters.");
    if (error?.status === 429) throw new UserError("Too many attempts. Wait a few minutes and try again.", 429);
    if (error) { console.error(error); throw new UserError("The account could not be created. Check your details and try again."); }
    if (!data.session) return { message: "Account created. Confirm your email address, then sign in." };
    return { to: home("user") };
  }
  if (action === "signin") {
    const { data, error } = await db.auth.signInWithPassword(check(signIn));
    if (error?.status === 429) throw new UserError("Too many attempts. Wait a few minutes and try again.", 429);
    if (error?.code === "email_not_confirmed") throw new UserError("This email address is not confirmed yet.", 403);
    if (error && error.status !== 400) { console.error(error); throw new UserError("Sign-in is unavailable. Please try again.", 503); }
    if (error) throw new UserError("Wrong email or password.", 401);
    const person = await db.from("users").select("role").eq("id", data.user.id);
    if (person.error || !person.data[0]) throw new Error(person.error?.message ?? "no user record");
    return { to: home(person.data[0].role as Me["role"]) };
  }
  throw new UserError("Not found.", 404);
});
