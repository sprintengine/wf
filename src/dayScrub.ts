/**
 * The hours of one day the finder's time picker runs over
 * (src/DayScrub.tsx). Pure, so the rules are tested without a page
 * (dayScrub.test.ts).
 */
import type { LatLon } from "./lastView";
import { dayRow } from "./finder/finder";
import { irishDate, irishHour, type StripColumn } from "./strip";

const HOUR = 3600000;

/**
 * A day's hours of light that the forecast has, over a place that stands for
 * them all. The hour now is always among them: after dark, and before first
 * light, today's hours run on to it. A day with no light in the forecast's
 * reach has every hour the forecast gives it.
 */
export function scrubHours(
  strip: readonly Pick<StripColumn, "time">[],
  place: LatLon,
  date: string,
  now: number,
): number[] {
  const day = strip.map((c) => c.time).filter((t) => irishDate(t) === date);
  const lit = (dayRow(strip, place, date, now)?.hours ?? [])
    .filter((hour) => !hour.dark && hour.at !== null)
    .map((hour) => hour.time);
  if (!lit.length) return day;
  const today = irishDate(now) === date;
  const from = today ? Math.min(lit[0], now - HOUR / 2) : lit[0];
  const last = lit[lit.length - 1];
  const to = today ? Math.max(last, now + HOUR / 2) : last;
  return day.filter((t) => t >= from && t <= to);
}

/** How far along the day a time is, from 0 at its first hour to 1 at its last. */
export function shareOf(hours: readonly number[], time: number): number {
  const first = hours[0];
  const last = hours[hours.length - 1];
  if (!(last > first)) return 0;
  return Math.max(0, Math.min(1, (time - first) / (last - first)));
}

/** Each whole hour's figure from the first to the last, and whether a narrow bar keeps it. */
export function scrubMarks(
  hours: readonly number[],
): { time: number; text: string; major: boolean }[] {
  const out: { time: number; text: string; major: boolean }[] = [];
  const last = hours[hours.length - 1];
  for (let time = hours[0]; time <= last; time += HOUR) {
    const hour = irishHour(time);
    out.push({
      time,
      text: String(hour).padStart(2, "0"),
      major: hour % 3 === 0,
    });
  }
  return out;
}
