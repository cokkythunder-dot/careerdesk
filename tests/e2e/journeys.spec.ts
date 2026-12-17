import { expect, test } from "@playwright/test";
import { fresh, go, noSideScroll, PASSWORD, pdf, provisionStaff, query, said, signIn, signOut, signUp, upload } from "./helpers";

test("registration and sign-in rules", async ({ page: p }) => {
  for (const url of ["/applications", "/apply", "/profile", "/staff/applications", "/staff/dashboard"]) { await p.goto(url); await expect(p).toHaveURL(/\/login$/); }
  const nim = `N${Date.now()}`, email = await signUp(p, "Ana Test", undefined, nim);
  await p.goto("/staff/applications"); await expect(p).toHaveURL(/\/dashboard$/); expect(p.url()).not.toContain("staff");
  await signOut(p); await p.goto("/applications"); await expect(p).toHaveURL(/\/login$/);
  await signIn(p, email, "wrong-password"); await expect(p.getByRole("alert").filter({ hasText: "Wrong email or password." })).toBeVisible();
  const again = async (mail: string, id: string, message: string) => {
    await p.goto("/signup"); await p.getByLabel("Full name").fill("X"); await p.getByLabel("Student ID (NIM), optional").fill(id); await p.getByLabel("Email").fill(mail);
    await p.getByLabel("Password", { exact: true }).fill(PASSWORD); await p.getByLabel("Confirm password").fill(PASSWORD); await p.getByRole("button", { name: "Create account" }).click();
    await expect(p.getByText(message)).toBeVisible(); };
  await again(email.toUpperCase(), "", "This email already has an account.");
  await again(fresh("x"), nim.toLowerCase(), "This student ID already has an account.");
  await p.getByLabel("Confirm password").fill("Different-1"); await p.getByRole("button", { name: "Create account" }).click(); await expect(p.getByText("The passwords do not match.")).toBeVisible();
});

test("Career Center application: draft, submit, revision, resubmit, accept", async ({ page: p }) => {
  const staff = await provisionStaff("Sari Staff");
  const name = `Budi ${Date.now()}`, user = await signUp(p, name, undefined, `B${Date.now()}`);
  await go(p, "My CVs"); await upload(p, "Upload CV", pdf("budi-cv.pdf")); await said(p, "CV uploaded."); await expect(p.getByText("Main", { exact: true })).toBeVisible();
  await go(p, "Apply"); await expect(p.getByLabel("Full name")).toHaveValue(name);
  await p.getByRole("button", { name: "Submit application" }).click();
  await expect(p.getByText("Still missing: Position, Company / program, Motivation, Transcript, Recommendation letter.")).toBeVisible(); // the main CV was added
  await p.getByLabel("Position").fill("Data Analyst"); await p.getByRole("button", { name: "Save draft" }).click(); await said(p, "Draft saved.");
  await p.reload(); await expect(p.getByLabel("Position")).toHaveValue("Data Analyst");
  await p.getByLabel("Company / program").fill("Acme"); await p.getByLabel("Motivation (short)").fill("I like data.");
  await upload(p, "Upload Transcript", { name: "fake.pdf", mimeType: "application/pdf", buffer: Buffer.from("<html>") }); await expect(p.getByText("This file is not a PDF.")).toBeVisible();
  await upload(p, "Upload Transcript", { name: "big.pdf", mimeType: "application/pdf", buffer: Buffer.alloc(5 * 1024 * 1024 + 1, "%PDF-") }); await expect(p.getByText("This file is larger than 5 MB.")).toBeVisible();
  await upload(p, "Upload Transcript", pdf("transcript.pdf", "first")); await said(p, "Transcript uploaded.");
  await expect(p.getByLabel("Company / program")).toHaveValue("Acme");
  await upload(p, "Upload Recommendation letter", pdf("letter.pdf")); await said(p, "Recommendation letter uploaded."); await noSideScroll(p);
  await p.getByRole("button", { name: "Submit application" }).click(); await expect(p).toHaveURL(/\/applications$/);
  const card = p.getByRole("article", { name: "Data Analyst at Acme" }); await expect(card.getByText("All received")).toBeVisible(); await noSideScroll(p);
  await signOut(p);

  await signIn(p, staff); await expect(p).toHaveURL(/staff\/dashboard$/); await go(p, "Applications");
  const search = async () => { await p.getByLabel("Search name or position").fill(name); await expect(p.getByText(name).locator("visible=true")).toHaveCount(1); };
  await search(); await noSideScroll(p);
  const open = async () => { await p.getByRole("link", { name: new RegExp(name) }).locator("visible=true").click(); await expect(p.getByRole("heading", { name: `Data Analyst · ${name}` })).toBeVisible(); };
  await open(); await p.getByRole("button", { name: "Save Update" }).click(); await said(p, "Update saved."); await expect(p.getByText("Assigned to Sari Staff")).toBeVisible();
  const opened = await p.request.get((await p.getByRole("link", { name: "transcript.pdf" }).getAttribute("href"))!); expect(opened.headers()["content-type"]).toBe("application/pdf"); expect(await opened.text()).toContain("% first");
  await p.getByLabel("New stage").selectOption("document_revision"); await p.getByLabel("Note to User").fill("Transcript page 2 is missing."); await p.getByRole("button", { name: "Save Update" }).click();
  await expect(p.getByText("Flag at least one document.")).toBeVisible();
  await p.getByLabel("Flag Transcript").check(); await p.getByRole("button", { name: "Save Update" }).click(); await expect(p.getByText("Waiting for the User to replace")).toBeVisible(); await noSideScroll(p);
  const docUrl = await p.getByRole("link", { name: "letter.pdf" }).getAttribute("href");
  await signOut(p);

  await signIn(p, user); await go(p, "My Applications"); await expect(card.getByText("Transcript page 2 is missing.")).toBeVisible(); await expect(card.getByRole("button", { name: "Resubmit" })).toBeDisabled();
  await expect(card.getByLabel("Replace Recommendation letter")).toHaveCount(0); await noSideScroll(p);
  await upload(p, "Replace Transcript", pdf("transcript-2.pdf", "second")); await card.getByRole("button", { name: "Resubmit" }).click(); await said(p, "Application resubmitted."); await expect(card.getByText("Under Review").first()).toBeVisible();
  await signOut(p);
  const stranger = await signUp(p, "Stranger"); void stranger; expect((await p.request.get(docUrl!, { maxRedirects: 0 })).status()).toBe(404); await signOut(p);
  expect((await p.request.get(docUrl!, { maxRedirects: 0 })).status()).toBe(401);

  await signIn(p, staff); await go(p, "Applications"); await search(); await open(); await p.getByLabel("New stage").selectOption("accepted"); await p.getByRole("button", { name: "Save Update" }).click(); await expect(p.getByText("This decision is final.")).toBeVisible();
  await go(p, "Dashboard"); await p.getByRole("link", { name: /Completed/ }).click(); await expect(p).toHaveURL(/stage=completed/); await signOut(p);
  await signIn(p, user); await go(p, "My Applications"); await expect(card.getByText("Accepted", { exact: true }).first()).toBeVisible();
  expect(query(`select string_agg(to_stage, ',' order by changed_at) from stage_history h join applications a on a.id = application_id join users u on u.id = a.user_id where email = '${user}'`)).toBe("submitted,under_review,document_revision,under_review,accepted");
});

test("saved job to personal application", async ({ page: p }) => {
  await signUp(p, "Citra");
  await go(p, "Saved Jobs"); await p.getByRole("button", { name: "Save a job" }).click(); await p.getByLabel("Position").fill("QA Engineer"); await p.getByLabel("Company").fill("Beta");
  await p.getByLabel("Link, optional").fill("https://example.com/job"); await p.getByLabel("Deadline, optional").fill("2030-01-15"); await p.getByRole("button", { name: "Save job" }).click(); await said(p, "Job saved.");
  await expect(p.getByText("Deadline 15 Jan 2030")).toBeVisible(); await noSideScroll(p);
  await p.locator("main").getByRole("link", { name: "Apply" }).click(); await p.getByText("Track it myself").click(); await expect(p.getByLabel("Position")).toHaveValue("QA Engineer");
  await p.getByLabel("Date applied").fill("2026-11-02"); await upload(p, "Upload CV", pdf("cv.pdf")); await noSideScroll(p); await p.getByRole("button", { name: "Save application" }).click();
  const card = p.getByRole("article", { name: "QA Engineer at Beta" }); await expect(card.getByText("Personal", { exact: true })).toBeVisible(); await expect(card.getByText("Submitted 02 Nov")).toBeVisible(); await expect(card.getByRole("link", { name: "CV" })).toBeVisible();
  await card.getByRole("button", { name: "Update stage" }).click(); await p.getByLabel("New stage").selectOption("rejected"); await p.getByLabel("Note, optional").fill("Try again next year"); await p.getByRole("button", { name: "Save Update" }).click(); await said(p, "Stage updated."); await expect(card.getByText("Try again next year")).toBeVisible();
  await card.getByRole("button", { name: "Edit details" }).click(); await p.getByLabel("Company / program").fill("Beta Group"); await p.getByRole("button", { name: "Save", exact: true }).click(); await expect(p.getByRole("article", { name: "QA Engineer at Beta Group" })).toBeVisible();
  await go(p, "Saved Jobs"); await expect(p.getByText("Applied", { exact: true })).toBeVisible();
  await go(p, "My Applications"); await p.getByRole("button", { name: "Delete" }).click(); await p.getByRole("button", { name: "Yes, delete" }).click(); await said(p, "Application deleted."); await expect(p.getByText("You have not submitted an application yet.")).toBeVisible();
});

test("profile, CVs and career plan", async ({ page: p }) => {
  await signUp(p, "Dewi");
  await go(p, "My Profile"); await p.getByLabel("Career interest").fill("Data"); await p.getByLabel("Summary").fill("Hello <b>x</b>"); await p.getByRole("button", { name: "Save", exact: true }).click(); await said(p, "Profile saved.");
  await p.getByRole("button", { name: "Add education" }).click(); await p.getByLabel("Degree or program").fill("Informatics"); await p.getByLabel("Start date, optional").fill("2023-08-01"); await p.getByLabel("End date, optional").fill("2022-08-01");
  const save = p.locator("section").getByRole("button", { name: "Save", exact: true }); await save.click(); await expect(p.getByText("Please check the dates")).toBeVisible(); await p.getByLabel("End date, optional").fill(""); await save.click(); await expect(p.getByText("Aug 2023 – now")).toBeVisible();
  await p.getByRole("button", { name: "Add link" }).click(); await p.getByLabel("Name", { exact: true }).fill("Site"); await p.getByLabel("Address").fill("https://example.com"); await save.click(); await expect(p.getByRole("link", { name: "Site" })).toBeVisible();
  await p.getByRole("button", { name: "Add skill" }).click(); await p.getByLabel("Skill", { exact: true }).fill("SQL"); await save.click(); await p.getByRole("button", { name: "Edit SQL" }).click(); await p.getByLabel("Skill", { exact: true }).fill("Postgres"); await save.click(); await expect(p.getByText("Postgres")).toBeVisible();
  await p.reload(); await expect(p.getByLabel("Summary")).toHaveValue("Hello <b>x</b>"); await noSideScroll(p);
  await go(p, "My CVs"); await upload(p, "Upload CV", pdf("one.pdf")); await said(p, "CV uploaded."); await expect(p.getByRole("link", { name: "one" })).toBeVisible(); await upload(p, "Upload CV", pdf("two.pdf")); await expect(p.getByRole("link", { name: "two" })).toBeVisible();
  await p.getByRole("button", { name: "Set as main" }).click(); await said(p, "Main CV changed."); await p.getByRole("button", { name: "Rename two" }).click(); await p.getByLabel("CV name").fill("Best CV"); await p.getByRole("button", { name: "Save", exact: true }).click(); await expect(p.getByRole("listitem").filter({ hasText: "Best CV" }).getByText("Main", { exact: true })).toBeVisible(); await noSideScroll(p);
  await p.getByRole("listitem").filter({ hasText: "Best CV" }).getByRole("button", { name: "Delete" }).click(); await p.getByRole("button", { name: "Yes, delete" }).click(); await expect(p.getByRole("listitem").filter({ hasText: "one" }).getByText("Main", { exact: true })).toBeVisible();
  await go(p, "Career Plan"); await p.getByRole("button", { name: "Add goal" }).click(); await p.getByLabel("Goal").fill("Be ready"); await p.getByRole("button", { name: "Save goal" }).click(); const bar = p.getByRole("progressbar"); await expect(bar).toHaveAttribute("aria-valuenow", "0");
  await p.getByRole("button", { name: "Add task" }).click(); for (const t of ["Update CV", "Practice"]) { await p.getByLabel("Task", { exact: true }).fill(t); await p.getByRole("button", { name: "Save task" }).click(); await expect(p.getByRole("checkbox", { name: t })).toBeVisible(); }
  await p.getByRole("button", { name: "Cancel" }).click(); await p.getByRole("checkbox", { name: "Update CV" }).click(); await expect(bar).toHaveAttribute("aria-valuenow", "50"); await p.reload(); await expect(p.getByRole("checkbox", { name: "Update CV" })).toBeChecked(); await noSideScroll(p);
  await go(p, "Help"); await expect(p.getByRole("heading", { name: "Application stages" })).toBeVisible(); await noSideScroll(p);
});

test("the API refuses other sites, visitors and bad input", async ({ page: p, baseURL, playwright }) => {
  const visitor = await playwright.request.newContext({ baseURL }); const own = { origin: baseURL! };
  expect((await visitor.post("/api/actions/add_goal", { data: { title: "x", area: "preparation" }, headers: own })).status()).toBe(401);
  await signUp(p, "Eka"); const r = p.request;
  expect((await r.post("/api/actions/add_goal", { data: { title: "x", area: "preparation" }, headers: { origin: "https://evil.example" } })).status()).toBe(403);
  expect((await r.post("/api/actions/add_goal", { data: { title: "", area: "preparation" }, headers: own })).status()).toBe(400);
  expect((await r.post("/api/actions/add_job", { data: { position: "x", company: "y", link: "javascript:alert(1)" }, headers: own })).status()).toBe(400);
  expect((await r.post("/api/actions/staff_update", { data: { id: crypto.randomUUID(), expected: "submitted", stage: "under_review" }, headers: own })).status()).toBe(403);
  for (const a of ["nope", "constructor", "__proto__"]) expect((await r.post(`/api/actions/${a}`, { data: {}, headers: own })).status()).toBe(404);
  const h = (await r.get("/applications")).headers(); expect(h["content-security-policy"]).toContain("frame-ancestors 'none'"); expect(h["x-content-type-options"]).toBe("nosniff");
  const cookie = (await p.context().cookies()).find((c) => c.name.startsWith("sb-"))!; expect(cookie.httpOnly).toBe(true); expect(cookie.sameSite).toBe("Lax");
});

test("My Dashboard summarises real data", async ({ page: p }) => {
  await signUp(p, "Fajar Dashboard"); await go(p, "Dashboard"); await expect(p.getByText("No open applications.")).toBeVisible();
  const post = (name: string, data: object) => p.evaluate(async ([n, d]) => { const r = await fetch(`/api/actions/${n}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(d) }); if (!r.ok) throw new Error(await r.text()); return r.json(); }, [name, data] as const);
  const day = (n: number) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10), app = { company: "C", motivation: "", date: "2026-11-01", note: "", saved_job_id: null };
  await post("create_personal", { ...app, position: "Open one" }); const done = await post("create_personal", { ...app, position: "Closed one" }); await post("personal_stage", { id: done.id, stage: "accepted", date: "2026-11-02", note: "" });
  await post("add_job", { position: "Soon", company: "C", deadline: day(5) }); await post("add_job", { position: "Later", company: "C", deadline: day(30) });
  const g = await post("add_goal", { title: "Goal A", area: "development" }); const t = await post("add_task", { goal_id: g.id, title: "Task done", due_date: day(3) }); await post("add_task", { goal_id: g.id, title: "Task due", due_date: day(4) }); await post("tick_task", { id: t.id, done: true });
  await p.reload(); await expect(p.getByRole("heading", { name: "Open applications (1)" })).toBeVisible(); await expect(p.getByRole("heading", { name: "Coming deadlines (2)" })).toBeVisible(); await expect(p.getByText("50%")).toBeVisible(); await expect(p.getByText("Closed one")).toHaveCount(0); await expect(p.getByText("Later")).toHaveCount(0); await noSideScroll(p);
});

test("every screen fits from 360 to 1440 px", async ({ page: p }, info) => {
  test.skip(info.project.name === "mobile", "widths are set here");
  await signUp(p, "Gita With A Fairly Long Full Name Indeed");
  const long = "Extraordinarily long position title without any sensible limit ".repeat(2).trim(), word = "Unbreakable".repeat(12);
  const post = (n: string, d: object) => p.evaluate(async ([a, b]) => { const r = await fetch(`/api/actions/${a}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) }); if (!r.ok) throw new Error(await r.text()); return r.json(); }, [n, d] as const);
  for (const t of [long, word]) {
    await post("create_personal", { position: t, company: t, motivation: t, date: "2026-11-01", note: t, saved_job_id: null }); await post("add_job", { position: t, company: t, note: t, deadline: new Date(Date.now() + 864e5).toISOString().slice(0, 10) });
    const g = await post("add_goal", { title: t, area: "development" }); await post("add_task", { goal_id: g.id, title: t, due_date: new Date(Date.now() + 864e5).toISOString().slice(0, 10) });
    await post("add_entry", { type: "experience", title: t, organization: t, description: t });
  }
  for (const width of [360, 768, 896, 1024, 1440]) { await p.setViewportSize({ width, height: 800 }); for (const u of ["dashboard", "applications", "apply", "saved-jobs", "plan", "profile", "cvs", "help"]) { await p.goto(`/${u}`); await noSideScroll(p); } }
});
