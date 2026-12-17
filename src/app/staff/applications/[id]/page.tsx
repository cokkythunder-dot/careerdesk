import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { StaffReview } from "@/components/staff-review";
import { need, read, supabase } from "@/lib/server";
import type { StaffDetail } from "@/lib/types";
export const metadata: Metadata = { title: "Application Detail" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  await need("staff");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const a = await read<StaffDetail>((await supabase()).rpc("staff_application_detail", { p_id: id })).catch((e) => { if (e.code === "CD404") notFound(); throw e; });
  return <StaffReview key={a.stage + a.history.length} a={a} />;
}
