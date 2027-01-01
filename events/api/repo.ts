/**
 * The persistence seam for events: `repo-sqlite.ts` on the site's
 * database, `repo-memory.ts` on plain maps for tests. What is
 * taken down is deleted, not kept.
 */
import type { MemberRow } from "../../site/api/repo.js";
import type { EventInput } from "../shared/types.js";

export interface NewEvent extends EventInput {
  id: string;
  authorId: string;
}

export interface EventRow extends NewEvent {
  /** How many are going. */
  going: number;
  flags: number;
}

export interface PhotoRow {
  id: string;
  eventId: string;
  userId: string;
  photoKey: string;
  addedAt: Date;
}

export interface EventsRepo {
  /** Those on the days from `from` to `to`, both of them included, soonest first. */
  list(query: { from: string; to: string; limit: number }): Promise<EventRow[]>;
  get(id: string): Promise<EventRow | null>;
  /** The members with an event of their own, whoever's is latest first. */
  authors(limit: number): Promise<MemberRow[]>;
  /** The author must already have a row in `users`. */
  add(event: NewEvent): Promise<EventRow>;
  /** Deletes it, who was going, its photos and its flags, and says which pictures went. */
  remove(id: string): Promise<string[]>;
  /** Deletes every event on a day before `day`, and says which pictures went with them. */
  expire(day: string): Promise<string[]>;

  /** Said twice, it is said once. */
  setGoing(id: string, userId: string, going: boolean): Promise<void>;
  /** Every event this person is going to. */
  goingTo(userId: string): Promise<Set<string>>;

  /** Which of these people are going to what. */
  goingAmong(
    userIds: readonly string[],
  ): Promise<{ eventId: string; userId: string }[]>;

  /** Every photo on these events, in the order they were added. */
  photosOf(eventIds: readonly string[]): Promise<PhotoRow[]>;
  /** All of them or none: a picture stands in one place alone. */
  addPhotos(photos: readonly PhotoRow[]): Promise<void>;
  removePhoto(id: string): Promise<void>;

  /** A second flag from the same person changes nothing. */
  flag(id: string, userId: string): Promise<void>;
  clearFlags(id: string): Promise<void>;

  /**
   * Their account is being deleted: their events go, and so do their own
   * places at others', their photos there and their flags. Answers which
   * pictures went, other people's photos on their events among them.
   */
  forget(userId: string): Promise<string[]>;
}
