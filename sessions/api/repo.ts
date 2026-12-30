/**
 * The persistence seam for riders' sessions: `repo-pg.ts` on Postgres,
 * `repo-memory.ts` on plain maps for tests and for running the API with no
 * database. What is deleted is gone, not kept.
 */
import type {
  Board,
  Position,
  SessionInput,
  SharedLine,
} from "../shared/types.js";

export interface NewSession extends Omit<SessionInput, "onMap"> {
  id: string;
  userId: string;
  at: Position;
  sketch: string;
}

/** All of it but its line, which is read for one session at a time. */
export interface SessionRow extends Omit<NewSession, "lines"> {
  /** The rider's nickname and handle as they are now. */
  name: string;
  handle: string;
  /** Whether the rider has published any, and so has a profile. */
  known: boolean;
  /** When it was last put on the map, or null when it is not on it. */
  mapFrom: Date | null;
  flags: number;
}

export interface StandingRow {
  place: number;
  userId: string;
  handle: string;
  name: string;
  value: number;
}

/** Most on the map at once, of those put there after `since`. */
export interface MapLimit {
  since: Date;
  most: number;
}

/**
 * One ride can come twice, from a file and from the watch, which do not agree
 * to the metre: the same day, within this many minutes and this share of the
 * distance, is the same ride.
 */
export const SAME_MINUTES = 2;
export const SAME_KM = 0.03;

export interface SessionsRepo {
  /** Those put on the map after `since`, newest first. */
  onMap(since: Date, limit: number): Promise<SessionRow[]>;
  /** A rider's, the latest day first. */
  of(userId: string): Promise<SessionRow[]>;
  get(id: string): Promise<SessionRow | null>;
  lines(id: string): Promise<SharedLine[] | null>;
  /**
   * The rider must already have a row in `users`. "saved" when they have the
   * same one already (`isSame`); "full" when it was to go on the map and the rider
   * has as many there as they can.
   */
  add(
    session: NewSession,
    map: MapLimit | null,
  ): Promise<SessionRow | "saved" | "full">;
  /** On the map from now, with a limit, or off it with null. False when full. */
  setOnMap(id: string, userId: string, map: MapLimit | null): Promise<boolean>;
  /** Deletes it and its flags. */
  remove(id: string): Promise<void>;
  /** A second flag from the same person changes nothing. */
  flag(id: string, userId: string): Promise<void>;
  setPublished(id: string, published: boolean): Promise<void>;
  /** The best of what is published from a day on, and `reader` wherever they are. */
  board(
    board: Board,
    from: string | null,
    limit: number,
    reader: string,
  ): Promise<StandingRow[]>;
  /** Their account is being deleted: their sessions go, and their flags. */
  forget(userId: string): Promise<void>;
}
