/**
 * Words for an hour of the forecast, and the hour nearest a time: what the
 * time pickers (src/ChartTime.tsx, src/DayScrub.tsx) share. Times are UTC
 * milliseconds, and every label is Irish time.
 */
import { clock, dayShort, irishDate, irishTomorrow } from "./strip";

/** "Today 13:00", "Tomorrow 09:00", "Sat 18:00". */
export function hourWords(time: number, now: number): string {
  const date = irishDate(time);
  const day =
    date === irishDate(now)
      ? "Today"
      : date === irishTomorrow(now)
        ? "Tomorrow"
        : dayShort(time);
  return `${day} ${clock(time)}`;
}

/** The index of the time in `times` (ascending) nearest `time`. */
export function nearestIndex(times: readonly number[], time: number): number {
  let lo = 0;
  let hi = times.length - 1;
  if (hi < 0) return -1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (times[mid] < time) lo = mid + 1;
    else hi = mid;
  }
  if (lo > 0 && time - times[lo - 1] <= times[lo] - time) return lo - 1;
  return lo;
}
