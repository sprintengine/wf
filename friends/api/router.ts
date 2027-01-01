/**
 * Friends, mounted at /api/friends by market/api's createApp, which gives the
 * subtree its CORS, optionalAuth and errors. All but a link needs a sign-in.
 *
 *   GET    /                        the reader's own, who added them, and their link
 *   PUT    /settings                what of { byEmail, showOnline } changes
 *   PUT    /online                  the reader is here, as an open page says every two minutes
 *   POST   /find                    { query }: riders by nickname, or one by a whole email
 *   GET    /links/:code             whose link it is
 *   GET    /riders/:handle          what a rider's page says beside their activities
 *   PUT    /riders/:handle          add them ({ code } or { email }, where that is how they were found)
 *   DELETE /riders/:handle          not any more
 *   POST   /riders/:handle/ignore   do not say again that they added the reader
 *
 * Who is a member is told only of somebody active (site/api/active.ts), as in the @
 * list, or to whoever has their link or their email, or is on either side of a
 * friendship with them. For anybody else they are not here.
 */
import { Hono, type Context } from "hono";
import { bodyLimit } from "hono/body-limit";
import { z } from "zod";
import { placeName } from "../../alerts/api/forecast.js";
import {
  createLimiter,
  type LimiterOf,
  type Rate,
} from "../../community/api/limits.js";
import type { EventsRepo } from "../../events/api/repo.js";
import { AHEAD_DAYS } from "../../events/shared/types.js";
import { requireAuth, type AuthVariables } from "../../market/api/src/auth.js";
import { fail } from "../../market/api/src/errors.js";
import { newId } from "../../market/api/src/ids.js";
import type { PointsRepo } from "../../points/api/repo.js";
import type { SessionsRepo } from "../../sessions/api/repo.js";
import { spotNear } from "../../sessions/api/router.js";
import { fold } from "../../shared/web/spotSearch.js";
import type { MemberRow } from "../../site/api/repo.js";
import { blockSuspended } from "../../site/api/router.js";
import { ensureUser, type People } from "../../site/api/users.js";
import { faceOf } from "../../site/shared/face.js";
import {
  FOUND_MAX,
  FRIENDS_MAX,
  ONLINE_MS,
  QUERY_MAX,
  isEmail,
  type Found,
  type Friends,
  type GoingTo,
  type Invite,
  type Person,
  type RiderCard,
} from "../shared/types.js";
import type { FriendsRepo } from "./repo.js";

export type FriendsAction = "add" | "find" | "email";

export interface FriendsDeps {
  repo: FriendsRepo;
  people: People;
  /** Who can be found by nickname. */
  active: () => Promise<MemberRow[]>;
  sessions?: Pick<SessionsRepo, "of" | "known">;
  events?: { repo: Pick<EventsRepo, "list" | "goingAmong">; now: () => Date };
  points?: Pick<PointsRepo, "totals">;
  limiter?: LimiterOf<FriendsAction>;
  now?: () => Date;
}

/** The ids of those online, for an answer to somebody signed in. */
export const onlineNow =
  (repo: FriendsRepo, now: () => Date = () => new Date()) =>
  () =>
    repo.online(new Date(now().getTime() - ONLINE_MS));

const HOUR = 3600 * 1000;
const DAY = 24 * HOUR;

export const FRIENDS_RATES: Record<FriendsAction, readonly Rate[]> = {
  add: [{ max: 60, perMs: DAY }],
  // It is asked as a nickname is typed.
  find: [{ max: 600, perMs: HOUR }],
  // Enough for a rider's friends, and too few to try a list of addresses.
  email: [{ max: 20, perMs: DAY }],
};

const querySchema = z.object({ query: z.string().trim().max(QUERY_MAX) });
const settingsSchema = z.object({
  byEmail: z.boolean().optional(),
  showOnline: z.boolean().optional(),
});
const foundBySchema = z
  .object({
    code: z.string().max(QUERY_MAX).optional(),
    email: z.string().max(QUERY_MAX).optional(),
  })
  .catch({});

type Env = { Variables: AuthVariables };

const jsonBody = bodyLimit({ maxSize: 4 * 1024 });

const dublinDay = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Dublin",
});

const person = (
  { userId, handle, name }: MemberRow,
  online?: ReadonlySet<string>,
): Person => ({
  handle,
  name,
  face: faceOf({ id: userId, displayName: name }),
  ...(online?.has(userId) && { online: true as const }),
});

export function createFriendsRouter({
  repo,
  people,
  active,
  sessions,
  events,
  points,
  limiter = createLimiter(undefined, FRIENDS_RATES),
  now = () => new Date(),
}: FriendsDeps) {
  const r = new Hono<Env>();
  r.use("*", blockSuspended(people.users));
  r.use("*", async (c, next) => {
    await next();
    c.header("Cache-Control", "private, no-store");
  });

  const whoIsOnline = onlineNow(repo, now);
  const nobody = () =>
    fail(404, "not_found", "There is nobody here by that name.");
  const body = (c: Context<Env>) => c.req.json().catch(() => null);

  const memberOf = async (userId: string | null): Promise<MemberRow | null> => {
    if (userId === null || (await people.users.isForgotten(userId)))
      return null;
    const user = await people.users.getUser(userId);
    return user && { userId, handle: user.handle, name: user.displayName };
  };

  /** Whose address this is, whole, unless they would rather not be found by it. */
  const byEmail = async (email: string): Promise<MemberRow | null> => {
    const id = (await people.byEmail?.(email.trim().toLowerCase())) ?? null;
    if (id === null || !(await repo.byEmail(id))) return null;
    // Somebody who has signed in and done nothing yet has no row.
    if (!(await people.users.isForgotten(id))) await ensureUser(people, id);
    return memberOf(id);
  };

  const named = async (c: Context<Env>): Promise<MemberRow | null> =>
    memberOf(
      (
        await people.users.getUserByHandle(
          (c.req.param("handle") ?? "").toLowerCase(),
        )
      )?.id ?? null,
    );

  /** Whether each has added the other, and whether the reader is told of them at all. */
  const between = async (userId: string, them: MemberRow) => {
    const [added, addedYou] = await Promise.all([
      repo.has(userId, them.userId),
      repo.has(them.userId, userId),
    ]);
    const known =
      userId === them.userId ||
      added ||
      addedYou ||
      (await sessions?.known(them.userId)) === true ||
      (await active()).some((row) => row.userId === them.userId);
    return { added, addedYou, known };
  };

  const goingTo = async (userId: string): Promise<GoingTo[]> => {
    if (!events) return [];
    const at = events.now().getTime();
    const [rows, going] = await Promise.all([
      events.repo.list({
        from: dublinDay.format(at),
        to: dublinDay.format(at + AHEAD_DAYS * DAY),
        limit: 500,
      }),
      events.repo.goingAmong([userId]),
    ]);
    const ids = new Set(going.map((g) => g.eventId));
    return rows
      .filter((e) => ids.has(e.id))
      .map(({ id, title, spotId, day, from }) => ({
        id,
        title,
        spotName: placeName(spotId),
        day,
        from,
      }));
  };

  r.get("/", requireAuth, async (c) => {
    const userId = c.var.userId!;
    await ensureUser(people, userId);
    const [friends, addedYou, settings, online] = await Promise.all([
      repo.of(userId),
      repo.addedYou(userId),
      repo.settings(userId, newId()),
      whoIsOnline(),
    ]);
    return c.json({
      friends: friends.map((row) => person(row, online)),
      addedYou: addedYou.map((row) => person(row, online)),
      ...settings,
    } satisfies Friends);
  });

  r.put("/settings", requireAuth, jsonBody, async (c) => {
    const userId = c.var.userId!;
    const change = settingsSchema.parse(await body(c));
    await ensureUser(people, userId);
    await repo.settings(userId, newId());
    await repo.change(userId, change);
    return c.body(null, 204);
  });

  r.put("/online", requireAuth, async (c) => {
    const userId = c.var.userId!;
    await ensureUser(people, userId);
    const at = now();
    await repo.seen(userId, at, new Date(at.getTime() - ONLINE_MS));
    return c.body(null, 204);
  });

  r.post("/find", requireAuth, jsonBody, async (c) => {
    const userId = c.var.userId!;
    const { query } = querySchema.parse(await body(c));
    const email = isEmail(query);
    limiter.take(userId, email ? "email" : "find");
    let rows: MemberRow[];
    if (email) {
      const one = await byEmail(query);
      rows = one ? [one] : [];
    } else {
      const q = fold(query);
      const starts = (row: MemberRow) => Number(fold(row.name).startsWith(q));
      rows = q
        ? (await active())
            .filter((row) => fold(row.name).includes(q))
            .sort((a, b) => starts(b) - starts(a))
        : [];
    }
    const [friends, online] = await Promise.all([
      repo.of(userId),
      whoIsOnline(),
    ]);
    const mine = new Set(friends.map((f) => f.userId));
    const found = rows
      .filter((row) => row.userId !== userId)
      .slice(0, FOUND_MAX);
    return c.json(
      await Promise.all(
        found.map(async (row): Promise<Found> => {
          const last = (await sessions?.of(row.userId))?.find(
            (s) => s.published,
          );
          return {
            ...person(row, online),
            spot: last ? (spotNear(last.at)?.name ?? null) : null,
            added: mine.has(row.userId),
          };
        }),
      ),
    );
  });

  r.get("/links/:code", async (c) => {
    const { userId } = c.var;
    const them = await memberOf(await repo.owner(c.req.param("code")));
    if (!them)
      return fail(404, "not_found", "This link does not work any more.");
    return c.json({
      ...person(them),
      mine: them.userId === userId,
      added: userId !== null && (await repo.has(userId, them.userId)),
    } satisfies Invite);
  });

  r.get("/riders/:handle", requireAuth, async (c) => {
    const userId = c.var.userId!;
    const them = (await named(c)) ?? nobody();
    const { added, addedYou, known } = await between(userId, them);
    if (!known) nobody();
    const [totals, going, online] = await Promise.all([
      points?.totals([them.userId]),
      added && addedYou ? goingTo(them.userId) : [],
      whoIsOnline(),
    ]);
    return c.json({
      ...person(them, online),
      mine: them.userId === userId,
      added,
      addedYou,
      points: totals ? (totals.get(them.userId) ?? 0) : null,
      going,
    } satisfies RiderCard);
  });

  r.put("/riders/:handle", requireAuth, jsonBody, async (c) => {
    const userId = c.var.userId!;
    const by = foundBySchema.parse(await body(c));
    const them = (await named(c)) ?? nobody();
    if (them.userId === userId) fail(400, "invalid", "That is you.");
    const { added, known } = await between(userId, them);
    if (added) return c.body(null, 204);
    limiter.take(userId, "add");
    const shown =
      known ||
      (by.code !== undefined && (await repo.owner(by.code)) === them.userId) ||
      (by.email !== undefined &&
        (await byEmail(by.email))?.userId === them.userId);
    if (!shown) nobody();
    if ((await repo.of(userId)).length >= FRIENDS_MAX)
      fail(409, "limit", `You can add up to ${FRIENDS_MAX} friends.`);
    await ensureUser(people, userId);
    await repo.add(userId, them.userId);
    return c.body(null, 204);
  });

  r.delete("/riders/:handle", requireAuth, async (c) => {
    const them = await named(c);
    if (them) await repo.remove(c.var.userId!, them.userId);
    return c.body(null, 204);
  });

  r.post("/riders/:handle/ignore", requireAuth, async (c) => {
    const userId = c.var.userId!;
    const them = await named(c);
    // Only somebody who added them, so that the answer tells nothing else.
    if (them && (await repo.has(them.userId, userId)))
      await repo.ignore(userId, them.userId);
    return c.body(null, 204);
  });

  return r;
}
