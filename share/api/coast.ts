/**
 * The water round an activity, for its picture (share/api/share.ts): the coast
 * the chart is drawn from, the water polygons in the basemap's vector tiles
 * (OpenFreeMap, from OpenStreetMap).
 */
import { VectorTile } from "@mapbox/vector-tile";
import { PbfReader } from "pbf";
import type { Bounds, Water } from "../shared/pictures.js";

const TILEJSON = "https://tiles.openfreemap.org/planet";
const LAST_ZOOM = 14;
/** All of it, or none: a chat does not wait long for a picture. */
const WAIT_MS = 2500;

/** Where a place is on the whole world's square, 0 to 1 each way. */
const across = (lon: number) => (lon + 180) / 360;
const down = (lat: number) =>
  (1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2;
const lonAt = (x: number) => x * 360 - 180;
const latAt = (y: number) =>
  (Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180) / Math.PI;

/** The closest zoom at which two tiles each way, at most, hold the box. */
export function tilesOf([west, south, east, north]: Bounds) {
  const wide = Math.max(across(east) - across(west), down(south) - down(north));
  const z = Math.min(LAST_ZOOM, Math.max(0, Math.floor(-Math.log2(wide))));
  const n = 2 ** z;
  const tiles: { z: number; x: number; y: number }[] = [];
  for (let x = Math.floor(across(west) * n); x <= across(east) * n; x++)
    for (let y = Math.floor(down(north) * n); y <= down(south) * n; y++)
      tiles.push({ z, x, y });
  return tiles;
}

/** The water in the box, or null where its coast could not be read. */
export async function waterIn(
  bounds: Bounds,
  get: typeof fetch,
): Promise<Water[] | null> {
  const signal = AbortSignal.timeout(WAIT_MS);
  const read = async (url: string) => {
    const res = await get(url, { signal });
    if (!res.ok) throw new Error(`${url} answered ${res.status}`);
    return res;
  };
  try {
    const { tiles } = (await (await read(TILEJSON)).json()) as {
      tiles: string[];
    };
    const found = await Promise.all(
      tilesOf(bounds).map(async ({ z, x, y }) => {
        const url = tiles[0]
          .replace("{z}", String(z))
          .replace("{x}", String(x))
          .replace("{y}", String(y));
        const bytes = new Uint8Array(await (await read(url)).arrayBuffer());
        return waterOf(bytes, z, x, y);
      }),
    );
    return found.flat();
  } catch {
    return null;
  }
}

function waterOf(bytes: Uint8Array, z: number, x: number, y: number): Water[] {
  const layer = new VectorTile(new PbfReader(bytes)).layers.water;
  const water: Water[] = [];
  for (let i = 0; layer && i < layer.length; i++) {
    const feature = layer.feature(i);
    if (feature.type !== 3) continue;
    const n = 2 ** z;
    const { extent } = layer;
    const rings = feature.loadGeometry();
    const place = (p: { x: number; y: number }) =>
      [lonAt((x + p.x / extent) / n), latAt((y + p.y / extent) / n)] as const;
    // A tile's edge cuts the water, and is no coast.
    const cut = (a: number, b: number) =>
      (a <= 0 && b <= 0) || (a >= extent && b >= extent);
    const coast: Water["coast"][number][] = [];
    for (const ring of rings) {
      let run: (readonly [number, number])[] = [];
      for (let k = 1; k < ring.length; k++) {
        const [a, b] = [ring[k - 1], ring[k]];
        if (cut(a.x, b.x) || cut(a.y, b.y)) run = [];
        else {
          if (!run.length) coast.push((run = [place(a)]));
          run.push(place(b));
        }
      }
    }
    water.push({
      sea: feature.properties.class === "ocean",
      rings: rings.map((ring) => ring.map(place)),
      coast,
    });
  }
  return water;
}
