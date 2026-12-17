import "@fontsource-variable/inter";
import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { Toaster } from "@/components/ui";
import "./globals.css";

export const metadata: Metadata = { title: { default: "CareerDesk", template: "%s · CareerDesk" }, description: "Organize, monitor and improve your career journey in one place." };
export const viewport: Viewport = { themeColor: "#2446d0" };
export default function Root({ children }: { children: ReactNode }) {
  return <html lang="en"><body>{children}<Toaster /></body></html>;
}
