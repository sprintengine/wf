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
  unconfirmedSports: string[];
  sportsEvidence: string;
  wingfoilingBasis?: "published" | "from-windsurfing";
  sources: {
    sports: string[];
    publisher: string;
    url?: string;
    read: "page" | "search-summary";
  }[];
  sourceId: string;
  waterType: string;
  launchVerified: boolean;
};
const read = (path: string) =>
  JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url), "utf8"));
const places: Place[] = read("data/locations/gb-riding-places.json").records;
const shown: { id: string }[] = read("public/riding-locations.json");

const stations: { lat: number; lon: number }[] = Object.values(
  read("force5/ingest/tide_stations_gb.json").stations,
);
const km = (a: { lat: number; lon: number }, b: typeof a) =>
  111.2 *
  Math.hypot(
    (a.lon - b.lon) * Math.cos((a.lat * Math.PI) / 180),
    a.lat - b.lat,
  );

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

  it("have a source for every sport they are said to be for", () => {
    const known = ["wingfoiling", "windsurfing", "kitesurfing", "surfing"];
    for (const place of places) {
      const { id, sports, unconfirmedSports, sources } = place;
      const all = [...sports, ...unconfirmedSports];
      expect(all.length, id).toBeGreaterThan(0);
      expect(new Set(all).size, id).toBe(all.length);
      expect(known, id).toEqual(expect.arrayContaining(all));

      // Wingfoiling is the one sport that may rest on another: windsurfing.
      const inferred = place.wingfoilingBasis === "from-windsurfing";
      if (inferred) expect(sports, id).toContain("windsurfing");
      const sourced = new Set(sources.flatMap((source) => source.sports));
      expect([...sourced].sort(), id).toEqual(
        sports.filter((sport) => !(inferred && sport === "wingfoiling")).sort(),
      );
      expect(place.sportsEvidence, id).toBe(
        sports.length ? "published" : "unverified",
      );
      for (const { publisher, url, read: how } of sources) {
        expect(publisher, id).not.toBe("");
        if (url) expect(url, id).toMatch(/^https:\/\/[^ ]+$/);
        expect(["page", "search-summary"], id).toContain(how);
      }
      expect(place.launchVerified, id).toBe(false);
      expect(place.sourceId, id).toMatch(/^(node|way|relation)\/\d+$/);
    }
  });

  it("have a tide station near enough, on the sea", () => {
    for (const place of places)
      if (["sea", "estuary"].includes(place.waterType))
        expect(
          Math.min(...stations.map((station) => km(place, station))),
          place.id,
        ).toBeLessThan(40);
  });
});
