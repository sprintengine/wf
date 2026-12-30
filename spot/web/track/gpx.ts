/** Reading a GPX file, which a browser can: its points, and what it says was done. */
import type { TrackPoint } from "../../../sessions/shared/track";

/**
 * What the file says was done, in its own word ("wind_surfing", "cycling"),
 * or null where it does not say.
 */
export const gpxSport = (text: string): string | null =>
  /<type>\s*([^<]*?)\s*<\/type>/.exec(text)?.[1].toLowerCase() || null;

/** A ride on land, opened by mistake: it would top every leaderboard. */
export const onLand = (sport: string | null) =>
  sport !== null &&
  /cycl|bik|run|walk|hik|driv|motor|ski|snow|skat/.test(sport) &&
  !/water|foil|surf|sail|wing|kite/.test(sport);

/** The timed points of a GPX file, in order; none where it is not one. */
export function readGpx(text: string): TrackPoint[] {
  const file = new DOMParser().parseFromString(text, "application/xml");
  return [...file.getElementsByTagNameNS("*", "trkpt")]
    .flatMap((el): TrackPoint[] => {
      const lat = parseFloat(el.getAttribute("lat") ?? "");
      const lon = parseFloat(el.getAttribute("lon") ?? "");
      const time = Date.parse(
        el.getElementsByTagNameNS("*", "time")[0]?.textContent?.trim() ?? "",
      );
      return Math.abs(lat) <= 90 && Math.abs(lon) <= 180 && time
        ? [{ lat, lon, time }]
        : [];
    })
    .sort((a, b) => a.time - b.time);
}
