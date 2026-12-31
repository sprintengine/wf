// What the Weather field draws at one hour, the sky's cloud and the rain over
// it, read on demand: imported by src/useRain.ts only once the field is on, so
// none of it is in the page a rider who just wants the wind loads. It reads
// the weather runs' pointers (kept for five minutes, as the forecast manifests
// are): ICON-EU's, GFS's and ECMWF's (RAIN_URLS). The first that reaches the
// hour shown leads: its grid and its hours are the picture's, and the cloud and
// the rain are the mean over every run that has the hour (force5/src/fieldMix.ts).
// It reads the frames that hour needs, then the hours either side of it; every
// frame read is kept for the run, so going back through the hours reads nothing. An ICON-EU frame is some 25–30 KB on the
// wire, an hour's rain and total cloud over its whole crop; a GFS or an
// ECMWF frame, on a grid a sixteenth the size, a few KB.
import {
  RAIN_URLS,
  RAIN_VARIABLE,
  framesCarryCloud,
  rainFrameUrl,
  rainIntervals,
  rainRates,
  rainReach,
  rainSourceFor,
  rainStart,
  validateRainFrame,
  type RainFrame,
  type RainView,
} from "../force5/src/rain";
import {
  cloudFramesAt,
  meanField,
  regrid,
  weightedSum,
} from "../force5/src/fieldMix";
import { meanCloud } from "../force5/src/sky";
import {
  validateWeatherManifest,
  type WeatherManifest,
} from "../force5/src/surface";
import type { BundleFrame } from "../force5/src/variables";
import type { Grid } from "../force5/src/weather";
import { forecastUrl } from "../force5/src/urls";
import { clock, dayShort } from "./strip";

const MANIFEST_MS = 5 * 60000;
/** How many hours after the one shown are read behind it, and before it. */
const AHEAD = 3;
const BEHIND = 1;
/** How many runs' frames are kept: one each of the three, and the one before. */
const RUNS_KEPT = 6;

/** A weather run whose frames carry the rain, and the pointer it was read from. */
interface RainRun {
  pointer: string;
  manifest: WeatherManifest;
  frames: readonly BundleFrame[];
}

const pointers = new Map<
  string,
  { at: number; run: Promise<RainRun | null> }
>();
/** The frames of the runs being shown, by base and then url. */
const runs = new Map<string, Map<string, Promise<RainFrame>>>();

async function json(url: string) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url} answered ${response.status}`);
  return response.json();
}

/** A pointer, when it publishes rain frames; null when none (or unreadable). */
function rainRun(pointer: string): Promise<RainRun | null> {
  const kept = pointers.get(pointer);
  if (kept && Date.now() - kept.at < MANIFEST_MS) return kept.run;
  const run = json(forecastUrl(pointer))
    .then((m) => validateWeatherManifest(m as WeatherManifest))
    .then((manifest) =>
      manifest.grid &&
      manifest.frames.length &&
      (manifest.frameVariables ?? Object.keys(manifest.variables)).includes(
        RAIN_VARIABLE,
      )
        ? { pointer, manifest, frames: manifest.frames }
        : null,
    )
    .catch(() => null);
  pointers.set(pointer, { at: Date.now(), run });
  return run;
}

function read(run: RainRun, info: BundleFrame) {
  const { manifest } = run;
  let read_ = runs.get(manifest.base);
  if (!read_) {
    read_ = new Map();
    runs.set(manifest.base, read_);
    // The oldest run read goes first: a pointer moved on has superseded it.
    while (runs.size > RUNS_KEPT) runs.delete(runs.keys().next().value!);
  }
  const url = rainFrameUrl(manifest.base, info, run.pointer);
  let frame = read_.get(url);
  if (!frame) {
    const kept = read_;
    frame = json(url).then((f) =>
      validateRainFrame(f as RainFrame, manifest, info),
    );
    frame.catch(() => kept.delete(url));
    kept.set(url, frame);
  }
  return frame;
}

/** The hours either side of the one shown, so a step through them is quick. */
function prefetch(run: RainRun, shown: readonly BundleFrame[]) {
  if (!shown.length) return;
  const at = run.frames.indexOf(shown[shown.length - 1]);
  const first = run.frames.indexOf(shown[0]);
  if (at < 0 || first < 0) return;
  for (const info of [
    ...run.frames.slice(at + 1, at + 1 + AHEAD),
    ...run.frames.slice(Math.max(0, first - BEHIND), first),
  ])
    void read(run, info).catch(() => undefined);
}

/**
 * Another run's cloud and rain for the column the lead run draws, on the lead's
 * grid: its rain over the same hours, and its cloud at the lead's own steps.
 * Either is null where the run has none, or cannot be read: the mix goes on
 * without it.
 */
async function alongside(
  run: RainRun,
  lead: Grid,
  steps: readonly BundleFrame[],
  from: number,
  to: number,
): Promise<{ rates: Float32Array | null; cloud: Float32Array | null }> {
  const { manifest } = run;
  const grid = manifest.grid!;
  try {
    const wet = rainSourceFor([run], from, to)?.frames ?? [];
    const clouds = framesCarryCloud(manifest)
      ? steps.map((step) =>
          cloudFramesAt(run.frames, Date.parse(step.validTime)),
        )
      : [];
    const [rain, sky] = await Promise.all([
      Promise.all(wet.map((info) => read(run, info))),
      Promise.all(
        clouds.map(async (parts) =>
          weightedSum(
            await Promise.all(
              parts.map(async ({ frame, weight }) => ({
                values:
                  meanCloud([await read(run, frame)], grid) ??
                  new Float32Array(grid.width * grid.height).fill(NaN),
                weight,
              })),
            ),
          ),
        ),
      ),
    ]);
    prefetch(run, wet);
    const known = sky.filter((field): field is Float32Array => field !== null);
    return {
      rates: rain.length ? regrid(rainRates(rain), grid, lead) : null,
      cloud: known.length ? regrid(meanField(known), grid, lead) : null,
    };
  } catch {
    return { rates: null, cloud: null };
  }
}

const when = (time: number) => `${dayShort(time)} ${clock(time)}`;

export interface RainAt {
  /** What the map draws, or null where there is nothing to draw. */
  view: RainView | null;
  /** Why nothing is drawn, said in the map's information; null when it is. */
  note: string | null;
  /** The last hour the rain map reaches, once the run is known. */
  reach: number | null;
}

/**
 * The rain the map shows for a column at `to` whose hours start at `from`:
 * the mean mm/h of the steps inside it (one, for an hourly column).
 */
export async function rainAt(from: number, to: number): Promise<RainAt> {
  const read_ = await Promise.all(RAIN_URLS.map(rainRun));
  const known = read_.filter((run): run is RainRun => run !== null);
  if (!known.length)
    return {
      view: null,
      note: "There is no weather forecast right now. Try again later.",
      reach: null,
    };
  const reaches = known
    .map((run) => rainReach(run.frames))
    .filter((end): end is number => end !== null);
  const starts = known
    .map((run) => rainStart(run.frames))
    .filter((end): end is number => end !== null);
  const reach = reaches.length ? Math.max(...reaches) : null;
  const source = rainSourceFor(known, from, to);
  if (!source)
    return {
      view: null,
      note:
        starts.length && to < Math.min(...starts)
          ? `The weather forecast starts at ${when(Math.min(...starts))}.`
          : reach === null
            ? "There is no weather forecast for this time."
            : `The weather forecast ends at ${when(reach)}.`,
      reach,
    };
  const { run, frames: shown } = source;
  const { manifest } = run;
  try {
    const grid = manifest.grid!;
    const others = known.filter((other) => other !== run);
    const [frames, mixed] = await Promise.all([
      Promise.all(shown.map((info) => read(run, info))),
      Promise.all(
        others.map((other) => alongside(other, grid, shown, from, to)),
      ),
    ]);
    prefetch(run, shown);
    const cloud = framesCarryCloud(manifest) ? meanCloud(frames, grid) : null;
    const clouds = [cloud, ...mixed.map((other) => other.cloud)];
    const rates = [rainRates(frames), ...mixed.map((other) => other.rates)];
    const present = (field: Float32Array | null): field is Float32Array =>
      field !== null;
    const spans = rainIntervals(shown);
    return {
      view: {
        // The hour too: the sky's night is worked out for it, and an hour
        // inside a longer step shows that step's rain under its own sun.
        // And who is in the mix: a run read late, or failed, is another picture.
        key: `${manifest.base}|${shown.map((info) => info.hour).join(",")}|${to}|${others
          .filter((_, k) => mixed[k].rates || mixed[k].cloud)
          .map((other) => other.manifest.base)
          .join(",")}`,
        grid,
        rates: meanField(rates.filter(present)),
        // The sky's cloud, where the run's frames carry it; else the rain alone.
        cloud: clouds.some(present) ? meanField(clouds.filter(present)) : null,
        from: spans[0].start,
        to: spans[spans.length - 1].end,
        time: to,
      },
      note: null,
      reach,
    };
  } catch {
    return {
      view: null,
      note: "We couldn't load the weather for this time.",
      reach,
    };
  }
}
