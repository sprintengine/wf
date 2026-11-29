// The basemap's own water inside one map tile, for a field drawn in tiles
// (fieldTiles.ts) and kept off the land: the coloured wind's wash
// (windLayer.ts) fainter there, the waves (waveLayer.ts) not at all.
//
// Read from the basemap's vector tile for the same square (the chart's style,
// chartStyle.ts: the land is its background, the water a fill from the
// `water` layer, so there are only water polygons to read), not from what is
// on screen: a tile is painted once and kept by MapLibre, so its coast must
// not depend on which of the chart's tiles happened to be loaded when it was
// asked for. The basemap's tile is the one MapLibre reads itself for the
// chart, so the browser usually has it in its cache already; past the
// basemap's last zoom its square is cut from the last zoom's tile.
//
// Kept per square, both masks in one byte a pixel (`WATER`, `SEA`): 64 KB a
// tile at 256 pixels, `KEPT` of them, shared by the wind and the waves and
// across hours and themes.
import { VectorTile } from "@mapbox/vector-tile";
import { PbfReader } from "pbf";
import type { Map as MapLibreMap } from "maplibre-gl";

/** A map tile: zoom, column, row, as MapLibre numbers them. */
export interface TileId {
  z: number;
  x: number;
  y: number;
}

/** Bits of a mask's pixel: any water the basemap draws, and the sea alone. */
export const WATER = 1;
export const SEA = 2;

/** OpenStreetMap's sea, in the tiles' `water` layer: not a lough or a river. */
export const isSea = (properties: Record<string, unknown>) =>
  properties.class === "ocean";

/** Squares kept, most recently used last. */
const KEPT = 64;
/** How long a tile waits for the basemap's own tiles to be known, in ms. */
const BASEMAP_WAIT_MS = 8000;

/** The basemap's tile URLs and its last zoom, as its TileJSON gives them. */
export interface Basemap {
  tiles: string[];
  maxzoom: number;
}

const basemaps = new WeakMap<MapLibreMap, Promise<Basemap | null>>();
const kept = new Map<string, Promise<Uint8Array | null>>();

/**
 * The basemap's tiles, once its TileJSON is in; null when it does not come
 * (no connection): then a tile is painted with its coast unknown.
 */
export function basemapOf(map: MapLibreMap): Promise<Basemap | null> {
  const known = basemaps.get(map);
  if (known) return known;
  const found = new Promise<Basemap | null>((resolve) => {
    let timer = 0;
    const check = () => {
      const source = map.getSource("omt") as
        { tiles?: string[]; maxzoom?: number } | undefined;
      if (!source?.tiles?.length) return;
      map.off("sourcedata", check);
      window.clearTimeout(timer);
      resolve({ tiles: source.tiles, maxzoom: source.maxzoom ?? 14 });
    };
    timer = window.setTimeout(() => {
      map.off("sourcedata", check);
      // Not kept: the next tile asks again.
      basemaps.delete(map);
      resolve(null);
    }, BASEMAP_WAIT_MS);
    map.on("sourcedata", check);
    check();
  });
  basemaps.set(map, found);
  return found;
}

/**
 * The basemap tile holding `tile`: the same square up to the basemap's last
 * zoom, past it the last zoom's tile, with where the square lies inside it
 * (`scale` squares across, `dx`, `dy` from its corner).
 */
export function basemapTileFor(tile: TileId, maxzoom: number) {
  const up = Math.max(0, tile.z - maxzoom);
  return {
    z: tile.z - up,
    x: tile.x >> up,
    y: tile.y >> up,
    scale: 2 ** up,
    dx: tile.x - ((tile.x >> up) << up),
    dy: tile.y - ((tile.y >> up) << up),
  };
}

/** A basemap tile's URL from its template. */
export const basemapUrl = (template: string, z: number, x: number, y: number) =>
  template
    .replace("{z}", String(z))
    .replace("{x}", String(x))
    .replace("{y}", String(y));

/** A water polygon's rings, in its tile's units, and whether it is the sea. */
export interface WaterShape {
  rings: { x: number; y: number }[][];
  extent: number;
  sea: boolean;
}

/** The `water` layer's polygons of a basemap tile's bytes. */
export function waterShapes(bytes: ArrayBuffer | Uint8Array): WaterShape[] {
  const layer = new VectorTile(new PbfReader(new Uint8Array(bytes))).layers
    .water;
  const shapes: WaterShape[] = [];
  for (let i = 0; layer && i < layer.length; i++) {
    const feature = layer.feature(i);
    if (feature.type !== 3) continue;
    shapes.push({
      rings: feature.loadGeometry(),
      extent: layer.extent,
      sea: isSea(feature.properties),
    });
  }
  return shapes;
}

let canvas: HTMLCanvasElement | OffscreenCanvas | null = null;

/**
 * The shapes filled into a `size`-pixel square: per pixel, `WATER` where any
 * water lies, and `SEA` too where the sea does. The square is `scale` of
 * its tile's across, `dx`, `dy` from its corner (a tile past the basemap's
 * last zoom).
 */
export function rasterise(
  shapes: WaterShape[],
  size: number,
  { scale = 1, dx = 0, dy = 0 } = {},
): Uint8Array {
  canvas ??=
    typeof OffscreenCanvas === "function"
      ? new OffscreenCanvas(size, size)
      : document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d", { willReadFrequently: true }) as
    CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
  const mask = new Uint8Array(size * size);
  const fill = (keep: (shape: WaterShape) => boolean, bit: number) => {
    context.clearRect(0, 0, size, size);
    context.fillStyle = "#000";
    context.beginPath();
    let any = false;
    for (const shape of shapes) {
      if (!keep(shape)) continue;
      any = true;
      const k = (scale * size) / shape.extent;
      for (const ring of shape.rings) {
        ring.forEach((point, i) => {
          const px = point.x * k - dx * size;
          const py = point.y * k - dy * size;
          if (i) context.lineTo(px, py);
          else context.moveTo(px, py);
        });
        context.closePath();
      }
    }
    if (!any) return;
    // Non-zero, not even-odd: a polygon's holes wind the other way, and its
    // rings run on into the tile's buffer past the square's edge.
    context.fill("nonzero");
    const alpha = context.getImageData(0, 0, size, size).data;
    for (let i = 0; i < mask.length; i++)
      if (alpha[i * 4 + 3] > 127) mask[i] |= bit;
  };
  fill(() => true, WATER);
  fill((shape) => shape.sea, SEA);
  return mask;
}

/**
 * The basemap's water over `tile` at `size` pixels a side, as `rasterise`
 * gives it; null where it cannot be read (no basemap, or its tile failed),
 * and the field is then painted with its coast unknown.
 */
export function waterInTile(
  map: MapLibreMap,
  tile: TileId,
  size: number,
): Promise<Uint8Array | null> {
  const id = `${tile.z}/${tile.x}/${tile.y}/${size}`;
  const known = kept.get(id);
  if (known) {
    kept.delete(id);
    kept.set(id, known);
    return known;
  }
  const reading = basemapOf(map).then(async (basemap) => {
    if (!basemap) return null;
    const from = basemapTileFor(tile, basemap.maxzoom);
    try {
      const response = await fetch(
        basemapUrl(basemap.tiles[0], from.z, from.x, from.y),
      );
      if (!response.ok || response.status === 204) return null;
      const bytes = await response.arrayBuffer();
      // An empty tile says nothing of land or sea.
      if (!bytes.byteLength) return null;
      return rasterise(waterShapes(bytes), size, from);
    } catch {
      return null;
    }
  });
  kept.set(id, reading);
  reading.then((mask) => {
    // A square that could not be read is asked for again next time.
    if (!mask && kept.get(id) === reading) kept.delete(id);
  });
  for (const key of kept.keys()) {
    if (kept.size <= KEPT) break;
    kept.delete(key);
  }
  return reading;
}

/** For tests: forget every square. */
export function clearTileWater() {
  kept.clear();
}
