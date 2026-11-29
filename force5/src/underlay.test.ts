import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Map as MapLibreMap } from "maplibre-gl";
import {
  LET_GO_MS,
  REDRAW_MS,
  coveredBy,
  createUnderlay,
  cutAway,
  keepsUnder,
  type Picture,
} from "./underlay";

const mercator = (lat: number) =>
  Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));
const latitude = (y: number) =>
  (2 * Math.atan(Math.exp(y)) - Math.PI / 2) * (180 / Math.PI);

/** A picture of `frame` over a box, every pixel opaque. */
function picture(
  frame: string,
  zoom: number,
  box: { west: number; east: number; north: number; south: number },
  width = 10,
  height = 10,
): Picture {
  return {
    ...box,
    width,
    height,
    frame,
    zoom,
    pixels: new Uint8ClampedArray(width * height * 4).fill(255),
  };
}

const IRELAND = { west: -11, east: -5, north: 55.5, south: 51.3 };
/**
 * The middle of Ireland's box, 22% in from each side: about what zooming in a
 * level paints. Its edges fall between the pixels' centres, at 2.2 and 7.8 of 10.
 */
function middle(box = IRELAND) {
  const yN = mercator(box.north),
    yS = mercator(box.south);
  const x = (box.east - box.west) * 0.22,
    y = (yN - yS) * 0.22;
  return {
    west: box.west + x,
    east: box.east - x,
    north: latitude(yN - y),
    south: latitude(yS + y),
  };
}

const clearPixels = (pixels: Uint8ClampedArray) => {
  let clear = 0;
  for (let i = 3; i < pixels.length; i += 4) if (!pixels[i]) clear++;
  return clear;
};

describe("which picture is kept", () => {
  it("keeps a picture painted further out, and gives way to one as wide or wider", () => {
    expect(keepsUnder(null, { zoom: 7 })).toBe(false);
    expect(keepsUnder({ zoom: 6 }, { zoom: 8 })).toBe(true);
    // A pan at the same zoom: the latest is kept.
    expect(keepsUnder({ zoom: 6 }, { zoom: 6 })).toBe(false);
    // Zoomed back out, or further: the new picture takes over.
    expect(keepsUnder({ zoom: 6 }, { zoom: 5.5 })).toBe(false);
  });
});

describe("cutting the kept picture away under the field's own", () => {
  it("clears exactly the pixels whose centres the field's picture covers", () => {
    // Its middle each way, on even Mercator rows: the pixels whose centres lie
    // between 2.2 and 7.8 of 10, the six from 2 to 7, on both axes.
    const under = picture("a", 6, IRELAND);
    const covered = coveredBy(under, middle());
    expect(covered).toEqual({ columns: [2, 8], rows: [2, 8] });
    const pixels = cutAway(under, middle())!;
    expect(clearPixels(pixels)).toBe(36);
    // Not touched: the picture kept stays whole for the next cut.
    expect(clearPixels(under.pixels)).toBe(0);
    for (let row = 0; row < 10; row++)
      for (let col = 0; col < 10; col++) {
        const inside = row >= 2 && row < 8 && col >= 2 && col < 8;
        expect(pixels[(row * 10 + col) * 4 + 3]).toBe(inside ? 0 : 255);
      }
  });

  it("leaves it whole where the field's picture is elsewhere, and nothing where it covers it all", () => {
    const under = picture("a", 6, IRELAND);
    const away = { west: 0, east: 2, north: 50, south: 49 };
    expect(coveredBy(under, away)).toBeNull();
    expect(clearPixels(cutAway(under, away)!)).toBe(0);
    const over = { west: -12, east: -4, north: 56, south: 51 };
    expect(cutAway(under, over)).toBeNull();
  });
});

/** A map with just what the underlay touches: sources, layers, their order and visibility. */
function fakeMap() {
  const order: string[] = ["wind-wash", "relief"];
  const sources = new Map<string, { url: string; updates: number }>();
  const visibility = new Map<string, string>();
  const map = {
    getLayer: (id: string) => (order.includes(id) ? { id } : undefined),
    getLayersOrder: () => [...order],
    addLayer: (layer: { id: string }, before?: string) => {
      order.splice(before ? order.indexOf(before) : order.length, 0, layer.id);
    },
    moveLayer: (id: string, before: string) => {
      order.splice(order.indexOf(id), 1);
      order.splice(order.indexOf(before), 0, id);
    },
    getSource: (id: string) => {
      const source = sources.get(id);
      return source
        ? {
            updateImage: ({ url }: { url: string }) => {
              source.url = url;
              source.updates++;
            },
          }
        : undefined;
    },
    addSource: (id: string, { url }: { url: string }) =>
      sources.set(id, { url, updates: 0 }),
    setLayoutProperty: (id: string, _: string, value: string) =>
      visibility.set(id, value),
  };
  return {
    map: map as unknown as MapLibreMap,
    order,
    sources,
    visible: (id: string) => visibility.get(id) === "visible",
  };
}

describe("the underlay on the map", () => {
  let encoded: number;
  beforeEach(() => {
    vi.useFakeTimers();
    encoded = 0;
    vi.stubGlobal("window", globalThis);
    vi.stubGlobal("document", {
      createElement: () => ({
        width: 0,
        height: 0,
        getContext: () => ({
          createImageData: (w: number, h: number) => ({
            data: new Uint8ClampedArray(w * h * 4),
          }),
          putImageData: () => {},
        }),
        toDataURL: () => `data:${++encoded}`,
      }),
    });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  const setUp = (
    redraw = vi.fn((box: Picture) => ({ frame: "b", pixels: box.pixels })),
  ) => {
    const fake = fakeMap();
    const underlay = createUnderlay(fake.map, {
      id: "wind-wash-under",
      over: "wind-wash",
      redraw,
    });
    return { ...fake, underlay, redraw };
  };

  it("shows the view zoomed in from past the field's picture, and lets it go zoomed back out", () => {
    const { underlay, order, visible, sources } = setUp();
    const wide = picture("a", 6, IRELAND);
    underlay.painted(wide);
    // The field's own picture is all there is: nothing under it.
    expect(underlay.kept).toBe(wide);
    expect(underlay.shown).toBe(false);
    expect(sources.size).toBe(0);
    // Zoomed in: the wide one stays, cut away under the new one, just under it.
    underlay.painted(picture("a", 8, middle()));
    expect(underlay.kept).toBe(wide);
    expect(underlay.shown).toBe(true);
    expect(visible("wind-wash-under")).toBe(true);
    expect(order).toEqual(["wind-wash-under", "wind-wash", "relief"]);
    // A tile arriving paints the same view again: cut again, still the same picture kept.
    underlay.painted(picture("a", 8, middle()));
    expect(sources.get("wind-wash-under")!.updates).toBe(1);
    // Back out to where it began: the field's picture is the wide one again.
    const again = picture("a", 6, IRELAND);
    underlay.painted(again);
    expect(underlay.kept).toBe(again);
    // Kept under it while the field's new image loads, then let go.
    expect(underlay.shown).toBe(true);
    vi.advanceTimersByTime(LET_GO_MS);
    expect(underlay.shown).toBe(false);
    expect(visible("wind-wash-under")).toBe(false);
  });

  it("hides a kept picture of another hour at once, and draws it again once the hour stays", () => {
    const { underlay, visible, redraw } = setUp();
    underlay.painted(picture("a", 6, IRELAND));
    underlay.painted(picture("a", 8, middle()));
    expect(visible("wind-wash-under")).toBe(true);
    // Scrubbed while zoomed in: three hours in quick succession.
    underlay.painted(picture("b", 8, middle()));
    expect(visible("wind-wash-under")).toBe(false);
    vi.advanceTimersByTime(REDRAW_MS / 2);
    underlay.painted(picture("c", 8, middle()));
    vi.advanceTimersByTime(REDRAW_MS / 2);
    underlay.painted(picture("b", 8, middle()));
    expect(redraw).not.toHaveBeenCalled();
    // The scrub stops on "b": one paint of the wide box, for it, and shown.
    vi.advanceTimersByTime(REDRAW_MS);
    expect(redraw).toHaveBeenCalledTimes(1);
    expect(redraw.mock.calls[0][0]).toMatchObject(IRELAND);
    expect(underlay.kept!.frame).toBe("b");
    expect(underlay.kept!.zoom).toBe(6);
    expect(visible("wind-wash-under")).toBe(true);
  });

  it("stays hidden while the field is not drawn, and has nothing to redraw after", () => {
    const { underlay, visible, redraw } = setUp();
    underlay.painted(picture("a", 6, IRELAND));
    underlay.painted(picture("b", 8, middle()));
    underlay.hide();
    vi.advanceTimersByTime(REDRAW_MS * 2);
    expect(redraw).not.toHaveBeenCalled();
    expect(visible("wind-wash-under")).toBe(false);
  });
});
