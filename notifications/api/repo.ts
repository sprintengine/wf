/**
 * The persistence seam for favourites and notifications: `repo-sqlite.ts` on
 * the site's database, `repo-memory.ts` on plain maps for tests. A person has
 * to have a row in `users` before anything here names them.
 */
import type { CommentKind } from "../../comments/shared/types.js";
import type {
  NotificationKind,
  NotificationTopics,
  PushTarget,
} from "../shared/types.js";

export interface NotificationRow {
  id: string;
  userId: string;
  kind: NotificationKind;
  on: { kind: CommentKind; id: string };
  createdAt: Date;
  unread: boolean;
  /** Its comments, the latest first; none of an event. */
  comments: { id: string; authorId: string }[];
}

export interface NewNotification {
  id: string;
  userId: string;
  kind: NotificationKind;
  on: { kind: CommentKind; id: string };
  at: Date;
  comment?: { id: string; authorId: string };
  /** When it may be sent to a phone. Left out, it never is. */
  pushAfter?: Date;
}

export interface NotificationsRepo {
  /** The latest starred first. */
  favourites(userId: string): Promise<string[]>;
  setFavourites(userId: string, spotIds: readonly string[]): Promise<void>;
  /** Everybody with this spot as a favourite who wants to hear of `topic`. */
  followers(spotId: string, topic: keyof NotificationTopics): Promise<string[]>;

  topics(userId: string): Promise<NotificationTopics>;
  setTopics(userId: string, topics: NotificationTopics): Promise<void>;

  /** Comments at one spot join the row that is there, until it is read. */
  add(notification: NewNotification): Promise<void>;
  /** The latest first. */
  list(userId: string, limit: number): Promise<NotificationRow[]>;
  unread(userId: string): Promise<number>;
  /** Everything, or only these. */
  markRead(userId: string, at: Date, ids?: readonly string[]): Promise<void>;
  remove(ids: readonly string[]): Promise<void>;
  /** A comment was deleted: what was only of it goes too. */
  forgetComment(commentId: string): Promise<void>;
  /** What was said about it was taken down. */
  forgetSubject(on: { kind: CommentKind; id: string }): Promise<void>;
  expire(before: Date): Promise<void>;

  /** Those that may be sent by now and have not been read, each given once. */
  takeDue(at: Date): Promise<NotificationRow[]>;
  targets(userId: string): Promise<PushTarget[]>;
  /** A browser is whoever's signed in to it last. */
  addTarget(userId: string, target: PushTarget): Promise<void>;
  removeTarget(endpoint: string): Promise<void>;
  /** Whose this browser is. */
  targetOwner(endpoint: string): Promise<string | null>;
  /** The site's key, which is `made` the first time. */
  pushKey(made: string): Promise<string>;

  /** Their account is being deleted. */
  forget(userId: string): Promise<void>;
}

export const ALL_TOPICS: NotificationTopics = {
  replies: true,
  events: true,
  comments: true,
};
