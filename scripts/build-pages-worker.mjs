/**
 * Bundle mcp/pages/worker.ts into dist/_worker.js, the worker Cloudflare Pages
 * runs for the paths public/_routes.json names (the MCP endpoint, and the
 * pages that are sent with their own head and crawlable text). Run by
 * `npm run build` after Vite, so the site build the release train ships
 * carries it: staging and production get the same bytes.
 *
 *   node scripts/build-pages-worker.mjs [OUTDIR]
 *
 * OUTDIR defaults to Vite's: dist, or .e2e/dist for the e2e build
 * (vite.config.ts), which serves it with `vite preview` and never runs it.
 */
import { build } from "esbuild";
import { join } from "node:path";

const out = process.argv[2] ?? (process.env.E2E_SITE ? ".e2e/dist" : "dist");

await build({
  entryPoints: ["mcp/pages/worker.ts"],
  outfile: join(out, "_worker.js"),
  bundle: true,
  format: "esm",
  platform: "neutral",
  target: "es2022",
  conditions: ["workerd", "worker", "browser"],
  mainFields: ["module", "main"],
  // Where the API is, for the previews of an event or a lost thing.
  define: {
    SHARE_API: JSON.stringify(process.env.VITE_MARKET_API_URL || null),
    // wingfoiler.co.uk is open: each page names its twin there for search.
    SITE_UK: JSON.stringify(process.env.VITE_SITE_UK === "1"),
  },
  minify: true,
  legalComments: "none",
  logLevel: "warning",
});
console.log(
  `${join(out, "_worker.js")}: MCP and crawlable pages for Cloudflare Pages`,
);
