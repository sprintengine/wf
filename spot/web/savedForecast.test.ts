import { describe, expect, it } from "vitest";
import { savedKey, surplus, usable, SAVED_MAX_AGE_MS } from "./savedForecast";

const at = Date.parse("2026-12-31T12:00:00Z");
const saved = { key: "a", at, build: "b1", text: "{}" };

describe("a saved forecast", () => {
  it("stands in for six hours of its own Irish day", () => {
    expect(usable(saved, at + 60000, "b1")).toBe(true);
    expect(usable(saved, at + SAVED_MAX_AGE_MS, "b1")).toBe(false);
    const late = { ...saved, at: Date.parse("2026-12-31T23:30:00Z") };
    expect(usable(late, late.at + 60000, "b1")).toBe(true);
    expect(usable(late, late.at + 3600000, "b1")).toBe(false);
  });

  it("never from another build, nor from a clock ahead", () => {
    expect(usable(saved, at, "b2")).toBe(false);
    expect(usable(saved, at - 1, "b1")).toBe(false);
    expect(usable(undefined, at, "b1")).toBe(false);
  });

  it("is kept apart for each model", () => {
    expect(savedKey("x", { model: "gfs", then: "ecmwf" })).not.toBe(
      savedKey("x", { model: "harmonie", then: "ecmwf" }),
    );
  });

  it("goes once enough newer ones are kept", () => {
    const all = [1, 3, 2].map((at) => ({ key: `k${at}`, at }));
    expect(surplus(all, 2)).toEqual(["k1"]);
  });
});
