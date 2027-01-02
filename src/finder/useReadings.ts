/**
 * What a card says beside the wind and the stars: the sky (its weather, its
 * cloud and its rain) and the air, the waves, and the tide, for each place
 * listed, on the chart's own strip of columns. All of it is what the dock's rows
 * read (src/ForecastDock.tsx), worked out for every place by an hourly job and
 * read from one small file a square (force5/src/spotReadings.ts). Where that job
 * has published nothing to read, the wave and weather runs are read as the dock
 * reads them (`useMarineModels`, `useSpotSquares`). The tide is the nearest
 * station's. A place none of them reaches has nothing here, and its card leaves
 * the reading out.
 */
import { useMemo } from "react";
import {
  readingsFor,
  readingsOf,
  type PlaceReadings,
} from "../../force5/src/spotReadings";
import { spotSquare } from "../../force5/src/squares";
import type { TideEvent } from "../../force5/src/tides";
import type { Spot } from "../../force5/src/weather";
import { useMarineModels, useSpotsTides } from "../useBlend";
import { useSpotReadings } from "../useSpotReadings";
import { useSpotSquares } from "../useSpotSquares";

export type { Sea } from "../../force5/src/spotReadings";

/** One place's readings, a value per strip column (null where none is near). */
export interface Readings extends PlaceReadings {
  /** High and low waters at the place's nearest station, or none. */
  tides: readonly TideEvent[];
}

/** A place nothing has been read for yet. */
export const NO_READINGS: Readings = {
  sky: [],
  air: [],
  cloud: [],
  rain: [],
  sea: [],
  inland: false,
  tides: [],
};

/** The readings for every place listed, by its id. */
export function useReadings(
  spots: readonly Spot[],
  axis: readonly string[],
): ReadonlyMap<string, Readings> {
  const squares = useMemo(
    () =>
      spots.length
        ? [...new Set(spots.map((s) => spotSquare(s.lat, s.lon)))].sort()
        : null,
    [spots],
  );
  const { run, missing } = useSpotReadings(squares);
  const marine = useMarineModels(missing);
  const merged = useSpotSquares(marine, missing ? squares : null);
  const tides = useSpotsTides(useMemo(() => spots.map((s) => s.id), [spots]));
  const axisKey = axis.length ? `${axis[0]}/${axis.at(-1)}/${axis.length}` : "";
  const read = useMemo((): ReadonlyMap<string, PlaceReadings> => {
    // The run's own while the models it falls back to are read.
    if (run && !(missing && merged.length))
      return readingsOf(
        run,
        spots.map((spot) => spot.id),
        axis,
      );
    const waves = merged.flatMap((m) => (m.wave ? [m.wave] : []));
    const weather = merged.flatMap((m) => (m.weather ? [m.weather] : []));
    return new Map(
      spots.map((spot) => [
        spot.id,
        readingsFor(waves, weather, spot.id, axis),
      ]),
    );
    // axisKey stands in for the axis array, which is rebuilt every render.
  }, [run, missing, merged, spots, axisKey]);
  return useMemo(
    () =>
      new Map(
        spots.map((spot) => [
          spot.id,
          {
            ...(read.get(spot.id) ?? NO_READINGS),
            tides: tides.get(spot.id)?.curve.events ?? [],
          },
        ]),
      ),
    [read, tides, spots],
  );
}
