// The Waves field on the chart: the wave height on the sea at the hour shown
// (force5/src/waveField.ts), drawn in map tiles (fieldTiles.ts) under the
// chart's ink (imageLayer.ts, `underInk`). Loaded by WindMap.tsx the first
// time the field has anything to draw.
//
// Each tile is painted once for its frame and the theme's colours, and kept
// by MapLibre: panning or zooming back shows it again at once. The heights
// carried to the coast are kept to the sea the chart draws, read from the
// basemap's own water for the tile's square (tileWater.ts), so the colour
// stops at the coast in every tile, whatever is on screen when it is painted.
import type { Map as MapLibreMap } from "maplibre-gl";
import { showImage, underInk } from "./imageLayer";
import { WAVE_STOPS } from "./fieldStops";
import {
  hideFieldTiles,
  inTurn,
  overlaps,
  registerField,
  releaseField,
  showFieldTiles,
  tileBox,
  TILE_PIXELS,
  type Painter,
} from "./fieldTiles";
import { SEA, waterInTile } from "./tileWater";
import {
  carryToCoast,
  SHORE_LAND,
  SHORE_SEA,
  SHORE_UNKNOWN,
  waveImage,
  waveRamp,
  type WaveRamp,
  type WaveView,
} from "./waveField";

export const WAVE_LAYER = "waves";

interface Shown {
  /** What the tiles show: the frame and the theme's colours. */
  frame: string;
  /** Their URL, keyed by it (fieldTiles.ts). */
  url: string;
}

const shown = new WeakMap<MapLibreMap, Shown>();
/** Each frame's heights carried to the coast, worked out once. */
const carried = new WeakMap<Float32Array, Float32Array>();

/** Says on the map's box which frame it draws, for the page's own tests. */
function mark(map: MapLibreMap, view: WaveView | null) {
  const box = map.getContainer();
  if (view) box.dataset.waves = new Date(view.time).toISOString();
  else delete box.dataset.waves;
}

/** The basemap's water as the waves' shore: its sea, its land, or unknown. */
export function shoreOf(water: Uint8Array | null, size = TILE_PIXELS) {
  const shore = new Uint8Array(size * size).fill(SHORE_UNKNOWN);
  if (water)
    for (let i = 0; i < shore.length; i++)
      shore[i] = water[i] & SEA ? SHORE_SEA : SHORE_LAND;
  return shore;
}

/** The tiles of one frame in one theme's colours. */
export function wavePainter(
  map: MapLibreMap,
  view: WaveView,
  ramp: WaveRamp,
): Painter {
  const grid = view.grid;
  return async (tile, stale) => {
    const box = tileBox(tile);
    if (!overlaps(box, grid)) return null;
    const water = await waterInTile(map, tile, TILE_PIXELS);
    if (stale()) return null;
    return inTurn(() => {
      if (stale()) return null;
      let filled = carried.get(view.heights);
      if (!filled) {
        filled = carryToCoast(grid, view.heights, view.coastReachKm);
        carried.set(view.heights, filled);
      }
      return waveImage(grid, view.heights, ramp, 2, {
        box: { ...box, width: TILE_PIXELS, height: TILE_PIXELS },
        carried: filled,
        shore: shoreOf(water),
      }).data;
    });
  };
}

/**
 * Draw the frame. Its tiles are painted afresh for a new frame or new
 * colours (the wave height's ramp is re-themed); shown again as they were,
 * they are MapLibre's to keep.
 */
export function drawWaves(map: MapLibreMap, view: WaveView) {
  const style = getComputedStyle(map.getContainer());
  const read = (token: string) => style.getPropertyValue(token);
  const frame = [view.key, ...WAVE_STOPS.map(({ token }) => read(token))].join(
    "|",
  );
  let state = shown.get(map);
  if (state?.frame !== frame) {
    if (state) releaseField(state.url);
    state = {
      frame,
      url: registerField(map, "waves", wavePainter(map, view, waveRamp(read))),
    };
    shown.set(map, state);
  }
  showFieldTiles(map, WAVE_LAYER, state.url, underInk(map));
  // Kept under the ink as layers are added round it.
  showImage(map, WAVE_LAYER);
  mark(map, view);
}

export function hideWaves(map: MapLibreMap) {
  hideFieldTiles(map, WAVE_LAYER);
  mark(map, null);
}
