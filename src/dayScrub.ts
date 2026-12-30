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
 * reach has every hour the forecast gives it, and one with a single step in
 * its light (a winter's day a week out, at six hours a step) has the steps
 * either side of that light too, so there is still a time to choose.
 */
export function scrubHours(
  strip: readonly Pick<StripColumn, "time">[],
  place: LatLon,
  date: string,
  now: number,
): number[] {
  const day = strip.map((c) => c.time).filter((t) => irishDate(t) === date);
  const row = (dayRow(strip, place, date, now)?.hours ?? []).filter(
    (hour) => hour.at !== null,
  );
  const lit = row.filter((hour) => !hour.dark).map((hour) => hour.time);
  if (!lit.length) return day;
  if (lit.length === 1)
    return row.map((hour) => hour.time).filter((t) => irishDate(t) === date);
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

/**
 * Each hour's figure from the first to the last, and whether a narrow bar
 * keeps it: always the first and the last, which say where the day starts and
 * ends, and each third from the first that stands clear of the last.
 */
export function scrubMarks(
  hours: readonly number[],
): { time: number; text: string; major: boolean }[] {
  const out: { time: number; text: string; major: boolean }[] = [];
  const last = hours[hours.length - 1];
  for (let time = hours[0]; time <= last; time += HOUR) {
    const along = Math.round((time - hours[0]) / HOUR);
    out.push({
      time,
      text: String(irishHour(time)).padStart(2, "0"),
      major:
        along === 0 ||
        time === last ||
        (along % 3 === 0 && last - time >= 2 * HOUR),
    });
  }
  return out;
}
