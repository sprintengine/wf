import type { Hide } from "../../../sessions/shared/cut";
import { sessionOf, type Session } from "../../../sessions/shared/track";

/**
 * The track, and how much of it to hide, while its rider signs in, which may
 * take them to another site and back: kept in this tab alone, and forgotten as
 * it is read.
 */
const WAITING = "wingfoil.track.waiting";
interface Waiting {
  hide: Hide;
  points: [lat: number, lon: number, time: number][];
}
export function keepWaiting(session: Session, hide: Hide): void {
  const waiting: Waiting = {
    hide,
    points: session.runs.flat().map((p) => [p.lat, p.lon, p.time]),
  };
  try {
    sessionStorage.setItem(WAITING, JSON.stringify(waiting));
  } catch {
    // Too long to keep, or storage is off: they choose the file again.
  }
}
export function takeWaiting(): { session: Session; hide: Hide } | null {
  try {
    const kept = sessionStorage.getItem(WAITING);
    sessionStorage.removeItem(WAITING);
    if (!kept) return null;
    const { hide, points } = JSON.parse(kept) as Waiting;
    const session = sessionOf(
      points.map(([lat, lon, time]) => ({ lat, lon, time })),
    );
    return session && { session, hide };
  } catch {
    return null;
  }
}
export function forgetWaiting(): void {
  try {
    sessionStorage.removeItem(WAITING);
  } catch {
    // Nothing was kept.
  }
}
