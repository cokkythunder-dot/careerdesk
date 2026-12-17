import type { Metadata } from "next";
import { Profile } from "@/components/profile";
import { need, read, supabase } from "@/lib/server";
import type { Entry } from "@/lib/types";
export const metadata: Metadata = { title: "My Profile" };
export default async function Page() {
  const person = await need("user"), db = await supabase();
  const [profile, entries] = await Promise.all([read<{ summary: string; career_interest: string }[]>(db.from("profiles").select("summary,career_interest")),
    read<Entry[]>(db.from("profile_entries").select("id,type,title,organization,start_date,end_date,description,url").order("start_date", { ascending: false }).order("created_at"))]);
  return <Profile me={person} profile={profile[0]} entries={entries} />;
}
