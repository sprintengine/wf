import { describe, expect, it } from "vitest";
import { fitPadding, fitPaddingOver } from "./chartPanel";

describe("fitPaddingOver", () => {
  it("keeps a fitted place a margin above the map's dock", () => {
    expect(fitPaddingOver(96)).toEqual({ ...fitPadding, bottom: 120 });
  });

  it("keeps the usual margin where there is no dock, or a shallow one", () => {
    expect(fitPaddingOver(0)).toEqual(fitPadding);
    expect(fitPaddingOver(10).bottom).toBe(fitPadding.bottom);
  });

  it("stands a place clear of the legend that stays beside the list", () => {
    expect(fitPaddingOver(37, true).left).toBeGreaterThan(74 + 31);
    expect(fitPaddingOver(37).left).toBe(fitPadding.left);
  });
});
