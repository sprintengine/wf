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
import { ModelGlyph } from "../shared/web/ModelName";
import { Force5 } from "../ui/Force5";
import { StarGlyphs } from "../ui/StarGlyphs";
import { Wordmark } from "../ui/Wordmark";
import { MODEL_CATALOG, modelHue } from "../force5/src/catalog";
import { DEPTHS } from "../force5/src/chartStyle";
import {
  BLEND_MODEL,
  DEFAULT_MODEL,
  choiceName,
  choiceOf,
  leadOrder,
  type StarsFrom,
} from "../force5/src/lead";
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
    name: "Forecast models",
    short: "Models",
    glyph: (size) => <ReadingGlyph of="models" size={size} strokeWidth={1.5} />,
  },
  {
    id: "foil",
    name: "Water depth",
    short: "Depth",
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
  /** The open spot, for the stars page's way back to it. */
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
 * a layer's "i" under On the map, opens it at its own part.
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
          This shows how deep the water is at the time on the map, so you can
          see where it is too shallow for your foil.
        </p>
        <h4>What the colours mean</h4>
        <FoilLegend {...foil} />
      </>
    ),
    currents: () => (
      <>
        <p className="mi-lede">
          This shows which way the water is moving, and how fast, at the time on
          the map.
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
        <p className="mi-lede">
          These are the organisations whose data we use.
        </p>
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
      phone="screen"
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
            {p.rule && <hr role="presentation" />}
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
        What each mark on the map means. <span className="mi-fig">{scale}</span>
      </p>
      <h4>The spots</h4>
      <ul className="mi-keys">
        <Key mark={<i className="mi-pill" />} name="County">
          From far out, each county has one label. The number is the most stars
          any of its spots has, and under the name is the wind across them.
          Press it to see its spots.
        </Key>
        <Key mark={<RingMark />} name="Circle with a number">
          A place to ride. The number is how many stars it has at the time on
          the map, and the arrow points the way the wind is blowing. A dashed
          circle has no stars. A red line through it means the wind is blowing
          out to sea.
        </Key>
        <Key mark={<i className="mi-pill" />} name="Label with a number">
          On the Spot finder&rsquo;s map, this shows the wind, waves, weather or
          tide at a spot, whichever you have chosen. A red arrow means the wind
          is blowing out to sea.
        </Key>
        <Key mark={<i className="mi-dot" />} name="Dot">
          Another spot on the Spot finder&rsquo;s map. Tap it to see its
          forecast.
        </Key>
        <Key mark={<i className="mi-pill is-lit" />} name="The spot you picked">
          The spot you tap stands out from the others. A card beside it shows
          its wind, waves, weather, tide and stars.
        </Key>
      </ul>
      <h4>The compass round your spot</h4>
      <div className="mi-beside">
        <KeyRose />
        <ul className="mi-legend">
          <li>
            <i className="mi-sw-nogo" aria-hidden="true" />
            You can&rsquo;t ride this way: it is too close to the wind
          </li>
          <li>
            <i className="mi-sw-out" aria-hidden="true" />
            The way you can ride out to sea
          </li>
          <li>
            <i className="mi-sw-home" aria-hidden="true" />
            The way you can ride back
          </li>
          <li>
            <i className="mi-sw-slow" aria-hidden="true" />
            You can ride this way, but you will drift downwind
          </li>
          <li>
            <i className="mi-sw-off" aria-hidden="true" />
            Red on the edge: the wind is blowing out to sea
          </li>
          <li>
            <i
              aria-hidden="true"
              style={{ background: `rgb(${windColor(16).join(",")})` }}
            />
            The way the wind is blowing. Its colour shows how strong it is
          </li>
        </ul>
      </div>
      <p className="mi-sm">
        The compass shows which ways you can ride from the spot in this wind.
        The dotted line is the way you would drift if you fell in. Tell us how
        well you ride upwind in Settings, and the compass changes to match. You
        can turn it off under On the map.
      </p>
      <h4>
        Depth colours <small>metres at the lowest tide</small>
      </h4>
      <div className="tints" aria-label="Depth colours">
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
        These show how deep the water is when the tide is at its lowest. To see
        them on the map, turn on Depths under On the map.
      </p>
      <h4>Map symbols</h4>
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
        These are the same symbols that sailors&rsquo; charts use.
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
        This shows cloud, rain and darkness at the time on the map.
      </p>
      <h4>The sky</h4>
      <SkyScale />
      <p>
        Yellow means a clear sky. Grey means it is cloudy. Black means it is
        night.
      </p>
      <h4>The rain</h4>
      <RainScale />
      <p data-rain-line>
        {on
          ? (line ?? "Loading…")
          : "Weather is off. To see it, choose Weather on the map."}
      </p>
      <p>
        Blue means rain. The darker the blue, the heavier the rain. The first
        three days have the most detail, and after that the forecast is rougher.
        Small showers can be missed or shown in the wrong place.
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
        This shows how high the waves are out at sea at the time on the map.
      </p>
      <h4>
        What the colours mean{" "}
        <small>wave height, {units === "ft" ? "feet" : "metres"}</small>
      </h4>
      <WaveScale units={units} />
      <p data-waves-line>
        {on
          ? (line ?? "Loading…")
          : "Waves are off. To see them, choose Waves on the map."}
      </p>
      {model === "ecmwf-wave" ? (
        <>
          <p>
            The colours show the height of the bigger waves out at sea. On the
            Spot finder&rsquo;s map, the number at a spot is how tall the front
            of a wave will be when it reaches the beach. On the full map, the
            number at a spot is its stars. This forecast covers fifteen days. It
            can&rsquo;t see small bays or headlands, so sheltered places will be
            calmer than the map shows.
          </p>
          <p className="ip-small">
            Wave forecast &copy; ECMWF, CC BY 4.0. Do not rely on it for safety.
          </p>
        </>
      ) : (
        <>
          <p>
            The colours show the height of the bigger waves out at sea. On the
            Spot finder&rsquo;s map, the number at a spot is how tall the front
            of a wave will be when it reaches the beach. On the full map, the
            number at a spot is its stars. In a bay or behind a headland, the
            sea can be calmer or rougher than the map shows.
          </p>
          <p className="ip-small">
            Wave forecast &copy; Marine Institute, CC BY 4.0. Do not rely on it
            for safety.
          </p>
        </>
      )}
    </>
  );
}

/** The chart's parts, each in the symbol INT 1 gives it, and where it is. */
const SYMBOLS: readonly [ReactNode, string, string][] = [
  [<NamesGlyph size={32} />, "Spot", "Each place to ride, and its name"],
  [<TintsGlyph size={32} />, "Depth colours", "Under On the map: Depths"],
  [
    <SoundingsGlyph size={32} />,
    "Depth lines and numbers",
    "Under On the map: Depths",
  ],
  [<ReliefGlyph size={32} />, "Hills", "Under On the map: Depths"],
  [<TidalDepthGlyph size={32} />, "Dry at low tide", "On the map: Tide"],
  [<CurrentsGlyph size={32} />, "Current", "Under On the map: Currents"],
  [
    <SatelliteGlyph size={32} />,
    "Satellite photo",
    "Under On the map: Satellite photo",
  ],
  [<LoupeGlyph size={32} />, "Compass", "Round the spot you picked"],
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
        Stars show how good the wind will be for riding at a spot. One star is
        poor and five stars is the best.
      </p>
      <div
        className="mi-eq"
        role="img"
        aria-label="We start with stars for the wind speed, then take stars off for gusts and for wind direction"
      >
        <span>
          <small>Wind speed</small>
          <StarGlyphs stars={5} potential={5} size={14} />
        </span>
        <span className="mi-op">−</span>
        <span>
          <small>Gusts</small>
          <StarGlyphs stars={1} potential={1} size={14} slots="potential" />
        </span>
        <span className="mi-op">−</span>
        <span>
          <small>Direction</small>
          <StarGlyphs stars={1} potential={1} size={14} slots="potential" />
        </span>
        <span className="mi-op">=</span>
        <span>
          <small>Your stars</small>
          <StarGlyphs stars={3} potential={5} size={14} />
        </span>
      </div>
      <p className="mi-sm">
        We start with the wind speed. If it is just right for you, that is five
        stars. If it is a bit light or a bit strong, there are fewer. Then we
        take stars off if the gusts are strong, or if the wind could push you
        away from the beach. There are no stars when the wind blows straight out
        to sea. When Met Éireann gives an orange or red warning, we show the
        warning instead of stars.
      </p>
      <h4>What the stars look like</h4>
      <ul className="mi-keys">
        <Key
          mark={<StarGlyphs stars={3} potential={5} size={10} />}
          name="Filled star"
        >
          Count these. They are the rating.
        </Key>
        <Key
          mark={<StarGlyphs stars={3} potential={5} size={10} />}
          name="Empty star"
        >
          A star we took off because of strong gusts or the wind&rsquo;s
          direction.
        </Key>
        <Key mark={<StarGlyphs stars={1} potential={2} size={10} />} name="Dot">
          The wind is too light or too strong to get this star.
        </Key>
        <Key mark={<span className="mi-dark" />} name="Striped">
          It is dark. We don&rsquo;t give stars at night.
        </Key>
        {starsFrom.model === BLEND_MODEL ? (
          <Key mark={<StarGlyph size={22} />} name="Your forecast: Blend">
            Your stars use an average of all the forecasts. The more accurate
            ones count for more.
          </Key>
        ) : (
          <Key
            mark={<StarGlyph size={22} />}
            name={`Your forecast: ${choiceName(choiceOf(starsFrom))}`}
          >
            Your stars and the wind at each spot use this forecast.
            {starsFrom.model === DEFAULT_MODEL && then
              ? ` It is our own version, and it starts with ${model}.`
              : ""}
            {then
              ? ` When it runs out, we use ${then} for the days after that.`
              : ""}{" "}
            You can choose another one in Settings.
          </Key>
        )}
        <Key mark={<ColouredWindGlyph size={22} />} name="The map: ECMWF">
          The colours on the Spot finder&rsquo;s map are from ECMWF, because it
          covers the whole Atlantic. It has less detail near the coast, so the
          number at a spot can be different from the colour under it. For a
          spot, go by its number. The full map has its own choice, under On the
          map.
        </Key>
      </ul>
      <h4>Your settings</h4>
      <p className="mi-fig">Stars: {riderLine(rider)}</p>
      <p className="mi-fig">
        Stars start at {Math.round(band.min)} kn · five stars at{" "}
        {Math.round(band.sweetLow)}–{Math.round(band.sweetHigh)} kn · no stars
        if gusts are over {Math.round(band.max)} kn
      </p>
      <p className="mi-sm">
        You can change how much wind you like, and which wind directions suit
        you, in Settings. It is in the menu at the top right. Your weight and
        your wings only change the wing size we suggest. They don&rsquo;t change
        the stars.
      </p>
      <a
        className="mi-more"
        href={
          spotId
            ? `${STARS_HREF}?spot=${encodeURIComponent(spotId)}`
            : STARS_HREF
        }
      >
        Read more about how the stars work →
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
        The colours on the map show how strong the wind is.
      </p>
      <h4>
        Wind speed <small>knots</small>
      </h4>
      <KnotScale />
      <h4>Two ways to see the wind</h4>
      <div className="mi-two">
        {(
          [
            [
              <ColouredWindGlyph size={40} />,
              "Colours",
              "The colour of the sea shows how strong the wind is. Choose Wind on the map.",
            ],
            [
              <ParticlesGlyph size={40} />,
              "Moving wind lines",
              "The lines move the way the wind is blowing. Turn them on or off under On the map.",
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
      <h4>What the numbers mean</h4>
      <div className="mi-beside">
        <span className="mi-wind-fig">
          17<small>g23</small>
        </span>
        <p>
          The first number is the average wind speed. The number after the g is
          the gust, which is the strongest the wind will blow for a few seconds
          at a time.
        </p>
      </div>
      <h4>Measured wind</h4>
      <div className="mi-beside">
        <span className="mi-obs" aria-hidden="true">
          14<sup>19</sup>
        </span>
        <p>
          The gold labels show real wind, measured at weather stations and at
          buoys out at sea. The big number is the average wind and the small one
          is the strongest gust. Tap a label to see where and when it was
          measured. If it looks faded, it is more than three hours old. The wind
          at your beach may be different from the wind at the station.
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
        A forecast model is a computer program that predicts the weather.
        Several weather services run their own, and they don&rsquo;t always
        agree. When their lines are close together, you can trust the forecast
        more.
      </p>
      <BlendFigure />
      <h4>
        The models <small>your stars use the underlined one</small>
      </h4>
      <table className="mi-models">
        <tbody>
          {rows.map((entry) => (
            <tr key={entry.id} className={entry.id === lead ? "is-lead" : ""}>
              <td>
                <ModelGlyph id={entry.id} size={16} />
              </td>
              <td>
                <b>{entry.name}</b>
              </td>
              <td>{entry.detail}</td>
              <td className="mi-tag">
                {entry.id === lead
                  ? "your model"
                  : entry.id === then
                    ? "later days"
                    : ""}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mi-sm">
        You can choose which model your stars use in Settings. If it only covers
        the first few days, we use ECMWF for the days after that. HARMONIE on
        its own stops after two and a half days.
      </p>
      <h4>
        <span>
          <Force5 />, our own engine
        </span>
      </h4>
      <p>
        Force 5 is our own version, built from the weather services&rsquo;
        forecasts. For the wind, it uses HARMONIE for the first two and a half
        days and ECMWF after that. For the waves, it uses the most detailed
        forecast there is for each day. From them it works out how high the
        waves are when they break, and how good each hour is, in stars.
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
        CLOSE: THEY AGREE
      </text>
      <text x="400" y="142">
        APART: THEY DON&rsquo;T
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
        See photos of the coast taken from space, at high tide and at low tide.
        Turn them on under On the map, at Satellite photo.
      </p>
      <ul className="mi-keys">
        <Key mark={<HighTideGlyph size={28} />} name="High tide">
          The water covers the sand.
        </Key>
        <Key mark={<LowTideGlyph size={28} />} name="Low tide">
          You can see the sandbanks and channels.
        </Key>
      </ul>
      {(line || error) && (
        <p className={`k-sat${error ? " is-error" : ""}`} role="status">
          {error ?? line}
        </p>
      )}
      {tides && <p className="mi-fig">{satelliteTidesLine(tides)}</p>}
      <p className="mi-sm">
        The photos are from the Sentinel-2 satellites. {SATELLITE_TIDES_NOTE}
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
          A free wind, wave and tide forecast for wing foiling in Ireland.
        </p>
      </div>
      <p>
        The wind and the waves are from the forecasts of the weather services.
        Force 5, our own engine, works out from them how high the waves break
        and how good each hour is, in stars. We also work out how deep the water
        is, from the tide and our own map of the seabed.
      </p>
      <p>
        Pick a spot to see how good the wind will be over the next two weeks.
        This is a forecast, so always look at the water and check the warnings
        before you go out.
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
