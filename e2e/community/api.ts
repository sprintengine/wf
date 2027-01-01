/**
 * The API the community suite runs against: the real app, over the memory
 * repos and dev identities, and nothing else. It is market/api/src/index.ts
 * with the database left out, and with the four things a browser test cannot
 * wait for or do over HTTP settled here:
 *
 * - Staff. SITE_STAFF names them in production and no route grants the role, so
 *   here the one name in people.ts is staff from their first request.
 * - Age. A member is new for a day: no mentions, no links. Accounts here are
 *   made two days old, so what is left of being new is the three messages, and
 *   the specs post those.
 * - Pace. One message every three seconds is a ceiling for people; a test that
 *   posts its fixtures over HTTP would spend its minute waiting. The limiter
 *   here never refuses. community/api/router.test.ts holds the real one.
 * - Awards. There is no timer, so POST /api/e2e/awards?from=2026-08 picks the
 *   winners of that month and of those since.
 *
 * Everything else a spec needs (threads, replies, follows) it makes over HTTP,
 * as a member would (D23).
 *
 * Gust, the companion, answers from its scripted fake (COMPANION_FAKE=1, set by
 * playwright.config.ts) over the staged e2e site's forecast in .e2e/public, on
 * the browser's clock: the suite's calendar is frozen in September 2026.
 */
import { serve } from "@hono/node-server";
import { createApp } from "../../market/api/src/app.js";
import { devVerifier } from "../../market/api/src/auth.js";
import { loadConfig } from "../../market/api/src/env.js";
import { memoryRepo } from "../../market/api/src/repo-memory.js";
import { createStorage } from "../../market/api/src/storage.js";
import { dirFiles, dirParts } from "../../market/api/src/storage-node.js";
import { createVideoFiles } from "../../videos/api/files.js";
import { memoryCommentsRepo } from "../../comments/api/repo-memory.js";
import { memoryLostFoundRepo } from "../../lostfound/api/repo-memory.js";
import { settleAwards } from "../../sessions/api/awards.js";
import { memorySessionsRepo } from "../../sessions/api/repo-memory.js";
import { memoryEventsRepo } from "../../events/api/repo-memory.js";
import { memoryFriendsRepo } from "../../friends/api/repo-memory.js";
import { memoryNotificationsRepo } from "../../notifications/api/repo-memory.js";
import { fakeClient } from "../../companion/api/fake.js";
import { dirSource } from "../../mcp/api/source.js";
import { memoryRepo as memoryCommunityRepo } from "../../community/api/repo-memory.js";
import { devByEmail, devIdentity } from "../../site/api/identity.js";
import { memoryUsersRepo } from "../../site/api/repo-memory.js";
import { STAFF, userId } from "./people.js";

/**
 * A day of the maps' sample forecast (e2e/columns.ts SAMPLE_CLOCK), written
 * out: the site it is read from may still be being staged as this starts.
 */
const SAMPLE_NOW = new Date("2026-09-13T12:00:00Z");
const TWO_DAYS = 2 * 24 * 60 * 60 * 1000;

const UPLOADS = process.env.MARKET_UPLOAD_DIR ?? ".cache/e2e-uploads";

function main() {
  const config = loadConfig();
  if (config.auth.mode !== "dev")
    throw new Error("The e2e API runs on MARKET_AUTH_MODE=dev only");

  const users = memoryUsersRepo(() => new Date(Date.now() - TWO_DAYS));
  const sessions = memorySessionsRepo(users);
  const app = createApp({
    repo: memoryRepo(users),
    community: memoryCommunityRepo(users),
    people: {
      users: {
        ...users,
        async insertUser(row) {
          const user = await users.insertUser(row);
          // The row the repo keeps, so every later read of it says staff.
          if (user?.id === userId(STAFF)) user.role = "staff";
          return user;
        },
      },
      identity: devIdentity(),
      byEmail: devByEmail(users),
      removeIdentity: async () => {},
    },
    comments: { repo: memoryCommentsRepo(users), limiter: { take: () => {} } },
    lostFound: {
      repo: memoryLostFoundRepo(users),
      limiter: { take: () => {} },
    },
    sessions: {
      repo: sessions,
      limiter: { take: () => {} },
      // The real one reads the live basemap; sessions/api/water.test.ts has it.
      onWater: async () => true,
    },
    friends: {
      repo: memoryFriendsRepo(users),
      limiter: { take: () => {} },
    },
    notifications: { repo: memoryNotificationsRepo(users) },
    events: {
      repo: memoryEventsRepo(users),
      limiter: { take: () => {} },
      // The maps' clock: events go on the sample forecast's days.
      now: () => SAMPLE_NOW,
    },
    verify: devVerifier(),
    storage: createStorage(dirFiles(UPLOADS), config),
    videos: {
      // Nobody is shown a video, so there is nothing here to read back.
      repo: {
        add: async () => true,
        get: async () => null,
        forget: async () => [],
      },
      files: createVideoFiles(dirParts(UPLOADS), config),
      limiter: { take: () => {} },
    },
    storagePrefix: config.photoPrefix,
    corsOrigins: config.corsOrigins,
    authMode: "dev",
    limiter: { take: () => {} },
    marketLimiter: { take: () => {} },
    forecast: dirSource(".e2e/public"),
    companion: {
      client: config.companion.fake ? fakeClient({ delayMs: 15 }) : null,
      fake: config.companion.fake,
      trustClientClock: true,
      limiter: { take: () => {} },
    },
  });

  app.post("/api/e2e/awards", async (c) => {
    await settleAwards(sessions, new Date(), c.req.query("from"));
    return c.body(null, 204);
  });

  const server = serve(
    { fetch: app.fetch, port: Number(process.env.PORT), hostname: "127.0.0.1" },
    (info) =>
      console.log(
        `e2e api: listening on http://${info.address}:${info.port} (db=memory, auth=dev)`,
      ),
  );
  const shutdown = () => {
    server.close();
    process.exit(0);
  };
  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);
}

main();
