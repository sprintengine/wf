/**
 * A session's track: the points of a GPX file, and the figures that the page
 * draws from them. It works on the device alone: nothing here sends a rider's
 * track anywhere.
 */
import { KNOTS } from "../../../force5/src/units";
import { jibesIn } from "./jibes";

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

/** Faster than anyone goes on a wing, in knots: a fix that says so is wrong. */
const NEVER_KNOTS = 50;
/** Two fixes this close together show a rider's true way between them. */
const CLOSE_MS = 2_000;
/** Out to a fix and back is this much further than past it: nobody rode there. */
const DETOUR_METRES = 10;

/**
 * The points without the satellites' mistakes: a jump too fast to be ridden,
 * and a fix off to one side between two that agree. Left in, they are distance
 * nobody rode, and a top speed nobody reached.
 */
export function withoutBadFixes(points: readonly TrackPoint[]): TrackPoint[] {
  const kept: TrackPoint[] = [];
  points.forEach((point, i) => {
    const last = kept.at(-1);
    if (last) {
      const ms = point.time - last.time;
      if (ms <= 0) return;
      const metres = metresBetween(last, point);
      if (ms <= GAP_MS && (metres / (ms / 1000)) * KNOTS > NEVER_KNOTS) return;
      const next = points[i + 1];
      if (
        next &&
        ms <= CLOSE_MS &&
        next.time - point.time <= CLOSE_MS &&
        metres + metresBetween(point, next) - metresBetween(last, next) >
          DETOUR_METRES
      )
        return;
    }
    kept.push(point);
  });
  return kept;
}

/**
 * What the file says was done, in its own word ("wind_surfing", "cycling"),
 * or null where it does not say.
 */
export const gpxSport = (text: string): string | null =>
  /<type>\s*([^<]*?)\s*<\/type>/.exec(text)?.[1].toLowerCase() || null;

/** A ride on land, opened by mistake: it would top every leaderboard. */
export const onLand = (sport: string | null) =>
  sport !== null &&
  /cycl|bik|run|walk|hik|driv|motor|ski|snow|skat/.test(sport) &&
  !/water|foil|surf|sail|wing|kite/.test(sport);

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
  /** The jibes that were ridden all the way round (jibes.ts). */
  jibes: number;
}

/** The bands a track is drawn in: each a third of the session's top speed. */
export const SPEED_BANDS = 3;

export interface SpeedLine {
  /** 0, the slowest, to `SPEED_BANDS - 1`. */
  band: number;
  points: TrackPoint[];
}

/**
 * The runs cut where the speed crosses into another band, each a share of the
 * session's top speed, so that a slow day still shows its fast reaches. A
 * point's speed is held over the ten seconds round it, as the top speed is,
 * so that one bad fix does not speckle the line. Neighbours share the point
 * they meet at, so nothing is left undrawn between them.
 */
export function speedLines({
  runs,
  topKnots,
}: Pick<Session, "runs" | "topKnots">): SpeedLine[] {
  const lines: SpeedLine[] = [];
  for (const run of runs) {
    const covered = coveredBy(run);
    let from = 0;
    let to = 0;
    for (let i = 1; i < run.length; i++) {
      const middle = (run[i - 1].time + run[i].time) / 2;
      while (from < i - 1 && middle - run[from].time > TOP_SPEED_MS / 2) from++;
      to = Math.max(to, i);
      while (
        to < run.length - 1 &&
        run[to + 1].time - middle <= TOP_SPEED_MS / 2
      )
        to++;
      const seconds = (run[to].time - run[from].time) / 1000;
      const knots = seconds
        ? ((covered[to] - covered[from]) / seconds) * KNOTS
        : 0;
      const band = topKnots
        ? Math.min(
            SPEED_BANDS - 1,
            Math.floor((knots / topKnots) * SPEED_BANDS),
          )
        : SPEED_BANDS - 1;
      const line = lines.at(-1);
      if (i > 1 && line?.band === band) line.points.push(run[i]);
      else lines.push({ band, points: [run[i - 1], run[i]] });
    }
  }
  return lines;
}

/** The distance covered by each point, so that any stretch is a subtraction. */
function coveredBy(run: readonly TrackPoint[]): number[] {
  const covered = [0];
  for (let i = 1; i < run.length; i++)
    covered.push(covered[i - 1] + metresBetween(run[i - 1], run[i]));
  return covered;
}

/** The session in a track, or null where there is no line to draw. */
export function sessionOf(points: readonly TrackPoint[]): Session | null {
  const runs = runsOf(withoutBadFixes(points));
  if (!runs.length) return null;
  let metres = 0;
  let top: number | null = null;
  for (const run of runs) {
    const covered = coveredBy(run);
    metres += covered.at(-1)!;
    let from = 0;
    for (let to = 1; to < run.length; to++) {
      while (run[to].time - run[from + 1].time >= TOP_SPEED_MS) from++;
      const ms = run[to].time - run[from].time;
      if (ms < TOP_SPEED_MS) continue;
      // From one end to the other, not along the line: a fix that strays
      // between them adds nothing.
      top = Math.max(top ?? 0, metresBetween(run[from], run[to]) / (ms / 1000));
    }
  }
  const start = runs[0][0].time;
  return {
    runs,
    start,
    minutes: Math.round((runs.at(-1)!.at(-1)!.time - start) / 60_000),
    km: metres / 1000,
    topKnots: top === null ? null : top * KNOTS,
    jibes: jibesIn(runs),
  };
}
