import { PbfWriter } from "pbf";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  basemapTileFor,
  basemapUrl,
  clearTileWater,
  waterInTile,
  waterShapes,
} from "./tileWater";
import type { Map as MapLibreMap } from "maplibre-gl";

/** A vector tile's command integer, and a coordinate's zigzag. */
const command = (id: number, count: number) => (id & 7) | (count << 3);
const zigzag = (n: number) => (n << 1) ^ (n >> 31);

/** A ring's geometry: move to its first point, line to the rest, close. */
function geometry(ring: [number, number][]) {
  const out = [command(1, 1)];
  let [x, y] = [0, 0];
  ring.forEach(([px, py], i) => {
    if (i === 1) out.push(command(2, ring.length - 1));
    out.push(zigzag(px - x), zigzag(py - y));
    [x, y] = [px, py];
  });
  out.push(command(7, 1));
  return out;
}

/** A basemap tile with a `water` layer of these polygons, by class. */
function waterTile(features: { cls: string; ring: [number, number][] }[]) {
  const pbf = new PbfWriter();
  pbf.writeMessage(
    3,
    (_, layer) => {
      layer.writeVarintField(15, 2);
      layer.writeStringField(1, "water");
      features.forEach((feature, i) =>
        layer.writeMessage(
          2,
          (__, f) => {
            f.writePackedVarint(2, [0, i]);
            f.writeVarintField(3, 3);
            f.writePackedVarint(4, geometry(feature.ring));
          },
          null,
        ),
      );
      layer.writeStringField(3, "class");
      features.forEach((feature) =>
        layer.writeMessage(
          4,
          (__, v) => v.writeStringField(1, feature.cls),
          null,
        ),
      );
      layer.writeVarintField(5, 4096);
    },
    null,
  );
  return pbf.finish();
}

const square = (a: number, b: number): [number, number][] => [
  [a, a],
  [b, a],
  [b, b],
  [a, b],
];

describe("the basemap's tile for a map tile", () => {
  it("is the same square up to the basemap's last zoom", () => {
    expect(basemapTileFor({ z: 9, x: 245, y: 166 }, 14)).toEqual({
      z: 9,
      x: 245,
      y: 166,
      scale: 1,
      dx: 0,
      dy: 0,
    });
  });

  it("is the last zoom's tile past it, the square a part of it", () => {
    // Two zooms past 14: a quarter of the tile across, the fourth column and
    // second row of it.
    expect(
      basemapTileFor({ z: 16, x: 4 * 1000 + 3, y: 4 * 700 + 1 }, 14),
    ).toEqual({ z: 14, x: 1000, y: 700, scale: 4, dx: 3, dy: 1 });
  });

  it("fills the template's place-holders", () => {
    expect(basemapUrl("https://tiles.test/p/{z}/{x}/{y}.pbf", 7, 61, 41)).toBe(
      "https://tiles.test/p/7/61/41.pbf",
    );
  });
});

describe("the water in a basemap tile", () => {
  it("reads the water layer's polygons, the sea told from a lough", () => {
    const shapes = waterShapes(
      waterTile([
        { cls: "ocean", ring: square(0, 2048) },
        { cls: "lake", ring: square(3000, 3500) },
      ]),
    );
    expect(shapes.map((shape) => shape.sea)).toEqual([true, false]);
    expect(shapes[0].extent).toBe(4096);
    expect(shapes[0].rings[0].slice(0, 4).map(({ x, y }) => [x, y])).toEqual(
      square(0, 2048),
    );
  });

  it("is nothing for a tile with no water", () => {
    expect(waterShapes(new PbfWriter().finish())).toEqual([]);
  });
});

describe("reading a tile's water", () => {
  /** A map whose basemap source has its TileJSON in. */
  const map = {
    getSource: () => ({
      tiles: ["https://tiles.test/p/{z}/{x}/{y}.pbf"],
      maxzoom: 14,
    }),
    on: () => {},
    off: () => {},
  } as unknown as MapLibreMap;

  beforeEach(() => {
    clearTileWater();
    vi.stubGlobal("window", globalThis);
  });
  afterEach(() => vi.unstubAllGlobals());

  it("is unknown, and asked again, where the basemap's tile cannot be read", async () => {
    const fetcher = vi.fn(async () => new Response("", { status: 503 }));
    vi.stubGlobal("fetch", fetcher);
    expect(await waterInTile(map, { z: 7, x: 61, y: 41 }, 256)).toBeNull();
    expect(fetcher).toHaveBeenCalledWith("https://tiles.test/p/7/61/41.pbf");
    expect(await waterInTile(map, { z: 7, x: 61, y: 41 }, 256)).toBeNull();
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it("is unknown for an empty answer, which says nothing of land or sea", async () => {
    vi.stubGlobal("fetch", async () => new Response(null, { status: 204 }));
    expect(await waterInTile(map, { z: 7, x: 61, y: 41 }, 256)).toBeNull();
  });
});
