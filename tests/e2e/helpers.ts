import { execFileSync } from "node:child_process";
import { expect, type Page } from "@playwright/test";
export const PASSWORD = "Password-123";
let n = 0;
export const fresh = (who: string) => `${who}${Date.now()}${n++}@example.com`;
export const pdf = (name: string, text = "Sample") => ({ name, mimeType: "application/pdf", buffer: Buffer.from(`%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj 3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 200]>>endobj\n% ${text}\ntrailer<</Root 1 0 R>>\n%%EOF`) });
const sql = (q: string) => execFileSync("psql", ["-h", "127.0.0.1", "-p", "54329", "-U", "postgres", "-d", "careerdesk", "-v", "ON_ERROR_STOP=1", "-qAtc", q]).toString().trim();
export const makeStaff = (email: string) => sql(`select private.make_staff('${email}')`);
export const query = sql;
/** The documented way: a maintainer creates the account, then turns it into staff. */
export async function provisionStaff(name: string, email = fresh("staff")) {
  const r = await fetch("http://127.0.0.1:54321/auth/v1/admin/users", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer local-service-key" }, body: JSON.stringify({ email, password: PASSWORD, email_confirm: true }) });
  if (!r.ok) throw new Error(await r.text());
  sql(`select private.provision_staff('${email}', '${name}')`);
  return email;
}
export async function signUp(p: Page, name: string, email = fresh("u"), nim = "") {
  await p.goto("/signup");
  await p.getByLabel("Full name").fill(name); await p.getByLabel("Student ID (NIM), optional").fill(nim); await p.getByLabel("Email").fill(email);
  await p.getByLabel("Password", { exact: true }).fill(PASSWORD); await p.getByLabel("Confirm password").fill(PASSWORD);
  await p.getByRole("button", { name: "Create account" }).click();
  await expect(p).toHaveURL(/\/dashboard$/);
  return email;
}
export async function signIn(p: Page, email: string, password = PASSWORD) {
  await p.goto("/login"); await p.getByLabel("Email").fill(email); await p.getByLabel("Password").fill(password); await p.getByRole("button", { name: "Sign in" }).click();
}
export async function signOut(p: Page) {
  const direct = p.locator("header").getByRole("button", { name: "Sign out" });
  if (!(await direct.first().isVisible())) await p.getByRole("button", { name: "Menu" }).click();
  await direct.locator("visible=true").click(); await expect(p).toHaveURL(/\/login$/);
}
export async function go(p: Page, label: string) {
  await p.locator("header").waitFor(); // signing in may still be loading the first page
  const top = p.getByRole("navigation", { name: "Main" }).getByRole("link", { name: label, exact: true });
  if (await top.isVisible()) return top.click();
  await p.locator("header button[aria-expanded]").click(); await p.locator("header").getByRole("link", { name: label, exact: true }).locator("visible=true").click();
}
export const said = (p: Page, text: string) => expect(p.getByRole("status").filter({ hasText: text })).toBeVisible();
export async function noSideScroll(p: Page) { expect(await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0); }
export const upload = (p: Page, label: string, file: ReturnType<typeof pdf>) => p.getByLabel(label, { exact: true }).setInputFiles(file);
