import {
  Fragment,
  Suspense,
  lazy,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { Button } from "../ui/Button";
import { ReadingGlyph } from "../shared/web/readingGlyphs";
import { Dialog } from "../ui/Dialog";
import { StarGlyphs } from "../ui/StarGlyphs";
import { Wordmark } from "../ui/Wordmark";
import { MODEL_CATALOG, modelHue } from "../force5/src/catalog";
import { DEPTHS } from "../force5/src/chartStyle";
import { BLEND_MODEL, leadOrder, type StarsFrom } from "../force5/src/lead";
import {
  SATELLITE_TIDES_NOTE,
  satelliteTidesLine,
} from "../force5/src/satellite";
import { STARS_HREF } from "../force5/src/siteNav";
import type { WaveUnits } from "../force5/src/units";
import type { WaveFrameModel } from "../force5/src/waveFrames";
import { windBand, type Rider } from "../force5/src/stars";
import { windColor } from "../force5/src/weather";
import {
  AboutGlyph,
  ColouredWindGlyph,
  CurrentsGlyph,
  HighTideGlyph,
  LoupeGlyph,
  LowTideGlyph,
  NamesGlyph,
  ParticlesGlyph,
  ReliefGlyph,
  SatelliteGlyph,
  SoundingsGlyph,
  SourcesGlyph,
  StarGlyph,
  TidalDepthGlyph,
  TintsGlyph,
} from "./chartGlyphs";
import FoilLegend from "./FoilLegend";
import { KnotScale } from "./KnotScale";
import { RainScale, SkyScale, WaveScale } from "./RainScale";
import type { InfoSection } from "./mapInfoContext";
import { riderLine } from "./riderLine";
import "./mapInfo.css";

/** The Currents layer's key, its own chunk: few readers open it. */
const CurrentsKey = lazy(() => import("./CurrentsKey"));

interface Part {
  id: InfoSection;
  /** Its name in the rail, and its heading. */
  name: string;
  /** Its name on a phone's tab. */
  short: string;
  glyph: (size: number) => ReactNode;
  /** A rule above it in the rail: the chart, its layers, the small print. */
  rule?: boolean;
}

const PARTS: readonly Part[] = [
  {
    id: "key",
    name: "The map’s key",
    short: "Key",
    glyph: (size) => <LoupeGlyph size={size} />,
  },
  {
    id: "stars",
    name: "Stars",
    short: "Stars",
    glyph: (size) => <StarGlyph size={size} />,
  },
  {
    id: "wind",
    name: "Wind & gusts",
    short: "Wind",
    glyph: (size) => <ReadingGlyph of="wind" size={size} strokeWidth={1.5} />,
  },
  {
    id: "blend",
    name: "The blend & models",
    short: "Blend",
    glyph: (size) => <ReadingGlyph of="models" size={size} strokeWidth={1.5} />,
  },
  {
    id: "foil",
    name: "Tidal depth",
    short: "Tidal",
    glyph: (size) => <TidalDepthGlyph size={size} />,
    rule: true,
  },
  {
    id: "currents",
    name: "Currents",
    short: "Currents",
    glyph: (size) => <CurrentsGlyph size={size} />,
  },
  {
    id: "waves",
    name: "Waves",
    short: "Waves",
    glyph: (size) => <ReadingGlyph of="waves" size={size} strokeWidth={1.5} />,
  },
  {
    // The Weather field: the sky and the rain over it. Its id is the rain's
    // from before the sky was drawn, so the links to it still open it.
    id: "rain",
    name: "Weather",
    short: "Weather",
    glyph: (size) => <ReadingGlyph of="sky" size={size} strokeWidth={1.5} />,
  },
  {
    id: "satellite",
    name: "Satellite",
    short: "Satellite",
    glyph: (size) => <SatelliteGlyph size={size} />,
  },
  {
    id: "sources",
    name: "Sources & credits",
    short: "Sources",
    glyph: (size) => <SourcesGlyph size={size} />,
    rule: true,
  },
  {
    id: "about",
    name: "About",
    short: "About",
    glyph: (size) => <AboutGlyph size={size} />,
  },
];

/** The part's panel, by id: what a deep link and a test look for. */
const panelId = (id: InfoSection) => `map-info-${id}`;

export interface MapInfoProps {
  at: InfoSection;
  /** False while it fades out, once shut. */
  open?: boolean;
  onClose: () => void;
  scale: string;
  rider: Rider;
  /** The rider's model, which the stars rate, and ECMWF past its run. */
  starsFrom: StarsFrom;
  /** The models the blend lays over each other (the display options). */
  blendModels: readonly string[];
  /** The open spot, for the stars page's worked example. */
  spotId: string | null;
  /** The tidal-depth key's readings (src/FoilLegend.tsx). */
  foil: Parameters<typeof FoilLegend>[0];
  /**
   * The Weather field, the sky and the rain: whether it is on, and what it
   * draws at the hour shown (or why it draws nothing there).
   */
  rain?: { on: boolean; line: string | null };
  /**
   * The Waves field: whether it is on, what it draws at the hour shown (or
   * why it draws nothing there), and the wave model it draws (ECMWF's when
   * none is named, as src/useWaves.ts reads).
   */
  waves?: {
    on: boolean;
    line: string | null;
    units?: WaveUnits;
    model?: WaveFrameModel;
  };
  sources: ReactNode;
  /** "Satellite: high tide (≈4.6 m)" while the image is on, else null. */
  satellite?: string | null;
  /** Why the image is not drawn, when it was asked for and could not be. */
  satelliteError?: string | null;
  /** The images' tides at the station nearest the map's centre, once known. */
  satelliteTides?: { name: string; high: number; low: number } | null;
}

/**
 * Everything the map explains, behind "About the map" in the site menu: what
 * its marks mean, how the stars are given, the wind and the blend, each
 * layer's key, where it all comes from, and who we are. A rail of glyphs down
 * the left, the chosen part beside it; on a phone the rail is a row of tabs
 * over it. One dialog over the blurred chart, so none of it sits on the map,
 * in a chunk of its own fetched when it first opens. A "?" by the stars, or
 * a layer's "i" in Layers, opens it at its own part.
 */
export default function MapInfo({
  at,
  open = true,
  onClose,
  scale,
  rider,
  starsFrom,
  blendModels,
  spotId,
  foil,
  rain = { on: false, line: null },
  waves = { on: false, line: null },
  sources,
  satellite = null,
  satelliteError = null,
  satelliteTides = null,
}: MapInfoProps) {
  const asked = PARTS.some((part) => part.id === at) ? at : "key";
  const [shown, setShown] = useState<InfoSection>(asked);
  // Opened again (or at another part) while still mounted, as it is for the
  // fade after closing: it opens where it is asked to, not where it was left.
  const [opened, setOpened] = useState({ at, open });
  if (opened.at !== at || opened.open !== open) {
    setOpened({ at, open });
    if (open) setShown(asked);
  }
  const tabs = useRef<Partial<Record<InfoSection, HTMLButtonElement | null>>>(
    {},
  );
  const main = useRef<HTMLDivElement>(null);
  const ids = useId();
  const part = PARTS.find((p) => p.id === shown)!;

  const choose = (id: InfoSection, focus = false) => {
    setShown(id);
    main.current?.scrollTo?.(0, 0);
    if (focus) tabs.current[id]?.focus();
  };
  // The rail is one stop for Tab; the arrows move along it, either way, as
  // it stands down the side or across the top.
  const arrows = (event: KeyboardEvent) => {
    const index = PARTS.findIndex((p) => p.id === shown);
    const step = {
      ArrowDown: 1,
      ArrowRight: 1,
      ArrowUp: -1,
      ArrowLeft: -1,
    }[event.key];
    const to =
      event.key === "Home"
        ? 0
        : event.key === "End"
          ? PARTS.length - 1
          : step === undefined
            ? null
            : (index + step + PARTS.length) % PARTS.length;
    if (to === null) return;
    event.preventDefault();
    choose(PARTS[to].id, true);
  };

  const body: Record<InfoSection, () => ReactNode> = {
    key: () => <MapKey scale={scale} />,
    stars: () => (
      <StarsPart rider={rider} starsFrom={starsFrom} spotId={spotId} />
    ),
    wind: () => <WindPart />,
    blend: () => <BlendPart starsFrom={starsFrom} models={blendModels} />,
    foil: () => (
      <>
        <p className="mi-lede">
          How deep the water is at the hour shown, so you can see where the mast
          would touch down.
        </p>
        <h4>
          The colours <small>depth at this tide</small>
        </h4>
        <FoilLegend {...foil} />
      </>
    ),
    currents: () => (
      <>
        <p className="mi-lede">
          The tidal streams and the sea&rsquo;s surface current: which way the
          water runs, and how hard, at the hour shown.
        </p>
        <Suspense fallback={<p>Loading…</p>}>
          <CurrentsKey />
        </Suspense>
      </>
    ),
    waves: () => <WavesPart {...waves} />,
    rain: () => <WeatherPart {...rain} />,
    satellite: () => (
      <SatellitePart
        line={satellite}
        error={satelliteError}
        tides={satelliteTides}
      />
    ),
    sources: () => (
      <>
        <p className="mi-lede">Where it all comes from.</p>
        <div className="mi-sources">{sources}</div>
      </>
    ),
    about: () => <AboutPart />,
  };

  return (
    <Dialog
      open={open}
      title="About the map"
      size="wide"
      className="map-info"
      onClose={onClose}
    >
      <div
        className="mi-nav"
        role="tablist"
        aria-label="About the map"
        aria-orientation="vertical"
        onKeyDown={arrows}
      >
        {PARTS.map((p) => (
          <Fragment key={p.id}>
            {p.rule && <hr />}
            <Button
              ref={(el: HTMLButtonElement | null) => {
                tabs.current[p.id] = el;
              }}
              variant="quiet"
              className="mi-tab"
              role="tab"
              // Named whole on a phone too, where the tab shows its short name.
              aria-label={p.name}
              id={`${ids}-${p.id}`}
              aria-selected={p.id === shown}
              aria-controls={panelId(p.id)}
              tabIndex={p.id === shown ? 0 : -1}
              onClick={() => choose(p.id)}
            >
              {p.glyph(18)}
              <span className="mi-name">{p.name}</span>
              <span className="mi-short" aria-hidden="true">
                {p.short}
              </span>
            </Button>
          </Fragment>
        ))}
      </div>
      <div
        ref={main}
        className="mi-main"
        role="tabpanel"
        id={panelId(shown)}
        aria-labelledby={`${ids}-${shown}`}
        tabIndex={0}
      >
        <h3>{part.name}</h3>
        {body[shown]()}
      </div>
    </Dialog>
  );
}

/** A mark beside its name and a line on it. */
function Key({
  mark,
  name,
  children,
}: {
  mark: ReactNode;
  name: string;
  children: ReactNode;
}) {
  return (
    <li>
      <span className="mi-spec">{mark}</span>
      <span>
        <b>{name}</b>
        <span>{children}</span>
      </span>
    </li>
  );
}

/**
 * The chart's ring for a spot, as the chart draws it (force5/src/lights.ts):
 * three stars' purple, the figure, and the arrow blowing downwind.
 */
function RingMark() {
  return (
    <svg
      className="mi-ring lt-key s3"
      viewBox="-11 -23 22 32"
      width="22"
      height="32"
      aria-hidden="true"
    >
      <path className="lt-arrow" d="M0 -9.6V-20.5M-3.4 -16.6L0 -21L3.4 -16.6" />
      <circle className="lt-ring" r="7.6" />
      <text className="lt-n" y="3.4" textAnchor="middle">
        3
      </text>
    </svg>
  );
}

/** What the lights, the loupe, the depths and the chart's symbols mean. */
function MapKey({ scale }: { scale: string }) {
  return (
    <>
      <p className="mi-lede">
        Every mark on the chart, in the chart&rsquo;s own symbols.{" "}
        <span className="mi-fig">{scale}</span>
      </p>
      <h4>The spots</h4>
      <ul className="mi-keys">
        <Key mark={<RingMark />} name="A ring">
          Every spot on the chart: filled in its stars&rsquo; colour, its figure
          the stars at the hour and its arrow blowing downwind. Dashed with no
          stars, struck through in red where the wind is offshore.
        </Key>
        <Key mark={<i className="mi-pill" />} name="A pill">
          On the finder&rsquo;s map: beside the list, each card in view; on a
          phone, the best five in view. It says what the map shows. A red arrow
          blows offshore.
        </Key>
        <Key mark={<i className="mi-dot" />} name="A bead">
          Every other spot on the finder&rsquo;s map. Among close spots, a tap
          takes the nearest.
        </Key>
        <Key mark={<i className="mi-pill is-lit" />} name="The spot you open">
          Its pill turns light, or its ring grows, with a card beside it: its
          wind, waves, weather, tide and stars at the hour shown.
        </Key>
      </ul>
      <h4>
        Round your spot <small>the loupe</small>
      </h4>
      <div className="mi-beside">
        <KeyRose />
        <ul className="mi-legend">
          <li>
            <i className="mi-sw-nogo" aria-hidden="true" />
            No-go: too close to the wind
          </li>
          <li>
            <i className="mi-sw-out" aria-hidden="true" />
            Your tack out to sea
          </li>
          <li>
            <i className="mi-sw-home" aria-hidden="true" />
            Your tack home
          </li>
          <li>
            <i className="mi-sw-slow" aria-hidden="true" />
            Downwind of your course: you drift, losing ground
          </li>
          <li>
            <i className="mi-sw-off" aria-hidden="true" />
            Where an offshore wind would carry you, on the rim
          </li>
          <li>
            <i
              aria-hidden="true"
              style={{ background: `rgb(${windColor(16).join(",")})` }}
            />
            The wind&rsquo;s needle, in its speed&rsquo;s colour
          </li>
        </ul>
      </div>
      <p className="mi-sm">
        It shows the headings you can hold in this hour&rsquo;s wind, out to sea
        and home, and dotted, the way you drift if you fall. Riding upwind, in
        Settings, sets how wide the no-go and the course are. Its rim is half a
        nautical mile (or a kilometre) away. It stands round the chosen spot
        while Loupe round your spot is on in Layers.
      </p>
      <h4>
        The depths <small>metres below chart datum</small>
      </h4>
      <div className="tints" aria-label="Depth tints">
        {[0, 1, 2, 5, 10, 20, 50].map((d) => (
          <span
            key={d}
            style={{
              background: `var(--map-d${DEPTHS.includes(d as (typeof DEPTHS)[number]) ? d : 50})`,
            }}
          >
            {d === 50 ? "50+" : d}
          </span>
        ))}
      </div>
      <p className="mi-sm">
        Depths in metres below chart datum, drawn with the contours and
        soundings once you turn on Depths in Layers.
      </p>
      <h4>
        A chart&rsquo;s own symbols <small>INT 1</small>
      </h4>
      <ul className="mi-symbols">
        {SYMBOLS.map(([glyph, name, where]) => (
          <li key={name}>
            {glyph}
            <b>{name}</b>
            <span>{where}</span>
          </li>
        ))}
      </ul>
      <p className="mi-sm">
        Drawn as an Admiralty chart draws each thing, from INT 1, its book of
        symbols.
      </p>
    </>
  );
}

/**
 * The Weather field: the sky's colours and the rain's blues over them, what
 * they mean, where they come from, and what they miss.
 */
function WeatherPart({ on, line }: { on: boolean; line: string | null }) {
  return (
    <>
      <p className="mi-lede">
        The sky in the hour shown: how much cloud, whether it is dark, and where
        it rains.
      </p>
      <h4>
        The sky <small>cloud by day, black by night</small>
      </h4>
      <SkyScale />
      <p>
        Yellow where the sky is clear, paling through cream to grey under a full
        cover of cloud. Where the sun is down the sky is black, cloud or none;
        through dusk and dawn the one shades into the other, so the night is
        seen crossing the map from the east.
      </p>
      <h4>
        The rain <small>over the sky, in the hour</small>
      </h4>
      <RainScale />
      <p data-rain-line>
        {on
          ? (line ?? "Reading…")
          : "Off. Turn on Weather under the map beside the list, or in Layers on the chart."}
      </p>
      <p>
        From DWD&rsquo;s ICON-EU model: about 6.5 km, its total cloud and its
        rain in each hour, out to about three days from its run; past that from
        NOAA&rsquo;s GFS, on a coarser quarter-degree grid, hourly to five days
        and in three-hour steps after. Past the last of them the map draws no
        sky, and the legend says how far it goes. Dry is left clear of blue. At
        a three-hour column the sky and the rain are the mean of its hours. A
        shower a few kilometres across can be missed or put in the wrong place.
      </p>
      <p className="ip-small">
        Weather data: Deutscher Wetterdienst (DWD) ICON-EU open data, CC BY 4.0;
        NOAA/NCEP GFS, public domain.
      </p>
    </>
  );
}

/** The Waves field: what its colours mean, and where they come from. */
function WavesPart({
  on,
  line,
  units = "ft",
  model = "ecmwf-wave",
}: {
  on: boolean;
  line: string | null;
  units?: WaveUnits;
  model?: WaveFrameModel;
}) {
  return (
    <>
      <p className="mi-lede">
        How high the waves are on the sea at the hour shown.
      </p>
      <h4>
        The colours{" "}
        <small>wave height, {units === "ft" ? "feet" : "metres"}</small>
      </h4>
      <WaveScale units={units} />
      <p data-waves-line>
        {on
          ? (line ?? "Reading…")
          : "Off. Turn on Waves under the map beside the list, or in Layers on the chart."}
      </p>
      {model === "ecmwf-wave" ? (
        <>
          <p>
            From ECMWF&rsquo;s wave model, run with its global forecast: the
            significant wave height (the mean of the highest third of the waves)
            on a grid of about 25 km over the Atlantic, from 30&deg;W to
            2&deg;E, every three hours for six days, then every six hours to
            fifteen. The map colours the sea by that height; the spots&rsquo;
            pills show the wave face a rider meets at the shore. An hour between
            two of them shows the nearer; the land is left clear. At this size
            the cells by the shore are land to the model, so the nearest of its
            cells is carried in, up to 40 km, to reach the coast. Close in, in a
            bay or behind a headland, it is the open sea&rsquo;s height, not the
            beach&rsquo;s.
          </p>
          <p className="ip-small">
            Wave forecast &copy; ECMWF, CC BY 4.0. Best-endeavours, not for
            safety-critical use.
          </p>
        </>
      ) : (
        <>
          <p>
            From the Marine Institute&rsquo;s Irish Shelf SWAN wave model: the
            significant wave height (the mean of the highest third of the waves)
            on a grid of about 2.8 km over the sea round Ireland, every three
            hours. The map colours the sea by that height; the spots&rsquo;
            pills show the wave face a rider meets at the shore. An hour between
            two of them shows the nearer; the land is left clear. Where the
            model leaves the water by the shore unsolved, the nearest of its
            cells is carried in, up to 8 km, so the colour reaches the coast.
            Close in, in a bay or behind a headland, the sea can be calmer or
            rougher than a cell of the grid says.
          </p>
          <p className="ip-small">
            Wave forecast &copy; Marine Institute, CC BY 4.0. Best-endeavours,
            not for safety-critical use.
          </p>
        </>
      )}
    </>
  );
}

/** The chart's parts, each in the symbol INT 1 gives it, and where it is. */
const SYMBOLS: readonly [ReactNode, string, string][] = [
  [<NamesGlyph size={32} />, "A light", "Each spot, and its name"],
  [<TintsGlyph size={32} />, "Depth tints", "Layers: Depths"],
  [<SoundingsGlyph size={32} />, "Contours, soundings", "Layers: Depths"],
  [<ReliefGlyph size={32} />, "Land relief", "Layers: Depths"],
  [
    <TidalDepthGlyph size={32} />,
    "A drying height",
    "The map\u2019s colours: Tide",
  ],
  [<CurrentsGlyph size={32} />, "A flood stream", "Layers: Currents"],
  [<SatelliteGlyph size={32} />, "A photograph inset", "Layers: Satellite"],
  [
    <LoupeGlyph size={32} />,
    "A compass rose",
    "Round the chosen spot: the loupe",
  ],
];

/** How the stars are given, how to read them, and who they are for. */
function StarsPart({
  rider,
  starsFrom,
  spotId,
}: {
  rider: Rider;
  starsFrom: StarsFrom;
  spotId: string | null;
}) {
  const band = windBand(rider);
  const [model, then] = leadOrder(starsFrom).map(modelName);
  return (
    <>
      <p className="mi-lede">
        How good an hour is for you, at that spot. Out of five.
      </p>
      <div
        className="mi-eq"
        role="img"
        aria-label="The wind alone, less what the gusts and the shore cost, is your stars"
      >
        <span>
          <small>The wind alone</small>
          <StarGlyphs stars={5} potential={5} size={14} />
        </span>
        <span className="mi-op">−</span>
        <span>
          <small>Gusts</small>
          <StarGlyphs stars={1} potential={1} size={14} slots="potential" />
        </span>
        <span className="mi-op">−</span>
        <span>
          <small>The shore</small>
          <StarGlyphs stars={1} potential={1} size={14} slots="potential" />
        </span>
        <span className="mi-op">=</span>
        <span>
          <small>Your stars</small>
          <StarGlyphs stars={3} potential={5} size={14} />
        </span>
      </div>
      <p className="mi-sm">
        The wind alone is the steady wind against four numbers: too light, the
        sweet spot and too much. None under too light, then a star a knot up to
        four, five through the sweet spot, and fewer past it: one star 5 kn
        under too much, none 3 kn under it. We also take 5 kn off the gust
        and rate it the same way. If the gust gets fewer stars, the hour gets
        the gust&rsquo;s stars. A gust past too much leaves no stars at all. The shore is the wind&rsquo;s angle to the beach:
        cross-offshore costs a star, and offshore is never. An orange or red Met
        Éireann warning stands in place of the stars.
      </p>
      <h4>Reading them</h4>
      <ul className="mi-keys">
        <Key
          mark={<StarGlyphs stars={3} potential={5} size={10} />}
          name="Solid"
        >
          The rating.
        </Key>
        <Key
          mark={<StarGlyphs stars={3} potential={5} size={10} />}
          name="Outlined"
        >
          Stars lost to the gusts or to the wind&rsquo;s direction: what the
          steady wind alone would have earned.
        </Key>
        <Key
          mark={<StarGlyphs stars={1} potential={2} size={10} />}
          name="A dot"
        >
          A star out of reach: not even the wind speed alone would have earned
          it.
        </Key>
        <Key mark={<span className="mi-dark" />} name="Hatched">
          The dark. Dark hours aren&rsquo;t rated.
        </Key>
        {starsFrom.model === BLEND_MODEL ? (
          <Key mark={<StarGlyph size={22} />} name="The blend">
            The blend you picked: every model&rsquo;s wind, each weighted by how
            good it is that far ahead. The Spot finder&rsquo;s map draws
            HARMONIE; the full chart draws the model picked in its Layers.
          </Key>
        ) : (
          <Key mark={<StarGlyph size={22} />} name="One model">
            {then ? `${model}, then ${then} past the end of its run` : model}:
            the model you picked, the one the Spot finder&rsquo;s map draws, and
            its own forecast. The full chart draws a model of its own, ECMWF
            unless you pick another in its Layers.
          </Key>
        )}
      </ul>
      <h4>
        Rated for you <small>in Settings</small>
      </h4>
      <p className="mi-fig">Stars: {riderLine(rider)}</p>
      <p className="mi-fig">
        Stars from {Math.round(band.min)} kn · five at{" "}
        {Math.round(band.sweetLow)}–{Math.round(band.sweetHigh)} kn · none for
        gusts over {Math.round(band.max)} kn
      </p>
      <p className="mi-sm">
        Everyone starts from ours (11 · 15–22 · 35 kn). Your own four numbers,
        the shore and how you ride upwind are in Settings, in the menu at the
        top right, and so is your model. Your weight and wings never change the
        stars.
      </p>
      <a
        className="mi-more"
        href={
          spotId
            ? `${STARS_HREF}?spot=${encodeURIComponent(spotId)}`
            : STARS_HREF
        }
      >
        How the stars work, in full →
      </a>
    </>
  );
}

const modelName = (id: string) =>
  MODEL_CATALOG.find((entry) => entry.id === id)?.name ?? id.toUpperCase();

/** The wind's colours, its two layers, and its figures. */
function WindPart() {
  return (
    <>
      <p className="mi-lede">
        The wind&rsquo;s colours mean its speed and nothing else, the same for
        every rider.
      </p>
      <h4>
        The scale <small>knots</small>
      </h4>
      <KnotScale />
      <h4>Two ways to see it</h4>
      <div className="mi-two">
        {(
          [
            [
              <ColouredWindGlyph size={40} />,
              "Coloured wind",
              "Its speed laid on the sea: the map\u2019s colours, Wind.",
            ],
            [
              <ParticlesGlyph size={40} />,
              "Particles",
              "The default, in Layers: lines moving with the wind, at the hour shown. Over the colour, its speed and its way at a glance.",
            ],
          ] as const
        ).map(([glyph, name, line]) => (
          <figure key={name}>
            <div className="mi-cut">{glyph}</div>
            <figcaption>
              {name}
              <small>{line}</small>
            </figcaption>
          </figure>
        ))}
      </div>
      <h4>
        A wind&rsquo;s figures <small>the mean, then the gust</small>
      </h4>
      <div className="mi-beside">
        <span className="mi-wind-fig">
          17<small>g23</small>
        </span>
        <p>
          The hour&rsquo;s mean wind, then its gust, in your units: the mean is
          what holds you on the foil, the gust the strongest it blows in the
          hour.
        </p>
      </div>
      <h4>
        Live wind <small>measured, not forecast</small>
      </h4>
      <div className="mi-beside">
        <span className="mi-obs" aria-hidden="true">
          14<sup>19</sup>
        </span>
        <p>
          The gold pills are the wind as it was measured, at Met Éireann&rsquo;s
          weather stations and the Marine Institute&rsquo;s weather buoys: the
          last hour&rsquo;s mean, then its strongest gust. Point at one, or tap
          it, for the station and the time it was measured. A reading over three
          hours old is faded. A station is not the beach: a headland reads
          windier than a sheltered bay, and a buoy is far out to sea. Always on
          beside the Spot finder&rsquo;s list; on the full chart, in Layers,
          under Wind.
        </p>
      </div>
      <p className="ip-small">
        Contains Met Éireann data, CC BY 4.0. Weather buoy data © Marine
        Institute, CC BY 4.0.
      </p>
    </>
  );
}

/** The blend: every model's wind over each other, and which give the stars. */
function BlendPart({
  starsFrom,
  models,
}: {
  starsFrom: StarsFrom;
  models: readonly string[];
}) {
  const [lead, then] = leadOrder(starsFrom);
  const rows = [...new Set([lead, ...(then ? [then] : []), ...models])].flatMap(
    (id) => {
      const entry = MODEL_CATALOG.find((e) => e.id === id);
      return entry ? [entry] : [];
    },
  );
  return (
    <>
      <p className="mi-lede">
        The blend lays every model&rsquo;s wind over each other, so you can see
        whether they agree. It is the dock&rsquo;s Blend view.
      </p>
      <BlendFigure />
      <h4>
        The models <small>the stars are the underlined one&rsquo;s</small>
      </h4>
      <table className="mi-models">
        <tbody>
          {rows.map((entry) => (
            <tr key={entry.id} className={entry.id === lead ? "is-lead" : ""}>
              <td>
                <span
                  className="mi-swatch"
                  style={{ background: modelHue(entry.id).wind }}
                />
              </td>
              <td>
                <b>{entry.name}</b>
              </td>
              <td>{entry.detail}</td>
              <td className="mi-tag">
                {entry.id === lead
                  ? "your model"
                  : entry.id === then
                    ? "past its run"
                    : ""}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mi-sm">
        The models in the blend give the agreement beside the stars, and never
        change a star. Which are in it is yours to choose, in the display
        options, under the one model you pick for the map and the stars; ECMWF
        takes over past the end of its run on its own.
      </p>
    </>
  );
}

/** Lines bunched where the models agree, spread where they do not. */
function BlendFigure() {
  const x = (t: number) => 20 + t * 8.6;
  const y = (t: number, off: number) =>
    96 - (12 + 6 * Math.sin(t / 7) + t * 0.12) * 3 + off * (0.4 + t * 0.05) * 3;
  const line = (off: number) =>
    Array.from(
      { length: 61 },
      (_, t) =>
        `${t ? "L" : "M"}${x(t).toFixed(1)} ${(y(t, off) + Math.sin(t * 0.8 + off * 2) * (0.3 + t * 0.03) * 3).toFixed(1)}`,
    ).join("");
  const band =
    Array.from(
      { length: 61 },
      (_, t) => `${t ? "L" : "M"}${x(t)} ${y(t, 2.4).toFixed(1)}`,
    ).join("") +
    Array.from({ length: 61 }, (_, i) => 60 - i)
      .map((t) => `L${x(t)} ${y(t, -2.4).toFixed(1)}`)
      .join("") +
    "Z";
  return (
    <svg className="mi-blend" viewBox="0 0 560 150" aria-hidden="true">
      <path d={band} fill="var(--color-ink)" opacity="0.07" />
      {["harmonie", "icon-eu", "ecmwf", "gfs"].map((id, i) => (
        <path
          key={id}
          d={line([0.2, 1.4, -1.3, 2.2][i])}
          fill="none"
          stroke={modelHue(id).wind}
          strokeWidth="1.5"
        />
      ))}
      <path
        d={line(0)}
        fill="none"
        stroke="var(--color-ink)"
        strokeWidth="2.4"
      />
      <text x="24" y="142">
        BUNCHED: THEY AGREE
      </text>
      <text x="400" y="142">
        SPREAD: THEY DON&rsquo;T
      </text>
    </svg>
  );
}

/** The satellite images: what they are, and the tide they were taken at. */
function SatellitePart({
  line,
  error,
  tides,
}: {
  line: string | null;
  error: string | null;
  tides: { name: string; high: number; low: number } | null;
}) {
  return (
    <>
      <p className="mi-lede">
        A clear look from space at high and at low water, under the chart.
        Choose its tide in Layers, on the Satellite photo row.
      </p>
      <ul className="mi-keys">
        <Key mark={<HighTideGlyph size={28} />} name="High tide">
          The sand covered: where the water reaches.
        </Key>
        <Key mark={<LowTideGlyph size={28} />} name="Low tide">
          The banks, the channels and the flats bared.
        </Key>
      </ul>
      {(line || error) && (
        <p className={`k-sat${error ? " is-error" : ""}`} role="status">
          {error ?? line}
        </p>
      )}
      {tides && <p className="mi-fig">{satelliteTidesLine(tides)}</p>}
      <p className="mi-sm">
        Sentinel-2&rsquo;s clear looks at that tide, at the nearest tide
        station; the land is one summer composite in both.{" "}
        {SATELLITE_TIDES_NOTE}
      </p>
    </>
  );
}

/** Who we are: the Almanac, and the chart. */
function AboutPart() {
  return (
    <>
      <div className="mi-about">
        <Wordmark size="lg" />
        <p className="mi-lede">
          The wind for Ireland&rsquo;s wing foilers, read hour by hour, spot by
          spot.
        </p>
      </div>
      <h4>
        The chart <small>our look</small>
      </h4>
      <p>
        A plain chart in dark or white, set in Inter: the chart&rsquo;s magenta
        for the best, a plain line for the time now, and the hour you are
        reading outlined.
      </p>
    </>
  );
}

/** The loupe's rose as the key shows it: no-go, the tack out, the needle, the offshore red. */
function KeyRose() {
  return (
    <svg
      width="96"
      height="96"
      viewBox="-17 -17 34 34"
      aria-hidden="true"
      className="k-rose"
    >
      <path
        className="k-rose-nogo"
        d="M0 0L-10.4 -10.4A14.7 14.7 0 0 1 10.4 -10.4Z"
      />
      <path className="k-rose-out" d="M0 0L13.8 5A14.7 14.7 0 0 1 5 13.8Z" />
      <path className="k-rose-off" d="M-11.3 11.3A16 16 0 0 1 -16 0" />
      <circle className="k-rose-rim" r="14.7" />
      <path
        className="k-rose-needle"
        style={{ fill: `rgb(${windColor(16).join(",")})` }}
        d="M0 16.5L-2 8L0 9.5L2 8Z"
      />
    </svg>
  );
}
