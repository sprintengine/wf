import { describe, expect, it } from "vitest";
import { placeInAddress } from "./location";

describe("placeInAddress", () => {
  it("reads the place that a link names", () => {
    expect(placeInAddress("?tab=near&near=53.476,-6.118")).toEqual({
      lat: 53.476,
      lon: -6.118,
    });
  });
  it("is null without one, or with one that is nowhere", () => {
    for (const search of [
      "",
      "?near=",
      "?near=53",
      "?near=a,b",
      "?near=95,1",
      "?near=,",
    ])
      expect(placeInAddress(search)).toBeNull();
  });
});
