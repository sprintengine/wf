import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Map as MapLibreMap } from "maplibre-gl";
import {
  fieldTile,
  inTurn,
  overlaps,
  registerField,
  releaseField,
  tileBox,
  tileView,
  TILE_PIXELS,
  TILE_SIZE,
  type Painter,
} from "./fieldTiles";

describe("a tile's square", () => {
  it("is the whole Mercator world at zoom 0", () => {
    const box = tileBox({ z: 0, x: 0, y: 0 });
    expect(box.west).toBe(-180);
    expect(box.east).toBe(180);
    expect(box.north).toBeCloseTo(85.0511, 4);
    expect(box.south).toBeCloseTo(-85.0511, 4);
  });

  it("covers Galway Bay at zoom 9 in the tile MapLibre names", () => {
    // Galway, 53.27°N 9.05°W.
    const n = 2 ** 9;
    const x = Math.floor(((-9.05 + 180) / 360) * n);
    const lat = (53.27 * Math.PI) / 180;
    const y = Math.floor(
      ((1 - Math.log(Math.tan(lat) + 1 / Math.cos(lat)) / Math.PI) / 2) * n,
    );
    const box = tileBox({ z: 9, x, y });
    expect(box.west).toBeLessThan(-9.05);
    expect(box.east).toBeGreaterThan(-9.05);
    expect(box.south).toBeLessThan(53.27);
    expect(box.north).toBeGreaterThan(53.27);
  });

  it("is measured for the wind's tiles at its own zoom", () => {
    const view = tileView({ z: 7, x: 60, y: 41 });
    expect(view.pxPerLon).toBeCloseTo((TILE_SIZE * 128) / 360, 9);
    const centre = (view.north + view.south) / 2;
    expect(view.pxPerLat).toBeCloseTo(
      view.pxPerLon / Math.cos((centre * Math.PI) / 180),
      9,
    );
  });

  it("meets a box it overlaps and not one beside it", () => {
    const a = { west: 0, east: 2, north: 2, south: 0 };
    expect(overlaps(a, { west: 1, east: 3, north: 1, south: -1 })).toBe(true);
    expect(overlaps(a, { west: 2, east: 3, north: 2, south: 0 })).toBe(false);
  });
});

describe("painting in turn", () => {
  it("paints in the order asked, a few at a time, the page between", async () => {
    const order: number[] = [];
    const turns: number[] = [];
    let turn = 0;
    const tick = setInterval(() => turn++, 0);
    const paints = [0, 1, 2, 3].map((i) =>
      inTurn(() => {
        order.push(i);
        turns.push(turn);
        // Past the budget at once: the next is left for a later turn.
        const end = performance.now() + 15;
        while (performance.now() < end);
        return i;
      }),
    );
    expect(await Promise.all(paints)).toEqual([0, 1, 2, 3]);
    clearInterval(tick);
    expect(order).toEqual([0, 1, 2, 3]);
    expect(new Set(turns).size).toBeGreaterThan(1);
  });
});

describe("the protocol's tiles", () => {
  const dataset: Record<string, string> = {};
  const map = {
    getContainer: () => ({ dataset }),
  } as unknown as MapLibreMap;
  const abort = () => new AbortController();

  beforeEach(() => {
    for (const key of Object.keys(dataset)) delete dataset[key];
    vi.stubGlobal(
      "ImageData",
      class {
        constructor(
          readonly data: Uint8ClampedArray,
          readonly width: number,
          readonly height: number,
        ) {}
      },
    );
    vi.stubGlobal("createImageBitmap", async (image: { data: unknown }) => ({
      painted: image.data,
    }));
  });
  afterEach(() => vi.unstubAllGlobals());

  const pixels = (value: number) =>
    new Uint8ClampedArray(TILE_PIXELS * TILE_PIXELS * 4).fill(value);
  const at = (url: string, z: number, x: number, y: number) =>
    url
      .replace("{z}", String(z))
      .replace("{x}", String(x))
      .replace("{y}", String(y));

  it("paints a tile for its square, and counts it on the map's box", async () => {
    const seen: unknown[] = [];
    const url = registerField(map, "test", async (tile) => {
      seen.push(tile);
      return pixels(7);
    });
    const { data } = await fieldTile({ url: at(url, 6, 30, 20) }, abort());
    expect(seen).toEqual([{ z: 6, x: 30, y: 20 }]);
    expect((data as unknown as { painted: Uint8ClampedArray }).painted[0]).toBe(
      7,
    );
    expect(dataset.tilesPainted).toBe("1");
    releaseField(url);
  });

  it("answers clear for nothing there, and for a key let go", async () => {
    const url = registerField(map, "test", async () => null);
    expect(
      (await fieldTile({ url: at(url, 6, 30, 20) }, abort())).data,
    ).toBeInstanceOf(ArrayBuffer);
    releaseField(url);
    expect(
      (
        (await fieldTile({ url: at(url, 6, 30, 20) }, abort()))
          .data as ArrayBuffer
      ).byteLength,
    ).toBe(0);
    expect(dataset.tilesPainted).toBeUndefined();
  });

  it("answers an old hour's tile with the new hour's, whichever is painted first", async () => {
    let release!: () => void;
    const slow = new Promise<void>((resolve) => (release = resolve));
    let oldPainted = false;
    const old: Painter = async (_, stale) => {
      await slow;
      if (stale()) return null;
      oldPainted = true;
      return pixels(1);
    };
    const oldUrl = registerField(map, "hour", old);
    const asked = fieldTile({ url: at(oldUrl, 6, 30, 20) }, abort());
    // A new hour: the same square asked for again under a new key.
    const newUrl = registerField(map, "hour", async () => pixels(2));
    const fresh = await fieldTile({ url: at(newUrl, 6, 30, 20) }, abort());
    release();
    const late = await asked;
    const value = (answer: { data: unknown }) =>
      (answer.data as { painted: Uint8ClampedArray }).painted[0];
    expect(value(fresh)).toBe(2);
    // The old tile, landing last, shows the new hour too, and was never painted.
    expect(value(late)).toBe(2);
    expect(oldPainted).toBe(false);
    releaseField(oldUrl);
    releaseField(newUrl);
  });

  it("leaves a square clear, not errored, when its painter fails", async () => {
    const url = registerField(map, "test", async () => {
      throw new Error("No data");
    });
    expect(
      (
        (await fieldTile({ url: at(url, 6, 30, 20) }, abort()))
          .data as ArrayBuffer
      ).byteLength,
    ).toBe(0);
    releaseField(url);
  });
});
