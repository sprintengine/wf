/**
 * The chart under a session in its picture (SessionPicture.tsx): the water, the
 * coast and the depths of the site's own chart with the line over them, drawn
 * once by a map out of sight, and copied off it. Dark in either theme, as the
 * pictures are.
 */
import * as maplibregl from "maplibre-gl";
import { chartColours, chartStyle } from "../../../force5/src/chartStyle";
import {
  addTrackLayers,
  trackFeature,
  type TrackLine,
} from "../../../force5/src/trackLayers";
import { bathyUrl, registerPmtiles } from "../../../force5/src/WindMap";

/** How much larger than on the page: the names are read at a phone's width. */
const ENLARGED = 2;
/** The longest wait for its tiles; then it is drawn from those that came. */
const WAIT_MS = 8000;

/**
 * Reads the theme's colours as the dark theme has them. The attribute is put
 * back before anything is painted.
 */
function inDark<T>(read: () => T): T {
  const { dataset } = document.documentElement;
  const theme = dataset.theme;
  dataset.theme = "dark";
  try {
    return read();
  } finally {
    if (theme === undefined) delete dataset.theme;
    else dataset.theme = theme;
  }
}

/**
 * `lines` on the chart, `width` by `height` pixels, or null where the chart
 * cannot be had: no signal, or no WebGL.
 */
export async function pictureChart(
  lines: readonly TrackLine[],
  width: number,
  height: number,
): Promise<ImageBitmap | null> {
  const bounds = new maplibregl.LngLatBounds();
  for (const { points } of lines)
    for (const [lon, lat] of points) bounds.extend([lon, lat]);
  if (bounds.isEmpty()) return null;
  const container = document.createElement("div");
  Object.assign(container.style, {
    position: "fixed",
    left: "-9999px",
    top: "0",
    width: `${width / ENLARGED}px`,
    height: `${height / ENLARGED}px`,
  });
  document.body.append(container);
  let map: maplibregl.Map | undefined;
  try {
    registerPmtiles();
    const chart = new maplibregl.Map({
      container,
      style: inDark(() =>
        chartStyle(
          chartColours(getComputedStyle(document.documentElement)),
          bathyUrl(),
        ),
      ),
      bounds,
      fitBoundsOptions: { padding: 36, maxZoom: 16 },
      interactive: false,
      attributionControl: false,
      fadeDuration: 0,
      pixelRatio: ENLARGED,
      canvasContextAttributes: { preserveDrawingBuffer: true },
    });
    map = chart;
    let loaded = false;
    chart.on("sourcedata", (e) => {
      if (e.tile && e.sourceId !== "track") loaded = true;
    });
    // A tile that does not come leaves its place plain.
    chart.on("error", () => {});
    await new Promise<void>((resolve) => {
      const timer = window.setTimeout(resolve, WAIT_MS);
      chart.once("style.load", () => {
        chart.addSource("track", {
          type: "geojson",
          tolerance: 0,
          data: {
            type: "FeatureCollection",
            features: lines.map((line) => trackFeature(line)),
          },
        });
        inDark(() => addTrackLayers(chart, "track", "track"));
        chart.once("idle", () => {
          window.clearTimeout(timer);
          resolve();
        });
      });
    });
    return loaded && chart.getLayer("track")
      ? await createImageBitmap(chart.getCanvas())
      : null;
  } catch (error) {
    console.error(error);
    return null;
  } finally {
    map?.remove();
    container.remove();
  }
}
