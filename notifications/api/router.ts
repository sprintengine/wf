/**
 * Notifications, mounted at /api/notifications, and the favourites they are of,
 * at /api/favourites, by market/api's createApp, which gives both their CORS,
 * optionalAuth and errors. All but `opened` needs a sign-in.
 *
 *   GET    /favourites               the reader's spots, the latest starred first
 *   PUT    /favourites               { spots }: all of them
 *
 *   GET    /                         the reader's own, the latest first
 *   GET    /unread                   how many are new
 *   POST   /read                     { ids }, or everything
 *   GET    /settings                 what they are told of, and the site's push key
 *   PUT    /settings                 { replies, events, comments }
 *   PUT    /targets                  a phone or a computer to send them to
 *   DELETE /targets                  { endpoint }: not to this one
 *   POST   /opened                   { endpoint, id }: pressed on a phone, where
 *                                    the worker that hears it has no sign-in. Only
 *                                    that browser knows its endpoint.
 */
import { Hono, type Context } from "hono";
import { bodyLimit } from "hono/body-limit";
import { z } from "zod";
import { PLACES } from "../../alerts/api/forecast.js";
import { requireAuth, type AuthVariables } from "../../market/api/src/auth.js";
import { fail } from "../../market/api/src/errors.js";
import { blockSuspended } from "../../site/api/router.js";
import { ensureUser, type People } from "../../site/api/users.js";
import { FAVOURITES_MAX, LIST_MAX } from "../shared/types.js";
import type { Notifier } from "./notify.js";
import { fromBase64Url, isPushEndpoint } from "./push.js";
import type { NotificationsRepo } from "./repo.js";

type Env = { Variables: AuthVariables };

/** A phone, a tablet and a few computers. The oldest goes for a new one. */
const TARGETS_MAX = 10;

const jsonBody = bodyLimit({ maxSize: 32 * 1024 });
const body = (c: Context) => c.req.json().catch(() => null);

const spotsSchema = z.object({
  spots: z.array(z.string().max(80)).max(FAVOURITES_MAX),
});
const topicsSchema = z.object({
  replies: z.boolean(),
  events: z.boolean(),
  comments: z.boolean(),
});
const readSchema = z
  .object({ ids: z.array(z.string().max(40)).max(LIST_MAX).optional() })
  .catch({});
const bytes = (length: number) =>
  z
    .string()
    .regex(/^[\w-]+=*$/)
    .max(200)
    .refine((words) => {
      try {
        return fromBase64Url(words).length === length;
      } catch {
        return false;
      }
    });
const endpoint = z.string().max(2000);
const targetSchema = z.object({
  endpoint: endpoint.refine(isPushEndpoint, "This browser can’t be told."),
  keys: z.object({ p256dh: bytes(65), auth: bytes(16) }),
});

const quiet = async (c: Context, next: () => Promise<void>) => {
  await next();
  c.header("Cache-Control", "private, no-store");
};

export interface NotificationsDeps {
  repo: NotificationsRepo;
  people: People;
  notifier: Notifier;
  now: () => Date;
}

export function createFavouritesRouter({
  repo,
  people,
}: Pick<NotificationsDeps, "repo" | "people">) {
  const r = new Hono<Env>();
  r.use("*", blockSuspended(people.users), quiet);
  r.get("/", requireAuth, async (c) =>
    c.json({ spots: await repo.favourites(c.var.userId!) }),
  );
  r.put("/", requireAuth, jsonBody, async (c) => {
    const userId = c.var.userId!;
    const { spots } = spotsSchema.parse(await body(c));
    await ensureUser(people, userId);
    // A spot the catalogue has lost is let go of.
    await repo.setFavourites(
      userId,
      [...new Set(spots)].filter((id) => PLACES.has(id)),
    );
    return c.json({ spots: await repo.favourites(userId) });
  });
  return r;
}

export function createNotificationsRouter({
  repo,
  people,
  notifier,
  now,
}: NotificationsDeps) {
  const r = new Hono<Env>();
  r.use("*", blockSuspended(people.users), quiet);

  r.get("/", requireAuth, async (c) =>
    c.json(await notifier.list(c.var.userId!)),
  );
  r.get("/unread", requireAuth, async (c) =>
    c.json({ unread: await repo.unread(c.var.userId!) }),
  );
  r.post("/read", requireAuth, jsonBody, async (c) => {
    const { ids } = readSchema.parse(await body(c));
    await repo.markRead(c.var.userId!, now(), ids);
    return c.json({ unread: await repo.unread(c.var.userId!) });
  });

  r.get("/settings", requireAuth, async (c) =>
    c.json({
      ...(await repo.topics(c.var.userId!)),
      pushKey: await notifier.publicKey(),
    }),
  );
  r.put("/settings", requireAuth, jsonBody, async (c) => {
    const userId = c.var.userId!;
    const topics = topicsSchema.parse(await body(c));
    await ensureUser(people, userId);
    await repo.setTopics(userId, topics);
    return c.body(null, 204);
  });

  r.put("/targets", requireAuth, jsonBody, async (c) => {
    const userId = c.var.userId!;
    const target = targetSchema.parse(await body(c));
    await ensureUser(people, userId);
    const there = (await repo.targets(userId)).filter(
      (t) => t.endpoint !== target.endpoint,
    );
    for (const old of there.slice(
      0,
      Math.max(0, there.length + 1 - TARGETS_MAX),
    ))
      await repo.removeTarget(old.endpoint);
    await repo.addTarget(userId, target);
    return c.body(null, 204);
  });
  r.delete("/targets", requireAuth, jsonBody, async (c) => {
    const given = z.object({ endpoint }).parse(await body(c));
    if ((await repo.targetOwner(given.endpoint)) === c.var.userId)
      await repo.removeTarget(given.endpoint);
    return c.body(null, 204);
  });
  r.post("/opened", jsonBody, async (c) => {
    const given = z
      .object({ endpoint, id: z.string().max(40) })
      .parse(await body(c));
    const owner = await repo.targetOwner(given.endpoint);
    if (owner === null) return fail(404, "not_found", "There is nothing here.");
    await repo.markRead(owner, now(), [given.id]);
    return c.body(null, 204);
  });

  return r;
}
