/**
 * Work out the cards' readings (force5/src/spotReadings.ts) and publish them
 * beside the wave and weather runs they were read from.
 *
 *   npx tsx force5/blend/readings.ts [--root public]
 *                                    [--out <root>/weather/readings.json]
 *                                    [--spots <root>/riding-locations.json]
 *                                    [--now <the time it is, for the sample>]
 *
 * It reads the pointer of every wave and weather model the catalogue
 * publishes, under `--root` at the path the site reads it from, and the spot
 * squares of the runs they name, one square of every model at a time: the
 * weather runs' squares together would not fit the job's memory. Locally that
 * is `public/`, and in the forecast image the directory
 * force5/ingest/fetch_readings.py has just filled from the bucket. A model
 * with no pointer, or one that will not validate, is left out and named. With
 * no wave model or no weather model it fails, and the site reads the models
 * themselves: half the readings would say that no place has any sea.
 *
 * It writes a run as the blends do (./run.ts). In the image it runs as one
 * bundled file (force5/Dockerfile).
 */
import { readFile } from "node:fs/promises";
import { join } from "node:path";
// @ts-expect-error -- scripts/runs.mjs has no declaration file.
import { publishRun } from "../../scripts/runs.mjs";
import { weatherModels, waveModels, type ModelEntry } from "../src/catalog";
import { withSpotSquares, type ReadJson } from "../src/spotData";
import {
  buildReadings,
  parseReadings,
  placeSeries,
  READINGS_BACK_HOURS,
  READINGS_KEY,
  READINGS_PATH,
  readingsPrefix,
  type PlaceSeries,
} from "../src/spotReadings";
import {
  validateWeatherManifest,
  validateWeatherSpots,
  type WeatherManifest,
} from "../src/surface";
import {
  validateWaveManifest,
  validateWaveSpots,
  type WaveManifest,
} from "../src/waves";
import { option, placed, writeRun } from "./run";

interface Runs<M> {
  manifests: { url: string; manifest: M }[];
  missing: string[];
}

/** The pointers of `models` under the root, each checked. */
async function pointers<M extends { model: string }>(
  root: string,
  models: readonly ModelEntry[],
  check: (manifest: M) => M,
): Promise<Runs<M>> {
  const manifests: Runs<M>["manifests"] = [];
  const missing: string[] = [];
  for (const { id, manifestUrl: url } of models) {
    let body: string;
    try {
      body = await readFile(join(root, url), "utf8");
    } catch {
      missing.push(id);
      continue;
    }
    try {
      const manifest = check(JSON.parse(body) as M);
      if (manifest.model !== id)
        throw new Error(`It holds ${manifest.model}, not ${id}.`);
      manifests.push({ url, manifest });
    } catch (error) {
      console.log(
        `Readings: left out ${id}, whose pointer will not validate: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }
  return { manifests, missing };
}

async function main() {
  const root = option("root", "public");
  const out = option("out", join(root, READINGS_PATH));
  const catalogue = option("spots", join(root, "riding-locations.json"));
  const now = new Date(option("now", new Date().toISOString()));
  const waves = await pointers<WaveManifest>(
    root,
    waveModels(),
    validateWaveManifest,
  );
  const weather = await pointers<WeatherManifest>(
    root,
    weatherModels(),
    validateWeatherManifest,
  );
  if (!waves.manifests.length || !weather.manifests.length)
    throw new Error(
      `No usable ${waves.manifests.length ? "weather" : "wave"} manifests under ${root}: nothing to read.`,
    );
  const since = now.getTime() - READINGS_BACK_HOURS * 3600000;
  const squares = [
    ...new Set(
      [...waves.manifests, ...weather.manifests].flatMap(
        ({ manifest }) => manifest.spots.squares,
      ),
    ),
  ].sort();
  const places: Record<string, PlaceSeries> = {};
  for (const square of squares) {
    // A reader of its own, which the loader keeps nothing of once it is gone.
    const read: ReadJson = async (path) =>
      JSON.parse(await readFile(join(root, path), "utf8"));
    const sea = await Promise.all(
      waves.manifests.map(async ({ url, manifest }) =>
        validateWaveSpots(
          await withSpotSquares<WaveManifest, WaveManifest>(
            read,
            url,
            manifest,
            [square],
          ),
        ),
      ),
    );
    const sky = await Promise.all(
      weather.manifests.map(async ({ url, manifest }) =>
        validateWeatherSpots(
          await withSpotSquares<WeatherManifest, WeatherManifest>(
            read,
            url,
            manifest,
            [square],
          ),
        ),
      ),
    );
    const ids = new Set(
      [...sea, ...sky].flatMap((run) => Object.keys(run.spotSeries ?? {})),
    );
    for (const id of ids) {
      const place = placeSeries(sea, sky, id, since);
      if (place) places[id] = place;
    }
  }
  const sources = [
    ...waves.manifests.map(({ manifest }) => ({
      id: manifest.model,
      kind: "wave" as const,
      run: manifest.run,
    })),
    ...weather.manifests.map(({ manifest }) => ({
      id: manifest.model,
      kind: "weather" as const,
      run: manifest.run,
    })),
  ];
  const {
    places: catalogued,
    unplaced,
    blend: run,
  } = await placed(
    buildReadings(places, sources, now),
    READINGS_KEY,
    catalogue,
  );
  const count = Object.keys(run.spotReadings).length;
  if (!count)
    throw new Error("No place read is in the catalogue: nothing to publish.");
  const { pointer, base, files } = publishRun(
    run,
    readingsPrefix(run),
    [],
    catalogued,
  ) as { pointer: object; base: string; files: [string, Buffer][] };
  // What the site will read back, checked before anything is written.
  const checked = parseReadings(JSON.parse(JSON.stringify(pointer)));
  await writeRun(out, files, pointer, base);
  const bytes = files.reduce((sum, [, data]) => sum + data.length, 0);
  const missing = [...waves.missing, ...weather.missing];
  console.log(
    `Readings ${run.run}: ${sources.map((s) => `${s.id} ${s.run}`).join(", ")}; ` +
      `${count} places in ${checked.spots.squares.length} squares, ` +
      `${run.times.length} times, ${Math.round(bytes / 1024)} kB in ${base}` +
      (missing.length
        ? `. Not published, left out: ${missing.join(", ")}`
        : "") +
      (unplaced.length
        ? `. Not in the catalogue, left out: ${unplaced.join(", ")}`
        : ""),
  );
}

main().catch((error: unknown) => {
  console.error(
    `Readings failed: ${error instanceof Error ? error.message : String(error)}`,
  );
  process.exit(1);
});
