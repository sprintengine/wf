/**
 * The persistence seam for riders' sessions: `repo-sqlite.ts` on the
 * site's database, `repo-memory.ts` on plain maps for tests. What is deleted is gone, not kept.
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

export interface RiderRow {
  userId: string;
  handle: string;
  name: string;
}

export interface StandingRow {
  place: number;
  userId: string;
  handle: string;
  name: string;
  value: number;
}

/** A watch, by the hash of the secret it was given: the secret is not kept. */
export interface NewWatch {
  id: string;
  secretHash: string;
  /** What its rider types on the site to link it, until `codeUntil`. */
  code: string;
  codeUntil: Date;
}

export interface WatchRow {
  id: string;
  /** Null until a rider has typed its code. */
  userId: string | null;
  linkedAt: Date | null;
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
  /**
   * Those published, or put on the map after `since`, with their mark within
   * `km` of a place: the latest day first.
   */
  near(at: Position, km: number, since: Date): Promise<SessionRow[]>;
  /** A rider's, the latest day first. */
  of(userId: string): Promise<SessionRow[]>;
  get(id: string): Promise<SessionRow | null>;
  /** Who has published any, the latest to ride first. */
  riders(limit: number): Promise<RiderRow[]>;
  /** Whether this rider has published any, and so has a profile. */
  known(userId: string): Promise<boolean>;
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
  /** Lets go of those nobody linked in time. */
  addWatch(watch: NewWatch, now: Date): Promise<void>;
  watch(secretHash: string): Promise<WatchRow | null>;
  /** Links the watch that shows this code, which then works no more. False when none does. */
  linkWatch(code: string, userId: string, now: Date): Promise<boolean>;
  /** A rider's linked ones, the oldest first. */
  watchesOf(userId: string): Promise<WatchRow[]>;
  unlinkWatch(id: string, userId: string): Promise<void>;
  /** Their account is being deleted: their sessions go, their flags and their watches. */
  forget(userId: string): Promise<void>;
}
