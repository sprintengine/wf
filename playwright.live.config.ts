import { defineConfig } from "@playwright/test";

// Nothing here is asked of Cloudflare: not even where this machine is, which
// miniflare would look up by itself.
process.env.CLOUDFLARE_CF_FETCH_ENABLED = "false";

/**
 * The live suite (e2e/live, docs/LIVE_TESTS.md): members using the whole site
 * at once, against the Workers, the database and the picture store production
 * has. Each test starts a world of its own (e2e/live/world.ts), so no web
 * server is started here and the tests may run beside each other.
 *
 *   npm run test:live
 */
export default defineConfig({
  testDir: "./e2e/live",
  fullyParallel: true,
  workers: 2,
  timeout: 120000,
  retries: 0,
  reporter: process.env.CI ? [["line"], ["html", { open: "never" }]] : "line",
  use: {
    baseURL: "https://wingfoil.test",
    ignoreHTTPSErrors: true,
    viewport: { width: 1440, height: 1000 },
    trace: "retain-on-failure",
  },
});
