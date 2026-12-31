/**
 * Out to the water from a place on the shore, by what the map draws round it:
 * the middle of the ways with the most water in them. Null with none in sight.
 */
export const WAYS = 36;

export function seaward(
  /** How much of the way out in each of `WAYS` directions, from north, is water. */
  water: readonly number[],
): number | null {
  const most = Math.max(...water);
  if (!(most > 0)) return null;
  let east = 0;
  let north = 0;
  water.forEach((n, i) => {
    if (n < most * 0.6) return;
    const a = (i * 2 * Math.PI) / water.length;
    east += n * Math.sin(a);
    north += n * Math.cos(a);
  });
  // Water all round: no way is out.
  if (Math.hypot(east, north) < most) return null;
  return ((Math.atan2(east, north) * 180) / Math.PI + 360) % 360;
}
