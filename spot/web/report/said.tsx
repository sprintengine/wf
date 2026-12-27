/**
 * How the spot report says a figure: the winds and the heights in the
 * rider's units, a rating as stars, and the shore in a word. Every view of
 * the report (the hour, the day, the days, the table) reads them from here.
 */
import { createContext, useContext } from "react";
import type { ShoreAngle } from "../../../force5/src/stars";
import {
  unitLabel,
  waveFigure,
  waveRange,
  waveText,
  type Units,
  type WaveUnits,
} from "../../../force5/src/units";
import {
  faceFigure,
  faceText,
  swellText,
  type Face,
} from "../../../force5/src/waveFace";
import { StarGlyphs } from "../../../ui";
import { gustShown, windSay } from "../spot";

/**
 * The star rating, as stars: filled in the rating's colour, the rest faint;
 * the wave stars (`waves`) in their green.
 */
export function Stars({
  n,
  size = 13,
  waves = false,
  inverse = false,
}: {
  n: number;
  size?: number;
  waves?: boolean;
  /** On an inked ground: the chosen day's card. */
  inverse?: boolean;
}) {
  return (
    <span
      className="inline-flex align-middle"
      data-stars={waves ? undefined : n}
      data-wave-stars={waves ? n : undefined}
    >
      <StarGlyphs
        stars={n}
        // The kit's star fills its size; these stand clear of the words.
        size={Math.round(size * 0.8)}
        waves={waves}
        rest="faint"
        tone={inverse ? "inverse" : undefined}
      />
    </span>
  );
}

/** The rider's wind units, for every figure the report writes. */
export const UnitsContext = createContext<Units>("kn");
export function useSpeed() {
  const units = useContext(UnitsContext);
  return {
    /** "16", or "F4" in Force. */
    say: (kn: number) => windSay(kn, units),
    /** The figure alone, for a row that names its unit: "16", or "4" in Force. */
    bare: (kn: number) => windSay(kn, units).replace(/^F/, ""),
    /** "11–21", or "F4–F5"; one figure where both ends read the same. */
    range: (low: number, high: number) => {
      const [a, b] = [windSay(low, units), windSay(high, units)];
      return a === b ? a : `${a}–${b}`;
    },
    /** The gust worth writing beside a wind, or null. */
    gust: (kn: number, gust: number | null) => gustShown(kn, gust, units),
    /** "kn", "mph"…; nothing in Force, whose figures say it. */
    unit: units === "bft" ? "" : unitLabel(units),
    /** What a row of bare figures is in: "kn", "Force". */
    rowUnit: unitLabel(units),
    /** The same in full where there is room: "knots". */
    rowUnitWords: units === "kn" ? "knots" : unitLabel(units),
  };
}

/** The rider's wave units, for every height the report writes. */
export const WaveUnitsContext = createContext<WaveUnits>("ft");
export function useHeights() {
  const units = useContext(WaveUnitsContext);
  return {
    /** The figure in a row: "3", "<1" or "0.7". */
    figure: (m: number) => waveFigure(m, units),
    /** With its unit: "3 ft", "under 1 ft" or "0.7 m". */
    text: (m: number) => waveText(m, units),
    /** A range with its unit: "1–3 ft". */
    range: (low: number, high: number) => waveRange(low, high, units),
    /** The wave's face as a figure: "3–4" or "0.9–1.2" (force5/src/waveFace.ts). */
    faceFigure: (face: Face) => faceFigure(face, units),
    /** The face with its unit: "3–4 ft face". */
    face: (face: Face) => faceText(face, units),
    /** The sea it comes from, with its period: "2 ft @ 10 s swell". */
    swell: (m: number, period: number | null) => swellText(m, period, units),
    unit: units,
  };
}

export const isOff = (shore: ShoreAngle | null | undefined) =>
  shore === "offshore" || shore === "cross-off";
export const shoreWord = (shore: ShoreAngle | null | undefined) =>
  !shore ? null : shore === "cross" ? "cross-shore" : shore;
const SHORE_WORDS: Record<ShoreAngle, string> = {
  onshore: "onshore",
  "cross-on": "cross-onshore",
  cross: "cross-shore",
  "cross-off": "cross-offshore",
  offshore: "offshore",
};
/** The same in full, for a sentence. */
export const shoreWords = (shore: ShoreAngle | null | undefined) =>
  shore ? SHORE_WORDS[shore] : null;
