/**
 * What a card says of each riding place beside its wind: the sky, the air, the
 * cloud, the rain and the sea, worked out once an hour from every wave and
 * weather model the site publishes, and read by the finder as one small file a
 * square where it read every model's own (src/finder/useReadings.ts).
 *
 * The `readings` job (force5/blend/readings.ts, run by
 * force5/ingest/fetch_readings.py) reads each place as the site does from the
 * models themselves: its weather handed on from run to run and mixed
 * (`handedWeatherSource`), its sea handed on the same way
 * (`handedWaveSource`). It keeps those series' own steps and only the readings
 * a card shows, so a card says the same either way (`readingsFor`,
 * `readingsOf`). Nothing is interpolated.
 *
 * It is published as a run, the way the blends are (docs/TILING_DESIGN.md,
 * decision 6): the pointer `weather/readings.json` holds the times, and each
 * place sits under `spotReadings` in the 2° square it falls in. Most places'
 * series have the same steps, so the steps are listed once, in the pointer's
 * `axes`, and a place names its own by number.
 */
import {
  checkBase,
  checkSpotIndex,
  loadSpotSquares,
  mergeSpots,
  SPOT_KEYS,
  type ReadJson,
  type SpotIndex,
} from "./spotData";
import {
  handedWeatherSource,
  presentWeather,
  weatherAtAxis,
  weatherSources,
  type PresentWeather,
  type WeatherManifest,
} from "./surface";
import { VARIABLE_MATCH_HOURS, variableValue } from "./variables";
import {
  handedWaveSource,
  waveAtAxis,
  waveSources,
  type WaveManifest,
} from "./waves";

export const READINGS_PATH = "weather/readings.json";
export const READINGS_SCHEMA = 2;
/** The one per-spot key the readings' squares carry. */
export const READINGS_KEY = "spotReadings";
/** How old the readings may be before the models are read instead (the job is hourly). */
export const READINGS_MAX_AGE_HOURS = 6;
/** How far behind the clock they begin: today's hours, and the evening before. */
export const READINGS_BACK_HOURS = 30;

const HOUR = 3600000;

/**
 * The sea at one column: its height in metres, its period in seconds, and the
 * way it comes from, in degrees.
 */
export interface Sea {
  height: number;
  period: number | null;
  direction: number | null;
}

/** One place's sky, air and sea, a value per strip column (null where none is near). */
export interface PlaceReadings {
  sky: (PresentWeather | null)[];
  /** The air, °C. */
  air: (number | null)[];
  /** The cloud over the place, its whole cover, per cent. */
  cloud: (number | null)[];
  /** The rain in the hour (the step) ending at the column, mm. */
  rain: (number | null)[];
  sea: (Sea | null)[];
  /**
   * The open sea's waves do not reach the place (a lake, a lough, a harbour
   * inside its walls): the wave runs are read and none of them has it, where
   * the weather's has. A card keeps its Waves row, empty.
   */
  inland: boolean;
}

const nothing = (): PlaceReadings => ({
  sky: [],
  air: [],
  cloud: [],
  rain: [],
  sea: [],
  inland: false,
});

/** A place's readings from the models' own merged runs, on the strip's axis. */
export function readingsFor(
  waves: readonly WaveManifest[],
  weather: readonly WeatherManifest[],
  spotId: string,
  axis: readonly string[],
): PlaceReadings {
  const out = nothing();
  const sky = handedWeatherSource(weatherSources(weather, spotId));
  if (sky) {
    const steps = weatherAtAxis(sky.series, axis);
    out.sky = steps.map((step) =>
      presentWeather(variableValue(step, sky.fields.present)),
    );
    out.air = steps.map((step) => variableValue(step, sky.fields.air));
    out.cloud = steps.map((step) => variableValue(step, sky.fields.cloud));
    out.rain = steps.map((step) => variableValue(step, sky.fields.rain));
  }
  const sea = handedWaveSource(waveSources(waves, spotId));
  if (sea) {
    const { height, period, direction } = sea.fields.total;
    out.sea = waveAtAxis(sea.series, axis).map((step) => {
      const h = variableValue(step, height);
      return h === null
        ? null
        : {
            height: h,
            period: variableValue(step, period),
            direction: variableValue(step, direction),
          };
    });
  }
  // Read where the weather's runs are read: a place whose square is not in
  // yet is not inland, only not known.
  out.inland = !sea && !!sky && waves.length > 0;
  return out;
}

type Series = (number | null)[];

/** One place's weather, a value per step of `axes[axis]`. */
export interface PublishedWeather {
  axis: number;
  /** The present weather's code (presentWeather.ts). */
  code: Series;
  /** Tenths of a degree. */
  air: Series;
  /** Per cent. */
  cloud: Series;
  /** Tenths of a millimetre, in the step ending there. */
  rain: Series;
}
/** One place's sea: centimetres, tenths of a second and whole degrees. */
export interface PublishedSea {
  axis: number;
  height: Series;
  period: Series;
  from: Series;
}
/** One place. No `sea` is a place the open sea's waves do not reach. */
export interface PublishedReadings {
  weather?: PublishedWeather;
  sea?: PublishedSea;
}
export type SpotReadings = Record<string, PublishedReadings>;

interface ReadingsHead {
  schemaVersion: typeof READINGS_SCHEMA;
  kind: "readings";
  model: "readings";
  /** The hour they were worked out, YYYYMMDDHH. */
  run: string;
  runTime: string;
  generatedAt: string;
  coverage: { from: string; to: string };
  /** Every time any place has a step at, in order. */
  times: string[];
  /** The steps the places' series have, each a list of places in `times`. */
  axes: number[][];
  /** The runs they were read from. */
  sources: { id: string; kind: "wave" | "weather"; run: string }[];
}
/** The readings as the job works them out, every place in hand. */
export interface ReadingsRun extends ReadingsHead {
  spotReadings: SpotReadings;
}
/** The published pointer: no places, the squares they are in. */
export interface Readings extends ReadingsHead {
  base: string;
  spots: SpotIndex;
}
/** The pointer with the places of the squares read so far. */
export interface LoadedReadings extends Readings {
  spotReadings: SpotReadings;
  loaded: readonly string[];
  failed: readonly string[];
}

/** A place's own steps, in milliseconds, before the run's axes are known. */
export interface PlaceSeries {
  weather?: { at: number[] } & Omit<PublishedWeather, "axis">;
  sea?: { at: number[] } & Omit<PublishedSea, "axis">;
}

const scaled = (value: number | null, by: number) =>
  value === null ? null : Math.round(value * by);

/** One place read from the models, from `since` on, or null where none has it. */
export function placeSeries(
  waves: readonly WaveManifest[],
  weather: readonly WeatherManifest[],
  spotId: string,
  since: number,
): PlaceSeries | null {
  const out: PlaceSeries = {};
  const recent = <S extends { validTime: string }>(series: readonly S[]) =>
    series
      .map((step) => ({ step, at: Date.parse(step.validTime) }))
      .filter(({ at }) => at >= since);
  const sky = handedWeatherSource(weatherSources(weather, spotId));
  if (sky) {
    const steps = recent(sky.series);
    const read = (name: string | null, by = 1) =>
      steps.map(({ step }) => scaled(variableValue(step, name), by));
    if (steps.length)
      out.weather = {
        at: steps.map(({ at }) => at),
        code: read(sky.fields.present),
        air: read(sky.fields.air, 10),
        cloud: read(sky.fields.cloud),
        rain: read(sky.fields.rain, 10),
      };
  }
  const sea = handedWaveSource(waveSources(waves, spotId));
  if (sea) {
    const { height, period, direction } = sea.fields.total;
    const steps = recent(sea.series);
    const read = (name: string | null, by = 1) =>
      steps.map(({ step }) => scaled(variableValue(step, name), by));
    if (steps.length)
      out.sea = {
        at: steps.map(({ at }) => at),
        height: read(height, 100),
        period: read(period, 10),
        from: read(direction).map((d) => (d === null ? null : d % 360)),
      };
  }
  return out.weather || out.sea ? out : null;
}

const iso = (at: number) => new Date(at).toISOString().replace(".000Z", "Z");

/** The run of `places`, its times and steps numbered. */
export function buildReadings(
  places: Readonly<Record<string, PlaceSeries>>,
  sources: ReadingsHead["sources"],
  now = new Date(),
): ReadingsRun {
  const series = Object.values(places).flatMap((place) =>
    [place.weather, place.sea].filter((part) => !!part),
  );
  const instants = [...new Set(series.flatMap((part) => part.at))].sort(
    (a, b) => a - b,
  );
  const index = new Map(instants.map((at, i) => [at, i]));
  const axes: number[][] = [];
  const known = new Map<string, number>();
  const axisOf = (at: readonly number[]) => {
    const steps = at.map((when) => index.get(when)!);
    const key = steps.join();
    let number = known.get(key);
    if (number === undefined) {
      known.set(key, (number = axes.length));
      axes.push(steps);
    }
    return number;
  };
  const spotReadings: SpotReadings = {};
  for (const id of Object.keys(places).sort()) {
    const { weather, sea } = places[id];
    const place: PublishedReadings = {};
    if (weather) {
      const { at, ...values } = weather;
      place.weather = { axis: axisOf(at), ...values };
    }
    if (sea) {
      const { at, ...values } = sea;
      place.sea = { axis: axisOf(at), ...values };
    }
    spotReadings[id] = place;
  }
  const hour = iso(Math.floor(now.getTime() / HOUR) * HOUR);
  const times = instants.map(iso);
  return {
    schemaVersion: READINGS_SCHEMA,
    kind: "readings",
    model: "readings",
    run: hour.slice(0, 13).replace(/\D/g, ""),
    runTime: hour,
    generatedAt: now.toISOString(),
    coverage: { from: times[0] ?? "", to: times.at(-1) ?? "" },
    times,
    axes,
    sources,
    [READINGS_KEY]: spotReadings,
  };
}

/** The run directory's name before its hash: `readings-<run>-<hours>h-v2`. */
export function readingsPrefix(
  run: Pick<ReadingsHead, "run" | "runTime" | "coverage">,
): string {
  const reach = Math.max(
    0,
    Math.ceil((Date.parse(run.coverage.to) - Date.parse(run.runTime)) / HOUR) ||
      0,
  );
  return `readings-${run.run}-${reach}h-v${READINGS_SCHEMA}`;
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value);

/** The published pointer, checked; throws with a sentence when it is not one. */
export function parseReadings(body: unknown): Readings {
  if (!isObject(body) || body.kind !== "readings" || body.model !== "readings")
    throw new Error("Not a readings file.");
  if (body.schemaVersion !== READINGS_SCHEMA)
    throw new Error(`Unknown readings schema ${String(body.schemaVersion)}.`);
  const { times, axes } = body;
  if (
    !Array.isArray(times) ||
    !times.every((t) => typeof t === "string" && Number.isFinite(Date.parse(t)))
  )
    throw new Error("The readings' times are not a list of times.");
  if (
    !Array.isArray(axes) ||
    !axes.every(
      (steps) =>
        Array.isArray(steps) &&
        steps.every(
          (c, i) =>
            Number.isInteger(c) &&
            c < times.length &&
            c > (i ? (steps[i - 1] as number) : -1),
        ),
    )
  )
    throw new Error("The readings' steps are malformed.");
  if (!Number.isFinite(Date.parse(String(body.generatedAt))))
    throw new Error("The readings do not say when they were worked out.");
  checkBase(body.base);
  const index = checkSpotIndex(body.spots);
  if (index.keys.length !== 1 || index.keys[0] !== READINGS_KEY)
    throw new Error(`The readings' squares must carry ${READINGS_KEY} alone.`);
  if (SPOT_KEYS.some((key) => key in body))
    throw new Error("The readings' places belong in their squares.");
  return body as unknown as Readings;
}

/** One square's places, checked against the run's steps; throws naming the place. */
export function checkReadingsSpots(
  run: Pick<ReadingsHead, "axes">,
  spots: unknown,
): SpotReadings {
  if (!isObject(spots)) throw new Error("The readings' places are malformed.");
  const holds = (part: unknown, keys: readonly string[]) => {
    if (part === undefined) return true;
    const steps = isObject(part) ? run.axes[part.axis as number] : undefined;
    return (
      !!steps &&
      keys.every((key) => {
        const values = (part as Record<string, unknown>)[key];
        return (
          Array.isArray(values) &&
          values.length === steps.length &&
          values.every((v) => v === null || Number.isInteger(v))
        );
      })
    );
  };
  for (const [id, place] of Object.entries(spots))
    if (
      !isObject(place) ||
      !(place.weather || place.sea) ||
      !holds(place.weather, ["code", "air", "cloud", "rain"]) ||
      !holds(place.sea, ["height", "period", "from"])
    )
      throw new Error(`The readings for ${id} are malformed.`);
  return spots as SpotReadings;
}

/**
 * The pointer with the places of `squares` merged in, read through the one
 * spot loader. A square that cannot be read, or does not hold together, is
 * named in `failed`.
 */
export async function loadReadingsSquares(
  read: ReadJson,
  run: Readings,
  squares: readonly string[],
): Promise<LoadedReadings> {
  const listed = new Set(run.spots.squares);
  const wanted = [...new Set(squares)].filter((s) => listed.has(s)).sort();
  const results = await Promise.allSettled(
    wanted.map(async (square) =>
      checkReadingsSpots(
        run,
        (await loadSpotSquares(read, READINGS_PATH, run, [square]))
          .spotReadings,
      ),
    ),
  );
  const spotReadings: SpotReadings = Object.create(null);
  const loaded: string[] = [];
  const failed: string[] = [];
  results.forEach((result, i) => {
    if (result.status === "rejected") return void failed.push(wanted[i]);
    loaded.push(wanted[i]);
    mergeSpots(spotReadings, result.value, READINGS_KEY);
  });
  return { ...run, spotReadings, loaded, failed };
}

/** Whether the readings were worked out too long ago to show. */
export const staleReadings = (
  run: Pick<ReadingsHead, "generatedAt">,
  now = Date.now(),
) => now - Date.parse(run.generatedAt) > READINGS_MAX_AGE_HOURS * HOUR;

/**
 * For each list of steps, the step nearest each column within
 * `VARIABLE_MATCH_HOURS`, or -1: `variableAtAxis`, asked once for every place.
 */
function nearestSteps(
  run: Pick<ReadingsHead, "times" | "axes">,
  axis: readonly string[],
): number[][] {
  const times = run.times.map((time) => Date.parse(time));
  const columns = axis.map((time) => Date.parse(time));
  const limit = VARIABLE_MATCH_HOURS * HOUR;
  return run.axes.map((steps) =>
    columns.map((when) => {
      let best = -1;
      let distance = Infinity;
      steps.forEach((step, i) => {
        const gap = Math.abs(times[step] - when);
        if (gap < distance) {
          distance = gap;
          best = i;
        }
      });
      return distance <= limit ? best : -1;
    }),
  );
}

/** The published places `ids` on the strip's axis, as `readingsFor` reads the models. */
export function readingsOf(
  run: Pick<ReadingsRun, "times" | "axes" | "spotReadings">,
  ids: readonly string[],
  axis: readonly string[],
): Map<string, PlaceReadings> {
  const nearest = nearestSteps(run, axis);
  const at = (values: Series, step: number, by = 1) => {
    const value = step < 0 ? null : values[step];
    return value === null ? null : value / by;
  };
  return new Map(
    ids.map((id) => {
      const out = nothing();
      const { weather, sea } = run.spotReadings[id] ?? {};
      if (weather) {
        const steps = nearest[weather.axis];
        out.sky = steps.map((s) => presentWeather(at(weather.code, s)));
        out.air = steps.map((s) => at(weather.air, s, 10));
        out.cloud = steps.map((s) => at(weather.cloud, s));
        out.rain = steps.map((s) => at(weather.rain, s, 10));
      }
      if (sea)
        out.sea = nearest[sea.axis].map((s) => {
          const height = at(sea.height, s, 100);
          return height === null
            ? null
            : {
                height,
                period: at(sea.period, s, 10),
                direction: at(sea.from, s),
              };
        });
      out.inland = !sea && !!weather;
      return [id, out];
    }),
  );
}
