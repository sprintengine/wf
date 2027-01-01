import { describe, expect, it } from "vitest";
import { chartCentre, openingPath, saveChartCentre } from "./lastView";

const memory = () => {
  const data = new Map<string, string>();
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
  };
};

describe("the opening address", () => {
  it("leaves the root, the full chart and a spot's chart as they are", () => {
    expect(openingPath("/", "")).toBeNull();
    expect(openingPath("/", "?map")).toBeNull();
    expect(openingPath("/", "?spot=keel")).toBeNull();
    expect(openingPath("/spot/keel", "")).toBeNull();
  });

  it("sends the spot finder's old address on to the root, with its query", () => {
    expect(openingPath("/spots", "")).toBe("/");
    expect(openingPath("/spots/", "?")).toBe("/");
    expect(openingPath("/spots", "?near")).toBe("/?near");
  });

  it("opens Settings at its own address for the words that asked the map for it", () => {
    for (const search of ["?settings", "?spot=keel&settings", "?customise"])
      expect(openingPath("/", search)).toBe("/settings");
    expect(openingPath("/spots", "?options")).toBe("/settings");
    expect(openingPath("/", "?spot=settings")).toBeNull();
  });

  it('sends "About the map", a dialog until January 2027, to Help', () => {
    expect(openingPath("/", "?about")).toBe("/help");
    expect(openingPath("/", "?spot=about")).toBeNull();
  });

  it("reads the full chart's old word as the new one", () => {
    expect(openingPath("/", "?chart")).toBe("/?map");
    expect(openingPath("/", "?chart&tour")).toBe("/?map&tour=");
    expect(openingPath("/", "?spot=keel&chart")).toBe("/?spot=keel");
  });
});

describe("the chart's centre", () => {
  it("is kept, and nothing broken", () => {
    const store = memory();
    expect(chartCentre(store)).toBeNull();
    saveChartCentre({ lat: 53.412345678, lon: -6.123456789 }, store);
    expect(chartCentre(store)).toEqual({ lat: 53.4123, lon: -6.1235 });
    store.setItem("wingfoil.map.centre.v1", "{");
    expect(chartCentre(store)).toBeNull();
  });
});
