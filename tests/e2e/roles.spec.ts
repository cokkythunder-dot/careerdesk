import { expect, test } from "@playwright/test";
import { go, provisionStaff, signIn, signOut, signUp } from "./helpers";

test("one Login page sends each role to its own dashboard", async ({ page: p }) => {
  const user = await signUp(p, "Rani User"); await signOut(p);
  const staff = await provisionStaff("Tono Staff");
  await signIn(p, user); await expect(p).toHaveURL(/:\d+\/dashboard$/);
  for (const u of ["/staff/dashboard", "/staff/applications", `/staff/applications/${crypto.randomUUID()}`]) { await p.goto(u); await expect(p).toHaveURL(/:\d+\/dashboard$/); }
  await p.goto("/login"); await expect(p).toHaveURL(/:\d+\/dashboard$/); await signOut(p);
  await signIn(p, staff); await expect(p).toHaveURL(/\/staff\/dashboard$/);
  for (const u of ["/", "/login", "/dashboard", "/applications", "/apply", "/saved-jobs", "/plan", "/profile", "/cvs"]) { await p.goto(u); await expect(p).toHaveURL(/\/staff\/dashboard$/); }
  await go(p, "Applications"); await expect(p).toHaveURL(/\/staff\/applications$/);
});

test("the API keeps User and staff actions apart", async ({ page: p, baseURL, playwright }) => {
  const own = { origin: baseURL! }, id = crypto.randomUUID(), update = { id, expected: "submitted", stage: "under_review" };
  const visitor = await playwright.request.newContext({ baseURL });
  expect((await visitor.post("/api/actions/staff_update", { data: update, headers: own })).status()).toBe(401);
  await signUp(p, "Umar User");
  const job = await (await p.request.post("/api/actions/add_job", { data: { position: "P", company: "C" }, headers: own })).json();
  expect((await p.request.post("/api/actions/staff_update", { data: update, headers: own })).status()).toBe(403);
  await signOut(p); await signIn(p, await provisionStaff("Vina Staff")); await expect(p).toHaveURL(/\/staff\/dashboard$/);
  const post = async (name: string, data: object) => (await p.request.post(`/api/actions/${name}`, { data, headers: own })).status();
  expect(await post("staff_update", update)).toBe(404); // allowed, but there is no such application
  expect(await post("save_draft", { position: "", company: "", motivation: "", saved_job_id: null })).toBe(403);
  expect(await post("add_job", { position: "P", company: "C" })).toBe(403);
  expect(await post("add_goal", { title: "G", area: "preparation" })).toBe(403);
  expect(await post("edit_job", { id: job.id, position: "X", company: "X" })).toBe(404);
  expect(await post("delete_job", { id: job.id })).toBe(404);
  expect(await post("save_profile", { summary: "x", career_interest: "x" })).toBe(403);
});
