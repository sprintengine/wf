/**
 * The forecast for a watch, mounted at /api/watch: the spots near a place
 * ranked by their stars on each day, and one spot's hours and tides. It answers from the
 * same code as the MCP tools (forecast.ts), so a watch shows the site's stars.
 *
 * A watch app has as little as 96 KB for its code and its data together, so an
 * answer holds only what the screen draws: whole knots, and times in Unix
 * seconds, which the watch puts in its own words.
 *
 * Read-only and public. The place is rounded to about a kilometre before it is
 * used, it is not logged here, and no cache may keep an answer that names it.
 */
import { Hono } from "hono";
import { z } from "zod";
import { irishMidnight } from "../../force5/src/timeline.js";
import { seaFace } from "../../force5/src/waveFace.js";
import { waveStars } from "../../force5/src/waveStars.js";
import { DEFAULT_STARS_FROM, leadModels } from "../../force5/src/lead.js";
import {
  daySun,
  dublinDate,
  findSessions,
  forecastReach,
  loadSpots,
  spotForecast,
  windowFor,
  type HourWaves,
  type ModelRun,
  type RidingSpot,
} from "./forecast.js";
import type { ForecastSource } from "./httpSource.js";
import { riderOf } from "./rating.js";

export interface WatchDeps {
  source: ForecastSource;
  /** The clock "now" is read from. Tests pin it to the fixtures' runs. */
  now?: () => number;
}

/** How far to look: a drive that someone might make after a glance at a wrist. */
export const NEARBY_MAX_KM = 50;
export const NEARBY_LIMIT = 5;
const HOUR = 3600000;
/** Today and the two days after it. */
const DAYS = 3;

/** An hour's waves, as the site's pills give them: the face on the beach. */
interface WatchSea {
  /** The face's range, metres. The watch puts it in the rider's own units. */
  low: number;
  high: number;
  /** Peak period, whole seconds. */
  period: number | null;
  /** The wave stars, which are apart from the wind's. */
  stars: number;
}

/** A best window, or an hour, as the watch draws it. */
interface Wind {
  /** Mean wind, whole knots. */
  wind: number;
  gust: number | null;
  /** Compass point the wind comes from. */
  dir: string;
}

/** The run the stars come from, so that the watch can say how old it is. */
interface Run {
  run: number;
  stale: boolean;
}

export interface WatchNearby extends Run {
  /** How many spots are in range, so that no wind differs from no spots. */
  searched: number;
  /** Today, unless its light has gone, and the days after it. */
  days: WatchDay[];
}

export interface WatchDay {
  /** From now, or from midnight, to the day's last light. */
  from: number;
  to: number;
  /**
   * An orange or red warning, or a notice against bathing, stands somewhere in
   * range. Its hours have no stars, so a spot can be missing from the list
   * because of it: the watch must say so, and not that there is no wind.
   */
  withheld: boolean;
  /** Ranked by their best window of the day. */
  spots: (Wind & {
    id: string;
    name: string;
    stars: number;
    from: number;
    to: number;
    /** The sky and the waves in the middle of the window, as an hour's. */
    sky: string | null;
    sea: WatchSea | null;
  })[];
}

export interface WatchSpot extends Run {
  id: string;
  name: string;
  /** From first light to last light: the dark hours are left out. */
  hours: (Wind & {
    t: number;
    /** Null where the site does not rate the hour. */
    stars: number | null;
    /** Null where no wave model, or no wave from the open sea, reaches. */
    sea: WatchSea | null;
    /** Whole degrees Celsius. */
    air: number | null;
    /** The site's sky glyph for the hour, a word: "rain", "cloudy". */
    sky: string | null;
  })[];
  tides: { t: number; high: boolean }[];
}

const seconds = (time: string) => Math.round(Date.parse(time) / 1000);
const whole = (value: number | null) =>
  value === null ? null : Math.round(value);
const hundredth = (value: number) => Math.round(value * 100) / 100;
/** Two decimal places: about a kilometre. */
const coarse = hundredth;

/**
 * Whether a spot is out of the open sea's waves. The spot's year has no waves on
 * sheltered water, and only there (spot/web/report/climate.ts, `sheltered`).
 */
async function sheltered(source: ForecastSource, id: string) {
  try {
    const year = await source.json(`climate/${id}.json`);
    return typeof year === "object" && year !== null && !("waves" in year);
  } catch {
    return false;
  }
}

function seaOf(
  waves: HourWaves | null | undefined,
  wind: { wind_kn: number; direction_deg: number },
  facing: number | null,
): WatchSea | null {
  if (waves?.height_m == null) return null;
  const sea = {
    height: waves.height_m,
    period: waves.period_s,
    direction: waves.direction_deg,
  };
  const face = seaFace(sea, facing);
  const rated = waveStars({
    ...sea,
    windFrom: wind.direction_deg,
    windKn: wind.wind_kn,
    facing,
  });
  return {
    low: hundredth(face.low),
    high: hundredth(face.high),
    period: whole(sea.period),
    stars: rated?.stars ?? 0,
  };
}

function runOf(runs: readonly ModelRun[]): Run {
  const lead = leadModels(DEFAULT_STARS_FROM)
    .map((id) => runs.find((run) => run.id === id))
    .find((run) => run !== undefined)!;
  return { run: seconds(lead.run_time), stale: lead.stale };
}

const degrees = (limit: number) =>
  z
    .string()
    .regex(/^-?\d+(\.\d+)?$/)
    .transform(Number)
    .pipe(z.number().min(-limit).max(limit));
const Place = z.object({ lat: degrees(90), lon: degrees(180) });

const NO_FORECAST = { error: "no_forecast" } as const;

/** The light left of each day from `at`, as search windows. */
function daysFrom(at: number, place: { lat: number; lon: number }) {
  const days: { from: number; to: number; dark: number }[] = [];
  const hourNow = windowFor(at).from;
  for (let from = hourNow; days.length < DAYS;) {
    const midnight = irishMidnight(from);
    const next = irishMidnight(midnight + 26 * HOUR);
    const dark = daySun(place, dublinDate(from)).lastLight ?? next;
    if (dark > at) days.push({ from, to: next, dark });
    from = next;
  }
  return days;
}

/** The routes under /api/watch. */
export function createWatchRouter(deps: WatchDeps) {
  const r = new Hono();
  const now = () => (deps.now ?? Date.now)();

  /** The sky and the waves in the middle of a spot's best window. */
  const middleOf = async (
    spot: RidingSpot,
    best: { from: string; to: string },
    at: number,
  ) => {
    const middle = (Date.parse(best.from) + Date.parse(best.to)) / 2;
    const from = Math.floor(middle / HOUR) * HOUR;
    const [forecast, calm] = await Promise.all([
      spotForecast(
        deps.source,
        spot,
        { from, to: from + HOUR, stepHours: 1 },
        { now: at, rider: riderOf() },
      ),
      sheltered(deps.source, spot.id),
    ]);
    const hour = forecast.hours[0];
    return {
      sky: hour?.weather?.sky ?? null,
      sea:
        calm || !hour?.wind
          ? null
          : seaOf(hour.waves, hour.wind, forecast.shore_facing_deg ?? null),
    };
  };

  r.get("/nearby", async (c) => {
    c.header("Cache-Control", "no-store");
    const place = Place.safeParse(c.req.query());
    if (!place.success) return c.json({ error: "bad_place" }, 400);
    const at = now();
    const near = { lat: coarse(place.data.lat), lon: coarse(place.data.lon) };
    const spots = await loadSpots(deps.source);
    const days = daysFrom(at, near);
    const found = await Promise.all(
      days.map(({ from, to }) =>
        findSessions(
          deps.source,
          spots,
          { from, to, stepHours: 1 },
          {
            rider: riderOf(),
            minStars: 1,
            daylightOnly: true,
            minSessionHours: 2,
            near,
            maxKm: NEARBY_MAX_KM,
            limit: NEARBY_LIMIT,
            now: at,
          },
        ),
      ),
    );
    if (!forecastReach(found[0].sources)) return c.json(NO_FORECAST, 503);
    const answer: WatchNearby = {
      ...runOf(found[0].sources),
      searched: found[0].searched,
      days: await Promise.all(
        found.map(async (day, i) => ({
          from: Math.round(days[i].from / 1000),
          to: Math.round(days[i].dark / 1000),
          withheld: [...day.warnings.items, ...day.water_quality.items].some(
            (item) => item.replaces_ratings,
          ),
          spots: await Promise.all(
            day.spots.flatMap(({ spot, best_window: best }) =>
              best
                ? [
                    middleOf(spot, best, at).then((middle) => ({
                      id: spot.id,
                      name: spot.name,
                      stars: best.stars ?? 0,
                      from: seconds(best.from),
                      to: seconds(best.to),
                      wind: Math.round(best.wind_kn),
                      gust: whole(best.gust_kn),
                      dir: best.direction,
                      ...middle,
                    })),
                  ]
                : [],
            ),
          ),
        })),
      ),
    };
    return c.json(answer);
  });

  r.get("/spots/:id", async (c) => {
    const spots = await loadSpots(deps.source);
    const spot = spots.find((s) => s.id === c.req.param("id"));
    if (!spot) return c.json({ error: "no_spot" }, 404);
    const at = now();
    const days = daysFrom(at, spot);
    const [forecast, calm] = await Promise.all([
      spotForecast(
        deps.source,
        spot,
        { from: days[0].from, to: days[days.length - 1].to, stepHours: 1 },
        { now: at, rider: riderOf() },
      ),
      sheltered(deps.source, spot.id),
    ]);
    const runs = forecast.sources.wind;
    if (!forecastReach(runs)) return c.json(NO_FORECAST, 503);
    const { tides } = forecast;
    const answer: WatchSpot = {
      id: spot.id,
      name: spot.name,
      ...runOf(runs),
      hours: forecast.hours.flatMap((h) =>
        h.wind && h.light !== "dark"
          ? [
              {
                t: seconds(h.time),
                stars: h.rating?.stars ?? null,
                wind: Math.round(h.wind.wind_kn),
                gust: whole(h.wind.gust_kn),
                dir: h.wind.direction,
                sea: calm
                  ? null
                  : seaOf(h.waves, h.wind, forecast.shore_facing_deg ?? null),
                air: whole(h.weather?.air_c ?? null),
                sky: h.weather?.sky ?? null,
              },
            ]
          : [],
      ),
      tides:
        tides && "events" in tides
          ? tides.events.map((e) => ({
              t: seconds(e.time),
              high: e.tide === "high",
            }))
          : [],
    };
    c.header("Cache-Control", "public, max-age=300");
    return c.json(answer);
  });

  return r;
}
