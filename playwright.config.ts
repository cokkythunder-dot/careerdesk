import { defineConfig } from "@playwright/test";
// Needs the local database and services: npm run local:db, then npm run local:services.
export default defineConfig({
  testDir: "tests/e2e", workers: 1, timeout: 90_000, expect: { timeout: 10_000 }, reporter: [["list"]],
  use: { baseURL: "http://localhost:3100", trace: "retain-on-failure", screenshot: "only-on-failure" },
  projects: [{ name: "desktop", use: { viewport: { width: 1200, height: 720 } } }, { name: "mobile", use: { viewport: { width: 375, height: 780 }, hasTouch: true, isMobile: true } }],
  webServer: { command: "npx next start -p 3100", url: "http://localhost:3100/login", reuseExistingServer: true },
});
