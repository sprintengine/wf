import { describe, expect, it } from "vitest";
import { mayMatch, type Matchable } from "./match";

const dollymount = { lat: 53.3676, lon: -6.1447 };
const portmarnock = { lat: 53.423, lon: -6.12 };
const brandon = { lat: 52.274, lon: -10.041 };

const lost: Matchable = {
  kind: "lost",
  item: "wing",
  from: "2026-06-06",
  place: dollymount,
};
const found = (over: Partial<Matchable> = {}): Matchable => ({
  ...lost,
  kind: "found",
  from: "2026-06-07",
  ...over,
});

describe("mayMatch", () => {
  it("pairs a lost thing with a find, whichever is asked about", () => {
    expect(mayMatch(lost, found())).toBe(true);
    expect(mayMatch(found(), lost)).toBe(true);
    expect(mayMatch(lost, lost)).toBe(false);
  });

  it("reaches the next beach and not another coast", () => {
    expect(mayMatch(lost, found({ place: portmarnock }))).toBe(true);
    expect(mayMatch(lost, found({ place: brandon }))).toBe(false);
  });

  it("wants the find on or after the first day it may have been lost", () => {
    expect(mayMatch(lost, found({ from: "2026-06-06" }))).toBe(true);
    expect(mayMatch(lost, found({ from: "2026-06-05" }))).toBe(false);
  });

  it("wants the same sort of thing, or one that nobody could name", () => {
    expect(mayMatch(lost, found({ item: "board" }))).toBe(false);
    expect(mayMatch(lost, found({ item: "other" }))).toBe(true);
  });
});
