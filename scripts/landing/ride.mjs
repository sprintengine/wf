// A made-up ride for the landing page's pictures (./shots.mjs): an hour and a
// bit of reaching across the wind, fix by fix, as a watch records one. It has
// jibes, a few tacks, falls, lulls and gusts, and comes out the same each time.

/** Numbers from 0 to 1 that are the same on every run. */
function seeded(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const RAD = Math.PI / 180;
const turned = (from, to) => ((to - from + 540) % 360) - 180;

/**
 * The fixes, one a second: { lat, lon, time }. `wind` is where it blows from,
 * in degrees; the reaches run about `reach` metres either side of `middle`.
 */
export function ride({
  start,
  middle,
  wind,
  reach = 440,
  minutes = 74,
  time,
  seed = 7,
}) {
  const random = seeded(seed);
  const spread = (by) => (random() + random() + random() - 1.5) * by;
  const across = 111195 * Math.cos(middle.lat * RAD);
  const metres = (at) => [
    (at.lon - middle.lon) * across,
    (at.lat - middle.lat) * 111195,
  ];
  const place = ([x, y]) => ({
    lon: middle.lon + (x + spread(0.8)) / across,
    lat: middle.lat + (y + spread(0.8)) / 111195,
  });
  // Along the reach, and up the wind.
  const up = [Math.sin(wind * RAD), Math.cos(wind * RAD)];
  const along = [up[1], -up[0]];
  const target = (side) => {
    const far = side * reach * (0.55 + random() * 0.75);
    const high = spread(240);
    return [along[0] * far + up[0] * high, along[1] * far + up[1] * high];
  };
  let at = metres(start);
  let side = random() < 0.5 ? -1 : 1;
  let to = target(side);
  let heading = Math.atan2(to[0] - at[0], to[1] - at[1]) / RAD;
  let speed = 2;
  let gust = 0;
  let wander = 0;
  let fallen = 25;
  let turn = 0;
  const fixes = [];
  const seconds = minutes * 60;
  for (let s = 0; s < seconds; s++) {
    fixes.push({ ...place(at), time: time + s * 1000 });
    gust = gust * 0.985 + spread(0.55);
    wander = wander * 0.95 + spread(2.6);
    const home = seconds - s < 150;
    const aim = home ? metres(start) : to;
    const gap = Math.hypot(aim[0] - at[0], aim[1] - at[1]);
    if (fallen > 0) {
      // In the water: drifting down the wind, then up on the foil again.
      fallen--;
      speed += (1.1 - speed) * 0.4;
      at = [
        at[0] - up[0] * 0.35 + spread(0.5),
        at[1] - up[1] * 0.35 + spread(0.5),
      ];
      continue;
    }
    if (turn) {
      const step =
        Math.sign(turn) * Math.min(Math.abs(turn), 15 + random() * 6);
      heading += step;
      turn -= step;
      speed += (10.5 - speed) * 0.12;
      if (random() < 0.013) {
        fallen = 14 + Math.floor(random() * 40);
      }
    } else {
      let want = Math.atan2(aim[0] - at[0], aim[1] - at[1]) / RAD;
      // Nobody rides straight into the wind.
      const off = turned(wind, want);
      if (Math.abs(off) < 52) want = wind + (off < 0 ? -52 : 52);
      heading += Math.max(-4, Math.min(4, turned(heading, want) * 0.12));
      const angle = Math.abs(turned(wind, heading));
      // Fastest a little down from across the wind.
      const best = 16.2 - Math.abs(angle - 105) * 0.055 + gust;
      speed += (best - speed) * 0.07;
      if (random() < 0.0012) fallen = 12 + Math.floor(random() * 35);
      // As far along the reach as this one goes.
      const run = ([x, y]) => (x * along[0] + y * along[1]) * side;
      if (!home && (gap < 30 || run(at) > run(to) - 20)) {
        side = -side;
        // Never one so close that it would be circled.
        do to = target(side);
        while (Math.hypot(to[0] - at[0], to[1] - at[1]) < reach * 0.9);
        const next = Math.atan2(to[0] - at[0], to[1] - at[1]) / RAD;
        const upwind = Math.abs(turned(wind, next)) < 80;
        const way = turned(heading, next);
        // Round with the wind behind, or through it to gain ground.
        const tack = upwind && random() < 0.45;
        const through = turned(heading, wind) * way > 0;
        turn = through === tack ? way : way - Math.sign(way) * 360;
      }
    }
    if (home && gap < 25) break;
    const course = (heading + wander) * RAD;
    const pace = Math.max(0.4, speed) / 1.943844;
    at = [at[0] + Math.sin(course) * pace, at[1] + Math.cos(course) * pace];
  }
  return fixes;
}
