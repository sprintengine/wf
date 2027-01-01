/**
 * Events on the map, mounted at /api/events by market/api's createApp, which
 * gives the subtree its CORS, optionalAuth and errors. Reading is
 * public; everything else needs a session.
 *
 *   GET    /                  the events on some days (?from, ?to: YYYY-MM-DD)
 *   GET    /:id               one of them, as its own link asks
 *   POST   /uploads           a slot for an event's picture, or a photo
 *   POST   /                  put an event up
 *   DELETE /:id               its author, or the site's team
 *   PUT    /:id/going         "I'm going"
 *   DELETE /:id/going         not any more
 *   POST   /:id/photos        photos, from its author and whoever is going
 *   DELETE /:id/photos/:photo whoever added it, its author, or the site's team
 *   POST   /:id/flag          tell the site's team about it
 *   DELETE /:id/flags         the site's team: looked at, and it stays
 *
 * Nobody is named: neither who put an event up, who is going nor who added a photo, only the
 * brand or club its author gave and how many. The one exception is who is going, to a friend:
 * somebody they have added, who has added them.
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
import type { Notifier } from "../../notifications/api/notify.js";
import type { MemberRow } from "../../site/api/repo.js";
import { blockSuspended } from "../../site/api/router.js";
import { ensureUser, type People } from "../../site/api/users.js";
import {
  AHEAD_DAYS,
  BY_MAX,
  DETAILS_MAX,
  EVENT_KINDS,
  KEPT_DAYS,
  PHOTOS_EACH,
  PHOTOS_MAX,
  TITLE_MAX,
  type EventsList,
  type MapEvent,
} from "../shared/types.js";
import type { EventRow, EventsRepo, PhotoRow } from "./repo.js";

export type EventsAction = "event" | "going" | "upload" | "flag";

export interface EventsDeps {
  repo: EventsRepo;
  people: People;
  storage: Storage;
  limiter?: LimiterOf<EventsAction>;
  now?: () => Date;
  /** Those who have added this person and whom they have added. Left out, nobody has. */
  friendsOf?: (userId: string) => Promise<MemberRow[]>;
  /** Hears of each event: who is told of it (notifications/api/notify.ts). */
  tell?: Pick<Notifier, "eventAdded" | "eventGone">;
}

const DAY = 24 * 3600 * 1000;

export const EVENTS_RATES: Record<EventsAction, readonly Rate[]> = {
  event: [{ max: 10, perMs: DAY }],
  going: [{ max: 100, perMs: DAY }],
  upload: [{ max: 60, perMs: DAY }],
  flag: [{ max: 10, perMs: DAY }],
};

/** The pictures' own corner of the bucket. */
export const EVENTS_PREFIX = "events";
const LIST_MAX = 500;

/** "2026-06-10 14:05", in Ireland: compares as text with an event's day and time. */
const dublin = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Europe/Dublin",
  dateStyle: "short",
  timeStyle: "short",
});
const dayOf = (time: number) => dublin.format(time).slice(0, 10);

const day = z.iso.date("Pick a day");
const time = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Pick a time it starts and one it ends");
const text = (max: number) =>
  z.string().trim().max(max, `Keep it to ${max} characters or fewer`);

const eventSchema = z
  .object({
    kind: z.enum(EVENT_KINDS, "Choose what kind it is"),
    title: text(TITLE_MAX).min(1, "Give it a name"),
    spotId: z.string().refine((id) => PLACES.has(id), "Choose a spot"),
    day,
    from: time,
    to: time,
    by: text(BY_MAX)
      .nullable()
      .transform((by) => by || null),
    details: text(DETAILS_MAX),
    photoKey: z.string().nullable(),
  })
  .refine((e) => e.from < e.to, {
    path: ["to"],
    message: "It ends before it starts",
  });
const photosSchema = z.object({
  photoKeys: z
    .array(z.string())
    .min(1)
    .max(PHOTOS_EACH, `Add up to ${PHOTOS_EACH} at once`),
});
const daysSchema = z.object({ from: day, to: day });

type Env = { Variables: AuthVariables };

const jsonBody = bodyLimit({
  maxSize: 16 * 1024,
  onError: (c) =>
    c.json(
      { error: "too_large", message: "That is too much to send at once." },
      413,
    ),
});

export function createEventsRouter({
  repo,
  people,
  storage,
  limiter = createLimiter(undefined, EVENTS_RATES),
  now = () => new Date(),
  friendsOf = async () => [],
  tell,
}: EventsDeps) {
  const r = new Hono<Env>();
  r.use("*", blockSuspended(people.users));

  const isStaff = async (userId: string | null) =>
    userId !== null && (await people.users.getUser(userId))?.role === "staff";
  const readBody = (c: Context<Env>) => c.req.json().catch(() => null);
  const drop = (keys: (string | null)[]) =>
    Promise.allSettled(keys.flatMap((key) => (key ? storage.delete(key) : [])));

  /** The names of a reader's friends who are going, by event. */
  const friendsGoing = async (userId: string | null) => {
    const names = new Map<string, string[]>();
    if (userId === null) return names;
    const friends = await friendsOf(userId);
    const going = await repo.goingAmong(friends.map((f) => f.userId));
    // By friend, whose order is by name.
    for (const friend of friends)
      for (const { eventId, userId: who } of going)
        if (who === friend.userId)
          names.set(eventId, [...(names.get(eventId) ?? []), friend.name]);
    return names;
  };

  /** An event as one reader sees it. */
  const view = (
    { authorId, photoKey, flags, ...row }: EventRow,
    userId: string | null,
    going: ReadonlySet<string>,
    staff: boolean,
    photos: readonly PhotoRow[],
    friends?: readonly string[],
  ): MapEvent => ({
    ...row,
    spotName: placeName(row.spotId),
    photoUrl: photoKey ? storage.publicUrl(photoKey) : null,
    photos: photos
      .filter((p) => p.eventId === row.id)
      .map((p) => ({
        id: p.id,
        url: storage.publicUrl(p.photoKey),
        mine: p.userId === userId,
      })),
    iAmGoing: going.has(row.id),
    mine: authorId === userId,
    ...(friends?.length ? { friends: [...friends] } : {}),
    ...(staff ? { flags } : {}),
  });

  /** One event, whole, as the reader sees it. */
  const viewOne = async (row: EventRow, userId: string | null) => {
    const [staff, going, photos, friends] = await Promise.all([
      isStaff(userId),
      userId === null ? new Set<string>() : repo.goingTo(userId),
      repo.photosOf([row.id]),
      friendsGoing(userId),
    ]);
    return view(row, userId, going, staff, photos, friends.get(row.id));
  };

  const eventOf = async (c: Context<Env>): Promise<EventRow> => {
    const id = c.req.param("id") ?? "";
    const row = ID_PATTERN.test(id) ? await repo.get(id) : null;
    if (!row) fail(404, "not_found", "That event has been taken down.");
    return row;
  };

  r.get("/", async (c) => {
    const days = daysSchema.safeParse(c.req.query());
    if (!days.success)
      fail(400, "invalid", "`from` and `to` are days, YYYY-MM-DD.");
    const { userId } = c.var;
    const [rows, staff, going, friends] = await Promise.all([
      repo.list({ ...days.data, limit: LIST_MAX }),
      isStaff(userId),
      userId === null ? new Set<string>() : repo.goingTo(userId),
      friendsGoing(userId),
    ]);
    const photos = await repo.photosOf(rows.map((row) => row.id));
    const list: EventsList = {
      events: rows.map((row) =>
        view(row, userId, going, staff, photos, friends.get(row.id)),
      ),
    };
    c.header("Cache-Control", "private, no-store");
    return c.json(list);
  });

  r.get("/:id", async (c) => {
    const row = await eventOf(c);
    c.header("Cache-Control", "private, no-store");
    return c.json(await viewOne(row, c.var.userId));
  });

  r.post("/uploads", requireAuth, jsonBody, async (c) => {
    const { contentType, byteLength } = presignRequestSchema.parse(
      await readBody(c),
    );
    const userId = c.var.userId!;
    limiter.take(userId, "upload");
    const key = storage.keyFor(userId, contentType, EVENTS_PREFIX);
    return c.json(await storage.presign(key, contentType, byteLength));
  });

  r.post("/", requireAuth, jsonBody, async (c) => {
    const userId = c.var.userId!;
    const input = eventSchema.parse(await readBody(c));
    const at = now().getTime();
    if (`${input.day} ${input.to}` <= dublin.format(at))
      fail(400, "invalid", "That time has already passed.");
    if (input.day > dayOf(at + AHEAD_DAYS * DAY))
      fail(400, "invalid", "Pick a day in the next six months.");
    if (
      input.photoKey !== null &&
      !keyBelongsTo(input.photoKey, EVENTS_PREFIX, userId)
    )
      fail(400, "invalid", "That picture did not upload. Add it again.");
    limiter.take(userId, "event");
    await ensureUser(people, userId);
    await drop(await repo.expire(dayOf(at - KEPT_DAYS * DAY)));
    const row = await repo.add({ ...input, id: newId(), authorId: userId });
    await tell?.eventAdded(row);
    return c.json(view(row, userId, new Set(), false, []), 201);
  });

  r.delete("/:id", requireAuth, async (c) => {
    const userId = c.var.userId!;
    const row = await eventOf(c);
    if (row.authorId !== userId && !(await isStaff(userId)))
      fail(403, "forbidden", "Only the person who added it can take it down.");
    await drop(await repo.remove(row.id));
    await tell?.eventGone(row.id);
    return c.body(null, 204);
  });

  r.put("/:id/going", requireAuth, async (c) => {
    const userId = c.var.userId!;
    const row = await eventOf(c);
    limiter.take(userId, "going");
    await ensureUser(people, userId);
    await repo.setGoing(row.id, userId, true);
    return c.body(null, 204);
  });

  r.delete("/:id/going", requireAuth, async (c) => {
    const row = await eventOf(c);
    await repo.setGoing(row.id, c.var.userId!, false);
    return c.body(null, 204);
  });

  r.post("/:id/photos", requireAuth, jsonBody, async (c) => {
    const userId = c.var.userId!;
    const row = await eventOf(c);
    const { photoKeys } = photosSchema.parse(await readBody(c));
    if (row.authorId !== userId && !(await repo.goingTo(userId)).has(row.id))
      fail(403, "forbidden", "Say you’re going first, then add your photos.");
    const there = await repo.photosOf([row.id]);
    const taken = new Set([row.photoKey, ...there.map((p) => p.photoKey)]);
    if (
      new Set(photoKeys).size !== photoKeys.length ||
      photoKeys.some(
        (key) => taken.has(key) || !keyBelongsTo(key, EVENTS_PREFIX, userId),
      )
    )
      fail(400, "invalid", "A photo did not upload. Add them again.");
    const theirs = there.filter((p) => p.userId === userId).length;
    if (theirs + photoKeys.length > PHOTOS_EACH)
      fail(400, "invalid", `You can add ${PHOTOS_EACH} photos to an event.`);
    if (there.length + photoKeys.length > PHOTOS_MAX)
      fail(400, "invalid", "This event has all the photos it can hold.");
    const addedAt = now();
    await repo.addPhotos(
      photoKeys.map((photoKey, i) => ({
        id: newId(),
        eventId: row.id,
        userId,
        photoKey,
        // A moment apart, so that they stay in the order they were chosen in.
        addedAt: new Date(addedAt.getTime() + i),
      })),
    );
    return c.json(await viewOne(row, userId), 201);
  });

  r.delete("/:id/photos/:photo", requireAuth, async (c) => {
    const userId = c.var.userId!;
    const row = await eventOf(c);
    const photo = (await repo.photosOf([row.id])).find(
      (p) => p.id === c.req.param("photo"),
    );
    if (!photo) fail(404, "not_found", "That photo has been removed.");
    if (
      photo.userId !== userId &&
      row.authorId !== userId &&
      !(await isStaff(userId))
    )
      fail(
        403,
        "forbidden",
        "Only whoever added it, or the event’s organiser, can remove it.",
      );
    await repo.removePhoto(photo.id);
    await drop([photo.photoKey]);
    return c.body(null, 204);
  });

  r.post("/:id/flag", requireAuth, async (c) => {
    const userId = c.var.userId!;
    const row = await eventOf(c);
    if (row.authorId === userId)
      fail(400, "invalid", "You can take down your own event.");
    limiter.take(userId, "flag");
    await ensureUser(people, userId);
    await repo.flag(row.id, userId);
    return c.body(null, 204);
  });

  r.delete("/:id/flags", requireAuth, async (c) => {
    const row = await eventOf(c);
    if (!(await isStaff(c.var.userId)))
      fail(403, "forbidden", "Only the site's team can do that.");
    await repo.clearFlags(row.id);
    return c.body(null, 204);
  });

  return r;
}
