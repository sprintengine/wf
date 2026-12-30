import { describe, expect, it } from "vitest";
import { scrubHours, scrubMarks, shareOf } from "./dayScrub";

const HOUR = 3600000;
const MIDDLE = { lat: 53.4, lon: -7.9 };
const start = Date.parse("2026-12-30T00:00:00Z");
const strip = Array.from({ length: 72 }, (_, i) => ({
  time: start + i * HOUR,
}));
const clocks = (times: readonly number[]) =>
  times.map((t) => new Date(t).getUTCHours());
const at = (hour: number) => start + hour * HOUR;

describe("scrubHours", () => {
  it("is the one day's hours of light", () => {
    const hours = scrubHours(strip, MIDDLE, "2026-12-31", at(12));
    expect(new Date(hours[0]).toISOString()).toMatch(/^2026-12-31/);
    expect(clocks(hours)).toEqual([9, 10, 11, 12, 13, 14, 15, 16, 17]);
  });
  it("runs on to the hour now after dark, and back to it before light", () => {
    expect(clocks(scrubHours(strip, MIDDLE, "2026-12-30", at(21))).at(-1)).toBe(
      21,
    );
    expect(clocks(scrubHours(strip, MIDDLE, "2026-12-30", at(5)))[0]).toBe(5);
  });
  it("has only the steps a coarser forecast has", () => {
    const coarse = strip.filter((_, i) => i % 3 === 0);
    expect(clocks(scrubHours(coarse, MIDDLE, "2026-12-31", at(12)))).toEqual([
      9, 12, 15,
    ]);
  });
  it("has the steps either side of the light where only one is in it", () => {
    const coarse = strip.filter((_, i) => i % 6 === 0);
    expect(clocks(scrubHours(coarse, MIDDLE, "2026-12-31", at(12)))).toEqual([
      6, 12, 18,
    ]);
  });
  it("has none where the forecast has none", () => {
    expect(scrubHours(strip, MIDDLE, "2027-01-20", at(12))).toEqual([]);
  });
});

describe("shareOf", () => {
  it("places a time along the day, held at either end", () => {
    const hours = [at(8), at(12), at(16)];
    expect(shareOf(hours, at(12))).toBe(0.5);
    expect(shareOf(hours, at(3))).toBe(0);
    expect(shareOf(hours, at(23))).toBe(1);
    expect(shareOf([at(8)], at(8))).toBe(0);
  });
});

describe("scrubMarks", () => {
  const kept = (from: number, to: number) =>
    scrubMarks([at(from), at(to)])
      .filter((m) => m.major)
      .map((m) => m.text);
  it("names every hour", () => {
    const marks = scrubMarks([at(8), at(12)]);
    expect(marks.map((m) => m.text)).toEqual(["08", "09", "10", "11", "12"]);
  });
  it("keeps the first and the last on a narrow bar, and thirds clear of them", () => {
    expect(kept(7, 19)).toEqual(["07", "10", "13", "16", "19"]);
    // 19 would stand on 20.
    expect(kept(7, 20)).toEqual(["07", "10", "13", "16", "20"]);
    expect(kept(7, 21)).toEqual(["07", "10", "13", "16", "19", "21"]);
    expect(kept(9, 10)).toEqual(["09", "10"]);
  });
});
