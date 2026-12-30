/** An EventsRepo on plain maps, with the Postgres one's semantics. */
import type { MemoryUsersRepo } from "../../site/api/repo-memory.js";
import type { EventRow, EventsRepo, NewEvent } from "./repo.js";

export function memoryEventsRepo(
  users: Pick<MemoryUsersRepo, "peek">,
): EventsRepo {
  const events = new Map<string, NewEvent>();
  const going = new Map<string, Set<string>>();
  const flags = new Map<string, Set<string>>();
  const row = (e: NewEvent): EventRow => ({
    ...e,
    going: going.get(e.id)?.size ?? 0,
    flags: flags.get(e.id)?.size ?? 0,
  });
  const check = (userId: string, eventId?: string) => {
    if (!users.peek(userId)) throw new Error(`No user ${userId}`);
    if (eventId !== undefined && !events.has(eventId))
      throw new Error(`No event ${eventId}`);
  };
  const drop = (gone: (e: NewEvent) => boolean): string[] => {
    const those = [...events.values()].filter(gone);
    for (const { id } of those) {
      events.delete(id);
      going.delete(id);
      flags.delete(id);
    }
    return those.flatMap((e) => e.photoKey ?? []);
  };
  const order = (e: NewEvent) => `${e.day} ${e.from} ${e.id}`;

  return {
    async list({ from, to, limit }) {
      return [...events.values()]
        .filter((e) => e.day >= from && e.day <= to)
        .sort((a, b) => (order(a) < order(b) ? -1 : 1))
        .slice(0, limit)
        .map(row);
    },
    async get(id) {
      const e = events.get(id);
      return e ? row(e) : null;
    },
    async add(event) {
      check(event.authorId);
      events.set(event.id, { ...event });
      return row(event);
    },
    async remove(id) {
      drop((e) => e.id === id);
    },
    async expire(day) {
      return drop((e) => e.day < day);
    },
    async setGoing(id, userId, yes) {
      if (!yes) return void going.get(id)?.delete(userId);
      check(userId, id);
      going.set(id, (going.get(id) ?? new Set()).add(userId));
    },
    async goingTo(userId) {
      return new Set(
        [...going].flatMap(([id, who]) => (who.has(userId) ? [id] : [])),
      );
    },
    async flag(id, userId) {
      check(userId, id);
      flags.set(id, (flags.get(id) ?? new Set()).add(userId));
    },
    async clearFlags(id) {
      flags.delete(id);
    },
    async forget(userId) {
      for (const who of [...going.values(), ...flags.values()])
        who.delete(userId);
      return drop((e) => e.authorId === userId);
    },
  };
}
