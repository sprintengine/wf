import { describe, expect, it } from "vitest";
import { fold } from "../shared/web/afterDark";
import {
  HOURS_ACROSS,
  MAX_HOUR_PX,
  dayAway,
  hourWidth,
  hourWords,
  momentWords,
  spread,
  nearestIndex,
  notches,
} from "./stripHours";

const HOUR = 3600000;
// Sunday 13 September 2026, 00:00 Irish summer time (23:00 UTC the day before).
const MIDNIGHT = Date.parse("2026-09-12T23:00:00Z");

describe("hourWidth", () => {
  it("puts about sixteen hours across a phone", () => {
    const width = 322;
    expect(width / hourWidth(width)).toBeCloseTo(HOURS_ACROSS, 0);
    expect(width / hourWidth(width)).toBeGreaterThanOrEqual(12);
    expect(width / hourWidth(width)).toBeLessThanOrEqual(18);
  });

  it("puts two days or so across a desk's screen, never a week", () => {
    const hours = 1360 / hourWidth(1360);
    expect(hours).toBeGreaterThan(36);
    expect(hours).toBeLessThan(72);
  });

  it("has a width before the strip is measured", () => {
    expect(hourWidth(0)).toBe(MAX_HOUR_PX);
  });
});

describe("notches", () => {
  it("has a notch every hour, a figure every third, and the day's name where a day begins", () => {
    const marks = notches(MIDNIGHT + 20 * HOUR, MIDNIGHT + 27 * HOUR);
    expect(marks.map((m) => m.kind)).toEqual([
      "hour",
      "label",
      "hour",
      "hour",
      "day",
      "hour",
      "hour",
      "label",
    ]);
    expect(marks.map((m) => m.text)).toEqual([
      "",
      "21",
      "",
      "",
      "Mon 14",
      "",
      "",
      "03",
    ]);
  });

  it("starts at the first whole hour", () => {
    const marks = notches(MIDNIGHT + 8.5 * HOUR, MIDNIGHT + 10 * HOUR);
    expect(marks.map((m) => m.time)).toEqual([
      MIDNIGHT + 9 * HOUR,
      MIDNIGHT + 10 * HOUR,
    ]);
    expect(marks[0].text).toBe("09");
  });

  it("leaves out the hours folded out of the strip, naming the day at its first hour kept", () => {
    const line = fold([
      { from: MIDNIGHT + 7 * HOUR, to: MIDNIGHT + 20 * HOUR },
      { from: MIDNIGHT + 31 * HOUR, to: MIDNIGHT + 44 * HOUR },
    ]);
    const marks = notches(MIDNIGHT + 18 * HOUR, MIDNIGHT + 32 * HOUR, line);
    expect(marks.map((m) => m.time)).toEqual([
      MIDNIGHT + 18 * HOUR,
      MIDNIGHT + 19 * HOUR,
      MIDNIGHT + 31 * HOUR,
      MIDNIGHT + 32 * HOUR,
    ]);
    expect(marks[2]).toMatchObject({ kind: "day", text: "Mon 14" });
  });
});

describe("hourWords", () => {
  it("names today, tomorrow, and the days after by their names", () => {
    const now = MIDNIGHT + 14 * HOUR;
    expect(hourWords(MIDNIGHT + 16 * HOUR, now)).toBe("Today 16:00");
    expect(hourWords(MIDNIGHT + 33 * HOUR, now)).toBe("Tomorrow 09:00");
    expect(hourWords(MIDNIGHT + 57 * HOUR, now)).toBe("Tue 09:00");
  });
});

describe("nearestIndex and dayAway", () => {
  const times = [0, 1, 2, 3, 6, 9, 12, 24, 27, 48].map((h) => h * HOUR);

  it("finds the nearest stop either way, the earlier at a tie", () => {
    expect(nearestIndex(times, -5 * HOUR)).toBe(0);
    expect(nearestIndex(times, 4 * HOUR)).toBe(3);
    expect(nearestIndex(times, 4.6 * HOUR)).toBe(4);
    expect(nearestIndex(times, 4.5 * HOUR)).toBe(3);
    expect(nearestIndex(times, 100 * HOUR)).toBe(times.length - 1);
    expect(nearestIndex([], 0)).toBe(-1);
  });

  it("steps a day to the stop nearest the same time, held inside the strip", () => {
    expect(dayAway(times, 3, 1)).toBe(8);
    expect(dayAway(times, 8, -1)).toBe(3);
    expect(dayAway(times, 9, 1)).toBe(9);
    expect(dayAway(times, 0, -1)).toBe(0);
  });
});

describe("momentWords", () => {
  it("names today and tomorrow, then the day and its date, to ten minutes", () => {
    const now = MIDNIGHT + 13 * HOUR;
    expect(momentWords(MIDNIGHT + 16 * HOUR, now)).toBe("Today, 16:00");
    expect(momentWords(MIDNIGHT + 16.3 * HOUR, now)).toBe("Today, 16:20");
    expect(momentWords(MIDNIGHT + 33 * HOUR, now)).toBe("Tomorrow, 09:00");
    expect(momentWords(MIDNIGHT + 57 * HOUR, now)).toMatch(
      /^Tue \d{1,2}, 09:00$/,
    );
  });
});

describe("spread", () => {
  it("lays the hours from edge to edge, the scroll running the whole of them", () => {
    const { hourPx, lead, width, scale } = spread(400, 100, 30, 27, 27);
    expect([hourPx, lead, width]).toEqual([30, 27, 3054]);
    // Scrolled to the end, the last hour is at the right, its trail clear.
    const scroll = 100 * hourPx * scale;
    expect(scroll).toBeCloseTo(width - 400);
    expect(lead + 100 * hourPx - scroll).toBeCloseTo(400 - 27);
  });
  it("widens the hours of a short forecast, so there is always room to scroll", () => {
    const { hourPx, width, scale } = spread(1000, 10, 30, 27, 27);
    expect(hourPx).toBeGreaterThan(30);
    expect(width).toBe(1500);
    expect(scale).toBeGreaterThan(0.3);
  });
});
