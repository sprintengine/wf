import { describe, expect, it } from "vitest";
import type { SavedSession } from "../../../sessions/shared/types";
import { lastMonths, totalsOf } from "./totals";

const session = (over: Partial<SavedSession>): SavedSession => ({
  id: "0",
  day: "2026-12-29",
  spotId: null,
  spotName: null,
  km: 10,
  minutes: 60,
  topKnots: 20,
  jibes: 5,
  until: null,
  published: false,
  sketch: "M0 0",
  ...over,
});

describe("a rider's totals", () => {
  it("adds up, and names the sessions the records were set in", () => {
    const totals = totalsOf([
      session({ id: "a", topKnots: null, km: 31 }),
      session({ id: "b", topKnots: 24 }),
      session({ id: "c" }),
    ]);
    expect(totals).toMatchObject({ km: 51, minutes: 180, jibes: 15 });
    expect(totals.fastest?.id).toBe("b");
    expect(totals.longest?.id).toBe("a");
    expect(totalsOf([]).fastest).toBeNull();
  });

  it("puts each in its month, of the twelve up to this one", () => {
    const months = lastMonths(
      [
        session({}),
        session({ day: "2026-02-01" }),
        session({ day: "2025-02-28" }),
      ],
      "2027-01-04",
    );
    expect(months).toHaveLength(12);
    expect(months[0]).toEqual({ month: "2026-02", km: 10, sessions: 1 });
    expect(months.at(-1)).toEqual({ month: "2027-01", km: 0, sessions: 0 });
    expect(months.at(-2)).toEqual({ month: "2026-12", km: 10, sessions: 1 });
  });
});
