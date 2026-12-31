/**
 * What is new at a spot since this device last looked at its Social tab, or in
 * the past week where it never has. A day is all an activity says of when, so
 * what was there is kept by its id.
 */
import type { Comment } from "../../../comments/shared/types";
import type { MapEvent } from "../../../events/shared/types";
import type { SpotSession } from "../../../sessions/shared/types";
import { HOUR, dublinDate } from "../spot";

export interface Seen {
  at: number;
  ids: readonly string[];
}

export interface Shown {
  events: readonly Pick<MapEvent, "id" | "mine">[];
  rides: readonly Pick<SpotSession, "id" | "mine" | "day">[];
  comments: readonly Pick<Comment, "createdAt" | "mine">[];
}

const WEEK = 7 * 24 * HOUR;

/** The reader's own are never news. */
export function countFresh(
  { events, rides, comments }: Shown,
  seen: Seen | null,
  now: number,
): number {
  const since = seen ? seen.at : now - WEEK;
  const unseen = (id: string) => !seen?.ids.includes(id);
  const from = dublinDate(since);
  return (
    comments.filter((c) => !c.mine && Date.parse(c.createdAt) > since).length +
    rides.filter((r) => !r.mine && unseen(r.id) && (seen || r.day > from))
      .length +
    // On a first visit the next event is beside the tabs, and says itself.
    (seen ? events.filter((e) => !e.mine && unseen(e.id)).length : 0)
  );
}

const key = (id: string) => `wingfoil:social:${id}`;

export function loadSeen(id: string): Seen | null {
  try {
    const kept = JSON.parse(localStorage.getItem(key(id)) ?? "null") as Seen;
    return typeof kept?.at === "number" && Array.isArray(kept.ids)
      ? kept
      : null;
  } catch {
    return null;
  }
}

export function saveSeen(id: string, seen: Seen) {
  try {
    localStorage.setItem(key(id), JSON.stringify(seen));
  } catch {
    // It is all new again the next time.
  }
}
