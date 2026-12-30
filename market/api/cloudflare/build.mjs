/**
 * Bundle worker.ts into one file, which the release train carries and deploys.
 *
 *   node market/api/cloudflare/build.mjs [OUTFILE]
 */
import { build } from "esbuild";

const outfile = process.argv[2] ?? "market/api/dist/api.js";
await build({
  entryPoints: ["market/api/cloudflare/worker.ts"],
  outfile,
  bundle: true,
  format: "esm",
  platform: "neutral",
  target: "es2022",
  conditions: ["workerd", "worker", "browser"],
  mainFields: ["module", "main"],
  external: ["cloudflare:*", "node:*"],
  // What a package names without the prefix is Node's all the same.
  alias: { crypto: "node:crypto", buffer: "node:buffer" },
  minify: true,
  legalComments: "none",
  logLevel: "warning",
});
console.log(`${outfile}: the API for Cloudflare Workers`);
