/**
 * The days the chart's time runs over (src/WeekScrub.tsx). Pure, so the rules
 * are tested without a page (weekScrub.test.ts).
 */
import { irishDate, irishHour } from "./strip";

const HOUR = 3600000;
const DAY = 24 * HOUR;

/** Irish midnight, the start of `date`. The clocks change after it, never at it. */
export function irishMidnight(date: string): number {
  const utc = Date.parse(`${date}T00:00:00Z`);
  return utc - irishHour(utc) * HOUR;
}

/** Each day's two ends on the bar, in order, and the whole of it. */
export function weekDays(dates: readonly string[]): {
  days: { date: string; from: number; to: number }[];
  from: number;
  to: number;
} {
  const days = dates.map((date) => {
    const from = irishMidnight(date);
    // Half a day past the next midnight, whatever the clocks do.
    return { date, from, to: irishMidnight(irishDate(from + 1.5 * DAY)) };
  });
  return { days, from: days[0].from, to: days[days.length - 1].to };
}

/**
 * How far the bar moves in a millisecond, in pixels, while the thumb is held
 * at one of its ends: faster the nearer the end, and not at all `edge` away from it.
 */
export function edgePull(x: number, width: number, edge: number): number {
  const near = x < edge ? x - edge : x > width - edge ? x - (width - edge) : 0;
  return Math.max(-1, Math.min(1, near / edge)) * 0.45;
}
