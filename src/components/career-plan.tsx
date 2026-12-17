"use client";
import { useState } from "react";
import { progress, showDate, today, type Goal, type Task } from "@/lib/types";
import { FormButtons } from "./application-card";
import { act, useSave, values } from "./client";
import { Badge, Confirm, Empty, Field, PageTitle, Problem, Select } from "./ui";

function GoalForm({ goal, close }: { goal?: Goal; close: () => void }) {
  const { busy, error, save } = useSave();
  return <form className="grid gap-4 desk:grid-cols-[2fr_1fr_1fr]" onSubmit={async (e) => { e.preventDefault(); const v = values(e.currentTarget);
    if (await save(() => act(goal ? "edit_goal" : "add_goal", { ...v, id: goal?.id }), "Goal saved.")) close(); }}>
    <Field label="Goal" name="title" required maxLength={150} defaultValue={goal?.title} /><Select label="Area" name="area" defaultValue={goal?.area} options={[["preparation", "Career preparation"], ["development", "Career development"]]} />
    <Field label="Target date, optional" name="target_date" type="date" defaultValue={goal?.target_date ?? ""} /><div className="col-span-full"><Problem>{error}</Problem></div><FormButtons busy={busy} save="Save goal" cancel={close} /></form>;
}
function TaskForm({ goalId, task, close }: { goalId: string; task?: Task; close: () => void }) {
  const { busy, error, save } = useSave();
  return <form className="my-2 grid gap-3 desk:grid-cols-[2fr_1fr]" onSubmit={async (e) => { e.preventDefault(); const form = e.currentTarget, v = values(form);
    if (await save(() => act(task ? "edit_task" : "add_task", task ? { ...v, id: task.id } : { ...v, goal_id: goalId }), "Task saved.")) { if (task) close(); else form.reset(); } }}>
    <Field label="Task" name="title" required maxLength={200} autoFocus defaultValue={task?.title} /><Field label="Due date, optional" name="due_date" type="date" defaultValue={task?.due_date ?? ""} />
    <div className="col-span-full"><Problem>{error}</Problem></div><FormButtons busy={busy} save="Save task" cancel={close} /></form>;
}
function TaskRow({ task, goalId }: { task: Task; goalId: string }) {
  const [edit, setEdit] = useState(false), { busy, error, save } = useSave(), done = !!task.completed_at;
  if (edit) return <li><TaskForm goalId={goalId} task={task} close={() => setEdit(false)} /></li>;
  return <li className="flex flex-wrap items-center justify-between gap-x-4 border-t border-line py-2"><label className="flex min-h-9 min-w-0 flex-1 cursor-pointer items-center gap-3">
    <input type="checkbox" className="size-5 shrink-0 accent-brand" checked={done} disabled={busy} onChange={() => save(() => act("tick_task", { id: task.id, done: !done }))} />
    <span className="min-w-0"><span className={`break-words ${done ? "text-muted line-through" : ""}`}>{task.title}</span>{task.due_date && <span className={`ml-2 text-sm ${!done && task.due_date < today() ? "font-semibold text-[#9b1c1c]" : "text-muted"}`}>{!done && task.due_date < today() ? "Overdue " : "Due "}{showDate(task.due_date)}</span>}</span></label>
    <span className="flex gap-4"><button type="button" className="btn-text" aria-label={`Edit ${task.title}`} onClick={() => setEdit(true)}>Edit</button><Confirm label="Delete" question="Delete this task?" busy={busy} onYes={() => save(() => act("delete_task", { id: task.id }), "Task deleted.")} /></span><Problem>{error}</Problem></li>;
}
function GoalCard({ goal }: { goal: Goal }) {
  const [form, setForm] = useState<"" | "edit" | "task">(""), { busy, error, save } = useSave(), pct = progress(goal), done = goal.tasks.filter((t) => t.completed_at).length;
  return <li className="card">{form === "edit" ? <GoalForm goal={goal} close={() => setForm("")} /> : <>
    <div className="flex flex-wrap items-start justify-between gap-2"><h2 className="min-w-0 break-words">{goal.title}</h2><Badge tone={goal.area === "preparation" ? "blue" : "green"}>{goal.area === "preparation" ? "Preparation" : "Development"}</Badge></div>
    <p className="sub mt-0.5">{goal.target_date ? `Target ${showDate(goal.target_date)} · ` : ""}{done} of {goal.tasks.length} tasks done</p>
    <div className="my-3 flex items-center gap-3"><div role="progressbar" aria-label={`Progress of ${goal.title}`} aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} className="h-2 flex-1 overflow-hidden rounded-full bg-line"><div className="h-full rounded-full bg-brand" style={{ width: `${pct}%` }} /></div><span className="text-sm font-semibold">{pct}%</span></div>
    <ul>{goal.tasks.map((t) => <TaskRow key={t.id} task={t} goalId={goal.id} />)}</ul>
    {form === "task" ? <TaskForm goalId={goal.id} close={() => setForm("")} /> : <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1"><button type="button" className="btn-line" onClick={() => setForm("task")}>Add task</button>
      <button type="button" className="btn-text" onClick={() => setForm("edit")}>Edit goal</button><Confirm label="Delete goal" question="Delete this goal and its tasks?" busy={busy} onYes={() => save(() => act("delete_goal", { id: goal.id }), "Goal deleted.")} /></div>}<Problem>{error}</Problem></>}</li>;
}
export function CareerPlan({ goals }: { goals: Goal[] }) {
  const [add, setAdd] = useState(false), button = <button type="button" className="btn" onClick={() => setAdd(true)}>Add goal</button>;
  return <><PageTitle title="Career Plan" action={!add && goals.length > 0 && button}>Set goals, break them into tasks and tick them off.</PageTitle>
    {add && <div className="card mb-5"><GoalForm close={() => setAdd(false)} /></div>}
    {goals.length ? <ul className="grid gap-4">{goals.map((g) => <GoalCard key={g.id} goal={g} />)}</ul> : !add && <Empty action={button}>No goals yet. Start with one small step, such as updating your CV.</Empty>}</>;
}
