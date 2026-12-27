import { describe, expect, it } from "vitest";
import type { SpotRow } from "../spot";
import { columnAt, dayHours, timeAtColumn } from "./dayHours";

const HOUR = 3600000;
const row = (hour: number, daylight: boolean, wind = true, step = 1) =>
  ({
    time: hour * HOUR,
    step,
    hour: { daylight, wind: wind ? { wind_kn: 12 } : null },
  }) as unknown as SpotRow;
const hours = (rows: SpotRow[]) => rows.map((r) => r.time / HOUR);

describe("dayHours", () => {
  const day = Array.from({ length: 24 }, (_, h) =>
    row(h, h >= 6 && h < 20, h >= 3),
  );
  it("is the hours in daylight on another day", () => {
    expect(hours(dayHours(day, 40 * HOUR))[0]).toBe(6);
    expect(dayHours(day, 40 * HOUR)).toHaveLength(14);
  });
  it("is the same today while there is light to come", () => {
    expect(dayHours(day, 12.5 * HOUR)).toHaveLength(14);
  });
  it("adds the hours left once the light has gone", () => {
    expect(hours(dayHours(day, 21.5 * HOUR)).slice(-4)).toEqual([
      19, 21, 22, 23,
    ]);
  });
  it("leaves out an hour with no wind forecast", () => {
    expect(hours(dayHours([row(9, true, false), row(10, true)], 0))).toEqual([
      10,
    ]);
  });
});

describe("the columns", () => {
  const times = [6, 7, 8, 11].map((h) => h * HOUR);
  it("puts an hour at the middle of its column, and the way between in proportion", () => {
    expect(columnAt(times, 6 * HOUR)).toBe(0.5);
    expect(columnAt(times, 9.5 * HOUR)).toBe(3);
    expect(columnAt(times, 11 * HOUR)).toBe(3.5);
  });
  it("runs half a column past the ends and no further", () => {
    expect(columnAt(times, 5.5 * HOUR)).toBe(0);
    expect(columnAt(times, 5 * HOUR)).toBeNull();
    expect(columnAt(times, 14 * HOUR)).toBeNull();
  });
  it("goes back to the same instant", () => {
    for (const at of [0, 0.5, 2.2, 3.5])
      expect(columnAt(times, timeAtColumn(times, at))).toBeCloseTo(at);
  });
});
