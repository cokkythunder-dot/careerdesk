import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { client, files, move, docs, person, sql, submitted, upload, type Person } from "./helpers";
let a: Person, b: Person, staff: Person, ccId: string, personalId: string, draftId: string;
const rows: Record<string, string> = {};
const TABLES = ["users", "profiles", "profile_entries", "cvs", "saved_jobs", "applications", "documents", "stage_history", "goals", "goal_tasks"];
beforeAll(async () => {
  [a, b, staff] = [await person(), await person(), await person(true)];
  ccId = await submitted(a);
  personalId = (await a.c.rpc("create_personal_application", { p_position: "Dev", p_company: "X", p_motivation: "", p_date: "2026-01-05", p_note: "", p_saved_job: null })).data;
  draftId = (await a.c.rpc("save_draft", { p_position: "D", p_company: "", p_motivation: "", p_saved_job: null })).data;
  await upload(a, {});
  await upload(a, { application_id: personalId, type: "cv" });
  rows.profile_entries = (await a.c.from("profile_entries").insert({ type: "skill", title: "SQL" }).select("id")).data![0].id;
  rows.saved_jobs = (await a.c.from("saved_jobs").insert({ position: "P", company: "C" }).select("id")).data![0].id;
  rows.goals = (await a.c.from("goals").insert({ title: "G", area: "preparation" }).select("id")).data![0].id;
  rows.goal_tasks = (await a.c.from("goal_tasks").insert({ goal_id: rows.goals, title: "T" }).select("id")).data![0].id;
});
afterAll(() => sql.end());

describe("reading", () => {
  it("row-level security is on for all ten tables", async () => {
    const r = await sql`select relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and relrowsecurity`;
    expect(r.map((x) => x.relname).sort()).toEqual([...TABLES].sort());
  });
  it.each(TABLES)("%s: owner sees rows; a signed-out visitor sees nothing", async (t) => {
    expect((await a.c.from(t).select("*")).data!.length).toBeGreaterThan(0);
    const v = await client().from(t).select("*");
    expect(v.error).toBeTruthy(); expect(v.data).toBeNull();
  });
  it.each(TABLES)("%s: another User sees none of them", async (t) => {
    const mine = new Set((await a.c.from(t).select("*")).data!.map((x: any) => x.id ?? x.user_id));
    expect((await b.c.from(t).select("*")).data!.filter((x: any) => mine.has(x.id ?? x.user_id))).toEqual([]);
  });
  it.each(["profiles", "profile_entries", "cvs", "saved_jobs", "goals", "goal_tasks"])("%s: staff see nothing", async (t) => {
    expect((await staff.c.from(t).select("*")).data).toEqual([]);
  });
  it("staff see submitted Career Center applications, never drafts or personal ones", async () => {
    const ids = (await staff.c.from("applications").select("*")).data!.map((x: any) => x.id);
    expect(ids).toContain(ccId); expect(ids).not.toContain(personalId); expect(ids).not.toContain(draftId);
    const d = (await staff.c.from("documents").select("*")).data!.map((x: any) => x.application_id);
    expect(d).toContain(ccId); expect(d).not.toContain(personalId);
    const h = (await staff.c.from("stage_history").select("*")).data!.map((x: any) => x.application_id);
    expect(h).toContain(ccId); expect(h).not.toContain(personalId);
    for (const id of [personalId, draftId]) expect((await staff.c.rpc("staff_application_detail", { p_id: id })).error!.code).toBe("CD404");
  });
  it("staff get a User's name and student ID but not the email or file path", async () => {
    expect((await staff.c.from("users").select("*")).data!.map((x: any) => x.id)).toEqual([staff.id]);
    const { data } = await staff.c.rpc("staff_application_detail", { p_id: ccId });
    expect(data.full_name).toBeTruthy(); expect("student_number" in data).toBe(true);
    expect(JSON.stringify(data)).not.toContain(a.email); expect(JSON.stringify(data)).not.toContain("documents/");
  });
  it("Users cannot call staff functions", async () => {
    for (const [f, args] of [["staff_list_applications", {}], ["staff_stage_counts", {}], ["staff_application_detail", { p_id: ccId }]] as const)
      expect((await a.c.rpc(f, args)).error!.code).toBe("CD403");
    expect((await move(a, ccId, "submitted", "under_review")).error!.code).toBe("CD403");
  });
});

describe("changing", () => {
  it.each(["profile_entries", "saved_jobs", "goals", "goal_tasks"])("%s: only the owner can change or delete", async (t) => {
    for (const p of [b, staff]) {
      expect((await p.c.from(t).update({ title: "hack", position: undefined } as any).eq("id", rows[t]).select("id")).data ?? []).toEqual([]);
      expect((await p.c.from(t).delete().eq("id", rows[t]).select("id")).data ?? []).toEqual([]);
    }
    expect((await a.c.from(t).select("*").eq("id", rows[t])).data!.length).toBe(1);
  });
  it("nobody can write rows for someone else", async () => {
    expect((await b.c.from("saved_jobs").insert({ position: "P", company: "C", user_id: a.id } as any)).error).toBeTruthy();
    expect((await b.c.from("profile_entries").insert({ type: "skill", title: "x", user_id: a.id } as any)).error).toBeTruthy();
    expect((await b.c.from("goals").insert({ title: "x", area: "preparation", user_id: a.id } as any)).error).toBeTruthy();
    expect((await b.c.from("goal_tasks").insert({ title: "x", goal_id: rows.goals })).error).toBeTruthy();
    expect((await b.c.from("profiles").update({ summary: "x" }).eq("user_id", a.id).select("user_id")).data).toEqual([]);
  });
  it("staff cannot keep career records", async () => {
    expect((await staff.c.from("saved_jobs").insert({ position: "P", company: "C" })).error).toBeTruthy();
    expect((await staff.c.from("goals").insert({ title: "x", area: "preparation" })).error).toBeTruthy();
    expect((await staff.c.from("profile_entries").insert({ type: "skill", title: "x" })).error).toBeTruthy();
    expect((await staff.c.rpc("save_draft", { p_position: "", p_company: "", p_motivation: "", p_saved_job: null })).error!.code).toBe("CD403");
  });
  it("applications, documents, history, CVs and users cannot be written directly, even by their owner or staff", async () => {
    for (const p of [a, staff]) {
      expect((await p.c.from("applications").update({ stage: "accepted" }).eq("id", ccId)).error!.code).toBe("42501");
      expect((await p.c.from("applications").delete().eq("id", ccId)).error!.code).toBe("42501");
      expect((await p.c.from("documents").update({ state: "complete" }).eq("application_id", ccId)).error!.code).toBe("42501");
      expect((await p.c.from("stage_history").update({ note: "x" }).eq("application_id", ccId)).error!.code).toBe("42501");
      expect((await p.c.from("stage_history").delete().eq("application_id", ccId)).error!.code).toBe("42501");
      expect((await p.c.from("cvs").insert({ user_id: p.id, name: "x", file_path: "x", original_name: "x", size_bytes: 1 })).error!.code).toBe("42501");
      expect((await p.c.from("users").update({ role: "staff" }).eq("id", p.id)).error!.code).toBe("42501");
    }
  });
  it("a role sent at sign-up is ignored", async () => {
    expect((await a.c.from("users").select("*")).data![0].role).toBe("user"); // helpers send role: staff
  });
  it("functions reserved for the file service or project team are closed", async () => {
    const args = { p_user: a.id, p_application: personalId, p_type: "cv", p_path: `documents/${a.id}/x.pdf`, p_name: "x", p_size: 1 };
    expect((await a.c.rpc("attach_document", args)).error!.code).toBe("42501");
    expect((await a.c.rpc("add_cv", { p_user: a.id, p_name: "x", p_path: `cvs/${a.id}/x`, p_original: "x", p_size: 1 })).error!.code).toBe("42501");
    expect((await a.c.rpc("referenced_files", { p_user: a.id })).error!.code).toBe("42501");
    expect((await a.c.rpc("make_staff", { p_email: a.email })).error).toBeTruthy();
  });
  it("another User cannot act on an application", async () => {
    for (const [f, x] of [["submit_application", {}], ["resubmit_application", {}], ["delete_application", {}],
      ["update_personal_details", { p_position: "x", p_company: "x", p_motivation: "" }], ["update_personal_stage", { p_stage: "accepted", p_date: "2026-01-06", p_note: "" }]] as const)
      expect((await b.c.rpc(f, { p_id: personalId, ...x })).error!.code).toBe("CD404");
  });
});

describe("files", () => {
  it("only the owner, and staff for submitted Career Center applications, can open a document", async () => {
    const [cc] = await docs(a, ccId), [mine] = await docs(a, personalId);
    const cv = (await a.c.from("cvs").select("*")).data![0];
    const ok = await files(a, { action: "open", kind: "document", id: cc.id });
    expect((await fetch(ok.url)).headers.get("content-type")).toBe("application/pdf");
    expect((await files(staff, { action: "open", kind: "document", id: cc.id })).status).toBe(200);
    expect((await files(b, { action: "open", kind: "document", id: cc.id })).code).toBe("CD404");
    for (const p of [b, staff]) {
      expect((await files(p, { action: "open", kind: "document", id: mine.id })).code).toBe("CD404");
      expect((await files(p, { action: "open", kind: "cv", id: cv.id })).code).toBe("CD404");
      expect((await files(p, { action: "delete_cv", id: cv.id })).code).toMatch(/CD40[34]/);
      expect((await files(p, { action: "upload_link", application_id: personalId, type: "cv", size: 10 })).code).toMatch(/CD40[34]/);
    }
    expect((await files({ token: "nonsense" }, { action: "open", kind: "cv", id: cv.id })).status).toBe(401);
  });
  it("stored files cannot be reached without a link", async () => {
    const cv = (await a.c.from("cvs").select("*")).data![0];
    expect((await a.c.storage.from("career-files").download(cv.file_path)).error).toBeTruthy();
    expect((await a.c.storage.from("career-files").createSignedUrl(cv.file_path, 60)).error).toBeTruthy();
  });
});
