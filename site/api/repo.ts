/**
 * The persistence seam for the `users` table. The marketplace and the
 * community both reach people through this interface; `repo-sqlite.ts`
 * implements it on the site's database and `repo-memory.ts` on a plain map for
 * tests.
 */
import type { User } from "../shared/types.js";
import type { UserInputParsed } from "../shared/validate.js";

/** What a first row is made of: everything else takes the table's default. */
export interface NewUser {
  id: string;
  handle: string;
  displayName: string;
  avatarUrl: string | null;
}

export { FORMER_MEMBER } from "../shared/face.js";

/** Thrown by updateUser when the handle asked for belongs to someone else. */
export class HandleTakenError extends Error {
  constructor(public handle: string) {
    super(`Handle ${handle} is taken`);
  }
}

export interface UsersRepo {
  getUser(id: string): Promise<User | null>;
  /** The owner of a handle, for a profile's URL. Handles are stored lowercase. A deleted account has none. */
  getUserByHandle(handle: string): Promise<User | null>;
  /**
   * Inserts the row, or returns null and changes nothing when either the id
   * or the handle is already there. The caller tells the two apart.
   */
  insertUser(row: NewUser): Promise<User | null>;
  /** Null when there is no such user. A handle left out is kept. */
  updateUser(id: string, input: UserInputParsed): Promise<User | null>;
  /** Null lifts the suspension. */
  setSuspendedUntil(id: string, until: Date | null): Promise<User | null>;
  /**
   * Empties the row of everything about the person and renames it, for good.
   * The row itself stays: threads and reviews point at it. Idempotent.
   */
  forgetUser(id: string): Promise<void>;
  isForgotten(id: string): Promise<boolean>;
  /** Who has an account, the latest to join first. */
  latestUsers(limit: number): Promise<Pick<User, "handle" | "displayName">[]>;
  /** Everyone with an account: the community's member count. */
  countUsers(): Promise<number>;
}
