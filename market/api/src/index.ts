/**
 * The API in Node, for development (`npm run market:api`): the database is a
 * file, pictures go to a directory, and the forecast is the checkout's own.
 */
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { serve } from "@hono/node-server";
import { dirSource, httpSource } from "../../../mcp/api/source.js";
import { createVideoFiles } from "../../../videos/api/files.js";
import { connectNode } from "./db-node.js";
import { loadConfig } from "./env.js";
import { createServer } from "./server.js";
import { createStorage } from "./storage.js";
import { dirFiles, dirParts } from "./storage-node.js";

const config = loadConfig();
if (config.production)
  throw new Error("This is the development server; the Worker is production.");

const file = process.env.MARKET_DB_FILE ?? ".cache/site.db";
if (file !== ":memory:") mkdirSync(dirname(file), { recursive: true });

const uploads = process.env.MARKET_UPLOAD_DIR ?? ".cache/market-uploads";
const { app, evaluate } = await createServer(config, {
  db: connectNode(file),
  storage: createStorage(dirFiles(uploads), config),
  videos: createVideoFiles(dirParts(uploads), config),
  forecast: config.forecastBaseUrl
    ? httpSource(config.forecastBaseUrl)
    : dirSource("public"),
});
setInterval(() => void evaluate(), 15 * 60_000);

serve(
  {
    fetch: app.fetch,
    port: Number(process.env.PORT ?? 8787),
    hostname: "0.0.0.0",
  },
  (info) =>
    console.log(
      `api: listening on http://${info.address}:${info.port} ` +
        `(db=${file}, auth=${config.auth.mode})`,
    ),
);
