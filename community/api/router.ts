/**
 * The community's HTTP surface, mounted at /api/community by createApp, which
 * also gives the subtree its CORS, optionalAuth and error handling. Reading
 * is public; every write needs a session. The routes live in handlers/, one
 * file per kind of thing a caller does.
 */
import { Hono } from "hono";
import { createLimiter } from "./limits.js";
import type { CommunityDeps, Env } from "./handlers/context.js";
import { followRoutes } from "./handlers/follow.js";
import { moderationRoutes } from "./handlers/moderation.js";
import { notificationRoutes } from "./handlers/notifications.js";
import { readRoutes } from "./handlers/read.js";
import { reportRoutes } from "./handlers/reports.js";
import { uploadRoutes } from "./handlers/uploads.js";
import { writeRoutes } from "./handlers/write.js";
import { blockSuspended } from "../../site/api/router.js";

export type { CommunityDeps };

export function createCommunityRouter(deps: CommunityDeps) {
  const r = new Hono<Env>();
  r.use("*", blockSuspended(deps.people.users));
  const limited = {
    ...deps,
    limiter: deps.limiter ?? createLimiter(deps.now),
  };
  readRoutes(r, deps);
  writeRoutes(r, limited);
  reportRoutes(r, limited);
  moderationRoutes(r, limited);
  followRoutes(r, deps);
  notificationRoutes(r, deps);
  uploadRoutes(r, deps);
  return r;
}
