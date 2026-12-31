// The map's half of the weather mix (weatherMix.ts): the cloud and the rain of
// every weather run that has the hour, brought onto the grid of the run that
// leads it and averaged cell by cell, so the map and a place's own forecast
// say the same. Pure: src/rainData.ts reads the frames.
import type { BundleFrame } from "./variables";
import type { Grid } from "./weather";

/** The widest gap between two frames whose cloud is still read across. */
const MAX_GAP_MS = 6 * 3600000;

/**
 * The frames whose cloud makes a run's cloud at `time`, each with its share:
 * the frame at that time, or the two either side of it by how near each is.
 * Empty past either end of the run.
 */
export function cloudFramesAt(
  frames: readonly BundleFrame[],
  time: number,
): { frame: BundleFrame; weight: number }[] {
  const k = frames.findIndex((frame) => Date.parse(frame.validTime) >= time);
  if (k < 0) return [];
  const end = Date.parse(frames[k].validTime);
  if (end === time) return [{ frame: frames[k], weight: 1 }];
  if (k === 0) return [];
  const start = Date.parse(frames[k - 1].validTime);
  if (end - start > MAX_GAP_MS) return [];
  const t = (time - start) / (end - start);
  return [
    { frame: frames[k - 1], weight: 1 - t },
    { frame: frames[k], weight: t },
  ];
}

/** Fields on one grid added up, each times its weight; NaN where any is. */
export function weightedSum(
  fields: readonly { values: Float32Array; weight: number }[],
): Float32Array | null {
  if (!fields.length) return null;
  const out = new Float32Array(fields[0].values.length);
  for (const { values, weight } of fields)
    for (let i = 0; i < out.length; i++) out[i] += values[i] * weight;
  return out;
}

/** A field read onto another grid, bilinearly; NaN off its own grid. */
export function regrid(
  values: Float32Array,
  from: Grid,
  to: Grid,
): Float32Array {
  if (
    from.width === to.width &&
    from.height === to.height &&
    from.west === to.west &&
    from.north === to.north &&
    from.dx === to.dx &&
    from.dy === to.dy
  )
    return values;
  const out = new Float32Array(to.width * to.height).fill(NaN);
  // A cell on the edge may sit a rounding error off it.
  const SLACK = 1e-6;
  for (let row = 0; row < to.height; row++) {
    const y = (from.north - (to.north - row * to.dy)) / from.dy;
    if (y < -SLACK || y > from.height - 1 + SLACK) continue;
    const y0 = Math.min(from.height - 2, Math.max(0, Math.floor(y)));
    const ty = Math.min(1, Math.max(0, y - y0));
    for (let col = 0; col < to.width; col++) {
      const x = (to.west + col * to.dx - from.west) / from.dx;
      if (x < -SLACK || x > from.width - 1 + SLACK) continue;
      const x0 = Math.min(from.width - 2, Math.max(0, Math.floor(x)));
      const tx = Math.min(1, Math.max(0, x - x0));
      const i = y0 * from.width + x0;
      const j = i + from.width;
      out[row * to.width + col] =
        (values[i] * (1 - tx) + values[i + 1] * tx) * (1 - ty) +
        (values[j] * (1 - tx) + values[j + 1] * tx) * ty;
    }
  }
  return out;
}

/** The mean of fields on one grid, cell by cell, over those that know the cell. */
export function meanField(fields: readonly Float32Array[]): Float32Array {
  if (fields.length === 1) return fields[0];
  const out = new Float32Array(fields[0].length);
  for (let i = 0; i < out.length; i++) {
    let sum = 0;
    let known = 0;
    for (const field of fields)
      if (field[i] === field[i]) {
        sum += field[i];
        known++;
      }
    out[i] = known ? sum / known : NaN;
  }
  return out;
}
