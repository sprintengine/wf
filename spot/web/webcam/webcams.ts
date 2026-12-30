/**
 * The spots with a webcam: a photo taken there, with the water in it drawn from
 * the forecast (engine/). Another spot is another photo here.
 */
import type { SpotRow } from "../spot";
import {
  WAVE_SOURCE_PREFERENCE,
  type PartitionKey,
} from "../../../force5/src/waves";
import type { WaveRow } from "../report/blends";
import type { Conditions, Swell } from "./conditions";
import type { Scene, SceneOptions } from "./engine/sea";

export interface Webcam {
  /** Where the photo looks from, as the large picture's title. */
  title: string;
  /** What is in it, for a reader who cannot see it. */
  alt: string;
  /** The way the camera faces, degrees from true north. */
  facing: number;
  /** Whose seabed it is worked out over, for the page's sources. */
  credits: string | null;
  /** A lagoon's usual level, which only a tide above it raises; null on the open sea. */
  sill: number | null;
  /** The engine is fetched only when a picture is about to be drawn. */
  load: () => Promise<(options: SceneOptions) => Promise<Scene>>;
}

const estuary: Webcam = {
  title: "Malahide Estuary, north side",
  alt: "The estuary from its north shore, looking south over the water.",
  facing: 166.5,
  credits: null,
  sill: 3.06,
  load: () => import("./engine/lagoon").then((m) => m.lagoon),
};

const WEBCAMS: Readonly<Record<string, Webcam>> = {
  "malahide-estuary": estuary,
  kilcrea: estuary,
  donabate: {
    title: "Donabate beach",
    alt: "The beach from its north end, looking south along the sand and the sea.",
    facing: 163.4,
    credits: "INFOMAR and EMODnet Bathymetry",
    sill: null,
    load: () => import("./engine/beach").then((m) => m.beach),
  },
};

export const webcamOf = (spotId: string): Webcam | null =>
  Object.hasOwn(WEBCAMS, spotId) ? WEBCAMS[spotId] : null;

/**
 * The hour a webcam shows for a row: its own, or after dark the next with the
 * sun up, since a photo taken by day has no night in it. The last such hour
 * where the forecast ends in the dark, and null where it has no wind to draw.
 */
export function litHour(
  rows: readonly SpotRow[],
  index: number,
): number | null {
  const lit = (row: SpotRow) => row.hour.daylight && !!row.hour.wind;
  if (index < 0) return null;
  for (let i = index; i < rows.length; i++) if (lit(rows[i])) return i;
  for (let i = index - 1; i >= 0; i--) if (lit(rows[i])) return i;
  return null;
}

const KNOT = 1852 / 3600;
const HOUR = 3600_000;
/** How far a lagoon's level follows a tide above its sill. */
const OVER_SILL = 0.6;

/** The model whose waves are the open sea's, too coarse to see the bay. */
const OPEN_SEA = "ecmwf-wave";
const SWELLS: PartitionKey[] = ["swell1", "swell2", "swell3"];

/**
 * The sea off the beach as the finest model that divides it does: each swell on
 * its own, and the waves the wind raises.
 */
function splitSea(waves: WaveRow | null) {
  for (const id of waves ? WAVE_SOURCE_PREFERENCE : []) {
    const parts = waves!.models[id]?.parts;
    const read = (key: PartitionKey): Swell[] => {
      const p = parts?.[key];
      return !p || p.period_s === null || p.direction_deg === null
        ? []
        : [{ h: p.height_m, t: p.period_s, from: p.direction_deg }];
    };
    const swells = SWELLS.flatMap(read),
      [chop = null] = read("windsea");
    if (swells.length || chop) return { swells, chop };
  }
  return null;
}

/** One row of the page's forecast, as the engine takes it. */
export function conditionsAt(
  webcam: Webcam,
  row: SpotRow,
  waves: WaveRow | null,
  /** The row's rain, millimetres an hour. */
  rain: number | null,
  tideAt: (time: number) => number | null,
): Conditions | null {
  const { wind, weather } = row.hour;
  if (!wind) return null;
  const speed = wind.wind_kn * KNOT;
  const sea = waves?.models[OPEN_SEA];
  const hs = sea?.height_m ?? waves?.heightM ?? 0;
  const tp = sea?.period_s ?? waves?.periodS ?? 5;
  const dp = sea?.direction_deg ?? waves?.from ?? wind.direction_deg;
  const split = splitSea(waves);
  const { sill } = webcam;
  // The lagoon fills about an hour after the sea outside it.
  const outside = tideAt(row.time - HOUR);
  return {
    time: row.time,
    wind: speed,
    gust:
      wind.gust_kn === null
        ? speed * 1.3
        : Math.max(speed, wind.gust_kn * KNOT),
    from: wind.direction_deg,
    cloud: (weather?.cloud_pct ?? 50) / 100,
    rain: rain ?? 0,
    vis: (weather?.visibility_km ?? 20) * 1000,
    tide: tideAt(row.time) ?? 2.5,
    rise:
      sill === null || outside === null
        ? 0
        : OVER_SILL * Math.max(0, outside - sill),
    // Waves running with the wind are its own, not a swell.
    swells:
      split?.swells ??
      (Math.cos(((dp - wind.direction_deg) * Math.PI) / 180) > 0.7 && tp < 7
        ? []
        : [{ h: waves?.heightM ?? hs, t: tp, from: dp }]),
    chop: split?.chop ?? null,
    hs,
    tp,
    dp,
    beach: waves?.heightM ?? null,
  };
}
