/**
 * The jibes in a track: the turns with the wind behind that the rider rode all
 * the way round. A track has no wind in it, so the wind is worked out from how
 * they rode: a rider who comes back to where they started has gained upwind on
 * the straights what they lost in the turns and the falls.
 */
import { KNOTS } from "../../force5/src/units.js";
import type { TrackPoint } from "./track.js";

/** Metres east and north. */
type Vector = [east: number, north: number];

/** A turn is judged by the straights this many seconds either side of it. */
const HALF_TURN_S = 4;
const STRAIGHT_S = 6;
const REACH_S = HALF_TURN_S + STRAIGHT_S;
/** From one reach to the other, at least: less is a change of course. */
const TURN_DEGREES = 90;
/**
 * Slower than this at any moment of the turn, the rider was off the foil. In
 * recorded rides the slowest moment of a turn is mostly under 3 knots, a fall,
 * or over 5.
 */
const FOILING_KNOTS = 5;
/** Fixes further apart than this cannot show a turn. */
const SPARSE_MS = 8_000;
/** A track that ends this share of its length away was ridden one way: downwind. */
const ONE_WAY = 0.3;

const METRES_A_DEGREE = 111_195;
const less = (a: Vector, b: Vector): Vector => [a[0] - b[0], a[1] - b[1]];
const length = ([x, y]: Vector) => Math.hypot(x, y);
/** From one way to another, -180 to 180, clockwise. */
const turned = (from: Vector, to: Vector) => {
  const degrees =
    ((Math.atan2(to[0], to[1]) - Math.atan2(from[0], from[1])) * 180) / Math.PI;
  return ((degrees + 540) % 360) - 180;
};

/** Where the rider was at every second, and whether the watch was looking. */
function bySecond(run: readonly TrackPoint[]) {
  const [{ lat, lon, time }] = run;
  const across = METRES_A_DEGREE * Math.cos((lat * Math.PI) / 180);
  const at: Vector[] = [];
  const seen: boolean[] = [];
  let i = 0;
  for (let t = time; t <= run.at(-1)!.time; t += 1000) {
    while (i < run.length - 2 && run[i + 1].time < t) i++;
    const [a, b] = [run[i], run[i + 1]];
    const share = (t - a.time) / (b.time - a.time);
    at.push([
      (a.lon + (b.lon - a.lon) * share - lon) * across,
      (a.lat + (b.lat - a.lat) * share - lat) * METRES_A_DEGREE,
    ]);
    seen.push(b.time - a.time <= SPARSE_MS);
  }
  return { at, seen };
}

interface Turn {
  /** The way the rider faced half way round it. */
  middle: Vector;
}

/** Every turn from one reach to the other that was foiled right through. */
function turnsIn({ at, seen }: ReturnType<typeof bySecond>) {
  const turns: Turn[] = [];
  /** Which seconds are in a turn, or near one: the rest is straight. */
  const turning = new Set<number>();
  const foiled = (from: number, to: number) => {
    for (let i = from; i < to; i++)
      if (!seen[i] || length(less(at[i + 1], at[i])) * KNOTS < FOILING_KNOTS)
        return false;
    return true;
  };
  const before = (i: number) => less(at[i - HALF_TURN_S], at[i - REACH_S]);
  const after = (i: number) => less(at[i + REACH_S], at[i + HALF_TURN_S]);
  const isTurn = (i: number) =>
    i < at.length - REACH_S &&
    Math.abs(turned(before(i), after(i))) >= TURN_DEGREES;

  for (let i = REACH_S; i < at.length - REACH_S; i++) {
    if (!isTurn(i)) continue;
    // The seconds that see the same turn. The one in the middle sees all of it.
    const first = i;
    while (isTurn(i + 1)) i++;
    for (let j = first - REACH_S; j <= i + REACH_S; j++) turning.add(j);
    const middle = (first + i) >> 1;
    if (!foiled(middle - REACH_S, middle + REACH_S)) continue;
    let way = before(middle);
    const facing = Math.atan2(way[0], way[1]);
    let round = 0;
    for (let j = middle - HALF_TURN_S; j < middle + HALF_TURN_S; j++) {
      const step = less(at[j + 1], at[j]);
      round += turned(way, step);
      way = step;
    }
    round += turned(way, after(middle));
    if (Math.abs(round) < TURN_DEGREES) continue;
    const half = facing + ((round / 2) * Math.PI) / 180;
    turns.push({ middle: [Math.sin(half), Math.cos(half)] });
  }
  return { turns, turning };
}

export function jibesIn(runs: readonly (readonly TrackPoint[])[]): number {
  const turns: Turn[] = [];
  let straight: Vector = [0, 0];
  let whole: Vector = [0, 0];
  let metres = 0;
  for (const run of runs) {
    const track = bySecond(run);
    const found = turnsIn(track);
    turns.push(...found.turns);
    for (let i = 1; i < track.at.length; i++) {
      const step = less(track.at[i], track.at[i - 1]);
      const far = length(step);
      metres += far;
      whole = [whole[0] + step[0], whole[1] + step[1]];
      if (!found.turning.has(i) && far * KNOTS >= FOILING_KNOTS)
        straight = [straight[0] + step[0], straight[1] + step[1]];
    }
  }
  const downwind: Vector =
    length(whole) > metres * ONE_WAY ? whole : [-straight[0], -straight[1]];
  return turns.filter(
    ({ middle }) => middle[0] * downwind[0] + middle[1] * downwind[1] > 0,
  ).length;
}
