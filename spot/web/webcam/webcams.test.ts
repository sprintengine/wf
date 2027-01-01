import { describe, expect, it } from "vitest";
import type { WaveRow } from "../report/blends";
import type { SpotRow } from "../spot";
import { conditionsAt, webcamsOf } from "./webcams";

const HOUR = 3600_000;
const START = Date.UTC(2026, 11, 30, 12);

function row(
  i: number,
  { daylight = true, wind = {}, weather = {} }: Record<string, unknown> = {},
): SpotRow {
  return {
    time: START + i * HOUR,
    step: 1,
    hour: {
      daylight,
      wind: wind && { wind_kn: 20, gust_kn: 30, direction_deg: 225, ...wind },
      weather: weather && { cloud_pct: 40, visibility_km: 12, ...weather },
    },
  } as unknown as SpotRow;
}
const [estuary] = webcamsOf("kilcrea");
const [beach] = webcamsOf("donabate");
const [, rocks] = webcamsOf("portrane");

describe("the spots with a webcam", () => {
  it("are the ones with a photo, and no other", () => {
    expect(webcamsOf("malahide-estuary")).toEqual([estuary]);
    expect(beach).toBeDefined();
    expect(webcamsOf("brandon")).toEqual([]);
    expect(webcamsOf("constructor")).toEqual([]);
  });
  it("may have several", () => {
    for (const spot of ["portrane", "donabate", "donabate-north-beach"])
      expect(new Set(webcamsOf(spot).map((w) => w.name)).size).toBe(3);
  });
});

describe("conditionsAt", () => {
  it("raises and lowers the water at the rocks from the tide in the photo", () => {
    const rise = (tide: number | null) =>
      conditionsAt(rocks, row(0), null, 0, () => tide)!.rise;
    expect(rise(4.4)).toBeCloseTo(1.5, 5);
    expect(rise(1.4)).toBeCloseTo(-1.5, 5);
    expect(rise(null)).toBe(0);
  });
  it("takes the row's wind, sky and rain in SI units", () => {
    const c = conditionsAt(estuary, row(0), null, 1.5, () => 3)!;
    expect(c.wind).toBeCloseTo(10.29, 2);
    expect(c.gust).toBeCloseTo(15.43, 2);
    expect(c).toMatchObject({ from: 225, cloud: 0.4, rain: 1.5, vis: 12000 });
  });
  it("never gusts under the wind, and guesses a gust the model lacks", () => {
    const at = (gust_kn: number | null) =>
      conditionsAt(estuary, row(0, { wind: { gust_kn } }), null, 0, () => 3)!;
    expect(at(10).gust).toBe(at(10).wind);
    expect(at(null).gust).toBeCloseTo(at(null).wind * 1.3);
  });
  it("raises the lagoon with the tide of an hour before, above its sill only", () => {
    const tide = (high: number) => (t: number) => (t < START ? high : 0);
    const rise = (high: number) =>
      conditionsAt(estuary, row(0), null, 0, tide(high))!.rise;
    expect(rise(2)).toBe(0);
    expect(rise(4.06)).toBeCloseTo(0.6);
    expect(conditionsAt(beach, row(0), null, 0, tide(5))!.rise).toBe(0);
  });
  it("takes each swell and the chop from the finest model that divides the sea", () => {
    const part = (
      height_m: number,
      period_s: number,
      direction_deg: number,
    ) => ({
      height_m,
      period_s,
      direction_deg,
    });
    const model = (parts?: object) => ({
      height_m: 1,
      period_s: 4,
      direction_deg: 230,
      parts,
    });
    const wave = {
      heightM: 0.4,
      periodS: 2.3,
      from: 205,
      models: {
        "ecmwf-wave": model(),
        "gfs-wave": model({ windsea: part(0.6, 3, 224) }),
        "ibi-wave": model({
          windsea: part(0.31, 2.3, 236),
          swell1: part(0.26, 5.2, 147),
          swell2: part(0.07, 9.6, 90),
        }),
      },
    } as unknown as WaveRow;
    expect(conditionsAt(beach, row(0), wave, 0, () => 3)).toMatchObject({
      hs: 1,
      chop: { h: 0.31, t: 2.3, from: 236 },
      swells: [
        { h: 0.26, t: 5.2, from: 147 },
        { h: 0.07, t: 9.6, from: 90 },
      ],
    });
  });
  it("does not take waves running with the wind for a swell", () => {
    const sea = (from: number) =>
      conditionsAt(
        beach,
        row(0, { wind: { direction_deg: 230 } }),
        { heightM: 0.4, periodS: 4, from, models: {} } as unknown as WaveRow,
        0,
        () => 3,
      )!;
    expect(sea(225)).toMatchObject({ swells: [], chop: null });
    expect(sea(100).swells).toEqual([{ h: 0.4, t: 4, from: 100 }]);
  });
  it("reads the open sea from its own model and the beach from the headline", () => {
    const wave = {
      heightM: 0.4,
      periodS: 4,
      from: 120,
      models: {
        "ecmwf-wave": {
          height_m: 1.3,
          period_s: 6,
          direction_deg: 190,
          parts: {
            swell1: { height_m: 0.5, period_s: 9, direction_deg: 170 },
            swell2: { height_m: 0.2, period_s: null, direction_deg: 90 },
          },
        },
      },
    } as unknown as WaveRow;
    expect(conditionsAt(beach, row(0), wave, 0, () => 3)).toMatchObject({
      beach: 0.4,
      hs: 1.3,
      tp: 6,
      dp: 190,
      swells: [{ h: 0.5, t: 9, from: 170 }],
    });
  });
  it("is nothing without a wind", () => {
    expect(
      conditionsAt(beach, row(0, { wind: null }), null, 0, () => 3),
    ).toBeNull();
  });
});
