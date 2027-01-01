/**
 * What a comment can name with an @: the list to pick from, and what each name
 * in a comment is to whoever reads it. Nothing is shown of a thing its reader
 * could not see on its own page: they are told that something was named, and
 * no more.
 */
import { PLACES, placeName } from "../../alerts/api/forecast.js";
import type { EventsRepo } from "../../events/api/repo.js";
import { AHEAD_DAYS, KEPT_DAYS } from "../../events/shared/types.js";
import { eventDay } from "../../events/shared/words.js";
import {
  riderActivityHref,
  riderHref,
  sharedSessionHref,
} from "../../force5/src/siteNav.js";
import type { LostFoundRepo } from "../../lostfound/api/repo.js";
import { reportTitle } from "../../lostfound/shared/types.js";
import type { Repo as MarketRepo } from "../../market/api/src/repo.js";
import type { SessionsRepo } from "../../sessions/api/repo.js";
import { isOnMapAt, spotNear } from "../../sessions/api/router.js";
import { sessionName } from "../../sessions/shared/words.js";
import { activeMembers } from "../../site/api/active.js";
import type { MemberRow } from "../../site/api/repo.js";
import type { People } from "../../site/api/users.js";
import { faceOf } from "../../site/shared/face.js";
import { markOf, marksIn, type Mark } from "../shared/marks.js";
import type {
  Comment,
  CommentKind,
  Mention,
  Mentionable,
  MentionKind,
} from "../shared/types.js";
import type { CommentsRepo } from "./repo.js";
import type { FindSubject, Reader, Subject } from "./router.js";

/** A thing as one reader sees it. A null page is one they can't open. */
type Named = Omit<Subject, "href"> & { href: string | null };
/** Null where there is no such thing, or none this reader can see. */
export type Resolve = (kind: MentionKind, id: string) => Promise<Named | null>;

export interface Mentions {
  /** What this person can pick from. The browser keeps it (shared/web/mentionList.ts). */
  list(userId: string): Promise<Mentionable[]>;
  /** For one reader, asking for each thing once. */
  resolver(reader: Reader): Resolve;
  /** A body as it is stored, or null when it names something its writer can't. */
  keep(
    body: string,
    writer: string,
    resolve: Resolve,
    authorOf: (commentId: string) => Promise<string | null>,
  ): Promise<string | null>;
  /** A stored body in words. */
  read(
    body: string,
    resolve: Resolve,
  ): Promise<Pick<Comment, "body" | "mentions">>;
}

const DAY = 24 * 3600 * 1000;
/** The most of each kind the list has. */
const MOST = { activities: 200, events: 100, own: 50 };

/** What stands where a thing's name can't. */
const UNSEEN: Record<MentionKind, string> = {
  spots: "a spot",
  events: "an event that’s gone",
  activities: "an activity you can’t open",
  "lost-found": "a report that’s gone",
  listings: "a listing that’s gone",
  riders: "a rider",
};

const dublinDay = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Dublin",
});

export function mentionsOf({
  people,
  comments,
  subjects,
  events,
  sessions,
  lostFound,
  listings,
  friendsOf = async () => [],
  now,
}: {
  people: People;
  comments: Pick<CommentsRepo, "writers">;
  subjects: Record<CommentKind, FindSubject>;
  events?: EventsRepo;
  sessions?: { repo: SessionsRepo; now: () => Date };
  lostFound?: LostFoundRepo;
  listings?: Pick<MarketRepo, "listBySeller" | "listSaved">;
  /** Those this person has added. Left out, nobody has any. */
  friendsOf?: (userId: string) => Promise<MemberRow[]>;
  now: () => Date;
}): Mentions {
  const activity = async (
    id: string,
    { userId }: Reader,
  ): Promise<Named | null> => {
    const row = await sessions?.repo.get(id);
    if (!row) return null;
    const name = sessionName({
      spotName: spotNear(row.at)?.name ?? null,
      day: row.day,
    });
    if (isOnMapAt(row, sessions!.now()))
      return { name, href: sharedSessionHref(id) };
    if (row.published)
      return {
        // Its page asks them to sign in, and then opens it.
        name: userId === null ? "an activity for members" : name,
        href: riderActivityHref(row.handle, id),
      };
    return row.userId === userId
      ? { name, href: riderActivityHref(null, id) }
      : null;
  };

  /** Whose page opens for this reader (friends/api/router.ts), by their ids. */
  const pagesFor = async ({ userId }: Reader): Promise<Set<string | null>> => {
    if (!sessions) return new Set();
    const open = await Promise.all([
      active(),
      userId === null ? [] : friendsOf(userId),
    ]);
    return new Set([userId, ...open.flat().map((row) => row.userId)]);
  };

  const rider = async (
    id: string,
    pages: () => Promise<Set<string | null>>,
  ): Promise<Named | null> => {
    const user = await people.users.getUser(id);
    if (!user) return null;
    const hasPage =
      !(await people.users.isForgotten(id)) && (await pages()).has(id);
    return {
      name: user.displayName,
      href: hasPage ? riderHref(user.handle) : null,
    };
  };

  const find = async (
    kind: Exclude<MentionKind, "riders">,
    id: string,
    reader: Reader,
  ) => {
    if (kind === "activities") return activity(id, reader);
    const subject = await subjects[kind](id, reader);
    // The thing, and not the comments on it.
    return subject && { ...subject, href: subject.href.replace(/#.*$/, "") };
  };

  const activitiesOf = async (userId: string): Promise<Mentionable[]> =>
    ((await sessions?.repo.of(userId)) ?? [])
      .slice(0, MOST.activities)
      .map((row) => ({
        kind: "activities",
        id: row.id,
        name: sessionName({
          spotName: spotNear(row.at)?.name ?? null,
          day: row.day,
        }),
        detail: `${row.km.toFixed(1)} km`,
        ...(row.published ? {} : { hidden: true }),
      }));

  /** Their own and those they are going to, then what is coming up. */
  const eventsFor = async (userId: string): Promise<Mentionable[]> => {
    if (!events) return [];
    const at = now().getTime();
    const today = dublinDay.format(at);
    const [rows, going] = await Promise.all([
      events.list({
        from: dublinDay.format(at - KEPT_DAYS * DAY),
        to: dublinDay.format(at + AHEAD_DAYS * DAY),
        limit: 500,
      }),
      events.goingTo(userId),
    ]);
    const theirs = rows.filter((e) => e.authorId === userId || going.has(e.id));
    const others = rows.filter((e) => !theirs.includes(e) && e.day >= today);
    return [...theirs, ...others].slice(0, MOST.events).map((e) => ({
      kind: "events",
      id: e.id,
      name: e.title,
      detail: `${placeName(e.spotId)}, ${eventDay(e.day, today)}`,
    }));
  };

  const listingsOf = async (userId: string): Promise<Mentionable[]> => {
    if (!listings) return [];
    const [own, saved] = await Promise.all([
      listings.listBySeller(userId),
      listings.listSaved(userId),
    ]);
    const shown = [
      ...own.filter((l) => l.status === "active"),
      ...saved.filter((l) => l.status === "active"),
    ];
    return [...new Map(shown.map((l) => [l.id, l])).values()]
      .slice(0, MOST.own)
      .map((l) => ({ kind: "listings", id: l.id, name: l.title }));
  };

  const reportsOf = async (userId: string): Promise<Mentionable[]> =>
    ((await lostFound?.byAuthor(userId)) ?? [])
      .filter((row) => !row.settled)
      .slice(0, MOST.own)
      .map((row) => ({
        kind: "lost-found",
        id: row.id,
        name: reportTitle(row),
        detail: placeName(row.spotId),
      }));

  const active = () =>
    activeMembers({ sessions: sessions?.repo, comments, events });

  /** Their friends, whatever those have done here, then the active. */
  const ridersFor = async (userId: string): Promise<Mentionable[]> => {
    const [mine, others] = await Promise.all([friendsOf(userId), active()]);
    const added = new Set(mine.map((row) => row.userId));
    return [
      ...mine.map((row) => ({
        kind: "riders" as const,
        id: row.handle,
        name: row.name,
        detail: "Friend",
        friend: true as const,
        face: faceOf({ id: row.userId, displayName: row.name }),
      })),
      ...others
        .filter((row) => row.userId !== userId && !added.has(row.userId))
        .map((row) => ({
          kind: "riders" as const,
          id: row.handle,
          name: row.name,
        })),
    ];
  };

  return {
    async list(userId) {
      const found = await Promise.all([
        activitiesOf(userId),
        eventsFor(userId),
        listingsOf(userId),
        reportsOf(userId),
        ridersFor(userId),
      ]);
      const spots = [...PLACES.values()].map(({ id, name }) => ({
        kind: "spots" as const,
        id,
        name,
      }));
      return [...found.flat(), ...spots];
    },

    resolver(reader) {
      const asked = new Map<string, Promise<Named | null>>();
      let read: ReturnType<typeof pagesFor> | undefined;
      const pages = () => (read ??= pagesFor(reader));
      return (kind, id) => {
        const key = `${kind}:${id}`;
        if (!asked.has(key))
          asked.set(
            key,
            kind === "riders" ? rider(id, pages) : find(kind, id, reader),
          );
        return asked.get(key)!;
      };
    },

    async keep(body, writer, resolve, authorOf) {
      /** People are kept by their id, which is never sent out: a handle can change. */
      const stored = async ({ kind, id }: Mark): Promise<string | null> => {
        if (kind === "authors") {
          const author = await authorOf(id);
          return author && markOf({ kind: "riders", id: author });
        }
        if (kind === "riders") {
          const named = (row: MemberRow) => row.handle === id;
          const member =
            (await friendsOf(writer)).find(named) ??
            (await active()).find(named);
          return member ? markOf({ kind, id: member.userId }) : null;
        }
        return (await resolve(kind, id)) && markOf({ kind, id });
      };
      let out = "";
      let from = 0;
      for (const mark of marksIn(body)) {
        const kept = await stored(mark);
        if (!kept) return null;
        out += body.slice(from, mark.at) + kept;
        from = mark.at + markOf(mark).length;
      }
      return out + body.slice(from);
    },

    async read(body, resolve) {
      const mentions: Mention[] = [];
      let out = "";
      let from = 0;
      for (const mark of marksIn(body)) {
        // Never stored (`keep`).
        if (mark.kind === "authors") continue;
        const thing = await resolve(mark.kind, mark.id);
        const name = thing?.name ?? UNSEEN[mark.kind];
        out += body.slice(from, mark.at);
        mentions.push({
          kind: mark.kind,
          at: out.length,
          length: name.length,
          href: thing?.href ?? null,
        });
        out += name;
        from = mark.at + markOf(mark).length;
      }
      out += body.slice(from);
      return mentions.length ? { body: out, mentions } : { body: out };
    },
  };
}
