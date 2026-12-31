import { describe, expect, it } from "vitest";
import { countFresh } from "./fresh";

const NOW = Date.parse("2026-12-31T12:00:00Z");
const said = (createdAt: string, mine = false) => ({ createdAt, mine });

describe("what is new at a spot", () => {
  const shown = {
    events: [
      { id: "e1", mine: false },
      { id: "e2", mine: true },
    ],
    rides: [
      { id: "r1", mine: false, day: "2026-12-30" },
      { id: "r2", mine: true, day: "2026-12-30" },
      { id: "r3", mine: false, day: "2026-12-01" },
    ],
    comments: [
      said("2026-12-31T09:00:00Z"),
      said("2026-12-31T08:00:00Z", true),
      said("2026-12-28T09:00:00Z"),
      said("2026-11-01T09:00:00Z"),
    ],
  };

  it("is the past week's on a first visit, without the reader's own", () => {
    expect(countFresh(shown, null, NOW)).toBe(3);
  });

  it("is what was not there at the last look", () => {
    const at = Date.parse("2026-12-30T12:00:00Z");
    // One comment, the event, and both rides, one of them saved late.
    expect(countFresh(shown, { at, ids: [] }, NOW)).toBe(4);
    expect(countFresh(shown, { at, ids: ["e1", "r1", "r3"] }, NOW)).toBe(1);
    expect(countFresh(shown, { at: NOW, ids: ["e1", "r1", "r3"] }, NOW)).toBe(
      0,
    );
  });
});
