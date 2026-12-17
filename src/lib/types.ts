export type Stage = "draft" | "submitted" | "under_review" | "document_revision" | "accepted" | "rejected";
export type DocType = "cv" | "transcript" | "recommendation";
export type Doc = { id: string; type: DocType; original_name: string; state: "complete" | "missing"; uploaded_at?: string };
export type Event = { id: string; to_stage: Stage; stage_date: string; note: string; by?: string; changed_at?: string };
export type Application = { id: string; tracked_by: "career_center" | "self"; position: string; company: string; motivation: string;
  stage: Stage; saved_job_id: string | null; submitted_on: string | null; documents: Doc[]; history: Event[] };
export type StaffRow = { id: string; full_name: string; position: string; company: string; submitted_on: string; stage: Stage; assignee: string | null };
export type StaffDetail = { id: string; full_name: string; student_number: string | null; position: string; company: string; motivation: string;
  stage: Stage; submitted_on: string; assignee: string | null; documents: Doc[]; history: Event[] };
export type Counts = { submitted: number; under_review: number; document_revision: number; completed: number; unassigned: number };
export type Cv = { id: string; name: string; original_name: string; is_main: boolean; created_at: string };
export type Job = { id: string; position: string; company: string; link: string; deadline: string | null; note: string; applied: boolean };
export type Task = { id: string; title: string; due_date: string | null; completed_at: string | null };
export type Goal = { id: string; title: string; area: "preparation" | "development"; target_date: string | null; tasks: Task[] };
export type Entry = { id: string; type: "education" | "experience" | "skill" | "link"; title: string; organization: string;
  start_date: string | null; end_date: string | null; description: string; url: string };
export type Me = { id: string; role: "user" | "staff"; full_name: string; email: string; student_number: string | null };

export const STAGES: Record<Stage, string> = { draft: "Draft", submitted: "Submitted", under_review: "Under Review",
  document_revision: "Document Revision", accepted: "Accepted", rejected: "Rejected" };
export const DOCS: Record<DocType, string> = { cv: "CV", transcript: "Transcript", recommendation: "Recommendation letter" };
export const DOC_TYPES = Object.keys(DOCS) as DocType[];

const day = (d: Date, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-GB", o).format(d);
/** Today in the Career Center's time zone, as YYYY-MM-DD. */
export const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());
/** "12 Oct", with the year when it is not this year. */
export function showDate(value: string | null | undefined) {
  if (!value) return "";
  const iso = value.length > 10 ? new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date(value)) : value;
  return day(new Date(`${iso}T00:00:00Z`), { day: "2-digit", month: "short", timeZone: "UTC",
    ...(iso.slice(0, 4) === today().slice(0, 4) ? {} : { year: "numeric" }) });
}
export const progress = (g: Goal) => (g.tasks.length ? Math.round((100 * g.tasks.filter((t) => t.completed_at).length) / g.tasks.length) : 0);
