/**
 * The strip of hours a finger scrubs (src/TimeStrip.tsx): what is pure about
 * it. The hours stand a fixed width apart, about sixteen across a phone, so
 * that the day and the night either side of the hour are in sight, and
 * scroll under a playhead that stays in the middle; the time is wherever the
 * playhead is. A notch for every hour, the hour's figure every third, and the
 * day's name where a day begins.
 *
 * Times are UTC milliseconds, and every label is Irish time.
 */
import type { Fold } from "../shared/web/afterDark";
import { clock, dayShort, irishDate, irishHour, irishTomorrow } from "./strip";

const HOUR = 3600000;

/** About this many hours across a phone. */
export const HOURS_ACROSS = 16;
/** The width of an hour: never so narrow its figures touch, nor so wide a day will not fit beside the map's chips. */
export const MIN_HOUR_PX = 18;
export const MAX_HOUR_PX = 26;
/** Every third hour has its figure under it. */
export const LABEL_EVERY = 3;

/**
 * How wide an hour is on a strip `width` wide: about sixteen hours across a
 * phone, and on a wider strip as many more as fit at the widest hour (two
 * days or so across a desk's screen), never a week squeezed in.
 */
export function hourWidth(width: number): number {
  if (!(width > 0)) return MAX_HOUR_PX;
  return Math.min(MAX_HOUR_PX, Math.max(MIN_HOUR_PX, width / HOURS_ACROSS));
}

/** The chart's own bar: about this many hours across a phone, and the widest and narrowest block. */
const BLOCKS_ACROSS = 13;
const MIN_BLOCK_PX = 24;
const MAX_BLOCK_PX = 48;

/**
 * How wide an hour's block is on the chart's bar: a finger's width on a
 * phone, about half a day across it, and a day and a half across a desk's.
 */
export function blockWidth(width: number): number {
  if (!(width > 0)) return MAX_BLOCK_PX;
  return width < 720
    ? Math.max(MIN_BLOCK_PX, width / BLOCKS_ACROSS)
    : Math.min(MAX_BLOCK_PX, Math.max(30, width / 36));
}

/** Hours laid from edge to edge of a strip. */
export interface Spread {
  hourPx: number;
  /** The first hour's place along the content. */
  lead: number;
  /** The content's whole width. */
  width: number;
  /** How far the strip scrolls for each pixel the hours run. */
  scale: number;
}

/**
 * `hours` hours laid from `lead` at the left to `trail` at the right of a
 * strip `view` wide, with no bare room at either end. The scroll runs the
 * whole forecast while the chosen hour's own place crosses from the one end
 * to the other, so a scroll is a little shorter than the hours it passes
 * (`scale`). A forecast too short to scroll far has its hours wider, so a
 * finger always has half a strip or more to move.
 */
export function spread(
  view: number,
  hours: number,
  hour: number,
  lead: number,
  trail: number,
): Spread {
  if (!(view > 0) || !(hours > 0))
    return { hourPx: hour, lead, width: Math.ceil(view), scale: 1 };
  const hourPx = Math.max(hour, (1.5 * view - lead - trail) / hours);
  const span = hours * hourPx;
  const width = Math.ceil(lead + span + trail);
  return { hourPx, lead, width, scale: (width - view) / span };
}

/** One hour's notch on the strip. */
export interface Notch {
  time: number;
  /** "hour", a plain notch; "label", one with its figure; "day", the first of a day. */
  kind: "hour" | "label" | "day";
  /** The figure or the day's name under it, or "" for a plain notch. */
  text: string;
}

/**
 * The strip's notches from `first` to `last`, one for every whole hour, each
 * third with its figure ("09", "12") and the first hour of each day with the
 * day's name ("Mon 14") in its figure's place. On a strip with hours folded
 * out (`line`, the night hidden) the hours folded out have no notch, and the
 * first hour kept of a day is the one that names it.
 */
export function notches(
  first: number,
  last: number,
  line?: Pick<Fold, "kept">,
): Notch[] {
  const out: Notch[] = [];
  if (!(last >= first)) return out;
  let date = irishDate(first);
  for (let t = Math.ceil(first / HOUR) * HOUR; t <= last; t += HOUR) {
    if (line && !line.kept(t)) continue;
    const day = irishDate(t);
    const newDay = day !== date;
    date = day;
    const hour = irishHour(t);
    out.push(
      newDay
        ? { time: t, kind: "day", text: dayWords(t) }
        : hour % LABEL_EVERY === 0
          ? { time: t, kind: "label", text: clock(t).slice(0, 2) }
          : { time: t, kind: "hour", text: "" },
    );
  }
  return out;
}

/** "Mon 14": a day's name where it begins on the strip. */
export function dayWords(time: number): string {
  return `${dayShort(time)} ${Number(irishDate(time).slice(8))}`;
}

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

/** "Today, 13:20", "Tomorrow, 09:00", "Sat 18, 18:00": a moment on the chart's bar, to ten minutes. */
export function momentWords(time: number, now: number): string {
  const at = Math.round(time / 600000) * 600000;
  const date = irishDate(at);
  const day =
    date === irishDate(now)
      ? "Today"
      : date === irishTomorrow(now)
        ? "Tomorrow"
        : dayWords(at);
  return `${day}, ${clock(at)}`;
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

/**
 * The stop a day on from `at` (`step` 1) or back (-1): the one nearest the
 * same time a day away, held inside the strip.
 */
export function dayAway(
  times: readonly number[],
  at: number,
  step: number,
): number {
  if (!times.length) return -1;
  const from = times[Math.max(0, Math.min(times.length - 1, at))];
  return nearestIndex(times, from + step * 24 * HOUR);
}
