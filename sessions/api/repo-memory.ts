/** A SessionsRepo on plain maps, with the Postgres one's semantics. */
import type { MemoryUsersRepo } from "../../site/api/repo-memory.js";
import type { NewSession, SessionRow, SessionsRepo } from "./repo.js";

export function memorySessionsRepo(
  users: Pick<MemoryUsersRepo, "peek">,
  now: () => Date = () => new Date(),
): SessionsRepo {
  type Kept = NewSession & { createdAt: Date };
  // A map keeps the order things were added in, which is the order of their times.
  const sessions = new Map<string, Kept>();
  const flags = new Map<string, Set<string>>();
  const row = ({ lines: _lines, ...s }: Kept): SessionRow => ({
    ...s,
    name: users.peek(s.userId)!.displayName,
    flags: flags.get(s.id)?.size ?? 0,
  });
  const since = (at: Date) =>
    [...sessions.values()].filter((s) => s.createdAt > at).reverse();
  const remove = (id: string) => {
    sessions.delete(id);
    flags.delete(id);
  };

  return {
    async list(at, limit) {
      return since(at).slice(0, limit).map(row);
    },
    async get(id, at) {
      const s = sessions.get(id);
      return s && s.createdAt > at ? row(s) : null;
    },
    async lines(id, at) {
      const s = sessions.get(id);
      return s && s.createdAt > at ? s.lines : null;
    },
    async add(session, at, most) {
      if (!users.peek(session.userId))
        throw new Error(`No user ${session.userId}`);
      const theirs = since(at).filter((s) => s.userId === session.userId);
      if (theirs.length >= most) return null;
      const kept = { ...session, createdAt: now() };
      sessions.set(kept.id, kept);
      return row(kept);
    },
    async remove(id) {
      remove(id);
    },
    async expire(before) {
      for (const s of [...sessions.values()])
        if (s.createdAt <= before) remove(s.id);
    },
    async flag(id, userId) {
      if (sessions.has(id))
        flags.set(id, (flags.get(id) ?? new Set()).add(userId));
    },
    async forget(userId) {
      for (const s of [...sessions.values()])
        if (s.userId === userId) remove(s.id);
      for (const by of flags.values()) by.delete(userId);
    },
  };
}
