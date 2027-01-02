import { describe, expect, it } from "vitest";
import { edgePull, irishMidnight, weekDays } from "./weekScrub";

const HOUR = 3600000;
const utc = (time: number) => new Date(time).toISOString().slice(0, 16);

describe("the chart's days", () => {
  it("start at Irish midnight, in winter, in summer and as the clocks change", () => {
    expect(utc(irishMidnight("2027-01-02"))).toBe("2027-01-02T00:00");
    expect(utc(irishMidnight("2026-07-02"))).toBe("2026-07-01T23:00");
    expect(utc(irishMidnight("2026-10-25"))).toBe("2026-10-24T23:00");
    expect(utc(irishMidnight("2026-10-26"))).toBe("2026-10-26T00:00");
  });

  it("run on from each other with no gap, a day of 25 hours among them", () => {
    const { days, from, to } = weekDays([
      "2026-10-24",
      "2026-10-25",
      "2026-10-26",
    ]);
    expect(days.map((day) => (day.to - day.from) / HOUR)).toEqual([24, 25, 24]);
    expect(days[1].from).toBe(days[0].to);
    expect(days[2].from).toBe(days[1].to);
    expect([from, to]).toEqual([days[0].from, days[2].to]);
  });
});

describe("the thumb held at an end", () => {
  it("pulls the days along, and nowhere else", () => {
    expect(edgePull(150, 300, 30)).toBe(0);
    expect(edgePull(30, 300, 30)).toBe(0);
    expect(edgePull(285, 300, 30)).toBeGreaterThan(0);
    expect(edgePull(15, 300, 30)).toBeLessThan(0);
    // Past the end is no faster than at it.
    expect(edgePull(900, 300, 30)).toBe(edgePull(300, 300, 30));
  });
});
