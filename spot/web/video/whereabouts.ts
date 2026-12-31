/**
 * Where the phone is, for a video filmed there: a browser takes the place out
 * of a video before it hands it over, so the page notes it itself.
 */
import { useEffect, useState } from "react";

export interface Fix {
  lat: number;
  lon: number;
  /** How far out it may be, metres. */
  accuracyM: number;
}

/** The latest place while `ask`, which asks the rider first; null until known. */
export function useWhereabouts(ask: boolean): Fix | null {
  const [fix, setFix] = useState<Fix | null>(null);
  useEffect(() => {
    if (!ask || !("geolocation" in navigator)) return;
    const watch = navigator.geolocation.watchPosition(
      ({ coords }) =>
        setFix({
          lat: coords.latitude,
          lon: coords.longitude,
          accuracyM: coords.accuracy,
        }),
      // A no, or no signal: the rider puts the pin on the map.
      () => {},
      { enableHighAccuracy: true, maximumAge: 10_000 },
    );
    return () => navigator.geolocation.clearWatch(watch);
  }, [ask]);
  return fix;
}
