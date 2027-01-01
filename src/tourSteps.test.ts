import { describe, expect, it } from "vitest";
import { follow, tourOrder, type TourWorld } from "./tourSteps";

const world = (w: Partial<TourWorld> = {}): TourWorld => ({
  place: "finder",
  narrow: false,
  listShown: true,
  zoomed: false,
  hoursSeen: false,
  social: false,
  layersOpen: false,
  ...w,
});

describe("the tour follows what the rider does", () => {
  it("waits for the zoom, then the list on a phone, then a spot", () => {
    const phone = { narrow: true, listShown: false };
    expect(follow("zoom", world(phone))).toBe("zoom");
    expect(follow("zoom", world({ ...phone, zoomed: true }))).toBe("list");
    expect(follow("list", world(phone))).toBe("list");
    expect(follow("list", world({ ...phone, listShown: true }))).toBe("spot");
    expect(follow("spot", world(phone))).toBe("list");
    expect(follow("zoom", world({ zoomed: true }))).toBe("spot");
  });

  it("goes through a spot's page", () => {
    const spot = (w: Partial<TourWorld> = {}) => world({ place: "spot", ...w });
    expect(follow("spot", spot())).toBe("forecast");
    expect(follow("zoom", spot())).toBe("forecast");
    expect(follow("forecast", spot({ hoursSeen: true }))).toBe("hours");
    expect(follow("hours", spot({ hoursSeen: true }))).toBe("hours");
    expect(follow("social", spot({ social: true }))).toBe("comments");
    expect(follow("comments", spot({ social: true }))).toBe("comments");
  });

  it("ends once the layers have been opened and shut", () => {
    const chart = (layersOpen = false) => world({ place: "chart", layersOpen });
    expect(follow("chart", chart())).toBe("layers");
    expect(follow("layers", chart())).toBe("layers");
    expect(follow("layers", chart(true))).toBe("field");
    expect(follow("field", chart(true))).toBe("field");
    expect(follow("field", chart())).toBe("end");
  });

  it("meets a rider who has gone somewhere else", () => {
    expect(follow("zoom", world({ place: "chart" }))).toBe("finder");
    expect(follow("finder", world())).toBe("zoom");
    expect(follow("social", world())).toBe("spot");
    expect(follow("layers", world())).toBe("chart");
    expect(follow("chart", world())).toBe("chart");
    expect(follow("layers", world({ place: "spot" }))).toBe("chart");
    expect(follow("social", world({ place: null }))).toBe("social");
  });
});

it("counts only the steps there are", () => {
  expect(tourOrder(true, true, false)).toHaveLength(10);
  expect(tourOrder(false, false, false)).toHaveLength(7);
  expect(tourOrder(false, true, true)[0]).toBe("finder");
});
