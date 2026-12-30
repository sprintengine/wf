/**
 * What of a session leaves the device when its rider saves it:
 * the line it drew on the water, with everything near its two ends cut out,
 * thinned to what a map can show, and no times. The ends are where a rider
 * parked, or lives.
 */
import {
  LINES_MAX,
  POINTS_MAX,
  onTheCoast,
  type Position,
  type SessionInput,
  type SharedLine,
} from "../../../sessions/shared/types";
import {
  metresBetween,
  sessionOf,
  speedLines,
  type Session,
  type TrackPoint,
} from "./track";

/** How much round each end can be cut out, in metres: at least this far. */
export const HIDES = [200, 500, 1000] as const;
export type Hide = (typeof HIDES)[number];

/**
 * How far off each end its circle's middle is put, 0 to 1, and which way. A
 * circle centred on the end itself would give it away: the cut ends of the
 * line are its rim, and three points of a rim find its middle.
 */
export interface Blur {
  start: { off: number; turn: number };
  end: { off: number; turn: number };
}
export const newBlur = (random: () => number = Math.random): Blur => ({
  start: { off: random(), turn: random() * 2 * Math.PI },
  end: { off: random(), turn: random() * 2 * Math.PI },
});

const METRES_A_DEGREE = 111_195;

interface Circle {
  at: Pick<TrackPoint, "lat" | "lon">;
  metres: number;
}

/** A circle that holds all within `hide` of the point, its middle up to half of that away. */
function circleRound(
  point: TrackPoint,
  hide: number,
  { off, turn }: Blur["start"],
): Circle {
  const metres = (hide / 2) * off;
  return {
    at: {
      lat: point.lat + (metres * Math.cos(turn)) / METRES_A_DEGREE,
      lon:
        point.lon +
        (metres * Math.sin(turn)) /
          (METRES_A_DEGREE * Math.cos((point.lat * Math.PI) / 180)),
    },
    metres: hide * 1.5,
  };
}

/** The runs with all that is near the track's first and last points cut out. */
export function cutEnds(
  runs: readonly TrackPoint[][],
  hide: number,
  blur: Blur,
): TrackPoint[][] {
  const circles = [
    circleRound(runs[0][0], hide, blur.start),
    circleRound(runs.at(-1)!.at(-1)!, hide, blur.end),
  ];
  const hidden = (p: TrackPoint) =>
    circles.some(
      ({ at, metres }) => metresBetween({ ...at, time: 0 }, p) <= metres,
    );
  const kept: TrackPoint[][] = [];
  for (const run of runs) {
    let open: TrackPoint[] | null = null;
    for (const p of run) {
      if (hidden(p)) open = null;
      else if (open) open.push(p);
      else kept.push((open = [p]));
    }
  }
  return kept.filter((run) => run.length > 1);
}

/** The line with the points that say nothing left out: none further than `metres` from it. */
export function thinned(line: readonly Position[], metres: number): Position[] {
  if (line.length < 3) return [...line];
  const across = Math.cos((line[0][1] * Math.PI) / 180);
  const flat = line.map(([lon, lat]) => [
    lon * across * METRES_A_DEGREE,
    lat * METRES_A_DEGREE,
  ]);
  const keep = new Set([0, line.length - 1]);
  const spans: [number, number][] = [[0, line.length - 1]];
  for (let span = spans.pop(); span; span = spans.pop()) {
    const [from, to] = span;
    const [ax, ay] = flat[from];
    const [dx, dy] = [flat[to][0] - ax, flat[to][1] - ay];
    const long = dx * dx + dy * dy;
    let far = metres;
    let at = -1;
    for (let i = from + 1; i < to; i++) {
      const [px, py] = [flat[i][0] - ax, flat[i][1] - ay];
      const along = long
        ? Math.max(0, Math.min(1, (px * dx + py * dy) / long))
        : 0;
      const off = Math.hypot(px - along * dx, py - along * dy);
      if (off > far) [far, at] = [off, i];
    }
    if (at < 0) continue;
    keep.add(at);
    spans.push([from, at], [at, to]);
  }
  return line.filter((_, i) => keep.has(i));
}

const lengthOf = (points: readonly TrackPoint[]) =>
  points.reduce((n, p, i) => (i ? n + metresBetween(points[i - 1], p) : 0), 0);

/** To about a metre. */
const position = (p: TrackPoint): Position => [
  +p.lon.toFixed(5),
  +p.lat.toFixed(5),
];

/** The lines everyone would see, or none where the cut leaves nothing. */
export function sharedLines(
  session: Session,
  hide: Hide,
  blur: Blur,
): SharedLine[] {
  const lines = speedLines({
    runs: cutEnds(session.runs, hide, blur),
    topKnots: session.topKnots,
  });
  // Coarser until it is small enough to send: a day out at a point a second
  // still draws the same on a map.
  for (let metres = 3; ; metres *= 1.6) {
    const joined: typeof lines = [];
    for (const { band, points } of lines) {
      const last = joined.at(-1);
      // A moment at another speed goes in with the stretch before it.
      if (last?.points.at(-1) === points[0] && lengthOf(points) < metres * 4)
        last!.points.push(...points.slice(1));
      else joined.push({ band, points: [...points] });
    }
    const thin = joined.map(({ band, points }) => ({
      band,
      points: thinned(points.map(position), metres),
    }));
    if (
      metres > 1000 ||
      (thin.length <= LINES_MAX &&
        thin.reduce((n, l) => n + l.points.length, 0) <= POINTS_MAX)
    )
      return thin.slice(0, LINES_MAX);
  }
}

/** Whether the whole of it is on the coast the map covers. */
export const onTheMap = (session: Session) =>
  session.runs.every((run) => run.every((p) => onTheCoast(p.lon, p.lat)));

const irishDay = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Dublin",
});

/** What a session is, before its rider says who may see it. */
export type Recording = Omit<SessionInput, "published" | "onMap">;

export const sessionInput = (
  session: Session,
  lines: SharedLine[],
): Recording => ({
  day: irishDay.format(session.start),
  km: +session.km.toFixed(1),
  minutes: session.minutes,
  topKnots: session.topKnots === null ? null : +session.topKnots.toFixed(1),
  jibes: session.jibes,
  lines,
});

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
