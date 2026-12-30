// The map's own stylesheets, in its chunk: src/main.tsx lazy-loads this file,
// and the other sections never ask for MapLibre's CSS or the chart's.
import "maplibre-gl/dist/maplibre-gl.css";
import "./map.css";
import "./scrub.css";
import {
  lazy,
  memo,
  startTransition,
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { ChevronDown, LocateFixed, X } from "lucide-react";
import { Button, buttonStyles } from "../ui/Button";
import { Link } from "../ui/Link";
import { Empty } from "../ui/Empty";
import { Select } from "../ui/Select";
import { SpotSearch } from "../ui/SpotSearch";
import { StarGlyphs } from "../ui/StarGlyphs";
import { TopBar } from "../ui/TopBar";
import { Wordmark } from "../ui/Wordmark";
import type {
  ChartLayers,
  FoilView,
  MapControls as Controls,
} from "../force5/src/WindMap";
import {
  parseSatelliteOption,
  SATELLITE_ATTRIBUTION,
  type SatelliteOption,
} from "../force5/src/satellite";
import { useSatellite } from "./useSatellite";
import {
  areaAt,
  areasAt,
  areasInView,
  FOIL_FULL_ZOOM,
  FOIL_MIN_ZOOM,
  FOIL_ZOOM_LEGEND,
  foilColours,
  foilRamp,
  foilReadout,
  nearestArea,
  waterLevelAt,
  type FoilArea,
  type FoilPoint,
} from "../force5/src/foilDepth";
import { elevationAt } from "../force5/src/foilProbe";
import { useFadeOut } from "../ui/Backdrop";
import type { InfoSection } from "./mapInfoContext";
import { foilArchiveUrl, useFoilDepth } from "./useFoilDepth";
import { useCurrents } from "./useCurrents";
import { useRain } from "./useRain";
import { useWaves, useWavesPublished } from "./useWaves";
import type { WaveFrameModel } from "../force5/src/waveFrames";
import type { LightState, PillMode } from "../force5/src/lights";
import { PHONE_GAP } from "../force5/src/pillBest";
import {
  pillContent,
  pillFigure,
  type PillReading,
} from "../force5/src/pillContent";
import {
  NO_READINGS as NOTHING_READ,
  useReadings,
  type Readings,
} from "./finder/useReadings";
import { speedWords } from "../force5/src/units";
import { rideWedge } from "../force5/src/rideWedge";
import { parseWindLayers, type WindLayers } from "../force5/src/windLayer";
import { isFocusStyle, loupeRose, type FocusStyle } from "../force5/src/focus";
import ScrubBar from "./ScrubBar";
import { LAYER_DEFAULTS, layerSwitches } from "./layerGroups";
import LayersSheet from "./LayersSheet";
import { LayersGlyph } from "./chartGlyphs";
import MapScales from "./MapScales";
import {
  CHART_FIELD_KEY,
  DEFAULT_CHART_FIELD,
  DEFAULT_FIELD,
  FIELD_KEY,
  OLD_FIELD_KEY,
  offeredFields,
  parseChartField,
  parseMapField,
  shownField,
  windWith,
  type MapField,
} from "../force5/src/mapField";
import { tourOffered, tourSeen } from "./tourOffer";
import { SiteMenu } from "../force5/src/SiteMenu";
import {
  CHART_HREF,
  FINDER_HREF,
  MAP_ASKS,
  OLD_SETTINGS_PARAMS,
  PHONE_WIDTH,
  asksSettings,
  isChartAddress,
  opensFullChart,
  mapAsk,
  mapSpotHref,
  type MapAsk,
  pointHref,
  spotHref,
  tidySearch,
} from "../force5/src/siteNav";
import { MAP_ASK_EVENT } from "./PagesOverMap";
import { saveChartCentre } from "./lastView";
import { InfoPop } from "./InfoPop";
import MapDock from "./MapDock";
import DayScrub from "./DayScrub";
import { scrubHours } from "./dayScrub";
import { DaySteps } from "./finder/DaySteps";
import { IRELAND } from "../force5/src/chartStyle";
import { areaWind } from "./stripWind";
import { hourWords } from "./stripHours";
import useRunRefresh, {
  loadNewerRun,
  RunRecovery,
  type RunSwap,
} from "./useRunRefresh";
import { useModelAvailability } from "./useBlend";
import { useRatings } from "./useRatings";
import { ALL_SQUARES, useSpotSquaresState } from "./useSpotSquares";
import { blendColumnModels, trustedSpotBlend } from "./spotBlend";
import { useBlendSquares, useSpotBlend } from "./useSpotBlend";
import { useViewBounds } from "./useViewBounds";
import { squaresToRead, type ViewBounds } from "../force5/src/squares";
import { usePointSeries } from "./usePointSeries";
import {
  handedPointHours,
  hourWind,
  offshoreMark,
  type PlaceHour,
  type RatedPlace,
} from "./ratings";
import {
  clock,
  dayShort,
  nearestColumn,
  openingColumn,
  stripColumns,
  irishDate,
} from "./strip";
import EventsMenu, { EVENTS_MENU } from "./EventsMenu";
import type { MapEvent } from "../events/shared/types";
import { changeMapEvents, mapEventsState, onMapEvents } from "./mapEvents";
import {
  IRELAND_CENTRE,
  bestStars,
  cardDates,
  nearSpots,
  nearestSpots,
} from "./finder/finder";
import { ridingLocations } from "./locations";
import { openingSpot, spotAddress } from "./openingSpot";
import {
  clipTo,
  fitPaddingOver,
  inView,
  panelRect,
  spotsBounds,
  type Rect,
} from "./chartPanel";
import { openingMapModel, takeEarly } from "../force5/src/boot";
import {
  CHART_MODELS,
  CHART_MODEL_NAMES,
  isChartModel,
  type ChartModel,
  type ChartWaveModel,
} from "../force5/src/chartModel";
import {
  loadManifest,
  MANIFEST_REVALIDATE_MS,
  ManifestUnavailableError,
  waveModels,
} from "../force5/src/manifests";
import { WAVE_SOURCE_PREFERENCE } from "../force5/src/waves";
import { runLabel } from "../force5/src/revalidate";
import {
  BLEND_MODEL,
  choiceName,
  chosenModel,
  leadText,
  mapModelOf,
  starsFromAt,
} from "../force5/src/lead";
import {
  loadModel,
  MAP_MODEL_IDS,
  MODELS,
  type ModelId,
} from "../force5/src/models";
// The map's information: a chunk of its own, fetched when it first opens.
const MapInfo = lazy(() => import("./MapInfo"));
// Gust is a launcher in the corner until he is asked: his code comes once
// the chart is up, not before it.
const Companion = lazy(() =>
  import("../companion/web/Companion").then((m) => ({ default: m.Companion })),
);
// The account's copy of the rider, on a device that has signed in before.
const AccountRider = lazy(() => import("../shared/web/AccountRider"));
// The spot finder, the home page, drawn from the chart's own rated hours, in
// a chunk of its own.
// Drawn again only when what it is given changes: not with every move of the
// chart beside it, nor every frame it loads.
const SpotFinder = lazy(() =>
  import("./finder/SpotFinder").then((m) => ({ default: memo(m.default) })),
);
// What riders put on the map, where the build has any of it switched on.
const MapEvents = lazy(() => import("./MapEvents"));
// The sessions riders have shared, where the build has them switched on.
const SharedSessions = lazy(() => import("./SharedSessions"));
// A phone's card for the spot tapped, the finder's own.
const SpotPeek = lazy(() => import("./SpotPeek"));
// The chart itself, and MapLibre with it: a chunk of its own, so the list
// on the home page is drawn before the map is downloaded and read. An
// address that opens on the full chart asks for it at once.
const loadWindMap = () => import("../force5/src/WindMap");

/** A spot's address on the full chart, `/?spot=keel`. */
const spotOnChart = (url: { pathname: string; search: string }) =>
  url.pathname === "/" && new URLSearchParams(url.search).has("spot");
const WindMap = lazy(loadWindMap);
if (isChartAddress(window.location)) void loadWindMap();
// Settings and the tour, each only when asked for; the tour's offer only on
// a first visit (src/tourOffer.ts).
const Settings = lazy(() => import("./Settings"));
const Tour = lazy(() => import("./Tour"));
const TourPrompt = lazy(() => import("./TourPrompt"));
import type { MapAction } from "../companion/shared/protocol";
import { parseRider, withRiderModel } from "../force5/src/prefs";
import type { Rider } from "../force5/src/stars";
import {
  announcePrefs,
  onPrefsChange,
  signedInHint,
} from "../shared/web/riderSync";
import {
  dockColumns,
  frameForTime,
  handoverModel,
  handoverStart,
  mapReach,
  pointHandovers,
  type ColumnModel,
} from "../force5/src/timeline";
import { tideAt } from "../force5/src/tides";
import { FEATURES } from "../shared/web/features";
import { closeSpots, findSpots } from "../shared/web/spotSearch";
import { useWarnings } from "./useWarnings";
import { useWaterQuality } from "./useWaterQuality";
import { useWindObs } from "../shared/web/useWindObs";
import { favourites } from "../shared/web/favourites";
import {
  compass,
  freshness,
  nearestFrame,
  timeLabel,
  type Frame,
  type Manifest,
  type Spot,
} from "../force5/src/weather";
import { loadFrame } from "../force5/src/tiledField";
import {
  defaultPrefs,
  loadPrefs,
  savePrefs,
  type Prefs,
} from "../force5/src/prefs";

/** The wind's two layers, the coloured wind and the particles, as JSON. */
const WIND_KEY = "wingfoil.map.wind.v2";
/**
 * The wind's one style of three, as the chart kept it until 2026-10-25: read
 * once into the two layers (windLayer.ts `parseWindLayers`) while there is
 * nothing under the new key, and left where it is.
 */
const OLD_WIND_KEY = "wingfoil.map.wind.v1";
const LAYERS_KEY = "wingfoil.map.layers.v1";
const FOCUS_KEY = "wingfoil.map.focus.v1";
/** The focus is on the point tapped on the map, not a riding place. */
const AT_POINT = "@point";
/**
 * What is open over the chart and shuts on a press away from it: the
 * search with its results, and the site menu, the Layers, Settings or the
 * map's information in their dialog.
 */
const OVER_THE_CHART = "[data-spot-search-results], dialog[open]";

/** Where the map was tapped, as the map hands it over. */
interface TappedAt {
  lon: number;
  lat: number;
  place: string | null;
  lake: boolean;
}
/** The state of a history entry of the map's own: a tapped point's. */
interface MapEntry {
  mapPoint?: TappedAt;
}
/** A point tapped on the map, as its mark names it. */
interface Picked {
  lon: number;
  lat: number;
  name: string;
  coords: string;
  /** On a lake in the basemap: water the sea does not reach, so no tide. */
  lake: boolean;
}
const degrees = (lat: number, lon: number) =>
  `${Math.abs(lat).toFixed(2)}° ${lat < 0 ? "S" : "N"}, ${Math.abs(lon).toFixed(2)}° ${lon < 0 ? "W" : "E"}`;
const PHONE = PHONE_WIDTH;
/** Beside the list no spot's name stands on the map: its card says it. */
const NO_NAMES: ReadonlySet<string> = new Set();
/** No readings yet for the places listed. */
const NO_READINGS: ReadonlyMap<string, Readings> = new Map();

/** A place's reading at a column, for its pill: its rated hour and what the finder read. */
function pillReading(
  hour: PlaceHour | undefined,
  read: Readings | undefined,
  at: number,
  facing: number | null = null,
): PillReading {
  return {
    from: hour?.from ?? null,
    windKn: hour?.windKn ?? null,
    gustKn: hour?.gustKn ?? null,
    dark: !!hour && !hour.daylight,
    sky: read?.sky[at]?.icon ?? null,
    air: read?.air[at] ?? null,
    rain: read?.rain[at] ?? null,
    sea: read?.sea[at] ?? null,
    inland: !!read?.inland,
    facing,
  };
}
/**
 * What the full chart opens on, west-south, east-north: all of Ireland
 * (force5/src/chartStyle.ts `IRELAND`) and a couple of degrees of the
 * Atlantic to its west, so the weather on its way in is in view.
 */
const CHART_OPENING: [[number, number], [number, number]] = [
  [-13, 51.1],
  [-5.42, 55.42],
];
/** Room for the chart beside the spot finder's list, as the home page has it. */
const SPLIT = "(min-width: 1100px)";
/** How long the chart takes to open out from beside the list, or back. */
const OPEN_MS = 420;

const store = {
  get(key: string): string | null {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set(key: string, value: string) {
    try {
      localStorage.setItem(key, value);
    } catch {
      // Best effort: the choice still holds for this page.
    }
  },
};

/** The chart's switches and, in the same store, the satellite's choice. */
type MapLayers = ChartLayers & {
  satellite: SatelliteOption;
  sessions: boolean;
};

/** The chart's defaults (src/layerGroups.tsx). */
const DEFAULT_LAYERS: MapLayers = {
  ...LAYER_DEFAULTS.layers,
  satellite: LAYER_DEFAULTS.satellite,
  sessions: LAYER_DEFAULTS.sessions,
};

/**
 * Runs `then` once the next frame is painted: a frame's own callbacks run
 * before its paint, and a task queued from one runs after it.
 */
const afterPaint = (then: () => void) =>
  requestAnimationFrame(() => window.setTimeout(then));

/**
 * The first stop for the keys on the list and the chart, out of sight until
 * it has the focus: past the menu and the chart's lights to what the page is
 * for (#222). On the full chart, its time, which the arrows then step.
 */
const SKIP = {
  list: { label: "Skip to the spots", to: "[data-finder-list]" },
  chart: { label: "Skip to the time", to: ".scrub .sb-time" },
};

function useMedia(query: string) {
  const [match, setMatch] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const media = window.matchMedia(query);
    const change = () => setMatch(media.matches);
    media.addEventListener("change", change);
    return () => media.removeEventListener("change", change);
  }, [query]);
  return match;
}

/**
 * Follows a value at most every `ms` while it keeps changing, then settles on
 * it. What follows is never urgent: a key's hour commits at once and runs its
 * effects there and then, and the value set straight after it, urgent too,
 * was one more render queued behind each key. Keys coming faster than the
 * page could draw them never let that queue empty, and React stopped the page
 * with "Maximum update depth exceeded".
 */
function useThrottled<T>(value: T, ms: number): T {
  const [out, setOut] = useState(value);
  const last = useRef(0);
  useEffect(() => {
    const wait = last.current + ms - performance.now();
    if (wait <= 0) {
      last.current = performance.now();
      startTransition(() => setOut(value));
      return;
    }
    const timer = window.setTimeout(() => {
      last.current = performance.now();
      setOut(value);
    }, wait);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return out;
}

/** The spot finder, the home page, or the full chart opened over it. */
type Page = "finder" | "chart";

/** The state of a history entry: how many steps on from the list it is. */
interface ListEntry {
  fromList?: number;
}

export default function App() {
  /**
   * The spot finder, the home page, with the chart beside it on a wide
   * screen; or the full chart, the same chart opened out over the whole
   * screen (`/?map`, or a spot's `/?spot=keel`). One app, one set of data,
   * and one map, which is never taken down once it is made: the panel
   * beside the list and the full chart are the same map in a bigger box.
   */
  // On a phone the finder's own Map and List are the way in, and the full
  // chart is the menu's Chart alone: a link to a spot on the chart opens the
  // spot's own page there instead (the owner's ruling of 2026-11-10).
  const phone = useMedia(PHONE);
  const [page, setPage] = useState<Page>(() =>
    opensFullChart(window.location, phone) ? "chart" : "finder",
  );
  const pageRef = useRef(page);
  pageRef.current = page;
  useEffect(() => {
    if (!phone || !spotOnChart(window.location)) return;
    const query = new URLSearchParams(window.location.search);
    window.location.replace(
      spotHref(query.get("spot")!, query.get("at") ?? undefined),
    );
    // Only as the page opens: a spot chosen on the chart itself stays there.
  }, []);
  /** Room for the chart beside the list. */
  const split = useMedia(SPLIT);
  const splitRef = useRef(split);
  splitRef.current = split;
  /**
   * Under that width the finder is the map or the list, a switch between
   * them over the dock: the map first, every time the page opens.
   */
  const [narrowList, setNarrowList] = useState(false);
  /**
   * The spot tapped on the phone's map: its pill light, its peek open above
   * the dock; a second tap opens the spot. Also the spot found by a search
   * on the finder, whose pill is light and whose card is outlined.
   */
  const [peekId, setPeekId] = useState<string | null>(null);
  /** The finder's day, stepped from the phone's dock as well as the list's head. */
  const [finderDay, setFinderDay] = useState<string | null>(null);
  const [finderDates, setFinderDates] = useState<{
    dates: readonly string[];
    day: string;
  } | null>(null);
  /**
   * Whether the map is made. Beside the list, once the list is drawn and the
   * page has a moment; under that width, the first time the chart is opened.
   * Once made it is kept.
   */
  const [mapWanted, setMapWanted] = useState(page === "chart");
  const [finderDrawn, setFinderDrawn] = useState(false);
  /** The map is made, and knows what it shows (force5/src/WindMap.tsx). */
  const [mapMade, setMapMade] = useState(false);
  useEffect(() => {
    if (mapWanted) return;
    if (page === "chart") return setMapWanted(true);
    if (!finderDrawn) return;
    const idle =
      window.requestIdleCallback ??
      ((f: () => void) => window.setTimeout(f, 300));
    const cancel = window.cancelIdleCallback ?? window.clearTimeout;
    const handle = idle(() => setMapWanted(true), { timeout: 1500 });
    return () => cancel(handle);
  }, [mapWanted, page, finderDrawn]);
  /** The places the spot finder lists, which it needs rated first. */
  const [finderWant, setFinderWant] = useState<readonly string[]>([]);
  /**
   * Which list it is (Favourites, Near you), for the chart beside it to fit;
   * none until the list is known.
   */
  const [finderScope, setFinderScope] = useState<string>("");
  const finderScopeRef = useRef(finderScope);
  finderScopeRef.current = finderScope;
  /** The chart beside the list has been fitted, so Nearby may follow its view. */
  const [listFollows, setListFollows] = useState(false);
  /** The time the cards show, which the lights beside them show too. */
  const [finderShown, setFinderShown] = useState<number | null>(null);
  /**
   * The hour picked on the cards' bars, or null for the hour the day stands
   * at: one time for the page, kept here so all that picks an hour shares it.
   */
  const [finderPicked, setFinderPicked] = useState<number | null>(null);
  /** Presses of the locate button on the map beside the list. */
  const [locatePresses, setLocatePresses] = useState(0);
  /** The press whose answer, the nearest spot, the rider has closed. */
  const [nearClosed, setNearClosed] = useState(0);
  /** Where the rider is, once their browser has said: the blue dot. */
  const [riderAt, setRiderAt] = useState<{ lat: number; lon: number } | null>(
    null,
  );
  const [prefs, setPrefs] = useState<Prefs>(defaultPrefs);
  useEffect(() => setPrefs(loadPrefs()), []);
  // A rating adopted from the account, or changed in another tab.
  useEffect(() => onPrefsChange(() => setPrefs(loadPrefs())), []);
  const changePrefs = (next: Prefs) => {
    setPrefs(next);
    savePrefs(next);
  };
  const [syncAccount] = useState(
    () => signedInHint() || Boolean(import.meta.env.VITE_MARKET_DEV_USER),
  );
  const rider = prefs.rider;
  // The one model the rider picked: the stars rate it, ECMWF past the end of
  // its run (force5/src/lead.ts), and the Spot finder's map draws it. A rider
  // on the blend has that map draw the default model, which has frames.
  const riderModel = mapModelOf(rider.starsFrom) as ModelId;
  // The full chart draws its own model, ECMWF unless the rider picked another
  // in its Layers sheet (force5/src/chartModel.ts): it is opened to see the
  // weather coming in off the Atlantic. It moves no star.
  const mapModel: ModelId = page === "chart" ? prefs.chartModel : riderModel;
  const [manifest, setManifest] = useState<Manifest | null>(null);
  const [spots, setSpots] = useState<Spot[]>([]);
  const [frame, setFrame] = useState<Frame | null>(null);
  // The reader's place in the forecast is a valid time, never an index.
  const [selectedTime, setSelectedTime] = useState<string | null>(null);
  const chosenTime = useRef(false);
  const [point, setPoint] = useState<Spot | null>(null);
  /**
   * Whether the opening spot has been worked out (it waits for the places):
   * until then the scrub bar is not drawn, so a linked spot never comes in over a
   * moment of "no spot".
   */
  const [opened, setOpened] = useState(false);
  const [failed, setFailed] = useState(false);
  const [frameError, setFrameError] = useState("");
  const [retry, setRetry] = useState(0);
  const [reducedMotion, setReducedMotion] = useState(
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  const [focusId, setFocusId] = useState<string | null>(null);
  const [picked, setPicked] = useState<Picked | null>(null);
  /**
   * Whether the chart's Layers sheet (src/LayersSheet.tsx) is open; it is
   * kept drawn while it fades out.
   */
  const [layersOpen, setLayersOpen] = useState(false);
  const layersShown = useFadeOut(layersOpen);
  /** The information dialog's part to open at, or null while it is shut. */
  const [info, setInfo] = useState<InfoSection | null>(null);
  /** The part it is drawn at: kept while it fades out, once shut. */
  const infoShown = useFadeOut(info);
  /** Settings, the tour, or the first visit's offer of it, over the chart. */
  const [guide, setGuide] = useState<"offer" | "tour" | "settings" | null>(
    () =>
      asksSettings(location) ? "settings" : tourOffered() ? "offer" : null,
  );
  /** Settings is kept while it fades out, once shut. */
  const settingsShown = useFadeOut(guide === "settings");
  const [savedWind, setWind] = useState<WindLayers>(() =>
    parseWindLayers(store.get(WIND_KEY), store.get(OLD_WIND_KEY)),
  );
  // The map's one field, the dock's chips' (force5/src/mapField.ts): a rider
  // who left the shallows glowing before Tide had a chip is on Tide, one who
  // had Coloured wind on starts on Wind, everyone else on Tide.
  const [field, setField] = useState<MapField>(() =>
    parseMapField(
      store.get(FIELD_KEY),
      store.get(OLD_FIELD_KEY),
      parseWindLayers(store.get(WIND_KEY), store.get(OLD_WIND_KEY)),
    ),
  );
  // Waves is offered once either wave model's pointer lists frames for the
  // map, asked once the page is idle (src/useWaves.ts).
  const ecmwfWaves = useWavesPublished("ecmwf-wave");
  const swanWaves = useWavesPublished("mi-swan");
  const wavesPublished = ecmwfWaves || swanWaves;
  // Which wave model the Waves field draws. The finder's map is zoomed in on
  // the rider's own coast, where Irish Shelf SWAN's 2.8 km grid reaches into
  // the bays; the full chart draws the one picked in its Layers, ECMWF's
  // Atlantic by default. Either stands in for the other while it publishes no
  // frames (ECMWF Wave's appear only once its importer has run with them).
  const wavesWanted: WaveFrameModel =
    page === "chart" ? prefs.chartWaveModel : "mi-swan";
  const wavesHas = (model: WaveFrameModel) =>
    model === "ecmwf-wave" ? ecmwfWaves : swanWaves;
  const wavesOther: WaveFrameModel =
    wavesWanted === "ecmwf-wave" ? "mi-swan" : "ecmwf-wave";
  const waveModel =
    !wavesHas(wavesWanted) && wavesHas(wavesOther) ? wavesOther : wavesWanted;
  const offered = useMemo(
    () => offeredFields({ waves: wavesPublished }),
    [wavesPublished],
  );
  // The full chart's field, its own (force5/src/mapField.ts): Wind until the
  // rider picks another in its Layers.
  const [chartField, setChartField] = useState<MapField>(() =>
    parseChartField(store.get(CHART_FIELD_KEY)),
  );
  const fieldShown =
    page === "chart"
      ? shownField(chartField, offered, DEFAULT_CHART_FIELD)
      : shownField(field, offered, DEFAULT_FIELD);
  const chooseField = (next: MapField) => {
    if (page === "chart") {
      setChartField(next);
      store.set(CHART_FIELD_KEY, next);
      return;
    }
    setField(next);
    store.set(FIELD_KEY, next);
    // The wind's own store says the same, for anything that reads it.
    store.set(WIND_KEY, JSON.stringify(windWith(next, savedWind.particles)));
  };
  // The coloured wind is the Wind field; the particles are the rail's.
  const wind = useMemo(
    () => windWith(fieldShown, savedWind.particles),
    [fieldShown, savedWind.particles],
  );
  const [savedLayers, setLayers] = useState<MapLayers>(() => {
    try {
      // The LiDAR layer was taken off on 2026-10-24, and the depths' three
      // switches became one, off by default, on 2026-11-03: a rider's stored
      // choice of any of them is dropped, and goes from the store with their
      // next change, so every rider starts with the depths off.
      const {
        lidar: _lidar,
        tints: _tints,
        soundings: _soundings,
        relief: _relief,
        ...saved
      } = JSON.parse(store.get(LAYERS_KEY) ?? "{}");
      return {
        ...DEFAULT_LAYERS,
        ...saved,
        // The names are always drawn since the rail lost their switch
        // (src/layerGroups.tsx): names a rider once hid come back.
        names: true,
        satellite: parseSatelliteOption(saved.satellite),
      };
    } catch {
      return DEFAULT_LAYERS;
    }
  });
  // The tidal depth and the rain follow the field: the shallows glow under
  // Tide, and the rain is the Weather field until the sky is drawn.
  const layers = useMemo<MapLayers>(
    () => ({
      ...savedLayers,
      foil: fieldShown === "tide",
      rain: fieldShown === "weather",
    }),
    [savedLayers, fieldShown],
  );
  const saveWind = (next: WindLayers) => {
    setWind(next);
    store.set(WIND_KEY, JSON.stringify(next));
  };
  /** The mark round the chosen spot: the loupe, if the rider turned it on (a range ring kept from before 2026-11-08 is none). */
  const [focusStyle, setFocusStyle] = useState<FocusStyle>(() => {
    const saved = store.get(FOCUS_KEY);
    return isFocusStyle(saved) ? saved : LAYER_DEFAULTS.focusStyle;
  });
  const chooseFocusStyle = (style: FocusStyle) => {
    setFocusStyle(style);
    store.set(FOCUS_KEY, style);
  };
  // The rail's own: the field's two (the tidal depth, the rain) are not kept
  // here, and the coloured wind is kept as the field.
  const chooseLayers = ({ foil: _foil, rain: _rain, ...next }: MapLayers) => {
    setLayers({ ...savedLayers, ...next });
    store.set(LAYERS_KEY, JSON.stringify(next));
  };
  const chooseWind = (next: WindLayers) =>
    saveWind({ wash: field === "wind", particles: next.particles });
  const controls = useRef<Controls | null>(null);
  const [mapReady, setMapReady] = useState(false);
  const [scale, setScale] = useState("");
  // The foilable-depth area nearest the map's centre, for the foil key's tide
  // station. Kept as an id, so a pan that stays near one area renders nothing,
  // and only looked up once the layer has loaded its areas.
  const foilAreas = useRef<readonly FoilArea[] | null>(null);
  const [foilNearId, setFoilNearId] = useState<string | null>(null);
  // The chart's view after each move: which foil areas are drawn, and whose
  // tide curves are fetched (only theirs).
  const [chartView, setChartView] = useState<{
    west: number;
    south: number;
    east: number;
    north: number;
    zoom: number;
  } | null>(null);
  // Gust comes once the chart is drawn and the page has a moment to spare.
  const [gustDue, setGustDue] = useState(false);
  useEffect(() => {
    if (!mapReady || gustDue) return;
    const idle =
      window.requestIdleCallback ??
      ((f: () => void) => window.setTimeout(f, 1200));
    const cancel = window.cancelIdleCallback ?? window.clearTimeout;
    const handle = idle(() => setGustDue(true), { timeout: 3000 });
    return () => cancel(handle);
  }, [mapReady, gustDue]);
  // The list under the full chart: drawn at once on the home page, and on a
  // link to the chart once the chart is up and the page has a moment, so
  // its pictures and readings never hold the chart back. Kept once drawn.
  const finderSeen = useRef(false);
  if (page === "finder" || gustDue) finderSeen.current = true;

  const dock = useRef<HTMLDivElement>(null);
  const [dockHeight, setDockHeight] = useState(110);
  /**
   * The room the finder's map dock takes at the map's foot (src/MapDock.tsx);
   * none on the full chart, which has no dock.
   */
  const [dockRoom, setDockRoom] = useState(0);
  /**
   * The same, as the dock last said it, for a fit made in a callback: back
   * beside the list from the full chart (which has no dock), the render the
   * fit was made in still had none.
   */
  const dockRoomRef = useRef(dockRoom);
  const onDockRoom = useCallback((px: number) => {
    dockRoomRef.current = px;
    setDockRoom(px);
  }, []);
  /** The room a phone's card for a spot takes over the dock (src/SpotPeek.tsx). */
  const [peekRoom, setPeekRoom] = useState(0);
  const [clockNow, setClockNow] = useState(() => Date.now());
  const modelRequest = useRef<AbortController | null>(null);
  const [pendingModel, setPendingModel] = useState<ModelId | null>(null);
  const [modelError, setModelError] = useState("");
  const [modelNotice, setModelNotice] = useState("");
  const modelEpoch = useRef(0);
  useEffect(() => {
    if (!modelNotice) return;
    const timer = window.setTimeout(() => setModelNotice(""), 6000);
    return () => clearTimeout(timer);
  }, [modelNotice]);
  useEffect(() => () => modelRequest.current?.abort(), []);
  // A link to a spot that is not on the map (`/?spot=does-not-exist`): the
  // chart opens as it would with none, and says so until dismissed or a
  // spot is chosen, so the rider knows the link was wrong (#225).
  const [missingSpot, setMissingSpot] = useState<string | null>(null);
  useEffect(() => {
    if (point) setMissingSpot(null);
  }, [point]);

  /* ---- the rider's spots ---- */
  const fav = favourites();
  const favState = useSyncExternalStore(fav.subscribe, fav.get);
  const onMap = useSyncExternalStore(onMapEvents, mapEventsState);
  const starred = favState.starred;
  const frequent = useMemo(() => fav.frequent(6), [favState]);

  /* ---- the first load: the map model's manifest and the places ---- */
  useEffect(() => {
    const controller = new AbortController();
    const spotsUrl = `${import.meta.env.BASE_URL}spots.json`;
    Promise.all([
      // Through the manifest cache, which the availability sweep reads too: one
      // download and one parse of the map's model, not one each. The page's
      // own model, as its head asked for it (force5/src/boot.ts): the chart's
      // on the full chart, the rider's on the finder. Where it cannot be read,
      // the rider's, then HARMONIE; the map moves to the page's own once it
      // can (the effect after `chooseModel`).
      (async () => {
        const tries = [
          ...new Set([
            openingMapModel(pageRef.current === "chart"),
            openingMapModel(false),
            "harmonie",
          ]),
        ];
        for (const [at, id] of tries.entries()) {
          try {
            return await loadManifest(id, controller.signal);
          } catch (e) {
            if (at === tries.length - 1 || controller.signal.aborted) throw e;
          }
        }
        throw new Error("No forecast could be loaded.");
      })(),
      // Started by the page's head on a map URL (force5/src/boot.ts).
      (
        takeEarly(spotsUrl) ??
        fetch(spotsUrl, { signal: controller.signal, cache: "no-cache" })
      ).then(async (r) => {
        if (!r.ok) throw new Error("The spots could not be loaded.");
        return r.json();
      }),
    ])
      .then(([validated, s]) => {
        if (controller.signal.aborted) return;
        setManifest(validated);
        const places = ridingLocations(s) as Spot[];
        setSpots(places);
        // The opening time is the strip's (the layout effect below), worked out
        // before the first frame is asked for, so that frame is the one shown.
        // Only a run with no hour in the strip opens on the nearest frame.
        const now = Date.now();
        if (
          !stripColumns(
            dockColumns(
              [{ id: validated.model, manifest: validated, ensemble: false }],
              now,
            ),
            now,
          ).length
        )
          setSelectedTime(
            validated.frames[nearestFrame(validated.frames)].validTime,
          );
        // No default place, and no spot's week until a spot is chosen: only a link
        // opens on one, focused (src/openingSpot.ts). A remembered or starred
        // spot waits for the reader to tap it.
        const linked = openingSpot(location.search, places);
        setPoint(linked);
        const asked = new URLSearchParams(location.search).get("spot");
        if (asked && !linked) setMissingSpot(asked);
        setOpened(true);
        if (linked) setFocusId(linked.id);
      })
      .catch((e) => {
        if (controller.signal.aborted) return;
        // What went wrong is for whoever runs the site, in the console. A
        // rider is told what they can do about it (the state below).
        console.error(e);
        if (
          import.meta.env.MODE === "development" &&
          e instanceof ManifestUnavailableError
        )
          console.info("Fetch a run: npm run weather:refresh:harmonie");
        setFailed(true);
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const change = () => setReducedMotion(media.matches);
    media.addEventListener("change", change);
    const now = () => setClockNow(Date.now());
    const interval = window.setInterval(now, 60000);
    document.addEventListener("visibilitychange", now);
    window.addEventListener("focus", now);
    return () => {
      media.removeEventListener("change", change);
      clearInterval(interval);
      document.removeEventListener("visibilitychange", now);
      window.removeEventListener("focus", now);
    };
  }, []);

  useEffect(() => {
    if (!dock.current) return;
    const observer = new ResizeObserver(([entry]) =>
      setDockHeight(entry.target.getBoundingClientRect().height),
    );
    observer.observe(dock.current);
    return () => observer.disconnect();
  }, [failed, !!manifest]);

  /* ---- the published blend, and the models only when they are wanted ---- */
  const spotBlend = useSpotBlend(!!pendingModel);
  // The published blend rates HARMONIE, then ECMWF: a rider who picked
  // another model gets their hours worked out here, from the models. Which
  // models they put in the blend moves no star, so it never matters here.
  const pointer = trustedSpotBlend(
    spotBlend.blend,
    clockNow,
    starsFromAt(rider.starsFrom),
  );
  // The lights read the spot squares in view, once the camera settles, and
  // the open spot's and the reader's own wherever they are: never every place.
  const mapView = useViewBounds(mapReady ? controls.current?.map : null);
  // With no spot open, that is the squares in view and the reader's own, and
  // the places the spot finder lists.
  const finderIds = finderWant;
  const ownPlaces = useMemo(() => {
    const ids = new Set([
      ...(point ? [point.id] : []),
      ...starred,
      ...frequent.map((v) => v.id),
      ...finderIds,
    ]);
    return spots.filter((spot) => ids.has(spot.id));
  }, [spots, point?.id, starred, frequent, finderIds]);
  const blendSquares = useBlendSquares(
    pointer,
    useMemo(
      () =>
        pointer
          ? squaresToRead(mapView, pointer.spots.squares, ownPlaces)
          : null,
      [pointer, mapView, ownPlaces],
    ),
    spotBlend.recheck,
  );
  // Squares that cannot be read are as good as no blend at all.
  const published = blendSquares.failed ? null : pointer;
  const [wantModels, setWantModels] = useState(false);
  // Settings lists every wind model for the blend, and says which answered.
  useEffect(() => {
    if (guide === "settings") setWantModels(true);
  }, [guide]);
  const { models } = useModelAvailability(
    !!pendingModel,
    undefined,
    wantModels || (spotBlend.resolved && !published),
    mapModel,
  );

  /* ---- the week's columns, and the strip of them the scrub bar shows ---- */
  const columnModels = useMemo<ColumnModel[]>(() => {
    // The blend's own runs, so the columns are the times it has values for.
    if (published) return blendColumnModels(published);
    const list = models
      .filter((model) => model.wind !== null)
      .map((model) => ({
        id: model.id,
        manifest: model.wind!,
        ensemble: model.entry.ensemble,
      }));
    if (!manifest) return list;
    const mine = { id: manifest.model, manifest, ensemble: false };
    const at = list.findIndex((model) => model.id === manifest.model);
    if (at === -1) return [...list, mine];
    return list.map((model, index) => (index === at ? mine : model));
  }, [models, manifest, published]);
  const columns = useMemo(() => {
    const built = dockColumns(columnModels, clockNow);
    return built.length
      ? built
      : manifest
        ? manifest.frames.map((f) => ({
            validTime: f.validTime,
            model: manifest.model,
          }))
        : [];
  }, [columnModels, manifest, clockNow]);
  const stripKey = columns.map((c) => `${c.validTime}|${c.model}`).join(",");
  const strip = useMemo(
    () => stripColumns(columns, clockNow),
    [stripKey, clockNow - (clockNow % 3600000)],
  );
  const axis = useMemo(() => strip.map((c) => c.validTime), [strip]);
  const stripRef = useRef(strip);
  stripRef.current = strip;

  // The page opens on now, night or day; after that the
  // time is the reader's. A layout effect, so the opening time is in before
  // the first paint and before any frame is asked for: until it is, there is
  // no map time, and no frame is loaded (the frame effect below).
  useLayoutEffect(() => {
    if (chosenTime.current || !strip.length) return;
    setSelectedTime(strip[openingColumn(strip, Date.now())].validTime);
  }, [strip]);
  const selected = useMemo(
    () =>
      strip.length && selectedTime
        ? nearestColumn(strip, Date.parse(selectedTime))
        : 0,
    [strip, selectedTime],
  );
  /**
   * A tab left open all morning comes back to an hour already gone: it lands
   * on now instead, and only then. A time the reader chose ahead is theirs.
   */
  const selectedRef = useRef(selectedTime);
  selectedRef.current = selectedTime;
  useEffect(() => {
    const seen = () => {
      if (document.visibilityState !== "visible") return;
      const s = stripRef.current;
      const at = selectedRef.current;
      const now = Date.now();
      if (!s.length || !at || Date.parse(at) + 3600000 >= now) return;
      setSelectedTime(s[openingColumn(s, now)].validTime);
    };
    document.addEventListener("visibilitychange", seen);
    return () => document.removeEventListener("visibilitychange", seen);
  }, []);
  const selectColumn = useCallback((at: number) => {
    const column = stripRef.current[at];
    if (!column) return;
    chosenTime.current = true;
    setModelNotice("");
    setSelectedTime(column.validTime);
  }, []);

  /** To an event a link opened the map on: its spot, and its first hour where the forecast reaches it. */
  const goToEvent = useCallback(
    (event: Pick<MapEvent, "spotId" | "day" | "from">) => {
      const onDay = stripRef.current.flatMap((column, at) =>
        irishDate(column.time) === event.day ? [{ at, time: column.time }] : [],
      );
      // The last hour that starts by then: an event at 10:30 is on at 10:00.
      const hour =
        onDay.filter(({ time }) => clock(time) <= event.from).at(-1) ??
        onDay[0];
      if (hour) selectColumn(hour.at);
      const spot = spots.find((s) => s.id === event.spotId);
      if (spot) controls.current?.flyTo(spot);
    },
    [selectColumn, spots],
  );

  /* ---- the map's frame follows the time, a little behind a fast scrub ---- */
  // Beside the list, with a field on, the map is at the cards' hour, which the
  // strip of hours under it scrubs: its frames (and the rain) are that hour's.
  // With none on, or Tide, nothing is drawn from them there, so no hour is
  // read for it (the tidal depth reads the cards' hour itself, `foilTime`). On
  // the full chart, the chart's own.
  const finderTime = useMemo(
    () =>
      finderShown === null || !strip.length
        ? null
        : strip[nearestColumn(strip, finderShown)].validTime,
    [strip, finderShown],
  );
  // The first time set goes to the map at once; a scrub after it is throttled.
  const mapTime =
    useThrottled(
      page === "chart" ||
        finderTime === null ||
        fieldShown === "none" ||
        fieldShown === "tide"
        ? selectedTime
        : finderTime,
      200,
    ) ?? selectedTime;
  const commitRun = ({ manifest: next, frame: nextFrame }: RunSwap) => {
    modelEpoch.current++;
    setManifest(next);
    setFrame(nextFrame);
    if (selectedTime && Date.parse(selectedTime) + 3600000 < Date.now()) {
      const s = stripRef.current;
      if (s.length) setSelectedTime(s[openingColumn(s, Date.now())].validTime);
    }
    setFrameError("");
    setModelError("");
    setModelNotice("The forecast has been updated.");
  };

  /* ---- past the reader's run, the run that covers the hour ---- */
  const mapAt = mapTime ? Date.parse(mapTime) : NaN;
  const mapIndex = strip.length && mapTime ? nearestColumn(strip, mapAt) : -1;
  const mapColumn = strip[mapIndex];
  // A run whose manifest could not be read is passed over for five minutes,
  // the manifest cache's own span, so the next run that covers the hour (GFS,
  // past ECMWF) is drawn rather than nothing; after that it is asked again.
  const [handoverFailed, setHandoverFailed] = useState<
    ReadonlyMap<string, number>
  >(() => new Map());
  /** The runs the map can hand over to now: the columns', less any just failed. */
  const handable = useMemo(
    () =>
      columnModels.filter(
        (model) =>
          !(
            clockNow - (handoverFailed.get(model.id) ?? -Infinity) <
            MANIFEST_REVALIDATE_MS
          ),
      ),
    [columnModels, clockNow, handoverFailed],
  );
  /**
   * The model the map hands over to where the reader's run does not reach the
   * hour: the one the scrub bar's column there comes from (force5/src/timeline.ts).
   * Worked out from the runs the columns are built from, so it holds with no
   * spot open and no scrub bar on screen. The reader's choice stays `manifest`, and
   * the map goes back to it as soon as the hour is inside its run again.
   */
  const handoverId = useMemo(
    () =>
      manifest
        ? handoverModel(
            handable,
            MAP_MODEL_IDS,
            { id: manifest.model, frames: manifest.frames },
            mapAt,
            mapColumn,
            clockNow,
          )
        : null,
    [handable, manifest, mapAt, mapColumn?.model, clockNow],
  );
  // Kept once loaded, so a scrub back and forth across the seam swaps between
  // two runs already in hand rather than reading a manifest at every crossing.
  const [handover, setHandover] = useState<Manifest | null>(null);
  /** A newer run of the hand-over's model, found after one of its tiles failed. */
  const commitHandover = ({ manifest: next, frame: nextFrame }: RunSwap) => {
    setHandover(next);
    setFrame(nextFrame);
    setFrameError("");
  };
  useEffect(() => {
    if (!handoverId) return;
    const controller = new AbortController();
    // Through the manifest cache: the run in hand comes straight back, and one
    // older than five minutes is checked against its ETag, not read again.
    loadManifest(handoverId, controller.signal)
      .then((next) => {
        if (!controller.signal.aborted) setHandover(next);
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setHandoverFailed((failed) =>
            new Map(failed).set(handoverId, Date.now()),
          );
      });
    return () => controller.abort();
  }, [handoverId]);
  const handing =
    handoverId &&
    handover?.model === handoverId &&
    frameForTime(handover.frames, mapAt) !== null
      ? handover
      : null;
  /** The hand-over's run is still on its way: the map waits for it. */
  const handoverDue = !!handoverId && handover?.model !== handoverId;
  /** The run the map draws from: the reader's own, or the one handed over to. */
  const mapRun = handing ?? manifest;

  // A frame belongs to one run: an hour of HARMONIE's is not ECMWF's, even
  // where their lead hours match.
  const paintedIndex =
    mapRun && frame && frame.model === mapRun.model && frame.run === mapRun.run
      ? mapRun.frames.findIndex((f) => f.hour === frame.hour)
      : -1;
  const requestedIndex =
    mapRun && mapTime
      ? (frameForTime(mapRun.frames, mapAt) ??
        (paintedIndex >= 0 ? paintedIndex : nearestFrame(mapRun.frames, mapAt)))
      : 0;
  const painted = paintedIndex >= 0 && paintedIndex === requestedIndex;
  useEffect(() => {
    // No frame before the page knows its opening time: one asked for sooner
    // (the run's first, and its prefetch) would only be thrown away. And
    // none before there is a map to draw it, with its view (a phone on the
    // list has none): before that, a frame is read for the whole grid.
    if (!mapRun || pendingModel || !mapTime || !mapMade) return;
    // Only when there is one: on every hour, a render queued for nothing.
    if (frameError) setFrameError("");
    if (painted) return;
    const controller = new AbortController();
    const epoch = modelEpoch.current;
    const current = () =>
      !controller.signal.aborted && epoch === modelEpoch.current;
    const own = mapRun === manifest;
    loadFrame(mapRun, requestedIndex)
      .then((data) => {
        if (!current()) return;
        setFrame(data);
        // The hours either side, read ahead: a scrub either way finds its
        // next frame in hand.
        for (const next of [requestedIndex + 1, requestedIndex - 1])
          if (next >= 0 && next < mapRun.frames.length)
            void loadFrame(mapRun, next, { base: false }).catch(() => {});
      })
      .catch(async (e) => {
        if (!current()) return;
        const swap = await loadNewerRun(
          mapRun,
          mapRun.frames[requestedIndex].validTime,
          controller.signal,
        ).catch(() => null);
        if (!current()) return;
        if (swap) return own ? commitRun(swap) : commitHandover(swap);
        console.error(e);
        setFrameError("We couldn’t load the forecast for this time.");
      });
    return () => controller.abort();
    // The reader's run as well as the drawn one: a newer run of theirs swapped
    // in while the hand-over is drawn replaces the frame, which is asked again.
  }, [
    mapRun,
    manifest,
    requestedIndex,
    retry,
    pendingModel,
    !mapTime,
    painted,
    mapMade,
  ]);

  /**
   * Whether the map has a run that reaches the hour it is at. Where neither
   * the reader's run nor a hand-over does, it draws no wind, rather than the
   * last frame it painted: the lights and the scrub bar read the hour itself, and
   * two hours shown as one moment is wrong. While the hand-over's run is on
   * its way the frame on screen stands, as it does through any scrub.
   */
  const mapDraws =
    !mapRun ||
    !mapTime ||
    frameForTime(mapRun.frames, mapAt) !== null ||
    handoverDue;
  const loading = !frame || handoverDue || !painted;
  const staleness = mapRun ? freshness(mapRun) : "fresh";

  /**
   * The map moves to model `id` (at `wanted`, where given). Where its run
   * cannot be read the map stays on the one it had and says so, and
   * `failed` puts back whatever choice asked for it.
   */
  const chooseModel = async (
    id: ModelId,
    wanted?: string,
    failed?: (shown: string) => void,
  ) => {
    if (!manifest || !frame || (id === manifest.model && !wanted)) return;
    modelRequest.current?.abort();
    const controller = new AbortController();
    modelRequest.current = controller;
    modelEpoch.current++;
    setPendingModel(id);
    setModelError("");
    setModelNotice("");
    setFrameError("");
    const targetTime = wanted ?? selectedTime ?? frame.validTime;
    try {
      const next = await loadModel(id, targetTime, controller.signal);
      if (controller.signal.aborted) return;
      // A run that does not reach the time hands it over (`handoverModel`),
      // and the label where the map names its model says so.
      setManifest(next.manifest);
      setFrame(next.frame);
    } catch (e) {
      if (!controller.signal.aborted) {
        console.error(e);
        setModelError(
          `We couldn’t load the ${MODELS.find((m) => m.id === id)?.name} forecast, so you are still seeing ${manifest.modelName}. Try again in a few minutes.`,
        );
        failed?.(manifest.model);
      }
    } finally {
      if (modelRequest.current === controller) setPendingModel(null);
    }
  };
  /**
   * A switch of the rider's own model that failed or was cancelled on the
   * Spot finder: the rider's model is the one still drawn, so the stars
   * never rate a model the finder's map is not showing.
   */
  const stayOn = (model: string) =>
    setPrefs((was) => {
      // The blend is no model's frames: the map drawing another leaves it be.
      if (chosenModel(was.rider.starsFrom) === BLEND_MODEL) return was;
      if (chosenModel(was.rider.starsFrom) === model) return was;
      const next = { ...was, rider: withRiderModel(was.rider, model) };
      savePrefs(next);
      return next;
    });
  /** The model last picked in the chart's Layers, while it may be loading. */
  const chartPick = useRef<string | null>(null);
  /** The chart's own model, picked in its Layers sheet; the stars keep the rider's. */
  const setChartModel = (id: ChartModel) =>
    setPrefs((was) => {
      if (was.chartModel === id) return was;
      const next = { ...was, chartModel: id };
      savePrefs(next);
      return next;
    });
  /**
   * The rider picks the chart's model: the chart's from now on, and the map
   * moves to it (at `wanted`, where given). A run that cannot be read leaves
   * the chart's choice on the model still drawn.
   */
  const pickChartModel = (id: ModelId, wanted?: string) => {
    chartPick.current = id;
    setChartModel(id);
    if (pageRef.current === "chart")
      void chooseModel(id, wanted, (shown) => {
        if (isChartModel(shown)) setChartModel(shown);
      });
  };
  /** The wave model the chart's Waves field draws, picked in its Layers. */
  const chooseChartWaveModel = (id: ChartWaveModel) =>
    setPrefs((was) => {
      if (was.chartWaveModel === id) return was;
      const next = { ...was, chartWaveModel: id };
      savePrefs(next);
      return next;
    });
  // The map draws the page's own model: the chart's on the full chart, the
  // rider's on the finder (and a model picked elsewhere, in Settings, the
  // account or another tab, moves it too). Once per change: a run that cannot
  // be read leaves the map on the one it had and says so. Where the rider's
  // own pick failed on the finder, they are put back on the model still drawn
  // (`stayOn`); a move between the pages changes nobody's choice.
  const mapModelWas = useRef({ model: mapModel, page });
  const [riderRetry, setRiderRetry] = useState(0);
  useEffect(() => {
    // Not yet moved on while the first frame is still on its way: a page
    // left before it came is still the page the switch is from.
    if (!manifest || !frame) return;
    const was = mapModelWas.current;
    mapModelWas.current = { model: mapModel, page };
    if (manifest.model === mapModel) {
      // Back to the page whose model is drawn while another was on its way:
      // that one is not wanted now.
      if (pendingModel) {
        modelRequest.current?.abort();
        modelEpoch.current++;
        setPendingModel(null);
      }
      return;
    }
    if (pendingModel === mapModel) return;
    const ridersPick = page === "finder" && was.page === "finder";
    void chooseModel(
      mapModel,
      undefined,
      ridersPick
        ? stayOn
        : page === "finder"
          ? // Back from the chart, its model still drawn while the stars
            // rate the rider's: try the rider's again in a while.
            () => window.setTimeout(() => setRiderRetry((v) => v + 1), 30000)
          : undefined,
    );
  }, [mapModel, page, !!frame, riderRetry]);
  /**
   * A tile of the run on screen could not be read — one the map needs for the
   * view, or one of a bare point's hours: the run may have been replaced and
   * its directory deleted. Look for a newer run, as a failed frame does, until
   * the pointer has been compared once for the run on screen (`RunRecovery`);
   * a tile that fails for any other reason leaves the coarser tiles drawn, or
   * the point's retry, as before.
   */
  const [recovery] = useState(() => new RunRecovery());
  const recoverRun = (model: string, run: string) => {
    if (pendingModel) return;
    // The reader's run, or the one handed over to past it.
    const shown = [manifest, handing].find(
      (m) => m && m.model === model && m.run === run,
    );
    if (!shown) return;
    const epoch = modelEpoch.current;
    const time = selectedTime ?? frame?.validTime;
    if (!time) return;
    recovery.attempt(
      shown.base,
      () => loadNewerRun(shown, time, new AbortController().signal),
      (swap) => {
        if (epoch !== modelEpoch.current) return;
        if (shown === manifest) commitRun(swap);
        else commitHandover(swap);
      },
    );
  };
  useRunRefresh({
    manifest,
    validTime: selectedTime ?? frame?.validTime ?? null,
    switching: !!pendingModel,
    onRun: commitRun,
  });

  /* ---- every place's hours, rated: the lights, the scrub bar and the panel ---- */
  const places = useMemo<RatedPlace[]>(
    () =>
      spots.map((s) => ({
        id: s.id,
        lat: s.lat,
        lon: s.lon,
        facing: s.facing ?? null,
        county: s.county,
      })),
    [spots],
  );
  const first = useMemo(
    () => [
      ...finderIds,
      ...(point ? [point.id] : []),
      ...starred,
      ...frequent.map((v) => v.id),
    ],
    [point?.id, starred, frequent, finderIds],
  );
  // Without the published blend (another model picked, or none published) the
  // same squares are read from every wind model; with it, none of them.
  const windOnly = useMemo(
    () => models.filter((model) => model.wind !== null),
    [models],
  );
  const ownSquares = useMemo(() => {
    const listed = windOnly.flatMap((model) => model.wind!.spots.squares);
    return published ? null : squaresToRead(mapView, listed, ownPlaces);
  }, [published, mapView, windOnly, ownPlaces]);
  // `rated.squares` is what was read, not what was asked: a square some model
  // could not read keeps its places pending, and the rest are rated.
  const rated = useSpotSquaresState(windOnly, ownSquares, true);
  const warnings = useWarnings();
  /**
   * The wind measured at the weather stations and buoys: the Measured wind
   * layer's, on the full chart when the rider turns it on in Layers; and the
   * readings on the finder's cards, whatever the map. Never on the finder's map: at the country's
   * zoom its tags read as a second set of pills.
   */
  const liveOn = page === "chart" && layers.live;
  const windObs = useWindObs();
  const readings = useMemo(
    () =>
      liveOn && windObs ? { stations: windObs.stations, now: clockNow } : null,
    [liveOn, windObs, clockNow],
  );
  const water = useWaterQuality();
  const { hours, version, rateAs } = useRatings(
    rated.models,
    prefs.blendModels,
    places,
    axis,
    rider,
    first,
    published ? blendSquares.blend : null,
    published
      ? (blendSquares.blend?.loaded ?? [])
      : rated.squares === ALL_SQUARES
        ? null
        : (rated.squares ?? []),
    warnings,
    water,
  );
  // Settings' week: the open spot's, else a spot of the rider's own, else one
  // near them, the first of them whose hours are in hand.
  const settingsWeek = useMemo(() => {
    if (!settingsShown) return null;
    const place = [...(point ? [point.id] : []), ...starred, ...first]
      .filter((id) => hours.get(id)?.length)
      .map((id) => places.find((entry) => entry.id === id))
      .find(Boolean);
    const spot = place && spots.find((entry) => entry.id === place.id);
    if (!place || !spot) return null;
    const dates = cardDates(clockNow, 7);
    return {
      spot: spot.name,
      days: dates.map((date) => dayShort(Date.parse(`${date}T12:00:00Z`))),
      rate: (as: Rider) => {
        const row = rateAs(place, as) ?? undefined;
        return dates.map(
          (date) => bestStars(row, strip, [date], clockNow).stars,
        );
      },
    };
  }, [settingsShown, version, point?.id, first, places, strip, clockNow]);
  // Beside the list, the lights are at the hour the cards show; on the full
  // chart, at the chart's own.
  const panelAt = useMemo(
    () =>
      finderShown === null || !strip.length
        ? selected
        : nearestColumn(strip, finderShown),
    [strip, finderShown, selected],
  );
  const lightAt = page === "chart" ? selected : panelAt;
  /**
   * Beside the list: the places whose cards the rider can see, in the list's
   * order (src/finder/SpotFinder.tsx), each a pill on the map; and what the
   * listed places read, the sky, the air and the sea, for the pills to say.
   */
  const [cardsSeen, setCardsSeen] = useState<readonly string[]>([]);
  const [finderReadings, setFinderReadings] = useState(NO_READINGS);
  // Where no list stands beside the map the pills go to the best in view,
  // listed or not: what those read, for their pills to say.
  const [bestPillIds, setBestPillIds] = useState<readonly string[]>([]);
  const bestPillSpots = useMemo(() => {
    const ids = new Set(bestPillIds);
    return spots.filter((spot) => ids.has(spot.id));
  }, [spots, bestPillIds]);
  const bestPillReadings = useReadings(bestPillSpots, axis);
  const lights = useMemo(() => {
    const out = new Map<string, LightState>();
    // Beside the list, a card in view is a pill and every other spot a bead;
    // elsewhere, the best few in view are pills (force5/src/lights.ts).
    const seen =
      page === "chart" || !split
        ? null
        : new Map(cardsSeen.map((id, i) => [id, i]));
    // The riding wedge is the open spot's alone: on every light at once it
    // buried the chart, and it is a reading of one place, not an overview.
    // Under the loupe it goes: the rose is the same thing, bigger.
    const open = picked ? null : (point?.id ?? null);
    const loupeOn = focusStyle === "loupe" && !!open && focusId === open;
    for (const spot of spots) {
      const row = hours.get(spot.id);
      const hour = row?.[lightAt];
      const reading = pillReading(
        hour,
        finderReadings.get(spot.id) ?? bestPillReadings.get(spot.id),
        lightAt,
        spot.facing ?? null,
      );
      out.set(spot.id, {
        pending: !row,
        stars: hour?.rating ? hour.rating.stars : null,
        dark: !!hour && !hour.daylight,
        from: hour?.from ?? null,
        windKn: hour?.windKn ?? null,
        gustKn: hour?.gustKn ?? null,
        compass: hour?.from != null ? compass(hour.from) : null,
        mark: offshoreMark(hour?.rating ?? null, rider),
        wedge:
          spot.id === open && !loupeOn && hour?.rating
            ? rideWedge(
                rider,
                hour.windKn,
                hour.gustKn,
                hour.from,
                spot.facing ?? null,
              )
            : null,
        order: seen ? (seen.get(spot.id) ?? null) : null,
        // A bead says the same once lit: what is known of it.
        pill: pillContent(fieldShown, reading, prefs.units, prefs.waveUnits),
        figure: pillFigure(fieldShown, reading),
      });
    }
    return out;
  }, [
    spots,
    hours,
    version,
    lightAt,
    page,
    split,
    cardsSeen,
    finderReadings,
    bestPillReadings,
    fieldShown,
    prefs.units,
    prefs.waveUnits,
    rider,
    picked,
    point?.id,
    focusStyle,
    focusId,
  ]);
  const named = useMemo(() => new Set(starred), [starred]);
  const column = strip[selected];
  const lightColumn = strip[lightAt];
  /** "14:00 3 stars, SW 14 knots", or nothing until it is read. */
  const lightWords = useCallback(
    (s: LightState | undefined) =>
      !s || s.pending
        ? ""
        : `${lightColumn ? clock(lightColumn.time) : ""} ${
            s.dark || s.stars === null
              ? "dark"
              : `${s.stars} star${s.stars === 1 ? "" : "s"}`
          }${s.compass && s.windKn !== null ? `, ${s.compass} ${speedWords(s.windKn, prefs.units)}` : ""}${
            s.mark === "struck"
              ? ", offshore"
              : s.mark === "cross-off"
                ? ", cross-offshore"
                : ""
          }`,
    [lightColumn?.time, prefs.units],
  );
  const lightLabel = useCallback(
    (spot: Spot, s: LightState | undefined) => {
      const words = lightWords(s);
      return `${spot.name}${spot.county ? `, ${spot.county}` : ""}${words && `: ${words}`}`;
    },
    [lightWords],
  );

  /* ---- the satellite image under the chart ---- */
  // Its index and code load the first time an image is chosen; then only the
  // areas in view are drawn. The station nearest the map's centre gives the
  // key the tide each image was taken at.
  const satellite = useSatellite(layers.satellite, chartView);
  const chooseSatellite = (option: SatelliteOption) =>
    chooseLayers({ ...layers, satellite: option });

  /* ---- foilable depth at the selected tide ---- */
  // The stations whose curves are wanted: those of the areas in view, of the
  // key's area and of a tapped point's. Set after each render that changes
  // them (they depend on the index the hook loads).
  const [foilStations, setFoilStations] = useState<string[]>([]);
  // Out past the layer's zoom nothing of it is fetched or drawn: not the
  // index, a tide curve, an archive, nor a tapped point's depth.
  const foilFar = !chartView || chartView.zoom < FOIL_MIN_ZOOM;
  const foilState = useFoilDepth(layers.foil && !foilFar, foilStations);
  // The Currents layer at the hour the map shows; nothing at all while off.
  const currents = useCurrents(layers.currents, mapAt, prefs.units);
  // The Rain layer at the hour the map shows: the rain of that column's own
  // hours, from the column before it.
  const rain = useRain(
    layers.rain,
    mapAt,
    mapIndex > 0 ? (strip[mapIndex - 1]?.time ?? null) : null,
  );
  // The Waves field at the hour the map shows: the nearest frame of the wave
  // model drawn (`waveModel`, above).
  const waves = useWaves(
    fieldShown === "waves",
    Number.isFinite(mapAt) ? mapAt : null,
    waveModel,
  );
  const wavesLine = waves.view
    ? `Showing the waves at ${clock(waves.view.time)} on ${dayShort(waves.view.time)}.`
    : waves.note;
  // Past the frames' reach the field draws nothing, and the legend says how
  // far it goes, quietly ("Sky map to Wed").
  const past = (reach: number | null) =>
    reach !== null && Number.isFinite(mapAt) && mapAt > reach;
  // Tide out past the depths' zoom is the coast's faint glow alone, with no
  // tide in it: the legend says to zoom in.
  const legendNote =
    fieldShown === "tide" && foilFar
      ? FOIL_ZOOM_LEGEND
      : fieldShown === "weather" && !rain.view && past(rain.reach)
        ? `No weather after ${dayShort(rain.reach!)}`
        : fieldShown === "waves" && !waves.view && past(waves.reach)
          ? `No waves after ${dayShort(waves.reach!)}`
          : fieldShown === "waves" && !waves.view && waves.note
            ? "No wave map for this time"
            : null;
  const rainLine = rain.view
    ? `Showing the rain from ${clock(rain.view.from)} to ${clock(rain.view.to)} on ${dayShort(rain.view.from)}.`
    : rain.note;
  // Read from the stylesheet only once the layer is wanted.
  const foilPalette = useMemo(
    () =>
      layers.foil
        ? foilColours(getComputedStyle(document.documentElement))
        : null,
    [layers.foil],
  );
  useEffect(() => {
    const areas = foilState.manifest?.areas ?? null;
    foilAreas.current = areas;
    const c = controls.current?.map?.getCenter();
    if (areas && c) setFoilNearId(nearestArea(areas, c.lng, c.lat)?.id ?? null);
  }, [foilState.manifest]);
  // At the hour on show: the chart's, or beside the list the cards'.
  const foilTime = (page === "chart" ? column : lightColumn)?.time ?? null;
  // Each area's water level at the hour (the station's tide, or behind a
  // weir the basin's own), and the station's tide it came from.
  const foilTides = useMemo(() => {
    const out: Record<string, { water: number; sea: number } | null> = {};
    for (const area of foilState.manifest?.areas ?? []) {
      const tide = foilState.tides[area.station];
      if (!tide || foilTime === null) {
        out[area.id] = null;
        continue;
      }
      const at = (time: number) => tideAt(tide.curve, time);
      const sea = at(foilTime);
      const water = waterLevelAt(area, at, foilTime);
      out[area.id] = sea === null || water === null ? null : { water, sea };
    }
    return out;
  }, [foilState, foilTime]);
  // Only the areas over the chart's view are drawn, and only theirs fetched.
  const foilInView = useMemo(
    () =>
      foilState.manifest && chartView && !foilFar
        ? areasInView(foilState.manifest.areas, chartView, chartView.zoom)
        : [],
    [foilState.manifest, chartView, foilFar],
  );
  const foilViews = useMemo<FoilView[] | null>(() => {
    const m = foilState.manifest;
    if (!layers.foil || !m || !foilPalette) return null;
    return foilInView.flatMap((area) => {
      const tide = foilTides[area.id]?.water;
      if (tide === undefined) return [];
      return [
        {
          id: area.id,
          url: foilArchiveUrl(m, area),
          bounds: area.bounds,
          minzoom: area.minzoom,
          maxzoom: area.maxzoom,
          tileSize: area.tileSize,
          color: foilRamp(tide, foilPalette, {
            dryCeiling: area.dryCeilingMetres,
            floor: m.floorMetres,
            // A set that estimates the beds no survey reached writes no
            // no-survey value, and its padded land crosses it.
            noSurvey:
              m.estimateBlue === undefined ? m.noSurveyMetres : undefined,
            deep: m.deepMetres,
          }),
          attribution: m.attribution,
        },
      ];
    });
  }, [
    layers.foil,
    foilState.manifest,
    foilState.tides,
    foilInView,
    foilTides,
    foilPalette,
  ]);
  /** The seabed under the last point tapped while the layer was on. */
  const [foilProbe, setFoilProbe] = useState<{
    lon: number;
    lat: number;
    area: string;
    z: FoilPoint;
  } | null>(null);
  const probed =
    foilProbe &&
    picked &&
    foilProbe.lon === picked.lon &&
    foilProbe.lat === picked.lat
      ? foilProbe
      : null;
  const foilArea = foilState.manifest
    ? (probed && foilState.manifest.areas.find((a) => a.id === probed.area)) ||
      (picked && areaAt(foilState.manifest.areas, picked.lon, picked.lat)) ||
      foilState.manifest.areas.find((a) => a.id === foilNearId) ||
      foilState.manifest.areas[0]
    : null;
  const foilStation = foilArea
    ? (foilState.tides[foilArea.station]?.station.name ?? foilArea.station)
    : null;
  const stationsKey = layers.foil
    ? [
        ...new Set(
          [...foilInView, foilArea].flatMap((a) => (a ? [a.station] : [])),
        ),
      ]
        .sort()
        .join("|")
    : "";
  useEffect(() => {
    setFoilStations(stationsKey ? stationsKey.split("|") : []);
  }, [stationsKey]);
  const probeFoil = (lon: number, lat: number) => {
    const m = foilState.manifest;
    // A pilot wins where it is, and a basin's box overlaps its area's: the
    // first archive with water under the point is the side of the weir it is
    // on. Elsewhere it is the one region whose station is nearest.
    const candidates =
      layers.foil && m && !foilFar ? areasAt(m.areas, lon, lat) : [];
    if (!m || !candidates.length) {
      setFoilProbe(null);
      return;
    }
    (async () => {
      let last: FoilPoint = null;
      for (const area of candidates) {
        const z = await elevationAt(area, foilArchiveUrl(m, area), lon, lat, m);
        if (z !== null && z !== "none") return { area: area.id, z };
        last = z;
      }
      return { area: candidates[candidates.length - 1].id, z: last };
    })()
      .then((found) => setFoilProbe({ lon, lat, ...found }))
      .catch(() => setFoilProbe(null));
  };
  const probedLevel = probed ? foilTides[probed.area] : null;
  const foilProbeText =
    probed &&
    foilArea?.id === probed.area &&
    probedLevel &&
    foilTime !== null &&
    foilStation
      ? foilReadout(
          probed.z,
          probedLevel.water,
          clock(foilTime),
          foilStation,
          undefined,
          foilArea.level ? probedLevel.sea : undefined,
          foilState.manifest?.floorMetres,
        )
      : null;

  /* ---- choosing a spot ---- */
  /**
   * Each spot chosen is a step in the page's history, with the spot in its
   * link (`/?spot=keel`, src/openingSpot.ts): the link can be shared, Back
   * goes to the spot before or, from the first, to none chosen, and Forward
   * comes back. A tapped point is a step too, with the full chart's own link
   * (`/?map`), and the point in the entry's state; a tap after a tap only
   * moves it. Each step counts how far it is from the list the chart was
   * opened from, if it was (`fromList`), so the menu's Spot finder goes back
   * to it.
   */
  const remember = (id: string | null, at?: TappedAt) => {
    const href = spotAddress(location.href, id);
    const here = window.history.state as (MapEntry & ListEntry) | null;
    const steps = here?.fromList;
    const state: MapEntry & ListEntry = at ? { mapPoint: at } : {};
    if (at && here?.mapPoint)
      window.history.replaceState(
        steps ? { ...state, fromList: steps } : state,
        "",
        href,
      );
    else if (
      at ||
      here?.mapPoint ||
      href !== location.pathname + location.search + location.hash
    )
      window.history.pushState(
        steps ? { ...state, fromList: steps + 1 } : state,
        "",
        href,
      );
  };
  /**
   * A light pressed on the full chart. It is drawn as the open spot's at once,
   * and its card, the flight and the step in the history wait until that is
   * painted, drawn as a transition: drawn in the tap's own task, they
   * held its answer back by a third of a second and more (#250).
   */
  const openLight = (spot: Spot) => {
    controls.current?.choose(spot.id);
    afterPaint(() => startTransition(() => selectSpot(spot)));
  };
  const selectSpot = (spot: Spot, fly = true) => {
    showSpot(spot, fly);
    fav.visit(spot.id);
    remember(spot.id);
  };
  const showSpot = (spot: Spot, fly = true) => {
    setPicked(null);
    setPoint(spot);
    setFocusId(spot.id);
    if (fly) controls.current?.flyTo(spot);
  };
  /** A tap on the open map: the point marked, its name the way to its page, and the focus on it. */
  const pickPoint = (at: TappedAt) => {
    showPoint(at);
    remember(null, at);
  };
  const showPoint = (at: TappedAt) => {
    const coords = degrees(at.lat, at.lon);
    setPicked({
      lon: at.lon,
      lat: at.lat,
      name: at.place ?? coords,
      coords: at.place ? coords : "",
      lake: at.lake,
    });
    setFocusId(AT_POINT);
    probeFoil(at.lon, at.lat);
  };
  const clearFocus = () => setFocusId(null);
  /**
   * A tap on the open chart. With a spot or point chosen it lets go of it,
   * and its card with it, and moves nothing. With none, it picks the point
   * tapped. Beside the list the chart picks nothing.
   */
  const tapChart = (at: TappedAt) => {
    if (pageRef.current !== "chart") {
      // On the finder's map a tap away from the spots shuts the peek.
      setPeekId(null);
      return;
    }
    if (focusId || point || picked) closeDock();
    else pickPoint(at);
  };
  const hideDock = () => {
    setPicked(null);
    setPoint(null);
    setFocusId(null);
  };
  /**
   * No spot nor point chosen, and the chart alone, as a step in the history
   * like a choice (Back chooses it again).
   */
  const closeDock = () => {
    hideDock();
    remember(null);
  };

  /* ---- the list and the full chart ---- */
  // On a wide screen the chart stands beside the list, in the room the list
  // leaves it under its head (src/chartPanel.ts); opened out, it is the same
  // map in a box the size of the screen, drawn as the chart was before it
  // had a list. The box grows, or shrinks back, under a clip that moves with
  // the compositor, and the map takes its new size once: at the start going
  // out, at the end coming back.
  const workspace = useRef<HTMLElement>(null);
  // The top bar, fixed at the top of the window: the chart beside the list
  // stands under it. The full chart is the whole window, the bar put away
  // under it (map.css), laid out still so the panel is always measured.
  const [bar, setBar] = useState<HTMLElement | null>(null);
  const [panelBox, setPanelBox] = useState<Rect | null>(null);
  useLayoutEffect(() => {
    if (!bar) return;
    const measure = () =>
      setPanelBox(
        panelRect(
          window.innerWidth,
          window.innerHeight,
          bar.getBoundingClientRect().bottom,
        ),
      );
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(bar);
    window.addEventListener("resize", measure);
    return () => {
      watch.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [bar]);
  /**
   * The clip that shows only `rect` (in the window) of the full chart's box,
   * the whole window: the panel the chart opens out from, or shrinks back to.
   */
  const clipToPanel = (rect: Rect) =>
    clipTo(rect, window.innerWidth, window.innerHeight, 18);
  const panelRef = useRef(panelBox);
  panelRef.current = panelBox;
  /** The panel the chart is opening out from, and its middle, until the next layout. */
  const opening = useRef<{
    from: Rect;
    middle: { lng: number; lat: number };
  } | null>(null);
  /** The chart shrinking back beside the list. */
  const closing = useRef<Animation | null>(null);
  /** The list showing under the full chart as it shrinks back beside it. */
  const [revealing, setRevealing] = useState(false);
  /** Where the middle of the panel stood on the full chart, coming back. */
  const backTo = useRef<{ lng: number; lat: number } | null>(null);
  const motionRef = useRef(reducedMotion);
  motionRef.current = reducedMotion;
  /** The full chart, out of the list: grown from beside it on a wide screen. */
  const toChart = () => {
    // Asked for again while it shrinks back: it stays as it is.
    if (closing.current) {
      closing.current.cancel();
      closing.current = null;
      backTo.current = null;
      setRevealing(false);
      return;
    }
    if (pageRef.current === "chart") return;
    const from = panelRef.current;
    const map = controls.current?.map;
    if (splitRef.current && map && from) {
      const { lng, lat } = map.getCenter();
      opening.current = { from, middle: { lng, lat } };
    }
    setPage("chart");
  };
  /** The list, the chart beside it again on a wide screen. No scrub bar there. */
  const toList = () => {
    if (pageRef.current !== "chart" || closing.current) return;
    hideDock();
    const el = workspace.current;
    const map = controls.current?.map;
    const to = panelRef.current;
    if (!splitRef.current || !el || !map || !to) return setPage("finder");
    const panelMiddle = {
      x: to.left + to.width / 2,
      y: to.top + to.height / 2,
    };
    const middle = map.unproject([panelMiddle.x, panelMiddle.y]);
    backTo.current = { lng: middle.lng, lat: middle.lat };
    // Nearby's map is not fitted again, so opening is undone: the full chart's
    // middle glides to the panel's middle as the box shrinks round it, and a
    // trip out and back leaves the map, and so the list, where they were.
    if (listFollows && finderScopeRef.current === "near") {
      const { lng, lat } = map.getCenter();
      backTo.current = { lng, lat };
      if (!motionRef.current) {
        const at = map.project([lng, lat]);
        map.easeTo({
          center: map.unproject([
            2 * at.x - panelMiddle.x,
            2 * at.y - panelMiddle.y,
          ]),
          duration: OPEN_MS,
          easing: (t) => 1 - (1 - t) ** 3,
        });
      }
    }
    if (motionRef.current || !el.animate) return setPage("finder");
    const shrink = el.animate(
      [
        { clipPath: "inset(0px 0px 0px 0px round 0px)" },
        { clipPath: clipToPanel(to) },
      ],
      {
        duration: OPEN_MS,
        easing: "cubic-bezier(0.2, 0.7, 0.2, 1)",
        fill: "forwards",
      },
    );
    closing.current = shrink;
    setRevealing(true);
    shrink.finished.then(
      () => {
        if (closing.current === shrink) setPage("finder");
      },
      () => {},
    );
  };
  useLayoutEffect(() => {
    const el = workspace.current;
    const map = controls.current?.map;
    if (page === "chart") {
      const open = opening.current;
      opening.current = null;
      if (!open || !el || !map) return;
      const { from, middle } = open;
      // As the map takes the whole screen, what was in the panel stays where
      // it was, and glides to the middle of the screen as the box opens
      // round it.
      const shift = () => {
        map.panBy(
          [
            window.innerWidth / 2 - (from.left + from.width / 2),
            window.innerHeight / 2 - (from.top + from.height / 2),
          ],
          { duration: 0 },
        );
        map.easeTo({
          center: middle,
          duration: motionRef.current ? 0 : OPEN_MS,
          easing: (t) => 1 - (1 - t) ** 3,
        });
      };
      map.once("resize", shift);
      window.setTimeout(() => map.off("resize", shift), OPEN_MS);
      if (motionRef.current || !el.animate) return;
      el.animate(
        [
          { clipPath: clipToPanel(from) },
          { clipPath: "inset(0px 0px 0px 0px round 0px)" },
        ],
        { duration: OPEN_MS, easing: "cubic-bezier(0.2, 0.7, 0.2, 1)" },
      );
      return;
    }
    // Back beside the list: the clip goes as the box takes the panel's size,
    // in the same frame, and the map, resized, stands where the panel showed
    // it, then fits the places on the list.
    closing.current?.cancel();
    closing.current = null;
    setRevealing(false);
    const middle = backTo.current;
    backTo.current = null;
    if (!middle || !map) return;
    // Nearby follows the map, so it stays where it is put.
    const stay = listFollows && finderScope === "near";
    if (!stay) fitted.current = fitKey;
    const settle = () => {
      map.jumpTo({ center: middle });
      if (stay) return;
      fitList(600);
      setListFollows(true);
      // The dock beside the list is drawn again with the list: its
      // hours can come in a frame after it first says its room, and the fit
      // is made again clear of it then.
      refitUntil.current = performance.now() + 1000;
    };
    map.once("resize", settle);
    window.setTimeout(() => map.off("resize", settle), 200);
  }, [page]);

  // Back and Forward through the spots and points chosen: the chart follows
  // the link, and between the list and the full chart, the page does. An
  // entry that already shows what the chart shows changes nothing (the way
  // back from a page over the map lands on one), so the chart is not flown
  // anywhere it was not.
  const popped = useRef(() => {});
  popped.current = () => {
    if (location.pathname !== "/") return;
    if (!isChartAddress(location)) {
      toList();
      return;
    }
    toChart();
    const at = (window.history.state as MapEntry | null)?.mapPoint;
    if (at) {
      if (picked?.lon !== at.lon || picked?.lat !== at.lat) showPoint(at);
      return;
    }
    const spot = openingSpot(location.search, spots);
    if (spot) {
      if (picked || point?.id !== spot.id) showSpot(spot);
    } else if (picked || point) hideDock();
  };
  useEffect(() => {
    const pop = () => popped.current();
    window.addEventListener("popstate", pop);
    return () => window.removeEventListener("popstate", pop);
  }, []);
  useEffect(() => {
    if (!mapReady) return;
    const map = controls.current?.map;
    if (!map) return;
    // The full chart opens on the whole of Ireland and a little of the
    // Atlantic west of it, where its weather comes from; beside the list, the
    // chart is fitted to the places on it (below). A phone has no width for
    // the Atlantic: it opens on Ireland alone, the whole coast in view.
    if (pageRef.current === "chart")
      map.fitBounds(phone ? IRELAND : CHART_OPENING, {
        padding: phone
          ? { top: 64, bottom: 96, left: 12, right: 12 }
          : { top: 72, bottom: 120, left: 40, right: 40 },
        duration: 0,
      });
    const update = (moved?: unknown) => {
      const c = map.getCenter();
      // The finder's "near you" falls back on where the full chart was
      // centred; the whole of Ireland as it opens is nowhere in particular,
      // and the chart beside the list is wherever the list put it.
      if (moved && pageRef.current === "chart")
        saveChartCentre({ lat: c.lat, lon: c.lng });
      const mpp =
        (40075016.686 * Math.cos((c.lat * Math.PI) / 180)) /
        (512 * 2 ** map.getZoom());
      let n = mpp * 3779.5;
      const p = 10 ** (Math.floor(Math.log10(n)) - 1);
      n = Math.round(n / p) * p;
      setScale(`Scale 1 : ${n.toLocaleString("en-IE").replace(/,/g, " ")}`);
      const areas = foilAreas.current;
      if (areas) setFoilNearId(nearestArea(areas, c.lng, c.lat)?.id ?? null);
      const b = map.getBounds();
      setChartView({
        west: b.getWest(),
        south: b.getSouth(),
        east: b.getEast(),
        north: b.getNorth(),
        zoom: map.getZoom(),
      });
    };
    update();
    map.on("moveend", update);
    return () => {
      map.off("moveend", update);
    };
  }, [mapReady]);
  // A linked spot is flown to once the chart is up.
  useEffect(() => {
    if (mapReady && point && focusId === point.id)
      controls.current?.flyTo(point);
  }, [mapReady]);

  /* ---- the chart beside the list ---- */
  /** The places on the list: those the chart beside it shows as pills. */
  const listedSpots = useMemo(() => {
    const ids = new Set(finderWant);
    return spots.filter((spot) => ids.has(spot.id));
  }, [spots, finderWant]);
  /**
   * The chart beside the list is fitted to the places on it as it first
   * shows them, and again when the list changes to Favourites, or the rider's
   * place comes in: never on a hover, and never because the list changed,
   * since Nearby follows the map (src/finder/SpotFinder.tsx) and a fit moves
   * the map: only `fitKey` starts one. Near you, with the rider's place, it
   * opens round them instead, at the zoom their own coast's tidal depth is at
   * full strength, if any spot is round them; the spots further out are a pan
   * away; with no spot round them, round them and the few spots nearest. A
   * press of the locate button fits it round them again. Without their place,
   * Near you is fitted only as the chart opens.
   */
  const fitKey = `${finderScope}|${riderAt ? "rider" : ""}|${locatePresses}`;
  const fitted = useRef<string | null>(null);
  const fitList = (duration: number) => {
    const map = controls.current?.map;
    const round = finderScope === "near" ? riderAt : null;
    const bounds = round
      ? nearSpots(spots, round).length
        ? spotsBounds([round])
        : spotsBounds([
            round,
            ...nearestSpots(spots, round, 3).map(({ spot }) => spot),
          ])
      : spotsBounds(listedSpots);
    if (!map || !bounds) return;
    map.fitBounds(bounds, {
      // Clear of the dock at the map's foot: a fitted spot never under it.
      padding: fitPaddingOver(dockRoomRef.current),
      maxZoom: round ? FOIL_FULL_ZOOM : 11,
      duration: reducedMotion ? 0 : duration,
    });
  };
  /** Until when a change of the dock's room fits the list again (above). */
  const refitUntil = useRef(0);
  useEffect(() => {
    if (performance.now() > refitUntil.current) return;
    if (pageRef.current === "finder") fitList(600);
  }, [dockRoom]);
  const locateSeen = useRef(0);
  useEffect(() => {
    if (!mapReady || page !== "finder" || !finderScope) return;
    const near = finderScope === "near";
    // The locate button turns the heart off: the fit waits for the list.
    if (!near && locatePresses !== locateSeen.current) return;
    locateSeen.current = locatePresses;
    if (!near && !listedSpots.length) return;
    if (fitted.current === fitKey) return;
    const first = fitted.current === null;
    fitted.current = fitKey;
    if (!near || riderAt || !listFollows) fitList(first ? 0 : 600);
    setListFollows(true);
  }, [mapReady, page, fitKey, listedSpots]);
  /**
   * What Nearby lists: the chart's view beside the list, once it has been
   * fitted, and held under the full chart, which moves it nothing: the list
   * takes the view again as the map settles back beside it.
   */
  const [panelView, setPanelView] = useState<ViewBounds | null>(null);
  useEffect(() => {
    if (!listFollows || pageRef.current !== "finder") return;
    // The map above the dock: what the rider sees, and its middle the one a
    // fit centres, since the camera keeps fitted spots clear of the dock.
    const map = controls.current?.map;
    if (!mapView || !map || dockRoom <= 0) return setPanelView(mapView);
    const box = map.getContainer();
    const foot = map.unproject([
      box.clientWidth / 2,
      box.clientHeight - dockRoom,
    ]);
    setPanelView({ ...mapView, south: Math.max(mapView.south, foot.lat) });
  }, [listFollows, mapView, dockRoom]);
  /**
   * A card under the pointer: its light lit, and on Favourites brought into
   * view if it is not. Never on Nearby: its cards are the spots in view
   * already, and a pan would change the list under the pointer.
   */
  const hoverTimer = useRef(0);
  const hoverCard = useCallback(
    (id: string | null) => {
      controls.current?.light(id);
      window.clearTimeout(hoverTimer.current);
      if (!id || pageRef.current !== "finder" || !splitRef.current) return;
      if (finderScopeRef.current === "near") return;
      // A moment's wait, so the pointer passing over the cards on its way
      // does not throw the chart about; the zoom is never changed.
      hoverTimer.current = window.setTimeout(() => {
        const map = controls.current?.map;
        const spot = spotById.get(id);
        if (!map || !spot) return;
        const at = map.project([spot.lon, spot.lat]);
        const box = map.getContainer();
        if (inView(at.x, at.y, box.clientWidth, box.clientHeight)) return;
        map.easeTo({
          center: [spot.lon, spot.lat],
          duration: motionRef.current ? 0 : 250,
        });
      }, 120);
    },
    [spots],
  );
  useEffect(() => () => window.clearTimeout(hoverTimer.current), []);
  const cardOf = (id: string) =>
    document.querySelector<HTMLElement>(`[data-spot-card="${CSS.escape(id)}"]`);
  /**
   * A pill or a bead under the pointer (or the keys) beside the list: its
   * pill turns light, and its card, where the list has one, is outlined.
   */
  const hoverLight = (spot: Spot | null) => {
    if (pageRef.current !== "finder") return;
    document
      .querySelectorAll("[data-spot-card][data-lit]")
      .forEach((el) => el.removeAttribute("data-lit"));
    // An attribute React does not write, so a card drawn again keeps it.
    if (spot) cardOf(spot.id)?.setAttribute("data-lit", "");
    controls.current?.light(spot?.id ?? null);
  };
  /**
   * A light pressed beside the list. A pill is a card in view already: it
   * opens its spot. A bead brings its card into view where the list has one,
   * and opens its spot where it has none.
   */
  const pressBesideList = (spot: Spot, bead: boolean) => {
    const card = bead ? cardOf(spot.id) : null;
    if (!card) return window.location.assign(lightLink(spot));
    card.scrollIntoView({
      block: "nearest",
      behavior: reducedMotion ? "auto" : "smooth",
    });
  };
  /**
   * A light pressed on the finder's map under the width for the list beside
   * it: the first tap turns its pill light and opens its card above the
   * dock, the second opens the spot.
   */
  const pressOnPhoneMap = (spot: Spot) => {
    if (peekId === spot.id) return window.location.assign(lightLink(spot));
    setPeekId(spot.id);
  };
  const pressLight = (spot: Spot, bead: boolean) => {
    if (pageRef.current === "chart") return openLight(spot);
    if (splitRef.current) return pressBesideList(spot, bead);
    pressOnPhoneMap(spot);
  };
  // The wind's particles hold still while the list scrolls beside them, so
  // the page's frames are the list's, and run again once it stops.
  useEffect(() => {
    if (!mapReady) return;
    let timer = 0;
    const scrolled = (event: Event) => {
      if (
        pageRef.current !== "finder" ||
        !(event.target instanceof Element) ||
        !event.target.closest("[data-spot-finder]")
      )
        return;
      controls.current?.pauseWind(true);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => controls.current?.pauseWind(false), 200);
    };
    document.addEventListener("scroll", scrolled, {
      capture: true,
      passive: true,
    });
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("scroll", scrolled, { capture: true });
      controls.current?.pauseWind(false);
    };
  }, [mapReady]);

  // Escape is a tap on the open chart from the keys: it shuts what is open
  // over the chart first (the site menu and the search take theirs before
  // it reaches here), then lets go of the focus, then of the spot or point
  // chosen, and then, from the full chart, goes back to the list.
  const escaped = useRef(() => {});
  escaped.current = () => {
    if (pageRef.current !== "chart") return;
    if (focusId) clearFocus();
    else if (chosen) closeDock();
    else openList();
  };
  useEffect(() => {
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || document.querySelector("dialog[open]"))
        return;
      escaped.current();
    };
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, []);

  /* ---- Gust moving the map, at the rider's ask ---- */
  const highlightTimer = useRef<number | undefined>(undefined);
  const companionAction = (action: MapAction) => {
    if (action.type === "select_spot") {
      const spot = spots.find((s) => s.id === action.id);
      if (spot) selectSpot(spot);
    } else if (action.type === "set_time") {
      if (strip.length)
        selectColumn(nearestColumn(strip, Date.parse(action.iso)));
    } else {
      clearTimeout(highlightTimer.current);
      const marked = action.ids.flatMap((id) => [
        ...document.querySelectorAll<HTMLElement>(
          `.spot-marker[data-spot-id="${CSS.escape(id)}"]`,
        ),
      ]);
      document
        .querySelectorAll(".spot-marker.gust-highlight")
        .forEach((el) => el.classList.remove("gust-highlight"));
      marked.forEach((el) => el.classList.add("gust-highlight"));
      highlightTimer.current = window.setTimeout(
        () => marked.forEach((el) => el.classList.remove("gust-highlight")),
        4500,
      );
    }
  };
  useEffect(() => () => clearTimeout(highlightTimer.current), []);

  /* ---- a point tapped on the map: read out of the map model's frames ---- */
  const pickedPoint = useMemo(
    () =>
      picked ? { name: picked.name, lat: picked.lat, lon: picked.lon } : null,
    [picked],
  );
  // Past the end of the reader's run the point goes on in the run the map
  // hands over to there, as a spot's hours go on in ECMWF's past HARMONIE's:
  // read from the reader's run alone, its cells went empty for days.
  const pointHanded = useMemo(
    () =>
      picked && manifest
        ? pointHandovers(
            handable,
            MAP_MODEL_IDS,
            { id: manifest.model, frames: manifest.frames },
            strip,
            clockNow,
          )
        : [],
    [!!picked, handable, manifest, strip, clockNow],
  );
  // The point's own hours: the scrub bar's forecast of it, and the loupe's rose.
  const series = usePointSeries(
    picked ? manifest : null,
    pickedPoint,
    pointHanded,
  );
  const seriesFailed = !series.named && !series.pending && series.failures > 0;
  useEffect(() => {
    if (seriesFailed && manifest) recoverRun(manifest.model, manifest.run);
  }, [seriesFailed]);
  const pickedHours = useMemo<PlaceHour[] | undefined>(
    () =>
      picked && manifest
        ? handedPointHours(
            manifest.frames,
            series.values,
            series.handed,
            picked,
            axis,
          )
        : undefined,
    [picked, manifest, series.values, series.handed, axis],
  );
  /**
   * The scrub bar, on the full chart once the opening spot is known and the
   * strip has hours: the chart's time, and nothing else. None beside the
   * list, where the time is the cards'.
   */
  const barShown = opened && strip.length > 0 && page === "chart";
  /** A spot or a point is chosen on the chart. */
  /** The wind at the point tapped, at the hour shown, said beside its mark. */
  const pickedNow = pickedHours?.[selected];
  const pickedWind =
    pickedNow?.windKn == null
      ? undefined
      : `${speedWords(pickedNow.windKn, prefs.units)}${pickedNow.from === null ? "" : ` ${compass(pickedNow.from)}`}`;
  const chosen = !!(point || picked);

  const pointHours: PlaceHour[] | undefined = picked
    ? pickedHours
    : point
      ? hours.get(point.id)
      : undefined;

  const focusAt =
    focusId === AT_POINT
      ? picked
      : focusId && point && focusId === point.id
        ? point
        : null;

  /* ---- the loupe's ride rose: the chart's hour, at the focus ---- */
  // The place's own hour, whichever model it comes from, even past the end
  // of the map's run: the rose reads the place, not the map.
  const roseHour =
    focusAt && focusStyle === "loupe" ? pointHours?.[selected] : undefined;
  const roseFacing = picked ? null : (point?.facing ?? null);
  const rose = useMemo(
    () =>
      roseHour ? loupeRose(rider, roseHour, roseFacing, prefs.units) : null,
    [
      roseHour?.windKn,
      roseHour?.gustKn,
      roseHour?.from,
      roseHour?.daylight,
      !!roseHour,
      rider,
      roseFacing,
      prefs.units,
    ],
  );

  /* ---- the hour past the reader's run: the hand-over, or why no wind ---- */
  const reach = manifest && mapTime ? mapReach(manifest.frames, mapAt) : null;
  const beyondMap = !!reach && !reach.drawn;
  /** Where the reader's run stops: said in the label and in the layers. */
  const reachNote =
    manifest && reach && !reach.drawn
      ? `${manifest.modelName} ${reach.side === "after" ? "ends" : "starts"} ${dayShort(Date.parse(reach.edge))} ${clock(Date.parse(reach.edge))}`
      : null;
  /** The model drawn in its place, by name, once it is drawn or on its way. */
  const handoverName =
    beyondMap && (handing || handoverDue)
      ? (handing?.modelName ??
        MODELS.find((m) => m.id === handoverId)?.name ??
        null)
      : null;
  /**
   * When the hand-over starts (or, before the reader's run, when it stops):
   * the first column of the stretch past the reader's run that the same model
   * owns, so the label names the hour the other model's wind begins, not the
   * reader's last.
   */
  const beyond = reach && !reach.drawn ? reach : null;
  const handoverAt = useMemo(
    () =>
      handoverName && beyond ? handoverStart(strip, mapIndex, beyond) : null,
    [handoverName, beyond?.side, beyond?.edge, mapIndex, strip],
  );
  const handoverWhen =
    handoverAt === null ? "" : `${dayShort(handoverAt)} ${clock(handoverAt)}`;
  // Only where nothing can be handed over: the chip lets the reader ask for
  // the run the scrub bar's column comes from, if it could not be read by itself.
  const reachable =
    beyondMap && !handing && !handoverDue && column
      ? (MODELS.find((m) => m.id === column.model) ?? null)
      : null;

  const spotById = useMemo(
    () => new Map(spots.map((s) => [s.id, s] as const)),
    [spots],
  );
  /** A place's hour at the time the map shows, where it is rated. */
  const hourAt = (id: string) => {
    const hour = hours.get(id)?.[selected];
    return hour?.rating ? hour : null;
  };

  const sources = (
    <>
      <dl className="src-list">
        <div>
          <dt>Wind on the map</dt>
          <dd>
            {manifest?.modelName ?? "HARMONIE"}
            {manifest
              ? `, made from the weather at ${runLabel(manifest.runTime)}`
              : ""}
            {handing
              ? `. For later times: ${handing.modelName}, made from the weather at ${runLabel(handing.runTime)}`
              : ""}
          </dd>
        </div>
        <div>
          <dt>Wind for your stars</dt>
          <dd>{leadText(starsFromAt(rider.starsFrom))}</dd>
        </div>
        <div>
          <dt>Sea depths</dt>
          <dd>EMODnet Bathymetry</dd>
        </div>
        {foilState.manifest && (
          <div>
            <dt>Water depth near the shore</dt>
            <dd>{foilState.manifest.attribution}</dd>
          </div>
        )}
        <div>
          <dt>Coast and places</dt>
          <dd>
            ©{" "}
            <a
              href="https://www.openstreetmap.org/copyright"
              target="_blank"
              rel="noreferrer"
            >
              OpenStreetMap
            </a>
            ,{" "}
            <a href="https://openfreemap.org/" target="_blank" rel="noreferrer">
              OpenFreeMap
            </a>
          </dd>
        </div>
        <div>
          <dt>Waves</dt>
          <dd>
            {WAVE_SOURCE_PREFERENCE.flatMap((id) =>
              waveModels().filter((model) => model.id === id),
            ).map((model) => (
              <span key={model.id} className="src-line">
                {model.credit ?? model.name}
              </span>
            ))}
          </dd>
        </div>
        <div>
          <dt>Tides</dt>
          <dd>
            Marine Institute (CC BY 4.0). In Northern Ireland we work them out
            from the Environment Agency&rsquo;s tide gauges (Open Government
            Licence v3.0) and EOT20 (DGFI-TUM, CC BY 4.0)
          </dd>
        </div>
        {liveOn && (
          <div>
            <dt>Measured wind</dt>
            <dd>
              Met Éireann&rsquo;s weather stations (contains Met Éireann data,
              CC BY 4.0) and the Marine Institute&rsquo;s weather buoys (weather
              buoy data © Marine Institute, CC BY 4.0)
            </dd>
          </div>
        )}
        {layers.rain && (
          <div>
            <dt>Rain</dt>
            <dd>
              Deutscher Wetterdienst&rsquo;s ICON-EU (CC BY 4.0) for the first
              three days, then NOAA&rsquo;s GFS
            </dd>
          </div>
        )}
        {layers.currents && (
          <div>
            <dt>Currents</dt>
            <dd>
              The Marine Institute&rsquo;s NE Atlantic model (CC BY 4.0) and
              published sailing guides. This is a rough guide, so do not rely on
              it for safety
            </dd>
          </div>
        )}
        <div>
          <dt>Satellite photos</dt>
          <dd>{satellite.attribution ?? SATELLITE_ATTRIBUTION}</dd>
        </div>
        <div>
          <dt>Spots</dt>
          <dd>
            Fáilte Ireland (CC BY 4.0), OpenStreetMap (ODbL) and linked guides.
            We have not checked every spot, so check that you can launch there
          </dd>
        </div>
      </dl>
      <p className="ip-small">
        Forecasts can be wrong, especially near hills and headlands. Check{" "}
        <a href="https://www.met.ie/warnings" target="_blank" rel="noreferrer">
          Met Éireann warnings
        </a>{" "}
        and look at the water before you go out. Do not use this map for
        navigation.
      </p>
    </>
  );

  /** The spot a link's name is nearest to, where it names none we have. */
  const meantSpot = useMemo(() => {
    if (missingSpot === null) return null;
    const words = missingSpot.replace(/[-_]+/g, " ");
    return (
      findSpots(spots, words, [])[0] ?? closeSpots(spots, words)[0] ?? null
    );
  }, [missingSpot, spots]);
  const missingStatus =
    missingSpot === null
      ? null
      : `We couldn’t find a spot called “${missingSpot}”.`;
  /** The chart's next model, offered where the one drawn is out of date. */
  const instead =
    CHART_MODELS.find(
      (id) =>
        id !== (mapRun ?? manifest)?.model &&
        models.some((model) => model.id === id && model.available),
    ) ?? null;
  const expiredStatus =
    staleness === "expired"
      ? `The ${(mapRun ?? manifest)?.modelName ?? "wind"} forecast is out of date.${instead ? "" : " Try again later."}`
      : null;
  const status = pendingModel
    ? `Loading ${MODELS.find((m) => m.id === pendingModel)?.name}…`
    : modelError || modelNotice
      ? modelError || modelNotice
      : frameError
        ? frameError
        : (missingStatus ?? expiredStatus);

  /* ---- the ways between the list and the full chart ---- */
  /**
   * The full chart, from the list: the top bar's Chart, the menu's Chart. A
   * step in the history, so Back is the list again. It opens at the hour the
   * cards showed, as the lights beside them did.
   */
  const openChart = () => {
    // Asked for again while it shrinks back to the list (the page is the
    // chart's until it has): it stays, with the chart's address.
    if (pageRef.current === "chart" && !closing.current) return;
    if (panelAt !== selected) selectColumn(panelAt);
    window.history.pushState(
      { fromList: 1 } satisfies ListEntry,
      "",
      CHART_HREF,
    );
    toChart();
  };
  /**
   * The list, from the full chart: the List button, the collapse, Escape,
   * the menu's Spot finder. Back through the steps taken since the list,
   * where the chart was opened from it; else a step on to it.
   */
  const openList = () => {
    if (pageRef.current !== "chart") return;
    const steps = (window.history.state as ListEntry | null)?.fromList;
    if (steps) {
      window.history.go(-steps);
      return;
    }
    window.history.pushState({}, "", FINDER_HREF);
    toList();
  };
  const openListRef = useRef(openList);
  openListRef.current = openList;
  const openChartRef = useRef(openChart);
  openChartRef.current = openChart;
  /**
   * What the menu asks the map to open: Settings over whichever page it is,
   * what the map means, and on the full chart the tour, which is the chart's.
   */
  const answer = useCallback((ask: MapAsk) => {
    if (ask === "settings") return setGuide("settings");
    if (ask === "about") return setInfo("key");
    openChartRef.current();
    setGuide("tour");
  }, []);
  // The site menu's navigation, the same on both and on every page: each row
  // is this bundle's own, in place of a page load.
  const menuGo = useMemo(
    () => ({
      chart: () => openChartRef.current(),
      finder: () => openListRef.current(),
      settings: () => answer("settings"),
      about: () => answer("about"),
      tour: () => answer("tour"),
    }),
    [answer],
  );
  // Asked for by another page's menu: a page load to the home page with the
  // word in its address (`/?about`, SETTINGS_HREF, the old /?customise and
  // /?options), answered now and taken out of the address; or a page over the
  // map, which hands the reader back to it first (src/PagesOverMap.tsx).
  // Settings is open already, from the first render.
  useEffect(() => {
    const asked = mapAsk(location);
    if (asked) {
      const url = new URL(location.href);
      for (const word of [...MAP_ASKS, ...OLD_SETTINGS_PARAMS])
        url.searchParams.delete(word);
      window.history.replaceState(
        window.history.state,
        "",
        url.pathname + tidySearch(url.searchParams) + url.hash,
      );
      if (asked !== "settings") answer(asked);
    }
    const heard = (event: Event) =>
      answer((event as CustomEvent<MapAsk>).detail);
    window.addEventListener(MAP_ASK_EVENT, heard);
    return () => window.removeEventListener(MAP_ASK_EVENT, heard);
  }, [answer]);
  const onToggleStar = useCallback((id: string) => fav.toggle(id), [fav]);
  // A model picked on the list: the rider's from now on, as from the
  // Settings or the spot page, and the map moves to it (above).
  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;
  const onFinderModel = useCallback((id: string) => {
    const was = prefsRef.current;
    if (chosenModel(was.rider.starsFrom) === id) return;
    const next = { ...was, rider: withRiderModel(was.rider, id) };
    setPrefs(next);
    savePrefs(next);
  }, []);
  const onWant = useCallback((ids: readonly string[], scope: string) => {
    setFinderWant(ids);
    setFinderScope(scope);
  }, []);
  const onFinderDrawn = useCallback(() => setFinderDrawn(true), []);
  /** The button between the list and the full chart, at the foot. */
  const onChart = page === "chart";
  // Alone, the list scrolls the page (src/finder/SpotFinder.tsx), and under
  // the full chart it is out of the page's length (src/map.css): how far
  // down it was is kept while it is in the page, and given back to it when
  // it is again.
  const finderUnder = useRef<HTMLDivElement>(null);
  const listScroll = useRef(0);
  useEffect(() => {
    const keep = () => {
      const el = finderUnder.current;
      if (el && getComputedStyle(el).position !== "fixed")
        listScroll.current = window.scrollY;
    };
    window.addEventListener("scroll", keep, { passive: true });
    return () => window.removeEventListener("scroll", keep);
  }, []);
  useLayoutEffect(() => {
    if (!onChart && listScroll.current) window.scrollTo(0, listScroll.current);
  }, [onChart]);
  /**
   * A spot picked in the top bar's search: the map flies to it and it is
   * chosen there. On the chart as a ring pressed is; on the finder its pill
   * turns light, and beside the list its card is outlined and brought into
   * view, or on a phone its peek opens over the map.
   */
  const pickFound = (spot: Spot) => {
    if (pageRef.current === "chart") return selectSpot(spot);
    setNarrowList(false);
    setPeekId(spot.id);
    controls.current?.flyTo(spot);
  };
  // The found spot's card beside the list, once the list has it: outlined
  // and brought into view. The list follows the map, so it may take the
  // flight's end for the card to be there.
  useEffect(() => {
    if (!peekId || !split || page !== "finder") return;
    let tries = 0;
    const timer = window.setInterval(() => {
      const card = cardOf(peekId);
      if (card) {
        document
          .querySelectorAll("[data-spot-card][data-found]")
          .forEach((el) => el.removeAttribute("data-found"));
        card.setAttribute("data-found", "");
        card.scrollIntoView({
          block: "nearest",
          behavior: reducedMotion ? "auto" : "smooth",
        });
      }
      if (card || ++tries > 20) window.clearInterval(timer);
    }, 150);
    return () => window.clearInterval(timer);
  }, [peekId, split, page]);
  // The spot whose card opens over the phone's map kept in sight above it:
  // the map moved up by what the card would hide, once it is at rest.
  useEffect(() => {
    const map = controls.current?.map;
    const spot = peekId && !split ? spotById.get(peekId) : undefined;
    if (!map || !spot || !peekRoom) return;
    const lift = () => {
      const { y } = map.project([spot.lon, spot.lat]);
      const foot =
        map.getContainer().clientHeight - dockRoomRef.current - peekRoom - 40;
      if (y > foot)
        map.panBy([0, y - foot], { duration: reducedMotion ? 0 : 300 });
    };
    if (!map.isMoving()) return lift();
    void map.once("moveend", lift);
    return () => void map.off("moveend", lift);
  }, [peekId, split, peekRoom > 0]);
  // The peek and the found spot let go where they no longer mean anything.
  // A window narrowed from the list beside the map stays on the list.
  const splitWas = useRef(split);
  useEffect(() => {
    if (splitWas.current && !split) setNarrowList(true);
    splitWas.current = split;
    setPeekId(null);
    document
      .querySelectorAll("[data-spot-card][data-found]")
      .forEach((el) => el.removeAttribute("data-found"));
  }, [page, split]);
  /** A found spot's wind and stars at the hour the map shows, where rated. */
  const describeFound = (spot: Spot) => {
    const hour = hourAt(spot.id);
    if (!hour?.rating) return null;
    return (
      <>
        <span>{hourWind(hour)}</span>
        <StarGlyphs
          stars={hour.rating.stars}
          potential={hour.rating.potential}
          size={10}
        />
      </>
    );
  };
  /**
   * The two views of the finder under the width for the list beside the map:
   * a button to the one not shown, List among the map's floating buttons and
   * Map in the list's top bar, at the same place on the screen. The full
   * chart has none: the site menu is the way back from it to the finder.
   */
  const viewSwitch = (
    <Button
      onClick={() => {
        if (narrowList) window.scrollTo(0, 0);
        else setPeekId(null);
        setNarrowList(!narrowList);
      }}
      className="view-switch"
      data-view-switch
      data-view={narrowList ? "map" : "list"}
    >
      {narrowList ? "Map" : "List"}
    </Button>
  );
  /** The search, in the top bar or floating over the full chart. */
  const spotSearch = (folded: boolean) => (
    <SpotSearch
      spots={spots}
      onPick={pickFound}
      describe={describeFound}
      describeLabel="At the time shown"
      // A spot picked here is flown to and chosen on the map, not opened.
      enterLabel="Enter shows it on the map"
      folded={folded}
    />
  );
  // The top bar is the list's. A map that has the whole screen (the full
  // chart, and the finder's map under the width for the list beside it) has
  // its own floating buttons instead (`mapTools`), and the bar is put away
  // under it (map.css), its search and menu with it. It comes back as the
  // chart shrinks back beside the list. With the forecast failed there is no
  // map, and the bar is the page's head again: its menu the way to the rest
  // of the site.
  const mapAlone = !onChart && !split && !narrowList;
  const barTools = (!onChart && !mapAlone) || revealing || failed;
  const topBar = (
    <div
      className="app-bar"
      data-put-away={barTools ? undefined : mapAlone ? "now" : "after"}
    >
      <TopBar
        ref={setBar}
        onHome={openList}
        search={barTools ? spotSearch(false) : undefined}
        actions={!split && !onChart && !failed ? viewSwitch : undefined}
        menu={barTools ? <SiteMenu current="finder" go={menuGo} /> : null}
      />
    </div>
  );
  /**
   * A whole-screen map's buttons, floating over its top: at the left the
   * wordmark on its own pill (it goes home) and the search, a round button;
   * at the right the finder's List or the chart's Layers, and the site menu.
   */
  const mapTools = (onChart || mapAlone) && !failed && (
    <div className="chart-tools" data-chart-tools>
      <div className="ct-start" data-map-wall>
        <a
          href="/"
          className="ct-brand map-float"
          aria-label="wingfoil.ie, the Spot finder"
          onClick={(event) => {
            if (
              event.metaKey ||
              event.ctrlKey ||
              event.shiftKey ||
              event.altKey ||
              event.button !== 0
            )
              return;
            event.preventDefault();
            openList();
          }}
        >
          <Wordmark />
        </a>
        {!revealing && spotSearch(true)}
      </div>
      <div className="ct-end" data-map-wall>
        {onChart ? (
          <Button
            icon
            aria-label="On the map"
            title="On the map"
            aria-haspopup="dialog"
            aria-expanded={layersOpen}
            onClick={() => setLayersOpen(true)}
            data-layers-button
          >
            <LayersGlyph size={18} />
          </Button>
        ) : (
          viewSwitch
        )}
        {onChart && EVENTS_MENU && <EventsMenu at="chart" />}
        {!revealing && (
          <SiteMenu current={onChart ? "chart" : "finder"} go={menuGo} />
        )}
      </div>
    </div>
  );
  const lightLink = (spot: Spot) => spotHref(spot.id, lightColumn?.validTime);
  const leaveTour = () => {
    tourSeen();
    setGuide(null);
  };

  /**
   * Where the chart is: opened out over the whole screen, standing beside
   * the list, or (under the width for that) out of sight behind it.
   */
  // The chart's own layers off beside the list, its names kept. The same
  // object from one render to the next, so the map is not told it again.
  const plainLayers = useMemo(
    () => ({
      ...layers,
      depths: false,
      currents: false,
      // No station's tag: the pills are the spots'.
      live: false,
    }),
    [layers],
  );
  // Which spots are pills: beside the list the cards in view; on the phone's
  // map the best few in view, closer on a narrow screen. On the full chart
  // none: every spot is its rated ring.
  const pills = useMemo<PillMode>(
    () =>
      page === "chart"
        ? { kind: "rings" }
        : split
          ? { kind: "cards" }
          : { kind: "best", gap: PHONE_GAP, field: fieldShown },
    [page, split, fieldShown],
  );
  // The wind beside the list: the Wind field's colour, and no particles.
  const plainWind = useMemo(() => windWith(fieldShown, false), [fieldShown]);
  /** The day the finder shows, and its hours on the map's time picker. */
  const finderDate = finderDates?.day ?? null;
  const finderHours = useMemo(
    () =>
      finderDate ? scrubHours(strip, IRELAND_CENTRE, finderDate, clockNow) : [],
    [strip, finderDate, clockNow],
  );
  // The wind the chart's hours are coloured with: the middle wind of the
  // spots the map shows (of them all, with none in view), so the bar says
  // when it blows where the rider is looking.
  const areaWinds = useMemo(() => {
    const inView = mapView
      ? spots.filter(
          (s) =>
            s.lon >= mapView.west &&
            s.lon <= mapView.east &&
            s.lat >= mapView.south &&
            s.lat <= mapView.north,
        )
      : [];
    return areaWind(
      hours,
      (inView.length ? inView : spots).map((s) => s.id),
      strip.length,
    );
  }, [hours, version, mapView, spots, strip]);
  /**
   * An hour of the finder's day, picked on the map's time picker or on the
   * card over a phone's map: the cards and the map share it. Not urgent: the
   * picker's thumb moves on its own, and the page draws the hour once it can.
   */
  const pickFinderHour = useCallback(
    (time: number) => startTransition(() => setFinderPicked(time)),
    [],
  );
  const hourSaid = useCallback(
    (time: number) => hourWords(time, clockNow),
    [clockNow],
  );
  /** The finder's map dock: its field's button and legend, and the day's hours. */
  const mapDock = (side?: React.ReactNode) => (
    <MapDock
      onRoom={onDockRoom}
      side={side}
      field={fieldShown}
      waveUnits={prefs.waveUnits}
      units={prefs.units}
      offered={offered}
      note={legendNote}
      onField={chooseField}
      keyStays={split}
    >
      {finderShown !== null && finderHours.length > 1 && (
        <DayScrub
          hours={finderHours}
          time={finderShown}
          now={clockNow}
          onPick={pickFinderHour}
          valueText={hourSaid}
          days={
            !split &&
            finderDates && (
              <DaySteps
                dates={finderDates.dates}
                day={finderDates.day}
                now={clockNow}
                onDay={(date) => {
                  setFinderDay(date);
                  setFinderPicked(null);
                }}
              />
            )
          }
        />
      )}
    </MapDock>
  );
  /** Under the width for the list beside the map: the map, or the list. */
  const narrow = !onChart && !split;
  const listShown = !onChart && (split || narrowList);
  const mode = onChart
    ? "full"
    : split
      ? panelBox
        ? "panel"
        : "hidden"
      : narrowList
        ? "hidden"
        : "map";
  const skip = onChart ? SKIP.chart : SKIP.list;
  // The spot open on the full chart: the scrub bar shows its forecast
  // (src/ScrubBar.tsx `place`), so the chart has no card of its own for it.
  const openSpot =
    onChart && !picked && point && focusId === point.id ? point : null;
  // The spot a peek is open on, or the chart's bar shows, read for itself where the list
  // has not read it (a spot in view past the list's thirty, or on the chart).
  const peekTarget =
    openSpot ?? (!onChart && !split && peekId ? spotById.get(peekId) : null);
  const peekSpots = useMemo(
    () => (peekTarget ? [peekTarget] : []),
    [peekTarget?.id],
  );
  const peekReadings = useReadings(peekSpots, axis);
  const tableSpot = openSpot;
  const tableReadings = tableSpot
    ? (finderReadings.get(tableSpot.id) ?? peekReadings.get(tableSpot.id))
    : undefined;
  const stripTimes = useMemo(() => strip.map((c) => c.time), [strip]);
  const scrubTable = useMemo(
    () =>
      onChart && (tableSpot || picked) && pointHours?.length
        ? {
            times: stripTimes,
            hours: pointHours,
            readings: tableSpot ? (tableReadings ?? null) : null,
            units: prefs.units,
            waveUnits: prefs.waveUnits,
          }
        : null,
    [
      onChart,
      tableSpot?.id,
      picked,
      pointHours,
      tableReadings,
      stripTimes,
      prefs.units,
      prefs.waveUnits,
    ],
  );
  const scrubPlace = scrubTable
    ? {
        name: tableSpot ? tableSpot.name : (picked?.name ?? ""),
        where: tableSpot?.county ? `Co. ${tableSpot.county}` : undefined,
        href: tableSpot ? lightLink(tableSpot) : undefined,
        table: scrubTable,
        onClose: closeDock,
      }
    : null;
  /**
   * The spot nearest the rider, named over the map after a press of the
   * locate button where no list says it, until they close it or press again.
   */
  const nearYou = useMemo(
    () =>
      riderAt && locatePresses > nearClosed
        ? (nearestSpots(spots, riderAt, 1)[0] ?? null)
        : null,
    [riderAt, locatePresses, nearClosed, spots],
  );
  /** A spot's card over the phone's map, at the hour the map is at. */
  const peekOf = (spot: Spot) => (
    <Suspense fallback={null}>
      <SpotPeek
        key={spot.id}
        spot={spot}
        row={hours.get(spot.id)}
        strip={strip}
        readings={
          finderReadings.get(spot.id) ??
          peekReadings.get(spot.id) ??
          NOTHING_READ
        }
        picked={finderPicked}
        shown={lightColumn?.time ?? clockNow}
        roseAt={lightColumn ? lightAt : null}
        now={clockNow}
        rider={rider}
        units={prefs.units}
        waveUnits={prefs.waveUnits}
        starred={starred.includes(spot.id)}
        onToggleStar={() => onToggleStar(spot.id)}
        onPick={pickFinderHour}
        onRoom={setPeekRoom}
        onClose={() => setPeekId(null)}
      />
    </Suspense>
  );
  const peekSpot = narrow && peekId ? spotById.get(peekId) : undefined;
  const skipTo = (event: React.MouseEvent) => {
    event.preventDefault();
    const to = document.querySelector<HTMLElement>(skip.to);
    if (!to) return;
    // A box the keys do not stop on still takes the focus from here.
    if (!to.hasAttribute("tabindex") && to.tabIndex < 0) to.tabIndex = -1;
    to.focus();
  };
  const shell = (
    <div
      className={`app-shell${phone ? " is-phone" : ""}${focusId ? " is-focus" : ""}`}
      data-view={page}
      data-chart={mode}
      data-narrow={narrow ? (narrowList ? "list" : "map") : undefined}
      style={
        {
          ...(panelBox && {
            "--panel-top": `${panelBox.top}px`,
            "--panel-left": `${panelBox.left}px`,
            "--panel-width": `${panelBox.width}px`,
            "--panel-height": `${panelBox.height}px`,
          }),
        } as React.CSSProperties
      }
    >
      {!failed && (
        <Button
          variant="outline"
          size="sm"
          href="#"
          className="skip-link"
          data-skip-link
          onClick={skipTo}
        >
          {skip.label}
        </Button>
      )}
      {failed ? (
        <>
          {topBar}
          <main className="forecast-failed">
            <Empty
              as="h1"
              wide
              alert
              title="We couldn’t load the forecast"
              actions={
                <>
                  <Button variant="primary" onClick={() => location.reload()}>
                    Try again
                  </Button>
                  <Button variant="quiet" href="/spot">
                    All spots
                  </Button>
                </>
              }
            >
              <p className="m-0">
                Check your internet connection. If it is working, try again in a
                few minutes.
              </p>
            </Empty>
          </main>
        </>
      ) : (
        <>
          {topBar}
          {/* The list, always there: under the full chart it waits, as it
            was, for the way back to it. */}
          <div
            className="finder-under"
            ref={finderUnder}
            data-shown={listShown || revealing || undefined}
            inert={!listShown || undefined}
            aria-hidden={!listShown || undefined}
          >
            {finderSeen.current && (
              <Suspense fallback={null}>
                <SpotFinder
                  spots={spots}
                  hours={hours}
                  version={version}
                  strip={strip}
                  now={clockNow}
                  starred={starred}
                  onToggleStar={onToggleStar}
                  rider={rider}
                  units={prefs.units}
                  waveUnits={prefs.waveUnits}
                  onWant={onWant}
                  beside={split}
                  mapped={!split}
                  chosenDay={finderDay}
                  onChosenDay={setFinderDay}
                  onDays={setFinderDates}
                  view={panelView}
                  onHover={hoverCard}
                  onInView={setCardsSeen}
                  onReadings={setFinderReadings}
                  onShown={setFinderShown}
                  picked={finderPicked}
                  onPick={setFinderPicked}
                  locate={locatePresses}
                  onPlace={setRiderAt}
                  onDrawn={onFinderDrawn}
                  onScreen={!onChart}
                  model={chosenModel(rider.starsFrom)}
                  onModel={onFinderModel}
                  stations={windObs?.stations ?? null}
                />
              </Suspense>
            )}
          </div>
          <main
            className="workspace"
            ref={workspace}
            data-chart={mode}
            inert={mode === "hidden" || undefined}
            aria-hidden={mode === "hidden" || undefined}
          >
            <section
              className="map-panel"
              aria-label={
                onChart ? "Wind chart" : "The chart, at the spots on the list"
              }
            >
              {!onChart && split && (
                <div className="panel-tools">
                  <div
                    className="zbox chart-box"
                    role="group"
                    aria-label="Zoom"
                    data-map-wall
                  >
                    <Button
                      variant="quiet"
                      size="sm"
                      icon
                      aria-label="Zoom in"
                      title="Zoom in"
                      onClick={() => controls.current?.zoomIn()}
                    >
                      +
                    </Button>
                    <Button
                      variant="quiet"
                      size="sm"
                      icon
                      aria-label="Zoom out"
                      title="Zoom out"
                      onClick={() => controls.current?.zoomOut()}
                    >
                      −
                    </Button>
                  </div>
                  {mapDock()}
                  {"geolocation" in navigator && (
                    <div className="zbox chart-box panel-locate" data-map-wall>
                      <Button
                        variant="quiet"
                        size="sm"
                        icon
                        aria-label="Use my location"
                        title="Use my location"
                        onClick={() => setLocatePresses((n) => n + 1)}
                        data-locate
                      >
                        <LocateFixed
                          size={16}
                          strokeWidth={1.75}
                          aria-hidden="true"
                        />
                      </Button>
                    </div>
                  )}
                  {EVENTS_MENU && <EventsMenu at="panel" />}
                </div>
              )}
              {mapTools}
              {/* After the boxes: the keys reach the search, the Layers and
                the menu before the lights. One map, made once and never
                taken down: beside the list it shows the cards in view as
                pills and every other spot as a bead, at the cards' hour, with
                no loupe and no scrub bar. */}
              {mapWanted && (
                <Suspense fallback={null}>
                  <WindMap
                    frame={mapDraws ? frame : null}
                    spots={spots}
                    lights={lights}
                    named={onChart ? named : NO_NAMES}
                    lightLabel={lightLabel}
                    hour={lightColumn ? clock(lightColumn.time) : null}
                    selectedId={
                      onChart ? (picked ? null : (point?.id ?? null)) : peekId
                    }
                    focus={
                      onChart && focusAt
                        ? { lon: focusAt.lon, lat: focusAt.lat }
                        : null
                    }
                    focusStyle={focusStyle}
                    units={prefs.units}
                    rose={onChart ? rose : null}
                    picked={
                      onChart && picked
                        ? {
                            lon: picked.lon,
                            lat: picked.lat,
                            name: picked.name,
                            wind: pickedWind,
                          }
                        : null
                    }
                    you={
                      riderAt ? { lon: riderAt.lon, lat: riderAt.lat } : null
                    }
                    plain={!onChart}
                    readings={readings}
                    covered={() => !!document.querySelector(OVER_THE_CHART)}
                    onPick={tapChart}
                    // Beside the list the map is plain but for its field: the
                    // coloured wind, the rain, or with neither the shallows'
                    // glow, and the names.
                    wind={onChart ? wind : plainWind}
                    layers={onChart ? layers : plainLayers}
                    foil={foilViews}
                    currents={onChart ? currents.features : null}
                    rain={rain.view}
                    waves={waves.view}
                    satellite={onChart ? satellite.image : null}
                    reducedMotion={reducedMotion}
                    // Clear of the scrub bar and of the map's dock over it,
                    // so a fitted spot never lands under either.
                    // Under the width for the list, over the switch above it too.
                    bottomInset={
                      narrow
                        ? dockRoom + 48 + peekRoom
                        : Math.max(barShown ? dockHeight : 0, dockRoom)
                    }
                    phone={phone}
                    onSelect={pressLight}
                    onBestPills={setBestPillIds}
                    pills={pills}
                    onHoverSpot={hoverLight}
                    onOpenPage={(place) =>
                      window.location.assign(
                        "id" in place
                          ? lightLink(place)
                          : pointHref(place.lat, place.lon, column?.validTime),
                      )
                    }
                    onMade={() => setMapMade(true)}
                    onReady={(c) => {
                      controls.current = c;
                      setMapReady(!!c);
                    }}
                    onTilesFailed={(failed) =>
                      recoverRun(failed.model, failed.run)
                    }
                  />
                </Suspense>
              )}
              {EVENTS_MENU && mapReady && lightColumn && (
                <Suspense fallback={null}>
                  <MapEvents
                    map={controls.current!.map}
                    time={lightColumn.time}
                    spotId={onChart ? (openSpot?.id ?? null) : peekId}
                    reading={(id) => lightWords(lights.get(id))}
                    spotLink={(id) => spotHref(id, lightColumn.validTime)}
                    onArrive={goToEvent}
                  />
                </Suspense>
              )}
              {FEATURES.sessions && mapReady && layers.sessions && (
                <Suspense fallback={null}>
                  <SharedSessions
                    map={controls.current!.map}
                    reducedMotion={reducedMotion}
                  />
                </Suspense>
              )}
              {onChart && (status || (loading && frame)) && (
                <div
                  className={`frame-status chart-box${modelError || frameError ? " is-error" : ""}`}
                  role="status"
                >
                  <span>
                    {status ??
                      `Loading ${mapRun && mapTime && !handoverDue ? timeLabel(mapRun.frames[requestedIndex].validTime) : "wind"}…`}
                  </span>
                  {pendingModel && (
                    <Button
                      variant="soft"
                      size="sm"
                      onClick={() => {
                        modelRequest.current?.abort();
                        // A pick in Layers cancelled: the chart's choice goes
                        // back to the model drawn. The switch made on opening
                        // the chart changes nobody's choice.
                        if (
                          chartPick.current === pendingModel &&
                          manifest &&
                          isChartModel(manifest.model)
                        )
                          setChartModel(manifest.model);
                        chartPick.current = null;
                        setPendingModel(null);
                      }}
                    >
                      Cancel
                    </Button>
                  )}
                  {frameError && !pendingModel && (
                    <Button
                      variant="soft"
                      size="sm"
                      onClick={() => setRetry((v) => v + 1)}
                    >
                      Retry
                    </Button>
                  )}
                  {instead && status === expiredStatus && (
                    <Button
                      variant="soft"
                      size="sm"
                      onClick={() => pickChartModel(instead)}
                      data-instead={instead}
                    >
                      Use {CHART_MODEL_NAMES[instead]}
                    </Button>
                  )}
                  {meantSpot && status === missingStatus && (
                    <Button
                      variant="soft"
                      size="sm"
                      href={mapSpotHref(meantSpot.id)}
                      data-meant-spot={meantSpot.id}
                    >
                      {meantSpot.name}
                    </Button>
                  )}
                  {(modelError ||
                    modelNotice ||
                    (missingStatus !== null && status === missingStatus)) && (
                    <Button
                      variant="quiet"
                      size="sm"
                      icon
                      aria-label="Dismiss"
                      onClick={() => {
                        setModelError("");
                        setModelNotice("");
                        setMissingSpot(null);
                      }}
                    >
                      <X size={14} strokeWidth={1.75} aria-hidden="true" />
                    </Button>
                  )}
                </div>
              )}
              {onChart && (
                <div
                  className={`map-footer${barShown ? "" : " is-bare"}`}
                  ref={dock}
                >
                  {/* The small print and the field's legend ride over the
                  scrub bar's top edge, in their own layout: never a frame
                  behind it (map.css). */}
                  <div className="map-print" data-map-wall>
                    <InfoPop label="Where our data comes from" wide tone="ink">
                      {sources}
                    </InfoPop>
                    {/* The model drawn, by name, and the way to choose
                    another: pressed, the platform's own list of the chart's
                    models. */}
                    <Select
                      aria-label="Forecast model for the map"
                      title="Forecast model for the map"
                      value={prefs.chartModel}
                      onChange={(event) => {
                        if (isChartModel(event.target.value))
                          pickChartModel(event.target.value);
                      }}
                      data-map-model-pick
                      face={
                        <span
                          className={buttonStyles({
                            variant: "quiet",
                            size: "xs",
                            className: "map-model",
                          })}
                          data-map-model
                          data-run-state={staleness}
                          data-reach={
                            handoverName
                              ? "handover"
                              : reachNote
                                ? "beyond"
                                : undefined
                          }
                        >
                          {handoverName ? (
                            // "ECMWF on the map from Sat 09:00"; on a phone, where
                            // the spot's tools stand beside it, "ECMWF from Sat 09:00".
                            <>
                              {handoverName}
                              <span className="map-model-more">
                                {" "}
                                on the map
                              </span>
                              {` ${beyond?.side === "before" ? "until" : "from"} ${handoverWhen}`}
                            </>
                          ) : reachNote ? (
                            <>
                              {reachNote}
                              <span className="map-model-more">
                                {" "}
                                · no wind forecast
                              </span>
                            </>
                          ) : (
                            (manifest?.modelName ?? "")
                          )}
                          {staleness === "expired"
                            ? " · out of date"
                            : staleness === "stale"
                              ? " · not the latest"
                              : ""}
                          <ChevronDown
                            size={11}
                            strokeWidth={2}
                            aria-hidden="true"
                          />
                        </span>
                      }
                    >
                      {CHART_MODELS.map((id) => (
                        <option key={id} value={id}>
                          {CHART_MODEL_NAMES[id]}
                        </option>
                      ))}
                    </Select>
                  </div>
                  {fieldShown !== "none" && (
                    <div className="chart-legend" data-map-wall>
                      <MapScales
                        field={fieldShown}
                        note={legendNote}
                        waveUnits={prefs.waveUnits}
                        units={prefs.units}
                      />
                    </div>
                  )}
                  {barShown && (
                    <ScrubBar
                      columns={strip}
                      selected={selected}
                      onSelect={(at) => selectColumn(at)}
                      now={clockNow}
                      nightHours={prefs.nightHours}
                      reachable={reachable}
                      place={scrubPlace}
                      wind={areaWinds}
                      onShowOnMap={() =>
                        reachable && column
                          ? pickChartModel(reachable.id, column.validTime)
                          : undefined
                      }
                    />
                  )}
                </div>
              )}
            </section>
          </main>
          {narrow && (
            <div
              className="narrow-foot"
              data-narrow-foot={narrowList ? "list" : "map"}
              style={
                {
                  "--nf-room": `${dockRoom}px`,
                  "--nf-peek": `${peekRoom}px`,
                } as React.CSSProperties
              }
            >
              {!narrowList && peekSpot && peekOf(peekSpot)}
              {!narrowList && nearYou && !peekSpot && (
                <div className="near-you map-float" role="status" data-near-you>
                  <Link href={lightLink(nearYou.spot)}>
                    {nearYou.spot.name}
                  </Link>
                  <span>{Math.max(1, Math.round(nearYou.km))} km from you</span>
                  <Button
                    variant="quiet"
                    size="sm"
                    icon
                    aria-label="Close"
                    onClick={() => setNearClosed(locatePresses)}
                  >
                    <X size={14} strokeWidth={1.75} aria-hidden="true" />
                  </Button>
                </div>
              )}
              {!narrowList &&
                mapDock(
                  <>
                    {EVENTS_MENU && <EventsMenu at="dock" />}
                    {"geolocation" in navigator && (
                      <Button
                        variant="quiet"
                        icon
                        className="md-round map-float"
                        aria-label="Use my location"
                        title="Use my location"
                        onClick={() => setLocatePresses((n) => n + 1)}
                        data-locate
                        data-map-wall
                      >
                        <LocateFixed
                          size={18}
                          strokeWidth={1.75}
                          aria-hidden="true"
                        />
                      </Button>
                    )}
                  </>,
                )}
            </div>
          )}
        </>
      )}
      {syncAccount && (
        <Suspense fallback={null}>
          <AccountRider />
        </Suspense>
      )}
      {settingsShown && (
        <Suspense fallback={null}>
          <Settings
            open={guide === "settings"}
            prefs={prefs}
            models={models.filter((model) => model.entry.kind === "wind")}
            week={settingsWeek}
            onClose={() => setGuide(null)}
            onSave={(next) => {
              changePrefs(next);
              if (next.starsUpdatedAt !== prefs.starsUpdatedAt)
                announcePrefs("device");
              setGuide(null);
            }}
          />
        </Suspense>
      )}
      {guide && guide !== "settings" && (
        <Suspense fallback={null}>
          {guide === "tour" ? (
            <Tour
              phone={phone}
              spot={picked ? null : (point?.id ?? null)}
              onSpot={(id) => {
                const spot = id && spotById.get(id);
                if (spot) showSpot(spot);
                else hideDock();
              }}
              focusStyle={focusStyle}
              onFocusStyle={setFocusStyle}
              onEnd={(customise) => {
                tourSeen();
                setGuide(customise ? "settings" : null);
              }}
            />
          ) : (
            mapReady &&
            onChart &&
            !chosen && (
              <TourPrompt onTour={() => setGuide("tour")} onNo={leaveTour} />
            )
          )}
        </Suspense>
      )}
      {!failed && gustDue && FEATURES.gust && page === "chart" && (
        <Suspense fallback={null}>
          <Companion
            context={{
              spot:
                point && !picked ? { id: point.id, name: point.name } : null,
              time: selectedTime,
              rider: prefs.rider,
            }}
            onAction={companionAction}
            onRiderSaved={(r) =>
              changePrefs({
                ...prefs,
                rider: parseRider({ ...prefs.rider, ...r }),
              })
            }
            // Over the scrub bar and the small print over its edge.
            launcherBottom={dockHeight + 48}
            panelBottom={dockHeight + 12}
          />
        </Suspense>
      )}
      {layersShown && (
        <LayersSheet
          open={layersOpen}
          onClose={() => setLayersOpen(false)}
          field={fieldShown}
          offered={offered}
          onField={chooseField}
          model={prefs.chartModel}
          onModel={(id) => pickChartModel(id)}
          starsModel={
            MODELS.find((m) => m.id === riderModel)?.name ?? riderModel
          }
          starsChoice={choiceName(chosenModel(rider.starsFrom))}
          waveModel={prefs.chartWaveModel}
          onWaveModel={chooseChartWaveModel}
          switches={layerSwitches({
            wind,
            onWind: chooseWind,
            layers,
            onLayersChange: (next) => chooseLayers({ ...layers, ...next }),
            focusStyle,
            onFocusStyle: chooseFocusStyle,
            notes: { currents: currents.note },
          })}
          shown={[
            ...(FEATURES.sessions
              ? [
                  {
                    id: "sessions",
                    name: "Sessions",
                    on: layers.sessions,
                    press: () =>
                      chooseLayers({ ...layers, sessions: !layers.sessions }),
                    note: "Riders who shared one in the last 24 hours",
                  },
                ]
              : []),
            ...(FEATURES.events
              ? [
                  {
                    id: "events",
                    name: "Events",
                    on: onMap.events,
                    press: () => changeMapEvents({ events: !onMap.events }),
                  },
                ]
              : []),
            ...(FEATURES.lostFound
              ? [
                  {
                    id: "lost-found",
                    name: "Lost and found",
                    on: onMap.lostFound,
                    press: () =>
                      changeMapEvents({ lostFound: !onMap.lostFound }),
                  },
                ]
              : []),
          ]}
          satellite={layers.satellite}
          onSatellite={chooseSatellite}
          onZoom={(by) =>
            by > 0 ? controls.current?.zoomIn() : controls.current?.zoomOut()
          }
        />
      )}
      {infoShown && (
        <Suspense fallback={null}>
          <MapInfo
            at={infoShown}
            open={info !== null}
            onClose={() => setInfo(null)}
            scale={scale}
            rider={rider}
            starsFrom={starsFromAt(rider.starsFrom)}
            blendModels={prefs.blendModels}
            spotId={picked ? null : (point?.id ?? null)}
            foil={{
              on: layers.foil,
              far: foilFar,
              area: foilArea,
              station: foilStation,
              tide: foilArea ? (foilTides[foilArea.id]?.water ?? null) : null,
              sea: foilArea?.level
                ? (foilTides[foilArea.id]?.sea ?? null)
                : null,
              when:
                foilTime !== null
                  ? `${dayShort(foilTime)} ${clock(foilTime)}`
                  : "",
              readout: foilProbeText,
              error: foilState.error,
              floor: foilState.manifest?.floorMetres,
            }}
            rain={{ on: layers.rain, line: rainLine }}
            waves={{
              on: fieldShown === "waves",
              line: wavesLine,
              units: prefs.waveUnits,
              model: waveModel,
            }}
            sources={sources}
            satellite={satellite.note}
            satelliteError={satellite.error}
            satelliteTides={satellite.station}
          />
        </Suspense>
      )}
    </div>
  );
  // The "?"s by the stars, in the panel, open the dialog too.
  return shell;
}
