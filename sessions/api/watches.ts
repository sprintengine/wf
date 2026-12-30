/**
 * The rides that riders' watches send, under /api/sessions/watches. A watch
 * has no way to sign in, so it asks for a code and a secret, shows the code,
 * and its rider types that on the site while signed in. From then on the
 * secret, in the Watch-Secret header, is the watch's way in. It can add rides
 * to its rider's list, and nothing else.
 *
 *   POST   /watches          a watch asks for a code and a secret
 *   GET    /watches/linked   a watch asks whether its code has been typed
 *   POST   /watches/rides    a watch sends a part of a ride (RidePart)
 *   GET    /watches          the reader's own watches
 *   POST   /watches/link     the reader types a code
 *   DELETE /watches/:id      the reader unlinks one
 *
 * A ride is saved private and off the map, as from a file. Its parts wait in
 * this process's memory and are never stored, because its two ends are still
 * on it. When they are lost, in a restart, the watch is asked for them again.
 */
import { createHash, randomBytes, randomInt } from "node:crypto";
import { Hono, type Context } from "hono";
import { bodyLimit } from "hono/body-limit";
import { z } from "zod";
import type { LimiterOf } from "../../community/api/limits.js";
import { requireAuth, type AuthVariables } from "../../market/api/src/auth.js";
import { fail } from "../../market/api/src/errors.js";
import { newId } from "../../market/api/src/ids.js";
import { isSuspended } from "../../site/api/router.js";
import { ensureUser, type People } from "../../site/api/users.js";
import {
  HIDES,
  newBlur,
  sessionInput,
  sharedLines,
  type Recording,
} from "../shared/cut.js";
import { sessionOf, type TrackPoint } from "../shared/track.js";
import type { LinkedWatch } from "../shared/types.js";
import { pointsOf, type RideAnswer, type WatchCode } from "../shared/watch.js";
import type { SessionsRepo } from "./repo.js";

export type WatchAction = "ask" | "link" | "send";

export interface WatchDeps {
  repo: SessionsRepo;
  people: People;
  limiter: LimiterOf<WatchAction>;
  now: () => Date;
  /** Puts it in the rider's list, or says why it can't be: never tries again. */
  save(userId: string, recording: Recording): Promise<boolean>;
}

const CODE_SECONDS = 15 * 60;
const CODE_LENGTH = 6;
/** No 0, 1, I, L, O or U: a code is read off a small screen. */
const CODE_LETTERS = "23456789ABCDEFGHJKMNPQRSTVWXYZ";
/** How long the parts of a ride wait for the rest of it. */
const WAIT_MS = 60 * 60 * 1000;
/** How many rides can be waiting at once, all riders' together. */
const WAITING_MAX = 500;
/** A day out at a point a second. */
const PARTS_MAX = 60;

const partSchema = z
  .object({
    ride: z.number().int().positive(),
    part: z.number().int().min(0),
    of: z.number().int().min(1).max(PARTS_MAX),
    stretches: z
      .array(
        z.tuple([
          z
            .number()
            .int()
            .min(0)
            .max(48 * 3600),
          z.number().int().min(-90e6).max(90e6),
          z.number().int().min(-180e6).max(180e6),
          z.string().max(8000),
        ]),
      )
      .max(2000),
  })
  .refine(({ part, of }) => part < of, "No such part");

type Env = { Variables: AuthVariables };

const hash = (secret: string) =>
  createHash("sha256").update(secret).digest("hex");

const newCode = () =>
  Array.from(
    { length: CODE_LENGTH },
    () => CODE_LETTERS[randomInt(CODE_LETTERS.length)],
  ).join("");

const irishDay = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Dublin",
});

export function createWatchesRouter({
  repo,
  people,
  limiter,
  now,
  save,
}: WatchDeps) {
  const r = new Hono<Env>();
  const small = bodyLimit({ maxSize: 32 * 1024 });
  const waiting = new Map<string, { until: number; parts: TrackPoint[][] }>();

  const watchOf = async (c: Context<Env>) => {
    const secret = c.req.header("Watch-Secret");
    const watch = secret ? await repo.watch(hash(secret)) : null;
    // One that was unlinked is not known any more, and asks for a new code.
    return (
      watch ?? fail(401, "unlinked", "This watch is not linked to an account.")
    );
  };

  /** The parts of a ride so far, with the oldest rides let go to make room. */
  const partsOf = (key: string, of: number) => {
    const at = now().getTime();
    for (const [name, ride] of waiting)
      if (ride.until <= at) waiting.delete(name);
    const known = waiting.get(key);
    const parts = known?.parts.length === of ? known.parts : Array(of);
    waiting.delete(key);
    while (waiting.size >= WAITING_MAX)
      waiting.delete(waiting.keys().next().value!);
    waiting.set(key, { until: at + WAIT_MS, parts });
    return parts as TrackPoint[][];
  };

  r.post("/", async (c) => {
    limiter.take("anyone", "ask");
    const secret = randomBytes(24).toString("base64url");
    const code = newCode();
    const at = now();
    await repo.addWatch(
      {
        id: newId(),
        secretHash: hash(secret),
        code,
        codeUntil: new Date(at.getTime() + CODE_SECONDS * 1000),
      },
      at,
    );
    return c.json({ code, secret, seconds: CODE_SECONDS } satisfies WatchCode);
  });

  r.get("/linked", async (c) =>
    c.json({ linked: (await watchOf(c)).userId !== null }),
  );

  r.post("/rides", small, async (c) => {
    const { id, userId } = await watchOf(c);
    if (!userId) return fail(401, "unlinked", "Type the watch’s code first.");
    const user = await people.users.getUser(userId);
    if (!user || isSuspended(user, now().getTime()))
      return fail(403, "suspended", "This account is suspended.");
    const part = partSchema.parse(await c.req.json().catch(() => null));
    if (part.ride * 1000 > now().getTime() + 24 * 3600 * 1000)
      fail(400, "invalid", "That day has not come yet.");
    limiter.take(id, "send");
    const points =
      pointsOf(part) ?? fail(400, "invalid", "Those are not points.");
    const key = `${id}:${part.ride}`;
    const parts = partsOf(key, part.of);
    parts[part.part] = points;
    const next = Array.from(parts).findIndex((p) => !p);
    if (next >= 0) return c.json({ next, saved: false } satisfies RideAnswer);
    const recording = recordingOf(parts.flat());
    const saved = recording !== null && (await save(userId, recording));
    waiting.delete(key);
    return c.json({ next: null, saved } satisfies RideAnswer);
  });

  r.get("/", requireAuth, async (c) => {
    const rows = await repo.watchesOf(c.var.userId!);
    return c.json(
      rows.map(({ id, linkedAt }): LinkedWatch => ({
        id,
        linked: irishDay.format(linkedAt!),
      })),
    );
  });

  r.post("/link", requireAuth, small, async (c) => {
    const userId = c.var.userId!;
    const { code } = z
      .object({ code: z.string().max(40) })
      .parse(await c.req.json().catch(() => null));
    limiter.take(userId, "link");
    await ensureUser(people, userId);
    const typed = code.toUpperCase().replace(/[^0-9A-Z]/g, "");
    if (!(await repo.linkWatch(typed, userId, now())))
      fail(
        404,
        "not_found",
        "No watch is showing that code. Check it, or ask your watch for a new one.",
      );
    return c.body(null, 204);
  });

  r.delete("/:id", requireAuth, async (c) => {
    await repo.unlinkWatch(c.req.param("id"), c.var.userId!);
    return c.body(null, 204);
  });

  return r;
}

/** What is kept of a ride, or null where nothing is left once its ends are cut off. */
export function recordingOf(points: readonly TrackPoint[]): Recording | null {
  const session = sessionOf(points);
  if (!session) return null;
  const lines = sharedLines(session, HIDES[0], newBlur());
  return lines.length ? sessionInput(session, lines) : null;
}
