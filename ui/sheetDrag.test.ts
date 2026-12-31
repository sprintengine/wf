import { describe, expect, it } from "vitest";
import { pullCloses } from "./sheetDrag";

describe("pullCloses", () => {
  const still = { speed: 0, at: 0 };
  it("closes past the line, and at a third of a short sheet", () => {
    expect(pullCloses({ dy: 111, ...still }, 600, 1000)).toBe(true);
    expect(pullCloses({ dy: 100, ...still }, 600, 1000)).toBe(false);
    expect(pullCloses({ dy: 70, ...still }, 180, 1000)).toBe(true);
  });
  it("closes on a flick, but not one held still before it is let go", () => {
    const flick = { dy: 40, speed: 0.9, at: 1000 };
    expect(pullCloses(flick, 600, 1010)).toBe(true);
    expect(pullCloses(flick, 600, 1200)).toBe(false);
    expect(pullCloses({ ...flick, dy: 8 }, 600, 1010)).toBe(false);
  });
});
