import type { Page } from "@playwright/test";
import type { TideEvent } from "../../force5/src/tides";
import { SAMPLE_CLOCK } from "../columns";
import { photo } from "../market/photos";

/**
 * What the staged sample site leaves out because it is ingest output or too
 * large to commit: the tide, and the picture of a place from above, which is a
 * drawn one here. Without them a spot's page would be photographed with its
 * best parts missing.
 */

const HOUR = 3600000;
/** Two highs and two lows a day, either side of the clock, for ten days. */
const events = (high: number, low: number, lag: number) =>
  Array.from({ length: 40 }, (_, i) => ({
    time: new Date(
      SAMPLE_CLOCK.getTime() - 26 * HOUR + (lag + i * 6.21) * HOUR,
    ).toISOString(),
    kind: i % 2 ? "low" : "high",
    height: i % 2 ? low : high,
  }));

/** The water at `time`, a cosine from each turn of the tide to the next. */
function tideHeight(tides: readonly TideEvent[], time: number) {
  const at = tides.findIndex((tide) => Date.parse(tide.time) > time);
  if (at < 1) return null;
  const [from, to] = [tides[at - 1], tides[at]];
  const a = Date.parse(from.time);
  const share =
    (1 - Math.cos((Math.PI * (time - a)) / (Date.parse(to.time) - a))) / 2;
  return from.height + (to.height - from.height) * share;
}

const STEP = HOUR / 2;
/** The water every half hour from the first of the events to the last. */
function curveOf(tides: ReturnType<typeof events>) {
  const from = Date.parse(tides[0].time);
  const steps = Math.floor((Date.parse(tides.at(-1)!.time) - from) / STEP);
  return {
    stepMinutes: STEP / 60000,
    from: tides[0].time,
    to: new Date(from + steps * STEP).toISOString(),
    datum: "LAT",
    curve: Array.from(
      { length: steps + 1 },
      (_, i) => tideHeight(tides as TideEvent[], from + i * STEP) ?? 0,
    ),
    events: tides,
  };
}

const STATIONS = {
  Fenit: {
    lat: 52.27,
    lon: -9.87,
    spot: "brandon",
    events: events(4.1, 0.8, 0),
  },
  "Dublin Port": {
    lat: 53.35,
    lon: -6.22,
    spot: "dollymount",
    events: events(3.8, 0.7, 5),
  },
};

/**
 * The sample's GFS-Wave starts three days after its clock, so that a test can
 * see a sea that is not there yet. For a picture it is brought back four days:
 * the same run, every date in it moved, so the cards, the pills and the chart
 * have a sea to show.
 */
const WAVES_BACK = 4;
const earlier = (body: string) =>
  body.replace(
    /(2026-?09-?)(\d\d)(?=T\d\d|\d\d")/g,
    (_, month: string, day: string) =>
      month + String(Number(day) - WAVES_BACK).padStart(2, "0"),
  );

/** The sea at every spot by the sample's clock, and on the finder's map. */
export async function seaNow(page: Page) {
  await page.route(
    /\/weather\/gfs-wave[^/]*(\.json|\/spots\/.*\.json)$/,
    async (route) => {
      const reply = await route.fetch();
      await route.fulfill({
        response: reply,
        body: earlier(await reply.text()),
      });
    },
  );
  // SWAN's frames start later still: the map falls back on ECMWF's.
  await page.route("**/weather/mi-swan.json", (route) =>
    route.fulfill({ status: 404, body: "" }),
  );
  await page.route("**/weather/wave-blend.json", (route) =>
    route.fulfill({ status: 404, body: "" }),
  );
}

const file = (name: string) => `tides-${name.replace(" ", "-")}-screens.json`;

export async function seaAndSky(page: Page) {
  const stations = Object.entries(STATIONS);
  await page.route("**/marine/tides.json", (route) =>
    route.fulfill({
      json: {
        schemaVersion: 1,
        kind: "tide",
        stations: Object.fromEntries(
          stations.map(([name, { lat, lon }]) => [
            name,
            { name, lat, lon, url: `marine/${file(name)}` },
          ]),
        ),
        spots: Object.fromEntries(
          stations.map(([name, { spot }]) => [
            spot,
            { station: name, distanceKm: 5 },
          ]),
        ),
        attribution: "Tidal predictions © Marine Institute, CC BY 4.0",
      },
    }),
  );
  for (const [name, { events }] of stations)
    await page.route(`**/marine/${file(name)}`, (route) =>
      route.fulfill({
        json: curveOf(events),
      }),
    );
  // The site's own list of its pictures, which the staged site leaves out.
  await page.route("**/satellite/spots.json", (route) =>
    route.fulfill({ path: "public/satellite/spots.json" }),
  );
  await page.route("**/satellite/v*/*.webp", (route) =>
    route.fulfill({ body: photo(1), contentType: "image/png" }),
  );
}
