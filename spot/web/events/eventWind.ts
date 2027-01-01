/**
 * The forecast for an event: the figures of its own hours, and the hours of
 * its day for the graph with its own among them (./EventForecast.tsx).
 */
import type { MapEvent } from "../../../events/shared/types";
import { shoreFacing } from "../../../force5/src/shoreFacing";
import type { Rider } from "../../../force5/src/stars";
import type { HourWeather, SpotForecast } from "../../../mcp/api/forecast";
import { dayCard, type StandIn } from "../report/report";
import {
  HOUR,
  REPORT_DAYS,
  dublinDate,
  dublinHour,
  dublinMidnight,
  meanBearing,
  spotRows,
  summariseDay,
  tideTurns,
  type TideTurn,
} from "../spot";

export interface EventHour {
  time: number;
  kn: number;
  gust: number | null;
  /** 0 to 5; none in the dark or where a warning stands in their place. */
  stars: number;
  /** The event is on in it. */
  on: boolean;
}

export interface EventWind {
  /**
   * The day's light, on to the event's own hours where they are in the dark,
   * with none left out between.
   */
  hours: EventHour[];
  lo: number;
  hi: number;
  gust: number | null;
  /** Where the wind is from, in degrees. */
  from: number | null;
  /** The most stars of any of its hours; null where none is rated. */
  stars: number | null;
  /** The warning or notice in place of the stars. */
  notice: StandIn | null;
  /** The wind as it starts, for the rose on the spot's picture. */
  start: {
    windKn: number;
    gustKn: number | null;
    from: number;
    daylight: boolean;
  };
  /** The highest waves in its hours, in metres. */
  waves: number | null;
  /** The high and low waters of the forecast, in order. */
  turns: TideTurn[];
  /** The first of them from its start on. */
  tide: TideTurn | null;
  /** The weather as it starts. */
  weather: HourWeather | null;
}

/** The hour it starts in, and the hour that it is over by. */
const hoursOf = (event: Pick<MapEvent, "from" | "to">) =>
  [
    Number(event.from.slice(0, 2)),
    Math.ceil(Number(event.to.slice(0, 2)) + Number(event.to.slice(3)) / 60),
  ] as const;

/** Whether the forecast can reach a day: today, or one it has yet to run out before. */
export const inForecast = (day: string, now: number) =>
  day >= dublinDate(now) &&
  dublinMidnight(day) <
    dublinMidnight(dublinDate(now)) + REPORT_DAYS * 24 * HOUR;

/** Null where the forecast has no wind for its hours. */
export function eventWind(
  forecast: SpotForecast,
  event: Pick<MapEvent, "day" | "from" | "to" | "spotId">,
  now: number,
  rider: Rider,
): EventWind | null {
  const [first, over] = hoursOf(event);
  const day = spotRows(
    forecast.hours,
    now,
    shoreFacing(event.spotId),
    rider,
    // Every hour of the day, however far ahead: it may be on for just one.
    (REPORT_DAYS + 1) * 24,
  ).filter((row) => dublinDate(row.time) === event.day && row.hour.wind);
  const isOn = (time: number) =>
    dublinHour(time) >= first && dublinHour(time) < over;
  const rows = day.filter((row) => isOn(row.time));
  if (!rows.length) return null;
  const winds = rows.map((row) => row.hour.wind!);
  const speeds = winds.map((wind) => wind.wind_kn);
  const gusts = winds.flatMap((wind) => wind.gust_kn ?? []);
  const waves = rows.flatMap((row) => row.hour.waves?.height_m ?? []);
  const card = dayCard(
    summariseDay(event.day, rows),
    now,
    dublinMidnight(event.day),
  );
  const [start] = rows;
  const seen = day.filter((row) => row.hour.daylight || isOn(row.time));
  const turns = tideTurns(forecast);
  return {
    hours: day
      .filter(
        (row) => row.time >= seen[0].time && row.time <= seen.at(-1)!.time,
      )
      .map((row) => ({
        time: row.time,
        kn: row.hour.wind!.wind_kn,
        gust: row.hour.wind!.gust_kn,
        stars: Math.min(5, Math.floor(row.rating?.stars ?? 0)),
        on: isOn(row.time),
      })),
    lo: Math.min(...speeds),
    hi: Math.max(...speeds),
    gust: gusts.length ? Math.max(...gusts) : null,
    from: meanBearing(
      winds.map((wind) => ({ deg: wind.direction_deg, weight: wind.wind_kn })),
    ),
    stars: rows.some((row) => row.rating) ? card.best : null,
    notice: card.notice,
    start: {
      windKn: winds[0].wind_kn,
      gustKn: winds[0].gust_kn,
      from: winds[0].direction_deg,
      daylight: start.hour.daylight,
    },
    waves: waves.length ? Math.max(...waves) : null,
    turns,
    tide: turns.find((turn) => turn.time >= start.time) ?? null,
    weather: start.hour.weather ?? null,
  };
}
