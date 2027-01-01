import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { awardsAsked, awardsToAsk } from "./awardNews";

const at = (day: string) => Date.parse(`${day}T12:00:00Z`);

beforeEach(() => {
  const kept = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
  });
});
afterEach(() => vi.unstubAllGlobals());

it("asks once a month, for each account", () => {
  expect(awardsToAsk("a", at("2027-03-02"))).toBe("2027-01");
  awardsAsked("a", "2027-01", { upTo: "2027-01" });
  expect(awardsToAsk("a", at("2027-03-02"))).toBeNull();
  expect(awardsToAsk("b", at("2027-03-02"))).toBe("2027-01");
  expect(awardsToAsk("a", at("2027-03-03"))).toBe("2027-02");
});

it("asks again until the month's winners are picked", () => {
  awardsAsked("a", "2027-02", { upTo: "2027-01" });
  expect(awardsToAsk("a", at("2027-03-03"))).toBe("2027-02");
  awardsAsked("a", "2027-02", { upTo: "2027-02" });
  expect(awardsToAsk("a", at("2027-03-03"))).toBeNull();
});

it("does not wait for winners of before there were any", () => {
  awardsAsked("a", "2026-12", { upTo: null });
  expect(awardsToAsk("a", at("2027-01-20"))).toBeNull();
});
