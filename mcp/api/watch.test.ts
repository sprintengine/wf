import { Hono } from "hono";
import { describe, expect, it } from "vitest";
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

function harness(source = fixtureSource()) {
  const deps = { source, now: () => NOW };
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
    const found = await tool("find_wind", {
      near: { lat: 53.35, lon: -6.26 },
      max_km: NEARBY_MAX_KM,
      hours: 48,
      limit: NEARBY_LIMIT,
    });
    expect(nearby.spots.length).toBeGreaterThan(0);
    expect(nearby.spots.map((s) => [s.id, s.stars, s.shore])).toEqual(
      found.spots.map(
        (s: {
          spot: { id: string };
          best_window: { stars: number; shore: string | null };
        }) => [s.spot.id, s.best_window.stars, s.best_window.shore],
      ),
    );
    expect(nearby.searched).toBe(found.searched_spots);
    // A glance has 32 KB for everything.
    expect(text.length).toBeLessThan(1500);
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
    expect(yellow.withheld).toBe(false);
    expect(yellow.spots.some((s) => s.notice)).toBe(true);
    const orange = await under("orange");
    expect(orange).toMatchObject({ withheld: true, spots: [] });
    expect(orange.searched).toBeGreaterThan(0);
  });

  it("tell no spots in range from no wind", async () => {
    const { get } = harness();
    const res = await get("/nearby?lat=40&lon=-20");
    expect(await res.json()).toMatchObject({ searched: 0, spots: [] });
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
      hours: 48,
      step_hours: 1,
    });
    const light = forecast.hours.filter(
      (h: { light: string; wind: unknown }) => h.light !== "dark" && h.wind,
    );
    expect(spot.hours.length).toBeGreaterThan(0);
    expect(spot.hours.map((h) => [h.t, h.stars, h.sky])).toEqual(
      light.map(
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
    expect(spot.hours.some((h) => h.waves !== null && h.air !== null)).toBe(
      true,
    );
    expect(text.length).toBeLessThan(6000);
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
