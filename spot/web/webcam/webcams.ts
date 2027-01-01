/**
 * The spots with a webcam: a photo taken there, with the water in it drawn from
 * the forecast (engine/, built in its own private repository). Another spot is
 * another view there and an entry here, with its id in
 * shared/web/webcamSpots.ts, and a spot may have several.
 */
import type { SpotRow } from "../spot";
import {
  WAVE_SOURCE_PREFERENCE,
  type PartitionKey,
} from "../../../force5/src/waves";
import { hasWebcam, type WebcamSpot } from "../../../shared/web/webcamSpots";
import type { WaveRow } from "../report/blends";
import {
  donabate,
  donabateSmallBeach,
  donabateTower,
  malahideNorth,
  northBeach,
  northBeachNorthEnd,
  northBeachRocks,
  portraneBeach,
  portraneRocks,
  towerBay,
  type Conditions,
  type Swell,
  type View,
} from "./engine";

export interface Webcam {
  /** What whoever added it calls it, small on the picture; most have none. */
  name?: string;
  /** What is in it, for a reader who cannot see it. */
  alt: string;
  /** The way the camera faces, degrees from true north. */
  facing: number;
  /** A lagoon's usual level, which only a tide above it raises; null on the open sea. */
  sill: number | null;
  /** The tide in the photo, where the water in it rises and falls with the sea's; null where the engine moves it itself. */
  photoTide: number | null;
  /** The engine is fetched only when a picture is about to be drawn. */
  load: View;
}

const estuary: Webcam = {
  alt: "The estuary from its north shore, looking south over the water.",
  facing: 166.5,
  sill: 3.06,
  photoTide: null,
  load: malahideNorth,
};

/** A beach on the open sea, whose tide the engine moves itself. */
const beach = (
  name: string,
  facing: number,
  load: View,
  alt: string,
): Webcam => ({ name, alt, facing, sill: null, photoTide: null, load });

const WEBCAMS: Readonly<Record<WebcamSpot, readonly Webcam[]>> = {
  "malahide-estuary": [estuary],
  kilcrea: [estuary],
  donabate: [
    beach(
      "The beach",
      163.4,
      donabate,
      "The beach from its north end, looking south along the sand and the sea.",
    ),
    beach(
      "The tower",
      105.7,
      donabateTower,
      "The sea from the grass by the Martello tower, looking east over the rocks.",
    ),
    beach(
      "The small beach",
      176.7,
      donabateSmallBeach,
      "The small beach from the dune, looking south over the sea to Howth.",
    ),
  ],
  "donabate-north-beach": [
    beach(
      "The beach",
      71.7,
      northBeach,
      "The north beach from the grass, looking east over the rocks to Lambay Island.",
    ),
    beach(
      "The rocks",
      73.7,
      northBeachRocks,
      "The sea over the rocks at the north beach, looking east to Lambay Island.",
    ),
    beach(
      "The north end",
      172.2,
      northBeachNorthEnd,
      "The north beach from its north end, looking south along the sand to Howth.",
    ),
  ],
  portrane: [
    beach(
      "The beach",
      67.7,
      portraneBeach,
      "The beach at Portrane, looking east over the sand and the rocks to the sea.",
    ),
    {
      name: "The rocks",
      alt: "The bay over the rocks at Portrane, looking north to Rush.",
      facing: 9.7,
      sill: null,
      photoTide: 2.9,
      load: portraneRocks,
    },
    beach(
      "Tower Bay",
      121.6,
      towerBay,
      "Tower Bay from the cliff, looking south-east over the small stony beach.",
    ),
  ],
};

/** A spot's webcams, the one it opens on first; none where it has none. */
export const webcamsOf = (spotId: string): readonly Webcam[] =>
  hasWebcam(spotId) ? WEBCAMS[spotId] : [];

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
  const { sill, photoTide } = webcam,
    tide = tideAt(row.time);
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
    tide: tide ?? 2.5,
    rise:
      photoTide !== null
        ? (tide ?? photoTide) - photoTide
        : sill === null || outside === null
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
