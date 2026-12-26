import { describe, expect, it } from "vitest";
import { faceFigure, seaFace } from "../../force5/src/waveFace";
import { waveStars } from "../../force5/src/waveStars";
import { loadSpots, spotForecast, windowFor, type HourWaves } from "./forecast";
import { FIXTURE_NOW, fixtureSource } from "./testing";
import { SHELTERED_NOTE, rateWaves } from "./waves";

const HOUR = 3600000;
const WIND = { wind_kn: 12, direction_deg: 90 };
const WEST = 270;
const sea = (height_m: number, period_s: number | null): HourWaves => ({
  height_m,
  period_s,
  direction_deg: 270,
});
const part = (height_m: number, period_s: number | null) => ({
  height_m,
  period_s,
  direction_deg: 270,
});

describe("an hour's waves", () => {
  it("have the stars of the best swell, as the page rates them", () => {
    // Short chop over a small long swell.
    const swell = part(0.6, 12);
    const rated = rateWaves(
      sea(1.6, 5),
      { windsea: part(1.5, 5), swell1: swell },
      WIND,
      true,
      WEST,
    )!;
    const own = { height: 0.6, period: 12, direction: 270 };
    const stars = waveStars({
      height: 1.6,
      period: 5,
      direction: 270,
      parts: [own, { height: 1.5, period: 5, direction: 270 }],
      windFrom: 90,
      windKn: 12,
      facing: WEST,
    })!;
    expect(stars.stars).toBeGreaterThan(0);
    expect(rated).toMatchObject({
      wave_stars: stars.stars,
      wave_potential: stars.potential,
      wave_reasons: stars.reasons,
      rated_swell: swell,
      face_ft: faceFigure(seaFace(own, WEST), "ft"),
    });
  });

  it("have the taller face when two swells earn the same stars", () => {
    const big = part(2.52, 11.9);
    const rated = rateWaves(
      sea(2.6, 12),
      { windsea: big, swell1: part(0.9, 11.9) },
      WIND,
      true,
      WEST,
    )!;
    expect(rated.rated_swell).toEqual(big);
  });

  it("have a face and no stars in the dark", () => {
    const by = (daylight: boolean) =>
      rateWaves(sea(1, 11), undefined, WIND, daylight, WEST)!;
    expect(by(true).wave_stars).toBeGreaterThan(0);
    expect(by(false)).toEqual({
      face_min_m: by(true).face_min_m,
      face_max_m: by(true).face_max_m,
      face_ft: by(true).face_ft,
      wave_stars: null,
    });
  });

  it("are rated whole where no part has a period", () => {
    const whole = rateWaves(sea(1, 11), undefined, WIND, true, WEST);
    expect(whole).not.toHaveProperty("rated_swell");
    expect(
      rateWaves(sea(1, 11), { swell: part(0.8, null) }, WIND, true, WEST),
    ).toEqual(whole);
  });
});

describe("a spot's waves", () => {
  // A short run of a finer model, which names its wind sea's period in its
  // own way (`ppww`), and has no other part.
  async function withFinerRun(extra: Record<string, unknown> = {}) {
    const inner = fixtureSource();
    const pointer = (await inner.json("weather/gfs-wave.json")) as Record<
      string,
      unknown
    > & { base: string; variables: Record<string, unknown> };
    const { spotCoverage: _, ...square } = (await inner.json(
      `weather/${pointer.base}spots/n52w008.json`,
    )) as Record<string, unknown>;
    const { mpww, ...variables } = pointer.variables;
    const base = "met-office-wave-2026091618-5h-v1-0a1b2c3d/";
    return fixtureSource({
      "weather/met-office-wave.json": {
        ...pointer,
        model: "met-office-wave",
        modelName: "Met Office Wave",
        variables: { ...variables, ppww: mpww },
        frames: [],
        horizonHours: 5,
        base,
      },
      [`weather/${base}spots/n52w008.json`]: {
        ...square,
        model: "met-office-wave",
        spotSeries: {
          dollymount: [0, 3, 5].map((hour) => ({
            hour,
            validTime: new Date(FIXTURE_NOW + hour * HOUR).toISOString(),
            values: {
              swh: 1,
              pp1d: 9,
              mwd: 120,
              shww: 0.9,
              ppww: 9,
              mdww: 120,
            },
          })),
        },
      },
      ...extra,
    });
  }
  const dollymount = async (
    source: ReturnType<typeof fixtureSource>,
    perModel = false,
  ) => {
    const spot = (await loadSpots(source)).find((s) => s.id === "dollymount")!;
    return spotForecast(
      source,
      spot,
      windowFor(FIXTURE_NOW, { hours: 12, stepHours: 3 }),
      { now: FIXTURE_NOW, rateWaves: true, perModel },
    );
  };

  it("are read by each model's own names across a handover", async () => {
    const { hours, sources } = await dollymount(await withFinerRun());
    expect(sources.waves?.id).toBe("met-office-wave");
    expect(sources.waves_after?.map((r) => r.id)).toEqual(["gfs-wave"]);
    expect(hours[0].waves?.rated_swell).toEqual({
      height_m: 0.9,
      period_s: 9,
      direction_deg: 120,
    });
    // An hour past its last step, where GFS-Wave has a step of its own: the
    // whole sea and the swell are still the one model's.
    expect(hours[2].waves).toMatchObject({
      height_m: 1,
      period_s: 9,
      direction_deg: 120,
      rated_swell: { height_m: 0.9, period_s: 9, direction_deg: 120 },
    });
    // Then GFS-Wave's own, its wind sea's period under its own name.
    expect(hours[3].waves).toMatchObject({
      height_m: 1.6,
      rated_swell: { height_m: 1.59, period_s: 4.9, direction_deg: 295 },
    });
  });

  it("give the parts themselves only per model", async () => {
    const source = await withFinerRun();
    const [plain, full] = [
      await dollymount(source),
      await dollymount(source, true),
    ];
    plain.hours.forEach((hour, i) => {
      expect(hour.waves).not.toHaveProperty("by_model");
      expect(full.hours[i].waves).toMatchObject(hour.waves!);
      expect(full.hours[i].waves).toHaveProperty("by_model");
    });
  });

  it("are none on sheltered water, which says why", async () => {
    const forecast = await dollymount(
      await withFinerRun({ "climate/dollymount.json": { id: "dollymount" } }),
      true,
    );
    expect(forecast.waves_note).toBe(SHELTERED_NOTE);
    expect(forecast.hours.map((h) => h.waves)).toEqual([
      null,
      null,
      null,
      null,
    ]);
    expect(forecast.sources.waves).toBeNull();
  });
});
