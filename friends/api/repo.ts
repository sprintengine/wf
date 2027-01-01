/**
 * The persistence seam for friends: `repo-sqlite.ts` on the site's database,
 * `repo-memory.ts` on plain maps for tests. A person has to have a row in
 * `users` before anything here names them.
 */
import type { MemberRow } from "../../site/api/repo.js";

export interface FriendSettings {
  code: string;
  byEmail: boolean;
}

export interface FriendsRepo {
  /** Those this person has added, by name. */
  of(userId: string): Promise<MemberRow[]>;
  /** Those of them who have added this person too. */
  mutual(userId: string): Promise<MemberRow[]>;
  /** Those who added this person and are neither added back nor ignored, the latest first. */
  addedYou(userId: string): Promise<MemberRow[]>;
  has(userId: string, friendId: string): Promise<boolean>;
  /** Twice is once. It undoes an `ignore`. */
  add(userId: string, friendId: string): Promise<void>;
  remove(userId: string, friendId: string): Promise<void>;
  ignore(userId: string, ignoredId: string): Promise<void>;
  /** Theirs, made with `code` the first time it is asked for. */
  settings(userId: string, code: string): Promise<FriendSettings>;
  /** The settings have to be there already. */
  setByEmail(userId: string, on: boolean): Promise<void>;
  /** False only for somebody who turned it off. */
  byEmail(userId: string): Promise<boolean>;
  /** Whose link this is. */
  owner(code: string): Promise<string | null>;
  /** Their account is being deleted. */
  forget(userId: string): Promise<void>;
}
