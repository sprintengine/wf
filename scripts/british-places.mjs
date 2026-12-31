/**
 * Give a built site Britain's riding places, when it is built with
 * VITE_FEATURE_BRITAIN=1: its riding-locations.json becomes the list with them
 * (force5/ingest/riding-locations-all.json, scripts/export-riding-locations.mjs).
 * Run by `npm run build` after Vite; without the variable it does nothing.
 *
 *   node scripts/british-places.mjs [OUTDIR]
 */
import { copyFileSync } from "node:fs";
import { join } from "node:path";

const out = process.argv[2] ?? (process.env.E2E_SITE ? ".e2e/dist" : "dist");
if (process.env.VITE_FEATURE_BRITAIN === "1") {
  copyFileSync(
    new URL("../force5/ingest/riding-locations-all.json", import.meta.url),
    join(out, "riding-locations.json"),
  );
  console.log(`${join(out, "riding-locations.json")}: with Britain's places`);
}
