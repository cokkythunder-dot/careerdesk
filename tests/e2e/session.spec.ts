import { expect, test } from "@playwright/test";
import { said, signUp } from "./helpers";
// Run with STANDIN_TTL=8 so a session expires within the test.
test("an expired session renews without signing in again", async ({ page: p }) => {
  test.skip(process.env.STANDIN_TTL !== "8"); await signUp(p, "Hana"); await p.goto("/profile"); await p.waitForTimeout(10_000);
  await p.getByLabel("Career interest").fill("After expiry"); await p.getByRole("button", { name: "Save", exact: true }).click(); await said(p, "Profile saved.");
  await p.waitForTimeout(10_000); await p.reload(); await expect(p.getByLabel("Career interest")).toHaveValue("After expiry");
});
