/**
 * One riding place's forecast, read in the browser through the MCP server's own
 * reduction (mcp/api/forecast.ts): every live model's series for the spot,
 * with one model's own line per hour as the headline (the rider's model, and
 * ECMWF past the end of its run, `from`), and the waves, weather, tides, sea temperature
 * and runs behind it. An agent and this page read the same numbers.
 */
import { useEffect, useRef, useState } from "react";
import {
  DEFAULT_STARS_FROM,
  starsFromAt,
  type StarsFrom,
} from "../../force5/src/lead";
import { loadPrefs } from "../../force5/src/prefs";
import {
  findSpot,
  loadSpots,
  loadWaves,
  loadWeather,
  loadWind,
  spotForecast,
  type RidingSpot,
  type SpotForecast,
} from "../../mcp/api/forecast";
import type { ForecastSource } from "../../mcp/api/httpSource";
import { pointFromId } from "../../force5/src/siteNav";
import { siteSource } from "../../shared/web/forecastSource";
import { readSaved, save, savedKey } from "./savedForecast";
import { pointForecast, pointPlace, type PointPlace } from "./point";
import {
  REPORT_DAYS,
  HOUR,
  LEAD_HOURS,
  dublinDate,
  dublinMidnight,
} from "./spot";

export type SpotState =
  /** `spot` once the list of places is in: its name is shown at once. */
  | { kind: "loading"; spot?: RidingSpot }
  | { kind: "error"; message: string }
  /** No place has this id; `candidates` are the places it might have meant. */
  | { kind: "unknown"; id: string; candidates: RidingSpot[] }
  /** `/spot` with no id: the index of every place. */
  | { kind: "index"; spots: RidingSpot[] }
  /**
   * A riding place's forecast, or a point on the water's (`point`, with the
   * places around it: /spot/@53.3412,-6.1520, ./point.ts).
   */
  | {
      kind: "ready";
      spot: RidingSpot;
      forecast: SpotForecast;
      point?: PointPlace;
      /** The wind is in, and the waves and the weather are still being read. */
      pending?: boolean;
    };

/** The hours asked for: from before today's midnight to the last day's end. */
export function forecastWindow(now: number) {
  const from = dublinMidnight(dublinDate(now)) - LEAD_HOURS * HOUR;
  return {
    from,
    to: from + (LEAD_HOURS + REPORT_DAYS * 24) * HOUR,
    stepHours: 1,
  };
}

/** The places an unknown id might have meant: by its words, then none. */
export function candidatesFor(
  spots: readonly RidingSpot[],
  id: string,
): RidingSpot[] {
  const words = id.replace(/[-_]+/g, " ");
  const match = findSpot(spots, words);
  if (match.spot) return [match.spot];
  // A long id that names a beach and its county can miss as a whole; its
  // longest word on its own usually finds the place.
  if (!match.candidates.length) {
    const longest = words.split(" ").sort((a, b) => b.length - a.length)[0];
    if (longest && longest.length >= 4) {
      const retry = findSpot(spots, longest);
      return retry.spot ? [retry.spot] : retry.candidates.slice(0, 6);
    }
  }
  return match.candidates.slice(0, 6);
}

let shared: ForecastSource | null = null;
export const source = () => (shared ??= siteSource());

/**
 * Whether any hour has a wind. With none, no model could be read, and the
 * page is an error and not a forecast of calm.
 */
export const hasWind = (forecast: Pick<SpotForecast, "hours">) =>
  forecast.hours.some((hour) => hour.wind);

/** The forecast of `spot` as its page reads it, or its wind alone. */
const readSpot = (spot: RidingSpot, from: StarsFrom, windFirst = false) => {
  const now = Date.now();
  return spotForecast(source(), spot, forecastWindow(now), {
    now,
    // Each model's own wind too: the hour's card lists them.
    perModel: true,
    from,
    windFirst,
  });
};

/**
 * What every spot's page reads first, read before one is opened: the list of
 * places and each model's pointer. The source keeps them for five minutes.
 */
export async function warmSpots(): Promise<void> {
  const now = Date.now();
  await Promise.all([
    loadSpots(source()),
    loadWind(source(), now, null),
    loadWaves(source(), now, null),
    loadWeather(source(), now, null),
  ]);
}

/** Reads a spot's forecast before its page is opened, for the source to keep. */
export async function warmSpot(id: string): Promise<void> {
  const spot = (await loadSpots(source())).find((place) => place.id === id);
  if (spot) await readSpot(spot, starsFromAt(loadPrefs().rider.starsFrom));
}

/** How long the wind waits for the rest before it is drawn on its own. */
const TOGETHER_MS = 150;

const wait = (ms: number) =>
  new Promise<void>((done) => window.setTimeout(done, ms));

/**
 * The place's forecast, shown as soon as there is something true to show:
 * the last one this browser read (savedForecast.ts), while the new one is
 * read; else the wind, once it is in, with the waves and the weather to come
 * (`pending`); else the place's name.
 *
 * It is read again when the rider picks another model: the page already drawn
 * stays while it is read, so a change of model does not blank the page. One
 * with no wind to show does not stay: Try again is seen to try.
 */
export function useSpotForecast(
  id: string | null,
  attempt = 0,
  from: StarsFrom = DEFAULT_STARS_FROM,
): SpotState {
  const [state, setState] = useState<SpotState>({ kind: "loading" });
  const { model, then } = from;
  const latest = useRef<SpotState>(state);
  useEffect(() => {
    let current = true;
    const show = (next: SpotState) => {
      if (!current) return;
      latest.current = next;
      setState(next);
    };
    /** Whether the page has this place's forecast on it already. */
    const drawn = () => {
      const was = latest.current;
      return (
        was.kind === "ready" && was.spot.id === id && hasWind(was.forecast)
      );
    };
    /** Only over a page that has no forecast yet. */
    const showMeanwhile = (next: SpotState) => {
      if (!drawn()) show(next);
    };
    showMeanwhile({ kind: "loading" });

    const readPlace = async (spot: RidingSpot) => {
      const key = savedKey(spot.id, { model, then });
      // Another model picked on a page already drawn: its files are at hand, and
      // the graph eases to it, which reading behind a saved one would jolt.
      const redraw = drawn();
      const saved = redraw ? null : await readSaved(key, Date.now());
      if (saved) show({ kind: "ready", spot, forecast: saved.forecast });
      let whole: Promise<SpotForecast>;
      if (saved || redraw) whole = readSpot(spot, { model, then });
      else {
        // The small pointers all at once; the waves' and the weather's large
        // files after the wind's, so that they do not share a slow line.
        void warmSpots().catch(() => {});
        const wind = await readSpot(spot, { model, then }, true);
        whole = readSpot(spot, { model, then });
        const early = await Promise.race([
          whole.then(() => false),
          wait(TOGETHER_MS).then(() => true),
        ]);
        if (early && hasWind(wind))
          showMeanwhile({ kind: "ready", spot, forecast: wind, pending: true });
      }
      const forecast = await whole;
      const text = JSON.stringify(forecast);
      // The same forecast again is not drawn again.
      if (text !== saved?.text) show({ kind: "ready", spot, forecast });
      if (hasWind(forecast)) void save(key, text, Date.now());
    };

    const read = async () => {
      const spots = await loadSpots(source());
      if (id === null) return show({ kind: "index", spots });
      // A point on the water is no riding place, and no unknown one either.
      const at = pointFromId(id);
      if (at) {
        const point = pointPlace(spots, at.lat, at.lon);
        const now = Date.now();
        const forecast = await pointForecast(
          source(),
          point,
          forecastWindow(now),
          { now, from: { model, then } },
        );
        return show({ kind: "ready", spot: point.spot, forecast, point });
      }
      const spot = spots.find((place) => place.id === id);
      if (!spot)
        return show({
          kind: "unknown",
          id,
          candidates: candidatesFor(spots, id),
        });
      showMeanwhile({ kind: "loading", spot });
      await readPlace(spot);
    };
    read().catch((error: unknown) => {
      console.error(error);
      show({ kind: "error", message: "We couldn't load the forecast." });
    });
    return () => {
      current = false;
    };
  }, [id, attempt, model, then]);
  return state;
}
