import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { client, docs, files, move, pdf, person, sql, storedFiles, submitted, upload, type Person } from "./helpers";
let a: Person, b: Person, staff: Person, staff2: Person;
beforeAll(async () => { [a, b, staff, staff2] = [await person(), await person(), await person(true), await person(true)]; });
afterAll(() => sql.end());
const code = async (p: PromiseLike<{ error: any }>) => (await p).error?.code ?? null;

describe("registration", () => {
  const up = (email: string, password = "password-1", data = {}) => client().auth.signUp({ email, password, options: { data: { full_name: "N", ...data } } });
  it("refuses duplicates regardless of capital letters, bad emails, short passwords and duplicate student IDs", async () => {
    expect((await up(a.email.toUpperCase())).error!.code).toBe("user_already_exists");
    expect((await up("nope")).error).toBeTruthy();
    expect((await up("short@example.com", "1234567")).error!.code).toBe("weak_password");
    const nim = `N${Date.now()}`;
    expect((await up(`x${nim}@example.com`, undefined, { student_number: nim })).error).toBeNull();
    expect((await client().rpc("student_number_taken", { p_number: nim.toLowerCase() })).data).toBe(true);
    expect((await up(`y${nim}@example.com`, undefined, { student_number: nim.toLowerCase() })).error).toBeTruthy();
    expect((await up(`z${nim}@gmail.com`)).error).toBeNull(); // no campus address or student ID needed
  });
});

describe("Career Center stages", () => {
  it("lists everything missing before submission, and keeps one draft", async () => {
    const p = await person();
    const id = (await p.c.rpc("save_draft", { p_position: "", p_company: "", p_motivation: "", p_saved_job: null })).data;
    const again = (await p.c.rpc("save_draft", { p_position: "A", p_company: "", p_motivation: "", p_saved_job: null })).data;
    expect(again).toBe(id);
    expect((await p.c.rpc("submit_application", { p_id: id })).error!.message).toBe("Still missing: Company / program, Motivation, CV, Transcript, Recommendation letter.");
  });
  it("allows all six changes, with assignment, flags, notes and history", async () => {
    const id = await submitted(a);
    expect(await code(move(staff, id, "submitted", "under_review"))).toBeNull();
    const t = (await docs(a, id)).find((d: any) => d.type === "transcript"), cv = (await docs(a, id)).find((d: any) => d.type === "cv");
    expect(await code(move(staff, id, "under_review", "document_revision", "", [t.id]))).toBe("CD400");
    expect(await code(move(staff, id, "under_review", "document_revision", "Fix it"))).toBe("CD400");
    expect(await code(move(staff, id, "under_review", "accepted", "", [t.id]))).toBe("CD400");
    expect(await code(move(staff2, id, "under_review", "document_revision", "Fix it", [t.id]))).toBeNull();
    expect((await docs(a, id)).filter((d: any) => d.state === "missing").map((d: any) => d.type)).toEqual(["transcript"]);
    expect(await code(a.c.rpc("resubmit_application", { p_id: id }))).toBe("CD400");
    expect((await upload(a, { application_id: id, type: "cv" })).code).toBe("CD403");
    const old = t.file_path;
    expect((await upload(a, { application_id: id, type: "transcript" })).status).toBe(200);
    expect((await upload(a, { application_id: id, type: "transcript" })).status).toBe(200); // may correct it again before resubmitting
    expect(await storedFiles(a.id)).not.toContain(old);
    expect(await code(a.c.rpc("resubmit_application", { p_id: id }))).toBeNull();
    expect((await upload(a, { application_id: id, type: "transcript" })).code).toBe("CD403");
    expect(await code(move(staff, id, "under_review", "accepted"))).toBeNull();
    const d = (await staff.c.rpc("staff_application_detail", { p_id: id })).data;
    expect(d.history.map((h: any) => h.to_stage)).toEqual(["submitted", "under_review", "document_revision", "under_review", "accepted"]);
    expect(d.assignee).toBe((await staff.c.from("users").select("*")).data![0].full_name);
    expect((await a.c.rpc("my_applications")).data.find((x: any) => x.id === id).history[2].note).toBe("Fix it");
    void cv;
  });
  it("refuses every other change", async () => {
    const all = ["draft", "submitted", "under_review", "document_revision", "accepted", "rejected"];
    const paths: Record<string, string[]> = { submitted: ["under_review"], under_review: ["document_revision", "accepted", "rejected"], document_revision: [], accepted: [], rejected: [] };
    for (const from of Object.keys(paths)) {
      const id = await submitted(b), d = await docs(b, id);
      if (from !== "submitted") await move(staff, id, "submitted", "under_review");
      if (!["submitted", "under_review"].includes(from)) expect(await code(move(staff, id, "under_review", from, "n", from === "document_revision" ? [d[0].id] : []))).toBeNull();
      for (const to of all.filter((x) => !paths[from].includes(x))) expect(await code(move(staff, id, from, to, "note", to === "document_revision" ? [d[0].id] : [])), `${from}->${to}`).toBe("CD400");
      expect(await code(b.c.rpc("submit_application", { p_id: id }))).toBe("CD409");
      if (from !== "document_revision") expect(await code(b.c.rpc("resubmit_application", { p_id: id }))).toBe("CD409");
      expect(await code(b.c.rpc("update_personal_stage", { p_id: id, p_stage: "accepted", p_date: "2026-01-01", p_note: "" }))).toBe("CD403");
      expect(await code(b.c.rpc("delete_application", { p_id: id }))).toBe("CD403");
    }
  });
  it("needs a note to reject, refuses stale updates and foreign documents", async () => {
    const id = await submitted(b), other = await docs(b, await submitted(b));
    await move(staff, id, "submitted", "under_review");
    expect(await code(move(staff2, id, "submitted", "under_review"))).toBe("CD409");
    expect(await code(move(staff, id, "under_review", "rejected", "  "))).toBe("CD400");
    expect(await code(move(staff, id, "under_review", "document_revision", "n", [other[0].id]))).toBe("CD400");
    expect(await code(move(staff, id, "under_review", "rejected", "Sorry"))).toBeNull();
  });
  it("two staff saving at the same moment cannot both win", async () => {
    const id = await submitted(b);
    const r = await Promise.all([move(staff, id, "submitted", "under_review"), move(staff2, id, "submitted", "under_review")]);
    expect(r.filter((x) => !x.error).length).toBe(1);
  });
  it("search, filter and counts leave out drafts and personal applications", async () => {
    const before = (await staff.c.rpc("staff_stage_counts")).data[0];
    const p = await person();
    await p.c.rpc("create_personal_application", { p_position: "Zebra keeper", p_company: "Zoo", p_motivation: "", p_date: "2026-01-01", p_note: "", p_saved_job: null });
    await submitted(p);
    await p.c.rpc("save_draft", { p_position: "Zebra", p_company: "", p_motivation: "", p_saved_job: null });
    const after = (await staff.c.rpc("staff_stage_counts")).data[0];
    expect(after.submitted).toBe(before.submitted + 1); expect(after.unassigned).toBe(before.unassigned + 1);
    const name = (await p.c.from("users").select("*")).data![0].full_name;
    const list = async (s: string, st = "") => (await staff.c.rpc("staff_list_applications", { p_search: s, p_stage: st })).data as any[];
    expect((await list("zebra")).length).toBe(0); expect((await list(name.toUpperCase())).some((x) => x.full_name === name)).toBe(true);
    expect((await list("analyst", "accepted")).every((x) => x.stage === "accepted")).toBe(true); expect((await list("%")).length).toBe(0);
  });
});

describe("personal tracking and saved jobs", () => {
  it("changes freely, keeps history, links one saved job, and deletes its files", async () => {
    const p = await person();
    const job = (await p.c.from("saved_jobs").insert({ position: "Dev", company: "Co", link: "https://example.com", deadline: "2027-01-01" }).select("id")).data![0].id;
    const applied = async () => (await p.c.rpc("my_saved_jobs")).data[0].applied;
    const draft = (await p.c.rpc("save_draft", { p_position: "", p_company: "", p_motivation: "", p_saved_job: job })).data;
    expect(await applied()).toBe(false);
    const make = () => p.c.rpc("create_personal_application", { p_position: "Dev", p_company: "Co", p_motivation: "", p_date: "2026-01-01", p_note: "hi", p_saved_job: job });
    expect(await code(make())).toBe("CD409");
    expect((await files(p, { action: "delete_application", id: draft })).status).toBe(200);
    const id = (await make()).data; expect(await applied()).toBe(true);
    for (const s of ["accepted", "submitted", "rejected", "under_review"]) expect(await code(p.c.rpc("update_personal_stage", { p_id: id, p_stage: s, p_date: "2026-02-01", p_note: "" }))).toBeNull();
    for (const s of ["draft", "document_revision", "x"]) expect(await code(p.c.rpc("update_personal_stage", { p_id: id, p_stage: s, p_date: "2026-02-01", p_note: "" }))).toBe("CD400");
    expect(await code(p.c.rpc("update_personal_stage", { p_id: id, p_stage: "accepted", p_date: "2099-01-01", p_note: "" }))).toBe("CD400");
    const r = await upload(p, { application_id: id, type: "cv" }); expect(await storedFiles(p.id)).toContain(r.path);
    expect((await files(p, { action: "delete_application", id })).status).toBe(200);
    expect(await storedFiles(p.id)).toEqual([]); expect(await applied()).toBe(false);
  });
  it("checks links, dates and progress data", async () => {
    expect((await a.c.from("saved_jobs").insert({ position: "P", company: "C", link: "javascript:alert(1)" })).error!.code).toBe("23514");
    expect((await a.c.from("profile_entries").insert({ type: "education", title: "x", start_date: "2026-02-01", end_date: "2026-01-01" })).error!.code).toBe("23514");
    const g = (await a.c.from("goals").insert({ title: "G", area: "development" }).select("id")).data![0].id;
    expect((await a.c.rpc("my_goals")).data.find((x: any) => x.id === g).tasks).toEqual([]);
  });
});

describe("files and CVs", () => {
  it("accepts just under 5 MB and refuses more, fake PDFs and unfinished or reused uploads", async () => {
    const p = await person(), max = 5 * 1024 * 1024;
    expect((await upload(p, {}, pdf(max))).status).toBe(200);
    expect((await files(p, { action: "upload_link", size: max + 1 })).code).toBe("CD400");
    const l = await files(p, { action: "upload_link", size: 10 });
    expect((await fetch(l.url, { method: "PUT", headers: { "Content-Type": "application/pdf" }, body: pdf(max + 1) as any })).ok).toBe(false);
    expect((await fetch(l.url, { method: "PUT", headers: { "Content-Type": "text/html" }, body: "x" })).ok).toBe(false);
    expect((await files(p, { action: "confirm", path: l.path })).code).toBe("CD400");
    const fake = await upload(p, {}, new TextEncoder().encode("<html>not a pdf"));
    expect(fake.code).toBe("CD400"); expect((await storedFiles(p.id)).length).toBe(1);
    const good = await upload(p, {}); expect((await files(p, { action: "confirm", path: good.path })).code).toBe("CD409");
    expect(await storedFiles(p.id)).toContain(good.path);
    expect((await files(a, { action: "confirm", path: good.path })).code).toBe("CD400");
    expect((await files(p, { action: "confirm", path: `cvs/${p.id}/../${a.id}/x.pdf` })).code).toBe("CD400");
  });
  it("keeps one main CV, at most five, and copies stay after deletion", async () => {
    const p = await person();
    for (let i = 0; i < 5; i++) expect((await upload(p, {}, pdf(), { cv_name: `CV ${i}` })).status).toBe(200);
    expect((await upload(p, {})).code).toBe("CD409");
    const cvs = async () => (await p.c.from("cvs").select("*").order("created_at")).data as any[];
    let list = await cvs(); expect(list.filter((c) => c.is_main).map((c) => c.name)).toEqual(["CV 0"]);
    await p.c.rpc("set_main_cv", { p_id: list[2].id });
    await p.c.rpc("rename_cv", { p_id: list[2].id, p_name: "Best" });
    const app = (await p.c.rpc("create_personal_application", { p_position: "D", p_company: "C", p_motivation: "", p_date: "2026-01-01", p_note: "", p_saved_job: null })).data;
    expect((await files(p, { action: "use_cv", application_id: app, cv_id: list[2].id })).status).toBe(200);
    expect((await files(b, { action: "use_cv", application_id: app, cv_id: list[2].id })).code).toBe("CD404");
    expect((await files(p, { action: "delete_cv", id: list[2].id })).status).toBe(200);
    list = await cvs(); expect(list.filter((c) => c.is_main).map((c) => c.name)).toEqual(["CV 4"]);
    const [d] = await docs(p, app); const o = await files(p, { action: "open", kind: "document", id: d.id });
    expect((await fetch(o.url)).status).toBe(200);
    expect(new URL(o.url).pathname).not.toContain(list[0].file_path);
  });
  it("opening links run out after 60 seconds", async () => {
    const p = await person(); await upload(p, {});
    const cv = (await p.c.from("cvs").select("*")).data![0], o = await files(p, { action: "open", kind: "cv", id: cv.id });
    const { exp } = JSON.parse(Buffer.from(new URL(o.url).searchParams.get("token")!.split(".")[1], "base64url").toString());
    expect(exp - Date.now() / 1000).toBeLessThanOrEqual(60); expect(exp - Date.now() / 1000).toBeGreaterThan(50);
  });
});
