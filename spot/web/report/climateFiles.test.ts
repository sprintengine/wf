import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseClimate } from "./climate";

const spots = JSON.parse(
  readFileSync("force5/ingest/riding-locations-all.json", "utf8"),
) as { id: string }[];

describe("the history files", () => {
  it("has a whole one for every spot, Irish and British", () => {
    const bad = spots.filter(({ id }) => {
      try {
        const c = parseClimate(
          JSON.parse(readFileSync(`public/climate/${id}.json`, "utf8")),
        );
        return c?.id !== id || !(c.waves || c.sheltered);
      } catch {
        return true;
      }
    });
    expect(bad.map((s) => s.id)).toEqual([]);
  });
});
