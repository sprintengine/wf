import { expect, it } from "vitest";
import { follow } from "./tourSteps";

it("waits on the finder, and follows the rider to their stars and back", () => {
  expect(follow("list", "finder")).toBe("list");
  expect(follow("list", "settings")).toBe("wind");
  expect(follow("wind", "settings")).toBe("wind");
  expect(follow("wind", "finder")).toBe("spot");
  expect(follow("spot", "settings")).toBe("spot");
});

it("is done on a spot's page, once it has asked for one", () => {
  expect(follow("spot", "spot")).toBeNull();
  expect(follow("list", "spot")).toBe("list");
  expect(follow("spot", null)).toBe("spot");
});

it("leaves the offer to be answered", () => {
  expect(follow("offer", "spot")).toBe("offer");
});
