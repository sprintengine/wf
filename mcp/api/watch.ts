/**
 * The forecast for a watch, mounted at /api/watch: the spots near a place
 * ranked by their stars, and one spot's hours and tides. It answers from the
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
import { DEFAULT_STARS_FROM, leadModels } from "../../force5/src/lead.js";
import {
  findSessions,
  forecastReach,
  loadSpots,
  spotForecast,
  windowFor,
  type ModelRun,
  type SpotShore,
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
const HOURS = 48;

/** A best window, or an hour, as the watch draws it. */
interface Wind {
  /** Mean wind, whole knots. */
  wind: number;
  gust: number | null;
  /** Compass point the wind comes from. */
  dir: string;
  /** How the wind meets the shore; null where the beach's facing is unknown. */
  shore: SpotShore | null;
}

/** The run the stars come from, so that the watch can say how old it is. */
interface Run {
  run: number;
  stale: boolean;
}

export interface WatchNearby extends Run {
  /** How many spots are in range, so that no wind differs from no spots. */
  searched: number;
  /**
   * An orange or red warning, or a notice against bathing, stands somewhere in
   * range. Its hours have no stars, so a spot can be missing from the list
   * because of it: the watch must say so, and not that there is no wind.
   */
  withheld: boolean;
  spots: (Wind & {
    id: string;
    name: string;
    km: number;
    stars: number;
    from: number;
    to: number;
    /** A weather warning or a bathing water notice stands there. */
    notice: boolean;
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
    /** A weather warning or a bathing water notice covers the hour. */
    notice: boolean;
    /** Wave height, metres to one place; null where no wave model reaches. */
    waves: number | null;
    /** Whole degrees Celsius. */
    air: number | null;
    /** The site's sky glyph for the hour, a word: "rain", "cloudy". */
    sky: string | null;
  })[];
  tides: { t: number; high: boolean; m: number }[];
}

const seconds = (time: string) => Math.round(Date.parse(time) / 1000);
const whole = (value: number | null) =>
  value === null ? null : Math.round(value);
const tenth = (value: number | null | undefined) =>
  value == null ? null : Math.round(value * 10) / 10;
/** Two decimal places: about a kilometre. */
const coarse = (degrees: number) => Math.round(degrees * 100) / 100;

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

/** The routes under /api/watch. */
export function createWatchRouter(deps: WatchDeps) {
  const r = new Hono();
  const now = () => (deps.now ?? Date.now)();

  r.get("/nearby", async (c) => {
    c.header("Cache-Control", "no-store");
    const place = Place.safeParse(c.req.query());
    if (!place.success) return c.json({ error: "bad_place" }, 400);
    const at = now();
    const found = await findSessions(
      deps.source,
      await loadSpots(deps.source),
      windowFor(at, { hours: HOURS, stepHours: 1 }),
      {
        rider: riderOf(),
        minStars: 1,
        daylightOnly: true,
        minSessionHours: 2,
        near: { lat: coarse(place.data.lat), lon: coarse(place.data.lon) },
        maxKm: NEARBY_MAX_KM,
        limit: NEARBY_LIMIT,
        now: at,
      },
    );
    if (!forecastReach(found.sources)) return c.json(NO_FORECAST, 503);
    const answer: WatchNearby = {
      ...runOf(found.sources),
      searched: found.searched,
      withheld: [...found.warnings.items, ...found.water_quality.items].some(
        (item) => item.replaces_ratings,
      ),
      spots: found.spots.flatMap((s) => {
        const best = s.best_window;
        if (!best) return [];
        return [
          {
            id: s.spot.id,
            name: s.spot.name,
            km: Math.round(s.distance_km!),
            stars: best.stars ?? 0,
            from: seconds(best.from),
            to: seconds(best.to),
            wind: Math.round(best.wind_kn),
            gust: whole(best.gust_kn),
            dir: best.direction,
            shore: best.shore,
            notice: Boolean(s.warnings?.length || s.water_notices?.length),
          },
        ];
      }),
    };
    return c.json(answer);
  });

  r.get("/spots/:id", async (c) => {
    const spots = await loadSpots(deps.source);
    const spot = spots.find((s) => s.id === c.req.param("id"));
    if (!spot) return c.json({ error: "no_spot" }, 404);
    const at = now();
    const forecast = await spotForecast(
      deps.source,
      spot,
      windowFor(at, { hours: HOURS, stepHours: 1 }),
      { now: at, rider: riderOf() },
    );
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
                shore: h.shore ?? null,
                notice: Boolean(h.warning || h.water),
                waves: tenth(h.waves?.height_m),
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
              m: tenth(e.height_m)!,
            }))
          : [],
    };
    c.header("Cache-Control", "public, max-age=300");
    return c.json(answer);
  });

  return r;
}
