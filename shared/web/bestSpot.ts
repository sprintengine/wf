/**
 * The spots with the most stars in what is left of today, for a page that has
 * nothing of its own to show (shared/web/BestToday.tsx). Every spot's hours
 * come from the one model the map opens on, through the map's own loader, and
 * are rated for the rider this device knows.
 */
import { readForecastJson } from "../../force5/src/manifests";
import { shoreFacing } from "../../force5/src/shoreFacing";
import { loadSpotSquares } from "../../force5/src/spotData";
import { rateHour, type Rider } from "../../force5/src/stars";
import { forecastUrl } from "../../force5/src/urls";
import type { Manifest, Spot, WindSpotData } from "../../force5/src/weather";
import { spotHours, type SpotHour } from "./spotHours";

const HARMONIE = "weather/harmonie.json";
const HOUR_MS = 3600000;
/** How many spots are named. */
const MOST = 3;

export interface BestSpot {
  spot: Spot & { lat: number; lon: number };
  stars: number;
  /** The longest run of hours that has them. */
  from: number;
  to: number;
  /** The first of those hours, for the rose on the spot's picture. */
  hour: SpotHour;
}

const irishDay = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Dublin",
});

/** The most stars first, then the longest run of them. */
const bestFirst = (a: BestSpot, b: BestSpot) =>
  b.stars - a.stars || b.to - b.from - (a.to - a.from);

/** A spot's most stars from the hour now to the end of today; null with none. */
export function bestOf(
  spot: BestSpot["spot"],
  hours: readonly SpotHour[],
  rider: Rider,
  now: number,
  facing: number | null = shoreFacing(spot.id),
): BestSpot | null {
  const today = irishDay.format(now);
  const runs: BestSpot[] = [];
  for (const hour of hours) {
    const { time } = hour;
    if (time + HOUR_MS <= now || irishDay.format(time) !== today) continue;
    const rated = rateHour({ ...hour, agreement: null }, { facing }, rider);
    if (!rated?.stars) continue;
    const { stars } = rated;
    const last = runs.at(-1);
    if (last?.stars === stars && last.to === time) last.to = time + HOUR_MS;
    else runs.push({ spot, stars, from: time, to: time + HOUR_MS, hour });
  }
  return runs.sort(bestFirst)[0] ?? null;
}

/** The most stars first, then the longest run of them, one spot to a county. */
export function pickBest(
  found: readonly (BestSpot | null)[],
  most = MOST,
): BestSpot[] {
  const counties = new Set<string>();
  return found
    .filter((best): best is BestSpot => best !== null)
    .sort(bestFirst)
    .filter(({ spot }) => {
      if (counties.has(spot.county)) return false;
      counties.add(spot.county);
      return true;
    })
    .slice(0, most);
}

/** Read and ranked; rejects when the forecast cannot be had. */
export async function bestToday(rider: Rider, now: number) {
  const [spots, manifest] = await Promise.all([
    fetch(`${import.meta.env.BASE_URL}riding-locations.json`).then(
      (reply) => reply.json() as Promise<Spot[]>,
    ),
    fetch(forecastUrl(HARMONIE), { cache: "no-cache" }).then(
      (reply) => reply.json() as Promise<Manifest>,
    ),
  ]);
  const data = await loadSpotSquares<WindSpotData>(
    readForecastJson,
    HARMONIE,
    manifest,
    manifest.spots.squares,
  );
  return pickBest(
    spots.map((spot) => {
      const { lat, lon } = spot;
      const series = data.spotForecasts?.[spot.id];
      if (!series || lat === undefined || lon === undefined) return null;
      const place = { ...spot, lat, lon };
      return bestOf(place, spotHours(series, place), rider, now);
    }),
  );
}
