import type { Metadata } from "next";
import { CareerPlan } from "@/components/career-plan";
import { need, read, supabase } from "@/lib/server";
import type { Goal } from "@/lib/types";
export const metadata: Metadata = { title: "Career Plan" };
export default async function Page() { await need("user"); return <CareerPlan goals={await read<Goal[]>((await supabase()).rpc("my_goals"))} />; }
