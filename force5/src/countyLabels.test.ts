import { describe, expect, it, vi } from "vitest";

vi.mock("maplibre-gl", () => ({}));

import {
  countiesOf,
  countyWords,
  placeCounties,
  windRange,
} from "./countyLabels";
import type { LightState } from "./lights";
import type { Spot } from "./weather";

const spot = (id: string, county: string, lon: number, lat: number): Spot => ({
  id,
  name: id,
  county,
  lon,
  lat,
  note: "",
});
const light = (over: Partial<LightState> = {}): LightState => ({
  stars: 3,
  pending: false,
  dark: false,
  from: 225,
  windKn: 15,
  compass: "SW",
  mark: null,
  wedge: null,
  ...over,
});

describe("countiesOf", () => {
  const spots = [
    spot("a", "Kerry", -10, 52),
    spot("b", "Kerry", -9, 53),
    spot("c", "Clare", -9.4, 52.8),
  ];
  it("gives each county its best stars, its winds from least to most, and the best one's direction", () => {
    const [clare, kerry] = countiesOf(
      spots,
      new Map([
        ["a", light({ stars: 2, windKn: 12, from: 180 })],
        ["b", light({ stars: 5, windKn: 19, from: 270 })],
        ["c", light({ stars: 0, windKn: 6 })],
      ]),
    );
    expect(clare.name).toBe("Clare");
    expect(clare.stars).toBe(0);
    expect(kerry).toMatchObject({
      stars: 5,
      wind: [12, 19],
      from: 270,
      lon: -9.5,
      lat: 52.5,
    });
    expect(windRange(kerry.wind, "kn")).toBe("12–19 kn");
    expect(windRange(clare.wind, "kn")).toBe("6 kn");
    expect(countyWords(kerry, "kn")).toBe(
      "Kerry, 2 spots: up to 5 stars, 12 to 19 knots, from W",
    );
    expect(countyWords(clare, "kn")).toBe(
      "Clare, 1 spot: no stars, 6 knots, from SW",
    );
  });
  it("gives no stars after dark, nor before the ratings are worked out", () => {
    const [clare, kerry] = countiesOf(
      spots,
      new Map([
        ["a", light({ stars: null, dark: true })],
        ["b", light({ stars: null, dark: true })],
        ["c", light({ stars: null, pending: true, windKn: null, from: null })],
      ]),
    );
    expect(kerry.dark).toBe(true);
    expect(kerry.stars).toBeNull();
    expect(clare).toMatchObject({ dark: false, stars: null, wind: null });
    expect(countyWords(clare, "kn")).toBe("Clare, 1 spot");
  });
});

describe("placeCounties", () => {
  const room = { l: 0, t: 0, r: 400, b: 400 };
  const at = (x: number, y: number) => ({ x, y, w: 120, h: 42 });
  it("leaves a label at its own point where nothing stands there", () => {
    expect(placeCounties([at(200, 200)], 34, room, [])).toEqual([
      { x: 200, y: 200, small: false },
    ]);
  });
  it("moves the second of two at one point clear of the first", () => {
    const [, second] = placeCounties(
      [at(200, 200), at(200, 196)],
      34,
      room,
      [],
    );
    expect(second!.small).toBe(false);
    expect(Math.abs(second!.y - 200)).toBeGreaterThanOrEqual(46);
  });
  it("keeps the stars alone where the words have no room, and leaves out what has none at all", () => {
    // A strip as tall as one label, full from the left but for its end.
    const strip = { l: 0, t: 0, r: 170, b: 42 };
    const placed = placeCounties(
      [at(60, 21), at(147, 21), at(150, 21)],
      34,
      strip,
      [],
    );
    expect(placed[0]).toEqual({ x: 60, y: 21, small: false });
    expect(placed[1]?.small).toBe(true);
    expect(placed[2]).toBeNull();
  });
  it("stands on none of the map's controls", () => {
    const wall = { l: 140, t: 180, r: 260, b: 220 };
    const [label] = placeCounties([at(200, 200)], 34, room, [wall]);
    expect(label!.y === 156 || label!.y === 244 || label!.small).toBe(true);
  });
});
