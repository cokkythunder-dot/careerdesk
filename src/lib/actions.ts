import "server-only";
import { z } from "zod";
import { explain, fileService, UserError, type Db } from "./server";

// Every change a signed-in person can make. Input is checked here; the database
// then checks role, ownership and the stage rules again.
const id = z.uuid("Unknown record."), text = (max: number) => z.string().max(max, `Use at most ${max} characters.`).default("");
const must = (label: string, max = 150) => z.string().trim().min(1, `${label} is required.`).max(max, `${label} is too long.`);
const date = z.union([z.iso.date("Enter a valid date."), z.literal("")]).nullish().transform((d) => d || null);
const day = z.iso.date("Enter a valid date.");
const link = z.union([z.literal(""), z.string().max(500).regex(/^https?:\/\/\S+$/i, "Links must start with http:// or https://")]).default("");
const docType = z.enum(["cv", "transcript", "recommendation"]);

type Action = { input: z.ZodType; run: (db: Db, v: any) => Promise<unknown> };
const act = <S extends z.ZodType>(input: S, run: (db: Db, v: z.output<S>) => Promise<unknown>): Action => ({ input, run });
const rpc = async (db: Db, fn: string, args: object) => {
  const { data, error } = await db.rpc(fn, args);
  if (error) throw explain(error);
  return { ok: true, id: data };
};
/** Add, edit and delete for simple personal records. Row-level security limits each to its owner. */
const records = (name: string, table: string, shape: z.ZodRawShape): Record<string, Action> => {
  const one = async (q: PromiseLike<{ data: unknown[] | null; error: { code?: string; message: string } | null }>) => {
    const { data, error } = await q;
    if (error) throw explain(error);
    if (!data?.length) throw new UserError("Not found.", 404);
    return { ok: true, ...(data[0] as object) };
  };
  const fields = z.object(shape);
  return {
    [`add_${name}`]: act(fields, (db, v) => one(db.from(table).insert(v).select("id"))),
    [`edit_${name}`]: act(fields.extend({ id }), (db, { id: key, ...v }: any) => one(db.from(table).update(v).eq("id", key).select("id"))),
    [`delete_${name}`]: act(z.object({ id }), (db, v) => one(db.from(table).delete().eq("id", v.id).select("id"))),
  };
};
const details = { position: text(150), company: text(150), motivation: text(3000) };

export const actions: Record<string, Action> = {
  save_draft: act(z.object({ ...details, saved_job_id: id.nullable() }), (db, v) =>
    rpc(db, "save_draft", { p_position: v.position, p_company: v.company, p_motivation: v.motivation, p_saved_job: v.saved_job_id })),
  submit: act(z.object({ id }), (db, v) => rpc(db, "submit_application", { p_id: v.id })),
  resubmit: act(z.object({ id }), (db, v) => rpc(db, "resubmit_application", { p_id: v.id })),
  delete_application: act(z.object({ id }), (db, v) => fileService(db, { action: "delete_application", id: v.id })),
  create_personal: act(z.object({ ...details, position: must("Position"), company: must("Company"), date: day, note: text(2000), saved_job_id: id.nullable() }), (db, v) =>
    rpc(db, "create_personal_application", { p_position: v.position, p_company: v.company, p_motivation: v.motivation, p_date: v.date, p_note: v.note, p_saved_job: v.saved_job_id })),
  edit_personal: act(z.object({ ...details, id, position: must("Position"), company: must("Company") }), (db, v) =>
    rpc(db, "update_personal_details", { p_id: v.id, p_position: v.position, p_company: v.company, p_motivation: v.motivation })),
  personal_stage: act(z.object({ id, stage: z.enum(["submitted", "under_review", "accepted", "rejected"], "Choose a stage."), date: day, note: text(2000) }), (db, v) =>
    rpc(db, "update_personal_stage", { p_id: v.id, p_stage: v.stage, p_date: v.date, p_note: v.note })),
  staff_update: act(z.object({ id, expected: z.string(), stage: z.enum(["under_review", "document_revision", "accepted", "rejected"], "Choose a new stage."),
    note: text(2000), flagged: z.array(id).max(3).default([]) }), (db, v) =>
    rpc(db, "staff_save_update", { p_id: v.id, p_expected_stage: v.expected, p_stage: v.stage, p_note: v.note, p_flagged: v.flagged })),
  rename_cv: act(z.object({ id, name: must("Name", 100) }), (db, v) => rpc(db, "rename_cv", { p_id: v.id, p_name: v.name })),
  main_cv: act(z.object({ id }), (db, v) => rpc(db, "set_main_cv", { p_id: v.id })),
  delete_cv: act(z.object({ id }), (db, v) => fileService(db, { action: "delete_cv", id: v.id })),
  use_cv: act(z.object({ application_id: id, cv_id: id }), (db, v) => fileService(db, { action: "use_cv", ...v })),
  upload_link: act(z.object({ application_id: id.optional(), type: docType.optional(), size: z.number().int().positive() }), (db, v) => fileService(db, { action: "upload_link", ...v })),
  confirm_upload: act(z.object({ application_id: id.optional(), type: docType.optional(), path: z.string().max(200), name: z.string().max(300), cv_name: text(100) }), (db, v) =>
    fileService(db, { action: "confirm", ...v })),
  save_profile: act(z.object({ summary: text(2000), career_interest: text(200) }), async (db, v) => {
    const { data: { user } } = await db.auth.getUser();
    const { data, error } = await db.from("profiles").update(v).eq("user_id", user!.id).select("user_id");
    if (error) throw explain(error);
    if (!data.length) throw new UserError("You are not allowed to do this.", 403);
  }),
  ...records("entry", "profile_entries", { type: z.enum(["education", "experience", "skill", "link"]), title: must("Title"),
    organization: text(150), start_date: date, end_date: date, description: text(2000), url: link }),
  ...records("job", "saved_jobs", { position: must("Position"), company: must("Company"), link, deadline: date, note: text(2000) }),
  ...records("goal", "goals", { title: must("Goal"), area: z.enum(["preparation", "development"]), target_date: date }),
  ...records("task", "goal_tasks", { goal_id: id.optional(), title: must("Task", 200), due_date: date }),
  tick_task: act(z.object({ id, done: z.boolean() }), async (db, v) => {
    const { data, error } = await db.from("goal_tasks").update({ completed_at: v.done ? new Date().toISOString() : null }).eq("id", v.id).select("id");
    if (error) throw explain(error);
    if (!data.length) throw new UserError("Not found.", 404);
  }),
};
