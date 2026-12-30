/**
 * How a session's track is drawn on a chart, on its own page (/track) and
 * where riders share theirs on the map: an edge of the ground under a line
 * that is grey, then ink, then the chart's magenta as the board goes faster.
 */
import type {
  ExpressionSpecification,
  FilterSpecification,
  Map as ChartMap,
} from "maplibre-gl";

/** A stretch at one of the track's speeds, its points longitude first. */
export interface TrackLine {
  band: number;
  points: readonly (readonly [number, number])[];
}

export const trackFeature = (
  { band, points }: TrackLine,
  properties: Record<string, unknown> = {},
) => ({
  type: "Feature" as const,
  properties: { ...properties, band },
  geometry: {
    type: "LineString" as const,
    coordinates: points.map(([lon, lat]) => [lon, lat]),
  },
});

export const themeColour = (name: string) =>
  getComputedStyle(document.documentElement).getPropertyValue(name).trim();

const byBand = (): ExpressionSpecification => [
  "match",
  ["get", "band"],
  0,
  themeColour("--color-ink-muted"),
  1,
  themeColour("--color-ink"),
  themeColour("--color-chart-magenta"),
];

const round = { "line-cap": "round", "line-join": "round" } as const;

/** Draws `source`'s lines, those `filter` keeps, as the layers `id` and `id`-edge. */
export function addTrackLayers(
  map: ChartMap,
  id: string,
  source: string,
  filter?: FilterSpecification,
): void {
  const kept = filter ? { filter } : {};
  map.addLayer({
    id: `${id}-edge`,
    type: "line",
    source,
    ...kept,
    layout: round,
    paint: { "line-color": themeColour("--color-ground"), "line-width": 6 },
  });
  map.addLayer({
    id,
    type: "line",
    source,
    ...kept,
    // The fast reaches over the slow ones, where they cross.
    layout: { ...round, "line-sort-key": ["get", "band"] },
    paint: { "line-color": byBand(), "line-width": 3.5 },
  });
}

/** Those layers in the theme as it is now, on a map that keeps its style. */
export function rethemeTrackLayers(map: ChartMap, id: string): void {
  map.setPaintProperty(
    `${id}-edge`,
    "line-color",
    themeColour("--color-ground"),
  );
  map.setPaintProperty(id, "line-color", byBand());
}
