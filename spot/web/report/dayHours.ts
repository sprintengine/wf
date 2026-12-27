/**
 * The sums behind the spot page's one day (DayGraph.tsx): which of its hours
 * are shown, and where an instant between two of them stands. Free of React,
 * so they are tested on their own.
 */
import type { SpotRow } from "../spot";

/**
 * A day's hours as the day view shows them: those in daylight that have a
 * wind forecast. Today, once the light has gone, the hours still to come
 * follow, so the hour now always has its place.
 */
export function dayHours(rows: readonly SpotRow[], now: number): SpotRow[] {
  const windy = rows.filter((row) => row.hour.wind);
  const light = windy.filter((row) => row.hour.daylight);
  const today =
    rows.length > 0 &&
    rows[0].time <= now &&
    now < rows.at(-1)!.time + rows.at(-1)!.step * 3600000;
  if (!today || light.some((row) => row.time + row.step * 3600000 > now))
    return light;
  return windy.filter(
    (row) => row.hour.daylight || row.time + row.step * 3600000 > now,
  );
}

/**
 * Where an instant stands along the columns, in columns from the left edge,
 * each hour at the middle of its own: hours three apart are as wide as hours
 * one apart, so the way between them is taken in proportion. Null outside
 * them by more than half a column.
 */
export function columnAt(
  times: readonly number[],
  time: number,
): number | null {
  if (!times.length) return null;
  if (times.length === 1) return time === times[0] ? 0.5 : null;
  const next = times.findIndex((t) => t > time);
  const i = Math.min(
    Math.max((next === -1 ? times.length : next) - 1, 0),
    times.length - 2,
  );
  const at = i + 0.5 + (time - times[i]) / (times[i + 1] - times[i]);
  return at < 0 || at > times.length ? null : at;
}

/** The instant at a place along the columns: `columnAt`, the other way. */
export function timeAtColumn(times: readonly number[], at: number): number {
  if (times.length < 2) return times[0] ?? 0;
  const i = Math.min(Math.max(Math.floor(at - 0.5), 0), times.length - 2);
  return times[i] + (at - 0.5 - i) * (times[i + 1] - times[i]);
}
