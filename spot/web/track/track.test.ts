import { describe, expect, it } from "vitest";
import { runsOf, sessionOf, type TrackPoint } from "./track";

/** Due north from Dollymount, one point a second, at a steady speed. */
const north = (
  seconds: number,
  metresPerSecond: number,
  from: Partial<TrackPoint> = {},
): TrackPoint[] =>
  Array.from({ length: seconds + 1 }, (_, i) => ({
    lat: (from.lat ?? 53.36) + (i * metresPerSecond) / 111195,
    lon: -6.14,
    time: (from.time ?? 0) + i * 1000,
  }));

describe("a session", () => {
  it("measures its distance, its length and its fastest ten seconds", () => {
    const slow = north(120, 5);
    const fast = north(20, 10, slow.at(-1));
    const session = sessionOf([...slow, ...fast.slice(1)])!;
    expect(session.km).toBeCloseTo(0.8, 2);
    expect(session.minutes).toBe(2);
    expect(session.topKnots).toBeCloseTo(19.4, 1);
  });

  it("does not draw or count the way across a pause", () => {
    const before = north(60, 5);
    const after = north(60, 5, { lat: 53.5, time: 600_000 });
    expect(runsOf([...before, ...after]).map((r) => r.length)).toEqual([
      61, 61,
    ]);
    const session = sessionOf([...before, ...after])!;
    expect(session.km).toBeCloseTo(0.6, 2);
    expect(session.topKnots).toBeCloseTo(9.7, 1);
    expect(session.minutes).toBe(11);
  });

  it("does not take its top speed from one bad fix", () => {
    const points = north(60, 5);
    points[30] = { ...points[30], lon: -6.1397 };
    // The bad point is 20 m off: 40 kn for a second, but not for ten.
    expect(sessionOf(points)!.topKnots!).toBeLessThan(18);
  });

  it("has no top speed when it is shorter than ten seconds", () => {
    expect(sessionOf(north(5, 5))!.topKnots).toBeNull();
  });

  it("is nothing without a line to draw", () => {
    expect(sessionOf([])).toBeNull();
    expect(sessionOf(north(0, 5))).toBeNull();
  });
});
