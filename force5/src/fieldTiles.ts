// The chart's coloured fields drawn as map tiles: the coloured wind's wash
// (windLayer.ts) and the waves (waveLayer.ts).
//
// Each is a MapLibre raster source whose tiles are painted in the page, from
// the data it already holds, through the `wingfoil-field://` protocol
// (`fieldTile`, registered by WindMap.tsx beside `pmtiles://`). So MapLibre
// does what a picture of the view could not: it keeps the tiles it has drawn
// and draws them again at once when the rider pans or zooms back; it shows a
// tile's parent, scaled, while a zoom's new tiles are painted; and a tile is
// painted over one square of the map with that square's own coast
// (tileWater.ts), so neighbours always meet. There is no picture of the view
// to repaint when the camera settles, and nothing kept under it.
//
// A field's tiles are `wingfoil-field://<field>/<key>/{z}/{x}/{y}`, a new key
// for each thing they show: the frame (the model, its run and the hour), and
// for the waves the theme's colours too (`registerField`). A new hour gives a
// new key and the source's tiles are swapped for it (`showFieldTiles`,
// `setTiles`): MapLibre keeps each old tile on screen until its new one is
// painted, so a scrub never flashes blank, and an old tile still being
// painted gives way to the new one rather than landing after it (`fieldTile`).
//
// Painting runs on the main thread, one tile after another (`inTurn`), a few
// tiles at most before the page has a turn. A 256-pixel tile of the wash is
// 65,536 samples of the wind: 3–8 ms in a desktop browser, a tile of the
// waves 1–6 ms (measured in headless Chromium on the e2e site). A square's
// coast is read and filled once, when its basemap tile arrives, and kept.
import type { Map as MapLibreMap, RasterTileSource } from "maplibre-gl";
import type { TileId } from "./tileWater";

export type { TileId };

export const FIELD_PROTOCOL = "wingfoil-field";
/** CSS pixels a tile covers on the map, at its own zoom. */
export const TILE_SIZE = 512;
/** Pixels a side a tile is painted at: one to two CSS pixels. */
export const TILE_PIXELS = 256;
/** How long the painter works before letting the page have a turn, in ms. */
const BUDGET_MS = 12;

/** A box of the map, in degrees. */
export interface TileBox {
  west: number;
  east: number;
  north: number;
  south: number;
}

const latitude = (v: number) =>
  (Math.atan(Math.sinh(Math.PI * (1 - 2 * v))) * 180) / Math.PI;

/** The square a tile covers. */
export function tileBox({ z, x, y }: TileId): TileBox {
  const n = 2 ** z;
  return {
    west: (x / n) * 360 - 180,
    east: ((x + 1) / n) * 360 - 180,
    north: latitude(y / n),
    south: latitude((y + 1) / n),
  };
}

/**
 * A tile as the wind's tiles see a view (tiledField.ts, `MapView`): its box,
 * and CSS pixels per degree at its centre at its own zoom, the middle of the
 * zooms it is drawn at (MapLibre shows a raster tile from half a zoom below
 * its own to half a zoom above).
 */
export function tileView(tile: TileId) {
  const box = tileBox(tile);
  const pxPerLon = (TILE_SIZE * 2 ** tile.z) / 360;
  const centre = (box.north + box.south) / 2;
  return {
    ...box,
    pxPerLon,
    pxPerLat: pxPerLon / Math.cos((centre * Math.PI) / 180),
  };
}

/** Whether two boxes meet. */
export const overlaps = (a: TileBox, b: TileBox) =>
  a.west < b.east && b.west < a.east && a.south < b.north && b.south < a.north;

/* ---- painting, one tile at a time ---- */

const queue: (() => void)[] = [];
let pumping = false;

function pump() {
  const start = performance.now();
  while (queue.length && performance.now() - start < BUDGET_MS)
    queue.shift()!();
  if (queue.length) setTimeout(pump, 0);
  else pumping = false;
}

/**
 * Run `paint` when the tiles asked for before it have been: a burst of tiles
 * is painted a few at a time, the page drawing a frame between.
 */
export function inTurn<T>(paint: () => T): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    queue.push(() => {
      try {
        resolve(paint());
      } catch (error) {
        reject(error);
      }
    });
    if (!pumping) {
      pumping = true;
      setTimeout(pump, 0);
    }
  });
}

/* ---- the fields' painters ---- */

/**
 * Paints one tile: RGBA, `TILE_PIXELS` a side, or null for nothing there.
 * `stale` says a newer tile of the same square has been asked for since, so
 * the painter can stop and leave it to that one.
 */
export type Painter = (
  tile: TileId,
  stale: () => boolean,
) => Promise<Uint8ClampedArray | null>;

const painters = new Map<string, { painter: Painter; map: MapLibreMap }>();
let keys = 0;

/** The tile URL for a field drawn by `painter`: a new key every time. */
export function registerField(
  map: MapLibreMap,
  field: string,
  painter: Painter,
): string {
  const key = `${field}/${(++keys).toString(36)}`;
  painters.set(key, { painter, map });
  return `${FIELD_PROTOCOL}://${key}/{z}/{x}/{y}`;
}

/** Forget the painter of a field's tile URL, once the source has a newer one. */
export function releaseField(url: string) {
  const found = parse(url);
  if (found) painters.delete(found.key);
}

function parse(url: string) {
  const found = new RegExp(
    `^${FIELD_PROTOCOL}://(([^/]+)/[^/]+)/(\\d+)/(\\d+)/(\\d+)`,
  ).exec(url);
  if (!found) return null;
  const [, key, field, z, x, y] = found;
  return { key, field, tile: { z: +z, x: +x, y: +y } };
}

/** How many tiles each map has painted, on its box: for the page's own tests. */
function counted(map: MapLibreMap) {
  const box = map.getContainer();
  box.dataset.tilesPainted = String(Number(box.dataset.tilesPainted ?? 0) + 1);
}

type Painted = ImageBitmap | null;
/**
 * The requests for one field's square still answering, and the latest of
 * them, which an older one gives way to.
 */
interface Square {
  pending: number;
  seq: number;
  latest: Promise<Painted>;
}
const squares = new Map<string, Square>();
const EMPTY = { data: new ArrayBuffer(0) };

/**
 * The protocol's handler: one tile of a field, painted. An empty answer is a
 * tile with nothing on it (MapLibre draws it clear).
 *
 * A new hour asks for every tile on screen again under a new key without
 * cancelling the old requests, and whichever answers last is drawn. So a
 * request for a square asked for again since stops painting and answers with
 * the newer tile, and an old hour can never land over a new one.
 */
export async function fieldTile(
  params: { url: string },
  abort: AbortController,
): Promise<{ data: ImageBitmap | ArrayBuffer }> {
  const found = parse(params.url);
  const entry = found && painters.get(found.key);
  if (!found || !entry) return EMPTY;
  const id = `${found.field}/${found.tile.z}/${found.tile.x}/${found.tile.y}`;
  let square = squares.get(id);
  if (!square) {
    square = { pending: 0, seq: 0, latest: Promise.resolve(null) };
    squares.set(id, square);
  }
  const own = square;
  const seq = ++own.seq;
  own.pending++;
  const stale = () => own.seq !== seq;
  const mine = (async () => {
    // A painter that fails leaves the square clear rather than errored.
    const pixels = await entry.painter(found.tile, stale).catch(() => null);
    if (!pixels || stale() || abort.signal.aborted) return null;
    counted(entry.map);
    // Painted afresh into its own buffer, never a shared one.
    const data = pixels as Uint8ClampedArray<ArrayBuffer>;
    return createImageBitmap(new ImageData(data, TILE_PIXELS, TILE_PIXELS));
  })();
  own.latest = mine;
  try {
    let current = mine;
    let image = await current;
    // Asked for again meanwhile: the newer tile is what this one shows.
    while (own.latest !== current) {
      current = own.latest;
      image = await current;
    }
    return image ? { data: image } : EMPTY;
  } finally {
    if (--own.pending === 0 && squares.get(id) === own) squares.delete(id);
  }
}

/* ---- the source and its layer ---- */

/**
 * Show the field `id`, a raster source of tiles from `url` and a layer of the
 * same id, made the first time before `before`; a new `url` swaps its tiles.
 */
export function showFieldTiles(
  map: MapLibreMap,
  id: string,
  url: string,
  before?: string,
) {
  const source = map.getSource(id) as RasterTileSource | undefined;
  if (!source)
    map.addSource(id, { type: "raster", tiles: [url], tileSize: TILE_SIZE });
  else if (source.tiles?.[0] !== url) source.setTiles([url]);
  if (!map.getLayer(id))
    map.addLayer(
      {
        id,
        type: "raster",
        source: id,
        paint: {
          "raster-opacity": 1,
          "raster-fade-duration": 0,
          "raster-resampling": "linear",
        },
      },
      before && map.getLayer(before) ? before : undefined,
    );
  map.setLayoutProperty(id, "visibility", "visible");
}

/** Hide the field `id`, its tiles kept for the next time it is shown. */
export function hideFieldTiles(map: MapLibreMap, id: string) {
  if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", "none");
}
