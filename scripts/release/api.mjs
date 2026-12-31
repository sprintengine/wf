#!/usr/bin/env node
/**
 * What the API's Worker is deployed with (market/api/cloudflare/worker.ts).
 *
 *   node scripts/release/api.mjs ready      is everything it needs set?
 *   node scripts/release/api.mjs write DIR  wrangler.json beside DIR's api.js,
 *                                           and secrets.json outside of it
 *
 * Everything comes from the repository's variables and secrets, so there is
 * nothing to set at Cloudflare. A section is switched on for the API by the
 * same variable that switches it on for the site.
 */
import { appendFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

export const BUCKET = "wingfoil-pictures";

const SECTIONS = [
  "MARKET",
  "COMMUNITY",
  "COMMENTS",
  "LOST_FOUND",
  "EVENTS",
  "SESSIONS",
  "POINTS",
];
const SECRETS = [
  "CLERK_SECRET_KEY",
  "CLERK_WEBHOOK_SIGNING_SECRET",
  "SITE_STAFF",
  "ALERTS_ADMIN_TOKEN",
  "EXPO_ACCESS_TOKEN",
  "ANTHROPIC_API_KEY",
];

/** The Worker's configuration; `vars` are its settings (market/api/src/env.ts). */
export const wranglerConfig = (vars, host, mail = false) => ({
  name: "wingfoil-api",
  main: "api.js",
  no_bundle: true,
  compatibility_date: "2026-12-01",
  compatibility_flags: ["nodejs_compat"],
  workers_dev: false,
  preview_urls: false,
  ...(host ? { routes: [{ pattern: host, custom_domain: true }] } : {}),
  durable_objects: { bindings: [{ name: "SITE", class_name: "SiteApi" }] },
  migrations: [{ tag: "v1", new_sqlite_classes: ["SiteApi"] }],
  r2_buckets: [{ binding: "PHOTOS", bucket_name: BUCKET, jurisdiction: "eu" }],
  ...(mail ? { send_email: [{ name: "EMAIL" }] } : {}),
  triggers: { crons: ["*/15 * * * *"] },
  observability: { enabled: true },
  vars,
});

/** The settings the API runs with, from the repository's variables. */
export function settings(env) {
  const site = env.PRODUCTION_SITE_URL.replace(/\/$/, "");
  // The site under its other name (site/shared/brand.ts), once it is open.
  const sites = [site, env.PRODUCTION_SITE_URL_UK?.replace(/\/$/, "")]
    .filter(Boolean)
    .join(",");
  const on = (name) => (env[name] === "1" ? "1" : "0");
  return {
    NODE_ENV: "production",
    JURISDICTION: "eu",
    SITE_URL: site,
    MARKET_PUBLIC_URL: env.VITE_MARKET_API_URL.replace(/\/$/, ""),
    MARKET_CORS_ORIGINS: sites,
    CLERK_AUTHORIZED_PARTIES: sites,
    ...(env.VITE_CONTACT_EMAIL
      ? { CONTACT_EMAIL: env.VITE_CONTACT_EMAIL }
      : {}),
    ...(env.PRODUCTION_FORECAST_BASE_URL
      ? { FORECAST_BASE_URL: env.PRODUCTION_FORECAST_BASE_URL }
      : {}),
    ...Object.fromEntries(
      SECTIONS.map((s) => [`FEATURE_${s}`, on(`VITE_FEATURE_${s}`)]),
    ),
    FEATURE_ALERTS: on("FEATURE_ALERTS"),
    ALERTS_EVALUATE: on("FEATURE_ALERTS"),
    FEATURE_GUST: on("FEATURE_GUST"),
    FEATURE_MAIL: on("FEATURE_MAIL"),
    ...(env.COMPANION_MONTHLY_BUDGET_USD
      ? { COMPANION_MONTHLY_BUDGET_USD: env.COMPANION_MONTHLY_BUDGET_USD }
      : {}),
  };
}

export const missing = (env) =>
  [
    "CLOUDFLARE_API_TOKEN",
    "CLOUDFLARE_ACCOUNT_ID",
    "PRODUCTION_SITE_URL",
    "VITE_MARKET_API_URL",
    "CLERK_SECRET_KEY",
  ].filter((name) => !env[name]);

function main([action, dir]) {
  const { env } = process;
  if (action === "ready") {
    // No address, no API: the site is built without one.
    const lacking = env.VITE_MARKET_API_URL ? missing(env) : [];
    if (lacking.length)
      throw new Error(
        `The API has an address but cannot be deployed without ${lacking.join(", ")}. docs/RELEASES.md, "The API", says what each is.`,
      );
    const run = Boolean(env.VITE_MARKET_API_URL);
    if (!run)
      console.log(
        "::notice::VITE_MARKET_API_URL is not set, so there is no API to deploy. docs/RELEASES.md says how to set it up.",
      );
    appendFileSync(env.GITHUB_OUTPUT, `run=${run}\n`);
  } else if (action === "write" && dir) {
    writeFileSync(
      join(dir, "wrangler.json"),
      JSON.stringify(
        wranglerConfig(
          settings(env),
          new URL(env.VITE_MARKET_API_URL).host,
          Boolean(env.CLERK_WEBHOOK_SIGNING_SECRET),
        ),
        null,
        2,
      ),
    );
    writeFileSync(
      join(env.RUNNER_TEMP, "secrets.json"),
      JSON.stringify(
        Object.fromEntries(
          SECRETS.filter((name) => env[name]).map((name) => [name, env[name]]),
        ),
      ),
      { mode: 0o600 },
    );
  } else {
    throw new Error("Usage: api.mjs ready | write DIR");
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    console.error(`::error::${error.message}`);
    process.exitCode = 1;
  }
}
