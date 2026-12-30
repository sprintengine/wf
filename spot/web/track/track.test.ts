import { describe, expect, it } from "vitest";
import {
  gpxSport,
  onLand,
  runsOf,
  sessionOf,
  speedLines,
  type TrackPoint,
} from "./track";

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
    // The bad point is 20 m off: 40 kn for a second.
    const session = sessionOf(points)!;
    expect(session.topKnots).toBeCloseTo(9.7, 1);
    expect(session.km).toBeCloseTo(0.3, 2);
  });

  it("leaves out a jump nobody could ride, and goes on after it", () => {
    const points = north(120, 5);
    for (const i of [40, 41, 42]) points[i] = { ...points[i], lat: 53.4 };
    const session = sessionOf(points)!;
    expect(session.topKnots).toBeCloseTo(9.7, 1);
    expect(session.km).toBeCloseTo(0.6, 2);
    expect(session.runs).toHaveLength(1);
  });

  it("has no top speed when it is shorter than ten seconds", () => {
    expect(sessionOf(north(5, 5))!.topKnots).toBeNull();
  });

  it("is nothing without a line to draw", () => {
    expect(sessionOf([])).toBeNull();
    expect(sessionOf(north(0, 5))).toBeNull();
  });
});

describe("the line's speeds", () => {
  it("cuts the track where the speed changes, and leaves no gap", () => {
    const slow = north(120, 2);
    const fast = north(120, 10, slow.at(-1));
    const session = sessionOf([...slow, ...fast.slice(1)])!;
    const lines = speedLines(session);
    expect(lines.map((line) => line.band)).toEqual([0, 1, 2]);
    for (let i = 1; i < lines.length; i++)
      expect(lines[i].points[0]).toBe(lines[i - 1].points.at(-1));
    expect(lines[0].points[0]).toBe(slow[0]);
    expect(lines.at(-1)!.points.at(-1)).toBe(fast.at(-1));
  });

  it("draws nothing across a pause", () => {
    const before = north(60, 5);
    const after = north(60, 5, { lat: 53.5, time: 600_000 });
    const lines = speedLines(sessionOf([...before, ...after])!);
    expect(lines.map((line) => line.points.length)).toEqual([61, 61]);
  });
});

describe("what the file says was done", () => {
  it("turns away a ride on land, and nothing on the water", () => {
    const type = (name: string) => gpxSport(`<trk><type>${name}</type></trk>`);
    for (const land of ["cycling", "Running", "walking", "driving"])
      expect(onLand(type(land))).toBe(true);
    for (const water of ["wind_surfing", "Wingfoil", "kite_surfing", "other"])
      expect(onLand(type(water))).toBe(false);
    expect(onLand(gpxSport("<trk></trk>"))).toBe(false);
  });
});
