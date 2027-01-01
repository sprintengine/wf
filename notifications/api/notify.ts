/**
 * Who is told of what. The comments and the events say what has happened
 * (`commented`, `eventAdded`); it is kept for each rider it is for, worked out
 * in words as it is read, and sent to their phones and computers where it is of
 * theirs or at a favourite spot. What a reader could not see on its own page
 * they are not told of.
 */
import { placeName } from "../../alerts/api/forecast.js";
import { afterQuietHours } from "../../alerts/shared/time.js";
import type { Mentions } from "../../comments/api/mentions.js";
import type { CommentRow, CommentsRepo } from "../../comments/api/repo.js";
import type { FindSubject } from "../../comments/api/router.js";
import { markOf, marksIn } from "../../comments/shared/marks.js";
import type { CommentKind } from "../../comments/shared/types.js";
import type { EventRow, EventsRepo } from "../../events/api/repo.js";
import { eventDay } from "../../events/shared/words.js";
import { eventHref } from "../../force5/src/siteNav.js";
import { newId } from "../../market/api/src/ids.js";
import type { People } from "../../site/api/users.js";
import { faceOf } from "../../site/shared/face.js";
import {
  KEPT_DAYS,
  LIST_MAX,
  type Notification,
  type NotificationsList,
} from "../shared/types.js";
import { makePushKey, publicKeyOf, type PushSender } from "./push.js";
import type { NotificationRow, NotificationsRepo } from "./repo.js";

export interface Notifier {
  /** A comment as it is stored; `repliedTo` are the writers it answers. */
  commented(row: CommentRow, repliedTo: ReadonlySet<string>): Promise<void>;
  commentGone(id: string): Promise<void>;
  eventAdded(event: EventRow): Promise<void>;
  eventGone(id: string): Promise<void>;
  list(userId: string): Promise<NotificationsList>;
  /** What a browser asks its push service with. */
  publicKey(): Promise<string>;
  /** Sends what is due, and drops what is old. Every fifteen minutes, and as things happen. */
  pass(): Promise<void>;
}

const DAY = 24 * 3600 * 1000;
/** As much of a comment as a phone shows. */
const EXCERPT = 140;

const dublinDay = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Dublin",
});

const excerpt = (words: string) => {
  const line = words.replace(/\s+/g, " ").trim();
  return line.length > EXCERPT
    ? `${line.slice(0, EXCERPT).replace(/\s+\S*$/, "")}…`
    : line;
};

/** "Cathal", "Cathal and Niamh", "Cathal and 2 others". */
export const whoWords = (names: readonly string[]) =>
  names.length < 2
    ? names[0]
    : names.length === 2
      ? `${names[0]} and ${names[1]}`
      : `${names[0]} and ${names.length - 1} others`;

export function createNotifier({
  repo,
  people,
  comments,
  onlineNow = async () => new Set(),
  events,
  push,
  now,
}: {
  repo: NotificationsRepo;
  people: People;
  /** Left out, as the events are, where the section is switched off. */
  comments?: {
    repo: Pick<CommentsRepo, "get">;
    subjects: Record<CommentKind, FindSubject>;
    mentions: Pick<Mentions, "read" | "resolver">;
  };
  onlineNow?: () => Promise<ReadonlySet<string>>;
  events?: Pick<EventsRepo, "get">;
  /** Left out, nothing is sent to a phone. */
  push?: PushSender;
  now: () => Date;
}): Notifier {
  const jwk = async () => repo.pushKey(await makePushKey());

  const ofEvent = async (row: NotificationRow) => {
    const event = await events?.get(row.on.id);
    return event
      ? {
          title: `New event at ${placeName(event.spotId)}`,
          detail: `${event.title}, ${eventDay(event.day, dublinDay.format(now()))}, ${event.from}`,
          href: eventHref(event.id),
          eventKind: event.kind,
        }
      : null;
  };

  const ofComments = async (row: NotificationRow) => {
    if (!comments) return null;
    const reader = { userId: row.userId, staff: false };
    const [latest, subject] = await Promise.all([
      comments.repo.get(row.comments[0]?.id ?? ""),
      comments.subjects[row.on.kind](row.on.id, reader),
    ]);
    if (!latest || !subject) return null;
    const writers = [...new Set(row.comments.map((c) => c.authorId))];
    const names = await Promise.all(
      writers.map(
        async (id) =>
          (await people.users.getUser(id))?.displayName ?? "A rider",
      ),
    );
    const did = {
      reply: "replied to you",
      mention: "mentioned you",
      comments: "commented",
      event: "",
    }[row.kind];
    // The reader knows their own name: a reply starts with what it says.
    const own = markOf({ kind: "riders", id: row.userId });
    const words = latest.body.trim();
    const { body } = await comments.mentions.read(
      words.startsWith(own) && words.length > own.length
        ? words.slice(own.length)
        : words,
      comments.mentions.resolver(reader),
    );
    return {
      title: `${whoWords(names)} ${did} ${row.on.kind === "spots" ? "at" : "on"} ${subject.name}`,
      detail: excerpt(body),
      href: subject.href,
      who: {
        name: latest.authorName,
        face: faceOf({ id: latest.authorId, displayName: latest.authorName }),
        ...((await onlineNow()).has(latest.authorId) && {
          online: true as const,
        }),
      },
    };
  };

  /** Null where what it is of is not there any more. */
  const inWords = async (
    row: NotificationRow,
  ): Promise<Notification | null> => {
    const words = await (row.kind === "event" ? ofEvent(row) : ofComments(row));
    return (
      words && {
        id: row.id,
        kind: row.kind,
        ...words,
        at: row.createdAt.toISOString(),
        unread: row.unread,
      }
    );
  };

  const send = async () => {
    for (const row of await repo.takeDue(now())) {
      const targets = push ? await repo.targets(row.userId) : [];
      const said = targets.length ? await inWords(row) : null;
      if (!said || (await people.users.isForgotten(row.userId))) continue;
      const key = await jwk();
      for (const target of targets)
        if (
          (await push!(key, target, {
            id: said.id,
            title: said.title,
            body: said.detail,
            href: said.href,
          })) === "gone"
        )
          await repo.removeTarget(target.endpoint);
    }
  };
  /** Nobody who wrote something waits for the phones to be told of it. */
  const sendSoon = () =>
    void send().catch((error: unknown) =>
      console.error("notifications: could not be sent", error),
    );

  return {
    async commented(row, repliedTo) {
      const at = now();
      const comment = { id: row.id, authorId: row.authorId };
      const told = new Set([row.authorId]);
      const named = marksIn(row.body).filter((mark) => mark.kind === "riders");
      for (const { id: userId } of named) {
        if (told.has(userId)) continue;
        told.add(userId);
        if (
          !(await repo.topics(userId)).replies ||
          (await people.users.isForgotten(userId)) ||
          !(await comments?.subjects[row.on.kind](row.on.id, {
            userId,
            staff: false,
          }))
        )
          continue;
        await repo.add({
          id: newId(),
          userId,
          kind: repliedTo.has(userId) ? "reply" : "mention",
          on: row.on,
          at,
          comment,
          pushAfter: at,
        });
      }
      if (row.on.kind === "spots")
        for (const userId of await repo.followers(row.on.id, "comments"))
          if (!told.has(userId))
            await repo.add({
              id: newId(),
              userId,
              kind: "comments",
              on: row.on,
              at,
              comment,
            });
      sendSoon();
    },
    commentGone: (id) => repo.forgetComment(id),

    async eventAdded(event) {
      const at = now();
      for (const userId of await repo.followers(event.spotId, "events"))
        if (userId !== event.authorId)
          await repo.add({
            id: newId(),
            userId,
            kind: "event",
            on: { kind: "events", id: event.id },
            at,
            // An event can wait for the morning.
            pushAfter: new Date(afterQuietHours(at.getTime())),
          });
      sendSoon();
    },
    eventGone: (id) => repo.forgetSubject({ kind: "events", id }),

    async list(userId) {
      const rows = await repo.list(userId, LIST_MAX);
      const items = await Promise.all(rows.map(inWords));
      const gone = rows.filter((_, i) => !items[i]).map((row) => row.id);
      if (gone.length) await repo.remove(gone);
      return {
        items: items.filter((item) => item !== null),
        unread: await repo.unread(userId),
      };
    },
    publicKey: async () => publicKeyOf(await jwk()),
    async pass() {
      await repo.expire(new Date(now().getTime() - KEPT_DAYS * DAY));
      await send();
    },
  };
}
