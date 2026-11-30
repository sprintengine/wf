import { describe, expect, it } from "vitest";
import { SEA, WATER } from "./tileWater";
import type { Frame } from "./weather";
import { DEFAULT_WIND, parseWindLayers, washPixels } from "./windLayer";

describe("parseWindLayers", () => {
  it("reads the two layers as saved", () => {
    for (const wash of [true, false])
      for (const particles of [true, false])
        expect(
          parseWindLayers(JSON.stringify({ wash, particles }), "arrows"),
        ).toEqual({ wash, particles });
  });

  it("reads an older chart's style into the two layers", () => {
    expect(parseWindLayers(null, "ink")).toEqual({
      wash: false,
      particles: true,
    });
    // The coloured wind is the colour alone now: its lines are a layer to add.
    expect(parseWindLayers(null, "wash")).toEqual({
      wash: true,
      particles: false,
    });
    expect(parseWindLayers(null, "arrows")).toEqual({
      wash: true,
      particles: true,
    });
  });

  it("opens a first visit, or a store it cannot read, on the particles alone", () => {
    expect(DEFAULT_WIND).toEqual({ wash: false, particles: true });
    expect(parseWindLayers(null)).toEqual(DEFAULT_WIND);
    expect(parseWindLayers(null, "neon")).toEqual(DEFAULT_WIND);
    expect(parseWindLayers(null, "toString")).toEqual(DEFAULT_WIND);
    expect(parseWindLayers("{not json", "wash")).toEqual({
      wash: true,
      particles: false,
    });
    expect(parseWindLayers('{"wash":"yes","particles":true}')).toEqual(
      DEFAULT_WIND,
    );
    expect(parseWindLayers("null")).toEqual(DEFAULT_WIND);
  });

  it("hands back a copy, never the default itself", () => {
    expect(parseWindLayers(null)).not.toBe(DEFAULT_WIND);
  });
});

describe("a tile of the wash", () => {
  // A grid round Ireland, its wind 10 m/s from the west everywhere; the
  // field's sample says which level it was asked at.
  const grid = {
    west: -12,
    east: -4,
    north: 56,
    south: 50,
    dx: 0.025,
    dy: 0.025,
    width: 321,
    height: 241,
  } as Frame["grid"];
  const levels: number[] = [];
  const frame = {
    grid,
    field: {
      sample: (_lat: number, _lon: number, level?: number) => {
        levels.push(level ?? -1);
        return { u: 10, v: 0, gust: null };
      },
    },
  } as unknown as Pick<Frame, "grid" | "field">;
  // Well inside the grid, past its feathered edge.
  const box = { west: -9, east: -8, north: 54, south: 53 };
  const size = 8;
  const alphaAt = (pixels: Uint8ClampedArray, i: number) => pixels[i * 4 + 3];

  it("is strong on the basemap's water, fainter on its land, between where unknown", () => {
    const water = new Uint8Array(size * size);
    water[0] = WATER | SEA; // The sea.
    water[1] = WATER; // A lough: water too.
    // water[2]: land.
    const pixels = washPixels(frame, box, water, 1, size);
    expect(alphaAt(pixels, 0)).toBe(Math.round(0.92 * 255));
    expect(alphaAt(pixels, 1)).toBe(Math.round(0.92 * 255));
    expect(alphaAt(pixels, 2)).toBe(Math.round(0.5 * 255));
    const unknown = washPixels(frame, box, null, 1, size);
    expect(alphaAt(unknown, 0)).toBe(Math.round(0.7 * 255));
  });

  it("samples the wind at the tile's own level", () => {
    levels.length = 0;
    washPixels(frame, box, null, 2, size);
    expect(levels).toHaveLength(size * size);
    expect(new Set(levels)).toEqual(new Set([2]));
  });

  it("is clear where the field has no wind", () => {
    const empty = {
      grid,
      field: { sample: () => null },
    } as unknown as Pick<Frame, "grid" | "field">;
    expect(
      washPixels(empty, box, null, 0, size).every((value) => value === 0),
    ).toBe(true);
  });
});
