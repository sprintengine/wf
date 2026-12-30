import { describe, expect, it } from "vitest";
import { gpxSport, onLand } from "./gpx";

describe("what the file says was done", () => {
  it("turns away a ride on land, and nothing on the water", () => {
    const type = (name: string) => gpxSport(`<trk><type>${name}</type></trk>`);
    for (const land of ["cycling", "Running", "walking", "driving"])
      expect(onLand(type(land))).toBe(true);
    for (const water of ["wind_surfing", "Wingfoil", "kite_surfing", "other"])
      expect(onLand(type(water))).toBe(false);
    expect(onLand(gpxSport("<trk></trk>"))).toBe(false);
  });
});
