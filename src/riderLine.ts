import { ESTIMATE_WEIGHT_KG, windBand, type Rider } from "../force5/src/stars";
import * as mapCopy from "../copy/map";
import { say } from "../copy/fill";

/**
 * Who the stars are for, in figures: "ours · best 15–22 kn", or "your own
 * stars · best 14–24 kn", then the weight ("~80 kg"), which never moves a star.
 */
export function riderLine(rider: Rider) {
  const band = windBand(rider);
  const kg = rider.weightKg ?? ESTIMATE_WEIGHT_KG;
  return say(mapCopy.whoseBestLowHighKnAbout, {
    whose: rider.custom ? mapCopy.yourOwnStars : mapCopy.ours,
    low: Math.round(band.sweetLow),
    high: Math.round(band.sweetHigh),
    about: rider.weightKg === null ? "~" : "",
    weight: kg,
  });
}
