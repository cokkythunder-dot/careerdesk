import type { Metadata } from "next";
import { SavedJobs } from "@/components/saved-jobs";
import { need, read, supabase } from "@/lib/server";
import type { Job } from "@/lib/types";
export const metadata: Metadata = { title: "Saved Jobs" };
export default async function Page() { await need("user"); return <SavedJobs jobs={await read<Job[]>((await supabase()).rpc("my_saved_jobs"))} />; }
