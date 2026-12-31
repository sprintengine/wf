import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { shoreFacing } from "../force5/src/shoreFacing";
import { countyName } from "../site/shared/county";
import { FEATURES } from "../shared/web/features";
import { britishPlaces } from "../src/britishPlaces";

const read = (path: string) =>
  JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url), "utf8"));
type Place = { id: string; county: string; tidal?: false };
const site: Place[] = read("public/riding-locations.json");
const all: Place[] = read("force5/ingest/riding-locations-all.json");
const records: (Place & { waterType: string })[] = read(
  "data/locations/gb-riding-places.json",
).records;

describe("Britain's places, switched off", () => {
  it("are not on the site", async () => {
    expect(FEATURES.britain).toBe(false);
    expect(await britishPlaces()).toEqual([]);
    expect(site.some((place) => place.id.startsWith("gb-"))).toBe(false);
  });

  it("follow Ireland's in the list the forecast jobs can read (npm run spots:export)", () => {
    expect(all.slice(0, site.length)).toEqual(site);
    expect(all.slice(site.length).map((place) => place.id)).toEqual(
      records.map((place) => place.id),
    );
    expect(all.filter((p) => p.tidal === false).map((p) => p.id)).toEqual(
      records.filter((p) => p.waterType === "lake").map((p) => p.id),
    );
  });

  it("have a shore facing where the map gives one clearly", () => {
    const facing = records.filter((place) => shoreFacing(place.id) !== null);
    expect(facing.length).toBeGreaterThan(300);
    expect(shoreFacing("gb-hayling-island")).toBe(193);
  });
});

describe("countyName", () => {
  it("says Co. in Ireland alone", () => {
    for (const { county } of site)
      expect(countyName(county)).toBe(`Co. ${county}`);
    for (const { county } of records) expect(countyName(county)).toBe(county);
  });
});
