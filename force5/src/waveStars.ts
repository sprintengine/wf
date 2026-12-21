// Wave stars: how good an hour's sea is to ride, out of five, apart from the
// wind's stars and never moving them (the owner's ruling of 15 November 2026,
// docs/STAR_RATINGS.md). The wind's stars say whether the hour can be ridden
// on a wing, and safely; the wave stars say how good the waves are. Pure, over
// the sea that a spot's pill, card and page already read, the beach's facing
// (./shoreFacing.ts) and the wind, so that every surface rates a sea the same
// way.
//
// Each swell is rated on its own, and the hour has the best of them. Where
// the hour carries the sea's partitions (`parts`: the spot page has the lead
// wave model's swells and wind sea), each one is rated on its own height,
// period and direction, and so is the whole sea; the highest rating is the
// hour's, and its `sea` says which one earned it. Where there are no parts
// (the map's readings have only the whole sea), the whole sea is rated. A
// whole sea is one height and one peak period, so it can hide a good swell
// under bigger chop, which its own partition shows. It can also mix a chop's
// height with a swell's period, where the swell holds the sea's peak; the
// whole sea is still rated beside its parts, so that mixed rating can still
// be the best one.
//
// The period is what a wave is worth: the longer, the better.
//
//   period     the stars to start from, on the whole seconds the pill shows:
//              under 6 s none (chop), 6–7 s one, 8 s two, 9 s three, 10–11 s
//              four, 12 s and over five.
//   reach      the swell against the beach's facing: within 45° of straight
//              in, as it is; 45–90°, a star off; past 90° it runs away from
//              the beach and the hour has none (sheltered).
//   wind       on the wind's speed and how it meets the beach. At 5 kn or
//              less the water is glassy, a star on, whatever its direction.
//              Over 5 kn, an offshore or cross-offshore wind up to 15 kn holds
//              the faces up and cleans them, a star on; over 15 kn it blows
//              into the faces and adds nothing. An onshore or cross-onshore
//              wind over 5 kn makes them messy, a star off; cross-shore,
//              neither. With no wind reading, the wind moves nothing. A star
//              on only lifts a sea that has one already: chop is chop.
//   size       on the wave's face (./waveFace.ts), the low end of the range
//              the pill shows, in whole feet: under a 1 ft face too small to
//              ride, none; a 1 ft face one star at most; a 2 ft face three
//              at most; from a 3 ft face any size, however big, may have
//              five. The face is the sea's height stood up by its period and
//              lowered for a slant to the beach, so 2 ft of sea at 10 s (a
//              3–4 ft face) rates as a 3 ft wave, and 2 ft at 6 s (2–3 ft) as
//              a small one.
//
// Two numbers, as the wind's: `potential`, what the swell is worth with the
// wind out of it (period, reach and size), and `stars`, after the wind. The
// stars between them, where the wind took one off, are outlined; a wind that
// adds one lifts the stars over the potential.

import { shoreAngle } from "./stars";
import { apart, faceFeet, faceHeight, type Sea } from "./waveFace";

/** One hour's sea at a spot, and the wind over it. */
export interface WaveHour {
  /** The whole sea's significant height, metres. */
  height: number;
  /** Its peak period, seconds, or null where none is given. */
  period: number | null;
  /** Where it comes from, degrees, or null. */
  direction: number | null;
  /**
   * The sea's partitions where they are known (its swells and its wind sea),
   * each with its own height, period and direction. Each is rated on its own
   * beside the whole sea, and the hour has the best.
   */
  parts?: readonly Sea[];
  /** Where the wind comes from, degrees, or null. */
  windFrom: number | null;
  /** The wind's mean speed, knots, or null with no reading. */
  windKn: number | null;
  /** The beach's seaward bearing (./shoreFacing.ts), or null where unknown. */
  facing: number | null;
}

/** Why the stars are what they are, for a tip to say. */
export type WaveReason =
  | "chop"
  | "too-small"
  | "small"
  | "sheltered"
  | "angled"
  | "glassy"
  | "clean"
  | "strong-offshore"
  | "messy";

export interface WaveRating {
  /** Out of five, after the wind. */
  stars: number;
  /** Out of five, the swell alone: period, reach and size. */
  potential: number;
  reasons: WaveReason[];
  /** The sea that earned the rating: the whole sea or one of its parts. */
  sea: Sea;
}

/** The smallest face worth a star, its low end in whole feet. */
export const WAVE_MIN_FT = 1;
/** A face this many whole feet or less at its low end has one star at most. */
export const WAVE_TINY_FT = 1;
const TINY_MOST = 1;
/** A face this many whole feet or less at its low end has three stars at most. */
export const WAVE_SMALL_FT = 2;
const SMALL_MOST = 3;
/** A wind this many knots or less leaves the water glassy, a star on. */
export const WAVE_GLASSY_KN = 5;
/** An offshore wind this many knots or less cleans the faces, a star on. */
export const WAVE_CLEAN_MOST_KN = 15;

/** The stars a period starts from, on its whole seconds. */
export function periodStars(seconds: number): number {
  const s = Math.round(seconds);
  if (s < 6) return 0;
  if (s < 8) return 1;
  if (s < 9) return 2;
  if (s < 10) return 3;
  if (s < 12) return 4;
  return 5;
}

/** The most stars a face of `feet` whole feet at its low end may have. */
function sizeMost(feet: number): number {
  if (feet < WAVE_MIN_FT) return 0;
  if (feet <= WAVE_TINY_FT) return TINY_MOST;
  if (feet <= WAVE_SMALL_FT) return SMALL_MOST;
  return 5;
}

/** What the wind does to a sea that has a star: +1, 0 or -1, and why. */
function windTurn(hour: WaveHour): [number, WaveReason | null] {
  if (hour.windKn === null) return [0, null];
  if (hour.windKn <= WAVE_GLASSY_KN) return [1, "glassy"];
  if (hour.windFrom === null || hour.facing === null) return [0, null];
  const way = shoreAngle(hour.windFrom, hour.facing);
  if (way === "offshore" || way === "cross-off")
    return hour.windKn <= WAVE_CLEAN_MOST_KN
      ? [1, "clean"]
      : [0, "strong-offshore"];
  if (way === "onshore" || way === "cross-on") return [-1, "messy"];
  return [0, null];
}

/** One sea's stars under the hour's wind, or null with no period. */
function seaStars(sea: Sea, hour: WaveHour): WaveRating | null {
  if (sea.period === null) return null;
  const reasons: WaveReason[] = [];
  let potential = periodStars(sea.period);
  if (potential === 0) reasons.push("chop");
  const off =
    sea.direction === null || hour.facing === null
      ? null
      : apart(sea.direction, hour.facing);
  // Does the swell reach the beach?
  if (potential > 0 && off !== null) {
    if (off > 90) {
      potential = 0;
      reasons.push("sheltered");
    } else if (off > 45) {
      potential -= 1;
      reasons.push("angled");
    }
  }
  let stars = potential;
  if (potential > 0) {
    const [turn, why] = windTurn(hour);
    stars += turn;
    if (why) reasons.push(why);
  }
  // The face it stands up to on the beach, at its low end.
  const most = sizeMost(faceFeet(faceHeight(sea.height, sea.period, off)));
  if (most === 0) reasons.push("too-small");
  else if (Math.max(potential, stars) > most) reasons.push("small");
  return {
    stars: Math.max(0, Math.min(5, most, stars)),
    potential: Math.max(0, Math.min(most, potential)),
    reasons,
    sea: { height: sea.height, period: sea.period, direction: sea.direction },
  };
}

/** Whether rating `a` beats `b`: more stars, then more potential. */
const beats = (a: WaveRating, b: WaveRating) =>
  a.stars > b.stars || (a.stars === b.stars && a.potential > b.potential);

/**
 * An hour's wave stars: the best of its whole sea and each of its parts,
 * each rated on its own; on a tie, the whole sea, then the first part. Null
 * where none of them has a period to rate it by. A spot that the open sea's
 * waves do not reach has no sea, and no rating.
 */
export function waveStars(hour: WaveHour): WaveRating | null {
  let best = seaStars(hour, hour);
  for (const part of hour.parts ?? []) {
    const rated = seaStars(part, hour);
    if (rated && (!best || beats(rated, best))) best = rated;
  }
  return best;
}
