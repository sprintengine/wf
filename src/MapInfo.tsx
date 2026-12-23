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
import * as mapGuideCopy from "../copy/mapGuide";
import { fill } from "../copy/fillNodes";
import { say } from "../copy/fill";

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
    name: mapGuideCopy.theMapsKey,
    short: mapGuideCopy.key,
    glyph: (size) => <LoupeGlyph size={size} />,
  },
  {
    id: "stars",
    name: mapGuideCopy.stars,
    short: mapGuideCopy.stars,
    glyph: (size) => <StarGlyph size={size} />,
  },
  {
    id: "wind",
    name: mapGuideCopy.windGusts,
    short: mapGuideCopy.wind,
    glyph: (size) => <ReadingGlyph of="wind" size={size} strokeWidth={1.5} />,
  },
  {
    id: "blend",
    name: mapGuideCopy.forecastModels,
    short: mapGuideCopy.models,
    glyph: (size) => <ReadingGlyph of="models" size={size} strokeWidth={1.5} />,
  },
  {
    id: "foil",
    name: mapGuideCopy.waterDepth,
    short: mapGuideCopy.depth,
    glyph: (size) => <TidalDepthGlyph size={size} />,
    rule: true,
  },
  {
    id: "currents",
    name: mapGuideCopy.currents,
    short: mapGuideCopy.currents,
    glyph: (size) => <CurrentsGlyph size={size} />,
  },
  {
    id: "waves",
    name: mapGuideCopy.waves,
    short: mapGuideCopy.waves,
    glyph: (size) => <ReadingGlyph of="waves" size={size} strokeWidth={1.5} />,
  },
  {
    // The Weather field: the sky and the rain over it. Its id is the rain's
    // from before the sky was drawn, so the links to it still open it.
    id: "rain",
    name: mapGuideCopy.weather,
    short: mapGuideCopy.weather,
    glyph: (size) => <ReadingGlyph of="sky" size={size} strokeWidth={1.5} />,
  },
  {
    id: "satellite",
    name: mapGuideCopy.satellite,
    short: mapGuideCopy.satellite,
    glyph: (size) => <SatelliteGlyph size={size} />,
  },
  {
    id: "sources",
    name: mapGuideCopy.sourcesCredits,
    short: mapGuideCopy.sources,
    glyph: (size) => <SourcesGlyph size={size} />,
    rule: true,
  },
  {
    id: "about",
    name: mapGuideCopy.about,
    short: mapGuideCopy.about,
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
        <p className="mi-lede">{mapGuideCopy.thisShowsHowDeepTheWater}</p>
        <h4>{mapGuideCopy.whatTheColoursMean}</h4>
        <FoilLegend {...foil} />
      </>
    ),
    currents: () => (
      <>
        <p className="mi-lede">{mapGuideCopy.thisShowsWhichWayTheWater}</p>
        <Suspense fallback={<p>{mapGuideCopy.loading}</p>}>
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
          {mapGuideCopy.theseAreTheOrganisationsWhoseData}
        </p>
        <div className="mi-sources">{sources}</div>
      </>
    ),
    about: () => <AboutPart />,
  };

  return (
    <Dialog
      open={open}
      title={mapGuideCopy.aboutTheMap}
      size="wide"
      className="map-info"
      onClose={onClose}
    >
      <div
        className="mi-nav"
        role="tablist"
        aria-label={mapGuideCopy.aboutTheMap}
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
        {fill(mapGuideCopy.whatEachMarkOnTheMap, {
          scale: <span className="mi-fig">{scale}</span>,
        })}
      </p>
      <h4>{mapGuideCopy.theSpots}</h4>
      <ul className="mi-keys">
        <Key mark={<RingMark />} name={mapGuideCopy.circleWithANumber}>
          {mapGuideCopy.aPlaceToRideTheNumber}
        </Key>
        <Key
          mark={<i className="mi-pill" />}
          name={mapGuideCopy.labelWithANumber}
        >
          {mapGuideCopy.onTheSpotFindersMapThis}
        </Key>
        <Key mark={<i className="mi-dot" />} name={mapGuideCopy.dot}>
          {mapGuideCopy.anotherSpotOnTheSpotFinders}
        </Key>
        <Key
          mark={<i className="mi-pill is-lit" />}
          name={mapGuideCopy.theSpotYouPicked}
        >
          {mapGuideCopy.theSpotYouTapStandsOut}
        </Key>
      </ul>
      <h4>{mapGuideCopy.theCompassRoundYourSpot}</h4>
      <div className="mi-beside">
        <KeyRose />
        <ul className="mi-legend">
          <li>
            <i className="mi-sw-nogo" aria-hidden="true" />
            {mapGuideCopy.youCantRideThisWayIt}
          </li>
          <li>
            <i className="mi-sw-out" aria-hidden="true" />
            {mapGuideCopy.theWayYouCanRideOut}
          </li>
          <li>
            <i className="mi-sw-home" aria-hidden="true" />
            {mapGuideCopy.theWayYouCanRideBack}
          </li>
          <li>
            <i className="mi-sw-slow" aria-hidden="true" />
            {mapGuideCopy.youCanRideThisWayBut}
          </li>
          <li>
            <i className="mi-sw-off" aria-hidden="true" />
            {mapGuideCopy.redOnTheEdgeTheWind}
          </li>
          <li>
            <i
              aria-hidden="true"
              style={{ background: `rgb(${windColor(16).join(",")})` }}
            />
            {mapGuideCopy.theWayTheWindIsBlowing}
          </li>
        </ul>
      </div>
      <p className="mi-sm">{mapGuideCopy.theCompassShowsWhichWaysYou}</p>
      <h4>
        {mapGuideCopy.depthColours}{" "}
        <small>{mapGuideCopy.metresAtTheLowestTide}</small>
      </h4>
      <div className="tints" aria-label={mapGuideCopy.depthColours}>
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
      <p className="mi-sm">{mapGuideCopy.theseShowHowDeepTheWater}</p>
      <h4>{mapGuideCopy.mapSymbols}</h4>
      <ul className="mi-symbols">
        {SYMBOLS.map(([glyph, name, where]) => (
          <li key={name}>
            {glyph}
            <b>{name}</b>
            <span>{where}</span>
          </li>
        ))}
      </ul>
      <p className="mi-sm">{mapGuideCopy.theseAreTheSameSymbolsThat}</p>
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
      <p className="mi-lede">{mapGuideCopy.thisShowsCloudRainAndDarkness}</p>
      <h4>{mapGuideCopy.theSky}</h4>
      <SkyScale />
      <p>{mapGuideCopy.yellowMeansAClearSkyGrey}</p>
      <h4>{mapGuideCopy.theRain}</h4>
      <RainScale />
      <p data-rain-line>
        {on ? (line ?? mapGuideCopy.loading) : mapGuideCopy.weatherIsOffToSeeIt}
      </p>
      <p>{mapGuideCopy.blueMeansRainTheDarkerThe}</p>
      <p className="ip-small">
        {mapGuideCopy.weatherDataDeutscherWetterdienstDWDICON}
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
      <p className="mi-lede">{mapGuideCopy.thisShowsHowHighTheWaves}</p>
      <h4>
        {mapGuideCopy.whatTheColoursMean}{" "}
        <small>
          {fill(mapGuideCopy.waveHeightFeetOrMetres, {
            feetOrMetres:
              units === "ft" ? mapGuideCopy.feet : mapGuideCopy.metres,
          })}
        </small>
      </h4>
      <WaveScale units={units} />
      <p data-waves-line>
        {on
          ? (line ?? mapGuideCopy.loading)
          : mapGuideCopy.wavesAreOffToSeeThem}
      </p>
      {model === "ecmwf-wave" ? (
        <>
          <p>{mapGuideCopy.theColoursShowTheHeightOf}</p>
          <p className="ip-small">{mapGuideCopy.waveForecastECMWFCCBY4}</p>
        </>
      ) : (
        <>
          <p>{mapGuideCopy.theColoursShowTheHeightOf2}</p>
          <p className="ip-small">
            {mapGuideCopy.waveForecastMarineInstituteCCBY}
          </p>
        </>
      )}
    </>
  );
}

/** The chart's parts, each in the symbol INT 1 gives it, and where it is. */
const SYMBOLS: readonly [ReactNode, string, string][] = [
  [
    <NamesGlyph size={32} />,
    mapGuideCopy.spot,
    mapGuideCopy.eachPlaceToRideAndIts,
  ],
  [
    <TintsGlyph size={32} />,
    mapGuideCopy.depthColours,
    mapGuideCopy.inLayersDepths,
  ],
  [
    <SoundingsGlyph size={32} />,
    mapGuideCopy.depthLinesAndNumbers,
    mapGuideCopy.inLayersDepths,
  ],
  [<ReliefGlyph size={32} />, mapGuideCopy.hills, mapGuideCopy.inLayersDepths],
  [
    <TidalDepthGlyph size={32} />,
    mapGuideCopy.dryAtLowTide,
    mapGuideCopy.onTheMapTide,
  ],
  [
    <CurrentsGlyph size={32} />,
    mapGuideCopy.current,
    mapGuideCopy.inLayersCurrents,
  ],
  [
    <SatelliteGlyph size={32} />,
    mapGuideCopy.satellitePhoto,
    mapGuideCopy.inLayersSatellitePhoto,
  ],
  [
    <LoupeGlyph size={32} />,
    mapGuideCopy.compass,
    mapGuideCopy.roundTheSpotYouPicked,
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
      <p className="mi-lede">{mapGuideCopy.starsShowHowGoodTheWind}</p>
      <div
        className="mi-eq"
        role="img"
        aria-label={mapGuideCopy.weStartWithStarsForThe}
      >
        <span>
          <small>{mapGuideCopy.windSpeed}</small>
          <StarGlyphs stars={5} potential={5} size={14} />
        </span>
        <span className="mi-op">−</span>
        <span>
          <small>{mapGuideCopy.gusts}</small>
          <StarGlyphs stars={1} potential={1} size={14} slots="potential" />
        </span>
        <span className="mi-op">−</span>
        <span>
          <small>{mapGuideCopy.direction}</small>
          <StarGlyphs stars={1} potential={1} size={14} slots="potential" />
        </span>
        <span className="mi-op">=</span>
        <span>
          <small>{mapGuideCopy.yourStars}</small>
          <StarGlyphs stars={3} potential={5} size={14} />
        </span>
      </div>
      <p className="mi-sm">{mapGuideCopy.weStartWithTheWindSpeed}</p>
      <h4>{mapGuideCopy.whatTheStarsLookLike}</h4>
      <ul className="mi-keys">
        <Key
          mark={<StarGlyphs stars={3} potential={5} size={10} />}
          name={mapGuideCopy.filledStar}
        >
          {mapGuideCopy.countTheseTheyAreTheRating}
        </Key>
        <Key
          mark={<StarGlyphs stars={3} potential={5} size={10} />}
          name={mapGuideCopy.emptyStar}
        >
          {mapGuideCopy.aStarWeTookOffBecause}
        </Key>
        <Key
          mark={<StarGlyphs stars={1} potential={2} size={10} />}
          name={mapGuideCopy.dot}
        >
          {mapGuideCopy.theWindIsTooLightOr}
        </Key>
        <Key mark={<span className="mi-dark" />} name={mapGuideCopy.striped}>
          {mapGuideCopy.itIsDarkWeDontGive}
        </Key>
        {starsFrom.model === BLEND_MODEL ? (
          <Key
            mark={<StarGlyph size={22} />}
            name={mapGuideCopy.yourForecastBlend}
          >
            {mapGuideCopy.yourStarsUseAnAverageOf}
          </Key>
        ) : (
          <Key
            mark={<StarGlyph size={22} />}
            name={say(mapGuideCopy.yourForecastModel, { model })}
          >
            {fill(mapGuideCopy.yourStarsAndTheSpotFinders, {
              thenAnother: then
                ? say(mapGuideCopy.whenItRunsOutWeUse, { model: then })
                : "",
            })}
          </Key>
        )}
      </ul>
      <h4>{mapGuideCopy.yourSettings}</h4>
      <p className="mi-fig">
        {fill(mapGuideCopy.starsRider, { rider: riderLine(rider) })}
      </p>
      <p className="mi-fig">
        {fill(mapGuideCopy.starsStartAtMinKnFive, {
          min: Math.round(band.min),
          sweetLow: Math.round(band.sweetLow),
          sweetHigh: Math.round(band.sweetHigh),
          max: Math.round(band.max),
        })}
      </p>
      <p className="mi-sm">{mapGuideCopy.youCanChangeHowMuchWind}</p>
      <a
        className="mi-more"
        href={
          spotId
            ? `${STARS_HREF}?spot=${encodeURIComponent(spotId)}`
            : STARS_HREF
        }
      >
        {mapGuideCopy.readMoreAboutHowTheStars}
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
      <p className="mi-lede">{mapGuideCopy.theColoursOnTheMapShow}</p>
      <h4>
        {mapGuideCopy.windSpeed} <small>{mapGuideCopy.knots}</small>
      </h4>
      <KnotScale />
      <h4>{mapGuideCopy.twoWaysToSeeTheWind}</h4>
      <div className="mi-two">
        {(
          [
            [
              <ColouredWindGlyph size={40} />,
              mapGuideCopy.colours,
              mapGuideCopy.theColourOfTheSeaShows,
            ],
            [
              <ParticlesGlyph size={40} />,
              mapGuideCopy.movingWindLines,
              mapGuideCopy.theLinesMoveTheWayThe,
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
      <h4>{mapGuideCopy.whatTheNumbersMean}</h4>
      <div className="mi-beside">
        <span className="mi-wind-fig">
          17<small>g23</small>
        </span>
        <p>{mapGuideCopy.theFirstNumberIsTheAverage}</p>
      </div>
      <h4>{mapGuideCopy.liveWind}</h4>
      <div className="mi-beside">
        <span className="mi-obs" aria-hidden="true">
          14<sup>19</sup>
        </span>
        <p>{mapGuideCopy.theGoldLabelsShowRealWind}</p>
      </div>
      <p className="ip-small">{mapGuideCopy.containsMetEireannDataCCBY}</p>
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
      <p className="mi-lede">{mapGuideCopy.aForecastModelIsAComputer}</p>
      <BlendFigure />
      <h4>
        {mapGuideCopy.theModels}{" "}
        <small>{mapGuideCopy.yourStarsUseTheUnderlinedOne}</small>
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
                  ? mapGuideCopy.yourModel
                  : entry.id === then
                    ? mapGuideCopy.laterDays
                    : ""}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mi-sm">{mapGuideCopy.youCanChooseWhichModelYour}</p>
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
        {mapGuideCopy.closeTHEYAGREE}
      </text>
      <text x="400" y="142">
        {mapGuideCopy.apartTHEYDONT}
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
      <p className="mi-lede">{mapGuideCopy.seePhotosOfTheCoastTaken}</p>
      <ul className="mi-keys">
        <Key mark={<HighTideGlyph size={28} />} name={mapGuideCopy.highTide}>
          {mapGuideCopy.theWaterCoversTheSand}
        </Key>
        <Key mark={<LowTideGlyph size={28} />} name={mapGuideCopy.lowTide}>
          {mapGuideCopy.youCanSeeTheSandbanksAnd}
        </Key>
      </ul>
      {(line || error) && (
        <p className={`k-sat${error ? " is-error" : ""}`} role="status">
          {error ?? line}
        </p>
      )}
      {tides && <p className="mi-fig">{satelliteTidesLine(tides)}</p>}
      <p className="mi-sm">
        {fill(mapGuideCopy.thePhotosAreFromTheSentinel, {
          satelliteTidesNote: SATELLITE_TIDES_NOTE,
        })}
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
        <p className="mi-lede">{mapGuideCopy.aFreeWindWaveAndTide}</p>
      </div>
      <p>{mapGuideCopy.pickASpotToSeeHow}</p>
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
