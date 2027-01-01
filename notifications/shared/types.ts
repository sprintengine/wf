/** What the site tells a rider of, as the API sends it (../api/router.ts). */
import type { EventKind } from "../../events/shared/types.js";

export const NOTIFICATION_KINDS = [
  "reply",
  "mention",
  "event",
  "comments",
] as const;
export type NotificationKind = (typeof NOTIFICATION_KINDS)[number];

/** What somebody can turn off, each on until they do. */
export interface NotificationTopics {
  /** Somebody replied to a comment of theirs, or named them in one. */
  replies: boolean;
  /** An event was added at a favourite spot. */
  events: boolean;
  /** Somebody commented at a favourite spot. On the site only. */
  comments: boolean;
}
export const TOPICS = ["replies", "events", "comments"] as const;

export interface NotificationSettings extends NotificationTopics {
  /** What a browser asks its push service with. */
  pushKey: string;
}

export interface Notification {
  id: string;
  kind: NotificationKind;
  /** "Oisín replied to you at Inch" */
  title: string;
  /** What was said, or the event and when it is. */
  detail: string;
  /** Where it happened, on this site. */
  href: string;
  /** ISO. */
  at: string;
  unread: boolean;
  /** Who did it: the last of them, where there are several. */
  who?: { name: string; face: number; online?: true };
  /** Of an event, which names nobody. */
  eventKind?: EventKind;
}

export interface NotificationsList {
  items: Notification[];
  unread: number;
}

/** What is sent to a phone or a computer, and read by public/sw.js. */
export interface PushMessage {
  id: string;
  title: string;
  body: string;
  href: string;
}

/** A browser's own word for where its messages go (`PushSubscription.toJSON`). */
export interface PushTarget {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

/** The most that are listed. */
export const LIST_MAX = 50;
/** How long one is kept. */
export const KEPT_DAYS = 60;
export const FAVOURITES_MAX = 300;
