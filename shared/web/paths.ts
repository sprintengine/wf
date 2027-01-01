// The path builders behind the site's smooth graphs: the chart's dock
// (src/chart.ts) and the day's wind (./WindGraph.tsx).

export interface Point2 {
  x: number;
  y: number;
}

/** Index runs of usable values, so a gap breaks a line instead of bridging it. */
export function valueRuns(values: readonly (number | null)[]): number[][] {
  const runs: number[][] = [];
  let run: number[] = [];
  values.forEach((value, index) => {
    if (value === null || !Number.isFinite(value)) {
      if (run.length) runs.push(run);
      run = [];
      return;
    }
    run.push(index);
  });
  if (run.length) runs.push(run);
  return runs;
}

export const round = (value: number) => Math.round(value * 100) / 100;

/**
 * Catmull-Rom through every point, emitted as cubic Béziers. The curve passes
 * through the data rather than near it, which matters when a reader compares a
 * line against a numeric cell in the same column.
 */
export function smoothPath(points: readonly Point2[]): string {
  if (!points.length) return "";
  let d = `M${round(points[0].x)} ${round(points[0].y)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i - 1] ?? points[i];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[i + 2] ?? p2;
    const c1x = p1.x + (p2.x - p0.x) / 6;
    const c1y = p1.y + (p2.y - p0.y) / 6;
    const c2x = p2.x - (p3.x - p1.x) / 6;
    const c2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C${round(c1x)} ${round(c1y)} ${round(c2x)} ${round(c2y)} ${round(p2.x)} ${round(p2.y)}`;
  }
  return d;
}

/** A band between a series and a flat baseline — the tide underlay's fill. */
export function areaPath(
  xs: readonly number[],
  values: readonly (number | null)[],
  y: (value: number) => number,
  baseline: number,
): string {
  return valueRuns(values)
    .map((run) => {
      const top = smoothPath(run.map((i) => ({ x: xs[i], y: y(values[i]!) })));
      const first = xs[run[0]];
      const last = xs[run[run.length - 1]];
      return `${top} L${round(last)} ${round(baseline)} L${round(first)} ${round(baseline)} Z`;
    })
    .join(" ");
}
