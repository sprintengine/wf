import { describe, expect, it } from "vitest";
import {
  duePeriods,
  lastPicked,
  laterFirst,
  periodMark,
  periodName,
  periodWords,
  periodsOf,
  spanOf,
} from "./awards";
import { badgeOf } from "./badge";
import { BOARDS } from "./types";

describe("the months and years that are won", () => {
  it("picks a month's winners on the 3rd of the next, and never before the first month", () => {
    expect(duePeriods("2027-01-03")).toEqual([]);
    expect(duePeriods("2027-02-02")).toEqual([]);
    expect(duePeriods("2027-02-03")).toEqual(["2027-01"]);
    expect(duePeriods("2027-04-02")).toEqual(["2027-01", "2027-02"]);
  });
  it("picks a year's with its December", () => {
    expect(duePeriods("2028-01-02").at(-1)).toBe("2027-11");
    expect(duePeriods("2028-01-03").slice(-2)).toEqual(["2027-12", "2027"]);
  });
  it("knows the last month picked by a day", () => {
    expect(lastPicked("2027-01-02")).toBe("2026-11");
    expect(lastPicked("2027-01-03")).toBe("2026-12");
    expect(lastPicked("2027-02-02")).toBe("2026-12");
    expect(lastPicked("2027-02-28")).toBe("2027-01");
  });
  it("spans from the first day to the day after the last", () => {
    expect(spanOf("2027-12")).toEqual({
      from: "2027-12-01",
      before: "2028-01-01",
    });
    expect(spanOf("2027")).toEqual({
      from: "2027-01-01",
      before: "2028-01-01",
    });
    expect(periodsOf("2027-03-09")).toEqual(["2027", "2027-03"]);
  });
  it("puts a year after its December", () => {
    expect(["2027-12", "2028-01", "2027", "2027-02"].sort(laterFirst)).toEqual([
      "2028-01",
      "2027",
      "2027-12",
      "2027-02",
    ]);
  });
  it("says each in words", () => {
    expect(periodWords("2027-09")).toBe("September 2027");
    expect(periodName("2027-09")).toBe("September");
    expect(periodMark("2027-09")).toBe("SEP");
    expect(
      [periodWords, periodName, periodMark].map((say) => say("2027")),
    ).toEqual(["2027", "2027", "2027"]);
  });
  it("draws a badge for each, in what the picture's canvas reads", () => {
    const seen = new Set<string>();
    for (const board of BOARDS)
      for (let month = 0; month <= 12; month++) {
        const period = month
          ? `2027-${String(month).padStart(2, "0")}`
          : "2027";
        const badge = badgeOf({ board, period });
        const shapes = [...badge.under, ...badge.scene, ...badge.over];
        for (const { path } of shapes)
          expect(path).toMatch(/^M(-?[\d.]+ ?|[LQC])+Z?$/);
        seen.add(JSON.stringify(badge));
      }
    expect(seen.size).toBe(4 * 13);
  });
});
