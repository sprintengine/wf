import { describe, expect, it } from "vitest";
import { markVisited } from "../../landing/web/visitor";
import {
  FIRST_VISIT_MS,
  answerTour,
  offersTour,
  onFirstVisit,
} from "./firstVisit";

const memory = (start: Record<string, string> = {}) => {
  const data = new Map(Object.entries(start));
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
  };
};

describe("a first visit", () => {
  it("starts with the first page that is not the landing page, and ends", () => {
    const storage = memory();
    expect(onFirstVisit(storage)).toBe(false);
    markVisited(storage);
    markVisited(storage);
    expect(onFirstVisit(storage)).toBe(true);
    const later = Date.now() + FIRST_VISIT_MS + 1000;
    expect(onFirstVisit(storage, later)).toBe(false);
    expect(offersTour(storage, later)).toBe(false);
  });

  it("offers the tour until it is answered", () => {
    const storage = memory();
    markVisited(storage);
    expect(offersTour(storage)).toBe(true);
    answerTour(storage);
    expect(offersTour(storage)).toBe(false);
    expect(onFirstVisit(storage)).toBe(true);
  });

  it("is not one for a device that has used the site before", () => {
    const storage = memory({ "wingfoil.spots.v1": "{}" });
    markVisited(storage);
    expect(offersTour(storage)).toBe(false);
  });

  it("offers nothing where the device keeps nothing", () => {
    expect(offersTour(null)).toBe(false);
  });
});
