import { describe, expect, it } from "vitest";
import { DEFAULT_RIDER } from "../../force5/src/stars";
import { bestOf, pickBest, type BestSpot } from "./bestToday";
import type { SpotHour } from "./spotHours";

const HOUR = 3600000;
const NOON = Date.parse("2026-06-10T11:00:00Z");
const spot = {
  id: "nowhere",
  name: "Nowhere",
  county: "Kerry",
  lat: 52,
  lon: -10,
} as BestSpot["spot"];
const hour = (at: number, windKn: number, daylight = true): SpotHour => ({
  time: NOON + at * HOUR,
  windKn,
  gustKn: windKn + 2,
  from: 270,
  daylight,
});
const best = (hours: SpotHour[]) =>
  bestOf(spot, hours, DEFAULT_RIDER, NOON, null);

describe("the most stars left today", () => {
  it("is the longest run of the most stars, from the hour now on", () => {
    const found = best([
      hour(-3, 20),
      hour(0, 20),
      hour(1, 5),
      hour(2, 20),
      hour(3, 20),
    ])!;
    expect(found.stars).toBeGreaterThan(0);
    expect(found.from).toBe(NOON + 2 * HOUR);
    expect(found.to).toBe(NOON + 4 * HOUR);
    expect(found.hour.time).toBe(found.from);
  });

  it("is nothing in no wind, in the dark, and for tomorrow", () => {
    expect(best([hour(0, 3), hour(1, 4)])).toBeNull();
    expect(best([hour(1, 20, false)])).toBeNull();
    expect(best([hour(24, 20)])).toBeNull();
  });

  it("names three spots, the most stars first, one to a county", () => {
    const at = (id: string, county: string, stars: number) =>
      ({
        ...best([hour(0, 20)])!,
        spot: { ...spot, id, county },
        stars,
      }) as BestSpot;
    const picked = pickBest([
      at("a", "Kerry", 2),
      null,
      at("b", "Kerry", 4),
      at("c", "Mayo", 3),
      at("d", "Clare", 5),
      at("e", "Down", 1),
    ]);
    expect(picked.map((p) => p.spot.id)).toEqual(["d", "b", "c"]);
  });
});
