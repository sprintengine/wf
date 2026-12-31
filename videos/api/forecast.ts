/**
 * The forecast for the hour a video was filmed, kept beside it as it stood
 * when it was sent: a published run is replaced within hours, and the video is
 * only worth comparing with the forecast there was.
 */
import {
  loadSpots,
  spotForecast,
  type ForecastHour,
  type SpotForecast,
  type SpotTides,
} from "../../mcp/api/forecast.js";
import type { ForecastSource } from "../../mcp/api/source.js";

const HOUR = 3600_000;

export interface FilmedHour {
  /** The wind, the sky and every wave model's swells, in `units`. */
  hour: ForecastHour;
  /** The turns of the tide about it. */
  tides: SpotTides | { note: string } | null;
  units: Record<string, string>;
  sources: SpotForecast["sources"];
}

/** Null for an hour the published forecast does not reach. */
export async function filmedHour(
  source: ForecastSource,
  spotId: string,
  filmedAt: Date,
  now: Date,
): Promise<FilmedHour | null> {
  // The nearest hour, which is how the page draws a moment.
  const at = Math.round(filmedAt.getTime() / HOUR) * HOUR;
  const spot = (await loadSpots(source)).find(({ id }) => id === spotId);
  if (!spot) return null;
  // Wide enough to hold the high and the low either side.
  const window = { from: at - 13 * HOUR, to: at + 14 * HOUR, stepHours: 1 };
  const { hours, tides, units, sources } = await spotForecast(
    source,
    spot,
    window,
    { now: now.getTime(), perModel: true },
  );
  const hour = hours.find(({ time }) => Date.parse(time) === at);
  return hour?.wind ? { hour, tides, units, sources } : null;
}
