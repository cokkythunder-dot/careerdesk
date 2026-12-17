import { afterAll, describe, expect, it } from "vitest";
import { client, person, sql, URL_ } from "./helpers";
afterAll(() => sql.end());
let n = 0;
const PASS = "password-1", mail = () => `staff${Date.now()}${n++}@example.com`;
/** Stands for Authentication > Users > Add user in the Supabase dashboard. */
const addUser = (email: string) => fetch(`${URL_}/auth/v1/admin/users`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer local-service-key" }, body: JSON.stringify({ email, password: PASS, email_confirm: true }) });
const provision = (email: string, name = "Sari Staff") => sql`select private.provision_staff(${email}, ${name}) as id`;
const role = async (email: string) => (await sql`select role from public.users where email = ${email}`)[0]?.role;

describe("creating staff accounts", () => {
  it("turns an account made by a maintainer into staff that can sign in", async () => {
    const email = mail(), made = await (await addUser(email)).json();
    expect((await provision(email.toUpperCase()))[0].id).toBe(made.id); // the same ID as in Supabase Authentication
    const c = client(), { data, error } = await c.auth.signInWithPassword({ email, password: PASS });
    expect(error).toBeNull(); expect(data.user!.id).toBe(made.id);
    expect((await c.from("users").select("id,role,full_name")).data).toEqual([{ id: made.id, role: "staff", full_name: "Sari Staff" }]);
    expect((await c.rpc("staff_stage_counts")).error).toBeNull();
    expect((await sql`select 1 from public.profiles where user_id = ${made.id}`).length).toBe(0);
  });
  it("refuses an account from the Sign Up page and leaves it unchanged", async () => {
    const u = await person();
    const before = await sql`select * from public.users where id = ${u.id}`;
    await expect(provision(u.email)).rejects.toThrow("already been used");
    expect(await sql`select * from public.users where id = ${u.id}`).toEqual(before);
    expect((await u.c.from("profiles").select("user_id")).data!.length).toBe(1);
  });
  it("refuses an unconfirmed email, an unknown email, a missing name and a second run", async () => {
    const email = mail(); await addUser(email);
    await sql`update auth.users set email_confirmed_at = null where email = ${email}`;
    await expect(provision(email)).rejects.toThrow("not confirmed");
    await sql`update auth.users set email_confirmed_at = now() where email = ${email}`;
    await expect(provision(email, " ")).rejects.toThrow("full name");
    expect(await role(email)).toBe("user");
    await provision(email);
    await expect(provision(email)).rejects.toThrow("already staff");
    await expect(provision(mail())).rejects.toThrow("No account");
  });
  it("refuses a second account with the same email", async () => {
    const email = mail(); await addUser(email);
    expect((await addUser(email.toUpperCase())).status).toBe(422);
    expect((await sql`select 1 from public.users where lower(email) = ${email}`).length).toBe(1);
  });
  it.each(["anon", "authenticated", "service_role"])("%s cannot run it", async (who) => {
    const [r] = await sql`select has_function_privilege(${who}, 'private.provision_staff(text, text)', 'execute') as ok`;
    expect(r.ok).toBe(false);
  });
});
