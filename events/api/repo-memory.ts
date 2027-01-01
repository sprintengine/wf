/** An EventsRepo on plain maps, with the SQLite one's semantics. */
import { membersOf, type MemoryUsersRepo } from "../../site/api/repo-memory.js";
import type { EventRow, EventsRepo, NewEvent, PhotoRow } from "./repo.js";

export function memoryEventsRepo(
  users: Pick<MemoryUsersRepo, "peek" | "isForgotten">,
): EventsRepo {
  const events = new Map<string, NewEvent>();
  const going = new Map<string, Set<string>>();
  const flags = new Map<string, Set<string>>();
  const photos = new Map<string, PhotoRow>();
  /** Forgets these photos, and says which pictures they were. */
  const dropPhotos = (gone: (p: PhotoRow) => boolean): string[] => {
    const those = [...photos.values()].filter(gone);
    for (const { id } of those) photos.delete(id);
    return those.map((p) => p.photoKey);
  };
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
    const ids = new Set(those.map((e) => e.id));
    return [
      ...those.flatMap((e) => e.photoKey ?? []),
      ...dropPhotos((p) => ids.has(p.eventId)),
    ];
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
    async authors(limit) {
      const handleOf = (e: NewEvent) => users.peek(e.authorId)!.handle;
      const latest = [...events.values()].sort(
        (a, b) =>
          b.day.localeCompare(a.day) || (handleOf(a) < handleOf(b) ? -1 : 1),
      );
      return membersOf(
        users,
        latest.map((e) => e.authorId),
        limit,
      );
    },
    async add(event) {
      check(event.authorId);
      events.set(event.id, { ...event });
      return row(event);
    },
    async remove(id) {
      return drop((e) => e.id === id);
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
    async goingAmong(userIds) {
      return [...going].flatMap(([eventId, who]) =>
        userIds.flatMap((userId) =>
          who.has(userId) ? { eventId, userId } : [],
        ),
      );
    },
    async photosOf(eventIds) {
      return [...photos.values()]
        .filter((p) => eventIds.includes(p.eventId))
        .sort((a, b) => +a.addedAt - +b.addedAt || (a.id < b.id ? -1 : 1))
        .map((p) => ({ ...p }));
    },
    async addPhotos(added) {
      const keys = new Set([...photos.values()].map((p) => p.photoKey));
      for (const p of added) {
        check(p.userId, p.eventId);
        if (keys.has(p.photoKey)) throw new Error(`Already on: ${p.photoKey}`);
        keys.add(p.photoKey);
      }
      for (const p of added) photos.set(p.id, { ...p });
    },
    async removePhoto(id) {
      photos.delete(id);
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
      return [
        ...drop((e) => e.authorId === userId),
        ...dropPhotos((p) => p.userId === userId),
      ];
    },
  };
}
