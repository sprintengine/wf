// A wave's face: how high a sea stands on the beach when it breaks, from the
// sea a model gives out at sea, its significant height and its peak period.
// Riders talk in faces ("3–4 ft"), a model in the open sea's height ("2 ft at
// 10 s"): a longer period feels the bottom sooner and stands up taller as it
// shoals, so the same 2 ft of sea breaks bigger at 10 s than at 6 s.
//
// The breaker height is Komar and Gaughan's (1972), from the wave's energy
// flux carried from deep water to where it breaks, with the angle the swell
// arrives at kept in the flux:
//
//   Hb = 0.39 · g^(1/5) · (T · H0² · cos α)^(2/5)
//
//   H0  the deep-water height, here the model's significant height, metres
//   T   the peak period, seconds
//   α   the swell's angle off straight in to the beach (cos α = 1 straight in)
//   g   9.81 m/s²
//
// Komar, P. D. and Gaughan, M. K. (1972), "Airy wave theory and breaker height
// prediction", Proceedings of the 13th Coastal Engineering Conference,
// pp. 405–418. 2 ft (0.61 m) at 10 s, straight in, breaks at about 1.04 m,
// 3.4 ft: "3–4 ft".
//
// The angle term is the energy flux's share that reaches the beach: a swell
// arriving at a slant spreads along more of it and stands lower, (cos α)^(2/5)
// of its straight-in face. It is held at FACE_SHELTER_FLOOR, a quarter, for a
// swell side on or running past the beach: a sea's mean direction is a mean,
// some of it wraps in, and the beach's facing (./shoreFacing.ts) is coarse;
// but a quarter of the face is never a big one.
//
// The face is given as a range about Hb (FACE_SPREAD either way), as riders
// say it and as the sets and lulls of a real sea are: the low end is what the
// wave stars rate (./waveStars.ts).
//
// The formula is for one train of waves, with one height and one period. A
// whole sea's height and peak period can belong to two different trains: a
// tall chop's height with a small swell's long period stands up to a face
// that neither of them makes. So where a sea's partitions are known, the wave
// stars work out a face for each of them on its own height and period and
// leave the whole sea out, and the spot page shows the face of the part that
// earned the stars. Where only the whole sea is known, its face is all there
// is.
//
// Where no period is given the face is the sea's own height, not lifted at
// all (`shoaled` false), with the angle still taken off.
//
// What it does not know: it is a plane, open beach's figure. A reef or a
// point focuses a swell and breaks it taller; a sandbank, a shelf or an
// estuary mouth takes height off it; the tide moves where and how it breaks;
// none of that is modelled. The model's significant height is the mean of the
// highest third of the waves, so a set wave can stand over the high end.
// It is the face a surfer would call it, not the bump a foil rides out back.

import { FEET_PER_METRE, waveText, type WaveUnits } from "./units";
import * as forecastCopy from "../../copy/forecast.js";
import { say } from "../../copy/fill.js";

/** g, m/s². */
const G = 9.81;
/** Komar and Gaughan's coefficient, 0.39 · g^(1/5). */
const KG = 0.39 * Math.pow(G, 1 / 5);
/** How far either way of Hb the face's range runs. */
export const FACE_SPREAD = 0.15;
/** The least share of the straight-in face a slanted swell keeps. */
export const FACE_SHELTER_FLOOR = 0.25;

/** A sea's face on the beach, metres. */
export interface Face {
  /** The low end of the range: what the wave stars rate. */
  low: number;
  /** The breaker height itself, the range's middle. */
  height: number;
  /** The high end. */
  high: number;
  /** Lifted by its period; false where no period was given. */
  shoaled: boolean;
}

/** How far apart two bearings are, 0 to 180°. */
export const apart = (a: number, b: number) =>
  Math.abs(((((a - b) % 360) + 540) % 360) - 180);

/**
 * The share of its straight-in face a swell keeps on a beach it reaches at
 * `off` degrees from straight in, (cos α)^(2/5), never under the floor.
 * Unknown (null) is taken as straight in.
 */
export function reachShare(off: number | null): number {
  if (off === null || !Number.isFinite(off)) return 1;
  const a = Math.min(90, Math.abs(off));
  const share = Math.pow(Math.max(0, Math.cos((a * Math.PI) / 180)), 2 / 5);
  return Math.max(FACE_SHELTER_FLOOR, share);
}

/**
 * The breaker height, Komar and Gaughan's, of a sea `hs` metres high at
 * `period` seconds, straight in: metres. With no period, the sea's height.
 */
export function breakerHeight(hs: number, period: number | null): number {
  if (!(hs > 0)) return 0;
  if (period === null || !(period > 0)) return hs;
  return KG * Math.pow(period * hs * hs, 2 / 5);
}

/**
 * A sea's face on the beach, as a range, metres: from its significant height
 * `hs` (metres), its peak `period` (seconds, or null) and how far `off`
 * straight in it arrives at the beach (degrees, or null for unknown).
 */
export function faceHeight(
  hs: number,
  period: number | null,
  off: number | null = null,
): Face {
  const height = breakerHeight(hs, period) * reachShare(off);
  return {
    low: height * (1 - FACE_SPREAD),
    height,
    high: height * (1 + FACE_SPREAD),
    shoaled: period !== null && period > 0 && hs > 0,
  };
}

/** A sea, as a pill or a card reads it: a whole sea or one of its partitions. */
export interface Sea {
  height: number;
  period: number | null;
  direction: number | null;
}

/** A sea's face on a beach facing `facing` (./shoreFacing.ts), or null. */
export const seaFace = (sea: Sea, facing: number | null): Face =>
  faceHeight(
    sea.height,
    sea.period,
    sea.direction === null || facing === null
      ? null
      : apart(sea.direction, facing),
  );

/** The face's low end in the whole feet a pill shows it in. */
export const faceFeet = (face: Face) => Math.round(face.low * FEET_PER_METRE);

/**
 * The face as a figure: "3–4" or "3" in whole feet, "<1" under a foot;
 * "0.9–1.2" in metres to a tenth.
 */
export function faceFigure(face: Face, units: WaveUnits): string {
  if (units === "m") {
    const [lo, hi] = [face.low.toFixed(1), face.high.toFixed(1)];
    return lo === hi ? lo : `${lo}–${hi}`;
  }
  const lo = faceFeet(face);
  const hi = Math.round(face.high * FEET_PER_METRE);
  if (lo < 1) return "<1";
  return lo === hi ? String(lo) : `${lo}–${hi}`;
}

/** The face with its unit and its name: "3–4 ft face", "under 1 ft face". */
export function faceText(face: Face, units: WaveUnits): string {
  const figure = faceFigure(face, units);
  return figure === "<1"
    ? say(forecastCopy.under1UnitsFace, { units })
    : say(forecastCopy.figureUnitsFace, { figure, units });
}

/** The sea out at sea, with its period: "2 ft @ 10 s swell", "0.6 m swell". */
export function swellText(
  height: number,
  period: number | null,
  units: WaveUnits,
): string {
  return say(forecastCopy.heightPeriodSwell, {
    height: waveText(height, units),
    period: period === null ? "" : ` @ ${Math.round(period)} s`,
  });
}
