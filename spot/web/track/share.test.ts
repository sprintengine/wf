import { afterEach, describe, expect, it, vi } from "vitest";
import { LINES_MAX, POINTS_MAX } from "../../../sessions/shared/types";
import {
  HIDES,
  cutEnds,
  forgetWaiting,
  keepWaiting,
  newBlur,
  onTheMap,
  sessionInput,
  sharedLines,
  takeWaiting,
  thinned,
} from "./share";
import { metresBetween, sessionOf, type TrackPoint } from "./track";

const START = Date.parse("2026-09-13T23:30:00Z");
const M = 1 / 111_195;

/** Out from a beach, reaches across the bay, and back to it: a point a second. */
function ride(seconds: number): TrackPoint[] {
  return Array.from({ length: seconds }, (_, i) => {
    const out = Math.min(i, seconds - 1 - i, 400) * 6;
    const across = Math.sin(i / 60) * 500;
    return {
      lat: 53.35 + out * M,
      lon: -6.13 + (across * M) / 0.6,
      time: START + i * 1000,
    };
  });
}
const session = sessionOf(ride(3600))!;
const ends = [session.runs[0][0], session.runs[0].at(-1)!];
const point = ([lon, lat]: readonly number[]) => ({ lon, lat, time: 0 });

describe("cutEnds", () => {
  it("leaves nothing within what was asked of either end, wherever the circle falls", () => {
    for (const hide of HIDES)
      for (let n = 0; n < 50; n++) {
        const kept = cutEnds(session.runs, hide, newBlur()).flat();
        const nearest = kept.reduce(
          (least, p) =>
            Math.min(least, ...ends.map((end) => metresBetween(end, p))),
          Infinity,
        );
        expect(nearest).toBeGreaterThan(hide * 0.999);
      }
  });

  it("does not leave the end at the middle of what it cut", () => {
    const blur = {
      start: { off: 1, turn: 0 },
      end: { off: 1, turn: 0 },
    };
    const kept = cutEnds(session.runs, 200, blur).flat();
    const nearest = Math.min(...kept.map((p) => metresBetween(ends[0], p)));
    expect(nearest).toBeGreaterThan(350);
  });

  it("cuts a pass back by the start in two", () => {
    const back = [...ride(1200), ...ride(1200)].map((p, i) => ({
      ...p,
      time: START + i * 1000,
    }));
    const kept = cutEnds(sessionOf(back)!.runs, 200, newBlur());
    expect(kept).toHaveLength(2);
  });
});

describe("sharedLines", () => {
  it("draws the same ride, in fewer points and to about a metre", () => {
    const lines = sharedLines(session, 200, newBlur());
    const points = lines.flatMap((l) => l.points);
    expect(points.length).toBeGreaterThan(50);
    expect(points.length).toBeLessThan(1800);
    for (const p of points) {
      expect(String(p[0]).split(".")[1].length).toBeLessThanOrEqual(5);
      expect(
        Math.min(...session.runs[0].map((own) => metresBetween(own, point(p)))),
      ).toBeLessThan(2);
    }
  });

  it("is never longer than can be sent", () => {
    let seed = 1;
    const jitter = () =>
      (seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5;
    const rough = sessionOf(
      ride(30_000).map((p) => ({
        ...p,
        lat: p.lat + jitter() * 80 * M,
        lon: p.lon + jitter() * 80 * M,
      })),
    )!;
    const lines = sharedLines(rough, 200, newBlur());
    expect(lines.length).toBeLessThanOrEqual(LINES_MAX);
    expect(lines.reduce((n, l) => n + l.points.length, 0)).toBeLessThanOrEqual(
      POINTS_MAX,
    );
    expect(lines.every((l) => l.points.length > 1)).toBe(true);
  });

  it("is nothing for a ride that never left the beach", () => {
    const near = ride(3600).map((p) => ({ ...p, lat: 53.35, lon: -6.13 }));
    near[1800].lat += 50 * M;
    expect(sharedLines(sessionOf(near)!, 200, newBlur())).toEqual([]);
  });
});

it("thins a straight line to its ends, and keeps a corner", () => {
  expect(
    thinned(
      [
        [-6.1, 53.3],
        [-6.1, 53.301],
        [-6.1, 53.302],
        [-6.11, 53.302],
      ],
      3,
    ),
  ).toEqual([
    [-6.1, 53.3],
    [-6.1, 53.302],
    [-6.11, 53.302],
  ]);
});

it("sends the day it was in Ireland, and no time", () => {
  const input = sessionInput(session, sharedLines(session, 200, newBlur()));
  // Half past eleven at night by UTC is the next day in an Irish summer.
  expect(input.day).toBe("2026-09-14");
  expect(Object.keys(input).sort()).toEqual([
    "day",
    "jibes",
    "km",
    "lines",
    "minutes",
    "topKnots",
  ]);
  expect(JSON.stringify(input)).not.toContain(String(START).slice(0, 6));
});

it("knows a session the map does not reach", () => {
  expect(onTheMap(session)).toBe(true);
  const away = ride(60).map((p) => ({ ...p, lat: p.lat - 17 }));
  expect(onTheMap(sessionOf(away)!)).toBe(false);
});

describe("a session kept while its rider signs in", () => {
  const kept = new Map<string, string>();
  const storage = {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
    removeItem: (key: string) => void kept.delete(key),
  };
  afterEach(() => {
    kept.clear();
    vi.unstubAllGlobals();
  });

  it("comes back once, with the distance they chose to hide", () => {
    vi.stubGlobal("sessionStorage", storage);
    keepWaiting(session, 1000);
    const back = takeWaiting();
    expect(back?.hide).toBe(1000);
    expect(back?.session.runs.flat()).toEqual(session.runs.flat());
    expect(takeWaiting()).toBeNull();
  });

  it("is forgotten when they cancel, and is nothing when it can't be read", () => {
    vi.stubGlobal("sessionStorage", storage);
    keepWaiting(session, 200);
    forgetWaiting();
    expect(takeWaiting()).toBeNull();
    keepWaiting(session, 200);
    for (const key of kept.keys()) kept.set(key, "{");
    expect(takeWaiting()).toBeNull();
  });

  it("is not kept where storage is off", () => {
    vi.stubGlobal("sessionStorage", undefined);
    expect(() => keepWaiting(session, 200)).not.toThrow();
    expect(takeWaiting()).toBeNull();
  });
});
