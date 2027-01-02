// The cards' readings as a run of spot squares (force5/src/spotReadings.ts):
// the job over the sample runs (force5/blend/readings.ts), read back through
// the site's one spot loader, and held to what the models themselves say.
import { execFileSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { withSpotSquares, type ReadJson } from "../force5/src/spotData";
import {
  checkReadingsSpots,
  loadReadingsSquares,
  parseReadings,
  READINGS_PATH,
  readingsFor,
  readingsOf,
  staleReadings,
  type Readings,
} from "../force5/src/spotReadings";
import type { WeatherManifest } from "../force5/src/surface";
import type { WaveManifest } from "../force5/src/waves";

const HOUR = 3600000;
let root = "";
let log = "";
let run: Readings;
const read: ReadJson = async (path) =>
  JSON.parse(readFileSync(join(root, path), "utf8"));
const whole = async <M>(path: string) =>
  (await withSpotSquares(read, path, (await read(path)) as never)) as M;

beforeAll(async () => {
  root = mkdtempSync(join(tmpdir(), "readings-"));
  cpSync(
    join(import.meta.dirname, "fixtures", "weather"),
    join(root, "weather"),
    { recursive: true },
  );
  const wave = JSON.parse(
    readFileSync(join(root, "weather", "gfs-wave.json"), "utf8"),
  ) as WaveManifest;
  log = execFileSync(
    join("node_modules", ".bin", "tsx"),
    [
      "force5/blend/readings.ts",
      "--root",
      root,
      "--spots",
      "public/riding-locations.json",
      "--now",
      wave.runTime,
    ],
    { encoding: "utf8" },
  );
  run = parseReadings(await read(READINGS_PATH));
}, 30000);
afterAll(() => rmSync(root, { recursive: true, force: true }));

describe("the cards' readings as a run of spot squares", () => {
  it("names the models read and those not published", () => {
    expect(run.sources.map(({ id }) => id)).toContain("gfs-wave");
    expect(new Set(run.sources.map(({ kind }) => kind))).toEqual(
      new Set(["wave", "weather"]),
    );
    expect(log).toMatch(/Not published, left out: .*mi-swan/);
  });

  it("say of every place what the models say of it", async () => {
    const loaded = await loadReadingsSquares(read, run, run.spots.squares);
    expect(loaded.failed).toEqual([]);
    const models = async <M>(kind: string) =>
      Promise.all(
        run.sources
          .filter((source) => source.kind === kind)
          .map(({ id }) => whole<M>(`weather/${id}.json`)),
      );
    const waves = await models<WaveManifest>("wave");
    const weather = await models<WeatherManifest>("weather");
    const from = Date.parse(run.runTime);
    const axis = Array.from({ length: 30 }, (_, h) =>
      new Date(from + h * HOUR).toISOString(),
    );
    const ids = Object.keys(loaded.spotReadings);
    expect(ids.length).toBeGreaterThan(5);
    const places = readingsOf(loaded, ids, axis);
    for (const id of ids) {
      const said = places.get(id)!;
      const models = readingsFor(waves, weather, id, axis);
      expect(said.sky).toEqual(models.sky);
      expect(said.inland).toBe(models.inland);
      for (const key of ["air", "cloud", "rain"] as const)
        models[key].forEach((value, i) =>
          value === null
            ? expect(said[key][i]).toBeNull()
            : expect(said[key][i]).toBeCloseTo(value, 1),
        );
      models.sea.forEach((sea, i) =>
        sea === null
          ? expect(said.sea[i]).toBeNull()
          : expect(said.sea[i]!.height).toBeCloseTo(sea.height, 1),
      );
    }
  });

  it("have nothing for a place no run reaches, and no reading past the last step", async () => {
    const loaded = await loadReadingsSquares(read, run, run.spots.squares);
    const [id] = Object.keys(loaded.spotReadings);
    const late = new Date(Date.parse(run.coverage.to) + 5 * HOUR);
    const places = readingsOf(loaded, [id, "nowhere"], [late.toISOString()]);
    expect(places.get(id)!.air).toEqual([null]);
    expect(places.get("nowhere")).toMatchObject({ air: [], inland: false });
  });

  it("names a square it could not read, and is too old after six hours", async () => {
    const [square] = run.spots.squares;
    const loaded = await loadReadingsSquares(
      (path) =>
        path.includes(square) ? Promise.reject(new Error("404")) : read(path),
      run,
      run.spots.squares,
    );
    expect(loaded.failed).toEqual([square]);
    const made = Date.parse(run.generatedAt);
    expect(staleReadings(run, made + 5 * HOUR)).toBe(false);
    expect(staleReadings(run, made + 7 * HOUR)).toBe(true);
  });

  it("refuses a pointer or a place that does not hold together", () => {
    expect(() => parseReadings({ ...run, kind: "blend" })).toThrow();
    expect(() => parseReadings({ ...run, axes: [[2, 1]] })).toThrow(/steps/);
    expect(() => parseReadings({ ...run, axes: [[99999]] })).toThrow(/steps/);
    expect(() =>
      checkReadingsSpots(run, {
        brandon: { sea: { axis: 0, height: [1], period: [1], from: [1] } },
      }),
    ).toThrow(/brandon/);
    expect(() => checkReadingsSpots(run, { brandon: {} })).toThrow(/brandon/);
  });
});
