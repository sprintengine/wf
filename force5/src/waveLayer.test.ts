import { describe, expect, it, vi } from "vitest";
import type { Map as MapLibreMap } from "maplibre-gl";
import { TILE_PIXELS, tileBox } from "./fieldTiles";
import { SEA, WATER } from "./tileWater";
import {
  SHORE_LAND,
  SHORE_SEA,
  SHORE_UNKNOWN,
  waveRamp,
  type WaveView,
} from "./waveField";
import { shoreOf, wavePainter } from "./waveLayer";

/** The basemap's water for any tile: the sea in its west half, land in its east. */
vi.mock("./tileWater", async (actual) => {
  const real = await actual<typeof import("./tileWater")>();
  return {
    ...real,
    waterInTile: async (_map: unknown, _tile: unknown, size: number) => {
      const mask = new Uint8Array(size * size);
      for (let row = 0; row < size; row++)
        for (let col = 0; col < size / 2; col++)
          mask[row * size + col] = real.WATER | real.SEA;
      return mask;
    },
  };
});

describe("the waves' shore in a tile", () => {
  it("is the sea where the basemap's sea is, land elsewhere, unknown without it", () => {
    const water = new Uint8Array([WATER | SEA, WATER, 0, 0]);
    expect([...shoreOf(water, 2)]).toEqual([
      SHORE_SEA,
      SHORE_LAND, // A lough is not the sea.
      SHORE_LAND,
      SHORE_LAND,
    ]);
    expect([...shoreOf(null, 2)]).toEqual(Array(4).fill(SHORE_UNKNOWN));
  });
});

describe("a tile of the waves", () => {
  // A tile off Galway at zoom 8, and a grid of 2 m waves over all of it,
  // as if the model solved the sea and the land alike.
  const tile = { z: 8, x: 121, y: 83 };
  const box = tileBox(tile);
  const grid = {
    west: box.west - 2,
    east: box.east + 2,
    north: box.north + 2,
    south: box.south - 2,
    dx: 0.25,
    dy: 0.25,
    width: Math.round((box.east - box.west + 4) / 0.25) + 1,
    height: Math.round((box.north - box.south + 4) / 0.25) + 1,
  };
  const view: WaveView = {
    key: "test",
    grid,
    heights: new Float32Array(grid.width * grid.height).fill(2),
    time: 0,
    coastReachKm: 40,
  };
  const ramp = waveRamp(() => "#3080c0");
  const map = {} as MapLibreMap;

  it("colours the sea and stops at the basemap's coast", async () => {
    const pixels = (await wavePainter(map, view, ramp)(tile, () => false))!;
    const alpha = (col: number) =>
      pixels[((TILE_PIXELS / 2) * TILE_PIXELS + col) * 4 + 3];
    expect(alpha(10)).toBeGreaterThan(200);
    expect(alpha(TILE_PIXELS / 2 - 1)).toBeGreaterThan(200);
    expect(alpha(TILE_PIXELS / 2)).toBe(0);
    expect(alpha(TILE_PIXELS - 10)).toBe(0);
  });

  it("paints nothing off the model's grid, and nothing once a newer tile is asked for", async () => {
    const far = { z: 8, x: 10, y: 10 };
    expect(await wavePainter(map, view, ramp)(far, () => false)).toBeNull();
    expect(await wavePainter(map, view, ramp)(tile, () => true)).toBeNull();
  });
});
