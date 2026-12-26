import { Hono } from "hono";
import { describe, expect, it } from "vitest";
import type { HourWaves } from "./forecast";
import { createMcpRouter } from "./server";
import { WARNINGS_URL } from "../../force5/src/warnings";
import { FIXTURE_NOW, fixtureSource } from "./testing";
import {
  NEARBY_LIMIT,
  NEARBY_MAX_KM,
  createWatchRouter,
  type WatchNearby,
  type WatchSpot,
} from "./watch";

// Early on a day the fixtures' models reach, so that daylight lies ahead.
const NOW = FIXTURE_NOW - 12 * 3600000;

function harness(source = fixtureSource(), at = NOW) {
  const deps = { source, now: () => at };
  const app = new Hono();
  app.route("/api/watch", createWatchRouter(deps));
  app.route("/api/mcp", createMcpRouter(deps));
  const tool = async (name: string, args: unknown) => {
    const res = await app.request("/api/mcp", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: { name, arguments: args },
      }),
    });
    const body = (await res.json()) as {
      result: { content: { text: string }[] };
    };
    return JSON.parse(body.result.content[0].text);
  };
  return { get: (path: string) => app.request(`/api/watch${path}`), tool };
}

describe("the nearby spots", () => {
  it("are the ones find_wind ranks, with the same stars", async () => {
    const { get, tool } = harness();
    const res = await get("/nearby?lat=53.35&lon=-6.26");
    expect(res.status).toBe(200);
    const text = await res.text();
    const nearby = JSON.parse(text) as WatchNearby;
    expect(nearby.days).toHaveLength(3);
    const today = nearby.days[0];
    const found = await tool("find_wind", {
      near: { lat: 53.35, lon: -6.26 },
      max_km: NEARBY_MAX_KM,
      hours: Math.ceil((nearby.days[1].from - today.from) / 3600),
      limit: NEARBY_LIMIT,
    });
    expect(today.spots.length).toBeGreaterThan(0);
    expect(today.spots.map((s) => [s.id, s.stars])).toEqual(
      found.spots.map(
        (s: { spot: { id: string }; best_window: { stars: number } }) => [
          s.spot.id,
          s.best_window.stars,
        ],
      ),
    );
    expect(today.spots.some((s) => s.sky !== null)).toBe(true);
    expect(today.spots.some((s) => s.sea !== null)).toBe(true);
    // Every window is inside its own day's light.
    for (const day of nearby.days)
      for (const s of day.spots) {
        expect(s.from).toBeGreaterThanOrEqual(day.from);
        expect(s.to).toBeLessThanOrEqual(day.to);
      }
    expect(nearby.searched).toBe(found.searched_spots);
    // A glance has 32 KB for everything.
    expect(text.length).toBeLessThan(4000);
  });

  it("round the place to about a kilometre and are never cached", async () => {
    const { get } = harness();
    const exact = await get("/nearby?lat=53.351234&lon=-6.261234");
    const coarse = await get("/nearby?lat=53.35&lon=-6.26");
    expect(await exact.json()).toEqual(await coarse.json());
    expect(exact.headers.get("Cache-Control")).toBe("no-store");
  });

  it("say when a warning, not a lack of wind, has emptied the list", async () => {
    const iso = (hours: number) =>
      new Date(NOW + hours * 3600000).toISOString();
    const path = "/nearby?lat=53.37&lon=-6.14";
    const under = async (level: "yellow" | "orange") => {
      const { get } = harness(
        fixtureSource({
          [WARNINGS_URL]: {
            schemaVersion: 1,
            kind: "warnings",
            model: "warnings",
            run: iso(0).slice(0, 13).replace(/[-T]/g, ""),
            runTime: iso(0),
            generatedAt: iso(0),
            warnings: [
              {
                id: 1,
                capId: "test",
                type: "Wind",
                severity: "Severe",
                certainty: "Likely",
                level,
                issued: iso(-1),
                updated: iso(-1),
                onset: iso(-1),
                expiry: iso(72),
                headline: "Wind warning for Ireland",
                description: "",
                status: "Warning",
                // Every county, by its FIPS code.
                regions: Array.from(
                  { length: 31 },
                  (_, i) => `EI${String(i + 1).padStart(2, "0")}`,
                ),
              },
            ],
          },
        }),
      );
      return (await (await get(path)).json()) as WatchNearby;
    };
    const yellow = await under("yellow");
    expect(yellow.days[0].withheld).toBe(false);
    expect(yellow.days[0].spots.length).toBeGreaterThan(0);
    const orange = await under("orange");
    expect(orange.days[0]).toMatchObject({ withheld: true, spots: [] });
    expect(orange.searched).toBeGreaterThan(0);
  });

  it("tell no spots in range from no wind", async () => {
    const { get } = harness();
    const res = await get("/nearby?lat=40&lon=-20");
    expect(await res.json()).toMatchObject({
      searched: 0,
      days: [{ spots: [] }, { spots: [] }, { spots: [] }],
    });
  });

  it("start with tomorrow once today's light has gone", async () => {
    const late = Date.parse(
      `${new Date(NOW).toISOString().slice(0, 10)}T22:30:00Z`,
    );
    const { get } = harness(fixtureSource(), late);
    const res = await get("/nearby?lat=53.35&lon=-6.26");
    const { days } = (await res.json()) as WatchNearby;
    expect(days[0].from * 1000).toBeGreaterThan(late);
  });

  it("refuse a place that is not one", async () => {
    const { get } = harness();
    for (const query of ["", "?lat=53", "?lat=&lon=", "?lat=91&lon=0"])
      expect((await get(`/nearby${query}`)).status).toBe(400);
  });
});

describe("one spot", () => {
  it("gives its light hours with the site's stars", async () => {
    const { get, tool } = harness();
    const res = await get("/spots/dollymount");
    expect(res.status).toBe(200);
    const text = await res.text();
    const spot = JSON.parse(text) as WatchSpot;
    const forecast = await tool("get_spot_forecast", {
      spot: "dollymount",
      hours: 72,
      step_hours: 1,
    });
    const light = forecast.hours.filter(
      (h: { light: string; wind: unknown }) => h.light !== "dark" && h.wind,
    );
    expect(spot.hours.length).toBeGreaterThan(0);
    expect(spot.hours.map((h) => [h.t, h.stars, h.sky])).toEqual(
      light
        .slice(0, spot.hours.length)
        .map(
          (h: {
            time: string;
            rating: { stars: number } | null;
            weather: { sky: string } | null;
          }) => [
            Date.parse(h.time) / 1000,
            h.rating?.stars ?? null,
            h.weather?.sky ?? null,
          ],
        ),
    );
    // The same face and wave stars as an agent is given, of the same swell.
    expect(spot.hours.map((h) => h.sea)).toEqual(
      light.slice(0, spot.hours.length).map((h: { waves: HourWaves | null }) =>
        h.waves
          ? {
              low: h.waves.face_min_m,
              high: h.waves.face_max_m,
              period: Math.round((h.waves.rated_swell ?? h.waves).period_s!),
              stars: h.waves.wave_stars ?? 0,
            }
          : null,
      ),
    );
    const seas = spot.hours.flatMap((h) => h.sea ?? []);
    expect(seas.length).toBeGreaterThan(0);
    for (const sea of seas) {
      expect(sea.high).toBeGreaterThan(sea.low);
      expect(sea.stars).toBeLessThanOrEqual(5);
    }
    expect(spot.hours.some((h) => h.air !== null)).toBe(true);
    expect(text.length).toBeLessThan(6000);
  });

  it("has no waves on water that the open sea's do not reach", async () => {
    // The spot's year, which leaves the waves out only there.
    const { get } = harness(
      fixtureSource({ "climate/dollymount.json": { id: "dollymount" } }),
    );
    const spot = (await (await get("/spots/dollymount")).json()) as WatchSpot;
    expect(spot.hours.length).toBeGreaterThan(0);
    expect(spot.hours.every((h) => h.sea === null)).toBe(true);
  });

  it("answers 404 for a spot that does not exist", async () => {
    const { get } = harness();
    expect((await get("/spots/nowhere")).status).toBe(404);
  });
});

it("says so when no forecast is published", async () => {
  const site = fixtureSource();
  const { get } = harness({
    json: (path) =>
      path.startsWith("weather/") ? Promise.resolve(null) : site.json(path),
  });
  expect((await get("/nearby?lat=53.35&lon=-6.26")).status).toBe(503);
  expect((await get("/spots/dollymount")).status).toBe(503);
});
