import type { Metadata } from "next";
import { MyCvs } from "@/components/my-cvs";
import { need, read, supabase } from "@/lib/server";
import type { Cv } from "@/lib/types";
export const metadata: Metadata = { title: "My CVs" };
export default async function Page() {
  await need("user");
  return <MyCvs cvs={await read<Cv[]>((await supabase()).from("cvs").select("id,name,original_name,is_main,created_at").order("is_main", { ascending: false }).order("created_at", { ascending: false }))} />;
}
