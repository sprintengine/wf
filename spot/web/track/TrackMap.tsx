/**
 * A session's track on the site's chart: the chart's own style and depths
 * (force5/src/chartStyle.ts) with the track over them
 * (force5/src/trackLayers.ts) and, on a file its rider has just opened, a dot
 * where the session started. What is saved, or about to be, is the line alone,
 * as others would see it.
 */
import * as maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { useEffect, useRef } from "react";
import {
  CHART_MIN_ZOOM,
  chartColours,
  chartStyle,
} from "../../../force5/src/chartStyle";
import {
  addTrackLayers,
  themeColour,
  trackFeature,
  type TrackLine,
} from "../../../force5/src/trackLayers";
import { bathyUrl, registerPmtiles } from "../../../force5/src/WindMap";
import { THEME_EVENT } from "../../../shared/web/theme";
import { tv } from "../../../ui/tv";

/**
 * In this chunk, which is there before it is asked for. In one of its own, the
 * build split the map library's stylesheet off by itself, and the full chart no
 * longer drew what is behind a county's label (e2e/community/sessions.spec.ts).
 */
export { pictureChart } from "./pictureChart";

const styles = tv({
  base: "map-credits min-h-0 flex-1 overflow-hidden rounded-surface",
});

const collection = <F,>(features: F[]) => ({
  type: "FeatureCollection" as const,
  features,
});

/** Room round the line: on a narrow chart, clear of the key and the credits. */
const fit = (box: HTMLElement) => ({
  padding:
    box.clientWidth < 640
      ? {
          top: 68,
          right: 24,
          // On the smallest phones the credits take a third line.
          bottom: box.clientWidth < 320 ? 84 : 60,
          left: 24,
        }
      : 40,
  maxZoom: 16,
});

/** What is drawn: the lines, and the start where it is shown. */
export interface Drawing {
  lines: readonly TrackLine[];
  start: readonly [number, number] | null;
}
const linesOf = ({ lines }: Drawing) =>
  collection(lines.map((line) => trackFeature(line)));
const startOf = ({ start }: Drawing) =>
  collection(
    start
      ? [
          {
            type: "Feature" as const,
            properties: {},
            geometry: { type: "Point" as const, coordinates: [...start] },
          },
        ]
      : [],
  );

function draw(map: maplibregl.Map, drawing: Drawing) {
  map.addSource("track", {
    type: "geojson",
    // Every point as it was recorded: thinned out, a turn becomes a corner.
    tolerance: 0,
    data: linesOf(drawing),
  });
  map.addSource("track-start", { type: "geojson", data: startOf(drawing) });
  addTrackLayers(map, "track", "track");
  map.addLayer({
    id: "track-start",
    type: "circle",
    source: "track-start",
    paint: {
      "circle-color": themeColour("--color-ground"),
      "circle-radius": 5,
      "circle-stroke-color": themeColour("--color-ink"),
      "circle-stroke-width": 3,
    },
  });
}

export default function TrackMap({
  frame,
  drawing,
  label = "Your activity on the chart",
}: {
  /** The lines to keep in sight. Others are another chart. */
  frame: readonly TrackLine[];
  /** What to draw there. */
  drawing: Drawing;
  label?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const chart = useRef<maplibregl.Map | null>(null);
  const latest = useRef(drawing);
  latest.current = drawing;

  useEffect(() => {
    const container = box.current;
    if (!container) return;
    registerPmtiles();
    const bounds = new maplibregl.LngLatBounds();
    for (const { points } of frame)
      for (const [lon, lat] of points) bounds.extend([lon, lat]);
    const style = () =>
      chartStyle(
        chartColours(getComputedStyle(document.documentElement)),
        bathyUrl(),
      );
    const map = new maplibregl.Map({
      container,
      style: style(),
      bounds,
      fitBoundsOptions: fit(container),
      minZoom: CHART_MIN_ZOOM,
      maxZoom: 18,
      pitchWithRotate: false,
      dragRotate: false,
      touchPitch: false,
      attributionControl: { compact: true },
      pixelRatio: Math.min(window.devicePixelRatio || 1, 2),
    });
    chart.current = map;
    map.touchZoomRotate.disableRotation();
    map.keyboard.disableRotation();
    // The whole line stays in sight as the panel under it opens and closes,
    // until the reader moves the chart themselves.
    let moved = false;
    map.on("movestart", (e) => {
      if (e.originalEvent && e.originalEvent.type !== "resize") moved = true;
    });
    map.on("resize", () => {
      if (!moved) map.fitBounds(bounds, { ...fit(container), animate: false });
    });
    // Once for the first style, and again for each theme's.
    map.on("style.load", () => {
      draw(map, latest.current);
      container.setAttribute("data-drawn", "");
    });
    const retheme = () => map.setStyle(style(), { diff: false });
    window.addEventListener(THEME_EVENT, retheme);
    return () => {
      window.removeEventListener(THEME_EVENT, retheme);
      chart.current = null;
      map.remove();
    };
  }, [frame]);

  // Another line on the same chart. One whose style is still to load draws
  // the latest as it does.
  useEffect(() => {
    const source = (id: string) =>
      chart.current?.getSource<maplibregl.GeoJSONSource>(id);
    source("track")?.setData(linesOf(drawing));
    source("track-start")?.setData(startOf(drawing));
  }, [drawing]);

  return (
    <div
      ref={box}
      className={styles()}
      role="region"
      aria-label={label}
      data-lines={drawing.lines.length}
    />
  );
}
