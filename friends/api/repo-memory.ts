/** A FriendsRepo on plain maps, with the SQLite one's semantics. */
import { membersOf, type MemoryUsersRepo } from "../../site/api/repo-memory.js";
import type { MemberRow } from "../../site/api/repo.js";
import type { FriendsRepo, StoredSettings } from "./repo.js";

export function memoryFriendsRepo(
  users: Pick<MemoryUsersRepo, "peek" | "isForgotten">,
): FriendsRepo {
  /** In the order they were added. */
  let friends: { from: string; to: string }[] = [];
  let ignored: { from: string; to: string }[] = [];
  const settings = new Map<string, StoredSettings>();
  const here = new Map<string, Date>();
  const has = (from: string, to: string) =>
    friends.some((f) => f.from === from && f.to === to);
  const people = (ids: string[]) => membersOf(users, ids, Infinity);
  const byName = (rows: MemberRow[]) =>
    rows.sort((a, b) =>
      a.name.toLowerCase() < b.name.toLowerCase() ||
      (a.name.toLowerCase() === b.name.toLowerCase() && a.handle < b.handle)
        ? -1
        : 1,
    );
  const addedBy = (userId: string) =>
    friends.filter((f) => f.from === userId).map((f) => f.to);

  return {
    async of(userId) {
      return byName(await people(addedBy(userId)));
    },
    async mutual(userId) {
      return byName(
        await people(addedBy(userId).filter((id) => has(id, userId))),
      );
    },
    async addedYou(userId) {
      return people(
        friends
          .filter(
            (f) =>
              f.to === userId &&
              !has(userId, f.from) &&
              !ignored.some((i) => i.from === userId && i.to === f.from),
          )
          .map((f) => f.from)
          .reverse(),
      );
    },
    async has(userId, friendId) {
      return has(userId, friendId);
    },
    async add(userId, friendId) {
      for (const id of [userId, friendId])
        if (!users.peek(id)) throw new Error(`No user ${id}`);
      if (userId === friendId) throw new Error("Nobody is their own friend");
      if (!has(userId, friendId)) friends.push({ from: userId, to: friendId });
      ignored = ignored.filter((i) => i.from !== userId || i.to !== friendId);
    },
    async remove(userId, friendId) {
      friends = friends.filter((f) => f.from !== userId || f.to !== friendId);
    },
    async ignore(userId, ignoredId) {
      ignored.push({ from: userId, to: ignoredId });
    },
    async settings(userId, code) {
      if (!settings.has(userId))
        settings.set(userId, { code, byEmail: true, showOnline: true });
      return { ...settings.get(userId)! };
    },
    async change(userId, to) {
      const was = settings.get(userId);
      if (was) settings.set(userId, { ...was, ...to });
    },
    async seen(userId, at, since) {
      if (!users.peek(userId)) throw new Error(`No user ${userId}`);
      here.set(userId, at);
      for (const [id, last] of here) if (last < since) here.delete(id);
    },
    async online(since) {
      return new Set(
        [...here]
          .filter(
            ([id, at]) => at >= since && (settings.get(id)?.showOnline ?? true),
          )
          .map(([id]) => id),
      );
    },
    async byEmail(userId) {
      return settings.get(userId)?.byEmail ?? true;
    },
    async owner(code) {
      return [...settings].find(([, s]) => s.code === code)?.[0] ?? null;
    },
    async forget(userId) {
      const others = (f: { from: string; to: string }) =>
        f.from !== userId && f.to !== userId;
      friends = friends.filter(others);
      ignored = ignored.filter(others);
      settings.delete(userId);
      here.delete(userId);
    },
  };
}
