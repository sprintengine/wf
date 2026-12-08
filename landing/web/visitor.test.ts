import { describe, expect, it } from "vitest";
import { PREFS_KEY } from "../../force5/src/prefs";
import { FAVOURITES_KEY } from "../../shared/web/favourites";
import { TOUR_KEY } from "../../src/tourOffer";
import {
  OLDER_KEYS,
  VISITED_KEY,
  hasVisited,
  markVisited,
  opensLanding,
} from "./visitor";

const memory = (start: Record<string, string> = {}) => {
  const data = new Map(Object.entries(start));
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
  };
};

describe("a device that has used the site", () => {
  it("is one that any page but the landing page has marked", () => {
    const storage = memory();
    expect(hasVisited(storage)).toBe(false);
    markVisited(storage);
    expect(storage.getItem(VISITED_KEY)).toBe("1");
    expect(hasVisited(storage)).toBe(true);
  });

  it("is one that already holds saved spots, settings or the tour's offer", () => {
    expect([...OLDER_KEYS].sort()).toEqual(
      [FAVOURITES_KEY, PREFS_KEY, TOUR_KEY].sort(),
    );
    for (const key of OLDER_KEYS)
      expect(hasVisited(memory({ [key]: "{}" }))).toBe(true);
  });

  it("is also a browser that keeps nothing, or that refuses to say", () => {
    expect(hasVisited(null)).toBe(true);
    expect(
      hasVisited({
        getItem: () => {
          throw new Error("denied");
        },
        setItem: () => {},
      }),
    ).toBe(true);
  });
});

describe("the address that opens the landing page", () => {
  const at = (pathname: string, search = "") => ({ pathname, search });

  it("is the bare root, for a first-time visitor", () => {
    expect(opensLanding(at("/"), false)).toBe(true);
    expect(opensLanding(at("/", "?"), false)).toBe(true);
    expect(opensLanding(at("/"), true)).toBe(false);
  });

  it("is never the root with something asked of it", () => {
    for (const search of ["?map", "?settings", "?spot=keel", "?tour", "?about"])
      expect(opensLanding(at("/", search), false)).toBe(false);
  });

  it("is never another page", () => {
    expect(opensLanding(at("/spot/keel"), false)).toBe(false);
    expect(opensLanding(at("/ai"), false)).toBe(false);
    expect(opensLanding(at("/stars", "?welcome"), false)).toBe(false);
  });

  it("is the root with ?welcome, for anybody", () => {
    expect(opensLanding(at("/", "?welcome"), true)).toBe(true);
    expect(opensLanding(at("/", "?welcome"), true, false)).toBe(true);
  });

  it("is not the bare root in a build that keeps it for the Spot finder", () => {
    expect(opensLanding(at("/"), false, false)).toBe(false);
  });
});
