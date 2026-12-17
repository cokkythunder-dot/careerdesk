import { redirect } from "next/navigation";
import { home, me } from "@/lib/server";
export default async function Page() { const person = await me(); redirect(person ? home(person.role) : "/login"); }
