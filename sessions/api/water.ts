/**
 * Whether a track was ridden on water, by the map's own coast: the water
 * polygons in the basemap's vector tiles (OpenFreeMap, from OpenStreetMap),
 * which the chart is drawn from. A watch left running on the drive home is
 * the usual way for a track to be on land, and the fastest part of it.
 *
 * A beach the tide covers is water here, and so is a lake. It says nothing of
 * what was ridden: a boat is on the water too.
 */
import { VectorTile } from "@mapbox/vector-tile";
import { PbfReader } from "pbf";
import type { Position, SharedLine } from "../shared/types.js";

/** Null when the coast could not be read just now. */
export type OnWater = (lines: readonly SharedLine[]) => Promise<boolean | null>;

/** Whether a place is water. Null when its tile could not be read. */
export type WaterAt = (at: Position) => Promise<boolean | null>;

/** How often along the line the coast is asked. */
const EVERY_METRES = 50;
/** On land for longer than this at a stretch is a road, not a sandbank. */
const LAND_METRES = 400;
/** And this much of the whole has to be on the water. */
const WATER_SHARE = 0.85;

const METRES_A_DEGREE = 111_195;
const metresBetween = (a: Position, b: Position) =>
  METRES_A_DEGREE *
  Math.hypot((b[0] - a[0]) * Math.cos((a[1] * Math.PI) / 180), b[1] - a[1]);

export function onWaterBy(waterAt: WaterAt): OnWater {
  return async (lines) => {
    let water = 0;
    let land = 0;
    let stretch = 0;
    let end: Position | null = null;
    for (const { points } of lines) {
      // A new piece of the track: what was between them was not recorded.
      if (!end || metresBetween(end, points[0]) > EVERY_METRES) stretch = 0;
      for (let i = 1; i < points.length; i++) {
        const [a, b] = [points[i - 1], points[i]];
        const metres = metresBetween(a, b);
        const steps = Math.max(1, Math.ceil(metres / EVERY_METRES));
        for (let step = 0; step < steps; step++) {
          const share = (step + 0.5) / steps;
          const wet = await waterAt([
            a[0] + (b[0] - a[0]) * share,
            a[1] + (b[1] - a[1]) * share,
          ]);
          if (wet === null) return null;
          if (wet) [water, stretch] = [water + metres / steps, 0];
          else {
            land += metres / steps;
            stretch += metres / steps;
            if (stretch > LAND_METRES) return false;
          }
        }
      }
      end = points.at(-1)!;
    }
    return water >= (water + land) * WATER_SHARE;
  };
}

const TILEJSON = "https://tiles.openfreemap.org/planet";
const ZOOM = 12;
/** Tiles kept, most recently used last: a rider's own water, again and again. */
const KEPT = 200;
/** The tiles' address has the day they were made in it. */
const ADDRESS_MS = 6 * 3600 * 1000;
const WAIT_MS = 8000;

type Ring = { x: number; y: number }[];
/** The polygons' rings, in shares of the tile. */
type Water = Ring[];

/** Inside, by the even-odd rule: a hole is a ring too. */
function inside(rings: Water, x: number, y: number): boolean {
  let odd = false;
  for (const ring of rings)
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [a, b] = [ring[i], ring[j]];
      if (
        a.y > y !== b.y > y &&
        x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x
      )
        odd = !odd;
    }
  return odd;
}

export function basemapWater(get: typeof fetch = fetch): WaterAt {
  const kept = new Map<string, Promise<Water[] | null>>();
  let address: { template: string; until: number } | null = null;
  const read = async (url: string) => {
    const res = await get(url, { signal: AbortSignal.timeout(WAIT_MS) });
    if (!res.ok) throw new Error(`${url} answered ${res.status}`);
    return res;
  };
  const tile = async (x: number, y: number): Promise<Water[] | null> => {
    try {
      if (!address || address.until < Date.now()) {
        const { tiles } = (await (await read(TILEJSON)).json()) as {
          tiles: string[];
        };
        address = { template: tiles[0], until: Date.now() + ADDRESS_MS };
      }
      const url = address.template
        .replace("{z}", String(ZOOM))
        .replace("{x}", String(x))
        .replace("{y}", String(y));
      const bytes = await (await read(url)).arrayBuffer();
      const layer = new VectorTile(new PbfReader(new Uint8Array(bytes))).layers
        .water;
      const shapes: Water[] = [];
      for (let i = 0; layer && i < layer.length; i++) {
        const feature = layer.feature(i);
        if (feature.type !== 3) continue;
        shapes.push(
          feature.loadGeometry().map((ring) =>
            ring.map((p) => ({
              x: p.x / layer.extent,
              y: p.y / layer.extent,
            })),
          ),
        );
      }
      return shapes;
    } catch (error) {
      console.error("sessions: the coast could not be read", error);
      address = null;
      return null;
    }
  };
  return async ([lon, lat]) => {
    const across = 2 ** ZOOM;
    const rad = (lat * Math.PI) / 180;
    const x = ((lon + 180) / 360) * across;
    const y = ((1 - Math.asinh(Math.tan(rad)) / Math.PI) / 2) * across;
    const key = `${Math.floor(x)}/${Math.floor(y)}`;
    let found = kept.get(key);
    kept.delete(key);
    found ??= tile(Math.floor(x), Math.floor(y));
    kept.set(key, found);
    if (kept.size > KEPT) kept.delete(kept.keys().next().value!);
    const water = await found;
    if (!water) {
      // One that could not be read is asked for again next time.
      kept.delete(key);
      return null;
    }
    return water.some((rings) => inside(rings, x % 1, y % 1));
  };
}
