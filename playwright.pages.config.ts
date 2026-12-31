import { defineConfig } from "@playwright/test";

/**
 * Every page, signed in and signed out (e2e/pages), with the live site's own
 * sign-in package in the build.
 *
 *   npx playwright test -c playwright.pages.config.ts
 *   PAGES_BASE_URL=https://staging.example.com npx playwright test -c playwright.pages.config.ts
 *
 * The first builds the site, with every section on, and serves it beside the
 * real API in memory. The second starts nothing: a site somebody else serves.
 */
const deployed = process.env.PAGES_BASE_URL;
const port = Number(process.env.PREVIEW_PORT || 4175);
const apiPort = Number(process.env.PORT || 8798);
const api = `http://127.0.0.1:${apiPort}`;
// A publishable key is an address and no secret; this one's is nobody's.
const key = `pk_test_${btoa("example.clerk.accounts.dev$")}`;

export default defineConfig({
  testDir: "./e2e/pages",
  fullyParallel: true,
  workers: 3,
  timeout: 45000,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["line"], ["html", { open: "never" }]] : "line",
  use: {
    baseURL: deployed ?? `http://127.0.0.1:${port}`,
    trace: "retain-on-failure",
  },
  projects: [
    { name: "computer", use: { viewport: { width: 1440, height: 1000 } } },
    {
      name: "phone",
      use: {
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
      },
    },
  ],
  webServer: deployed
    ? undefined
    : [
        {
          command: "npx tsx e2e/community/api.ts",
          url: `${api}/api/community/meta`,
          env: {
            MARKET_AUTH_MODE: "dev",
            MARKET_UPLOAD_DIR: ".cache/e2e-pages-uploads",
            COMPANION_FAKE: "1",
            PORT: String(apiPort),
          },
          timeout: 60000,
          reuseExistingServer: false,
        },
        {
          command: `node scripts/e2e-site.mjs && npx vite build && npx vite preview --host 127.0.0.1 --port ${port}`,
          url: `http://127.0.0.1:${port}`,
          env: {
            E2E_SITE: "1",
            E2E_LIVE: "1",
            MARKET_API_PROXY: api,
            VITE_CLERK_PUBLISHABLE_KEY: key,
            VITE_FEATURE_GUST: "1",
            VITE_FEATURE_MARKET: "1",
            VITE_FEATURE_COMMUNITY: "1",
            VITE_FEATURE_COMMENTS: "1",
            VITE_FEATURE_LOST_FOUND: "1",
            VITE_FEATURE_SESSIONS: "1",
            VITE_FEATURE_POINTS: "1",
            VITE_FEATURE_EVENTS: "1",
          },
          timeout: 180000,
          reuseExistingServer: false,
        },
      ],
});
