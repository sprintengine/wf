/**
 * Lost and found, mounted at /api/lost-found by market/api's createApp, which
 * gives the subtree its CORS, optionalAuth and errors. The list is public;
 * everything else needs a session.
 *
 *   GET    /                  the open reports, newest first (?kind, ?spot, ?before=<id>)
 *   GET    /map              every open report at once, for the map (?since=<last day>)
 *   GET    /:id               one report
 *   GET    /mine              the reader's reports, the answers to them and their
 *                             likely matches, and the answers they gave to others
 *   POST   /uploads           a slot for a report's photo
 *   POST   /                  report something lost or found
 *   DELETE /:id               its author, or the site's team
 *   POST   /:id/answers       "that's mine", or "I found it"
 *   POST   /answers/:id/yes   its author, with the address to share
 *   POST   /answers/:id/no    its author
 *   POST   /:id/flag          tell the site's team about it
 *   DELETE /:id/flags         the site's team: looked at, and it stays
 *
 * Nobody is named. An address is sent to one person only, the other side of a
 * yes; and what an author keeps back goes to them, to whoever they said
 * yes to and to the site's team, and to anyone else is null.
 */
import { Hono, type Context } from "hono";
import { bodyLimit } from "hono/body-limit";
import { z } from "zod";
import { PLACES, placeName } from "../../alerts/api/forecast.js";
import {
  createLimiter,
  type LimiterOf,
  type Rate,
} from "../../community/api/limits.js";
import { requireAuth, type AuthVariables } from "../../market/api/src/auth.js";
import { fail } from "../../market/api/src/errors.js";
import { ID_PATTERN, newId } from "../../market/api/src/ids.js";
import { keyBelongsTo, type Storage } from "../../market/api/src/storage.js";
import { presignRequestSchema } from "../../market/shared/validate.js";
import { blockSuspended } from "../../site/api/router.js";
import { ensureUser, type People } from "../../site/api/users.js";
import { mayMatch, type Matchable } from "../shared/match.js";
import {
  DETAILS_MAX,
  EMAIL_MAX,
  ITEMS,
  KEPT_DAYS,
  KINDS,
  REPORTS_PAGE,
  type Answer,
  type Mine,
  type Report,
  type ReportsPage,
} from "../shared/types.js";
import type { AnswerRow, LostFoundRepo, ReportRow } from "./repo.js";

export type LostFoundAction = "report" | "answer" | "upload" | "flag";

export interface LostFoundDeps {
  repo: LostFoundRepo;
  people: People;
  storage: Storage;
  limiter?: LimiterOf<LostFoundAction>;
  now?: () => Date;
}

const DAY = 24 * 3600 * 1000;

export const LOST_FOUND_RATES: Record<LostFoundAction, readonly Rate[]> = {
  report: [{ max: 10, perMs: DAY }],
  answer: [{ max: 10, perMs: DAY }],
  upload: [{ max: 20, perMs: DAY }],
  flag: [{ max: 10, perMs: DAY }],
};

/** The photos' own corner of the bucket. */
export const LOST_FOUND_PREFIX = "lost-found";
/** How many of the other kind's reports are looked through for a match. */
const LOOKED_THROUGH = 500;
const MAP_MAX = 500;
const MATCHES_SHOWN = 5;

const dublinDay = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Dublin",
});

const day = z.iso.date("Pick a day");
const words = (empty: string) =>
  z
    .string()
    .trim()
    .min(1, empty)
    .max(DETAILS_MAX, `Keep it to ${DETAILS_MAX} characters or fewer`);
const email = z
  .string()
  .trim()
  .max(EMAIL_MAX, "That address is too long")
  .pipe(z.email("Enter a valid email address"));

const reportSchema = z
  .object({
    kind: z.enum(KINDS),
    item: z.enum(ITEMS, "Choose what it is"),
    spotId: z.string().refine((id) => PLACES.has(id), "Choose a spot"),
    from: day,
    to: day,
    hidden: z.boolean(),
    details: words("Describe it"),
    photoKey: z.string().nullable(),
  })
  .refine((r) => r.from <= r.to, {
    path: ["to"],
    message: "The last day is before the first",
  });
const answerSchema = z.object({ message: words("Describe it"), email });
const yesSchema = z.object({ email });

type Env = { Variables: AuthVariables };

const jsonBody = bodyLimit({
  maxSize: 16 * 1024,
  onError: (c) =>
    c.json(
      { error: "too_large", message: "That is too much to send at once." },
      413,
    ),
});

const matchable = (r: ReportRow): Matchable => ({
  kind: r.kind,
  item: r.item,
  from: r.from,
  // Zero, zero is near nothing: a spot that has left the catalogue.
  place: PLACES.get(r.spotId) ?? { lat: 0, lon: 0 },
});

/** Once it is settled it is between the two of them. */
export const maySeeReport = (
  row: ReportRow,
  { userId, staff }: { userId: string | null; staff: boolean },
  answered: boolean,
) => !row.settled || row.authorId === userId || staff || answered;

export function createLostFoundRouter({
  repo,
  people,
  storage,
  limiter = createLimiter(undefined, LOST_FOUND_RATES),
  now = () => new Date(),
}: LostFoundDeps) {
  const r = new Hono<Env>();
  r.use("*", blockSuspended(people.users));

  const isStaff = async (userId: string | null) =>
    userId !== null && (await people.users.getUser(userId))?.role === "staff";
  const readBody = (c: Context<Env>) => c.req.json().catch(() => null);
  const drop = (keys: (string | null)[]) =>
    Promise.allSettled(keys.flatMap((key) => (key ? storage.delete(key) : [])));

  /** A report as one reader may see it. */
  const view = (
    row: ReportRow,
    reader: { userId: string | null; staff: boolean },
    answers: ReadonlyMap<string, AnswerRow>,
  ): Report => {
    const mine = row.authorId === reader.userId;
    const answer = answers.get(row.id);
    const open = !row.hidden || mine || reader.staff || answer?.state === "yes";
    return {
      id: row.id,
      kind: row.kind,
      item: row.item,
      spotId: row.spotId,
      spotName: placeName(row.spotId),
      from: row.from,
      to: row.to,
      hidden: row.hidden,
      details: open ? row.details : null,
      photoUrl: open && row.photoKey ? storage.publicUrl(row.photoKey) : null,
      createdAt: row.createdAt.toISOString(),
      mine,
      answered: answer !== undefined,
      ...(reader.staff ? { flags: row.flags } : {}),
    };
  };
  const given = async (userId: string | null) =>
    new Map(
      (userId === null ? [] : await repo.answersBy(userId)).map((a) => [
        a.reportId,
        a,
      ]),
    );
  const answerView = (a: AnswerRow, theirs: string | null): Answer => ({
    id: a.id,
    message: a.message,
    state: a.state,
    createdAt: a.createdAt.toISOString(),
    email: a.state === "yes" ? theirs : null,
  });

  const reportOf = async (c: Context<Env>): Promise<ReportRow> => {
    const id = c.req.param("id") ?? "";
    const row = ID_PATTERN.test(id) ? await repo.get(id) : null;
    if (!row) fail(404, "not_found", "That report has been taken down.");
    return row;
  };

  r.get("/", async (c) => {
    const { kind, spot, before } = c.req.query();
    if (
      (kind !== undefined && kind !== "lost" && kind !== "found") ||
      (before !== undefined && !ID_PATTERN.test(before))
    )
      fail(400, "invalid", "That did not work. Reload the page and try again.");
    const { userId } = c.var;
    const [rows, staff, answers] = await Promise.all([
      repo.list({
        kind: kind ?? null,
        spotId: spot ?? null,
        since: null,
        before: before ?? null,
        // One more than is shown, which is how it knows there are more.
        limit: REPORTS_PAGE + 1,
      }),
      isStaff(userId),
      given(userId),
    ]);
    const page: ReportsPage = {
      reports: rows
        .slice(0, REPORTS_PAGE)
        .map((row) => view(row, { userId, staff }, answers)),
      more: rows.length > REPORTS_PAGE,
    };
    return c.json(page);
  });

  // The same for everyone, whoever is signed in.
  r.get("/map", async (c) => {
    const since = c.req.query("since") ?? null;
    if (since !== null && !day.safeParse(since).success)
      fail(400, "invalid", "`since` is a day, YYYY-MM-DD.");
    const rows = await repo.list({
      kind: null,
      spotId: null,
      since,
      before: null,
      limit: MAP_MAX,
    });
    const nobody = { userId: null, staff: false };
    return c.json({ reports: rows.map((row) => view(row, nobody, new Map())) });
  });

  r.get("/mine", requireAuth, async (c) => {
    const userId = c.var.userId!;
    // As any reader sees them, so a match never says what its author kept back.
    const reader = { userId, staff: false };
    const [own, answers] = await Promise.all([
      repo.byAuthor(userId),
      given(userId),
    ]);
    const open = own.filter((row) => !row.settled);
    const others = async (kind: "lost" | "found") =>
      open.some((row) => row.kind !== kind)
        ? repo.list({
            kind,
            spotId: null,
            since: null,
            before: null,
            limit: LOOKED_THROUGH,
          })
        : [];
    const [toMine, lost, found, answered] = await Promise.all([
      repo.answersTo(own.map((row) => row.id)),
      others("lost"),
      others("found"),
      Promise.all([...answers.keys()].map((id) => repo.get(id))),
    ]);
    const mine: Mine = {
      reports: own.map((row) => ({
        report: view(row, reader, answers),
        answers: toMine
          .filter((a) => a.reportId === row.id)
          .map((a) => answerView(a, a.email)),
        matches: row.settled
          ? []
          : (row.kind === "lost" ? found : lost)
              .filter(
                (other) =>
                  other.authorId !== userId &&
                  !answers.has(other.id) &&
                  mayMatch(matchable(row), matchable(other)),
              )
              .slice(0, MATCHES_SHOWN)
              .map((other) => view(other, reader, answers)),
      })),
      answers: answered.flatMap((row) => {
        const a = row && answers.get(row.id);
        return a
          ? {
              report: view(row, reader, answers),
              answer: answerView(a, a.replyEmail),
            }
          : [];
      }),
    };
    c.header("Cache-Control", "private, no-store");
    return c.json(mine);
  });

  r.get("/:id", async (c) => {
    const { userId } = c.var;
    const row = await reportOf(c);
    const [staff, answers] = await Promise.all([
      isStaff(userId),
      given(userId),
    ]);
    if (!maySeeReport(row, { userId, staff }, answers.has(row.id)))
      fail(404, "not_found", "That report has been taken down.");
    return c.json(view(row, { userId, staff }, answers));
  });

  r.post("/uploads", requireAuth, jsonBody, async (c) => {
    const { contentType, byteLength } = presignRequestSchema.parse(
      await readBody(c),
    );
    const userId = c.var.userId!;
    limiter.take(userId, "upload");
    const key = storage.keyFor(userId, contentType, LOST_FOUND_PREFIX);
    return c.json(await storage.presign(key, contentType, byteLength));
  });

  r.post("/", requireAuth, jsonBody, async (c) => {
    const userId = c.var.userId!;
    const input = reportSchema.parse(await readBody(c));
    const at = now();
    if (input.to > dublinDay.format(at))
      fail(400, "invalid", "That day has not come yet.");
    if (Date.parse(input.from) < at.getTime() - KEPT_DAYS * DAY)
      fail(400, "invalid", "Pick a day in the last six months.");
    if (
      input.photoKey !== null &&
      !keyBelongsTo(input.photoKey, LOST_FOUND_PREFIX, userId)
    )
      fail(400, "invalid", "That photo did not upload. Add it again.");
    limiter.take(userId, "report");
    await ensureUser(people, userId);
    await drop(await repo.expire(new Date(at.getTime() - KEPT_DAYS * DAY)));
    const row = await repo.add({
      ...input,
      id: newId(),
      authorId: userId,
      // A find is one day.
      from: input.kind === "found" ? input.to : input.from,
    });
    return c.json(view(row, { userId, staff: false }, new Map()), 201);
  });

  r.delete("/:id", requireAuth, async (c) => {
    const userId = c.var.userId!;
    const row = await reportOf(c);
    if (row.authorId !== userId && !(await isStaff(userId)))
      fail(403, "forbidden", "Only the person who made it can take it down.");
    await repo.remove(row.id);
    await drop([row.photoKey]);
    return c.body(null, 204);
  });

  r.post("/:id/answers", requireAuth, jsonBody, async (c) => {
    const userId = c.var.userId!;
    const row = await reportOf(c);
    const input = answerSchema.parse(await readBody(c));
    if (row.authorId === userId)
      fail(400, "invalid", "This is your own report.");
    if (row.settled) fail(409, "settled", "This has found its owner.");
    limiter.take(userId, "answer");
    await ensureUser(people, userId);
    const made = await repo.answer({
      ...input,
      id: newId(),
      reportId: row.id,
      authorId: userId,
    });
    if (!made) fail(409, "answered", "You have already answered this one.");
    return c.json(answerView(made, null), 201);
  });

  /** The answer named, for the author of the report it is to and nobody else. */
  const answerOf = async (c: Context<Env>): Promise<AnswerRow> => {
    const id = c.req.param("id") ?? "";
    const row = ID_PATTERN.test(id) ? await repo.getAnswer(id) : null;
    const report = row && (await repo.get(row.reportId));
    if (!row || report?.authorId !== c.var.userId)
      fail(404, "not_found", "That answer is no longer here.");
    return row;
  };
  const late = () => fail(409, "settled", "You have already answered this.");

  r.post("/answers/:id/yes", requireAuth, jsonBody, async (c) => {
    const row = await answerOf(c);
    const input = yesSchema.parse(await readBody(c));
    if (!(await repo.accept(row.id, input.email))) late();
    return c.body(null, 204);
  });

  r.post("/answers/:id/no", requireAuth, async (c) => {
    const row = await answerOf(c);
    if (!(await repo.decline(row.id))) late();
    return c.body(null, 204);
  });

  r.post("/:id/flag", requireAuth, async (c) => {
    const userId = c.var.userId!;
    const row = await reportOf(c);
    if (row.authorId === userId)
      fail(400, "invalid", "You can take down your own report.");
    limiter.take(userId, "flag");
    await ensureUser(people, userId);
    await repo.flag(row.id, userId);
    return c.body(null, 204);
  });

  r.delete("/:id/flags", requireAuth, async (c) => {
    const row = await reportOf(c);
    if (!(await isStaff(c.var.userId)))
      fail(403, "forbidden", "Only the site's team can do that.");
    await repo.clearFlags(row.id);
    return c.body(null, 204);
  });

  return r;
}
