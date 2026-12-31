import { describe, expect, it } from "vitest";
import { hourWords, nearestIndex } from "./stripHours";

const HOUR = 3600000;
// Sunday 13 September 2026, 00:00 Irish summer time (23:00 UTC the day before).
const MIDNIGHT = Date.parse("2026-09-12T23:00:00Z");

describe("hourWords", () => {
  it("names today, tomorrow, and the days after by their names", () => {
    const now = MIDNIGHT + 14 * HOUR;
    expect(hourWords(MIDNIGHT + 16 * HOUR, now)).toBe("Today 16:00");
    expect(hourWords(MIDNIGHT + 33 * HOUR, now)).toBe("Tomorrow 09:00");
    expect(hourWords(MIDNIGHT + 57 * HOUR, now)).toBe("Tue 09:00");
  });
});

describe("nearestIndex", () => {
  const times = [0, 1, 2, 3, 6, 9, 12, 24, 27, 48].map((h) => h * HOUR);

  it("finds the nearest stop either way, the earlier at a tie", () => {
    expect(nearestIndex(times, -5 * HOUR)).toBe(0);
    expect(nearestIndex(times, 4 * HOUR)).toBe(3);
    expect(nearestIndex(times, 4.6 * HOUR)).toBe(4);
    expect(nearestIndex(times, 4.5 * HOUR)).toBe(3);
    expect(nearestIndex(times, 100 * HOUR)).toBe(times.length - 1);
    expect(nearestIndex([], 0)).toBe(-1);
  });
});
