import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthForm } from "@/components/auth-form";
import { home, me } from "@/lib/server";
export const metadata: Metadata = { title: "Sign in" };
export default async function Page() { const person = await me(); if (person) redirect(home(person.role)); return <AuthForm mode="signin" />; }
