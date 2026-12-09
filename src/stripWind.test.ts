import { describe, expect, it } from "vitest";
import type { PlaceHour } from "./ratings";
import { areaWind, placeWind, tideHeight } from "./stripWind";

const hour = (windKn: number | null, daylight = true): PlaceHour => ({
  windKn,
  gustKn: null,
  from: null,
  agreement: null,
  daylight,
  rating: null,
  model: null,
});

describe("placeWind", () => {
  it("gives the wind in daylight and none after dark", () => {
    expect(placeWind([hour(12), hour(18, false), hour(null)])).toEqual([
      12,
      null,
      null,
    ]);
    expect(placeWind(undefined)).toEqual([]);
  });
});

describe("areaWind", () => {
  const hours = new Map([
    ["a", [hour(10), hour(20, false)]],
    ["b", [hour(30), hour(22, false)]],
    ["c", [hour(14), hour(24)]],
  ]);
  it("takes the middle wind of the places", () => {
    expect(areaWind(hours, ["a", "b", "c"], 2)[0]).toBe(14);
    expect(areaWind(hours, ["a", "b"], 2)[0]).toBe(20);
  });
  it("is dark where most of the places are", () => {
    expect(areaWind(hours, ["a", "b", "c"], 2)[1]).toBeNull();
  });
  it("has nothing for places not read", () => {
    expect(areaWind(hours, ["z"], 2)).toEqual([null, null]);
  });
});

describe("tideHeight", () => {
  const tides = [
    { time: "2026-12-09T06:00:00Z", kind: "low" as const, height: 1 },
    { time: "2026-12-09T12:00:00Z", kind: "high" as const, height: 4 },
  ];
  it("runs half a cosine from one water to the next", () => {
    expect(tideHeight(tides, Date.parse("2026-12-09T06:00:00Z"))).toBe(1);
    expect(tideHeight(tides, Date.parse("2026-12-09T09:00:00Z"))).toBeCloseTo(
      2.5,
    );
    expect(tideHeight(tides, Date.parse("2026-12-09T12:00:00Z"))).toBe(4);
  });
  it("is null outside the waters known", () => {
    expect(tideHeight(tides, Date.parse("2026-12-09T13:00:00Z"))).toBeNull();
  });
});
