/**
 * A spot's hours as the stars are given to them: each hour's wind, gust and
 * the way it blows from, and whether it is light. One model's run, so the
 * models' agreement is not known and costs nothing.
 */
import { dayNights } from "../../force5/src/sun";
import {
  KNOTS,
  direction,
  speed,
  type WindSpotData,
} from "../../force5/src/weather";

/** One spot's hours, as its spot square holds them. */
export type SpotSeries = WindSpotData["spotForecasts"][string];

export interface SpotHour {
  time: number;
  windKn: number;
  gustKn: number | null;
  from: number;
  daylight: boolean;
}

const HOUR_MS = 3600000;

export function spotHours(
  series: SpotSeries,
  place: { lat?: number; lon?: number },
): SpotHour[] {
  const hours = (series ?? []).filter(
    (hour) => Number.isFinite(hour.u) && Number.isFinite(hour.v),
  );
  if (!hours.length) return [];
  const times = hours.map((hour) => Date.parse(hour.validTime));
  const nights =
    place.lat === undefined || place.lon === undefined
      ? []
      : dayNights(
          place.lat,
          place.lon,
          new Date(times[0]),
          new Date(times[times.length - 1] + HOUR_MS),
        );
  return hours.map((hour, at) => ({
    time: times[at],
    windKn: speed(hour) * KNOTS,
    gustKn:
      typeof hour.gust === "number" && Number.isFinite(hour.gust)
        ? hour.gust * KNOTS
        : null,
    from: direction(hour.u, hour.v),
    daylight: !nights.some(
      (night) =>
        times[at] >= night.from.getTime() && times[at] < night.to.getTime(),
    ),
  }));
}
