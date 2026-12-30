/**
 * The persistence seam for shared sessions: `repo-pg.ts` on Postgres,
 * `repo-memory.ts` on plain maps for tests and for running the API with no
 * database. What is taken down or out of time is deleted, not kept.
 */
import type { Position, SessionInput, SharedLine } from "../shared/types.js";

export interface NewSession extends SessionInput {
  id: string;
  userId: string;
  at: Position;
}

/** All of it but its line, which is read for one session at a time. */
export interface SessionRow extends Omit<NewSession, "lines"> {
  /** The rider's nickname as it is now. */
  name: string;
  createdAt: Date;
  flags: number;
}

export interface SessionsRepo {
  /** Those shared after `since`, newest first. */
  list(since: Date, limit: number): Promise<SessionRow[]>;
  /** Null when it is gone, or was shared before `since`. */
  get(id: string, since: Date): Promise<SessionRow | null>;
  lines(id: string, since: Date): Promise<SharedLine[] | null>;
  /**
   * The rider must already have a row in `users`. Null when they have `most`
   * shared since `since` already.
   */
  add(
    session: NewSession,
    since: Date,
    most: number,
  ): Promise<SessionRow | null>;
  /** Deletes it and its flags. */
  remove(id: string): Promise<void>;
  /** Deletes every session shared at or before `before`. */
  expire(before: Date): Promise<void>;
  /** A second flag from the same person changes nothing. */
  flag(id: string, userId: string): Promise<void>;
  /** Their account is being deleted: their sessions go, and their flags. */
  forget(userId: string): Promise<void>;
}
