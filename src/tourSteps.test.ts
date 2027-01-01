import { expect, it } from "vitest";
import { follow, type TourWorld } from "./tourSteps";

const finder: TourWorld = { place: "finder", narrow: false, listShown: true };
const phoneMap: TourWorld = { place: "finder", narrow: true, listShown: false };
const phoneList: TourWorld = { ...phoneMap, listShown: true };
const at = (place: TourWorld["place"]): TourWorld => ({ ...finder, place });

it("goes on to the stars as a phone's list is opened, and back with its map", () => {
  expect(follow("list", phoneMap)).toBe("list");
  expect(follow("list", phoneList)).toBe("stars");
  expect(follow("stars", phoneMap)).toBe("list");
});

it("waits for Next where the list is beside the map", () => {
  expect(follow("list", finder)).toBe("list");
  expect(follow("stars", finder)).toBe("stars");
});

it("follows the rider into Settings, and on to a spot from there", () => {
  expect(follow("stars", at("settings"))).toBe("wind");
  expect(follow("wind", at("settings"))).toBe("wind");
  expect(follow("wind", finder)).toBe("spot");
  expect(follow("spot", at("settings"))).toBe("spot");
});

it("is done on a spot's page, once it has asked for one", () => {
  expect(follow("spot", at("spot"))).toBeNull();
  expect(follow("stars", at("spot"))).toBe("stars");
  expect(follow("spot", at(null))).toBe("spot");
});

it("leaves the offer to be answered", () => {
  expect(follow("offer", at("spot"))).toBe("offer");
});
