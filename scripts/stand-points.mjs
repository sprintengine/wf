#!/usr/bin/env node
/**
 * Where to stand to film each spot: on the shore, at the edge of the water, as
 * a spot's own point may be out on it. Read off the basemap's water
 * (water-tiles.mjs) into data/locations/stand-points.json, which the spot page's
 * "Help us out" sends riders to.
 *
 *   npm run spots:stand
 *
 * A place somebody has stood and found good goes in that file's `found`, which
 * this leaves as it is and which wins.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { isWater, offset } from "./water-tiles.mjs";

const FILE = "data/locations/stand-points.json";
const read = (file) => JSON.parse(readFileSync(file, "utf8"));

const STEP = 10;
/** How far from the spot's point to look for the shore, metres. */
const REACH = 600;
const WIDE_REACH = 2000;
/** Back from the line the water comes up to, where it is dry. */
const BACK = 10;

/** The last dry step from `spot` towards the water on `bearing`, or null. */
async function shoreAlong(spot, bearing) {
  const water = async (m) => isWater(...offset(spot.lat, spot.lon, bearing, m));
  const afloat = await water(0);
  for (let m = STEP; m <= REACH; m += STEP) {
    if (afloat && !(await water(-m))) return -m - BACK;
    if (!afloat && (await water(m))) return m - STEP - BACK;
  }
  return null;
}

/** The nearest dry ground to a spot out on the water. */
async function nearestShore(spot) {
  for (let m = STEP; m <= WIDE_REACH; m += STEP)
    for (let bearing = 0; bearing < 360; bearing += 15)
      if (!(await isWater(...offset(spot.lat, spot.lon, bearing, m))))
        return { bearing, metres: m + BACK };
  return null;
}

const shore = read("data/locations/shore-facing.json");
const onWater = new Set(shore.onWater);
const facingOf = (id) =>
  onWater.has(id)
    ? null
    : id in shore.overrides
      ? shore.overrides[id]
      : (shore.places[id]?.facing ?? null);

const before = read(FILE);
const points = {};
for (const spot of read("public/riding-locations.json")) {
  const facing = facingOf(spot.id);
  let at = null;
  if (facing !== null) {
    const metres = await shoreAlong(spot, facing);
    if (metres !== null) at = offset(spot.lat, spot.lon, facing, metres);
  }
  if (!at && (await isWater(spot.lat, spot.lon))) {
    const near = await nearestShore(spot);
    if (near) at = offset(spot.lat, spot.lon, near.bearing, near.metres);
  }
  if (at) points[spot.id] = at.map((v) => Number(v.toFixed(5)));
  else console.log(`${spot.id}: its own point stands`);
}
writeFileSync(FILE, `${JSON.stringify({ ...before, points }, null, 2)}\n`);
console.log(`${Object.keys(points).length} places to stand`);
