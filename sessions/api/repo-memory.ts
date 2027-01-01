/** A SessionsRepo on plain maps, with the SQLite one's semantics. */
import type { MemoryUsersRepo } from "../../site/api/repo-memory.js";
import { kmBetween } from "../../lostfound/shared/match.js";
import {
  SAME_KM,
  SAME_MINUTES,
  type AwardRow,
  type MapLimit,
  type NewSession,
  type NewWatch,
  type SessionRow,
  type SessionsRepo,
  type StandingRow,
  type WatchRow,
} from "./repo.js";

export function memorySessionsRepo(
  users: Pick<MemoryUsersRepo, "peek">,
  now: () => Date = () => new Date(),
): SessionsRepo {
  type Kept = NewSession & { mapFrom: Date | null; order: number };
  const sessions = new Map<string, Kept>();
  const flags = new Map<string, Set<string>>();
  const watches = new Map<string, NewWatch & WatchRow>();
  const periods = new Set<string>();
  const awards = new Map<string, Omit<AwardRow, "name" | "handle">>();
  const awardRows = (
    keep: (award: Omit<AwardRow, "name" | "handle">) => boolean,
  ) =>
    [...awards.values()].filter(keep).map((award): AwardRow => {
      const { displayName: name, handle } = users.peek(award.userId)!;
      return { ...award, name, handle };
    });
  const isKnown = (userId: string) =>
    all().some((s) => s.userId === userId && s.published);
  const watchRow = ({ id, userId, linkedAt }: WatchRow): WatchRow => ({
    id,
    userId,
    linkedAt,
  });
  let order = 0;
  const all = () => [...sessions.values()];
  const row = ({ lines: _lines, order: _order, ...s }: Kept): SessionRow => {
    const { displayName, handle } = users.peek(s.userId)!;
    return {
      ...s,
      name: displayName,
      handle,
      known: isKnown(s.userId),
      flags: flags.get(s.id)?.size ?? 0,
    };
  };
  const full = (userId: string, { since, most }: MapLimit) =>
    all().filter((s) => s.userId === userId && s.mapFrom && s.mapFrom > since)
      .length >= most;
  const remove = (id: string) => {
    sessions.delete(id);
    flags.delete(id);
  };

  return {
    async onMap(since, limit) {
      return all()
        .filter((s) => s.mapFrom && s.mapFrom > since)
        .sort((a, b) => +b.mapFrom! - +a.mapFrom! || (a.id < b.id ? 1 : -1))
        .slice(0, limit)
        .map(row);
    },
    async near([lon, lat], km, since) {
      return all()
        .filter(
          (s) =>
            (s.published || (s.mapFrom && s.mapFrom > since)) &&
            kmBetween({ lon, lat }, { lon: s.at[0], lat: s.at[1] }) <= km,
        )
        .sort((a, b) => b.day.localeCompare(a.day) || b.order - a.order)
        .map(row);
    },
    async of(userId) {
      return all()
        .filter((s) => s.userId === userId)
        .sort((a, b) => b.day.localeCompare(a.day) || b.order - a.order)
        .map(row);
    },
    async get(id) {
      const s = sessions.get(id);
      return s ? row(s) : null;
    },
    async riders(limit) {
      const latest = new Map<string, string>();
      for (const { userId, day, published } of all())
        if (published && day > (latest.get(userId) ?? ""))
          latest.set(userId, day);
      return [...latest]
        .map(([userId, day]) => {
          const { handle, displayName: name } = users.peek(userId)!;
          return { day, rider: { userId, handle, name } };
        })
        .sort(
          (a, b) =>
            b.day.localeCompare(a.day) ||
            (a.rider.handle < b.rider.handle ? -1 : 1),
        )
        .slice(0, limit)
        .map(({ rider }) => rider);
    },
    async known(userId) {
      return isKnown(userId);
    },
    async lines(id) {
      return sessions.get(id)?.lines ?? null;
    },
    async add(session, map) {
      if (!users.peek(session.userId))
        throw new Error(`No user ${session.userId}`);
      const { userId, day, km, minutes } = session;
      const saved = all().some(
        (s) =>
          s.userId === userId &&
          s.day === day &&
          Math.abs(s.minutes - minutes) <= SAME_MINUTES &&
          Math.abs(s.km - km) <= km * SAME_KM,
      );
      if (saved) return "saved";
      if (map && full(session.userId, map)) return "full";
      const kept = { ...session, mapFrom: map ? now() : null, order: ++order };
      sessions.set(kept.id, kept);
      return row(kept);
    },
    async setOnMap(id, userId, map) {
      const s = sessions.get(id);
      if (map && full(userId, map)) return false;
      if (s) s.mapFrom = map ? now() : null;
      return true;
    },
    async remove(id) {
      remove(id);
    },
    async flag(id, userId) {
      if (sessions.has(id))
        flags.set(id, (flags.get(id) ?? new Set()).add(userId));
    },
    async setPublished(id, published) {
      const s = sessions.get(id);
      if (s) s.published = published;
    },
    async board(board, from, limit, reader, before) {
      const values = new Map<string, number>();
      for (const s of all()) {
        if (
          !s.published ||
          (from && s.day < from) ||
          (before && s.day >= before)
        )
          continue;
        const was = values.get(s.userId) ?? 0;
        values.set(
          s.userId,
          board === "speed"
            ? Math.max(was, s.topKnots ?? 0)
            : board === "longest"
              ? Math.max(was, s.km)
              : was + (board === "jibes" ? s.jibes : s.km),
        );
      }
      const ranked = [...values]
        .filter(([, value]) => value > 0)
        .map(([userId, value]) => {
          const { handle, displayName: name } = users.peek(userId)!;
          return { userId, value, handle, name };
        })
        .sort((a, b) => b.value - a.value || (a.handle < b.handle ? -1 : 1));
      return ranked
        .map((r): StandingRow => ({
          ...r,
          place: 1 + ranked.filter((o) => o.value > r.value).length,
        }))
        .filter((r, i) => i < limit || r.userId === reader);
    },
    async settled() {
      return [...periods];
    },
    async settle(period, winners) {
      if (periods.has(period)) return;
      periods.add(period);
      for (const winner of winners)
        awards.set(winner.id, { ...winner, period, seen: false });
    },
    async awardsOf(userId) {
      return awardRows((award) => award.userId === userId);
    },
    async winners(period) {
      return awardRows(
        (award) => award.period === period && isKnown(award.userId),
      ).sort((a, b) => (a.handle < b.handle ? -1 : 1));
    },
    async award(id) {
      return (
        awardRows((award) => award.id === id && isKnown(award.userId))[0] ??
        null
      );
    },
    async seeAwards(userId) {
      for (const award of awards.values())
        if (award.userId === userId) award.seen = true;
    },
    async takeAwards(userId, from) {
      for (const award of awards.values())
        if (award.userId === userId && from.includes(award.period))
          awards.delete(award.id);
    },
    async addWatch(watch, at) {
      for (const w of watches.values())
        if (!w.userId && w.codeUntil <= at) watches.delete(w.id);
      watches.set(watch.id, { ...watch, userId: null, linkedAt: null });
    },
    async watch(secretHash) {
      const w = [...watches.values()].find((o) => o.secretHash === secretHash);
      return w ? watchRow(w) : null;
    },
    async linkWatch(code, userId, at) {
      const w = [...watches.values()].find(
        (o) => !o.userId && o.code === code && o.codeUntil > at,
      );
      if (w) Object.assign(w, { userId, linkedAt: at });
      return Boolean(w);
    },
    async watchesOf(userId) {
      return [...watches.values()]
        .filter((w) => w.userId === userId)
        .sort((a, b) => +a.linkedAt! - +b.linkedAt!)
        .map(watchRow);
    },
    async unlinkWatch(id, userId) {
      if (watches.get(id)?.userId === userId) watches.delete(id);
    },
    async forget(userId) {
      for (const w of watches.values())
        if (w.userId === userId) watches.delete(w.id);
      for (const award of awards.values())
        if (award.userId === userId) awards.delete(award.id);
      for (const s of all()) if (s.userId === userId) remove(s.id);
      for (const by of flags.values()) by.delete(userId);
    },
  };
}
