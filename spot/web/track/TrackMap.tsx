/**
 * A session's track on the site's chart: the chart's own style and depths
 * (force5/src/chartStyle.ts) with one line over them, and a dot where the
 * session started.
 */
import * as maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { useEffect, useRef } from "react";
import {
  CHART_MIN_ZOOM,
  chartColours,
  chartStyle,
} from "../../../force5/src/chartStyle";
import { bathyUrl, registerPmtiles } from "../../../force5/src/WindMap";
import { THEME_EVENT } from "../../../shared/web/theme";
import { tv } from "../../../ui/tv";
import type { Session } from "./track";

const styles = tv({
  base: "min-h-0 flex-1 overflow-hidden rounded-surface",
});

function draw(map: maplibregl.Map, session: Session) {
  const root = getComputedStyle(document.documentElement);
  const read = (name: string) => root.getPropertyValue(name).trim();
  const lines = session.runs.map((run) => run.map((p) => [p.lon, p.lat]));
  map.addSource("track", {
    type: "geojson",
    // Every point as it was recorded: thinned out, a turn becomes a corner.
    tolerance: 0,
    data: {
      type: "Feature",
      properties: {},
      geometry: { type: "MultiLineString", coordinates: lines },
    },
  });
  map.addSource("track-start", {
    type: "geojson",
    data: {
      type: "Feature",
      properties: {},
      geometry: { type: "Point", coordinates: lines[0][0] },
    },
  });
  const layout = { "line-cap": "round", "line-join": "round" } as const;
  map.addLayer({
    id: "track-edge",
    type: "line",
    source: "track",
    layout,
    paint: { "line-color": read("--color-ground"), "line-width": 5 },
  });
  map.addLayer({
    id: "track",
    type: "line",
    source: "track",
    layout,
    paint: { "line-color": read("--color-accent-hover"), "line-width": 2.5 },
  });
  map.addLayer({
    id: "track-start",
    type: "circle",
    source: "track-start",
    paint: {
      "circle-color": read("--color-ground"),
      "circle-radius": 5,
      "circle-stroke-color": read("--color-accent-hover"),
      "circle-stroke-width": 3,
    },
  });
}

export default function TrackMap({ session }: { session: Session }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!box.current) return;
    registerPmtiles();
    const bounds = new maplibregl.LngLatBounds();
    for (const run of session.runs)
      for (const p of run) bounds.extend([p.lon, p.lat]);
    const style = () =>
      chartStyle(
        chartColours(getComputedStyle(document.documentElement)),
        bathyUrl(),
      );
    const map = new maplibregl.Map({
      container: box.current,
      style: style(),
      bounds,
      fitBoundsOptions: { padding: 40, maxZoom: 16 },
      minZoom: CHART_MIN_ZOOM,
      maxZoom: 18,
      pitchWithRotate: false,
      dragRotate: false,
      touchPitch: false,
      attributionControl: { compact: true },
      pixelRatio: Math.min(window.devicePixelRatio || 1, 2),
    });
    map.touchZoomRotate.disableRotation();
    map.keyboard.disableRotation();
    // Once for the first style, and again for each theme's.
    map.on("style.load", () => {
      draw(map, session);
      box.current?.setAttribute("data-drawn", "");
    });
    const retheme = () => map.setStyle(style(), { diff: false });
    window.addEventListener(THEME_EVENT, retheme);
    return () => {
      window.removeEventListener(THEME_EVENT, retheme);
      map.remove();
    };
  }, [session]);
  return (
    <div
      ref={box}
      className={styles()}
      role="region"
      aria-label="Your session on the chart"
    />
  );
}
