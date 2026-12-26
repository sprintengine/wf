/**
 * An hour's waves as the spot page gives them: the face on the beach and the
 * wave stars, by the same code (force5/src/waveFace.ts and waveStars.ts), for
 * the MCP tools and the watch. Each swell of the lead wave model is rated on
 * its own, as `ratedParts` in spot/web/report/blends.ts gives them to the page.
 *
 * The wave stars say how good the waves are. They never move the wind's stars
 * (rating.ts), and never say that an hour can be ridden.
 */
import { faceFigure, seaFace, type Sea } from "../../force5/src/waveFace.js";
import { waveStars, type WaveReason } from "../../force5/src/waveStars.js";
import type { HourWaves, HourWind, ModelWaves, WavePart } from "./forecast.js";
import type { ForecastSource } from "./httpSource.js";

/** What the rating adds to an hour's waves. */
export interface WaveRatingFields {
  /** The face's range on the beach, metres. */
  face_min_m: number;
  face_max_m: number;
  /** The same in whole feet, as the site says it: "3–4", "<1". */
  face_ft: string;
  /** Out of five; null in the dark, and where the sea has no period. */
  wave_stars: number | null;
  /** The stars before the wind, and why; only where there are stars. */
  wave_potential?: number;
  wave_reasons?: WaveReason[];
  /** The swell that earned the stars and has the face, where one did. */
  rated_swell?: WavePart;
}

/** Why no hour has waves, on sheltered water. */
export const SHELTERED_NOTE =
  "This is sheltered water, which the open sea's waves do not reach, so there is no wave forecast. That does not mean the water is flat: the wind makes its own chop.";

/**
 * Whether a spot is out of the open sea's waves. The spot's year has no waves on
 * sheltered water, and only there (spot/web/report/climate.ts, `sheltered`).
 * False where its year cannot be read.
 */
export async function isSheltered(
  source: ForecastSource,
  id: string,
): Promise<boolean> {
  try {
    const year = await source.json(`climate/${id}.json`);
    return typeof year === "object" && year !== null && !("waves" in year);
  } catch {
    return false;
  }
}

const SWELLS = ["swell1", "swell2", "swell3", "windsea"] as const;

const hundredth = (value: number) => Math.round(value * 100) / 100;

/** The face and the stars of an hour's waves, or nothing where it has no height. */
export function rateWaves(
  waves: HourWaves,
  parts: ModelWaves["parts"],
  wind: Pick<HourWind, "wind_kn" | "direction_deg"> | null,
  daylight: boolean,
  facing: number | null,
): WaveRatingFields | null {
  if (waves.height_m === null) return null;
  const whole: Sea = {
    height: waves.height_m,
    period: waves.period_s,
    direction: waves.direction_deg,
  };
  // A part with no period cannot be rated.
  const swells = SWELLS.flatMap((key): Sea[] => {
    const part = parts?.[key];
    return part && part.period_s !== null
      ? [
          {
            height: part.height_m,
            period: part.period_s,
            direction: part.direction_deg,
          },
        ]
      : [];
  });
  const rated = waveStars({
    ...whole,
    parts: swells,
    windFrom: wind?.direction_deg ?? null,
    windKn: wind?.wind_kn ?? null,
    facing,
  });
  const sea = rated?.sea ?? whole;
  const face = seaFace(sea, facing);
  return {
    face_min_m: hundredth(face.low),
    face_max_m: hundredth(face.high),
    face_ft: faceFigure(face, "ft"),
    // Every hour has its face, but only the hours by day have stars.
    wave_stars: daylight && rated ? rated.stars : null,
    ...(daylight &&
      rated && {
        wave_potential: rated.potential,
        wave_reasons: rated.reasons,
      }),
    ...(swells.length > 0 && {
      rated_swell: {
        height_m: sea.height,
        period_s: sea.period,
        direction_deg: sea.direction,
      },
    }),
  };
}
