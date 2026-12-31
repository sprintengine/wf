// The weather mix: one place's cloud, rain and air temperature from every
// weather model that reaches the hour, rather than from one model alone. The
// first model that reaches an hour still gives its step, its cadence and every
// other reading (pressure, visibility, CAPE); the mix changes four of them:
//
// - cloud, as it is seen (`seenCloud`): each model's three layers with thin
//   high cloud counted for half, and the mean of the models;
// - rain, the mean of what each model has fall in the step's own interval;
// - air temperature, the mean;
// - the present-weather code, only where it contradicts those: a dry sky is
//   graded from the mixed cloud, and plain rain or drizzle that the models
//   together have no rain for is the sky behind it. Fog, snow, ice and thunder
//   stay the code's: they are for safety, or no mean can say them.
//
// Checked on three months of forecasts for Dublin and Cork airports
// (docs/LIVE_FORECAST_PIPELINE.md, "The weather mix"). Dependency-free, so the
// browser and the forecast server mix alike. The Python half of `seenCloud`,
// for the map's frames, is force5/ingest/sky_cover.py.

/** How much of each layer's cover dulls the day; sky_cover.py `WEIGHTS`. */
export const CLOUD_WEIGHTS = { clcl: 1, clcm: 0.9, clch: 0.5 } as const;

type Values = Readonly<Record<string, number | null>>;
const finite = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);

/**
 * Cloud as it is seen, per cent: the three layers overlapping at random, thin
 * high cloud at half its cover. A model's own total where it gives no layers;
 * null where it gives neither.
 */
export function seenCloud(values: Values | undefined): number | null {
  if (!values) return null;
  let clear = 1;
  for (const [name, weight] of Object.entries(CLOUD_WEIGHTS)) {
    const cover = values[name];
    if (!finite(cover)) return finite(values.clct) ? values.clct : null;
    clear *= 1 - (weight * cover) / 100;
  }
  return 100 * (1 - clear);
}

/** One step of a model's series, on the clock. */
export interface MixStep {
  /** When it is for, ms. */
  time: number;
  /** The hours its rain total covers, ending at `time`; null with no interval. */
  hours: number | null;
  values: Values;
}

const HOUR = 3600000;
/** The widest gap between two steps still read across: ECMWF's six hours. */
const MAX_GAP = 6 * HOUR;

/** A reading at `time`, linear between the steps either side; null past either end. */
function readAt(
  steps: readonly MixStep[],
  time: number,
  read: (values: Values) => number | null | undefined,
): number | null {
  // The first step at or after the time.
  let low = 0;
  let high = steps.length;
  while (low < high) {
    const mid = (low + high) >> 1;
    if (steps[mid].time < time) low = mid + 1;
    else high = mid;
  }
  const after = steps[low];
  if (!after) return null;
  const b = read(after.values);
  if (!finite(b)) return null;
  if (after.time === time) return b;
  const before = steps[low - 1];
  if (!before || after.time - before.time > MAX_GAP) return null;
  const a = read(before.values);
  if (!finite(a)) return null;
  return a + ((b - a) * (time - before.time)) / (after.time - before.time);
}

/**
 * The rain a model has fall from `start` to `end`, mm: each of its intervals'
 * totals spread evenly over it. Null unless its intervals cover the whole span.
 */
function rainIn(
  steps: readonly MixStep[],
  start: number,
  end: number,
): number | null {
  let total = 0;
  let covered = 0;
  for (const { time, hours, values } of steps) {
    if (!hours || !finite(values.precip)) continue;
    const from = time - hours * HOUR;
    if (from >= end) break;
    const share = Math.min(time, end) - Math.max(from, start);
    if (share <= 0) continue;
    total += (values.precip * share) / (time - from);
    covered += share;
  }
  return covered >= end - start - 60000 ? total : null;
}

const mean = (values: readonly (number | null)[]): number | null => {
  const known = values.filter(finite);
  return known.length
    ? known.reduce((sum, value) => sum + value, 0) / known.length
    : null;
};
const tenth = (value: number) => Math.round(value * 10) / 10;

/** Cloud in oktas' halves, as fetch_gfs_weather.py `CLOUD_STEPS` grades GFS's sky. */
const SKY_STEPS = [18.75, 43.75, 81.25] as const;
/** The dry-sky code of a cloud cover: 0 clear, 1 mainly clear, 2 partly, 3 overcast. */
export function skyCode(cloud: number): number {
  const at = SKY_STEPS.findIndex((step) => cloud < step);
  return at < 0 ? SKY_STEPS.length : at;
}

/** Less than this an hour, over all the models, is a dry hour. */
const DRY_MM_PER_HOUR = 0.1;
/** Plain rain, drizzle and rain showers, now or in the past hour: WMO 4677. */
const plainRain = (code: number) =>
  code === 20 ||
  code === 21 ||
  code === 25 ||
  (code >= 50 && code <= 55) ||
  (code >= 58 && code <= 65) ||
  (code >= 80 && code <= 82);

/** The lead model's code, where the mixed cloud and rain do not contradict it. */
function mixedCode(
  code: number | null | undefined,
  cloud: number | null,
  mmPerHour: number | null,
): number | null | undefined {
  if (!finite(code) || cloud === null) return code;
  const dry = mmPerHour !== null && mmPerHour < DRY_MM_PER_HOUR - 1e-9;
  return (code >= 0 && code <= 3) || (plainRain(code) && dry)
    ? skyCode(cloud)
    : code;
}

/**
 * Each of `lead`'s steps with its cloud, rain, air temperature and dry-sky
 * code mixed over every one of `models` that reaches it, the lead's own model
 * among them. The lead's readings are kept where no model has one.
 */
export function mixWeather<S extends MixStep>(
  lead: readonly S[],
  models: readonly (readonly MixStep[])[],
): S[] {
  return lead.map((step) => {
    const { time, hours, values } = step;
    const at = (read: (values: Values) => number | null | undefined) =>
      mean(models.map((steps) => readAt(steps, time, read)));
    const cloud = at(seenCloud);
    const air = at((v) => v.t2m);
    // Only where the lead has a total of its own: initialization has no interval.
    const rain =
      hours && finite(values.precip)
        ? mean(models.map((s) => rainIn(s, time - hours * HOUR, time)))
        : null;
    const mixed: Record<string, number | null> = { ...values };
    if (cloud !== null) mixed.clct = Math.round(cloud);
    if (air !== null) mixed.t2m = tenth(air);
    if (rain !== null) mixed.precip = tenth(rain);
    const code = mixedCode(
      values.ww,
      cloud,
      rain === null || !hours ? null : rain / hours,
    );
    if (code !== undefined) mixed.ww = code;
    return { ...step, values: mixed };
  });
}
