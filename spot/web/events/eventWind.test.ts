import { describe, expect, it } from "vitest";
import { DEFAULT_RIDER } from "../../../force5/src/stars";
import type { ForecastHour, SpotForecast } from "../../../mcp/api/forecast";
import { HOUR, dublinHour } from "../spot";
import { acrossOf, turnsIn } from "./EventGraph";
import { eventWind, inForecast } from "./eventWind";

const NOW = Date.parse("2026-11-10T09:00:00Z");
/** Ten days of hours, light from 08:00 to 16:59, a knot more each hour of a day. */
const forecast = {
  hours: Array.from({ length: 240 }, (_, i) => {
    const time = new Date(Date.parse("2026-11-10T00:00:00Z") + i * HOUR);
    const hour = time.getUTCHours();
    return {
      time: time.toISOString(),
      daylight: hour >= 8 && hour < 17,
      wind: { wind_kn: hour, gust_kn: hour + 5, direction_deg: 180 },
      waves: { height_m: hour / 10 },
    } as unknown as ForecastHour;
  }),
  tides: {
    events: [
      { time: "2026-11-17T09:10:00Z", tide: "low", height_m: 0.5 },
      { time: "2026-11-17T15:20:00Z", tide: "high", height_m: 3.9 },
    ],
  },
} as unknown as SpotForecast;
const at = (day: string, from: string, to: string) =>
  eventWind(
    forecast,
    { day, from, to, spotId: "dollymount" },
    NOW,
    DEFAULT_RIDER,
  );

const hoursOf = (hours: { time: number }[]) =>
  hours.map((h) => dublinHour(h.time));

describe("the wind an event has", () => {
  it("is that of its own hours, lit among the day's light", () => {
    const wind = at("2026-11-11", "14:00", "16:30")!;
    expect(wind).toMatchObject({ lo: 14, hi: 16, gust: 21, waves: 1.6 });
    expect(wind.from).toBeCloseTo(180);
    expect(hoursOf(wind.hours)).toEqual([8, 9, 10, 11, 12, 13, 14, 15, 16]);
    expect(hoursOf(wind.hours.filter((h) => h.on))).toEqual([14, 15, 16]);
  });

  it("is there for one hour a week ahead, and names the next tide", () => {
    const wind = at("2026-11-17", "10:00", "11:00")!;
    expect(wind).toMatchObject({ lo: 10, hi: 10 });
    expect(wind.tide?.tide).toBe("high");
    // Both of the day's turns are in the graph, each at its own time.
    expect(turnsIn(wind.turns, wind.hours)).toHaveLength(2);
    const across = acrossOf(wind.hours);
    expect(across(wind.hours[0].time)).toBeCloseTo(0.5 / 9);
    expect(across(wind.hours[0].time + HOUR / 2)).toBeCloseTo(1 / 9);
    expect(across(wind.hours[8].time + HOUR / 2)).toBeCloseTo(1);
  });

  it("shows an evening's hours after the day's light, with no stars", () => {
    const wind = at("2026-11-11", "19:00", "21:00")!;
    // None left out between the light and the event.
    expect(hoursOf(wind.hours)).toEqual([
      8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20,
    ]);
    expect(wind.hours.at(-1)!.on).toBe(true);
    expect(wind.stars).toBeNull();
  });

  it("is null past the forecast's end", () => {
    expect(at("2026-11-22", "10:00", "12:00")).toBeNull();
    expect(inForecast("2026-11-10", NOW)).toBe(true);
    expect(inForecast("2026-11-24", NOW)).toBe(true);
    expect(inForecast("2026-11-25", NOW)).toBe(false);
    expect(inForecast("2026-11-09", NOW)).toBe(false);
  });
});
