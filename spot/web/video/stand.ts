/**
 * Where to stand to film a spot, and how far a rider is from it: read as they
 * walk, from the press that asks the browser for it or from an earlier yes.
 */
import { useEffect, useState } from "react";
import places from "../../../data/locations/stand-points.json";
import { compassWords } from "./compassWords";
import { metresFrom, type Point } from "./SpotMap";

/** The place somebody has found good, else the shore's nearest, else the spot. */
export function standPoint(spot: Point & { id: string }): Point {
  const found: Record<string, number[]> = places.found;
  const points: Record<string, number[]> = places.points;
  const at = found[spot.id] ?? points[spot.id];
  return at ? { lat: at[0], lon: at[1] } : { lat: spot.lat, lon: spot.lon };
}

/** Where the rider is, as the phone last had it. */
export interface Here extends Point {
  accuracyM: number;
  /** When, epoch milliseconds. */
  time: number;
}

/** Close enough to film from, metres, and as loose as the phone's own fix. */
const THERE_M = 25;
const LOOSE_M = 60;
/** Near enough for where they are to be another place to film the spot from. */
export const AT_SPOT_M = 2000;
/** How long before or after a fix a video may be filmed and still be from it. */
const SAME_MS = 30 * 60_000;

/** Which way to go, and how far, in a line. */
export function wayTo(here: Here, stand: Point): string {
  const { east, north } = metresFrom(here, stand);
  const metres = Math.hypot(east, north);
  if (metres <= Math.max(THERE_M, Math.min(LOOSE_M, here.accuracyM)))
    return "You’re here. Film it, then upload.";
  if (metres > AT_SPOT_M) return `${Math.round(metres / 1000)} km away`;
  const way = compassWords((Math.atan2(east, north) * 180) / Math.PI);
  return `Stand ${Math.round(metres / 10) * 10} m to the ${way}, or film from where you are`;
}

/** Where a video filmed at `time` was filmed, by where the phone was about then. */
export function filmedFrom(
  here: Here | null,
  time: number | null,
  spot: Point,
): Point | null {
  if (!here || time === null || Math.abs(time - here.time) > SAME_MS)
    return null;
  const { east, north } = metresFrom(spot, here);
  return Math.hypot(east, north) <= AT_SPOT_M
    ? { lat: here.lat, lon: here.lon }
    : null;
}

export type Finding = "off" | "asking" | "on" | "refused";

/** Follows the rider while `on`, once they have said yes. */
export function useHere(on: boolean) {
  const [here, setHere] = useState<Here | null>(null);
  const [finding, setFinding] = useState<Finding>("off");
  const located = "geolocation" in navigator;

  // The browser is asked by a press alone, unless it has a yes already.
  useEffect(() => {
    if (!on || !located || !navigator.permissions) return;
    let live = true;
    navigator.permissions.query({ name: "geolocation" }).then(
      ({ state }) => {
        if (live && state === "granted")
          setFinding((now) => (now === "off" ? "asking" : now));
      },
      () => {},
    );
    return () => void (live = false);
  }, [on, located]);

  const following = on && (finding === "asking" || finding === "on");
  useEffect(() => {
    if (!following) return;
    const watch = navigator.geolocation.watchPosition(
      ({ coords, timestamp }) => {
        setFinding("on");
        setHere({
          lat: coords.latitude,
          lon: coords.longitude,
          accuracyM: coords.accuracy,
          time: timestamp,
        });
      },
      (error) => {
        // A fix that is only slow is still coming.
        if (error.code !== error.TIMEOUT) setFinding("refused");
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 },
    );
    return () => navigator.geolocation.clearWatch(watch);
  }, [following]);

  return {
    here,
    finding,
    /** Asks the browser, or null where it can't say at all. */
    find: located ? () => setFinding("asking") : null,
  };
}
