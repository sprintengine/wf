/**
 * Sessions shared on the map, mounted at /api/sessions by market/api's
 * createApp, which gives the subtree its CORS, optionalAuth and errors.
 * Reading is public; everything else needs a sign-in.
 *
 *   GET    /             what is on the map now, newest first, without the lines
 *   GET    /:id/track    one session's line
 *   POST   /             share one
 *   DELETE /:id          its rider, or the site's team
 *   POST   /:id/flag     tell the site's team about it
 *
 * A session is on the map for SHARED_HOURS and is deleted after: none older is
 * ever answered, and an hourly sweep (`sweepSessions`) and the next one shared delete it.
 */
import { Hono, type Context } from "hono";
import { bodyLimit } from "hono/body-limit";
import { z } from "zod";
import { PLACES } from "../../alerts/api/forecast.js";
import {
  createLimiter,
  type LimiterOf,
  type Rate,
} from "../../community/api/limits.js";
import { requireAuth, type AuthVariables } from "../../market/api/src/auth.js";
import { fail } from "../../market/api/src/errors.js";
import { ID_PATTERN, newId } from "../../market/api/src/ids.js";
import { kmBetween } from "../../lostfound/shared/match.js";
import { blockSuspended } from "../../site/api/router.js";
import { ensureUser, type People } from "../../site/api/users.js";
import {
  LINES_MAX,
  POINTS_MAX,
  SESSIONS_MAX,
  SHARED_AT_ONCE,
  SHARED_HOURS,
  onTheCoast,
  type Position,
  type SessionTrack,
  type SharedLine,
  type SharedSession,
  type SharedSessions,
} from "../shared/types.js";
import type { SessionRow, SessionsRepo } from "./repo.js";

export type SessionsAction = "share" | "flag";

export interface SessionsDeps {
  repo: SessionsRepo;
  people: People;
  limiter?: LimiterOf<SessionsAction>;
  now?: () => Date;
}

const HOUR = 3600 * 1000;
const KEPT = SHARED_HOURS * HOUR;
/** A spot further than this from a session's mark is not where it was. */
const SPOT_KM = 15;

export const SESSIONS_RATES: Record<SessionsAction, readonly Rate[]> = {
  share: [{ max: 10, perMs: 24 * HOUR }],
  flag: [{ max: 10, perMs: 24 * HOUR }],
};

const position = z
  .tuple([z.number(), z.number()])
  .refine(([lon, lat]) => onTheCoast(lon, lat), "The map doesn’t reach there");

const sessionSchema = z.object({
  day: z.iso.date(),
  km: z.number().min(0).max(500),
  minutes: z
    .number()
    .int()
    .min(0)
    .max(24 * 60),
  topKnots: z.number().min(0).max(100).nullable(),
  lines: z
    .array(
      z.object({
        band: z.number().int().min(0).max(2),
        points: z.array(position).min(2),
      }),
    )
    .min(1)
    .max(LINES_MAX)
    .refine(
      (lines) => lines.reduce((n, l) => n + l.points.length, 0) <= POINTS_MAX,
      "That track is too long to share",
    ),
});

type Env = { Variables: AuthVariables };

const jsonBody = bodyLimit({
  maxSize: 256 * 1024,
  onError: (c) =>
    c.json(
      { error: "too_large", message: "That track is too long to share." },
      413,
    ),
});

const dublinDay = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Dublin",
});

/** The middle point of the longest line: on the water, and never an end of the track. */
export function markOf(lines: readonly SharedLine[]): Position {
  const longest = lines.reduce((a, b) =>
    b.points.length > a.points.length ? b : a,
  );
  return longest.points[longest.points.length >> 1];
}

function spotNear([lon, lat]: Position) {
  let best: { id: string; name: string } | null = null;
  let nearest = SPOT_KM;
  for (const [id, place] of PLACES) {
    const km = kmBetween({ lat, lon }, place);
    if (km < nearest) [best, nearest] = [{ id, name: place.name }, km];
  }
  return best;
}

/** Deletes what is out of time every hour, for the hours nobody looks. */
export function sweepSessions(repo: SessionsRepo): () => void {
  const sweep = () =>
    void repo
      .expire(new Date(Date.now() - KEPT))
      .catch((error) => console.error("sessions: the sweep failed", error));
  sweep();
  const timer = setInterval(sweep, HOUR);
  timer.unref();
  return () => clearInterval(timer);
}

export function createSessionsRouter({
  repo,
  people,
  limiter = createLimiter(undefined, SESSIONS_RATES),
  now = () => new Date(),
}: SessionsDeps) {
  const r = new Hono<Env>();
  r.use("*", blockSuspended(people.users));

  const since = () => new Date(now().getTime() - KEPT);
  const isStaff = async (userId: string | null) =>
    userId !== null && (await people.users.getUser(userId))?.role === "staff";

  const view = (
    row: SessionRow,
    reader: { userId: string | null; staff: boolean },
  ): SharedSession => {
    const spot = spotNear(row.at);
    return {
      id: row.id,
      name: row.name,
      spotId: spot?.id ?? null,
      spotName: spot?.name ?? null,
      day: row.day,
      km: row.km,
      minutes: row.minutes,
      topKnots: row.topKnots,
      at: row.at,
      until: new Date(row.createdAt.getTime() + KEPT).toISOString(),
      mine: row.userId === reader.userId,
      ...(reader.staff ? { flags: row.flags } : {}),
    };
  };

  const gone = () => fail(404, "not_found", "That session is off the map.");
  const idOf = (c: Context<Env>) => {
    const id = c.req.param("id") ?? "";
    return ID_PATTERN.test(id) ? id : gone();
  };
  const sessionOf = async (c: Context<Env>) =>
    (await repo.get(idOf(c), since())) ?? gone();

  r.get("/", async (c) => {
    const { userId } = c.var;
    const [rows, staff] = await Promise.all([
      repo.list(since(), SESSIONS_MAX),
      isStaff(userId),
    ]);
    const answer: SharedSessions = {
      sessions: rows.map((row) => view(row, { userId, staff })),
    };
    return c.json(answer);
  });

  r.get("/:id/track", async (c) => {
    const lines = (await repo.lines(idOf(c), since())) ?? gone();
    return c.json({ lines } satisfies SessionTrack);
  });

  r.post("/", requireAuth, jsonBody, async (c) => {
    const userId = c.var.userId!;
    const input = sessionSchema.parse(await c.req.json().catch(() => null));
    if (input.day > dublinDay.format(now()))
      fail(400, "invalid", "That day has not come yet.");
    limiter.take(userId, "share");
    await ensureUser(people, userId);
    await repo.expire(since());
    const row = await repo.add(
      { ...input, id: newId(), userId, at: markOf(input.lines) },
      since(),
      SHARED_AT_ONCE,
    );
    if (!row)
      fail(
        409,
        "too_many",
        `You already have ${SHARED_AT_ONCE} sessions on the map. Take one down, or wait until one goes.`,
      );
    return c.json(view(row, { userId, staff: false }), 201);
  });

  r.delete("/:id", requireAuth, async (c) => {
    const userId = c.var.userId!;
    const row = await sessionOf(c);
    if (row.userId !== userId && !(await isStaff(userId)))
      fail(403, "forbidden", "Only the rider who shared it can take it down.");
    await repo.remove(row.id);
    return c.body(null, 204);
  });

  r.post("/:id/flag", requireAuth, async (c) => {
    const userId = c.var.userId!;
    const row = await sessionOf(c);
    if (row.userId === userId)
      fail(400, "invalid", "You can take down your own session.");
    limiter.take(userId, "flag");
    await ensureUser(people, userId);
    await repo.flag(row.id, userId);
    return c.body(null, 204);
  });

  return r;
}
