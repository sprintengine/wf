/**
 * Where a video was filmed and which way it looks, on the site's chart: the
 * pin stays in the middle and the chart is moved under it, and the handle on
 * the view's edge turns it.
 */
import * as maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { LocateFixed, Minus, Plus, RotateCw, Video } from "lucide-react";
import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import {
  CHART_MIN_ZOOM,
  chartColours,
  chartStyle,
} from "../../../force5/src/chartStyle";
// It sets the map library's worker up, without which no tile is drawn.
import "../../../force5/src/WindMap";
import { THEME_EVENT } from "../../../shared/web/theme";
import { Button, Pressable } from "../../../ui";
import { tv } from "../../../ui/tv";
import { seaward, WAYS } from "./seaward";

export interface Point {
  lat: number;
  lon: number;
}

const styles = tv({
  slots: {
    box: "relative min-h-52 flex-1 overflow-hidden rounded-surface",
    chart: "map-credits absolute! inset-0",
    middle: "pointer-events-none absolute top-1/2 left-1/2",
    view: "absolute overflow-visible fill-chart-magenta/40",
    pin: "absolute grid size-8 -translate-1/2 place-items-center rounded-full bg-chart-magenta text-ink-inverse",
    turn: "pointer-events-auto absolute grid size-11 -translate-1/2 cursor-grab touch-none place-items-center rounded-full bg-inverse text-ink-inverse",
    keys: "absolute top-2 right-2 grid gap-2",
  },
});

/** The view, drawn: its reach in pixels, and half its angle. */
const REACH = 88;
const HALF_VIEW = 28;
/** How far out the water is looked for, in pixels. */
const FAR = 300;
const STEP = 12;

const rad = (degrees: number) => (degrees * Math.PI) / 180;
const out = (degrees: number, by: number) => ({
  x: by * Math.sin(rad(degrees)),
  y: -by * Math.cos(rad(degrees)),
});
const corner = (side: number) => {
  const { x, y } = out(side * HALF_VIEW, REACH);
  return `${x},${y}`;
};
const VIEW = `M0,0L${corner(-1)}A${REACH},${REACH} 0 0 1 ${corner(1)}Z`;

/** Out to the water from the middle of the map, by the water it has drawn. */
function outToSea(map: maplibregl.Map) {
  const { x, y } = map.project(map.getCenter());
  return seaward(
    Array.from({ length: WAYS }, (_, i) => {
      let water = 0;
      for (let by = STEP; by <= FAR; by += STEP) {
        const to = out((i * 360) / WAYS, by);
        const at: [number, number] = [x + to.x, y + to.y];
        if (map.queryRenderedFeatures(at, { layers: ["water"] }).length)
          water++;
      }
      return water;
    }),
  );
}

export default function PlaceMap({
  start,
  zoom,
  here,
  facing,
  onMove,
  onTurn,
  onSea,
}: {
  /** Where it opens, and how close. */
  start: Point;
  zoom: number;
  /** Where the phone is, where that is known. */
  here: Point | null;
  facing: number | null;
  onMove: (to: Point) => void;
  onTurn: (to: number) => void;
  /** The way out to the water from the pin, each time the map settles. */
  onSea: (to: number | null) => void;
}) {
  const s = styles();
  const box = useRef<HTMLDivElement>(null);
  const middle = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<maplibregl.Map | null>(null);
  const first = useRef({ start, zoom });
  const says = useRef({ onMove, onSea });
  says.current = { onMove, onSea };

  useEffect(() => {
    // Without the depths, which begin some way out and stop at straight edges:
    // here the water only has to look like water, right up to the shore.
    const style = () => {
      const colours = chartColours(getComputedStyle(document.documentElement));
      const chart = chartStyle(colours, null);
      delete chart.sources.bathy;
      chart.layers = chart.layers.filter(
        (layer) => !("source" in layer && layer.source === "bathy"),
      );
      for (const layer of chart.layers)
        if (layer.id === "water" && layer.type === "fill")
          layer.paint = { "fill-color": colours.tints[3] };
      return chart;
    };
    const { start, zoom } = first.current;
    const chart = new maplibregl.Map({
      container: box.current!,
      style: style(),
      center: [start.lon, start.lat],
      zoom,
      minZoom: CHART_MIN_ZOOM,
      maxZoom: 18,
      pitchWithRotate: false,
      dragRotate: false,
      touchPitch: false,
      // Closer and further round the pin, which stays where it is.
      scrollZoom: { around: "center" },
      touchZoomRotate: { around: "center" },
      doubleClickZoom: false,
      attributionControl: { compact: true },
      pixelRatio: Math.min(window.devicePixelRatio || 1, 2),
    });
    chart.touchZoomRotate.disableRotation();
    chart.keyboard.disableRotation();
    // The credits fold to their button at once: open, they cover a small map.
    chart.once("load", () =>
      box.current
        ?.querySelector<HTMLElement>(
          ".maplibregl-compact-show > .maplibregl-ctrl-attrib-button",
        )
        ?.click(),
    );
    chart.on("move", (e) => {
      if (!e.originalEvent || e.originalEvent.type === "resize") return;
      const { lng, lat } = chart.getCenter();
      says.current.onMove({ lat, lon: lng });
    });
    chart.on("idle", () => {
      if (chart.getLayer("water")) says.current.onSea(outToSea(chart));
      box.current?.setAttribute("data-drawn", "");
    });
    const retheme = () => chart.setStyle(style(), { diff: false });
    window.addEventListener(THEME_EVENT, retheme);
    setMap(chart);
    return () => {
      window.removeEventListener(THEME_EVENT, retheme);
      chart.remove();
    };
  }, []);

  const goHere = () => {
    map?.jumpTo({
      center: [here!.lon, here!.lat],
      zoom: Math.max(map.getZoom(), 14),
    });
    onMove(here!);
  };
  const turn = (event: PointerEvent) => {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
    const { left, top } = middle.current!.getBoundingClientRect();
    const by = Math.atan2(event.clientX - left, top - event.clientY);
    onTurn(((by * 180) / Math.PI + 360) % 360);
  };
  const nudge = (event: KeyboardEvent) => {
    const by = { ArrowLeft: -5, ArrowDown: -5, ArrowRight: 5, ArrowUp: 5 }[
      event.key
    ];
    if (!by) return;
    event.preventDefault();
    onTurn(((facing ?? 0) + by + 360) % 360);
  };
  const handle = out(facing ?? 0, REACH);
  return (
    <div className={s.box()}>
      <div
        ref={box}
        className={s.chart()}
        role="region"
        aria-label="Where you filmed it. Move the map to move the pin."
      />
      <div ref={middle} className={s.middle()}>
        {facing !== null && (
          <svg className={s.view()} width="1" height="1" aria-hidden="true">
            <path d={VIEW} transform={`rotate(${facing})`} />
          </svg>
        )}
        <span className={s.pin()}>
          <Video size={17} strokeWidth={1.75} aria-hidden="true" />
        </span>
        <Pressable
          className={s.turn()}
          style={{ left: handle.x, top: handle.y }}
          role="slider"
          aria-label="Which way it looks"
          aria-valuemin={0}
          aria-valuemax={359}
          aria-valuenow={Math.round(facing ?? 0) % 360}
          onPointerDown={(event) =>
            event.currentTarget.setPointerCapture(event.pointerId)
          }
          onPointerMove={turn}
          onKeyDown={nudge}
        >
          <RotateCw size={19} strokeWidth={1.75} aria-hidden="true" />
        </Pressable>
      </div>
      <div className={s.keys()}>
        {here && (
          <Button icon size="lg" aria-label="Where I am now" onClick={goHere}>
            <LocateFixed size={20} strokeWidth={1.75} aria-hidden="true" />
          </Button>
        )}
        <Button
          icon
          size="lg"
          aria-label="Zoom in"
          onClick={() => map?.zoomIn()}
        >
          <Plus size={20} strokeWidth={1.75} aria-hidden="true" />
        </Button>
        <Button
          icon
          size="lg"
          aria-label="Zoom out"
          onClick={() => map?.zoomOut()}
        >
          <Minus size={20} strokeWidth={1.75} aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}
