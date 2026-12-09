/**
 * The wind the strip of hours is coloured with (src/TimeStrip.tsx): one
 * place's, or an area's, in knots for each of the strip's columns, and none
 * in the dark. Pure, so the rules are tested without a map
 * (stripWind.test.ts).
 */
import type { PlaceHour } from "./ratings";
import type { TideEvent } from "../force5/src/tides";

/** One place's wind at each column: its knots in daylight, none after dark. */
export function placeWind(
  hours: readonly PlaceHour[] | undefined,
): (number | null)[] {
  return (hours ?? []).map((hour) => (hour.daylight ? hour.windKn : null));
}

/**
 * An area's wind at each column: the middle one of its places' winds, so one
 * sheltered or one exposed place does not colour the whole strip. None where
 * most of the places are in the dark, or none has a wind.
 */
export function areaWind(
  hours: ReadonlyMap<string, readonly PlaceHour[]>,
  ids: readonly string[],
  count: number,
): (number | null)[] {
  const rows = ids.flatMap((id) => {
    const row = hours.get(id);
    return row ? [row] : [];
  });
  return Array.from({ length: count }, (_, at) => {
    const winds: number[] = [];
    let lit = 0;
    let known = 0;
    for (const row of rows) {
      const hour = row[at];
      if (!hour) continue;
      known++;
      if (hour.daylight) lit++;
      if (hour.windKn !== null) winds.push(hour.windKn);
    }
    if (!winds.length || lit * 2 < known) return null;
    winds.sort((a, b) => a - b);
    const mid = winds.length >> 1;
    return winds.length % 2 ? winds[mid] : (winds[mid - 1] + winds[mid]) / 2;
  });
}

/**
 * The tide's height at a time, from the high and low waters either side of
 * it: half a cosine from one to the next, as the water moves. Null outside
 * the waters known.
 */
export function tideHeight(
  tides: readonly TideEvent[],
  time: number,
): number | null {
  for (let i = 1; i < tides.length; i++) {
    const a = Date.parse(tides[i - 1].time);
    const b = Date.parse(tides[i].time);
    if (time < a || time > b || b <= a) continue;
    const share = (1 - Math.cos((Math.PI * (time - a)) / (b - a))) / 2;
    return (
      tides[i - 1].height + (tides[i].height - tides[i - 1].height) * share
    );
  }
  return null;
}
