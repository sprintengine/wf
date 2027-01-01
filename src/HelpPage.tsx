import { LifeBuoy } from "lucide-react";
import { Suspense, lazy, type ReactNode } from "react";
import { ReadingGlyph } from "../shared/web/readingGlyphs";
import {
  ListPage,
  PartHead,
  type ListPageGroup,
  type ListPageRow,
} from "../ui/ListPage";
import { Skeleton } from "../ui/Skeleton";
import { ChartGlyph } from "../shared/web/ChartGlyph";
import {
  starsFrom as modelGlyph,
  tour,
  useWithAi,
} from "../shared/web/glyphSet";
import { useExactTitle } from "../shared/web/usePageTitle";
import { HELP_TITLE } from "../site/shared/pageTitle";
import { SpotFrame } from "../spot/web/Frame";
import { useHelpData, type HelpData } from "./helpData";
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
import {
  AI_HREF,
  CHART_HREF,
  HELP_HREF,
  STARS_HREF,
  askHref,
  helpHref,
  settingsHref,
} from "../force5/src/siteNav";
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
import "./helpPage.css";
import { BRAND } from "../site/shared/brand";

/** The Currents layer's key, its own chunk: few readers open it. */
const CurrentsKey = lazy(() => import("./CurrentsKey"));

/** A row's glyph, in pixels. */
const GLYPH = 18;

/** The parts that are the map's: what its marks and its layers mean. */
type MapPart =
  | "key"
  | "stars"
  | "wind"
  | "blend"
  | "foil"
  | "currents"
  | "waves"
  | "rain"
  | "satellite"
  | "sources";
type PartId = MapPart | "about";

interface Part {
  id: PartId;
  /** Its name in the list, and its heading. */
  name: string;
  glyph: (size: number) => ReactNode;
}

const PARTS: readonly Part[] = [
  {
    id: "key",
    name: "The map’s key",
    glyph: (size) => <LoupeGlyph size={size} />,
  },
  {
    id: "stars",
    name: "Stars",
    glyph: (size) => <StarGlyph size={size} />,
  },
  {
    id: "wind",
    name: "Wind & gusts",
    glyph: (size) => <ReadingGlyph of="wind" size={size} strokeWidth={1.5} />,
  },
  {
    id: "blend",
    name: "Forecast models",
    glyph: (size) => <ReadingGlyph of="models" size={size} strokeWidth={1.5} />,
  },
  {
    id: "foil",
    name: "Water depth",
    glyph: (size) => <TidalDepthGlyph size={size} />,
  },
  {
    id: "currents",
    name: "Currents",
    glyph: (size) => <CurrentsGlyph size={size} />,
  },
  {
    id: "waves",
    name: "Waves",
    glyph: (size) => <ReadingGlyph of="waves" size={size} strokeWidth={1.5} />,
  },
  {
    // The Weather field: the sky and the rain over it. Its id is the rain's
    // from before the sky was drawn, so the links to it still open it.
    id: "rain",
    name: "Weather",
    glyph: (size) => <ReadingGlyph of="sky" size={size} strokeWidth={1.5} />,
  },
  {
    id: "satellite",
    name: "Satellite",
    glyph: (size) => <SatelliteGlyph size={size} />,
  },
  {
    id: "sources",
    name: "Sources & credits",
    glyph: (size) => <SourcesGlyph size={size} />,
  },
];

/** The pages that explain the rest, and who we are. */
const MORE: readonly ListPageRow[] = [
  {
    id: "model",
    name: "Our model, explained",
    glyph: <ChartGlyph glyph={modelGlyph} size={GLYPH} />,
    href: STARS_HREF,
  },
  {
    id: "ai",
    name: "Use with AI",
    glyph: <ChartGlyph glyph={useWithAi} size={GLYPH} />,
    href: AI_HREF,
  },
  {
    // The chart's, and a phone's chart has no room for it.
    id: "tour",
    name: "Take the tour",
    glyph: <ChartGlyph glyph={tour} size={GLYPH} />,
    href: askHref("tour"),
    wideOnly: true,
  },
  {
    id: "support",
    name: "Help and support",
    glyph: <LifeBuoy size={GLYPH} strokeWidth={1.75} aria-hidden="true" />,
    href: "/support",
  },
  {
    id: "about",
    name: "About us",
    glyph: <AboutGlyph size={GLYPH} />,
    href: helpHref("about"),
  },
];

const GROUPS: readonly ListPageGroup[] = [
  {
    name: "About the map",
    rows: PARTS.map(({ id, name, glyph }) => ({
      id,
      name,
      glyph: glyph(GLYPH),
      href: helpHref(id),
    })),
  },
  { name: "More", rows: MORE },
];

const partOf = (hash: string): PartId | null =>
  hash === "#about"
    ? "about"
    : (PARTS.find(({ id }) => `#${id}` === hash)?.id ?? null);

/**
 * Help, at /help: everything the map means, a part at a time, with the list of
 * them down the left (ui/ListPage.tsx). What its marks mean, how the stars are
 * given, the wind and the blend, each layer's key and where it all comes from;
 * then the way to the pages that explain the rest, and who we are. Each part
 * has an address of its own, `/help#stars`.
 *
 * It is drawn over the map (src/PagesOverMap.tsx), which says what its layers
 * draw now (src/helpData.ts).
 */
export default function HelpPage({ at }: { at: string }) {
  useExactTitle(HELP_TITLE);
  const data = useHelpData();
  return (
    <SpotFrame back={CHART_HREF}>
      <ListPage
        title="Help"
        home={HELP_HREF}
        groups={GROUPS}
        named={partOf(new URL(at, window.location.origin).hash)}
        first="key"
      >
        {(part) => (
          <div className="mi-main">
            <PartHead
              className="mb-2"
              title={
                part === "about"
                  ? "About us"
                  : PARTS.find(({ id }) => id === part)!.name
              }
            />
            {part === "about" ? (
              <AboutPart />
            ) : data ? (
              <MapPartBody part={part as MapPart} data={data} />
            ) : (
              <Skeleton className="h-64 w-full" />
            )}
          </div>
        )}
      </ListPage>
    </SpotFrame>
  );
}

function MapPartBody({ part, data }: { part: MapPart; data: HelpData }) {
  switch (part) {
    case "key":
      return <MapKey scale={data.scale} />;
    case "stars":
      return <StarsPart rider={data.rider} starsFrom={data.starsFrom} />;
    case "wind":
      return <WindPart />;
    case "blend":
      return <BlendPart starsFrom={data.starsFrom} models={data.blendModels} />;
    case "foil":
      return (
        <>
          <p className="mi-lede">
            Depth at the hour shown, from the tide and seabed surveys.
          </p>
          <FoilLegend {...data.foil} />
        </>
      );
    case "currents":
      return (
        <Suspense fallback={<p>Loading…</p>}>
          <CurrentsKey />
        </Suspense>
      );
    case "waves":
      return <WavesPart {...data.waves} />;
    case "rain":
      return <WeatherPart {...data.rain} />;
    case "satellite":
      return (
        <SatellitePart
          line={data.satellite}
          error={data.satelliteError}
          tides={data.satelliteTides}
        />
      );
    case "sources":
      return <div className="mi-sources">{data.sources}</div>;
  }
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
      <h2>The spots</h2>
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
      <h2>
        Depth colours <small>metres at the lowest tide</small>
      </h2>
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
      <h2>Map symbols</h2>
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
      <h2>Cloud</h2>
      <SkyScale />
      <h2>Rain</h2>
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
        {/* The sum and its sign keep to one line. */}
        <div className="mi-sum">
          <span className="mi-op">=</span>
          <span>
            <small>Your stars</small>
            <StarGlyphs stars={3} potential={5} size={14} />
          </span>
        </div>
      </div>
      <h2>The marks</h2>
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
      <h2>
        Your stars{" "}
        <small>
          <a href={settingsHref("wind")}>change them in Settings</a>
        </small>
      </h2>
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
      <h2>
        Wind speed <small>knots</small>
      </h2>
      <KnotScale />
      <h2>Two ways to see the wind</h2>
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
      <h2>What the numbers mean</h2>
      <div className="mi-beside">
        <span className="mi-wind-fig">
          17<small>g23</small>
        </span>
        <p>
          The mean wind speed, then the gust: the strongest it blows for a few
          seconds at a time.
        </p>
      </div>
      <h2>Measured wind</h2>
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
      <h2>
        The models <small>your stars use the underlined one</small>
      </h2>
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
    <div className="mi-blend" aria-hidden="true">
      <svg viewBox="0 0 560 124">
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
      </svg>
      <p>
        <span>Close: they agree</span>
        <span>Apart: they don&rsquo;t</span>
      </p>
    </div>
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
