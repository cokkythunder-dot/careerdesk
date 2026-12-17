import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { fresh, makeStaff, query, signOut, signUp } from "./helpers";

test("accessibility check on every screen", async ({ page: p }) => {
  const bad: string[] = [];
  const check = async (url: string) => { await p.goto(url); const r = await new AxeBuilder({ page: p }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze(); bad.push(...r.violations.map((v) => `${url}: ${v.id} ${v.nodes[0].html.slice(0, 120)}`)); };
  for (const u of ["/login", "/signup"]) await check(u);
  await signUp(p, "Indah");
  const post = (n: string, d: object) => p.evaluate(async ([a, b]) => (await fetch(`/api/actions/${a}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) })).json(), [n, d] as const);
  await post("create_personal", { position: "P", company: "C", motivation: "", date: "2026-11-01", note: "n", saved_job_id: null }); await post("add_job", { position: "P", company: "C" }); const g = await post("add_goal", { title: "G", area: "development" }); await post("add_task", { goal_id: g.id, title: "T" }); await post("add_entry", { type: "skill", title: "S" });
  for (const u of ["dashboard", "applications", "apply", "saved-jobs", "plan", "profile", "cvs", "help"]) await check(`/${u}`);
  await signOut(p); const s = await signUp(p, "Staff", fresh("s")); makeStaff(s);
  await check("/staff/applications"); await check("/staff/dashboard");
  const id = query("select id from applications where tracked_by = 'career_center' and stage = 'under_review' limit 1"); if (id) await check(`/staff/applications/${id}`);
  expect(bad).toEqual([]);
});

test("the staff list loads within 3 seconds with 200 applications", async ({ page: p }, info) => {
  test.skip(info.project.name === "mobile"); const u = await signUp(p, "Bulk"); await signOut(p);
  query(`insert into applications (user_id, tracked_by, position, company, motivation, stage, submitted_at) select id, 'career_center', 'Role ' || n, 'Co', 'm', 'submitted', now() from users, generate_series(1, 200) n where email = '${u}'`);
  const s = await signUp(p, "Staff", fresh("s")); makeStaff(s); const t = Date.now(); await p.goto("/staff/applications"); await expect(p.getByText("Role 200").locator("visible=true")).toBeVisible(); const ms = Date.now() - t;
  query(`delete from applications where user_id = (select id from users where email = '${u}')`); console.log(`staff list: ${ms} ms`); expect(ms).toBeLessThan(3000);
});

test("the health check answers without signing in and shows no user data", async ({ request }) => {
  const r = await request.get("/api/health");
  expect(r.status()).toBe(200);
  const body = await r.json();
  expect(body).toMatchObject({ status: "ok", checks: { auth: "ok", database: "ok" } });
  expect(Object.keys(body).sort()).toEqual(["checks", "responseMs", "status", "time", "version"]);
});
