import { irishDay } from "./fixtures";

/** A line up and down the bay, `km` long, `turns` jibes in it. */
export function track(km: number, west = -6.1) {
  const [south, north] = [53.3, 53.36];
  const leg = (north - south) * 111.2;
  const points: [number, number][] = [];
  for (let gone = 0; gone <= km; gone += 0.25) {
    const along = (gone / leg) % 2;
    points.push([
      west + gone * 0.0005,
      south + (north - south) * (along > 1 ? 2 - along : along),
    ]);
  }
  return [{ band: 1, points }];
}
export const ride = (km: number, topKnots: number, more = {}) => ({
  day: irishDay(),
  km,
  minutes: Math.ceil((km / 15) * 60),
  topKnots,
  jibes: Math.round(km),
  published: true,
  onMap: false,
  lines: track(km),
  ...more,
});
