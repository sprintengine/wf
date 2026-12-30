/** A route as a small drawing beside its session's figures. */
import type { Position, SharedLine } from "../shared/types.js";

const BOX = 100;
/** Points further from the last than this are drawn: about a pixel. */
const STEP = 1.2;

/**
 * An SVG path of the lines in a box 100 by 100, north up, in the middle of it
 * and as large as it goes.
 */
export function sketchOf(lines: readonly SharedLine[]): string {
  const all = lines.flatMap((line) => line.points);
  const across = Math.cos((all[0][1] * Math.PI) / 180);
  const flat = ([lon, lat]: Position) => [lon * across, -lat] as const;
  const xs = all.map((p) => flat(p)[0]);
  const ys = all.map((p) => flat(p)[1]);
  const least = (n: number[]) => n.reduce((a, b) => Math.min(a, b));
  const most = (n: number[]) => n.reduce((a, b) => Math.max(a, b));
  const [left, top] = [least(xs), least(ys)];
  const [wide, tall] = [most(xs) - left, most(ys) - top];
  const scale = BOX / (Math.max(wide, tall) || 1);
  const dx = (BOX - wide * scale) / 2;
  const dy = (BOX - tall * scale) / 2;
  let path = "";
  let last: readonly [number, number] | null = null;
  let end: Position | null = null;
  for (const { points } of lines) {
    points.forEach((point, i) => {
      const [x, y] = flat(point);
      const at = [(x - left) * scale + dx, (y - top) * scale + dy] as const;
      // The next line of an unbroken track starts where the last one ended.
      const joins =
        i > 0 || (end && end[0] === point[0] && end[1] === point[1]);
      const near = last && Math.hypot(at[0] - last[0], at[1] - last[1]) < STEP;
      if (joins && near) return;
      path += `${joins ? "L" : "M"}${at[0].toFixed(1)} ${at[1].toFixed(1)}`;
      last = at;
    });
    end = points.at(-1)!;
  }
  return path;
}
