import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

type Place = {
  id: string;
  name: string;
  county: string;
  jurisdiction: string;
  lat: number;
  lon: number;
  sports: string[];
  sportsEvidence: string;
  sourceId: string;
  launchVerified: boolean;
};
const read = (path: string) =>
  JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url), "utf8"));
const places: Place[] = read("data/locations/gb-riding-places.json").records;
const shown: { id: string }[] = read("public/riding-locations.json");

describe("the British riding places", () => {
  it("have ids of their own, none of them on the site", () => {
    const ids = places.map((place) => place.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.every((id) => /^gb-[a-z0-9-]+$/.test(id))).toBe(true);
    const onSite = new Set(shown.map((place) => place.id));
    expect(ids.filter((id) => onSite.has(id))).toEqual([]);
  });

  it("are in Britain, each on its own point", () => {
    for (const { id, lat, lon, jurisdiction } of places) {
      expect(lat, id).toBeGreaterThan(49.8);
      expect(lat, id).toBeLessThan(61);
      expect(lon, id).toBeGreaterThan(-8);
      expect(lon, id).toBeLessThan(2);
      expect(["GB-ENG", "GB-SCT", "GB-WLS"], id).toContain(jurisdiction);
    }
    const points = new Set(places.map(({ lat, lon }) => `${lat},${lon}`));
    expect(points.size).toBe(places.length);
  });

  it("say what each is for and that nobody has checked it", () => {
    const known = ["wingfoiling", "windsurfing", "kitesurfing", "surfing"];
    for (const place of places) {
      expect(place.sports.length, place.id).toBeGreaterThan(0);
      expect(known, place.id).toEqual(expect.arrayContaining(place.sports));
      expect(place.sportsEvidence, place.id).toBe("unverified");
      expect(place.launchVerified, place.id).toBe(false);
      expect(place.sourceId, place.id).toMatch(/^(node|way|relation)\/\d+$/);
    }
  });
});
