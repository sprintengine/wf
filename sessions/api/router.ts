/**
 * Riders' sessions, mounted at /api/sessions by market/api's createApp, which
 * gives the subtree its CORS, optionalAuth and errors. What is on the map is
 * for everyone; everything else needs a sign-in.
 *
 *   GET    /                  what is on the map now, newest first, without the lines
 *   GET    /mine              the reader's own, all of them
 *   GET    /riders/:handle    what a rider has published
 *   GET    /spots/:id         what was ridden at a spot: on the map, and published for a member
 *   GET    /leaderboards      ?period=month|year|all, every board of it
 *   GET    /awards            who won the last month and the last year
 *   GET    /awards/fresh      what the reader has won and not been shown
 *   POST   /awards/seen       the reader has been shown them
 *   GET    /awards/:id        one award, for whoever has its link
 *   GET    /:id/track         one session's line, for whoever may see it
 *   POST   /                  save one, private unless it says otherwise
 *   PUT    /:id               publish it or not, put it on the map or take it off
 *   DELETE /:id               its rider, or the site's team
 *   POST   /:id/flag          tell the site's team about it
 *          /watches           the rides that watches send (watches.ts)
 *
 * A saved session is its rider's alone until they publish it or put it on the
 * map. It is on the map for SHARED_HOURS: none older is ever answered there.
 * What others are to see is first checked to be on the water (water.ts).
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
import { isYear, laterFirst, periodsOf } from "../shared/awards.js";
import {
  FRIENDS_FIRST_DAYS,
  AT_SPOT_KM,
  AT_SPOT_MAX,
  BOARDS,
  BOARD_MAX,
  FASTEST_KNOTS,
  LINES_MAX,
  PERIODS,
  POINTS_MAX,
  SESSIONS_MAX,
  SHARED_AT_ONCE,
  SHARED_HOURS,
  markOf,
  onTheCoast,
  type Award,
  type Board,
  type FreshAwards,
  type Leaderboard,
  type Leaderboards,
  type Period,
  type Position,
  type RiderSessions,
  type SavedSession,
  type SessionInput,
  type SessionTrack,
  type SharedAward,
  type SharedLine,
  type SharedSession,
  type SharedSessions,
  type SpotSessions,
  type Trophy,
  type Winners,
} from "../shared/types.js";
import type { AwardRow, NewSession, SessionRow, SessionsRepo } from "./repo.js";
import { sketchOf } from "./sketch.js";
import { createWatchesRouter, type WatchAction } from "./watches.js";
import { basemapWater, onWaterBy, type OnWater } from "./water.js";
import { faceOf } from "../../site/shared/face.js";

export type SessionsAction = "save" | "change" | "flag" | WatchAction;

export interface SessionsDeps {
  repo: SessionsRepo;
  people: People;
  limiter?: LimiterOf<SessionsAction>;
  onWater?: OnWater;
  now?: () => Date;
  /** The ids of those this person has added as friends. Left out, nobody has any. */
  friendsOf?: (userId: string) => Promise<ReadonlySet<string>>;
  /** The ids of those online, told only to somebody signed in. Left out, nobody is. */
  onlineNow?: () => Promise<ReadonlySet<string>>;
}

const HOUR = 3600 * 1000;
const KEPT = SHARED_HOURS * HOUR;
/** A spot further than this from a session's mark is not where it was. */
const SPOT_KM = 15;

export const SESSIONS_RATES: Record<SessionsAction, readonly Rate[]> = {
  // A rider's first day here may bring a summer's files.
  save: [{ max: 100, perMs: 24 * HOUR }],
  change: [{ max: 300, perMs: 24 * HOUR }],
  flag: [{ max: 10, perMs: 24 * HOUR }],
  // Every watch that asks for a code, together: they have no names yet.
  ask: [{ max: 60, perMs: HOUR }],
  link: [{ max: 20, perMs: HOUR }],
  send: [{ max: 600, perMs: 24 * HOUR }],
};

const position = z.tuple([
  z.number().min(-180).max(180),
  z.number().min(-90).max(90),
]);

const KM_IN_A_MILE = 1.852;

const sessionSchema = z.object({
  day: z.iso.date(),
  km: z.number().min(0).max(300),
  minutes: z
    .number()
    .int()
    .min(0)
    .max(24 * 60),
  topKnots: z
    .number()
    .min(0)
    .max(FASTEST_KNOTS, "That’s faster than a wing goes. Is it a car journey?")
    .nullable(),
  jibes: z.number().int().min(0).max(2000),
  published: z.boolean(),
  onMap: z.boolean(),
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
      "That track is too long to save",
    ),
});

/** Nobody averages more than their fastest ten seconds. */
const addsUp = ({
  km,
  minutes,
  topKnots,
}: Pick<z.infer<typeof sessionSchema>, "km" | "minutes" | "topKnots">) =>
  topKnots === null ||
  km <= ((topKnots + 1) * KM_IN_A_MILE * (minutes + 1)) / 60;

const changeSchema = z.object({
  published: z.boolean().optional(),
  onMap: z.boolean().optional(),
});

const boardSchema = z.object({
  period: z.enum(PERIODS).default("month"),
});

type Env = { Variables: AuthVariables };

const jsonBody = bodyLimit({
  maxSize: 256 * 1024,
  onError: (c) =>
    c.json(
      { error: "too_large", message: "That track is too long to save." },
      413,
    ),
});

const dublinDay = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Dublin",
});

const newSession = (
  userId: string,
  input: Omit<SessionInput, "onMap">,
): NewSession => ({
  ...input,
  id: newId(),
  userId,
  at: markOf(input.lines),
  sketch: sketchOf(input.lines),
});

/** Whether the map covers the whole of it. */
const coastal = (lines: readonly SharedLine[]) =>
  lines.every((line) =>
    line.points.every(([lon, lat]) => onTheCoast(lon, lat)),
  );
const offTheMap = () => fail(400, "invalid", "The map doesn’t reach there.");

export function spotNear([lon, lat]: Position) {
  let best: { id: string; name: string } | null = null;
  let nearest = SPOT_KM;
  for (const [id, place] of PLACES) {
    const km = kmBetween({ lat, lon }, place);
    if (km < nearest) [best, nearest] = [{ id, name: place.name }, km];
  }
  return best;
}

/** The first day of a period, in Ireland, or null for all of them. */
const startOf = (period: Period, today: string) =>
  period === "month"
    ? `${today.slice(0, 7)}-01`
    : period === "year"
      ? `${today.slice(0, 4)}-01-01`
      : null;

export const isOnMapAt = (row: SessionRow, at: Date) =>
  row.mapFrom !== null && row.mapFrom.getTime() > at.getTime() - KEPT;

/** On the map it is everyone's; published, the members'; else its rider's and the team's. */
export const maySeeSession = (
  row: SessionRow,
  { userId, staff }: { userId: string | null; staff: boolean },
  at: Date,
) =>
  isOnMapAt(row, at) ||
  staff ||
  (userId !== null && (row.published || row.userId === userId));

export function createSessionsRouter({
  repo,
  people,
  limiter = createLimiter(undefined, SESSIONS_RATES),
  onWater = onWaterBy(basemapWater()),
  now = () => new Date(),
  friendsOf = async () => new Set(),
  onlineNow = async () => new Set(),
}: SessionsDeps) {
  const r = new Hono<Env>();
  r.use("*", blockSuspended(people.users));

  const since = () => new Date(now().getTime() - KEPT);
  const isStaff = async (userId: string | null) =>
    userId !== null && (await people.users.getUser(userId))?.role === "staff";

  const mapLimit = () => ({ since: since(), most: SHARED_AT_ONCE });
  const isOnMap = (row: SessionRow) => isOnMapAt(row, now());

  const saved = (row: SessionRow, staff: boolean): SavedSession => {
    const spot = spotNear(row.at);
    return {
      id: row.id,
      spotId: spot?.id ?? null,
      spotName: spot?.name ?? null,
      day: row.day,
      km: row.km,
      minutes: row.minutes,
      topKnots: row.topKnots,
      jibes: row.jibes,
      published: row.published,
      sketch: row.sketch,
      until: isOnMap(row)
        ? new Date(row.mapFrom!.getTime() + KEPT).toISOString()
        : null,
      ...(staff ? { flags: row.flags } : {}),
    };
  };
  const shared = (
    row: SessionRow,
    reader: { userId: string | null; staff: boolean },
  ): SharedSession => ({
    ...saved(row, reader.staff),
    until: new Date(row.mapFrom!.getTime() + KEPT).toISOString(),
    name: row.name,
    face: faceOf({ id: row.userId, displayName: row.name }),
    rider: row.known ? row.handle : null,
    at: row.at,
    mine: row.userId === reader.userId,
  });

  const gone = () => fail(404, "not_found", "That activity is not here.");
  const full = () =>
    fail(
      409,
      "too_many",
      `You already have ${SHARED_AT_ONCE} activities on the map. Take one off, or wait until one goes.`,
    );
  const checkWater = async (lines: readonly SharedLine[]) => {
    const wet = await onWater(lines);
    if (wet === null)
      fail(
        503,
        "unchecked",
        "We could not check that this was on the water. Try again in a moment.",
      );
    if (!wet)
      fail(
        400,
        "on_land",
        "Part of this track is on land, so only you can see it. If the watch was still recording on the way home, trim the activity in Garmin Connect and add it again.",
      );
  };

  const boardFor = async (
    by: Board,
    period: Period,
    userId: string,
    online: ReadonlySet<string> = new Set(),
  ): Promise<Leaderboard> => {
    const from = startOf(period, dublinDay.format(now()));
    const rows = await repo.board(by, from, BOARD_MAX, userId);
    const standings = rows.map(({ userId: id, ...row }) => ({
      ...row,
      face: faceOf({ id, displayName: row.name }),
      mine: id === userId,
      ...(online.has(id) && { online: true as const }),
    }));
    return {
      standings: standings.slice(0, BOARD_MAX),
      mine: standings.find((row) => row.mine) ?? null,
    };
  };
  /** First, second and third places, the longest period's first. */
  const trophiesOf = async (userId: string): Promise<Trophy[]> => {
    const asked = [...PERIODS]
      .reverse()
      .flatMap((period) => BOARDS.map((board) => ({ board, period })));
    const places = await Promise.all(
      asked.map(async ({ board, period }) => {
        const { mine } = await boardFor(board, period, userId);
        return { board, period, place: mine?.place ?? Infinity };
      }),
    );
    return places.filter(({ place }) => place <= 3);
  };

  const awardOf = ({ id, board, period, value }: AwardRow, own: boolean) =>
    ({ board, period, value, ...(own && { id }) }) satisfies Award;
  const awardsOf = async (userId: string, own: boolean) =>
    (await repo.awardsOf(userId))
      .sort(
        (a, b) =>
          laterFirst(a.period, b.period) ||
          BOARDS.indexOf(a.board) - BOARDS.indexOf(b.board),
      )
      .map((row) => awardOf(row, own));
  const riderOf = ({ userId, name }: AwardRow) => ({
    name,
    face: faceOf({ id: userId, displayName: name }),
  });

  /** The session, where the reader may see it: otherwise it is not there. */
  const seen = async (c: Context<Env>) => {
    const id = c.req.param("id") ?? "";
    const row = ID_PATTERN.test(id) ? await repo.get(id) : null;
    const { userId } = c.var;
    if (
      row &&
      maySeeSession(row, { userId, staff: await isStaff(userId) }, now())
    )
      return row;
    return gone();
  };

  r.get("/", async (c) => {
    const { userId } = c.var;
    const [rows, staff] = await Promise.all([
      repo.onMap(since(), SESSIONS_MAX),
      isStaff(userId),
    ]);
    const answer: SharedSessions = {
      sessions: rows.map((row) => shared(row, { userId, staff })),
    };
    return c.json(answer);
  });

  r.route(
    "/watches",
    createWatchesRouter({
      repo,
      people,
      limiter,
      now,
      async save(userId, recording) {
        const { success, data } = sessionSchema.safeParse({
          ...recording,
          published: false,
          onMap: false,
        });
        if (!success || !addsUp(data)) return false;
        limiter.take(userId, "save");
        const { onMap: _, ...input } = data;
        // One that is saved already, from its file, is in the list too.
        await repo.add(newSession(userId, input), null);
        return true;
      },
    }),
  );

  r.get("/mine", requireAuth, async (c) => {
    const userId = c.var.userId!;
    const { handle, displayName } = await ensureUser(people, userId);
    const [rows, trophies, awards] = await Promise.all([
      repo.of(userId),
      trophiesOf(userId),
      awardsOf(userId, true),
    ]);
    return c.json({
      handle,
      name: displayName,
      face: faceOf({ id: userId, displayName }),
      mine: true,
      sessions: rows.map((row) => saved(row, false)),
      trophies,
      awards,
    } satisfies RiderSessions);
  });

  r.get("/spots/:id", async (c) => {
    const place = PLACES.get(c.req.param("id"));
    if (!place) return fail(404, "not_found", "There is no such spot.");
    const { userId } = c.var;
    const [rows, staff, friends, online] = await Promise.all([
      repo.near([place.lon, place.lat], AT_SPOT_KM, since()),
      isStaff(userId),
      userId === null ? new Set<string>() : friendsOf(userId),
      userId === null ? new Set<string>() : onlineNow(),
    ]);
    const lately = dublinDay.format(
      now().getTime() - FRIENDS_FIRST_DAYS * 24 * HOUR,
    );
    const first = (row: SessionRow) =>
      Number(friends.has(row.userId) && row.day >= lately);
    // The sort keeps the order within each.
    const open = rows
      .filter((row) => maySeeSession(row, { userId, staff }, now()))
      .sort((a, b) => first(b) - first(a));
    return c.json({
      sessions: open.slice(0, AT_SPOT_MAX).map((row) => ({
        ...saved(row, staff),
        name: row.name,
        face: faceOf({ id: row.userId, displayName: row.name }),
        mine: row.userId === userId,
        ...(friends.has(row.userId) && { friend: true as const }),
        ...(online.has(row.userId) && { online: true as const }),
      })),
      more: rows.length - open.length,
    } satisfies SpotSessions);
  });

  r.get("/riders/:handle", requireAuth, async (c) => {
    const { userId } = c.var;
    const rider = await people.users.getUserByHandle(
      c.req.param("handle").toLowerCase(),
    );
    const [rows, staff] = await Promise.all([
      rider ? repo.of(rider.id) : [],
      isStaff(userId),
    ]);
    const published = rows.filter((row) => row.published);
    // Nothing published and nobody by that name are one answer.
    if (!rider || !published.length)
      fail(404, "not_found", "This rider has not published any activities.");
    return c.json({
      handle: rider!.handle,
      name: rider!.displayName,
      face: faceOf(rider!),
      mine: rider!.id === userId,
      sessions: published.map((row) => ({
        ...saved(row, staff),
        // Whether it is on the map is the map's to show.
        until: null,
      })),
      trophies: await trophiesOf(rider!.id),
      awards: await awardsOf(rider!.id, rider!.id === userId),
    } satisfies RiderSessions);
  });

  r.get("/leaderboards", requireAuth, async (c) => {
    const userId = c.var.userId!;
    const { period } = boardSchema.parse(c.req.query());
    const online = await onlineNow();
    const boards = await Promise.all(
      BOARDS.map(async (by) => [
        by,
        await boardFor(by, period, userId, online),
      ]),
    );
    return c.json(Object.fromEntries(boards) as Leaderboards);
  });

  r.get("/awards", requireAuth, async (c) => {
    const settled = (await repo.settled()).sort(laterFirst);
    const last = [
      settled.find(isYear),
      settled.find((period) => !isYear(period)),
    ].filter((period) => period !== undefined);
    const periods = await Promise.all(
      last.map(async (period) => ({
        period,
        winners: (await repo.winners(period))
          .sort((a, b) => BOARDS.indexOf(a.board) - BOARDS.indexOf(b.board))
          .map((row) => ({
            ...riderOf(row),
            board: row.board,
            value: row.value,
            handle: row.handle,
          })),
      })),
    );
    return c.json({
      periods: periods.filter(({ winners }) => winners.length > 0),
    } satisfies Winners);
  });

  r.get("/awards/fresh", requireAuth, async (c) => {
    const rows = await repo.awardsOf(c.var.userId!);
    const months = (await repo.settled()).filter((period) => !isYear(period));
    return c.json({
      awards: rows
        .filter(({ seen }) => !seen)
        .sort((a, b) => laterFirst(a.period, b.period))
        .map((row) => awardOf(row, true)),
      upTo: months.sort(laterFirst)[0] ?? null,
    } satisfies FreshAwards);
  });

  r.post("/awards/seen", requireAuth, async (c) => {
    await repo.seeAwards(c.var.userId!);
    return c.body(null, 204);
  });

  r.get("/awards/:id", async (c) => {
    const id = c.req.param("id");
    const row = ID_PATTERN.test(id) ? await repo.award(id) : null;
    if (!row) return fail(404, "not_found", "That award is not here.");
    const { board, period, value } = row;
    return c.json({
      id,
      board,
      period,
      value,
      ...riderOf(row),
    } satisfies SharedAward);
  });

  r.get("/:id/track", async (c) => {
    const row = await seen(c);
    const lines = (await repo.lines(row.id)) ?? gone();
    return c.json({ lines } satisfies SessionTrack);
  });

  r.post("/", requireAuth, jsonBody, async (c) => {
    const userId = c.var.userId!;
    const { onMap, ...input } = sessionSchema.parse(
      await c.req.json().catch(() => null),
    );
    if (input.day > dublinDay.format(now()))
      fail(400, "invalid", "That day has not come yet.");
    if (!addsUp(input)) fail(400, "invalid", "Those figures do not add up.");
    if (onMap && !coastal(input.lines)) offTheMap();
    limiter.take(userId, "save");
    if (onMap || input.published) await checkWater(input.lines);
    await ensureUser(people, userId);
    const row = await repo.add(
      newSession(userId, input),
      onMap ? mapLimit() : null,
    );
    if (row === "saved")
      return fail(409, "saved", "You have already saved this activity.");
    if (row === "full") return full();
    return c.json(saved(row, false), 201);
  });

  r.put("/:id", requireAuth, jsonBody, async (c) => {
    const userId = c.var.userId!;
    const row = await seen(c);
    if (row.userId !== userId)
      fail(403, "forbidden", "Only the rider can change it.");
    const change = changeSchema.parse(await c.req.json().catch(() => null));
    limiter.take(userId, "change");
    if (
      (change.onMap && !isOnMap(row)) ||
      (change.published && !row.published)
    ) {
      const lines = (await repo.lines(row.id)) ?? gone();
      if (change.onMap && !coastal(lines)) offTheMap();
      await checkWater(lines);
    }
    if (change.onMap !== undefined && change.onMap !== isOnMap(row)) {
      if (
        !(await repo.setOnMap(row.id, userId, change.onMap ? mapLimit() : null))
      )
        full();
    }
    if (change.published !== undefined)
      await repo.setPublished(row.id, change.published);
    return c.json(saved((await repo.get(row.id)) ?? gone(), false));
  });

  r.delete("/:id", requireAuth, async (c) => {
    const userId = c.var.userId!;
    const row = await seen(c);
    if (row.userId !== userId && !(await isStaff(userId)))
      fail(403, "forbidden", "Only the rider can delete it.");
    await repo.remove(row.id);
    // One the team takes down won nothing.
    if (row.userId !== userId)
      await repo.takeAwards(row.userId, periodsOf(row.day));
    return c.body(null, 204);
  });

  r.post("/:id/flag", requireAuth, async (c) => {
    const userId = c.var.userId!;
    const row = await seen(c);
    if (row.userId === userId)
      fail(400, "invalid", "You can delete your own activity.");
    limiter.take(userId, "flag");
    await ensureUser(people, userId);
    await repo.flag(row.id, userId);
    return c.body(null, 204);
  });

  return r;
}
