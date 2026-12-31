import { useEffect, useRef, useState, type CSSProperties } from "react";
import * as maplibregl from "maplibre-gl";
import type { ExpressionSpecification, VectorTileSource } from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import { Button } from "../../ui/Button";
import { Notice } from "../../ui/Notice";
import {
  BATHY_PATH,
  CHART_BOUNDS,
  CHART_LAYERS,
  CHART_MIN_ZOOM,
  COAST_INK,
  HOME_VIEW,
  IRELAND,
  PLACE_CLASSES,
  TILES_URL,
  chartColours,
  chartStyle,
} from "./chartStyle";
import { colourSwaps, rethemeMap } from "./retheme";
import { THEME_EVENT } from "../../shared/web/theme";
import { archiveUrl, pmtilesTile } from "./archives";
import { FIELD_PROTOCOL, fieldTile } from "./fieldTiles";
import { releaseReplacedColorRamps } from "./colorRelief";
import { forecastUrl } from "./urls";
import {
  createLights,
  type LightState,
  type Lights,
  type PillMode,
} from "./lights";
import { mapItems, onMapItems } from "./mapItems";
import { createReadingPills, type ReadingPills } from "./readingPills";
import type { SpotStacks, StackView } from "./spotStacks";
import type { WindStation } from "./windObs";
import {
  COAST_GLOW_CORNERS,
  COAST_GLOW_FADE_FROM,
  COAST_GLOW_OPACITY,
  COAST_GLOW_PATH,
  FOIL_FULL_ZOOM,
  FOIL_MIN_ZOOM,
} from "./foilDepth";
import { isLakeWater } from "./pointSource";
import { setMapView } from "./tiledField";
import {
  createWindLayer,
  viewOf,
  type WindLayer,
  type WindLayers,
} from "./windLayer";
import type { Frame, Spot } from "./weather";
import type { CurrentFeature } from "./currents";
import type { RainView } from "./rain";
import type { WaveView } from "./waveField";
import type { Units } from "./units";

maplibregl.setWorkerUrl(workerUrl);
maplibregl.setWorkerCount(2);

/** The coast's faint glow, a source and a layer of one name. */
const COAST_GLOW = "coast-glow";

/** All of Ireland, as the map opens on it (chartStyle.ts, the app's too). */
export { IRELAND };

let registered = false;
/**
 * MapLibre reads `pmtiles://` URLs through the pmtiles package, once a page,
 * over the archives archives.ts opens (whether or not the host serves ranges),
 * and the coloured fields' tiles through `wingfoil-field://`, painted in the
 * page (fieldTiles.ts).
 */
export function registerPmtiles() {
  if (registered) return;
  maplibregl.addProtocol("pmtiles", pmtilesTile);
  maplibregl.addProtocol(FIELD_PROTOCOL, fieldTile);
  registered = true;
}

/**
 * The depth archive's source URL. On the data host, as the forecast is
 * (urls.ts): a versioned, immutable file read by range, not one the site
 * serves whole.
 */
export const bathyUrl = () =>
  archiveUrl(new URL(forecastUrl(BATHY_PATH), window.location.href).href);

/** Which parts of the chart are drawn. */
export interface ChartLayers {
  /**
   * The depths from the survey: their tints, contours and soundings, and the
   * land's relief with them, all from one archive. Off unless asked for, and
   * nothing of the archive read until then (chartStyle.ts).
   */
  depths: boolean;
  names: boolean;
  /** Foilable depth at the selected tide, round the coast. */
  foil: boolean;
  /** Surface currents at the hour shown: a rough guide, off unless asked for. */
  currents: boolean;
  /** The rain in the hour shown (force5/src/rain.ts), off unless asked for. */
  rain: boolean;
  /**
   * The Measured wind layer: the weather stations' and buoys' latest readings
   * (./readingPills.ts). Its readings are the page's to fetch and pass in
   * (`readings`); this says only whether the rider asked for them.
   */
  live: boolean;
}

/** One area's foilable-depth layer (a region or a pilot), as the map draws it. */
export interface FoilView {
  id: string;
  /** The archive's absolute URL. */
  url: string;
  bounds: [number, number, number, number];
  minzoom: number;
  maxzoom: number;
  tileSize: number;
  /** The `color-relief-color` for the selected tide (foilRamp). */
  color: ExpressionSpecification;
  attribution: string;
}

/**
 * The satellite image under the chart (force5/src/satelliteIndex.ts): which
 * tide's, and the archive of each area in view.
 */
export interface SatelliteImage {
  option: "high" | "low";
  layers: readonly {
    /** The area's id, e.g. "ireland". */
    id: string;
    /** The archive's absolute URL. */
    url: string;
    bounds: [number, number, number, number];
    minzoom: number;
    maxzoom: number;
    tileSize: number;
    attribution: string;
  }[];
}

/** What the page can ask of the camera. */
export interface MapControls {
  flyTo(spot: Spot): void;
  fitIreland(duration?: number): void;
  zoomIn(): void;
  zoomOut(): void;
  /** One light lit (a card for its place under the pointer), or none. */
  light(id: string | null): void;
  /**
   * Hold the wind's particles still for a while (true) or let them run again
   * (false): beside a list that is scrolling, the page's frames are the
   * list's. The rider's own ask for less motion holds them still whatever.
   */
  pauseWind(still: boolean): void;
  map: maplibregl.Map;
}

type Props = {
  frame: Frame | null;
  spots: readonly Spot[];
  lights: ReadonlyMap<string, LightState>;
  /** Places whose names stay up at any zoom: the starred ones. */
  named: ReadonlySet<string>;
  lightLabel: (spot: Spot, state: LightState | undefined) => string;
  selectedId: string | null;
  /** The rider's speed units. */
  units: Units;
  /** A point tapped on the open map, marked where it was tapped. */
  picked: {
    lon: number;
    lat: number;
    name: string;
    /** The wind there at the hour shown, in words: "15 kn NW". */
    wind?: string;
  } | null;
  /** The wind's two layers, the coloured wind and the particles, each on or off. */
  wind: WindLayers;
  layers: ChartLayers;
  /** The foilable-depth areas to draw, or null to draw none. */
  foil: readonly FoilView[] | null;
  /**
   * The Currents layer's arrows at the hour shown, or null with the layer
   * off. Its drawing code is loaded the first time there are any.
   */
  currents?: readonly CurrentFeature[] | null;
  /**
   * The Weather field's sky and rain at the hour shown, or null with the
   * field off or nothing to draw. Its drawing code is loaded the first time
   * there is one.
   */
  rain?: RainView | null;
  /**
   * The Waves field's wave height at the hour shown, or null with the field
   * off or nothing to draw. Its drawing code is loaded the first time there
   * is one.
   */
  waves?: WaveView | null;
  /** The satellite image to draw under the chart's lines, or null for none. */
  satellite?: SatelliteImage | null;
  reducedMotion: boolean;
  /** The dock's height: what a camera move keeps the spot above. */
  bottomInset: number;
  phone: boolean;
  /** A light pressed, and whether it was a bead beside the list (./lights.ts). */
  onSelect: (spot: Spot, bead: boolean) => void;
  /** A mouse comes onto a light (its place), or leaves it (null). */
  onHoverSpot?: (spot: Spot | null) => void;
  /** The spots the best few pills went to, as they are chosen. */
  onBestPills?: (ids: readonly string[]) => void;
  /**
   * Which spots have a pill (./lights.ts): the cards in view, or the best few.
   */
  pills: PillMode;
  /**
   * The name beside the chosen spot, or beside the point tapped, is pressed:
   * its own page.
   */
  onOpenPage?: (place: Spot | { lon: number; lat: number }) => void;
  /** Where the rider is, drawn as a blue dot, or null where it is not known. */
  you?: { lon: number; lat: number } | null;
  /**
   * The finder's plain map: only the cities are named on it, where the full
   * chart names the towns too.
   */
  plain?: boolean;
  /**
   * The Measured wind layer: the weather stations and buoys with the wind each
   * last measured by `now` (./readingPills.ts), or null with the layer off.
   */
  readings?: { stations: readonly WindStation[]; now: number } | null;
  /**
   * Whether a panel or a menu is open over the chart, and shuts on a press
   * away from it: a press on the chart then only shuts it, and picks and
   * chooses nothing.
   */
  covered?: () => boolean;
  /**
   * A tap on the open map, not a light: the point, the nearest place's name,
   * and whether the basemap has it on a lake rather than the sea. With a
   * spot or point already chosen, the page lets go of it instead.
   */
  onPick: (point: {
    lon: number;
    lat: number;
    place: string | null;
    lake: boolean;
  }) => void;
  onReady: (controls: MapControls | null) => void;
  /**
   * The map is made and knows its view, before its style has loaded: a frame
   * asked for from now on is read for that view, not the whole grid.
   */
  onMade?: () => void;
  /** A tile the frame on screen needs could not be read (windLayer.ts). */
  onTilesFailed?: (frame: Frame) => void;
  /**
   * The satellite image chosen is still coming in (true), or is drawn
   * (false): the picture shows whole, not tile by tile, so until it does the
   * page can say it is loading.
   */
  onSatelliteLoading?: (loading: boolean) => void;
};

/**
 * Closer in than this the full chart draws its currents and its depths.
 */
const SPOTS_FROM = 7.3;
/** The satellite image's opacity, once its tiles are in. */
const SATELLITE_OPACITY = 0.92;
/** How long a newly loaded satellite image takes to fade in over the old. */
const SATELLITE_FADE_MS = 300;
/** The longest a newly chosen image is kept back for its tiles. */
const SATELLITE_WAIT_MS = 10000;
/** How long the wind and the spots wait for the land under them. */
const START_WITHOUT_LAND_MS = 4000;
/** And how long before the rider is told it is not coming. */
const SAY_NO_LAND_MS = 10000;

/** A point a little out to sea from a spot, so the shore sits off-centre. */
function seaward(spot: Spot, metres = 500): [number, number] {
  if (spot.facing === null || spot.facing === undefined)
    return [spot.lon, spot.lat];
  const a = (spot.facing * Math.PI) / 180;
  return [
    spot.lon +
      (metres * Math.sin(a)) / (111320 * Math.cos((spot.lat * Math.PI) / 180)),
    spot.lat + (metres * Math.cos(a)) / 111320,
  ];
}

/** The nearest town or village to a point, within a few kilometres, or null. */
function nearestPlace(map: maplibregl.Map, lon: number, lat: number) {
  let best: string | null = null;
  let distance = 6;
  try {
    for (const f of map.querySourceFeatures("omt", { sourceLayer: "place" })) {
      if (f.geometry.type !== "Point") continue;
      const cls = f.properties?.class;
      if (!["city", "town", "village", "hamlet", "suburb"].includes(cls))
        continue;
      const [x, y] = f.geometry.coordinates;
      const km = Math.hypot(
        (x - lon) * 111.32 * Math.cos((lat * Math.PI) / 180),
        (y - lat) * 110.57,
      );
      const name = f.properties?.["name:en"] ?? f.properties?.name;
      if (km < distance && typeof name === "string") {
        distance = km;
        best = name;
      }
    }
  } catch {
    return null;
  }
  return best;
}

/** Is a point on a lake, by the basemap's water drawn there (isLakeWater)? */
function onLake(map: maplibregl.Map, point: maplibregl.PointLike) {
  try {
    if (!map.getLayer("water")) return false;
    return isLakeWater(
      map
        .queryRenderedFeatures(point, { layers: ["water"] })
        .map((f) => f.properties?.class),
    );
  } catch {
    return false;
  }
}

export default function WindMap(props: Props) {
  const {
    frame,
    spots,
    lights,
    named,
    selectedId,
    units,
    picked,
    wind,
    layers,
    foil,
    currents = null,
    rain = null,
    waves = null,
    satellite = null,
    reducedMotion,
    bottomInset,
    you = null,
  } = props;
  const container = useRef<HTMLDivElement>(null);
  const particles = useRef<HTMLCanvasElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const windRef = useRef<WindLayer | null>(null);
  const lightsRef = useRef<Lights | null>(null);
  /** The light lit, kept for a new set of lights. */
  const lit = useRef<string | null>(null);
  /** The particles held still beside a scrolling list. */
  const still = useRef(false);
  const latest = useRef(props);
  latest.current = props;
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  /** The land and its names are not coming, or not yet: the wind and the spots stand without them. */
  const [bare, setBare] = useState(false);

  /** Room the boxes take round the map: what a camera move keeps clear of. */
  const padding = () => {
    const p = latest.current;
    return p.phone
      ? { top: 74, bottom: p.bottomInset + 64, left: 16, right: 16 }
      : {
          top: 84,
          bottom: p.bottomInset + 24,
          left: 40,
          right: 60,
        };
  };

  useEffect(() => {
    if (!container.current) return;
    registerPmtiles();
    // With the map, and again when the rider switches theme (retheme.ts).
    let colours = chartColours(getComputedStyle(document.documentElement));
    // The dev server's mode, not the env's `DEV` flag: that one follows
    // NODE_ENV, so a shell exporting NODE_ENV=development would ship this
    // warning in a built bundle (src/main.tsx guards the gallery the same way).
    if (
      import.meta.env.MODE === "development" &&
      !(colours.land && colours.paper && colours.tints.every(Boolean))
    )
      console.warn(
        "The chart has no colours to draw in: ui/theme.css is not on the document.",
      );
    let map: maplibregl.Map;
    try {
      map = new maplibregl.Map({
        container: container.current,
        style: chartStyle(
          colours,
          latest.current.layers.depths ? bathyUrl() : null,
        ),
        bounds: HOME_VIEW,
        fitBoundsOptions: { padding: 20 },
        minZoom: CHART_MIN_ZOOM,
        maxZoom: 14,
        maxBounds: CHART_BOUNDS,
        pitchWithRotate: false,
        dragRotate: false,
        touchPitch: false,
        // The page renders the credits behind its "i".
        attributionControl: false,
        canvasContextAttributes: { antialias: true },
        // A phone's third device pixel costs more than twice the fill of its
        // second and is not seen on a chart of fine lines: two is enough.
        pixelRatio: Math.min(window.devicePixelRatio || 1, 2),
      });
    } catch {
      setError("The map doesn't work in this browser. Try another browser.");
      return;
    }
    mapRef.current = map;
    // Its layers can be added to and painted, whether or not any tile has come.
    let styled = false;
    map.once("style.load", () => {
      styled = true;
    });
    const retheme = () => {
      const next = chartColours(getComputedStyle(document.documentElement));
      const swaps = colourSwaps(colours, next);
      colours = next;
      if (styled) rethemeMap(map, swaps);
      else map.once("style.load", () => rethemeMap(map, swaps));
    };
    window.addEventListener(THEME_EVENT, retheme);
    map.once("remove", () => window.removeEventListener(THEME_EVENT, retheme));
    // What the map shows, before it has loaded: the first frame's tiles are
    // asked for while the basemap is still on its way.
    setMapView(viewOf(map));
    latest.current.onMade?.();
    // The wind's canvas goes inside the map, over its own canvas and, by z-index (src/map.css), under the lights.
    const canvasBox = map.getCanvasContainer();
    const canvas = document.createElement("canvas");
    canvas.className = "particle-canvas";
    canvas.setAttribute("aria-hidden", "true");
    canvasBox.after(canvas);
    particles.current = canvas;
    map.touchZoomRotate.disableRotation();
    map.keyboard.disableRotation();
    const loadTimeout = window.setTimeout(
      () =>
        setError(
          "The map is taking too long to load. Check your internet connection and reload the page.",
        ),
      20000,
    );
    // MapLibre's "load" waits for the first tiles, and OpenFreeMap may never
    // answer: past a moment, the wind and the spots go on without them.
    const startTimer = window.setTimeout(() => {
      if (styled) start();
      else map.once("style.load", start);
    }, START_WITHOUT_LAND_MS);
    const bareTimer = window.setTimeout(() => {
      if (!basemapLoaded) setBare(true);
    }, SAY_NO_LAND_MS);
    // A tap on the chart waiting to become a picked point (below). Back or
    // Forward lets go of it: the tap was on the chart as it stood, and a
    // point picked after the step opened over an address that names no spot
    // and pushed the history on from there (#90).
    let pending = 0;
    const cancelPick = () => window.clearTimeout(pending);
    window.addEventListener("popstate", cancelPick);
    // A press on the chart while something is open over it only shuts that:
    // it picks no point and chooses no light. Each of those boxes shuts
    // itself on the press, before its click, so whether one was open is read
    // first, as the press sets out.
    const box = container.current;
    let shutting = false;
    const onPress = (event: PointerEvent) => {
      if (box.contains(event.target as Node))
        shutting = latest.current.covered?.() ?? false;
    };
    window.addEventListener("pointerdown", onPress, true);
    // A light clicked in a tap's wait lets go of the tap, even the open
    // spot's own light: its click stops at the light (./lights), so the
    // map's own never hears of it.
    const onLight = (event: MouseEvent) => {
      if (!(event.target as Element | null)?.closest?.(".spot-marker")) return;
      cancelPick();
      // A key on a light chooses it whatever was pressed before.
      if (shutting && event.detail) event.stopPropagation();
    };
    box.addEventListener("click", onLight, true);
    const zoomClass = () => {
      const z = map.getZoom();
      const el = map.getContainer();
      el.classList.toggle("z-lo", z < SPOTS_FROM);
      el.classList.toggle("z-hi", z >= 8.6);
    };
    map.on("zoom", zoomClass);
    zoomClass();
    let basemapLoaded = false;
    map.on("sourcedata", (event) => {
      // A tile of it: a source that failed counts as loaded.
      if (event.sourceId !== "omt" || !event.tile) return;
      basemapLoaded = true;
      setBare(false);
    });
    map.on("error", (event) => {
      const source = (event as unknown as { sourceId?: string }).sourceId;
      const url = String(event.error?.message ?? "");
      if (
        !basemapLoaded &&
        (source === "omt" || url.includes(TILES_URL.replace("https://", "")))
      )
        setBare(true);
    });
    let started = false;
    const start = () => {
      if (started) return;
      started = true;
      clearTimeout(startTimer);
      clearTimeout(loadTimeout);
      if (particles.current) {
        windRef.current = createWindLayer(map, particles.current, {
          ink: colours.ink,
          washBefore: "relief",
          onTilesFailed: (failed) => latest.current.onTilesFailed?.(failed),
        });
      }
      // A tap on the open map reads that point's forecast, or lets go of the
      // spot or point chosen, after a moment's wait for a second tap: a
      // double tap zooms and does neither.
      map.on("click", (event) => {
        cancelPick();
        const target = event.originalEvent.target as HTMLElement | null;
        if (target?.closest(".spot-marker, .obs-mark")) return;
        if (shutting || event.originalEvent.detail > 1) return;
        const { lng, lat } = event.lngLat;
        // Read now, while the water drawn under the finger is what was tapped.
        const lake = onLake(map, event.point);
        // A spot chosen in the wait, from the list, the search or a link,
        // is the rider's last word: the tap picks nothing over it.
        const chosen = latest.current.selectedId;
        pending = window.setTimeout(() => {
          // Something drawn on the chart took the tap (./spotStacks.ts).
          if (event.defaultPrevented) return;
          if (latest.current.selectedId !== chosen) return;
          latest.current.onPick({
            lon: lng,
            lat,
            place: nearestPlace(map, lng, lat),
            lake,
          });
        }, 300);
      });
      map.on("dblclick", cancelPick);
      map.on("movestart", (event) => {
        // A drag cancels the tap; the camera's own flights do not.
        if ((event as { originalEvent?: Event }).originalEvent) cancelPick();
      });
      setReady(true);
      latest.current.onReady({
        map,
        flyTo(spot) {
          // As long as the trip: a spot a few kilometres along the same
          // coast is a short glide, the length of the country a longer
          // flight. A fixed 2.2 s kept the rider waiting that long even for
          // the next bay over.
          // A little out to sea, closer in if already so.
          const pad = padding();
          const zoom = Math.max(map.getZoom(), 10.4);
          const center = seaward(spot);
          const from = map.project(map.getCenter());
          const to = map.project(center);
          const { clientWidth: w, clientHeight: h } = map.getContainer();
          const across =
            Math.hypot(to.x - from.x, to.y - from.y) / Math.hypot(w, h);
          const climb = Math.abs(zoom - map.getZoom());
          const duration = Math.min(
            1600,
            450 + 300 * Math.min(climb, 3) + 500 * Math.min(across, 1.5),
          );
          map.flyTo({
            center,
            zoom,
            padding: pad,
            duration: latest.current.reducedMotion ? 0 : duration,
            curve: 1.5,
            essential: true,
          });
        },
        fitIreland(duration = 1400) {
          map.fitBounds(HOME_VIEW, {
            padding: padding(),
            duration: latest.current.reducedMotion ? 0 : duration,
          });
        },
        zoomIn: () => map.zoomIn(),
        zoomOut: () => map.zoomOut(),
        light(id) {
          lit.current = id;
          lightsRef.current?.light(id);
        },
        pauseWind(on) {
          still.current = on;
          windRef.current?.setPaused(latest.current.reducedMotion || on);
        },
      });
    };
    map.on("load", start);
    const resize = new ResizeObserver(() => map.resize());
    resize.observe(container.current);
    return () => {
      clearTimeout(loadTimeout);
      clearTimeout(startTimer);
      clearTimeout(bareTimer);
      cancelPick();
      window.removeEventListener("popstate", cancelPick);
      window.removeEventListener("pointerdown", onPress, true);
      box.removeEventListener("click", onLight, true);
      resize.disconnect();
      windRef.current?.destroy();
      windRef.current = null;
      lightsRef.current?.destroy();
      lightsRef.current = null;
      latest.current.onReady(null);
      setReady(false);
      // Ours, not the map's: it leaves them in the container otherwise.
      canvas.remove();
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // The wind: its frame, its layers, the rider's colours, and motion.
  useEffect(() => {
    windRef.current?.setFrame(frame);
  }, [ready, frame]);
  const { wash, particles: lines } = wind;
  useEffect(() => {
    windRef.current?.setWind({ wash, particles: lines });
    // What is drawn, for the specs: "wash particles", either, or "".
    particles.current?.setAttribute(
      "data-wind",
      [wash && "wash", lines && "particles"].filter(Boolean).join(" "),
    );
  }, [ready, wash, lines]);
  useEffect(() => {
    const map = mapRef.current;
    // The coast heavier over the coloured wind, so the shore stays drawn.
    if (ready && map?.getLayer("coast")) {
      const coast = COAST_INK[wash ? "wash" : "chart"];
      map.setPaintProperty("coast", "line-opacity", coast["line-opacity"]);
      map.setPaintProperty("coast", "line-width", coast["line-width"]);
    }
  }, [ready, wash]);
  useEffect(() => {
    windRef.current?.setPaused(reducedMotion || still.current);
  }, [ready, reducedMotion]);

  // The chart's own layers, from its Layers. The depths' source is
  // given its archive the first time they are on, and keeps it.
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    const bathy = map.getSource<VectorTileSource>("bathy");
    if (layers.depths && bathy && !bathy.url) bathy.setUrl(bathyUrl());
    for (const [key, ids] of Object.entries(CHART_LAYERS))
      for (const id of ids)
        if (map.getLayer(id)) {
          map.setLayoutProperty(
            id,
            "visibility",
            layers[key as keyof typeof CHART_LAYERS] ? "visible" : "none",
          );
          // Not from far out, where a coast is a few pixels of them.
          const { minzoom = 0, maxzoom = 24 } = map.getLayer(id)!;
          if (minzoom < SPOTS_FROM)
            map.setLayerZoomRange(id, SPOTS_FROM, maxzoom);
        }
    map.getContainer().classList.toggle("no-names", !layers.names);
  }, [ready, layers]);

  // The coast's faint glow, with the tidal depth switched on: one small image,
  // fetched the first time it is wanted, once the map is up. It fades out over
  // the zooms the real depth comes up in, and draws nothing past them.
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    if (layers.foil && !map.getSource(COAST_GLOW)) {
      map.addSource(COAST_GLOW, {
        type: "image",
        url: new URL(
          `${import.meta.env.BASE_URL}${COAST_GLOW_PATH}`,
          window.location.href,
        ).href,
        coordinates: COAST_GLOW_CORNERS,
      });
      map.addLayer(
        {
          id: COAST_GLOW,
          type: "raster",
          source: COAST_GLOW,
          maxzoom: FOIL_FULL_ZOOM,
          paint: {
            "raster-opacity": [
              "interpolate",
              ["linear"],
              ["zoom"],
              COAST_GLOW_FADE_FROM,
              COAST_GLOW_OPACITY,
              FOIL_FULL_ZOOM,
              0,
            ],
            "raster-fade-duration": 0,
          },
        },
        map.getLayer("rivers") ? "rivers" : undefined,
      );
    }
    if (map.getLayer(COAST_GLOW))
      map.setLayoutProperty(
        COAST_GLOW,
        "visibility",
        layers.foil ? "visible" : "none",
      );
  }, [ready, layers.foil]);

  // Foilable depth: one raster-dem source and color-relief layer per area
  // (a tide station's region, or a pilot), made the first time it comes into
  // view and kept, hidden when out of it; the tide moves only the ramp's
  // stops. Over the depth tints and the contours, under the rivers, the
  // coast's ink and every name. A layer shows from half a zoom under its
  // archive's min zoom: MapLibre rounds a raster's zoom, so that is where its
  // tiles start, and where a region's cut-out for a pilot's box starts too.
  // Never further out than FOIL_MIN_ZOOM: a zoom out past it hides the
  // layers at once, and their tiles are not read through the rest of it.
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    const shown = new Set<string>();
    for (const area of foil ?? []) {
      const id = `foil-${area.id}`;
      shown.add(id);
      if (!map.getSource(id))
        map.addSource(id, {
          type: "raster-dem",
          url: archiveUrl(area.url),
          encoding: "terrarium",
          tileSize: area.tileSize,
          bounds: area.bounds,
          minzoom: area.minzoom,
          maxzoom: area.maxzoom,
          attribution: area.attribution,
        });
      if (!map.getLayer(id)) {
        map.addLayer(
          {
            id,
            type: "color-relief",
            source: id,
            minzoom: Math.max(FOIL_MIN_ZOOM, area.minzoom - 0.5),
            paint: {
              "color-relief-color": area.color,
              // Up from nothing, as the coast's glow fades out (chartStyle.ts).
              "color-relief-opacity": [
                "interpolate",
                ["linear"],
                ["zoom"],
                FOIL_MIN_ZOOM,
                0,
                FOIL_FULL_ZOOM,
                1,
              ],
              // No fade: the ramp is not transitioned anyway, but any paint
              // change starts the style's 300 ms transition on the opacity,
              // and the whole map is drawn every frame until it ends. A new
              // hour drew 17 frames for one change (scripts/perf).
              "color-relief-opacity-transition": { duration: 0, delay: 0 },
              // Heights interpolated between pixels, so the edges and the
              // waterline are smooth. The build keeps reserved values from
              // meeting where that would sweep through the ramp: land beside
              // water is padded to just over the dry ceiling, and OSM's
              // coastline decides which is which (scripts/foildepth).
              resampling: "linear",
            },
          },
          map.getLayer("rivers") ? "rivers" : undefined,
        );
        // Each hour's ramp is two new textures: the old pair is deleted.
        releaseReplacedColorRamps(map.getLayer(id));
      } else
        // foilRamp's own stops: valid by construction, so not validated
        // again for every area at every hour.
        map.setPaintProperty(id, "color-relief-color", area.color, {
          validate: false,
        });
      map.setLayoutProperty(id, "visibility", "visible");
    }
    for (const id of map.getLayersOrder())
      if (id.startsWith("foil-") && !shown.has(id))
        map.setLayoutProperty(id, "visibility", "none");
  }, [ready, foil]);

  // Currents: one GeoJSON source and one symbol layer (currentsLayer.ts),
  // whose code is fetched the first time the layer is turned on.
  const currentsLayer = useRef<typeof import("./currentsLayer") | null>(null);
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    if (!currents) {
      currentsLayer.current?.hideCurrents(map);
      return;
    }
    let live = true;
    import("./currentsLayer").then((layer) => {
      currentsLayer.current = layer;
      if (live && mapRef.current === map)
        layer.drawCurrents(map, [...currents]);
    });
    return () => {
      live = false;
    };
  }, [ready, currents]);

  // The sky and its rain: one image source and one raster layer under the
  // chart's ink (skyLayer.ts), whose code is fetched the first time there is
  // a sky to draw.
  const skyLayer = useRef<typeof import("./skyLayer") | null>(null);
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    if (!rain) {
      skyLayer.current?.hideSky(map);
      return;
    }
    let live = true;
    import("./skyLayer").then((layer) => {
      skyLayer.current = layer;
      if (live && mapRef.current === map) layer.drawSky(map, rain);
    });
    return () => {
      live = false;
    };
  }, [ready, rain]);

  // The waves: map tiles under the ink (waveLayer.ts), drawn
  // afresh when the theme changes, as its colours do.
  const waveLayer = useRef<typeof import("./waveLayer") | null>(null);
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    if (!waves) {
      waveLayer.current?.hideWaves(map);
      return;
    }
    let live = true;
    const draw = () => {
      if (live && mapRef.current === map)
        waveLayer.current?.drawWaves(map, waves);
    };
    import("./waveLayer").then((layer) => {
      waveLayer.current = layer;
      draw();
    });
    window.addEventListener(THEME_EVENT, draw);
    return () => {
      live = false;
      window.removeEventListener(THEME_EVENT, draw);
    };
  }, [ready, waves]);

  // The satellite image: one raster source and layer per area and tide, made
  // the first time it is wanted and kept, hidden when another tide is chosen
  // or its area leaves the view. Over the land and the sea's fills and the
  // depth tints, which it covers, and under the relief, the contours, the
  // foilable depth, the rivers, the coast's ink and every name, so the
  // chart's lines still read over it. Read by range only: an archive is a
  // quarter of a gigabyte, and a host that answered with all of it would be
  // refused rather than downloaded (archives.ts).
  //
  // A layer newly shown is drawn see-through until its tiles for the view
  // are in, and only then fades in, whole, over what was there; the image it
  // replaces (the other tide's) stays under it until then. Drawn as its tiles
  // came, the new tide would cover the view a rectangle at a time, with the
  // bare chart between (#39).
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    const shown = new Set<string>();
    const waiting: string[] = [];
    for (const area of satellite?.layers ?? []) {
      const id = `satellite-${area.id}-${satellite!.option}`;
      shown.add(id);
      if (!map.getSource(id))
        map.addSource(id, {
          type: "raster",
          url: archiveUrl(area.url, { rangesOnly: true }),
          tileSize: area.tileSize,
          bounds: area.bounds,
          minzoom: area.minzoom,
          maxzoom: area.maxzoom,
          attribution: area.attribution,
        });
      const hidden =
        !map.getLayer(id) || map.getLayoutProperty(id, "visibility") === "none";
      if (!map.getLayer(id))
        map.addLayer(
          {
            id,
            type: "raster",
            source: id,
            // MapLibre rounds a raster's zoom: half a zoom under the archive's
            // first is where its tiles start.
            minzoom: Math.max(0, area.minzoom - 0.5),
            paint: { "raster-opacity": 0, "raster-fade-duration": 150 },
          },
          map.getLayer("relief") ? "relief" : undefined,
        );
      if (hidden) {
        map.setPaintProperty(id, "raster-opacity-transition", {
          duration: 0,
          delay: 0,
        });
        map.setPaintProperty(id, "raster-opacity", 0);
        map.setLayoutProperty(id, "visibility", "visible");
      }
      if (map.getPaintProperty(id, "raster-opacity") === 0) waiting.push(id);
    }
    const leaving = () =>
      map
        .getLayersOrder()
        .filter(
          (id) =>
            id.startsWith("satellite-") &&
            !shown.has(id) &&
            map.getLayoutProperty(id, "visibility") !== "none",
        );
    const hideLeaving = () => {
      for (const id of leaving())
        map.setLayoutProperty(id, "visibility", "none");
    };
    map.getContainer().dataset.satellite = satellite?.option ?? "off";
    const loading = (on: boolean) => {
      map.getContainer().dataset.satelliteLoading = String(on);
      latest.current.onSatelliteLoading?.(on);
    };
    if (!waiting.length) {
      hideLeaving();
      loading(false);
      return;
    }
    loading(true);
    let fading: ReturnType<typeof setTimeout> | undefined;
    const reveal = () => {
      map.off("sourcedata", check);
      clearTimeout(cap);
      const duration = latest.current.reducedMotion ? 0 : SATELLITE_FADE_MS;
      for (const id of waiting) {
        map.setPaintProperty(id, "raster-opacity-transition", {
          duration,
          delay: 0,
        });
        map.setPaintProperty(id, "raster-opacity", SATELLITE_OPACITY);
      }
      loading(false);
      fading = setTimeout(hideLeaving, duration);
    };
    const check = () => {
      if (waiting.every((id) => map.isSourceLoaded(id))) reveal();
    };
    // A host that never answers keeps nothing back for long.
    const cap = setTimeout(reveal, SATELLITE_WAIT_MS);
    map.on("sourcedata", check);
    check();
    return () => {
      map.off("sourcedata", check);
      clearTimeout(cap);
      clearTimeout(fading);
    };
  }, [ready, satellite]);

  // The lights: made once per set of places, then written to in place.
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map || !spots.length) return;
    lightsRef.current = createLights(
      map,
      spots,
      (spot, bead) => latest.current.onSelect(spot, bead),
      (spot) => latest.current.onHoverSpot?.(spot),
      (ids) => latest.current.onBestPills?.(ids),
    );
    lightsRef.current.light(lit.current);
    lightsRef.current.foot(latest.current.bottomInset);
    lightsRef.current.mode(latest.current.pills);
    return () => {
      lightsRef.current?.destroy();
      lightsRef.current = null;
    };
  }, [ready, spots]);
  useEffect(() => {
    lightsRef.current?.update(
      lights,
      selectedId,
      named,
      props.lightLabel,
      units,
    );
  }, [ready, spots, lights, selectedId, named, units, props.lightLabel]);

  // No pill stands in the dock's room at the map's foot.
  useEffect(() => {
    lightsRef.current?.foot(bottomInset);
  }, [ready, spots, bottomInset]);
  const pills = props.pills;
  const pillsKey = JSON.stringify(pills);
  useEffect(() => {
    lightsRef.current?.mode(pills);
  }, [ready, spots, pillsKey]);

  // The plain map's pills, from the map box's class (src/map.css).
  const plain = !!props.plain;

  // What else is at the spots (./mapItems.ts), behind their pills: the code
  // that draws it comes with the first thing to draw.
  const [stacked, setStacked] = useState(() => mapItems().length > 0);
  useEffect(
    () => onMapItems(() => setStacked((was) => was || mapItems().length > 0)),
    [],
  );
  const stacksRef = useRef<SpotStacks | null>(null);
  const stackView = useRef<StackView | null>(null);
  stackView.current = { lights, units, foot: bottomInset };
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map || !stacked || !spots.length) return;
    let gone = false;
    void import("./spotStacks").then(({ createSpotStacks }) => {
      if (gone) return;
      stacksRef.current = createSpotStacks(map, spots, (spot) =>
        latest.current.onSelect(spot, false),
      );
      stacksRef.current.update(stackView.current!);
    });
    return () => {
      gone = true;
      stacksRef.current?.destroy();
      stacksRef.current = null;
    };
  }, [ready, stacked, spots]);
  useEffect(() => {
    stacksRef.current?.update(stackView.current!);
  }, [lights, units, bottomInset]);

  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    map.getContainer().classList.toggle("is-plain", plain);
    // Beside the list only the cities are named, and no spot is: its card
    // says its name.
    if (map.getLayer("places"))
      map.setFilter(
        "places",
        plain ? ["==", ["get", "class"], "city"] : PLACE_CLASSES,
      );
  }, [ready, plain]);

  // The Measured wind layer: made the first time it has readings, then written
  // to in place.
  const readingsRef = useRef<ReadingPills | null>(null);
  const readings = props.readings ?? null;
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    if (!readings) {
      readingsRef.current?.update(null, Date.now(), units);
      return;
    }
    readingsRef.current ??= createReadingPills(map);
    readingsRef.current.update(readings.stations, readings.now, units);
  }, [ready, readings, units]);
  useEffect(() => {
    if (selectedId) readingsRef.current?.letGo();
  }, [selectedId]);
  useEffect(
    () => () => {
      readingsRef.current?.destroy();
      readingsRef.current = null;
    },
    [ready],
  );

  // The rider, where the browser has said they are: a blue dot, as maps
  // draw "you are here", with a slow ring round it.
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map || !you) return;
    const el = document.createElement("div");
    el.className = "map-you";
    el.setAttribute("role", "img");
    el.setAttribute("aria-label", "You are here");
    el.title = "You are here";
    const marker = new maplibregl.Marker({ element: el })
      .setLngLat([you.lon, you.lat])
      .addTo(map);
    return () => {
      marker.remove();
    };
  }, [ready, you?.lon, you?.lat]);

  const pickWind = useRef<HTMLElement | null>(null);
  // The point tapped on the open map, marked where it was, with its name
  // beside it as a chosen light's is: pressed, the point's own page.
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map || !picked) return;
    const el = document.createElement("div");
    el.className = "pick-mark";
    el.setAttribute("aria-hidden", "true");
    const name = document.createElement("span");
    name.className = "pick-lab";
    name.textContent = picked.name;
    name.addEventListener("click", (event) => {
      event.stopPropagation();
      latest.current.onOpenPage?.({ lon: picked.lon, lat: picked.lat });
    });
    const wind = document.createElement("span");
    wind.className = "pick-wind";
    wind.textContent = picked.wind ?? "";
    pickWind.current = wind;
    name.append(wind);
    el.append(name);
    const marker = new maplibregl.Marker({ element: el, anchor: "center" })
      .setLngLat([picked.lon, picked.lat])
      .addTo(map);
    return () => {
      marker.remove();
    };
  }, [ready, picked?.lon, picked?.lat, picked?.name]);
  // The wind there follows the hour, its mark left where it is.
  useEffect(() => {
    if (pickWind.current) pickWind.current.textContent = picked?.wind ?? "";
  }, [picked?.wind]);

  return (
    <>
      <div
        ref={container}
        className="map-canvas"
        role="region"
        aria-label="Chart of Ireland's coast with the wing foil forecast"
      />
      {!ready && !error && (
        <div className="map-loading" role="status">
          Loading the map…
        </div>
      )}
      {error && (
        <div className="map-error">
          <Notice
            level="warn"
            alert
            title="We couldn&rsquo;t load the map"
            action={
              <Button size="sm" onClick={() => location.reload()}>
                Try again
              </Button>
            }
          >
            {error}
          </Notice>
        </div>
      )}
      {ready && bare && (
        <div
          className="map-bare"
          style={{ "--map-foot": `${bottomInset}px` } as CSSProperties}
        >
          <Notice
            level="warn"
            title="The background map isn&rsquo;t loading"
            action={
              <Button size="sm" onClick={() => location.reload()}>
                Try again
              </Button>
            }
          />
        </div>
      )}
    </>
  );
}
