import type { ReactNode } from "react";
import { Shell } from "@/components/shell";
import { need } from "@/lib/server";
export default async function Layout({ children }: { children: ReactNode }) { return <Shell me={await need("staff")}>{children}</Shell>; }
