/**
 * The persistence seam for events: `repo-pg.ts` on Postgres, `repo-memory.ts`
 * on plain maps for tests and for running the API with no database. What is
 * taken down is deleted, not kept.
 */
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

export interface EventsRepo {
  /** Those on the days from `from` to `to`, both of them included, soonest first. */
  list(query: { from: string; to: string; limit: number }): Promise<EventRow[]>;
  get(id: string): Promise<EventRow | null>;
  /** The author must already have a row in `users`. */
  add(event: NewEvent): Promise<EventRow>;
  /** Deletes it, who was going and its flags. */
  remove(id: string): Promise<void>;
  /** Deletes every event on a day before `day`, and says which photos went with them. */
  expire(day: string): Promise<string[]>;

  /** Said twice, it is said once. */
  setGoing(id: string, userId: string, going: boolean): Promise<void>;
  /** Every event this person is going to. */
  goingTo(userId: string): Promise<Set<string>>;

  /** A second flag from the same person changes nothing. */
  flag(id: string, userId: string): Promise<void>;
  clearFlags(id: string): Promise<void>;

  /**
   * Their account is being deleted: their events go, and so do their own
   * places at others' and their flags. Answers which photos went.
   */
  forget(userId: string): Promise<string[]>;
}
