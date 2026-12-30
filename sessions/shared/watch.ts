/**
 * What the watch app sends: a ride in parts, each small enough for the phone
 * to pass on. garmin/source/Track.mc writes the points, and this reads them.
 *
 * A part is a list of stretches. A stretch starts at a time, a latitude and a
 * longitude, and its other points follow as text, five characters each: the
 * seconds since the point before, then how far it moved in latitude and in
 * longitude. Degrees are in millionths, which is about 10 cm.
 */
import type { TrackPoint } from "./track.js";

/** Seconds from the ride's start, latitude, longitude, and the points after. */
export type Stretch = [seconds: number, lat: number, lon: number, rest: string];

export interface RidePart {
  /** When the ride started, in Unix seconds: it is the ride's name too. */
  ride: number;
  part: number;
  of: number;
  stretches: Stretch[];
}

export interface RideAnswer {
  /** The part to send now, or null when the watch can let go of the ride. */
  next: number | null;
  /** Whether the ride is in the rider's list. */
  saved: boolean;
}

/** What a watch that is not linked is given, to show and to keep. */
export interface WatchCode {
  code: string;
  secret: string;
  /** For how many seconds the code can be typed. */
  seconds: number;
}

export const DEGREE = 1e6;
/** The 64 characters, by the value of each. */
export const CHARACTERS =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
export const POINT_CHARACTERS = 5;
/** Half of what two characters hold: a move is from -2048 to 2047. */
const HALF = 2048;

/** The points of a part, or null where it is not one. */
export function pointsOf({
  ride,
  stretches,
}: Pick<RidePart, "ride" | "stretches">): TrackPoint[] | null {
  const points: TrackPoint[] = [];
  for (const [seconds, startLat, startLon, rest] of stretches) {
    if (rest.length % POINT_CHARACTERS) return null;
    let [t, lat, lon] = [ride + seconds, startLat, startLon];
    const add = () =>
      points.push({ lat: lat / DEGREE, lon: lon / DEGREE, time: t * 1000 });
    add();
    for (let i = 0; i < rest.length; i += POINT_CHARACTERS) {
      const [after, a, b, c, d] = [...rest.slice(i, i + POINT_CHARACTERS)].map(
        (character) => CHARACTERS.indexOf(character),
      );
      if (Math.min(after, a, b, c, d) < 0) return null;
      t += after;
      lat += a * 64 + b - HALF;
      lon += c * 64 + d - HALF;
      add();
    }
  }
  return points;
}
