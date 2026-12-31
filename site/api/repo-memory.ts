/**
 * An in-memory UsersRepo with the same semantics as the SQLite one. The
 * marketplace's memory repo reads people through `peek`, which stands in for
 * the join its SQLite twin does.
 */
import {
  FORMER_MEMBER,
  HandleTakenError,
  type MemberRow,
  type NewUser,
  type UsersRepo,
} from "./repo.js";
import { newId } from "../../market/api/src/ids.js";
import type { User } from "../shared/types.js";
import type { UserInputParsed } from "../shared/validate.js";

export interface MemoryUsersRepo extends UsersRepo {
  /** Synchronous read, for other in-memory repos only. */
  peek(id: string): User | undefined;
  /** Everyone whose role is staff, the same way: what `where role = 'staff'` answers on SQLite. */
  staff(): User[];
}

/** Who these are, each of them once and none who left, for other in-memory repos. */
export async function membersOf(
  users: Pick<MemoryUsersRepo, "peek" | "isForgotten">,
  ids: readonly string[],
  limit: number,
): Promise<MemberRow[]> {
  const found: MemberRow[] = [];
  for (const userId of new Set(ids)) {
    const user = users.peek(userId);
    if (user && !(await users.isForgotten(userId)))
      found.push({ userId, handle: user.handle, name: user.displayName });
  }
  return found.slice(0, limit);
}

/** What was sent, or what stands where nothing was. */
const kept = (sent: string | null | undefined, was: string | null) =>
  sent === undefined ? was : sent;

export function memoryUsersRepo(
  now: () => Date = () => new Date(),
): MemoryUsersRepo {
  const users = new Map<string, User>();
  const forgotten = new Set<string>();

  const handleOwner = (handle: string) =>
    [...users.values()].find((u) => u.handle === handle);

  return {
    peek: (id) => users.get(id),

    staff: () => [...users.values()].filter((u) => u.role === "staff"),

    async getUser(id) {
      return users.get(id) ?? null;
    },

    async getUserByHandle(handle) {
      const owner = handleOwner(handle);
      return owner && !forgotten.has(owner.id) ? owner : null;
    },

    async countUsers() {
      return users.size - forgotten.size;
    },

    async insertUser(row: NewUser) {
      if (users.has(row.id) || handleOwner(row.handle)) return null;
      const at = now().toISOString();
      const user: User = {
        id: row.id,
        handle: row.handle,
        displayName: row.displayName,
        avatarUrl: row.avatarUrl,
        county: null,
        bio: null,
        homeSpot: null,
        wings: null,
        board: null,
        foil: null,
        role: "member",
        suspendedUntil: null,
        contactEmail: null,
        autoFollow: true,
        createdAt: at,
        updatedAt: at,
      };
      users.set(row.id, user);
      return user;
    },

    async updateUser(id, input: UserInputParsed) {
      const existing = users.get(id);
      if (!existing) return null;
      if (input.handle) {
        const owner = handleOwner(input.handle);
        if (owner && owner.id !== id) throw new HandleTakenError(input.handle);
      }
      const user: User = {
        ...existing,
        displayName: input.displayName,
        handle: input.handle ?? existing.handle,
        county: input.county ?? null,
        contactEmail: input.contactEmail ?? null,
        bio: input.bio ?? null,
        autoFollow: input.autoFollow ?? existing.autoFollow,
        homeSpot: kept(input.homeSpot, existing.homeSpot),
        wings: kept(input.wings, existing.wings),
        board: kept(input.board, existing.board),
        foil: kept(input.foil, existing.foil),
        updatedAt: now().toISOString(),
      };
      users.set(id, user);
      return user;
    },

    async setSuspendedUntil(id, until) {
      const existing = users.get(id);
      if (!existing) return null;
      const user: User = {
        ...existing,
        suspendedUntil: until ? until.toISOString() : null,
        updatedAt: now().toISOString(),
      };
      users.set(id, user);
      return user;
    },

    async forgetUser(id) {
      const existing = users.get(id);
      if (!existing || forgotten.has(id)) return;
      forgotten.add(id);
      users.set(id, {
        ...existing,
        displayName: FORMER_MEMBER,
        handle: `gone-${newId()}`,
        avatarUrl: null,
        county: null,
        bio: null,
        homeSpot: null,
        wings: null,
        board: null,
        foil: null,
        contactEmail: null,
        role: "member",
        suspendedUntil: null,
        updatedAt: now().toISOString(),
      });
    },

    async isForgotten(id) {
      return forgotten.has(id);
    },
  };
}
