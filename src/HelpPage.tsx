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
import { StarGlyphs } from "../ui/StarGlyphs";
import { Wordmark } from "../ui/Wordmark";
import { MODEL_CATALOG, modelHue } from "../force5/src/catalog";
import { DEPTHS } from "../force5/src/chartStyle";
import {
  choiceName,
  choiceOf,
  leadNames,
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
import "./mapInfo.css";
import { BRAND } from "../site/shared/brand";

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
    stars: () => <StarsPart rider={rider} starsFrom={starsFrom} />,
    wind: () => <WindPart />,
    blend: () => <BlendPart starsFrom={starsFrom} models={blendModels} />,
    foil: () => (
      <>
        <p className="mi-lede">
          Depth at the hour shown, from the tide and seabed surveys.
        </p>
        <FoilLegend {...foil} />
      </>
    ),
    currents: () => (
      <Suspense fallback={<p>Loading…</p>}>
        <CurrentsKey />
      </Suspense>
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
    sources: () => <div className="mi-sources">{sources}</div>,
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

/** What the spots, the depths and the chart's symbols mean. */
function MapKey({ scale }: { scale: string }) {
  return (
    <>
      <p className="mi-lede">
        What each mark on the map means. <span className="mi-fig">{scale}</span>
      </p>
      <h4>The spots</h4>
      <ul className="mi-keys">
        <Key mark={<i className="mi-pill" />} name="Label with a number">
          A place to ride, on the Spot finder&rsquo;s map. It shows the wind,
          waves, weather or tide there, whichever you have chosen. A red arrow
          means the wind is blowing out to sea.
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
        them on the map, turn on Depths in Layers.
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
      <p className="mi-lede">Cloud and rain at the hour shown.</p>
      <h4>Cloud</h4>
      <SkyScale />
      <h4>Rain</h4>
      <RainScale />
      <p data-rain-line>
        {on ? (line ?? "Loading…") : "Off now. Choose Weather in Layers."}
      </p>
      <p className="mi-sm">
        After three days the forecast is coarser. It can miss small showers.
      </p>
      <p className="ip-small">
        The average of three forecasts: ICON-EU (Deutscher Wetterdienst, CC BY
        4.0), ECMWF (CC BY 4.0) and GFS (NOAA/NCEP, public domain).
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
        Significant wave height in open water: the average of the highest third
        of the waves.
      </p>
      <WaveScale units={units} />
      <p data-waves-line>
        {on ? (line ?? "Loading…") : "Off now. Choose Waves in Layers."}
      </p>
      <p className="mi-sm">
        {model === "ecmwf-wave"
          ? "The forecast is too coarse for bays and headlands, so sheltered water is calmer than it shows."
          : "In a bay or behind a headland the sea can be calmer or rougher than it shows."}{" "}
        The height at a spot, on the Spot finder, is the face of the breaking
        wave.
      </p>
      <p className="ip-small">
        Forecast &copy; {model === "ecmwf-wave" ? "ECMWF" : "Marine Institute"},
        CC BY 4.0. Do not rely on it for safety.
      </p>
    </>
  );
}

/** The chart's parts, each in the symbol INT 1 gives it, and where it is. */
const SYMBOLS: readonly [ReactNode, string, string][] = [
  [<NamesGlyph size={32} />, "Spot", "Each place to ride, and its name"],
  [<TintsGlyph size={32} />, "Depth colours", "In Layers: Depths"],
  [
    <SoundingsGlyph size={32} />,
    "Depth lines and numbers",
    "In Layers: Depths",
  ],
  [<ReliefGlyph size={32} />, "Hills", "In Layers: Depths"],
  [<TidalDepthGlyph size={32} />, "Dry at low tide", "In Layers: Tide"],
  [<CurrentsGlyph size={32} />, "Current", "In Layers: Currents"],
  [
    <SatelliteGlyph size={32} />,
    "Satellite photo",
    "In Layers: Satellite photo",
  ],
];

/** How the stars are given, how to read them, and who they are for. */
function StarsPart({
  rider,
  starsFrom,
}: {
  rider: Rider;
  starsFrom: StarsFrom;
}) {
  const band = windBand(rider);
  return (
    <>
      <p className="mi-lede">
        Wind speed earns up to five stars. Gusts and the wind&rsquo;s angle to
        the shore take them off. An offshore wind gets none.
      </p>
      <div
        className="mi-eq"
        role="img"
        aria-label="Stars for the wind speed, less those lost to gusts and to wind direction, are your stars"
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
      <h4>The marks</h4>
      <ul className="mi-keys">
        <Key
          mark={<StarGlyphs stars={3} potential={5} size={10} />}
          name="Three stars"
        >
          The two empty ones were lost to gusts or direction.
        </Key>
        <Key
          mark={<StarGlyphs stars={1} potential={2} size={10} />}
          name="Dots"
        >
          Too little wind for these, or too much.
        </Key>
        <Key mark={<span className="mi-dark" />} name="Striped">
          Dark, so not rated.
        </Key>
      </ul>
      <h4>
        Your stars <small>change them in Settings</small>
      </h4>
      <table className="mi-models">
        <tbody>
          {(
            [
              ["Stars start at", `${Math.round(band.min)} kn`],
              [
                "Five stars",
                `${Math.round(band.sweetLow)}–${Math.round(band.sweetHigh)} kn`,
              ],
              ["No stars", `gusts over ${Math.round(band.max)} kn`],
              ["Forecast", choiceName(choiceOf(starsFrom))],
            ] as const
          ).map(([name, value]) => (
            <tr key={name}>
              <th scope="row">{name}</th>
              <td>{value}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <a className="mi-more" href={STARS_HREF}>
        Our model, explained
      </a>
    </>
  );
}

/** The wind's colours, its two layers, and its figures. */
function WindPart() {
  return (
    <>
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
              "The colour of the sea shows how strong the wind is. Choose Wind in Layers.",
            ],
            [
              <ParticlesGlyph size={40} />,
              "Moving wind lines",
              "The lines move the way the wind is blowing. Turn them on or off in Layers.",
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
          The mean wind speed, then the gust: the strongest it blows for a few
          seconds at a time.
        </p>
      </div>
      <h4>Measured wind</h4>
      <div className="mi-beside">
        <span className="mi-obs" aria-hidden="true">
          14<sup>19</sup>
        </span>
        <p>
          Gold labels are readings from weather stations and buoys: the mean,
          then the gust. Tap one for where and when. A faded one is more than
          three hours old.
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
  const [lead, then] = leadNames(starsFrom);
  const rows = [...new Set([lead, ...(then ? [then] : []), ...models])].flatMap(
    (id) => {
      const entry = MODEL_CATALOG.find((e) => e.id === id);
      return entry ? [entry] : [];
    },
  );
  return (
    <>
      <p className="mi-lede">
        Each weather service runs its own model. The closer their lines, the
        surer the forecast.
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
        Choose yours in Settings. The Spot finder&rsquo;s map is coloured by
        ECMWF, so a spot&rsquo;s own wind can differ from the colour under it.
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
        Close: they agree
      </text>
      <text x="400" y="142">
        Apart: they don&rsquo;t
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
        The coast from the Sentinel-2 satellites, at high and low tide. Turn it
        on in Layers.
      </p>
      <ul className="mi-keys">
        <Key mark={<HighTideGlyph size={28} />} name="High tide">
          The sand is covered.
        </Key>
        <Key mark={<LowTideGlyph size={28} />} name="Low tide">
          Sandbanks and channels show.
        </Key>
      </ul>
      {(line || error) && (
        <p className={`k-sat${error ? " is-error" : ""}`} role="status">
          {error ?? line}
        </p>
      )}
      {tides && <p className="mi-fig">{satelliteTidesLine(tides)}</p>}
      <p className="mi-sm">{SATELLITE_TIDES_NOTE}</p>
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
          Wind, waves, tide and water depth for wing foiling in {BRAND.place}.
          Free to use.
        </p>
      </div>
      <p>
        Wind and waves come from national and European weather services, up to
        fifteen days ahead. For each spot we add the height of the breaking
        wave, the depth of the water through the tide, and a star rating for
        every daylight hour.
      </p>
      <p>Forecasts can be wrong. Look at the water before you go out.</p>
    </>
  );
}
