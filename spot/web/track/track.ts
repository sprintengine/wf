/**
 * A session's track: the points of a GPX file, and the figures that the page
 * draws from them. It works on the device alone: nothing here sends a rider's
 * track anywhere.
 */
import { KNOTS } from "../../../force5/src/units";

export interface TrackPoint {
  lat: number;
  lon: number;
  /** Unix milliseconds. */
  time: number;
}

/**
 * A silence longer than this breaks the track: the watch was paused, or was
 * under water and lost the satellites. No line is drawn across it, and no
 * distance or speed is counted.
 */
const GAP_MS = 30_000;
/** The top speed is held for this long, so that one bad fix cannot set it. */
const TOP_SPEED_MS = 10_000;

const RAD = Math.PI / 180;
export function metresBetween(a: TrackPoint, b: TrackPoint): number {
  const h =
    Math.sin(((b.lat - a.lat) * RAD) / 2) ** 2 +
    Math.cos(a.lat * RAD) *
      Math.cos(b.lat * RAD) *
      Math.sin(((b.lon - a.lon) * RAD) / 2) ** 2;
  return 2 * 6371008.8 * Math.asin(Math.sqrt(Math.min(1, h)));
}

/** The timed points of a GPX file, in order; none where it is not one. */
export function readGpx(text: string): TrackPoint[] {
  const file = new DOMParser().parseFromString(text, "application/xml");
  return [...file.getElementsByTagNameNS("*", "trkpt")]
    .flatMap((el): TrackPoint[] => {
      const lat = parseFloat(el.getAttribute("lat") ?? "");
      const lon = parseFloat(el.getAttribute("lon") ?? "");
      const time = Date.parse(
        el.getElementsByTagNameNS("*", "time")[0]?.textContent?.trim() ?? "",
      );
      return Math.abs(lat) <= 90 && Math.abs(lon) <= 180 && time
        ? [{ lat, lon, time }]
        : [];
    })
    .sort((a, b) => a.time - b.time);
}

/** The track as unbroken runs of at least two points. */
export function runsOf(points: readonly TrackPoint[]): TrackPoint[][] {
  const runs: TrackPoint[][] = [];
  let last: TrackPoint | null = null;
  for (const point of points) {
    if (!last || point.time - last.time > GAP_MS) runs.push([]);
    runs.at(-1)!.push(point);
    last = point;
  }
  return runs.filter((run) => run.length > 1);
}

export interface Session {
  runs: TrackPoint[][];
  start: number;
  /** From the first point to the last, pauses included. */
  minutes: number;
  km: number;
  /** The fastest ten seconds; null where no run lasts that long. */
  topKnots: number | null;
}

/** The session in a track, or null where there is no line to draw. */
export function sessionOf(points: readonly TrackPoint[]): Session | null {
  const runs = runsOf(points);
  if (!runs.length) return null;
  let metres = 0;
  let top: number | null = null;
  for (const run of runs) {
    // The distance covered by each point, so that any stretch is a subtraction.
    const covered = [0];
    for (let i = 1; i < run.length; i++)
      covered.push(covered[i - 1] + metresBetween(run[i - 1], run[i]));
    metres += covered.at(-1)!;
    let from = 0;
    for (let to = 1; to < run.length; to++) {
      while (run[to].time - run[from + 1].time >= TOP_SPEED_MS) from++;
      const ms = run[to].time - run[from].time;
      if (ms < TOP_SPEED_MS) continue;
      top = Math.max(top ?? 0, (covered[to] - covered[from]) / (ms / 1000));
    }
  }
  const start = runs[0][0].time;
  return {
    runs,
    start,
    minutes: Math.round((runs.at(-1)!.at(-1)!.time - start) / 60_000),
    km: metres / 1000,
    topKnots: top === null ? null : top * KNOTS,
  };
}
