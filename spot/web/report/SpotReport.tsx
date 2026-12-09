/**
 * A riding place as a spot report: the way back to the Spot finder and its
 * name, then the days pinned at the top, the chosen hour on small cards beside a small satellite picture with the
 * chart's loupe, and the graphs, each with the days along its head and the
 * model tabs and the rows' switches over it (or the table), then any weather
 * warnings and bathing water
 * notices, and the spot's own notes. Two faces, sentence-case labels, the
 * stars as stars.
 */
import {
  createContext,
  memo,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  MIN_ARROW_MS,
  currentFigure,
  currentText,
  currentUnits,
} from "../../../force5/src/currentReading";
import { faintRose, loupeRose, roseScale } from "../../../force5/src/focus";
import {
  BLEND_MODEL,
  STARS_MODELS,
  chosenModel,
  modelName,
} from "../../../force5/src/lead";
import { modelEntry, modelHue } from "../../../force5/src/manifests";
import { POINT_SOURCE_KM } from "../../../force5/src/pointSource";
import { rainTint, DRY_MM_PER_HOUR } from "../../../force5/src/rain";
import { shoreFacing } from "../../../force5/src/shoreFacing";
import { shoreAngle, type ShoreAngle } from "../../../force5/src/stars";
import {
  FINDER_HREF,
  cameFromFinder,
  spotHref,
} from "../../../force5/src/siteNav";
import { LEVEL_LABEL, MET_WARNINGS_PAGE } from "../../../force5/src/warnings";
import { BEACHES_PAGE } from "../../../force5/src/waterQuality";
import type { Rider } from "../../../force5/src/stars";
import {
  FEET_PER_METRE,
  unitLabel,
  waveFigure,
  waveRange,
  waveText,
  type Units,
  type WaveUnits,
} from "../../../force5/src/units";
import {
  NETWORK_LABEL,
  observationAge,
  type SeaTemperatureNetwork,
} from "../../../force5/src/seaTemperature";
import { windCss } from "../../../force5/src/windCss";
import {
  measuredAt,
  measuredNow,
  pairStation,
  pairedName,
  type MeasuredReading,
  type Paired,
  type WindReading,
} from "../../../force5/src/windObs";
import { useWindObs } from "../../../shared/web/useWindObs";
import type {
  NearbySpot,
  RidingSpot,
  SpotForecast,
  SpotSea,
} from "../../../mcp/api/forecast";
import {
  useSpotCurrents,
  type SpotCurrents,
} from "../../../shared/web/useSpotCurrents";
import { createPortal } from "react-dom";
import {
  ArrowLeft,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  SlidersHorizontal,
  X as Cross,
} from "lucide-react";
import {
  Button,
  Chip,
  Dialog,
  Disclosure,
  NoticeMark,
  Segmented,
  SettingChoice,
  SettingRow,
  SettingRows,
  Switch,
} from "../../../ui";
import {
  loadPrefs,
  saveSpotRows,
  withRiderModel,
  type NightHours,
  type SpotRowKey,
} from "../../../force5/src/prefs";
import {
  afterDark,
  fold,
  keptSpans,
  unfolded,
  type Fold,
} from "../../../shared/web/afterDark";
import { RatingTip } from "../../../ui/RatingTip";
import { ReadingGlyph, type Reading } from "../../../shared/web/readingGlyphs";
import { starsText } from "../../../force5/src/stars";
import { waveStars, type WaveRating } from "../../../force5/src/waveStars";
import {
  faceFigure,
  faceText,
  seaFace,
  swellText,
  type Face,
} from "../../../force5/src/waveFace";
import { warningName } from "../Warnings";
import { noticeWords, restrictionShort } from "../WaterQuality";
import { NO_RING, RING, tv } from "../../../ui/tv";
import { useClickLeavesNoRing } from "../../../ui/useClickLeavesNoRing";
import { SkyGlyph } from "../glyphs";
import { pictureCredit, type PictureTide } from "../satellite";
import {
  REPORT_DAYS,
  HOUR,
  clock,
  compass,
  daySun,
  dayNames,
  dublinDate,
  nextGoodWindow,
  type StarWindow,
  dublinHour,
  dublinMidnight,
  groupDays,
  gustShown,
  windSay,
  spotRows,
  tideCurve,
  tideHeightAt,
  tideTrend,
  tideTurns,
  type DaySun,
  type SpotRow,
} from "../spot";
import { useSpotPicture } from "../useSpotPicture";
import { useWidth } from "../useWidth";
import { launchBed, launchDepth, type LaunchBed } from "./launch";
import {
  gustReading,
  modelSeries,
  rainPerHour,
  rowIndexAt,
  rowRain,
  type ModelSeries,
} from "./detail";
import { ClimateSections, useSheltered } from "./ClimateSections";
import { WAVE_BLEND, waveLeadOrder } from "../../../force5/src/waves";
import {
  PART_ROWS,
  partOf,
  swellShare,
  waveWeek,
  windBlend,
  type PartRow,
  type WaveRow,
  type WaveWeek,
  type WindBlendAt,
} from "./blends";
import { spotSquare } from "../../../force5/src/spotData";
import { useWaveBlend } from "../../../shared/web/useWaveBlend";
import {
  waveBlendHours,
  type WavePartHour,
} from "../../../force5/src/waveBlend";
import { PhotoLoupe } from "./PhotoLoupe";
import {
  EASE_OUT_CSS,
  OPEN_MS,
  stack,
  stillWanted,
  useEased,
  useOpening,
  type Eased,
  type Stack,
} from "./opening";
import {
  besideMark,
  dayCard,
  rowAt,
  smoothPath,
  standIn,
  weekStart,
  type DayCard,
} from "./report";

const styles = tv({
  slots: {
    main: "flex flex-col pb-12",
    title: "flex items-center justify-between gap-4 pt-2 pb-2",
    // The way back and the name: the arrow's glyph on the page's left edge,
    // its round target reaching out past it.
    lead: "flex min-w-0 items-center gap-1",
    back: "-ml-2.5 pointer-coarse:-ml-3",
    // Under a point's name, its words in line with the name's, past the
    // arrow (its 40 px target, less the 10 it reaches out, and the gap).
    pointLine: "m-0 pl-8.5 font-body text-prose text-ink-2 pointer-coarse:pl-9",
    name: "m-0 font-display text-big-sm font-semibold text-ink wide:text-big",
    acts: "flex shrink-0 items-center gap-2",
    // The hour's cards: the next good window over the four cards (wind,
    // waves, tide and weather at the chosen hour), and the picture under them
    // on a phone, beside them wider, its foot level with theirs.
    hero: "mt-2 grid gap-2 rail:gap-3",
    heroCards: "grid min-w-0 content-start gap-2 rail:gap-3",
    // The next good window: a bar the width of the cards, a tap goes to it
    // (a Button, its look the cards').
    next: "flex h-auto w-full min-w-0 items-center justify-between gap-3 rounded-surface bg-sunken on-card px-3.5 py-2.5 text-left font-body text-body font-normal text-ink-2",
    nextTap: "not-disabled:hover:bg-line",
    // Its name goes onto a second line where a narrow phone has no room.
    nextName: "min-w-0 font-semibold whitespace-normal text-ink",
    nextGo:
      "flex shrink-0 items-center gap-2 font-semibold whitespace-nowrap text-ink tabular-nums",
    cards: "grid min-w-0 grid-cols-2 gap-2 rail:gap-3",
    card: "flex min-w-0 flex-col gap-0.5 rounded-surface bg-sunken on-card px-3.5 pt-2.5 pb-2",
    cardHead:
      "flex min-h-4 min-w-0 items-center justify-between gap-2 font-body text-label text-ink-muted",
    cardName: "min-w-0 truncate",
    cardFigure:
      "flex min-w-0 items-baseline gap-1.5 font-body text-lead font-semibold whitespace-nowrap text-ink tabular-nums rail:text-big-sm",
    cardUnit: "text-body font-medium text-ink-2",
    cardGust: "text-gust-ink",
    // Up to two lines, so a phone's narrow card keeps the waves' sea and
    // water temperature rather than cutting them off.
    cardLine:
      "min-w-0 line-clamp-2 font-body text-body text-ink-2 tabular-nums",
    line: "font-body text-prose text-ink-2",
    off: "text-pen",
    notices: "pt-9",
    sectionHead: "mb-3.5 flex flex-wrap items-center justify-between gap-2.5",
    h2: "m-0 font-body text-lead font-semibold text-ink",
    section: "pt-9",
    link: [
      "font-body text-body font-medium text-ink underline underline-offset-4 decoration-line",
      RING,
    ],
    // A card a day, as many as the forecast reaches: they share the width
    // while they fit, and scroll sideways past it.
    week: "mask-fade-end relative flex min-w-0 flex-1 gap-2 overflow-x-auto scrollbar-none pr-6",
    weekRow: "flex items-center gap-1.5",
    // The days, pinned under the site's bar as the page scrolls, the width
    // of the page (`top` is the bar's height).
    whenBar: [
      "sticky top-16 z-panel -mx-4 border-0 border-b border-line bg-ground px-4 pt-2 pb-2.5",
      "max-wide:top-14 wide:-mx-6 wide:px-6",
    ],
    // The outline round the days the graph has on screen, laid over the
    // strip and slid along it as the graph scrolls (`paintDayWindow`).
    dayWindow:
      "pointer-events-none absolute top-0 bottom-0 z-1 rounded-surface inset-ring-2 inset-ring-ink-2",
    // A day's card, small enough to stay pinned at the top: its name, its
    // best stars and its wind's range on one line, and the day's wind curve.
    day: [
      "group grid min-w-24 flex-1 shrink-0 content-start gap-1 overflow-hidden rounded-surface border-0 bg-sunken on-card px-2 pt-1.5 text-left text-ink wide:min-w-36",
      "cursor-pointer transition-colors duration-fast hover:bg-line",
      RING,
    ],
    // The day the chosen hour is in: the whole card in ink.
    dayOn: "bg-inverse text-ink-inverse hover:bg-inverse",
    dayLine: "flex min-w-0 items-center justify-between gap-2",
    dayName:
      "justify-self-start font-body text-body font-semibold whitespace-nowrap",
    dayDate: "ml-1 font-normal opacity-70",
    range: "font-body text-body font-semibold whitespace-nowrap",
    small:
      "font-body text-caption font-normal text-ink-muted group-aria-pressed:text-ink-inverse group-aria-pressed:opacity-70",
    // The curve runs to the card's edges, along its foot.
    spark: "-mx-2 block h-4 w-auto justify-self-stretch",
    // Where the wind at Now was measured: quiet, on the card's label.
    roSource: "font-normal",
    // The band names in a column of their own beside the hours, so no name
    // ever sits over an hour's figures. On a phone the hours run under the
    // column, the full width of the card, and the names fold away to the
    // left while the hours are moved on and come back as they are moved back
    // (`folded`); the hours start clear of the column (`NAMES_NARROW`).
    gbox: "relative grid grid-cols-graph-narrow rounded-surface bg-sunken on-card pb-1.5 wide:grid-cols-graph",
    gl: "relative max-wide:pointer-events-none max-wide:z-2 max-wide:col-start-1 max-wide:row-start-2 max-wide:overflow-clip",
    glSlide: [
      "h-full rounded-bl-surface border-0 border-r border-line bg-sunken",
      "transition-transform duration-fast motion-reduce:transition-none",
    ],
    // The days along the top of each graph, on the graph's own hours: each
    // name held at the strip's left edge while its day is on screen, and held
    // at the top of the screen while its graph is.
    dayHeads:
      "sticky top-0 z-3 col-span-full grid h-8 grid-cols-graph-narrow items-center rounded-t-surface bg-sunken max-wide:overflow-clip wide:grid-cols-graph",
    // Over the corner above the names, on a phone, folding with them.
    headCover: [
      "max-wide:z-1 max-wide:col-start-1 max-wide:row-start-1 max-wide:h-full max-wide:rounded-tl-surface max-wide:bg-sunken",
      "transition-transform duration-fast motion-reduce:transition-none",
    ],
    headStrip:
      "h-full overflow-hidden max-wide:col-span-full max-wide:col-start-1 max-wide:row-start-1",
    headRow: "relative h-full",
    dayHead: "absolute top-0 h-full border-0 border-l border-line",
    dayHeadFirst: "border-l-0",
    dayHeadName:
      "sticky left-0 inline-flex h-full items-center gap-1.5 bg-sunken pr-3 pl-2 font-body text-body font-semibold whitespace-nowrap text-ink",
    dayHeadLight: "font-normal text-ink-muted tabular-nums",
    // The rail along the top of each graph's plot, its own lane for what
    // says the hour, so nothing there covers a name or a figure: the hour
    // under the cursor (or held, or stepped to with the keys).
    cursorSpot:
      "pointer-events-none absolute top-1 z-2 inline-flex -translate-x-1/2 items-center",
    cursorTag: [
      "inline-flex items-center gap-1 rounded-full bg-inverse px-2 py-0.5",
      "font-body text-label font-semibold whitespace-nowrap text-ink-inverse tabular-nums",
    ],
    cursorTagFocus: "outline-2 outline-offset-2 outline-focus",
    // Let go of a held hour, inside the tag that says it.
    letGo:
      "pointer-events-auto -mr-1 size-4 text-ink-inverse hover:bg-transparent hover:opacity-70",
    // Where now is, on the same rail.
    nowTag:
      "pointer-events-none absolute top-1 z-1 -translate-x-1/2 rounded-full bg-sunken px-1.5 py-0.5 font-body text-label font-semibold whitespace-nowrap text-now",
    // The two arrows at the strip's end that move the hours a day at a time.
    arrows: "flex shrink-0 items-center gap-0.5 max-wide:hidden",
    // A band's glyph, in a strip as tall as its band, the unit of its
    // figures under it; a band with no glyph (a swell, the wind sea) gives
    // its name, a word to a line.
    glBand: "absolute inset-x-0",
    glGlyph: "flex h-4 items-center pl-1.5 text-ink-2 wide:pl-3",
    glUnit:
      "block h-4 pl-1.5 font-body text-caption leading-4 font-normal whitespace-nowrap text-ink-muted wide:pl-3",
    glName: [
      "block pl-1.5 font-body text-caption leading-4 font-medium text-ink-muted wide:pl-3",
    ],
    // Sideways through the hours without a bar drawn over them: a wheel, a
    // drag, the arrows in the head or the strip of days moves them. The
    // focus ring stands on the cursor's tag, never round the whole graph.
    graph: [
      "mask-fade-x relative overflow-x-auto overscroll-x-contain scrollbar-none",
      "max-wide:col-span-full max-wide:col-start-1 max-wide:row-start-2",
      NO_RING,
    ],
    // The week's two sections, Wind and then Waves, each under a heading:
    // the title on the left, and on the right Wind's Graph | Table switch
    // (a phone's Model and rows button before it), and the wave models Waves
    // reads. The same in the graphs and the table.
    weekHead:
      "mt-3 mb-1 flex flex-wrap items-center justify-between gap-x-2.5 gap-y-1",
    weekAside: "ml-auto flex min-w-0 items-center gap-2",
    h3: "m-0 font-body text-lead font-semibold text-ink",
    weekSub: "font-body text-body text-ink-muted",
    // The hour's card beside the pointer or under a finger: the hour, then
    // the row under it broken down, a line each, in three columns.
    hourLabel: [
      "pointer-events-none absolute z-6 grid w-max max-w-72 -translate-y-1/2 gap-x-3 gap-y-px rounded-control bg-ground px-2.5 py-1.5 shadow-float inset-ring-1 inset-ring-line *:col-span-full",
      "font-body text-label text-ink tabular-nums",
    ],
    hourLabelLine: "flex items-center gap-1.5",
    hourLabelQuiet: "font-normal text-ink-2",
    // Its head: the hour, and what the hour is like on its right.
    cardTop: "mb-0.5 flex items-center justify-between gap-4 whitespace-nowrap",
    cardSub: "min-w-0 truncate font-normal text-ink-muted",
    // A line of it, on one line whatever its width, in the card's three
    // columns (`CARD_COLUMNS`): the name, the figure, and the gust or the
    // period in a smaller, quieter column of its own.
    cardRow: "grid grid-cols-subgrid items-center whitespace-nowrap",
    cardRowName: "flex min-w-0 items-center gap-1.5 font-normal text-ink-2",
    cardRowFigure: "text-right font-semibold text-ink",
    cardRowAside: "font-normal text-caption text-ink-muted",
    // The rule over the hour's own total.
    cardRule: "my-0.5 h-px bg-line",
    sky: "pointer-events-none absolute left-0 flex items-center gap-1 rounded-control font-body text-caption text-ink-2",
    skyNight: "halo-text opacity-50",
    // The key under the graph: its groups in a row, each a small heading
    // over its marks, every mark drawn at one size; two to a row on a phone.
    legend: [
      "grid grid-cols-2 gap-x-6 gap-y-5 px-1 pt-5 font-body text-caption text-ink-2",
      "wide:flex wide:flex-wrap wide:gap-x-14 wide:px-4",
    ],
    kGroup: "grid min-w-0 content-start gap-2",
    kHead: "font-medium text-ink-muted",
    kList: "m-0 grid list-none gap-1.5 p-0",
    kItem: "flex min-w-0 items-start gap-2.5",
    kMark: "mt-0.5 h-3 w-5 shrink-0 overflow-visible",
    kGlyph: "flex h-4 w-5 shrink-0 items-center text-ink-2",
    kWords: "min-w-0",
    kFigure:
      "ml-auto min-w-6 pl-2 text-right font-semibold text-ink tabular-nums",
    // The hours' table. On a phone its scroller runs out to the screen's
    // edge, so a column cut there reads as more to the right rather than as
    // the end of the card, and the hour stays put while the rest scrolls.
    // It is clipped, not hidden, so the hour can stick inside the scroller.
    scroller: "-mr-4 overflow-x-auto wide:mr-0",
    scrolled: "w-max min-w-full pr-4 wide:pr-0",
    table:
      "w-full border-collapse overflow-clip rounded-surface bg-sunken on-card font-body text-body tabular-nums",
    th: "px-3 pt-2.5 pb-2 text-left align-middle font-medium whitespace-nowrap text-ink-muted",
    // A column's glyph and the unit of its figures, on one line.
    thGlyph: "inline-flex items-center gap-1.5",
    td: "border-0 border-t border-line px-3 py-1 whitespace-nowrap pointer-coarse:py-1.5",
    hour: "sticky left-0 bg-sunken",
    // The wing the hour would take, beside its stars, where there is room.
    wing: "hidden pl-1 text-ink-2 wide:inline",
    narrow: "hidden wide:table-cell",
    guide: "grid gap-3 wide:grid-cols-2 cards:grid-cols-4",
    // Over the Wind graph on a desktop: the model tabs, a rule, and the
    // rows' switches; over the Waves graph, its rows' switches.
    tabsRow: "mb-2 flex flex-wrap items-center gap-x-3 gap-y-2",
    tabsRule: "h-5 w-px shrink-0 bg-line",
    modelTabs: "max-w-full",
    switches: "flex flex-wrap items-center gap-1.5",
    // A phone's sheet of the model and the rows: three runs of rows, kept
    // apart by space.
    sheetPart: "grid gap-4",
    // A row's name in the sheet, after the glyph the graph draws for it; a
    // row with no glyph keeps the glyph's room, so the names stand in line.
    sheetName: "inline-flex items-center gap-3",
    sheetNoGlyph: "inline-block size-4.5 shrink-0",
    // The tide switch, small, over the picture's corner.
    tideSwitch: "absolute top-2 left-2 z-1 overflow-visible shadow-float",
    // A small switch of two short words never scrolls, so it does not clip:
    // clipped, the kit's reach over and under each option on a touch screen
    // was cut back to the well, and a thumb had 32px to hit, not 46.
    shortSwitch: "overflow-visible",
    gd: "rounded-surface bg-sunken on-card p-4 wide:px-5",
    gdHead: "m-0 mb-1.5 font-body text-prose font-semibold text-ink",
    gdText: "m-0 font-body text-prose text-ink-2",
    smallPrint: "grid gap-1 pt-8 font-body text-caption text-ink-muted",
  },
  variants: {
    // With a picture: the picture beside the cards; without, the cards in a
    // row across a wide page, sharing it however many there are.
    pictured: {
      true: { hero: "wide:grid-cols-2" },
      false: {
        cards: "rail:grid-flow-col rail:grid-cols-none rail:auto-cols-fr",
      },
    },
  },
});

/** The wave rows' names in the phone's sheet, where no heading says "Waves". */
const SHEET_NAMES: Partial<Record<SpotRowKey, string>> = {
  wdir: "Wave direction",
  wmodels: "Wave models",
};
/**
 * Each row's glyph beside its name on its switch (a chip over a desktop's
 * graph, a row of the phone's sheet), the glyph the graph's column draws for
 * it. The swells have none: their name stands alone.
 */
const ROW_GLYPH: Partial<Record<SpotRowKey, Reading>> = {
  stars: "stars",
  dir: "direction",
  models: "models",
  sky: "sky",
  rain: "rain",
  tide: "tide",
  current: "current",
  wstars: "stars",
  wdir: "direction",
  wmodels: "models",
};
/** The models a rider reads, by name: the blend first, then each model. */
const MODEL_NAMES = Object.fromEntries(
  [BLEND_MODEL, ...STARS_MODELS].map((id) => [id, modelName(id)]),
) as Record<string, string>;

const STAR =
  "M12 2.6l2.75 5.6 6.15.9-4.45 4.35 1.05 6.1L12 16.65l-5.5 2.9 1.05-6.1L3.1 9.1l6.15-.9z";
const STAR_FILL = [
  "fill-line",
  "fill-stars-1",
  "fill-stars-2",
  "fill-stars-3",
  "fill-stars-4",
  "fill-stars-5",
];
/** The wave stars' greens (force5/src/waveStars.ts), one to five. */
const WAVE_STAR_FILL = [
  "fill-line",
  "fill-wave-stars-1",
  "fill-wave-stars-2",
  "fill-wave-stars-3",
  "fill-wave-stars-4",
  "fill-wave-stars-5",
];

/** A pip's height and the gap over it, in the graph's stars bands. */
const PIP = 3;
const PIP_GAP = 1.5;
/** Five pips stacked, the height of a stars band in the graph. */
const PIPS_HEIGHT = 5 * PIP + 4 * PIP_GAP;

/**
 * An hour's stars in the graph: five pips stacked up its column, as many lit
 * from the bottom as it has stars, so the count is read without a key and
 * without telling one colour from the next.
 */
function Pips({
  x,
  y,
  width,
  n,
  lit,
  ...rest
}: {
  x: number;
  y: number;
  width: number;
  n: number;
  /** The fill of a lit pip: the stars' pink, or the wave stars' green. */
  lit: string;
} & React.SVGProps<SVGGElement>) {
  return (
    <g {...rest}>
      {[0, 1, 2, 3, 4].map((k) => (
        <rect
          key={k}
          x={x}
          y={y + (4 - k) * (PIP + PIP_GAP)}
          width={width}
          height={PIP}
          rx={1}
          className={k < n ? lit : "fill-line"}
        />
      ))}
    </g>
  );
}

/**
 * The star rating, as stars: filled in the rating's colour, the rest faint;
 * the wave stars (`waves`) in their green.
 */
export function Stars({
  n,
  size = 13,
  waves = false,
  inverse = false,
}: {
  n: number;
  size?: number;
  waves?: boolean;
  /** On an inked ground (the chosen day's card): the unlit stars stronger. */
  inverse?: boolean;
}) {
  const fill = waves ? WAVE_STAR_FILL : STAR_FILL;
  const unlit = inverse ? "fill-line-strong" : fill[0];
  return (
    <span
      className="inline-flex items-center gap-px align-middle"
      role="img"
      aria-label={`${n} of 5 ${waves ? "wave stars" : "stars"}`}
      data-stars={waves ? undefined : n}
      data-wave-stars={waves ? n : undefined}
    >
      {[1, 2, 3, 4, 5].map((k) => (
        <svg
          key={k}
          width={size}
          height={size}
          viewBox="0 0 24 24"
          aria-hidden="true"
        >
          <path d={STAR} className={k <= n ? fill[n] : unlit} />
        </svg>
      ))}
    </span>
  );
}

/** The rider's wind units, for every figure the report writes. */
const UnitsContext = createContext<Units>("kn");
function useSpeed() {
  const units = useContext(UnitsContext);
  return {
    /** "16", or "F4" in Force. */
    say: (kn: number) => windSay(kn, units),
    /** The gust worth writing beside a wind, or null. */
    gust: (kn: number, gust: number | null) => gustShown(kn, gust, units),
    /** "kn", "mph"…; nothing in Force, whose figures say it. */
    unit: units === "bft" ? "" : unitLabel(units),
  };
}

/** The rider's wave units, for every height the report writes. */
const WaveUnitsContext = createContext<WaveUnits>("ft");
function useHeights() {
  const units = useContext(WaveUnitsContext);
  return {
    /** The figure in a row: "3", "<1" or "0.7". */
    figure: (m: number) => waveFigure(m, units),
    /** With its unit: "3 ft", "under 1 ft" or "0.7 m". */
    text: (m: number) => waveText(m, units),
    /** A range with its unit: "1–3 ft". */
    range: (low: number, high: number) => waveRange(low, high, units),
    /** The wave's face as a figure: "3–4" or "0.9–1.2" (force5/src/waveFace.ts). */
    faceFigure: (face: Face) => faceFigure(face, units),
    /** The face with its unit: "3–4 ft face". */
    face: (face: Face) => faceText(face, units),
    /** The sea it comes from, with its period: "2 ft @ 10 s swell". */
    swell: (m: number, period: number | null) => swellText(m, period, units),
    unit: units,
  };
}

const isOff = (shore: ShoreAngle | null | undefined) =>
  shore === "offshore" || shore === "cross-off";
const shoreWord = (shore: ShoreAngle | null | undefined) =>
  !shore ? null : shore === "cross" ? "cross-shore" : shore;
/** The shore a measured wind blows at, where the shore and the wind say. */
const measuredShore = (m: MeasuredReading, facing: number | null) =>
  facing === null || m.reading.from === null
    ? null
    : shoreAngle(m.reading.from, facing);

/**
 * A point on the open water, where the report is a point's
 * (spot/web/point.ts): the riding places around it, nearest first, and the
 * one it borrows its waves, weather, sea and tide from, if one is near.
 */
export interface ReportPoint {
  nearby: readonly NearbySpot[];
  lender: RidingSpot | null;
}

export function SpotReport({
  spot,
  forecast,
  rider,
  units,
  waveUnits = "ft",
  nightHours = "show",
  now,
  at = null,
  blendModels = [],
  waveModel = null,
  point = null,
  onRider,
  actions,
  notices,
}: {
  spot: RidingSpot;
  forecast: SpotForecast;
  rider: Rider;
  units: Units;
  /** The units every wave and swell height is shown in (Settings). */
  waveUnits?: WaveUnits;
  /**
   * Whether the week shows the hours after dark (Settings): hidden, its
   * graph is each day's hours from first light to last, the days side by
   * side (shared/web/afterDark.ts).
   */
  nightHours?: NightHours;
  now: number;
  /**
   * The hour the week opens at (`?at=`), as if the rider had put the pointer
   * on it; null, or an hour the week does not hold, opens it on now.
   */
  at?: number | null;
  /** The models the rider blends (Settings): the Wind blend band's lines. */
  blendModels?: readonly string[];
  /**
   * The wave model the rider reads the waves from (Settings), handed on past
   * its run; null for the finest model at each hour.
   */
  waveModel?: string | null;
  /** A point on the open water's report: no shore, so no stars. */
  point?: ReportPoint | null;
  /**
   * The rider changed: here, their model, chosen on the tabs over the Wind
   * graph (or in a phone's sheet), the one the map draws and the stars rate.
   * Without it there are no model tabs.
   */
  onRider?: (rider: Rider) => void;
  actions?: React.ReactNode;
  notices?: React.ReactNode;
}) {
  const s = styles();
  useClickLeavesNoRing();
  const facing = point ? null : shoreFacing(spot.id);
  // A point has no shore to rate the wind against, so its hours have no
  // stars: rated on the wind alone, they would say a beach's verdict about
  // water nobody launches from.
  const rows = useMemo(
    () =>
      spotRows(forecast.hours, now, facing, rider).map((row) =>
        point ? { ...row, rating: null } : row,
      ),
    [forecast.hours, now, facing, rider, point],
  );
  const days = useMemo(
    () =>
      groupDays(rows)
        .filter((d) => d.hasWind)
        .slice(0, REPORT_DAYS)
        .map((day) => ({
          day,
          sun: daySun(spot.lat, spot.lon, day.date),
          midnight: dublinMidnight(day.date),
        })),
    [rows, spot.lat, spot.lon],
  );
  const cards = useMemo(
    () => days.map(({ day, midnight }) => dayCard(day, now, midnight)),
    [days, now],
  );
  const turns = useMemo(() => tideTurns(forecast), [forecast]);
  const tideAt = useMemo(() => (t: number) => tideHeightAt(turns, t), [turns]);
  const [bed, setBed] = useState<LaunchBed | null>(null);
  useEffect(() => {
    // A point has no launch, so no water at one.
    if (point) return;
    let current = true;
    void launchBed(spot, facing).then((b) => current && setBed(b));
    return () => {
      current = false;
    };
  }, [spot, facing, point]);
  const depthAt = useMemo(
    () => (t: number) => (bed ? launchDepth(bed, tideAt, t) : null),
    [bed, tideAt],
  );
  const picture = useSpotPicture(spot);
  // The nearest weather station or buoy, whose readings stand beside the
  // forecast: its name and distance go wherever they are shown.
  const obs = useWindObs();
  const paired = useMemo(
    () => (obs ? pairStation(spot, obs.stations) : null),
    [obs, spot.lat, spot.lon],
  );
  // The wind now as that station measured it, while fresh: the Wind
  // card and a phone's tag at Now both say it, so they never disagree.
  const nowMeasured = useMemo(() => measuredNow(paired, now), [paired, now]);
  // The rows after dark, where the rider has hidden them: from last light
  // to first light at the spot.
  const dark = useMemo(
    () =>
      nightHours === "hide"
        ? afterDark(
            spot,
            rows.map((row) => row.time),
          )
        : null,
    [nightHours, rows, spot.lat, spot.lon],
  );
  // The hour the address opens the week at, while the rows hold it: the
  // row it falls in, focused as a pointer resting on it would focus it. One
  // after dark, hidden, opens on the next first light.
  const [opening] = useState(() => {
    const row = at === null ? null : rowIndexAt(rows, at);
    if (row === null || !dark) return row;
    const lit = dark.findIndex((night, i) => i >= row && !night);
    return lit < 0 ? null : lit;
  });
  const [focus, setFocus] = useState<number | null>(
    opening === null ? null : rows[opening].time,
  );
  const [view, setView] = useState<"graph" | "table">("graph");
  const [tidePicked, setTide] = useState<PictureTide | null>(null);
  const [dayAt, setDayAt] = useState(() => {
    if (opening === null) return 0;
    const date = dublinDate(rows[opening].time);
    return Math.max(
      0,
      days.findIndex(({ day }) => day.date === date),
    );
  });
  // The current, the place's own (a point's too: the nearest water in the
  // currents' frames), on the rows' hours.
  const currentPlace = useMemo(
    () => ({ id: point ? undefined : spot.id, lat: spot.lat, lon: spot.lon }),
    [point, spot.id, spot.lat, spot.lon],
  );
  const axis = useMemo(
    () => rows.map((row) => new Date(row.time).toISOString()),
    [rows],
  );
  const current = useSpotCurrents(true, currentPlace, axis);
  const rain = useMemo(() => rainPerHour(forecast.hours), [forecast.hours]);
  const models = useMemo(
    () => (point ? [] : modelSeries(rows, blendModels)),
    [rows, blendModels, point],
  );
  const [scrollTo, setScrollTo] = useState<WeekMove | null>(null);
  // An hour picked at the top of the page (the next good window): the
  // graphs go to it.
  const [follow, setFollow] = useState<HourMove | null>(null);
  // The models' blend, said in the Wind blend band alone: the headline wind
  // and the stars stay the one model's own.
  const blend = useMemo(() => windBlend(rows), [rows]);
  // The waves: one model's own at each hour, the rider's or the finest, with
  // the published wave blend beside them where it has the place (a point's
  // are the riding place's it borrows them from).
  const waveFrom = point ? point.lender : spot;
  const squares = useMemo(
    () => (waveFrom ? [spotSquare(waveFrom.lat, waveFrom.lon)] : null),
    [waveFrom?.lat, waveFrom?.lon],
  );
  const { blend: waveBlend } = useWaveBlend(squares);
  const waves = useMemo(
    () =>
      waveWeek(
        rows,
        waveBlend && waveFrom ? waveBlendHours(waveBlend, waveFrom.id) : null,
        waveLeadOrder(waveModel),
        waveModel === WAVE_BLEND,
      ),
    [rows, waveBlend, waveFrom?.id, waveModel],
  );
  // No Waves section on water the open sea's waves do not reach (a lake, a
  // harbour), as the spot's year has none, or where no wave model reaches.
  const sheltered = useSheltered(point ? null : spot.id);
  const seaShown =
    sheltered === false && waves.rows.some((r) => r !== null) ? waves : null;

  // The wave stars at each row, by day (force5/src/waveStars.ts): the Waves
  // section's row and the Waves card.
  const waveRated = useMemo(
    () =>
      rows.map((r, i) => {
        const w = seaShown?.rows[i];
        return w && w.heightM !== null && r.hour.daylight
          ? waveStars({
              height: w.heightM,
              period: w.periodS,
              direction: w.from,
              windFrom: r.hour.wind?.direction_deg ?? null,
              facing,
            })
          : null;
      }),
    [rows, seaShown, facing],
  );
  // The wave's face on the beach at each row (force5/src/waveFace.ts): the
  // figure the Waves card and the hour's card lead with.
  const waveFaces = useMemo(
    () =>
      rows.map((_, i) => {
        const w = seaShown?.rows[i];
        return w && w.heightM !== null
          ? seaFace(
              { height: w.heightM, period: w.periodS, direction: w.from },
              facing,
            )
          : null;
      }),
    [rows, seaShown, facing],
  );
  const goodWindow = useMemo(() => nextGoodWindow(rows, now), [rows, now]);
  const nowRow = rowAt(rows, now);
  const shown = focus === null ? nowRow : rowAt(rows, focus);
  // The day the strip marks: the day of the hour read out in the graph, the
  // pressed day in the table.
  const dayOn =
    view === "graph"
      ? Math.max(
          0,
          days.findIndex(
            ({ day }) => day.date === dublinDate(shown?.time ?? now),
          ),
        )
      : dayAt;
  const dayStrip = useDayInView(dayOn);
  // The one hour the top of the page reads, the picture and the cards alike:
  // the hour picked in the week, or now.
  const heroAtNow = shown === nowRow;
  const heroAt = heroAtNow || !shown ? now : shown.time;
  const dayWindow = useRef<HTMLDivElement>(null);
  // The day cards, pinned under the site's bar; what else holds to the top
  // of the screen holds under them.
  const [whenBar, setWhenBar] = useState<HTMLDivElement | null>(null);
  const pinnedAt = usePinnedFoot(whenBar);
  // What the page scrolls into view (a jump to the week, the keys' focus)
  // lands under the pinned bars, not behind them.
  useEffect(() => {
    const root = document.documentElement;
    root.style.scrollPaddingTop = pinnedAt ? `${pinnedAt}px` : "";
    return () => {
      root.style.scrollPaddingTop = "";
    };
  }, [pinnedAt]);
  /** An hour picked at the top of the page: the page goes to it. */
  const pickHour = (time: number) => {
    setFocus(time);
    const day = days.findIndex((d) => d.day.date === dublinDate(time));
    if (day >= 0) setDayAt(day);
    setFollow({ time, at: Date.now() });
  };
  // Where the graph puts its arrows, at the end of the strip of days.
  const [arrowsAt, setArrowsAt] = useState<HTMLDivElement | null>(null);
  const viewSwitch = (
    <Segmented
      aria-label="View"
      size="sm"
      className={s.shortSwitch()}
      value={view}
      onChange={(v) => {
        setView(v);
        // A graph drawn again does not replay the last hour picked.
        setFollow(null);
      }}
      options={[
        { value: "graph", label: "Graph" },
        { value: "table", label: "Table" },
      ]}
    />
  );
  // The graphs' rows, as the rider last switched them (force5.prefs.v1): a
  // row switched off folds away, and stays off on the next visit.
  const [rowsOn, setRowsOn] = useState(() => loadPrefs().spotRows);
  const switchRow = (key: SpotRowKey) => {
    const next = { ...rowsOn, [key]: !rowsOn[key] };
    setRowsOn(next);
    saveSpotRows(next);
  };
  const wide = useWide();
  const [sheet, setSheet] = useState(false);
  // Grown past a phone's width, the sheet is gone: it does not come back
  // unasked when the window narrows again.
  useEffect(() => {
    if (wide) setSheet(false);
  }, [wide]);
  // The switches name only rows the place has: no stars at a point on the
  // open water, no Models row without models, no Swells without a split.
  const hasSwells = !!seaShown?.rows.some((r) =>
    PART_ROWS.some(([key]) => (partOf(r, key)?.heightM ?? 0) >= MIN_TRAIN_M),
  );
  const windSwitches = (
    [
      ["stars", "Stars", !point],
      ["dir", "Direction", true],
      ["models", "Models", models.length > 0],
      ["sky", "Sky", true],
      ["rain", "Rain", true],
      ["tide", "Tide", true],
      ["current", "Current", true],
    ] as const
  ).filter(([, , has]) => has);
  const waveSwitches = seaShown
    ? (
        [
          ["wstars", "Wave stars", !point],
          ["wdir", "Direction", true],
          ["wmodels", "Models", true],
          ["swells", "Swells", hasSwells],
        ] as const
      ).filter(([, , has]) => has)
    : [];
  const rowSwitches = (
    list: readonly (readonly [SpotRowKey, string, boolean])[],
    section: "Wind" | "Wave",
  ) => (
    <div
      className={s.switches()}
      role="group"
      aria-label={`${section} rows`}
      data-row-switches={section.toLowerCase()}
    >
      {list.map(([key, name]) => (
        <Chip
          key={key}
          pressed={rowsOn[key]}
          onClick={() => switchRow(key)}
          icon={ROW_GLYPH[key] && <ReadingGlyph of={ROW_GLYPH[key]} />}
          data-row-switch={key}
        >
          {name}
        </Chip>
      ))}
    </div>
  );
  // On a phone, the same switches as rows in the sheet, the waves' named in
  // full ("Wave direction", not "Direction" under a heading).
  const sheetSwitches = (
    list: readonly (readonly [SpotRowKey, string, boolean])[],
    section: "Wind" | "Wave",
  ) => (
    <SettingRows
      role="group"
      aria-label={`${section} rows`}
      data-row-switches={section.toLowerCase()}
    >
      {list.map(([key, name]) => {
        const full = SHEET_NAMES[key] ?? name;
        return (
          <SettingRow
            key={key}
            name={
              <span className={s.sheetName()}>
                {ROW_GLYPH[key] ? (
                  <ReadingGlyph of={ROW_GLYPH[key]} size={18} />
                ) : (
                  <span className={s.sheetNoGlyph()} />
                )}
                {full}
              </span>
            }
          >
            <Switch
              checked={rowsOn[key]}
              onChange={() => switchRow(key)}
              aria-label={full}
              data-row-switch={key}
            />
          </SettingRow>
        );
      })}
    </SettingRows>
  );
  // The model the rider reads, the one the map draws and the stars rate:
  // the blend first, then each model.
  const model = chosenModel(rider.starsFrom);
  const modelTabs = onRider ? (
    <Segmented<string>
      aria-label="Model"
      size="sm"
      className={s.modelTabs()}
      value={model}
      onChange={(id) => onRider(withRiderModel(rider, id))}
      options={[BLEND_MODEL, ...STARS_MODELS].map((id) => ({
        value: id,
        label: modelName(id),
      }))}
    />
  ) : null;
  // On a desktop, over each graph: the Wind graph's model tabs and its rows,
  // and the Waves graph's rows. On a phone, one button in the Wind heading
  // opens a sheet with all of them.
  const windTabs = wide ? (
    <div className={s.tabsRow()} data-graph-tabs="wind">
      {modelTabs}
      {modelTabs && <span className={s.tabsRule()} aria-hidden="true" />}
      {rowSwitches(windSwitches, "Wind")}
    </div>
  ) : null;
  const waveTabs =
    wide && waveSwitches.length > 0 ? (
      <div className={s.tabsRow()} data-graph-tabs="waves">
        {rowSwitches(waveSwitches, "Wave")}
      </div>
    ) : null;
  const sheetButton = wide ? null : (
    // The sliders alone, as the finder's own options are: the sheet it
    // opens is named, and so is the button, to a screen reader and a hover.
    <Button
      size="sm"
      variant="soft"
      icon
      aria-haspopup="dialog"
      aria-label="Model and rows"
      title="Model and rows"
      onClick={() => setSheet(true)}
      data-rows-button
    >
      <SlidersHorizontal size={16} strokeWidth={1.75} aria-hidden="true" />
    </Button>
  );
  // The row the cards read: the chosen hour's, or now's.
  const heroRow = shown ?? nowRow;
  const heroIndex = heroRow ? rows.indexOf(heroRow) : -1;
  // A day pressed in the strip, or today: the week lets go of a held hour.
  const [backToNow, setBackToNow] = useState(0);
  // A day pressed: the whole page goes to it, at the hour the rider has picked
  // on the clock, else midday, as the finder opens a day. Today is the hour now.
  const chooseDay = (i: number) => {
    const date = days[i].day.date;
    setDayAt(i);
    setTide(null);
    if (date === dublinDate(now)) {
      setFocus(null);
      setBackToNow(Date.now());
      setScrollTo({ day: i, at: Date.now(), time: null });
      return;
    }
    const clock = focus === null ? 12 : dublinHour(focus);
    const time = rowAt(rows, dublinMidnight(date) + clock * HOUR)?.time ?? null;
    setFocus(time);
    setScrollTo({ day: i, at: Date.now(), time });
  };
  const scale = useMemo(() => roseScale(units), [units]);
  // At Now the picture's rose says the wind the station measured, as the
  // Wind card at Now and a phone's tag do; a reading with no direction has no
  // rose to draw, so the forecast's stands then.
  const loupeMeasured =
    shown !== null && shown === nowRow && nowMeasured?.reading.from != null
      ? nowMeasured
      : null;
  const loupe = loupeMeasured
    ? loupeRose(
        rider,
        {
          windKn: loupeMeasured.reading.windKn,
          gustKn: loupeMeasured.reading.gustKn,
          from: loupeMeasured.reading.from,
          daylight: shown!.hour.daylight,
        },
        facing,
        units,
      )
    : shown?.hour.wind
      ? loupeRose(
          rider,
          {
            windKn: shown.hour.wind.wind_kn,
            gustKn: shown.hour.wind.gust_kn,
            from: shown.hour.wind.direction_deg,
            daylight: shown.hour.daylight,
          },
          facing,
          units,
        )
      : null;
  const loupeWind = loupeMeasured
    ? {
        windKn: loupeMeasured.reading.windKn,
        from: loupeMeasured.reading.from!,
      }
    : {
        windKn: shown?.hour.wind?.wind_kn ?? null,
        from: shown?.hour.wind?.direction_deg ?? null,
      };
  const loupeFaint = faintRose(
    rider,
    { ...loupeWind, daylight: !!shown?.hour.daylight },
    facing,
  );
  const heights = turns.map((t) => t.height);
  const tideHere = tideAt(heroAt);
  const tideShown: PictureTide =
    tideHere !== null &&
    heights.length &&
    tideHere > (Math.max(...heights) + Math.min(...heights)) / 2
      ? "high"
      : "low";
  const tide = tidePicked ?? tideShown;

  return (
    <UnitsContext.Provider value={units}>
      <WaveUnitsContext.Provider value={waveUnits}>
        <main className={s.main()}>
          <section className={s.title()}>
            <div className="grid min-w-0 gap-1">
              <div className={s.lead()}>
                <BackToFinder />
                <h1 className={s.name()}>{spot.name}</h1>
              </div>
              {point && <PointLine point={point} />}
            </div>
            <div className={s.acts()}>{actions}</div>
          </section>
          <section className="pt-2" aria-labelledby="the-week">
            <h2 className="sr-only" id="the-week">
              The days ahead
            </h2>
            <div className={s.whenBar()} ref={setWhenBar} data-when-bar>
              <div className={s.weekRow()}>
                <div
                  ref={dayStrip}
                  className={s.week()}
                  role="group"
                  aria-label="Days"
                >
                  {cards.map((card, i) => (
                    <DayButton
                      key={card.date}
                      card={card}
                      rated={!point}
                      on={i === dayOn}
                      onClick={() => chooseDay(i)}
                    />
                  ))}
                  {view === "graph" && (
                    <div
                      ref={dayWindow}
                      className={s.dayWindow()}
                      data-day-window
                      aria-hidden="true"
                    />
                  )}
                </div>
                <div ref={setArrowsAt} className={s.arrows()} />
              </div>
            </div>
            <div className={s.hero({ pictured: !!picture })} data-hero>
              <div className={s.heroCards()}>
                {!point && (
                  <NextWindow window={goodWindow} now={now} onPick={pickHour} />
                )}
                <HourCards
                  pictured={!!picture}
                  row={heroRow}
                  at={heroAt}
                  waves={
                    seaShown && heroIndex >= 0 ? seaShown.rows[heroIndex] : null
                  }
                  waveRating={heroIndex >= 0 ? waveRated[heroIndex] : null}
                  waveFace={heroIndex >= 0 ? waveFaces[heroIndex] : null}
                  hasWaves={seaShown !== null}
                  sea={forecast.sea_temperature}
                  now={now}
                  rated={!point}
                  facing={facing}
                  measured={heroAtNow ? nowMeasured : null}
                  turns={turns}
                  rain={rain}
                  forecast={forecast}
                />
              </div>
              {picture && (
                <PhotoLoupe
                  picture={picture}
                  tide={tide}
                  loupe={loupe}
                  faint={loupeFaint}
                  scale={scale}
                  measured={loupeMeasured?.paired.station.id}
                >
                  <Segmented
                    aria-label="Tide in the picture"
                    size="sm"
                    className={s.tideSwitch()}
                    value={tide}
                    onChange={(t) => setTide(t)}
                    options={[
                      { value: "high", label: "High tide" },
                      { value: "low", label: "Low tide" },
                    ]}
                  />
                </PhotoLoupe>
              )}
            </div>
            {view === "graph" ? (
              <Graph
                rows={rows}
                days={days}
                now={now}
                turns={turns}
                bed={bed}
                depthAt={depthAt}
                onFocus={setFocus}
                backToNow={backToNow}
                scrollTo={scrollTo}
                follow={follow}
                pinnedAt={pinnedAt}
                opening={focus === null ? opening : rowIndexAt(rows, focus)}
                dark={dark}
                rider={rider}
                rated={!point}
                models={models}
                blend={blend}
                waves={seaShown}
                waveRated={waveRated}
                waveFaces={waveFaces}
                waveModel={waveModel}
                current={current}
                rain={rain}
                measured={paired}
                nowMeasured={nowMeasured}
                strip={dayStrip}
                dayWindow={dayWindow}
                arrowsAt={arrowsAt}
                switcher={viewSwitch}
                aside={sheetButton}
                rowsOn={rowsOn}
                windTabs={windTabs}
                waveTabs={waveTabs}
              />
            ) : (
              <HourTable
                forecast={forecast}
                switcher={viewSwitch}
                aside={sheetButton}
                modelTabs={wide ? modelTabs : null}
                rows={days[dayAt]?.day.rows ?? []}
                date={days[dayAt]?.day.date ?? ""}
                now={now}
                turns={turns}
                depthAt={depthAt}
                rider={rider}
                rated={!point}
                rain={rain}
                facing={facing}
              />
            )}
            {!wide && (
              <Dialog
                open={sheet}
                title="Model and rows"
                onClose={() => setSheet(false)}
                // A sheet from the foot of the screen up to the page's own
                // phone width, not the kit's narrower one.
                className="max-wide:mb-0 max-wide:w-full max-wide:max-w-none max-wide:rounded-b-none"
              >
                {/* A row for each, as the chart's Layers are: the model's
                    list, then a switch for each of the Wind graph's rows,
                    then the Waves graph's, the three runs kept apart by
                    space. The wave rows are named in full, so no heading
                    is needed to tell them from the wind's. */}
                <div className={s.sheetPart()} data-rows-sheet>
                  {onRider && (
                    <SettingRows>
                      <SettingRow name="Model" data-sheet-row="model">
                        <SettingChoice
                          name="Model"
                          value={model}
                          names={MODEL_NAMES}
                          onChange={(id) => onRider(withRiderModel(rider, id))}
                        />
                      </SettingRow>
                    </SettingRows>
                  )}
                  {sheetSwitches(windSwitches, "Wind")}
                  {waveSwitches.length > 0 &&
                    sheetSwitches(waveSwitches, "Wave")}
                </div>
              </Dialog>
            )}
          </section>

          {/* The warnings and notices come after the wind and the waves,
              which are what a rider opens the page for; the hours they
              touch already carry their marks. */}
          {notices && <div className={s.notices()}>{notices}</div>}

          {point ? (
            <PointGuide point={point} />
          ) : (
            <section className={s.section()} aria-labelledby="the-spot">
              <div className={s.sectionHead()}>
                <h2 className={s.h2()} id="the-spot">
                  The spot
                </h2>
              </div>
              {/* With nothing known yet, the one line stands bare under the
                  heading, as an empty state has no frame; a card is for
                  what there is to read. */}
              {!bed && !forecast.shore_note ? (
                <p className={s.gdText({ className: "text-ink-muted" })}>
                  No survey of the seabed reaches this launch yet.
                </p>
              ) : (
                <div className={s.guide()}>
                  <div className={s.gd()}>
                    {forecast.shore_note && (
                      <h3 className={s.gdHead()}>Water</h3>
                    )}
                    <p className={s.gdText()}>
                      {bed && Number.isFinite(bed.z)
                        ? `1 m deep at the launch above ${(bed.z + 1).toFixed(1)} m of tide.`
                        : bed
                          ? "Deep water at the launch at every tide."
                          : "No survey of the seabed reaches this launch yet."}
                    </p>
                  </div>
                  {forecast.shore_note && (
                    <div className={s.gd()}>
                      <h3 className={s.gdHead()}>The shore</h3>
                      <p className={s.gdText()}>{forecast.shore_note}</p>
                    </div>
                  )}
                </div>
              )}
            </section>
          )}
          {!point && (
            <section className={s.section()}>
              <Disclosure
                title="The wind and waves through the year"
                data-disclosure="year"
              >
                <ClimateSections spotId={spot.id} units={units} />
              </Disclosure>
            </section>
          )}
          <div className={s.smallPrint()}>
            <p className="m-0">
              Model forecasts, not a safety statement. Look at the water before
              you go out. Times are Irish.
            </p>
            <p className="m-0" data-warnings-source>
              Weather warnings: Met Éireann,{" "}
              <a
                className={s.link({ className: "text-caption" })}
                href={MET_WARNINGS_PAGE}
              >
                met.ie/warnings
              </a>
              .{" "}
              <span data-water-quality-source>
                {forecast.water_quality.status === "unavailable" &&
                  "Bathing water notices cannot be read just now, so none are taken into account here. "}
                Bathing water notices: the EPA,{" "}
                <a
                  className={s.link({ className: "text-caption" })}
                  href={BEACHES_PAGE}
                >
                  beaches.ie
                </a>
                .
                {forecast.water_quality.status === "not-monitored" &&
                  " No bathing water is monitored near here."}
              </span>
              {picture && ` ${pictureCredit(picture.attribution)}`}
            </p>
          </div>
        </main>
      </WaveUnitsContext.Provider>
    </UnitsContext.Provider>
  );
}

const km = (distance: number) =>
  distance < 10 ? distance.toFixed(1) : String(Math.round(distance));

/**
 * Under a point's name: that it is open water, and the riding place nearest
 * it, however far, with the way to its page, where the stars are.
 */
function PointLine({ point }: { point: ReportPoint }) {
  const s = styles();
  const nearest = point.nearby[0];
  return (
    <p className={s.pointLine()} data-point-line>
      Open water
      {nearest && (
        <>
          {" · "}nearest spot{" "}
          <a
            className={s.link({ className: "text-prose" })}
            href={spotHref(nearest.id)}
            data-nearest-spot={nearest.id}
          >
            {nearest.name}
          </a>
          , {km(nearest.distance_km)} km
        </>
      )}
    </p>
  );
}

/**
 * A point's notes, in place of a spot's: why it has no stars, and whose
 * waves, weather and tide it reads, the wind being its own.
 */
function PointGuide({ point }: { point: ReportPoint }) {
  const s = styles();
  const nearest = point.nearby[0];
  const lent = point.lender
    ? point.nearby.find((n) => n.id === point.lender!.id)
    : undefined;
  return (
    <section className={s.section()} aria-labelledby="the-point">
      <div className={s.sectionHead()}>
        <h2 className={s.h2()} id="the-point">
          This point
        </h2>
      </div>
      <div className={s.guide()}>
        <div className={s.gd()} data-point-no-stars>
          <h3 className={s.gdHead()}>No stars</h3>
          <p className={s.gdText()}>
            Stars rate the wind against a shore you launch from, and open water
            has none. Read the wind, the gusts and the sea for yourself
            {nearest ? (
              <>
                , or see the stars at{" "}
                <a className={s.link()} href={spotHref(nearest.id)}>
                  {nearest.name}
                </a>
                .
              </>
            ) : (
              "."
            )}
          </p>
        </div>
        <div className={s.gd()}>
          <h3 className={s.gdHead()}>Where the figures come from</h3>
          <p className={s.gdText()}>
            {point.lender
              ? `The wind is this point's own. The waves, the weather and the tide are ${point.lender.name}'s${lent ? `, ${km(lent.distance_km)} km away` : ""}.`
              : `The wind and the current are this point's own. No riding place is within ${POINT_SOURCE_KM} km to lend it waves, weather or a tide.`}
          </p>
        </div>
      </div>
    </section>
  );
}

/**
 * The way back to the Spot finder, an arrow before the name. From the finder
 * it steps back in the history, so the list is as the rider left it; from
 * anywhere else (a shared link, the search, the chart) it is a link to it.
 */
function BackToFinder() {
  const s = styles();
  return (
    <Button
      icon
      variant="quiet"
      href={FINDER_HREF}
      className={s.back()}
      aria-label="Back to the Spot finder"
      data-back
      onClick={(event: React.MouseEvent<HTMLAnchorElement>) => {
        if (
          event.button !== 0 ||
          event.metaKey ||
          event.ctrlKey ||
          event.shiftKey ||
          event.altKey ||
          window.history.length < 2 ||
          !cameFromFinder(document.referrer, window.location.origin)
        )
          return;
        event.preventDefault();
        window.history.back();
      }}
    >
      <ArrowLeft size={20} strokeWidth={1.75} aria-hidden="true" />
    </Button>
  );
}

/**
 * An hour's stars on a card: five pips in a row, as many lit as it has, in
 * the stars' pink or the wave stars' green, as the graph counts them.
 */
function PipRow({ n, waves = false }: { n: number; waves?: boolean }) {
  const lit = waves ? "fill-wave-stars-4" : "fill-stars-4";
  return (
    <svg
      width={34}
      height={11}
      viewBox="0 0 34 11"
      role="img"
      aria-label={`${n} of 5 ${waves ? "wave stars" : "stars"}`}
      className="shrink-0"
      data-stars={waves ? undefined : n}
      data-wave-stars={waves ? n : undefined}
    >
      {[0, 1, 2, 3, 4].map((k) => (
        <rect
          key={k}
          x={k * 7}
          y={0}
          width={5}
          height={11}
          rx={1}
          className={k < n ? lit : "fill-line"}
        />
      ))}
    </svg>
  );
}

/**
 * The next good window (`nextGoodWindow`): its best stars and its hours, a
 * tap taking the page's hour to its best; with none ahead, the next stars at
 * all, and with none of those, that there are none.
 */
function NextWindow({
  window: w,
  now,
  onPick,
}: {
  window: StarWindow | null;
  now: number;
  onPick: (time: number) => void;
}) {
  const s = styles();
  const end = w ? clock(w.to) : "";
  const name = (
    <span className={s.nextName()}>
      {!w || w.good ? "Next good window" : "Next stars"}
    </span>
  );
  if (!w)
    return (
      <div className={s.next()} data-next-window>
        {name}
        <span>None in the forecast</span>
      </div>
    );
  return (
    <Button
      variant="quiet"
      className={s.next({ className: s.nextTap() })}
      onClick={() => onPick(w.best)}
      data-next-window
    >
      {name}
      <span className={s.nextGo()}>
        <PipRow n={w.stars} />
        {dayNames(dublinDate(w.from), now).short} {clock(w.from)}–
        {end === "00:00" ? "24:00" : end}
        <ArrowRight size={15} aria-hidden="true" />
      </span>
    </Button>
  );
}

/**
 * The chosen hour (now, where none is chosen) in four small cards: the wind,
 * with its stars; the waves, with theirs, and the water's temperature; the
 * tide; and the weather. At now the wind is the paired station's reading,
 * where it has a fresh one.
 */
function HourCards({
  pictured,
  row,
  at,
  waves,
  waveRating,
  waveFace,
  hasWaves,
  sea,
  now,
  rated,
  facing,
  measured,
  turns,
  rain,
  forecast,
}: {
  /** Beside the picture: two by two, else four across on a wide screen. */
  pictured: boolean;
  /** The chosen hour's row, or null where the week has none. */
  row: SpotRow | null;
  /** The moment the cards read: the hour chosen, or now itself. */
  at: number;
  /** The waves at the hour, as the Waves section has them, or null. */
  waves: WaveRow | null;
  /** The hour's wave stars, or null where it is not rated. */
  waveRating: WaveRating | null;
  /** The hour's wave face on the beach, or null with no sea read. */
  waveFace: Face | null;
  /** Whether the place has waves at all (water the open sea reaches). */
  hasWaves: boolean;
  sea: SpotSea | null;
  now: number;
  /** False at a point on the open water: no shore, so no stars. */
  rated: boolean;
  /** The way the shore faces, or null where it has none. */
  facing: number | null;
  /**
   * The paired station's latest reading, fresh (`measuredNow`), at now
   * only, or null: the card says it, and where it is from, in place of the
   * forecast's.
   */
  measured: MeasuredReading | null;
  turns: ReturnType<typeof tideTurns>;
  /** The rain in each hour, mm/h, by the hour's time (`rainPerHour`). */
  rain: ReadonlyMap<number, number>;
  forecast: SpotForecast;
}) {
  const speed = useSpeed();
  const heights = useHeights();
  const s = styles({ pictured });
  const wind = measured
    ? {
        kn: measured.reading.windKn,
        gust: measured.reading.gustKn,
        from: measured.reading.from,
      }
    : row?.hour.wind
      ? {
          kn: row.hour.wind.wind_kn,
          gust: row.hour.wind.gust_kn,
          from: row.hour.wind.direction_deg as number | null,
        }
      : null;
  const shore = measured ? measuredShore(measured, facing) : row?.shore;
  const gust = wind ? speed.gust(wind.kn, wind.gust) : null;
  const taken = row && !row.rating ? standIn(row) : null;
  const watered = (row?.water?.ids ?? [])
    .map((id) => forecast.water_quality.items.find((item) => item.id === id))
    .find((item) => item?.replaces_ratings);
  // The wind's stars, or what stands in their place: a warning or a notice
  // that keeps riders off the water, or the dark.
  const stars = !rated ? null : taken ? (
    <NoticeMark level={taken.level} className="min-w-0">
      <span className="truncate">
        {taken.level === "water" && watered
          ? restrictionShort(watered)
          : taken.word}
      </span>
    </NoticeMark>
  ) : row && !row.hour.daylight ? (
    <span>Dark</span>
  ) : (
    <PipRow n={row?.rating?.stars ?? 0} />
  );
  const tide = turns.length ? tideHeightAt(turns, at) : null;
  const trend = tide === null ? null : tideTrend(turns, at);
  const turn = tide === null ? null : turns.find((t) => t.time > at);
  const weather = row?.hour.weather ?? null;
  const wet = row ? rowRain(rain, row) : null;
  const seaWords = sea && (
    <span
      data-sea-temperature
      title={`Measured ${observationAge((now - Date.parse(sea.time)) / 3600000)} at the ${sea.station} ${NETWORK_LABEL[sea.network as SeaTemperatureNetwork] ?? "station"}, ${sea.distance_km < 10 ? sea.distance_km.toFixed(1) : Math.round(sea.distance_km)} km from here`}
    >
      water {sea.celsius.toFixed(1)} °C
    </span>
  );
  return (
    <div className={s.cards()} data-hour-cards>
      <div className={s.card()} data-card-wind>
        <div className={s.cardHead()}>
          <span className={s.cardName()} data-wind-label>
            <ReadingGlyph of="wind" name="Wind" />
            {measured && (
              <span className={s.roSource()} data-wind-source>
                {" "}
                · {pairedName(measured.paired)},{" "}
                {measuredAt(measured.reading.time)}
              </span>
            )}
          </span>
          {stars && <span data-your-stars>{stars}</span>}
        </div>
        <div
          className={s.cardFigure()}
          data-card-figure="wind"
          data-measured={measured ? measured.paired.station.id : undefined}
        >
          {wind ? (
            <>
              {/* Spaced in the words a screen reader reads, not on screen:
                  the flex gap spaces them there. */}
              {speed.say(wind.kn)}{" "}
              {gust !== null && (
                <span className={s.cardGust()}>g{speed.say(gust)} </span>
              )}
              {speed.unit && <span className={s.cardUnit()}>{speed.unit}</span>}
              {wind.from !== null && (
                <svg
                  width={16}
                  height={16}
                  viewBox="-8 -8 16 16"
                  aria-hidden="true"
                  className="shrink-0 self-center"
                >
                  <path
                    d={ARROW}
                    transform={`rotate(${wind.from + 180})`}
                    className={
                      isOff(shore)
                        ? "fill-none stroke-pen"
                        : "fill-none stroke-ink"
                    }
                    strokeWidth={1.8}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              )}
            </>
          ) : (
            "–"
          )}
        </div>
        <span
          className={s.cardLine({
            className: isOff(shore) ? s.off() : undefined,
          })}
          data-card-line="wind"
        >
          {wind?.from != null && compass(wind.from)}
          {wind?.from != null && shoreWord(shore) && " · "}
          {wind && shoreWord(shore)}
          {!wind && "No wind reading"}
        </span>
      </div>
      {(hasWaves || sea) && (
        <div className={s.card()} data-card-waves>
          <div className={s.cardHead()}>
            <span className={s.cardName()}>
              {hasWaves ? <ReadingGlyph of="waves" name="Waves" /> : "Water"}
            </span>
            {hasWaves && rated && waveRating && (
              <PipRow n={waveRating.stars} waves />
            )}
          </div>
          <div
            className={s.cardFigure()}
            data-card-figure="waves"
            title={
              waveFace && !waveFace.shoaled
                ? "No period given: the face is the sea's own height"
                : undefined
            }
          >
            {hasWaves ? (
              waves?.heightM == null || !waveFace ? (
                "–"
              ) : (
                <>
                  {heights.faceFigure(waveFace)}{" "}
                  <span className={s.cardUnit()}>{heights.unit} face</span>
                </>
              )
            ) : (
              sea && (
                <>
                  {sea.celsius.toFixed(1)}{" "}
                  <span className={s.cardUnit()}>°C</span>
                </>
              )
            )}
          </div>
          <span className={s.cardLine()} data-card-line="waves">
            {hasWaves ? (
              <>
                {waves?.heightM != null && (
                  <span data-card-swell>
                    {heights.swell(waves.heightM, waves.periodS)}
                  </span>
                )}
                {waves?.heightM != null && waves.from != null && " · "}
                {waves?.from != null && compass(waves.from)}
                {(waves?.heightM != null || waves?.from != null) &&
                  sea &&
                  " · "}
                {seaWords}
                {waves?.heightM == null &&
                  waves?.from == null &&
                  !sea &&
                  "No wave reading"}
              </>
            ) : (
              seaWords
            )}
          </span>
        </div>
      )}
      {turns.length > 0 && (
        <div className={s.card()} data-card-tide>
          <div className={s.cardHead()}>
            <span className={s.cardName()}>
              <ReadingGlyph of="tide" name="Tide" />
            </span>
          </div>
          <div className={s.cardFigure()} data-card-figure="tide">
            {tide === null ? (
              "–"
            ) : (
              <>
                {tide.toFixed(1)}{" "}
                <span className={s.cardUnit()}>
                  m{trend && ` ${trend === "rising" ? "↑" : "↓"} ${trend}`}
                </span>
              </>
            )}
          </div>
          <span className={s.cardLine()} data-card-line="tide">
            {turn
              ? `${turn.tide} at ${clock(turn.time)}${dublinDate(turn.time) === dublinDate(at) ? "" : ` ${dayNames(dublinDate(turn.time), now).short}`}`
              : "No tide reading"}
          </span>
        </div>
      )}
      <div className={s.card()} data-card-weather>
        <div className={s.cardHead()}>
          <span className={s.cardName()}>
            <ReadingGlyph of="sky" name="Weather" />
          </span>
        </div>
        <div className={s.cardFigure()} data-card-figure="weather">
          {weather?.air_c == null ? "–" : `${Math.round(weather.air_c)}°`}
          {weather && (
            <span className="self-center">
              <SkyGlyph
                weather={weather}
                size={20}
                dark={!row?.hour.daylight}
              />
            </span>
          )}
        </div>
        <span className={s.cardLine()} data-card-line="weather">
          {weather
            ? [
                weather.feels_like_c == null
                  ? null
                  : `feels ${Math.round(weather.feels_like_c)}°`,
                wet === null
                  ? null
                  : wet < DRY_MM_PER_HOUR
                    ? "dry"
                    : `${wet < 0.1 ? "<0.1" : wet.toFixed(1)} mm/h`,
              ]
                .filter(Boolean)
                .join(" · ") || weather.description
            : "No weather reading"}
        </span>
      </div>
    </div>
  );
}

/** Where a day or the next stars sends the week: that day, at that hour. */
interface WeekMove {
  day: number;
  at: number;
  /** The hour to hold, or null to stand at now. */
  time: number | null;
}

/** How long a scroll the page asked for is its own, not the pointer's. */
const FOLLOW_MS = 150;

/** An hour picked at the top of the page, and when it was picked. */
interface HourMove {
  time: number;
  at: number;
}

/**
 * How far down the screen a pinned bar's foot stands while it is pinned: its
 * `top` and its height, kept current as it wraps or the window turns.
 */
function usePinnedFoot(bar: HTMLElement | null) {
  const [foot, setFoot] = useState(0);
  useLayoutEffect(() => {
    if (!bar) return;
    const measure = () =>
      setFoot(
        Math.round(
          (parseFloat(getComputedStyle(bar).top) || 0) + bar.offsetHeight,
        ),
      );
    measure();
    window.addEventListener("resize", measure);
    const watch =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(measure);
    watch?.observe(bar);
    return () => {
      window.removeEventListener("resize", measure);
      watch?.disconnect();
    };
  }, [bar]);
  return foot;
}

/** Keeps the chosen day in view along the strip, on opening and after. */
function useDayInView(dayAt: number) {
  const strip = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const row = strip.current;
    const card = row?.children[dayAt] as HTMLElement | undefined;
    if (!row || !card) return;
    // The strip is the card's offset parent: its window is laid over it.
    const left = card.offsetLeft;
    if (
      left < row.scrollLeft ||
      left + card.offsetWidth > row.scrollLeft + row.clientWidth
    )
      row.scrollLeft = left - (row.clientWidth - card.offsetWidth) / 2;
  }, [dayAt]);
  return strip;
}

function DayButton({
  card,
  rated,
  on,
  onClick,
}: {
  card: DayCard;
  /** False at a point on the open water: the day has no stars to show. */
  rated: boolean;
  on: boolean;
  onClick: () => void;
}) {
  const speed = useSpeed();
  const s = styles();
  const gid = `spark-${card.date}`;
  const pts = card.spark
    .filter((p) => p.hour >= 5 && p.hour <= 20)
    .map(
      (p) =>
        [
          ((p.hour - 5) / 15) * 100,
          26 - (Math.min(p.kn, 32) / 32) * 22,
        ] as const,
    );
  return (
    <button
      type="button"
      className={s.day({ className: on ? s.dayOn() : undefined })}
      aria-pressed={on}
      onClick={onClick}
      data-day-card={card.date}
    >
      <span className={s.dayName()}>
        {card.label}
        <span className={s.dayDate()}>{card.day}</span>
      </span>
      <span className={s.dayLine()}>
        {card.notice && !card.best ? (
          <NoticeMark level={card.notice.level}>{card.notice.word}</NoticeMark>
        ) : !rated ? null : (
          <span className="inline-flex items-center gap-1.5">
            <Stars n={card.best} size={11} inverse={on} />
            {card.notice && (
              <>
                <NoticeMark level={card.notice.level} />
                <span className="sr-only">
                  {card.notice.word}, no stars for some hours
                </span>
              </>
            )}
          </span>
        )}
        {/* On a phone a rated day's card has room for its stars alone. */}
        <span
          className={s.range({
            className: rated ? "max-wide:hidden" : undefined,
          })}
        >
          {card.lo === null || card.hi === null
            ? "–"
            : `${speed.say(card.lo)}–${speed.say(card.hi)}`}{" "}
          <span className={s.small()}>{speed.unit}</span>
        </span>
      </span>
      <svg
        className={s.spark()}
        viewBox="0 0 100 26"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={gid}>
            {card.spark
              .filter((p) => p.hour >= 5 && p.hour <= 20)
              .map((p, i) => (
                <stop
                  key={i}
                  offset={`${((p.hour - 5) / 15) * 100}%`}
                  stopColor={windCss(p.kn)}
                />
              ))}
          </linearGradient>
        </defs>
        {pts.length > 1 && (
          <path
            d={`${smoothPath(pts)}L100,26L0,26Z`}
            fill={`url(#${gid})`}
            fillOpacity={0.85}
          />
        )}
      </svg>
    </button>
  );
}

/**
 * The week graph is two sections on the same hours, Wind and then Waves, each
 * a stack of bands: its name, its height and the gap under it. The wind's
 * blend sits under its direction; a point on the water reads one model at a
 * time, so it has no blend, and has no stars, so no stars' strip. Every band
 * but the wind's own is the rider's to switch off (`SpotRowKey`), and folds
 * away when they do (./opening.ts).
 */
const WIND_BANDS = [
  ["stars", PIPS_HEIGHT, 8],
  ["wind", 96, 6],
  ["dir", 40, 8],
  ["blend", 44, 10],
  ["sky", 28, 8],
  ["rain", 30, 8],
  ["tide", 60, 8],
  ["current", 38, 8],
] as const;
type WindBand = (typeof WIND_BANDS)[number][0];
/** The wind's bands, whose card is the hour's wind, model by model. */
const WIND_CARD = new Set<string>(["stars", "wind", "dir", "blend"]);
const WIND_NAME: Record<WindBand, string> = {
  stars: "Stars",
  wind: "Wind",
  dir: "Direction",
  blend: "Models",
  sky: "Sky",
  rain: "Rain",
  tide: "Tide",
  current: "Current",
};
/**
 * Each wind band's glyph in the names' column, in place of its name, which
 * the glyph keeps for a screen reader and a hover (shared/web/readingGlyphs).
 */
const WIND_GLYPH: Record<WindBand, Reading> = {
  stars: "stars",
  wind: "wind",
  dir: "direction",
  blend: "models",
  sky: "sky",
  rain: "rain",
  tide: "tide",
  current: "current",
};

/**
 * The waves' bands: the wave stars as pips in their green, as the wind's
 * stars head the Wind section (force5/src/waveStars.ts), the blended height
 * with the models' spread, where the
 * sea comes from with its height, its peak period, every wave model's own
 * line and the blend's, and then the swells and the wind sea, each a band
 * only where the lead model has it somewhere in the week.
 */
const WAVE_BANDS = [
  ["wstars", PIPS_HEIGHT, 8],
  ["waves", 92, 12],
  ["wdir", 40, 4],
  ["period", 18, 14],
  ["wblend", 64, 12],
  ["swell1", 38, 12],
  ["swell2", 38, 12],
  ["swell3", 38, 12],
  ["windsea", 38, 14],
] as const;
type WaveBand = (typeof WAVE_BANDS)[number][0];
/** A swell or wind sea lower than this, in metres, reads as none. */
const MIN_TRAIN_M = 0.15;
/** Past the lead model's split: its absence is not a calm sea. */
const NO_SWELL_SPLIT = "Swell split not forecast this far ahead";
const WAVE_NAME: Record<WaveBand, string> = {
  wstars: "Wave stars",
  waves: "Waves",
  wdir: "Direction",
  period: "Period",
  wblend: "Models",
  ...(Object.fromEntries(PART_ROWS) as Record<PartRow, string>),
};
/**
 * Each wave band's glyph, as the wind's. The swells and the wind sea keep
 * their words: no glyph tells a first swell from a second, or either from
 * the sea the wind raises.
 */
const WAVE_GLYPH: Partial<Record<WaveBand, Reading>> = {
  wstars: "stars",
  waves: "waves",
  wdir: "direction",
  period: "period",
  wblend: "models",
};

/** An arrow pointing up, turned to a bearing: the wind's, the sea's, the water's. */
const ARROW = "M0 6V-6M-3.5 -2.5L0 -6.5l3.5 4";

/**
 * The models whose lines are dashed as well as coloured: the global ones.
 * Several lines in one band all cross, and two hues side by side (ECMWF's
 * purple, ICON-EU's blue) are too close for a colour-blind rider, so the
 * coarse global models are dashed and the fine regional ones solid; every
 * value is named in the label and the key besides.
 */
const DASHED = new Set([
  "ecmwf",
  "gfs",
  "aifs",
  "ecmwf-ens",
  "gefs",
  "icon",
  "arpege",
  "gfs-wave",
  "ecmwf-wave",
]);
const DASH = "5 3";

/**
 * Each wave model's own colour in the wave blend (ui/theme.css): five hues
 * told apart side by side on both themes, the global two also dashed. A
 * model with no colour of its own yet is drawn in the second ink.
 */
const WAVE_HUE: Record<string, { stroke: string; fill: string }> = {
  "met-office-wave": {
    stroke: "stroke-wave-met-office",
    fill: "fill-wave-met-office",
  },
  "ibi-wave": { stroke: "stroke-wave-ibi", fill: "fill-wave-ibi" },
  "mi-swan": { stroke: "stroke-wave-swan", fill: "fill-wave-swan" },
  "gfs-wave": { stroke: "stroke-wave-gfs", fill: "fill-wave-gfs" },
  "ecmwf-wave": { stroke: "stroke-wave-ecmwf", fill: "fill-wave-ecmwf" },
};
const waveHue = (id: string) =>
  WAVE_HUE[id] ?? { stroke: "stroke-ink-2", fill: "fill-ink-2" };

/** A wave model's name, as Settings and the layers list give it. */
const waveModelName = (id: string) =>
  id === WAVE_BLEND
    ? "Blend"
    : (modelEntry(id)?.name ?? (id === "ibi-wave" ? "Copernicus IBI" : id));

/** Whether the page is laid out for a desktop (the theme's `wide`), kept current. */
function useWide() {
  const query = "(min-width: 45rem)";
  const [wide, setWide] = useState(() =>
    typeof matchMedia === "undefined" ? true : matchMedia(query).matches,
  );
  useEffect(() => {
    if (typeof matchMedia === "undefined") return;
    const list = matchMedia(query);
    const changed = () => setWide(list.matches);
    changed();
    list.addEventListener("change", changed);
    return () => list.removeEventListener("change", changed);
  }, []);
  return wide;
}

type Section = "wind" | "waves";

/** A day's night, before its first light and after its last, as time spans. */
const nightSpans = (sun: DaySun, midnight: number) =>
  [
    ...(sun.firstLight ? [[midnight, sun.firstLight] as const] : []),
    ...(sun.lastLight ? [[sun.lastLight, midnight + 24 * HOUR] as const] : []),
  ] as const;

/**
 * A section's heading over the week: its title on the left, and what goes
 * with it on the right (Wind's Graph | Table switch, the wave models), the
 * same over the graphs and the table, so the switch stays where it is.
 */
function WeekHead({
  id,
  title,
  className,
  children,
}: {
  id: string;
  title: string;
  className?: string;
  children?: React.ReactNode;
}) {
  const s = styles();
  return (
    <div className={s.weekHead({ className })}>
      <h3 className={s.h3()} id={id}>
        {title}
      </h3>
      <div className={s.weekAside()}>{children}</div>
    </div>
  );
}

function Graph({
  rows,
  days,
  now,
  turns,
  bed,
  depthAt,
  onFocus,
  backToNow,
  scrollTo,
  follow,
  pinnedAt,
  opening,
  dark,
  rider,
  rated,
  models,
  blend,
  waves,
  waveRated,
  waveFaces,
  waveModel,
  current,
  rain,
  measured = null,
  nowMeasured = null,
  strip,
  dayWindow,
  arrowsAt,
  switcher,
  aside = null,
  rowsOn,
  windTabs = null,
  waveTabs = null,
}: {
  rows: SpotRow[];
  days: { day: { date: string }; sun: DaySun; midnight: number }[];
  now: number;
  turns: ReturnType<typeof tideTurns>;
  bed: LaunchBed | null;
  depthAt: (t: number) => number | null;
  onFocus: (t: number | null) => void;
  /** Changes when the top of the page lets go of the hour picked here. */
  backToNow: number;
  scrollTo: WeekMove | null;
  /** An hour picked at the top of the page: read out and kept in view. */
  follow: HourMove | null;
  /** Where what holds to the top of the screen holds: under the pinned bar. */
  pinnedAt: number;
  /** The row the address opens on (`?at=`), held as a pointer would hold it. */
  opening: number | null;
  /**
   * Which rows are after dark, where the rider hides them (Settings); null
   * where the night is shown, shaded.
   */
  dark: readonly boolean[] | null;
  rider: Rider;
  /** False at a point on the open water: no stars, so no star row or tint. */
  rated: boolean;
  /** The models the rider blends, each its own wind (`modelSeries`). */
  models: readonly ModelSeries[];
  /** Their blend at each row's time (`windBlend`). */
  blend: ReadonlyMap<number, WindBlendAt>;
  /**
   * The week's sea (`waveWeek`), or null where the Waves section is not
   * shown: sheltered water, which the open sea's waves do not reach, or no
   * wave model at all.
   */
  waves: WaveWeek | null;
  /** Each row's wave stars (`useWaveStars`), or null where it is not rated. */
  waveRated: readonly (WaveRating | null)[];
  /** Each row's wave face on the beach, or null with no sea read. */
  waveFaces: readonly (Face | null)[];
  /** The rider's wave model, or null for the finest at each hour. */
  waveModel: string | null;
  current: SpotCurrents;
  /** The rain in each hour, mm/h, by the hour's time (`rainPerHour`). */
  rain: ReadonlyMap<number, number>;
  /**
   * The weather station or buoy paired with the place (force5/src/windObs.ts
   * `pairStation`), or null: its readings up to now are drawn on the wind,
   * and its latest is what the label and a phone's tag say at Now.
   */
  measured?: Paired | null;
  /** Its latest reading, while fresh (`measuredNow`): said at Now. */
  nowMeasured?: MeasuredReading | null;
  /** The strip of days, whose days in view the graph marks. */
  strip: React.RefObject<HTMLDivElement | null>;
  /** The outline on that strip round the days in view. */
  dayWindow: React.RefObject<HTMLDivElement | null>;
  /** Where the arrows go, at the strip's end. */
  arrowsAt: HTMLDivElement | null;
  /** The Graph | Table switch, at the Wind heading's right. */
  switcher: React.ReactNode;
  /** In the Wind heading, before the switch: a phone's Model and rows button. */
  aside?: React.ReactNode;
  /** Which rows the rider has switched on (force5.prefs.v1 `spotRows`). */
  rowsOn: Readonly<Record<SpotRowKey, boolean>>;
  /** Over the Wind graph: the model tabs and its rows' switches. */
  windTabs?: React.ReactNode;
  /** Over the Waves graph: its rows' switches. */
  waveTabs?: React.ReactNode;
}) {
  const speed = useSpeed();
  const heights = useHeights();
  const units = useContext(UnitsContext);
  const s = styles();
  const [ref, width] = useWidth<HTMLDivElement>(900);
  const waveRef = useRef<HTMLDivElement>(null);
  // The days along the head of each graph, on the same hours as the graphs.
  const heads = useRef<HTMLDivElement>(null);
  const waveHeads = useRef<HTMLDivElement>(null);
  const windSvg = useRef<SVGSVGElement>(null);
  const waveSvg = useRef<SVGSVGElement>(null);
  const wide = useWide();
  const [hover, setHover] = useState<number | null>(opening);
  // An hour clicked on, or stepped to with the arrow keys, is held: the
  // pointer moving across the graph leaves it where it is, and the hour read
  // out stays, until it is let go (`release`).
  const [pinned, setPinned] = useState<number | null>(null);
  // The keyboard is in the graph: its focus ring stands on the cursor's tag.
  const [keyFocus, setKeyFocus] = useState(false);
  const release = () => {
    setPinned(null);
    setHover(null);
    setCard(null);
  };
  useEffect(
    () => onFocus(hover === null ? null : (rows[hover]?.time ?? null)),
    [hover, rows, onFocus],
  );
  const gbox = useRef<HTMLDivElement>(null);
  const waveBox = useRef<HTMLDivElement>(null);
  // Which graph says the hour on a desktop, where one tag does: the one the
  // pointer is over, or the keys are in; a phone says it on both.
  const [tagAt, setTagAt] = useState<Section>("wind");
  // How far open each row is: a row switched off folds away, and one
  // switched on opens, the rows under it and the section's foot moving with it.
  const opened = useOpening(rowsOn);
  // Without stars (a point on the open water) no Stars row, and without
  // models no Models row, whatever the switches say.
  const lower = stack(
    WIND_BANDS,
    RAIL,
    (band) =>
      band === "blend" ? models.length > 0 : band === "stars" ? rated : true,
    {
      stars: opened.stars,
      dir: opened.dir,
      blend: opened.models,
      sky: opened.sky,
      rain: opened.rain,
      tide: opened.tide,
      current: opened.current,
    },
  );
  const GH = lower.height;
  const ROW = lower.at;
  // A row part open is drawn whole and cut to its open share, fading as it
  // goes: each its own clip, under this graph's own name.
  const clipName = `spot-row-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  // The hours start where the wind does: the first hour any model has, or
  // now if that is still to come. Today's earlier hours have no forecast
  // to draw, and a blank stretch is not worth a scroll.
  const dayStart = days[0]?.midnight ?? now;
  const start = weekStart(rows, dayStart, now);
  const end = (days.at(-1)?.midnight ?? now) + 24 * HOUR;
  // The graph's timeline: the days end to end, or with the night hidden
  // each day's lit hours alone, the days joined side by side
  // (shared/web/afterDark.ts). Every x along the graph is a place on it.
  const line = useMemo<Fold>(
    () =>
      dark
        ? fold(
            keptSpans(rows, dark)
              .map((span) => ({
                from: Math.max(start, span.from),
                to: Math.min(end, span.to),
              }))
              .filter((span) => span.to > span.from),
          )
        : unfolded(start, end),
    [dark, rows, start, end],
  );
  /**
   * Whether a row is drawn: all of them, or those before dark alone. The same
   * function while the hours are, so what is worked out from it is kept.
   */
  const seen = useCallback(
    (r: Pick<SpotRow, "time">) =>
      r.time >= start && (!dark || line.kept(r.time)),
    [start, dark, line],
  );
  /** Where a line through the hours breaks: across a night left out. */
  const apart = useMemo(() => {
    if (!dark) return () => false;
    const spanOf = (t: number) =>
      line.spans.findIndex((span) => t >= span.from && t < span.to);
    return (a: number, b: number) => spanOf(a) !== spanOf(b);
  }, [dark, line]);
  const hours = line.length / HOUR;
  /** Hours between the figures along the foot. */
  const tick = dark ? 3 : 6;
  const daysShown =
    width < 600 ? 0 : Math.max(3, Math.min(7, Math.floor(width / 340)));
  // A day's width on a desktop is a day's hours, the lit ones alone where
  // the night is hidden: each whole day's, wherever the hours start, so
  // another model starting its hours later does not change it.
  const dayHours = useMemo(() => {
    if (!dark) return 24;
    const days = keptSpans(rows, dark)
      .map((span) => Math.min(end, span.to) - Math.max(dayStart, span.from))
      .filter((length) => length > 0);
    return days.length
      ? days.reduce((a, b) => a + b, 0) / days.length / HOUR
      : 24;
  }, [dark, rows, dayStart, end]);
  const px = width < 600 ? 18 : width / (daysShown * dayHours);
  const W = Math.max(width, hours * px);
  const X = useCallback((t: number) => (line.at(t) / HOUR) * px, [line, px]);
  /**
   * Whether a day has any of the graph: with the night left out, a day whose
   * light is all gone (tonight, the page opened after dark) has none, and
   * no name or line of its own.
   */
  const drawn = (midnight: number) =>
    !dark || X(midnight + 24 * HOUR) - X(midnight) >= 1;
  // The two sections' hours scroll as one, so an hour reads straight down
  // both. The one the rider moves (`driver`) leads; the other follows it,
  // and never the other way, so a finger's fling is not fought.
  const driver = useRef<HTMLDivElement | null>(null);
  const drove = useRef(-Infinity);
  const scrollers = () =>
    [ref.current, waveRef.current, heads.current, waveHeads.current].filter(
      (el): el is HTMLDivElement => el !== null,
    );
  const drive = (e: { currentTarget: HTMLDivElement }) => {
    driver.current = e.currentTarget;
    handMoved.current = true;
  };
  useEffect(() => {
    if (!scrollTo || !ref.current) return;
    driver.current = ref.current;
    handMoved.current = false;
    const row = scrollTo.time === null ? null : rowIndexAt(rows, scrollTo.time);
    // Sent to a day, or to the next stars: it reads that hour, and the
    // pointer takes it from there; nothing is held.
    setPinned(null);
    if (row !== null) setHover(row);
    ref.current.scrollTo({
      left:
        phone && row !== null
          ? Math.max(0, leftFor(mid(rows[row])))
          : X(days[scrollTo.day]?.midnight ?? start),
      behavior: "smooth",
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scrollTo]);
  // On a phone the hours are scrolled, not pointed at: a playhead stands in
  // the graph and the hour under it is the one read out. It rides in from
  // the left edge over the first half screen of scrolling, holds in the
  // middle, and rides out to the right edge over the last, so every hour
  // can be put under it.
  const phone = width < 600;
  // How far the hours are scrolled on a phone, where a note whose line has
  // gone off the left edge would be cut in two: it goes with its line.
  const [scrolled, setScrolled] = useState(0);
  // On a phone the names' column is over the hours' left edge: it folds away
  // as the rider moves the hours on, and comes back as they move them back.
  // Where the hours were moved by the page (to now, to a day) it stays.
  const lead = wide ? 0 : NAMES_NARROW;
  const [folded, setFolded] = useState(false);
  const handMoved = useRef(false);
  const lastLeft = useRef(0);
  // The left edge of the hours in sight: past the names, or with them
  // folded, the card's edge.
  const from = scrolled - (folded ? lead : 0);
  /** A sticky note's inset, held clear of the names while they are out. */
  const stickAt = (inset: number) => inset - (folded ? lead : 0);
  // Nothing is drawn before the first hour, so on a phone the hours start
  // there, at the screen's left, and not half a screen of empty graph in.
  const firstX = phone
    ? Math.max(0, X(Math.min(rows[0]?.time ?? now, now)) - 8)
    : 0;
  const span = W - firstX;
  const reach = span - width;
  const headAt = (scrolled: number) => {
    const left = Math.max(0, scrolled - firstX);
    return (
      firstX +
      (reach < width
        ? (left / Math.max(1, reach)) * span
        : left < width / 2
          ? 2 * left
          : left > reach - width / 2
            ? 2 * left - reach + width
            : left + width / 2)
    );
  };
  const leftFor = (at: number) => {
    const x = Math.max(0, at - firstX);
    return (
      firstX +
      (reach < width
        ? (x / span) * reach
        : x < width
          ? x / 2
          : x > reach
            ? (x + reach - width) / 2
            : x - width / 2)
    );
  };
  const rowAtX = (x: number) => {
    const t = line.time((x / px) * HOUR);
    let at = rows.findIndex(seen);
    rows.forEach((r, i) => {
      if (r.time <= t && seen(r)) at = i;
    });
    return Math.max(0, at);
  };
  const mid = (r: Pick<SpotRow, "time" | "step">) =>
    X(r.time) + (r.step * px) / 2;
  useEffect(() => {
    const opened = opening === null ? null : rows[opening];
    const left = phone
      ? // The hour the address opens on, else now, under the playhead.
        Math.max(0, leftFor(opened ? mid(opened) : X(now)))
      : // The hour the address opens on, a third of the way in, as the
        // hours before it are worth a glance; else now, an hour in: the
        // morning is a scroll back.
        Math.max(0, opened ? X(opened.time) - width / 3 : X(now) - px);
    handMoved.current = false;
    for (const el of scrollers()) el.scrollLeft = left;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [px, !!waves]);
  // The hours the graph spans change under the rider when another model
  // starts its hours earlier or later (`weekStart`), or the day turns: every
  // x along the graph moves by the hours put on or taken off its start. The
  // hours on screen stay where they are, the scroll moving with them, before
  // anything is drawn. Where the scroll cannot (the hours that were on
  // screen are gone, or a phone's playhead stays on its hour and the hours
  // under it move), what is on screen glides from where it was to its new
  // place, over the time a bar takes to ease.
  const timeline = useRef<{
    X: (t: number) => number;
    line: Fold;
    px: number;
  } | null>(null);
  useLayoutEffect(() => {
    const was = timeline.current;
    timeline.current = { X, line, px };
    const el = ref.current;
    // A new width draws the graph afresh, from the opening's own scroll; the
    // same hours drawn again (the minute ticking on) move nothing.
    if (!was || !el || was.px !== px) return;
    const spans = line.spans;
    if (
      was.line.spans.length === spans.length &&
      was.line.spans.every(
        (span, i) => span.from === spans[i].from && span.to === spans[i].to,
      )
    )
      return;
    const left = scrolled;
    const first = line.spans[0]?.from ?? start;
    // The hour at the screen's left edge, or the graph's new first hour if
    // that one has gone; on a phone, the hour that was under the playhead
    // (by its time: the rows may have moved under the index).
    const held =
      phone && lastShown.current !== null
        ? rowAt(rows, lastShown.current)
        : null;
    const anchor = held
      ? held.time
      : Math.max(first, was.line.time((left / was.px) * HOUR));
    const xOf = (x: (t: number) => number, p: number) =>
      held ? x(held.time) + (held.step * p) / 2 : x(anchor);
    const before = xOf(was.X, was.px) - left;
    const most = Math.max(0, el.scrollWidth - el.clientWidth);
    const next = Math.round(
      Math.min(
        most,
        Math.max(
          0,
          held ? leftFor(mid(held)) : left + X(anchor) - was.X(anchor),
        ),
      ),
    );
    const shift = before - (xOf(X, px) - next);
    if (next === left && Math.abs(shift) < 1) return;
    handMoved.current = false;
    lastLeft.current = next;
    for (const other of scrollers()) other.scrollLeft = next;
    setScrolled(next);
    paintDayWindow(next);
    // A glide still under way goes on from where it has got to.
    const contents = scrollers().flatMap((other) =>
      other.firstElementChild instanceof HTMLElement
        ? [other.firstElementChild]
        : [],
    );
    const glideAt = contents[0]
      ? getComputedStyle(contents[0]).transform
      : "none";
    const going = glideAt === "none" ? 0 : new DOMMatrixReadOnly(glideAt).m41;
    for (const content of contents)
      for (const glide of content.getAnimations()) glide.cancel();
    const from = shift + (Number.isFinite(going) ? going : 0);
    if (Math.abs(from) < 1 || stillWanted()) return;
    for (const content of contents)
      content.animate(
        [{ transform: `translateX(${from}px)` }, { transform: "none" }],
        { duration: OPEN_MS, easing: EASE_OUT_CSS },
      );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [X]);
  // The hour under a phone's playhead as last drawn, which the hours'
  // moving above keeps there.
  const lastShown = useRef<number | null>(null);
  useLayoutEffect(() => {
    lastShown.current = shownRow?.time ?? null;
  });
  // With a mouse the hour read out is the one under the pointer, and stays
  // so as a wheel or a trackpad scrolls the hours along under it. Over a
  // section, a card beside the pointer lists that section's models.
  const pointer = useRef<{
    section: Section;
    x: number;
    y: number;
  } | null>(null);
  const [card, setCard] = useState<{
    section: Section;
    band: string;
    left: number;
    /** Level with the band's middle, where the card's middle stands. */
    top: number;
    /** The graph's height, inside which the whole card is kept. */
    limit: number;
    /** Laid to the left of the hour, out of the way of the graph's edge. */
    flip: boolean;
  } | null>(null);
  // The card's own height as drawn, which a long card (every model, then the
  // stars) needs to stay inside the graph rather than over the tabs above.
  const cardEl = useRef<HTMLDivElement>(null);
  const [cardHeight, setCardHeight] = useState(0);
  useLayoutEffect(() => {
    const h = cardEl.current?.offsetHeight ?? 0;
    if (h !== cardHeight) setCardHeight(h);
  });
  /** A section's bands, top to bottom, each with its place. */
  const bandsOf = (at: Section) => {
    const stacked: Partial<Record<string, readonly [number, number]>> =
      at === "wind" ? lower.at : (waveStack?.at ?? {});
    return Object.entries(stacked) as [string, readonly [number, number]][];
  };
  /** The band a height in a section's graph falls in, or the nearest to it. */
  const bandAt = (at: Section, y: number) => {
    let best: string | null = null;
    let distance = Infinity;
    for (const [band, [top, h]] of bandsOf(at)) {
      const off = y < top ? top - y : y > top + h ? y - (top + h) : 0;
      if (off < distance) {
        distance = off;
        best = band;
      }
    }
    return best;
  };
  /**
   * The label's place: beside the hour's column, level with the band under
   * the pointer, or to its left where the column is near the graph's edge.
   */
  const placeBand = (at: Section, row: number, band: string) => {
    const box = (at === "wind" ? gbox : waveBox).current;
    const svg = (at === "wind" ? windSvg : waveSvg).current;
    const r = rows[row];
    const span = bandsOf(at).find(([name]) => name === band)?.[1];
    if (!box || !svg || !r || !span) return null;
    const b = box.getBoundingClientRect();
    const v = svg.getBoundingClientRect();
    const right = v.left + X(r.time) + r.step * px - b.left;
    const flip = right + LABEL_GAP + LABEL_WIDTH > b.width - 8;
    const middle = v.top + span[0] + span[1] / 2 - b.top;
    return {
      section: at,
      band,
      left: flip ? v.left + X(r.time) - b.left - LABEL_GAP : right + LABEL_GAP,
      top: middle,
      limit: b.height,
      flip,
    };
  };
  const place = (at: Section, row: number, y: number) => {
    const svg = (at === "wind" ? windSvg : waveSvg).current;
    if (!svg) return null;
    const band = bandAt(at, y - svg.getBoundingClientRect().top);
    return band === null ? null : placeBand(at, row, band);
  };
  // When an hour picked at the top of the page last scrolled the hours
  // (`follow`).
  const followed = useRef(-Infinity);
  const onScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    // A section scrolled a moment after the other last moved is following
    // it; one scrolled after a pause is being moved itself, and leads.
    const at = performance.now();
    if (el !== driver.current && at - drove.current > 150) driver.current = el;
    if (el === driver.current) {
      drove.current = at;
      for (const other of scrollers())
        if (other !== el && other.scrollLeft !== el.scrollLeft)
          other.scrollLeft = el.scrollLeft;
    }
    // The names fold as the rider moves the hours on, past the start, and
    // come back as they move them back, each after a few pixels one way.
    if (el === driver.current && lead) {
      const by = el.scrollLeft - lastLeft.current;
      if (el.scrollLeft <= lead || Math.abs(by) >= FOLD_AFTER) {
        if (el.scrollLeft <= lead) setFolded(false);
        else if (handMoved.current) setFolded(by > 0);
        lastLeft.current = el.scrollLeft;
      }
    }
    setScrolled(el.scrollLeft);
    paintDayWindow(el.scrollLeft);
    if (phone) {
      const row = rowAtX(headAt(el.scrollLeft));
      setHover(row);
      setCard((was) =>
        was ? (placeBand(was.section as Section, row, was.band) ?? was) : was,
      );
    } else if (
      pointer.current &&
      // A scroll the page asked for keeps the hour picked, not the one that
      // comes under a pointer resting on the graph.
      performance.now() - followed.current > FOLLOW_MS
    ) {
      const row =
        pinned ??
        rowAtX(
          pointer.current.x -
            el.getBoundingClientRect().left -
            el.clientLeft -
            lead +
            el.scrollLeft,
        );
      if (pinned === null) setHover(row);
      if (wide) setCard(place(pointer.current.section, row, pointer.current.y));
    }
  };
  /**
   * Where the days in view stand on the strip: the outline round them, always
   * whole cards, a sliver of a day at the graph's edge not counted.
   */
  const paintDayWindow = (left: number) => {
    const frame = dayWindow.current;
    const row = strip.current;
    if (!frame || !row) return;
    const tiles = [...row.querySelectorAll<HTMLElement>("[data-day-card]")];
    const showing = days.map(({ midnight }) => {
      const from = X(midnight);
      const to = X(midnight + 24 * HOUR);
      const kept = Math.min(to, left + width) - Math.max(from, left);
      return kept >= Math.min(WHOLE_DAY_PX, to - from - 1);
    });
    const first = showing.indexOf(true);
    const last = showing.lastIndexOf(true);
    const a = tiles[first]?.offsetLeft;
    const end = tiles[last];
    if (a === undefined || !end) return;
    const b = end.offsetLeft + end.offsetWidth;
    frame.style.left = `${a}px`;
    frame.style.width = `${Math.max(0, b - a)}px`;
    // The hours moved past what the strip shows: the strip follows.
    if (a < row.scrollLeft) row.scrollLeft = a;
    else if (b > row.scrollLeft + row.clientWidth)
      row.scrollLeft = b - row.clientWidth;
  };
  useEffect(
    () => paintDayWindow(ref.current?.scrollLeft ?? 0),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [px, width, days.length, rows.length, dark],
  );
  /** One day on or back: to a day's start, past the hours in view. */
  const stepDay = (by: 1 | -1) => {
    const el = ref.current;
    if (!el) return;
    driver.current = el;
    const list = days.filter(({ midnight }) => drawn(midnight));
    const at = el.scrollLeft;
    const target =
      by > 0
        ? list.find(({ midnight }) => X(midnight) > at + 2)
        : [...list].reverse().find(({ midnight }) => X(midnight) < at - 2);
    if (target) el.scrollTo({ left: X(target.midnight), behavior: "smooth" });
  };
  // Press and pull to scroll, on a mouse: past a few pixels it is a drag, and
  // lets the click that follows go, so a click still holds an hour.
  const pressed = useRef<{ dragged: boolean } | null>(null);
  const pressHours = (e: React.PointerEvent<HTMLDivElement>) => {
    driver.current = e.currentTarget;
    handMoved.current = true;
    if (e.pointerType !== "mouse" || e.button !== 0) return;
    const el = e.currentTarget;
    const startX = e.clientX;
    const startLeft = el.scrollLeft;
    const press = { dragged: false };
    pressed.current = press;
    const move = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      if (!press.dragged && Math.abs(dx) < 4) return;
      press.dragged = true;
      el.scrollLeft = startLeft - dx;
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.setTimeout(() => {
        pressed.current = null;
      }, 0);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };
  const windRows = rows.filter((r) => r.hour.wind && seen(r));
  const [wy, wh] = ROW.wind!;
  const Y = (k: number) => wy + windY(k, wh);
  /** Hours in runs, each broken where a night is left out between two. */
  const runs = <T extends { time: number }>(items: readonly T[]): T[][] => {
    const out: T[][] = [];
    items.forEach((item, i) => {
      if (!i || apart(items[i - 1].time, item.time)) out.push([]);
      out.at(-1)!.push(item);
    });
    return out.filter((run) => run.length > 1);
  };
  /** A line through each run, and the area under each down to `base`. */
  const traced = <T extends { time: number }>(
    items: readonly T[],
    at: (item: T) => readonly [number, number],
    base: number,
  ) => {
    const lines = runs(items).map((run) => run.map(at));
    return {
      line: lines.map(smoothPath).join(""),
      area: lines
        .map(
          (pts) =>
            `${smoothPath(pts)}L${pts.at(-1)![0]},${base}L${pts[0][0]},${base}Z`,
        )
        .join(""),
    };
  };
  // Each hour's bar on the Wind row, eased as the model or the hours change
  // (`WindBars`): its wind, its gust, whether it has stars (the stars' pink),
  // and whether it is the blend's, with a dot for each model's own wind.
  const blendChosen = chosenModel(rider.starsFrom) === BLEND_MODEL;
  const graphHours = useMemo(
    () => rows.filter(seen).map((r) => ({ time: r.time, step: r.step })),
    [rows, seen],
  );
  const windTo = useMemo<WindBarsTo>(
    () => ({
      hours: Object.fromEntries(
        rows
          .filter((r) => r.hour.wind && seen(r))
          .map((r) => {
            const w = r.hour.wind!;
            const lead = w.lead ?? (blendChosen ? BLEND_MODEL : "");
            return [
              r.time,
              [
                w.wind_kn,
                w.gust_kn,
                r.rating?.stars ? 1 : 0,
                lead === BLEND_MODEL && models.length > 1 ? 1 : 0,
              ],
            ];
          }),
      ),
      models: Object.fromEntries(
        models.map((m) => [
          m.id,
          Object.fromEntries(
            m.points.filter(seen).map((p) => [p.time, p.kn] as const),
          ),
        ]),
      ),
    }),
    [rows, seen, models, blendChosen],
  );
  // The wind measured at the paired station, hour by hour up to now, where
  // the graph's hours are: each reading is the mean of the hour that ends
  // at its time, so it is drawn at that hour's middle, never past now. A
  // line through each run of hours, broken where one is missing.
  const readings = measured
    ? measured.station.readings.filter(
        (r) => r.time > start && r.time <= now && seen(r),
      )
    : [];
  const rx = (r: WindReading) => X(r.time - HOUR / 2);
  const measuredLine = readings
    .reduce<WindReading[][]>((out, r, i) => {
      const prev = readings[i - 1];
      if (!prev || r.time - prev.time > HOUR || apart(prev.time, r.time))
        out.push([]);
      out.at(-1)!.push(r);
      return out;
    }, [])
    .filter((run) => run.length > 1)
    .map((run) => smoothPath(run.map((r) => [rx(r), Y(r.windKn)] as const)))
    .join("");
  // The tide's scale, where its row is (kept for the launch's depth too).
  const [ty, th] = ROW.tide ?? [0, 60];
  const tideMax = Math.max(4.5, ...turns.map((t) => t.height)) + 0.3;
  const TY = (m: number) => ty + th - (m / tideMax) * (th - 6);
  const curve = traced(
    tideCurve(turns, start, end, 30).filter(seen),
    (p) => [X(p.time), TY(p.height)],
    ty + th,
  );
  const deepAt =
    bed && Number.isFinite(bed.z) && !bed.area.level ? bed.z + 1 : null;
  const ay = lower.axis;
  const hoverRow = hover === null ? null : rows[hover];
  useEffect(() => {
    if (!backToNow) return;
    release();
    handMoved.current = false;
    if (phone) for (const el of scrollers()) el.scrollLeft = leftFor(X(now));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [backToNow]);
  // An hour picked at the top of the page (the next good window): read out
  // here, and kept in view (on a phone, under the playhead); an hour held
  // stays held, at the new hour.
  useEffect(() => {
    const el = ref.current;
    if (!follow || !el) return;
    driver.current = el;
    handMoved.current = false;
    followed.current = performance.now();
    const row = rowIndexAt(rows, follow.time);
    if (row === null) return;
    if (pinned !== null) setPinned(row);
    setHover(row);
    if (phone) {
      el.scrollLeft = Math.max(0, leftFor(mid(rows[row])));
      return;
    }
    const x = X(rows[row].time);
    const w = rows[row].step * px;
    const margin = Math.min(120, width / 5);
    if (x < el.scrollLeft + margin) el.scrollLeft = Math.max(0, x - margin);
    else if (x + w > el.scrollLeft + width - margin)
      el.scrollLeft = x + w - width + margin;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [follow]);
  // Now, or with the night left out and now in it, the next first light.
  const nowRow = useMemo(() => {
    const row = rowAt(rows, now);
    if (!dark || !row || seen(row)) return row;
    return rows.find((r) => r.time > row.time && seen(r)) ?? row;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, now, dark, line]);
  const shownRow = hoverRow ?? nowRow;
  const shownAt = shownRow ? rows.indexOf(shownRow) : -1;
  const onMove = (at: Section) => (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.pointerType === "touch") return;
    pointer.current = { section: at, x: e.clientX, y: e.clientY };
    setTagAt(at);
    const box = e.currentTarget.getBoundingClientRect();
    const row = pinned ?? rowAtX(e.clientX - box.left);
    if (pinned === null) setHover(row);
    if (wide) setCard(place(at, row, e.clientY));
  };
  const onLeave = () => {
    pointer.current = null;
    setCard(null);
    setHover(pinned);
  };
  /** A click holds the hour under the pointer; a click on it lets it go. */
  const onClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (pressed.current?.dragged) return;
    const box = e.currentTarget.getBoundingClientRect();
    const row = rowAtX(e.clientX - box.left);
    if (!seen(rows[row])) return;
    setPinned((was) => (was === row ? null : row));
    setHover(row);
  };
  /**
   * The arrow keys step the hour, a day with Shift, and hold it; up and down
   * move the label through the rows; Home goes back to now, Esc lets go.
   */
  const keyBand = useRef<Partial<Record<Section, number>>>({});
  /** Each section's cursor tag's width as last drawn, to keep it whole. */
  const tagWidths = useRef<Partial<Record<Section, number>>>({});
  const [, remeasured] = useState(0);
  const onKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Escape") {
      if (pinned === null) return;
      e.preventDefault();
      release();
      return;
    }
    if (e.key === "Home") {
      e.preventDefault();
      release();
      const left = phone ? leftFor(X(now)) : Math.max(0, X(now) - px);
      for (const el of scrollers()) el.scrollLeft = left;
      return;
    }
    if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      const at: Section =
        e.currentTarget === waveRef.current ? "waves" : "wind";
      const bands = bandsOf(at);
      if (!bands.length || shownAt < 0) return;
      e.preventDefault();
      const was =
        keyBand.current[at] ?? (e.key === "ArrowDown" ? -1 : bands.length);
      const next = Math.max(
        0,
        Math.min(bands.length - 1, was + (e.key === "ArrowDown" ? 1 : -1)),
      );
      keyBand.current[at] = next;
      if (wide) setCard(placeBand(at, shownAt, bands[next][0]));
      return;
    }
    const by = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!by) return;
    e.preventDefault();
    const from = shownAt < 0 ? rows.findIndex(seen) : shownAt;
    let next = from;
    for (let n = e.shiftKey ? 24 : 1; n > 0;) {
      const i = next + by;
      if (i < 0 || i >= rows.length) break;
      next = i;
      if (seen(rows[i])) n -= rows[i].step;
    }
    while (next !== from && !seen(rows[next])) next -= by;
    const row = rows[next];
    if (!row) return;
    driver.current = e.currentTarget;
    if (phone) {
      e.currentTarget.scrollLeft = leftFor(mid(row));
      return;
    }
    setPinned(next);
    setHover(next);
    if (wide && card)
      setCard(placeBand(card.section as Section, next, card.band));
    const el = e.currentTarget;
    const x = X(row.time);
    if (
      x < el.scrollLeft + 40 ||
      x + row.step * px > el.scrollLeft + width - 40
    )
      el.scrollLeft = Math.max(0, x - width / 3);
  };
  // Now is said as now, however it came to be under the playhead.
  // Not with the night left out and now in it: then the hour read out is
  // the next first light's, and said by its time.
  const isNow = shownRow === rowAt(rows, now);
  const hourWords =
    isNow || !shownRow
      ? "Now"
      : `${dayNames(dublinDate(shownRow.time), shownRow.time).short} ${clock(shownRow.time)}`;
  const heldHere = pinned !== null && hover === pinned;
  const letGo = (
    <Button
      variant="quiet"
      size="xs"
      icon
      className={s.letGo()}
      aria-label="Let go of this hour"
      onClick={release}
      data-let-go
    >
      <Cross size={11} strokeWidth={2.5} aria-hidden="true" />
    </Button>
  );
  // The tag on the cursor: the hour under it, or with the keys in the graph
  // the hour read out, so the focus always has somewhere to stand. A phone
  // has no pointer, so its tag always stands at the playhead.
  const tagRow = phone
    ? (hoverRow ?? shownRow)
    : (hoverRow ?? (keyFocus ? shownRow : null));
  const tagWords = tagRow
    ? tagRow === rowAt(rows, now)
      ? "Now"
      : `${dayNames(dublinDate(tagRow.time), tagRow.time).short} ${clock(tagRow.time)}`
    : "";
  const waveAt = waves && shownAt >= 0 ? waves.rows[shownAt] : null;
  /**
   * A phone's tag says the row's reading after its hour: its stars, then the
   * wind or the wave's face.
   */
  const tagReading = (at: Section, r: SpotRow): string => {
    const n = !r.hour.daylight
      ? undefined
      : at === "waves"
        ? waveRated[rows.indexOf(r)]?.stars
        : rated
          ? r.rating?.stars
          : undefined;
    const reading = tagFigures(at, r);
    return n === undefined
      ? reading
      : [`★${n}`, reading].filter(Boolean).join(" · ");
  };
  const tagFigures = (at: Section, r: SpotRow): string => {
    if (at === "waves") {
      const i = rows.indexOf(r);
      const w = waves?.rows[i];
      const face = waveFaces[i];
      if (!w || w.heightM === null || !face) return "";
      // The face alone: the sea's height and period are the rows under it.
      return heights.face(face);
    }
    const atNow = r === rowAt(rows, now) ? nowMeasured : null;
    const kn = atNow ? atNow.reading.windKn : r.hour.wind?.wind_kn;
    if (kn === undefined) return "";
    const raw = atNow ? atNow.reading.gustKn : (r.hour.wind?.gust_kn ?? null);
    const gusting = speed.gust(kn, raw);
    return `${speed.say(kn)}${gusting !== null ? ` g${speed.say(gusting)}` : ""} ${speed.unit}`.trim();
  };
  /** The night shaded, the day lines and the hours along a section's foot. */
  const frame = (height: number, axis: number, data: boolean) => (
    <>
      {/* The night, shaded each side of a day's light; with the night left
          out, none of it, and the line between two days is where it was. */}
      {days.map(({ sun, midnight }, i) => (
        <g key={i}>
          {!dark &&
            nightSpans(sun, midnight).map(([from, to]) => (
              <g key={from}>
                <rect
                  x={X(from)}
                  y={0}
                  width={X(to) - X(from)}
                  height={height - 22}
                  className="fill-night"
                  data-night={data || undefined}
                />
              </g>
            ))}
          {i > 0 && drawn(midnight) && X(midnight) > 0 && (
            <line
              x1={X(midnight)}
              x2={X(midnight)}
              y1={0}
              y2={height}
              className="stroke-line"
              data-day-line={data || undefined}
            />
          )}
        </g>
      ))}
      {/* The hours along the foot: every sixth, or with the night left
          out every third; the days' names are in the head. */}
      {Array.from(
        { length: Math.ceil((end - dayStart) / HOUR / tick) },
        (_, i) => dayStart + i * tick * HOUR,
      )
        .filter(
          (t) =>
            t >= start &&
            dublinHour(t) % 24 !== 0 &&
            // An hour that the window's edge would cut is not drawn.
            whole(X(t), 9) &&
            (!dark ||
              line.spans.some((span) => t >= span.from && span.to - t >= HOUR)),
        )
        .map((t) => (
          <text
            key={t}
            x={X(t)}
            y={axis + 14}
            textAnchor="middle"
            className="fill-ink-muted font-body text-caption"
          >
            {String(dublinHour(t)).padStart(2, "0")}
          </text>
        ))}
    </>
  );
  /**
   * The night again, over a section's lines and figures: the card's own
   * ground laid half over them, so the hours nobody rides at sit back and
   * the day's stand out.
   */
  const nightOver = (height: number) =>
    !dark &&
    days.flatMap(({ sun, midnight }) =>
      nightSpans(sun, midnight).map(([from, to]) => (
        <rect
          key={from}
          x={X(from)}
          y={0}
          width={X(to) - X(from)}
          height={height - 22}
          className="pointer-events-none fill-sunken"
          fillOpacity={0.55}
          data-night-over
        />
      )),
    );
  /**
   * Where the hour read out prints a figure, on a section's rows: its cursor
   * line breaks there, so it never strikes through the figure it points to.
   */
  const figureRows = (
    at: Section,
    r: SpotRow,
  ): (readonly [number, number])[] => {
    const hour = dublinHour(r.time);
    const x = mid(r);
    if (at === "waves") {
      const w = waves?.rows[rows.indexOf(r)];
      if (!w || !waveStack || !seen(r)) return [];
      const { wdir, period } = waveStack.at;
      return [
        wdir && hour % 3 === 0 && !w.held && whole(x, 14) ? wdir : null,
        period &&
        hour % 3 === 0 &&
        !w.held &&
        w.periodS !== null &&
        whole(x, 14)
          ? period
          : null,
        ...PART_ROWS.map(([key]) => {
          const row = waveStack.at[key];
          return row &&
            hour % 6 === 3 &&
            !w.held &&
            partOf(w, key) &&
            whole(x + 10, 28)
            ? ([row[0], 16] as const)
            : null;
        }),
      ].filter((y): y is readonly [number, number] => y !== null);
    }
    const rate = rowRain(rain, r);
    return [
      ROW.dir && r.hour.wind && hour % figureEvery === 0 && whole(x, 20)
        ? ROW.dir
        : null,
      lower.at.rain &&
      hour % 3 === 0 &&
      rate !== null &&
      rate >= DRY_MM_PER_HOUR &&
      whole(x, 14)
        ? ([lower.at.rain[0], 12] as const)
        : null,
      lower.at.current &&
      hour % 3 === 0 &&
      current.columns[rows.indexOf(r)] &&
      whole(x, 14)
        ? lower.at.current
        : null,
    ].filter((y): y is readonly [number, number] => y !== null);
  };
  /** Now's line, and the hour read out's column, cursor and hold. */
  const marks = (at: Section, axis: number) => (
    <>
      <line
        x1={X(now)}
        x2={X(now)}
        y1={4}
        y2={axis}
        className="stroke-now-marker"
        strokeWidth={1.5}
        data-now-line
      />
      {hoverRow && (
        <>
          {!phone && (
            <rect
              x={X(hoverRow.time)}
              y={4}
              width={hoverRow.step * px}
              height={axis - 4}
              rx={Math.min(6, px / 2)}
              className="fill-ink"
              fillOpacity={heldHere ? 0.14 : 0.07}
              data-held-hour={heldHere || undefined}
            />
          )}
          <path
            d={
              [...figureRows(at, hoverRow), [axis, 0] as const]
                .sort((a, b) => a[0] - b[0])
                .reduce(
                  (out, [y, h]) =>
                    y > out.from
                      ? {
                          d: `${out.d}M${mid(hoverRow)} ${out.from}V${y}`,
                          from: y + h,
                        }
                      : { d: out.d, from: y + h },
                  { d: "", from: 4 },
                ).d
            }
            fill="none"
            className="stroke-ink"
            strokeOpacity={phone ? 0.5 : 0.75}
            strokeWidth={phone ? 1.5 : 1}
            data-playhead-line={phone || undefined}
            data-cursor-line={!phone || undefined}
          />
        </>
      )}
    </>
  );
  const waveStack = waves
    ? stack(
        WAVE_BANDS,
        RAIL - 4,
        (band) =>
          // A train that stays under this all week has no row of its own; a
          // point on the open water has no beach, and no wave stars, as it
          // has no wind stars.
          band in WAVE_PART
            ? waves.rows.some(
                (r) =>
                  (partOf(r, band as PartRow)?.heightM ?? 0) >= MIN_TRAIN_M,
              )
            : band !== "wstars" || rated,
        {
          wstars: opened.wstars,
          // The period goes with the direction, and every train with the
          // others: Swells is the swells and the wind sea together.
          wdir: opened.wdir,
          period: opened.wdir,
          wblend: opened.wmodels,
          swell1: opened.swells,
          swell2: opened.swells,
          swell3: opened.swells,
          windsea: opened.swells,
        },
      )
    : null;
  /** The clip and fade of a section's row while it is part open, else none. */
  const part = (at: Section, band: string) => {
    const f = (at === "wind" ? lower.open : waveStack?.open)?.[
      band as WindBand & WaveBand
    ];
    return f === undefined || f >= 1
      ? {}
      : { clipPath: `url(#${clipName}-${at}-${band})`, opacity: f };
  };
  /**
   * The clips of a section's rows part open: each its open share, and the
   * gap over it, where a row's figures may stand above its top.
   */
  const clips = (at: Section) => {
    const st: Stack<string> | null = at === "wind" ? lower : waveStack;
    if (!st) return null;
    return Object.entries(st.open)
      .filter(([, f]) => f! < 1)
      .map(([band, f]) => {
        const [y, h] = st.at[band]!;
        return (
          <clipPath key={band} id={`${clipName}-${at}-${band}`}>
            <rect x={0} y={y - 12} width={W} height={h * f! + 12} />
          </clipPath>
        );
      });
  };
  // Where the rows of the swells have run out of forecast, scrolled past their
  // last hour: said once, at the first such row.
  const partsEnded = (() => {
    const first = PART_ROWS.map(([key]) => waveStack?.at[key]).find(Boolean);
    if (!waves || !first) return null;
    const last = rows.reduce(
      (latest, r, i) =>
        PART_ROWS.some(([key]) => partOf(waves.rows[i], key)) ? r.time : latest,
      -Infinity,
    );
    if (last === -Infinity || scrolled + width * 0.25 <= X(last)) return null;
    return first[0] + 2;
  })();
  /** Whether a time is in a night that is drawn: its figures get a halo. */
  const halo = (t: number) =>
    !dark &&
    days.some(({ sun, midnight }) =>
      nightSpans(sun, midnight).some(([a, b]) => t >= a && t < b),
    )
      ? "halo"
      : "";
  /** The card's head: the hour, and on its right what the hour is like. */
  const cardHead = (sub: React.ReactNode) => (
    <span className={s.cardTop()}>
      <span className="font-semibold" data-card-hour>
        {hourWords}
      </span>
      {sub && <span className={s.cardSub()}>{sub}</span>}
    </span>
  );
  /**
   * What the card says for a band of the Wind section at the hour. On the
   * wind's bands, a line per model ("ECMWF 12 g21") where the hour is the
   * blend's (or the band is the models'), then under a rule the hour's own
   * wind, the blend's or the chosen model's; on the sky and the rain, the
   * air, how it feels, the rain and the cloud; on the tide and the current,
   * the tide, its next turn, the current and the launch.
   */
  const windLabel = (band: WindBand, r: SpotRow): React.ReactNode => {
    const w = r.hour.wind;
    if (WIND_CARD.has(band)) {
      const atNow = r === rowAt(rows, now) ? nowMeasured : null;
      const from = w?.direction_deg ?? null;
      const shore = w ? shoreWord(r.shore) : null;
      const lead = w?.lead ?? (blendChosen ? BLEND_MODEL : null);
      const each =
        (lead === BLEND_MODEL || band === "blend") && models.length > 0;
      const blended = models.length > 1 ? blend.get(r.time) : undefined;
      const gustOf = (kn: number, gust: number | null) => {
        const g = speed.gust(kn, gust);
        return g === null ? "" : `g${speed.say(g)}`;
      };
      const factor = w ? gustReading(w.wind_kn, w.gust_kn, rider) : null;
      const taken = band === "stars" && !r.rating ? standIn(r) : null;
      return (
        <>
          {cardHead(
            from !== null && (
              <span className={isOff(r.shore) ? s.off() : undefined}>
                {[compass(from), shore].filter(Boolean).join(" · ")}
              </span>
            ),
          )}
          {!w ? (
            <span className={s.hourLabelQuiet()}>No wind reading</span>
          ) : (
            <>
              {each &&
                models.map((m) => {
                  const p = m.points.find((q) => q.time === r.time);
                  return p ? (
                    <CardRow
                      key={m.id}
                      mark={<ModelMark wind={m.id} dot />}
                      name={modelName(m.id)}
                      figure={speed.say(p.kn)}
                      aside={gustOf(p.kn, p.gust)}
                      data-card-model={m.id}
                    />
                  ) : null;
                })}
              {atNow && (
                <CardRow
                  mark={<ModelMark measured />}
                  name="Measured"
                  figure={speed.say(atNow.reading.windKn)}
                  aside={gustOf(atNow.reading.windKn, atNow.reading.gustKn)}
                  data-card-row="measured"
                />
              )}
              {(each || atNow) &&
                (band !== "blend" || lead === BLEND_MODEL || blended) && (
                  <span className={s.cardRule()} />
                )}
              {band === "blend" && lead !== BLEND_MODEL ? (
                // The Models row's own total is the blend it draws.
                blended && (
                  <CardRow
                    total
                    mark={<ModelMark blend />}
                    name="Blend"
                    figure={speed.say(blended.kn)}
                    aside={speed.unit}
                    data-card-model="blend"
                    data-card-total
                  />
                )
              ) : (
                <CardRow
                  total
                  name={lead === BLEND_MODEL ? "Blend" : modelName(lead ?? "")}
                  figure={speed.say(w.wind_kn)}
                  aside={[gustOf(w.wind_kn, w.gust_kn), speed.unit]
                    .filter(Boolean)
                    .join(" ")}
                  data-card-total
                />
              )}
              {(band === "wind" || band === "dir") && factor && (
                <span className={s.hourLabelQuiet()} data-card-gust-factor>
                  Gust factor {factor.text}
                </span>
              )}
            </>
          )}
          {band === "stars" &&
            (r.rating?.stars ? (
              <span className={s.hourLabelLine()}>
                <Stars n={r.rating.stars} size={12} />
                <span className={s.hourLabelQuiet()}>
                  wing {r.rating.wing.own ?? r.rating.wing.recommended} m²
                </span>
              </span>
            ) : taken ? (
              <NoticeMark level={taken.level}>{taken.word}</NoticeMark>
            ) : (
              <span className={s.hourLabelQuiet()}>
                {r.hour.daylight ? "No stars" : dark ? "Twilight" : "Dark"}
              </span>
            ))}
        </>
      );
    }
    if (band === "sky" || band === "rain") {
      const sky = r.hour.weather;
      const wet = rowRain(rain, r);
      const degrees = (c: number | null | undefined) =>
        c == null ? null : `${Math.round(c)}°`;
      const lines: [string, string | null, string][] = [
        ["Air", degrees(sky?.air_c), "air"],
        ["Feels like", degrees(sky?.feels_like_c), "feels"],
        [
          "Rain",
          wet === null
            ? null
            : wet < DRY_MM_PER_HOUR
              ? "Dry"
              : `${wet < 0.1 ? "<0.1" : wet.toFixed(1)} mm/h`,
          "rain",
        ],
        [
          "Cloud",
          sky?.cloud_pct == null ? null : `${Math.round(sky.cloud_pct)}%`,
          "cloud",
        ],
      ];
      const shown = lines.filter(([, figure]) => figure !== null);
      return (
        <>
          {cardHead(sky?.description)}
          {shown.length ? (
            shown.map(([name, figure, key]) => (
              <CardRow
                key={key}
                name={name}
                figure={figure}
                data-card-row={key}
              />
            ))
          ) : (
            <span className={s.hourLabelQuiet()}>No weather reading</span>
          )}
        </>
      );
    }
    // The tide and the current.
    const at = r === rowAt(rows, now) ? now : r.time;
    const height = tideHeightAt(turns, at);
    const next = turns.find((t) => t.time > at);
    const trend = tideTrend(turns, at);
    const depth = depthAt(at);
    const reading = current.columns[rows.indexOf(r)];
    return (
      <>
        {cardHead(trend)}
        {height === null && depth === null ? (
          <span className={s.hourLabelQuiet()}>No tide reading</span>
        ) : (
          <>
            {height !== null && (
              <CardRow
                name="Tide"
                figure={`${height.toFixed(1)} m`}
                data-card-row="tide"
              />
            )}
            {next && height !== null && (
              <CardRow
                name={`Next ${next.tide}`}
                figure={clock(next.time)}
                data-card-row="turn"
              />
            )}
            {depth !== null && (
              <CardRow
                name="Launch"
                figure={`${depth.toFixed(1)} m`}
                data-card-row="launch"
              />
            )}
          </>
        )}
        {reading ? (
          <CardRow
            name={`Current${reading.speed >= MIN_ARROW_MS ? ` · to ${compass(reading.towards)}` : ""}`}
            figure={currentText(reading.speed, units)}
            data-card-row="current"
          />
        ) : (
          band === "current" && (
            <span className={s.hourLabelQuiet()}>{current.note ?? "–"}</span>
          )
        )}
      </>
    );
  };
  /**
   * What the card says for a band of the Waves section at the hour: on the
   * models' band each model's height and the blend's; on every other, each
   * swell and the wind sea, then under a rule the whole sea.
   */
  const waveLabel = (band: WaveBand, r: SpotRow): React.ReactNode => {
    const w = waves?.rows[rows.indexOf(r)] ?? null;
    const rating = waveRated[rows.indexOf(r)];
    const face = waveFaces[rows.indexOf(r)];
    const head = cardHead(
      rating?.stars ? (
        <Stars n={rating.stars} size={11} waves />
      ) : rating || r.hour.daylight ? (
        "No wave stars"
      ) : (
        "Dark"
      ),
    );
    if (band === "wblend") {
      return (
        <>
          {head}
          {waves?.lines.map((l) => {
            const own = w?.models[l.id];
            return own ? (
              <CardRow
                key={l.id}
                mark={<ModelMark wave={l.id} />}
                name={waveModelName(l.id)}
                figure={heights.text(own.height_m)}
                data-card-model={l.id}
              />
            ) : null;
          })}
          {w?.blendM != null && (
            <>
              <span className={s.cardRule()} />
              <CardRow
                total
                name="Blend"
                figure={heights.text(w.blendM)}
                data-card-model="blend"
              />
            </>
          )}
        </>
      );
    }
    if (!w || w.heightM === null)
      return (
        <>
          {head}
          <span className={s.hourLabelQuiet()}>No wave reading</span>
        </>
      );
    const trains = PART_ROWS.map(([key, name]) => ({
      key,
      name,
      part: partOf(w, key),
    }));
    const any = trains.some((t) => t.part);
    const pointed = band in WAVE_PART ? (band as PartRow) : null;
    return (
      <>
        {head}
        {trains.map(({ key, name, part }) =>
          part ? (
            <CardRow
              key={key}
              name={`${name}${part.from !== null ? ` · ${compass(part.from)}` : ""}`}
              figure={heights.text(part.heightM!)}
              aside={
                part.periodS !== null ? `${Math.round(part.periodS)} s` : ""
              }
              strong={key === pointed}
              data-card-part={key}
            />
          ) : null,
        )}
        {pointed && !partOf(w, pointed) && (
          <span className={s.hourLabelQuiet()} data-card-part={pointed}>
            {any
              ? `No ${WAVE_NAME[pointed].toLowerCase()} this hour`
              : NO_SWELL_SPLIT}
          </span>
        )}
        {!pointed && !any && (
          <span className={s.hourLabelQuiet()}>{NO_SWELL_SPLIT}</span>
        )}
        <span className={s.cardRule()} />
        <CardRow
          total
          name={`Sea${w.from !== null ? ` · ${compass(w.from)}` : ""}`}
          figure={heights.text(w.heightM)}
          aside={w.periodS !== null ? `${Math.round(w.periodS)} s` : ""}
          data-card-total
        />
        {face && (
          <CardRow
            total
            name="Face on the beach"
            figure={`${heights.faceFigure(face)} ${heights.unit}`}
            data-card-row="face"
          />
        )}
        {band === "waves" &&
          w.lowM !== null &&
          w.highM !== null &&
          w.highM > w.lowM && (
            <span className={s.hourLabelQuiet()}>
              Models {heights.range(w.lowM, w.highM)}
            </span>
          )}
      </>
    );
  };
  const labelFor = (at: Section, where: NonNullable<typeof card>) =>
    shownRow ? (
      <div
        className={s.hourLabel({
          className: where.flip ? "-translate-x-full" : undefined,
        })}
        ref={cardEl}
        style={{
          left: where.left,
          // Its middle level with the band, but the whole card inside the
          // graph: below its top, above its foot where it is short enough.
          top: Math.max(
            4 + cardHeight / 2,
            Math.min(where.top, where.limit - 4 - cardHeight / 2),
          ),
          gridTemplateColumns: CARD_COLUMNS,
        }}
        data-card={at}
        data-card-band={where.band}
        aria-hidden="true"
      >
        {at === "wind"
          ? windLabel(where.band as WindBand, shownRow)
          : waveLabel(where.band as WaveBand, shownRow)}
      </div>
    ) : null;
  const graphProps = (at: Section) => ({
    className: s.graph(),
    style: { paddingLeft: lead || undefined },
    onScroll,
    onPointerDown: pressHours,
    onTouchStart: drive,
    onWheel: drive,
    onKeyDown: onKey,
    onFocus: (e: React.FocusEvent<HTMLDivElement>) => {
      drive(e);
      setTagAt(at);
      if (e.target.matches(":focus-visible")) setKeyFocus(true);
    },
    onBlur: () => setKeyFocus(false),
    tabIndex: 0,
    role: "slider",
    "aria-label": `${at === "wind" ? "Wind" : "Waves"} graph: the arrow keys move the hour, up and down the rows, Esc lets go`,
    "aria-orientation": "horizontal" as const,
    "aria-valuemin": 0,
    "aria-valuemax": rows.length - 1,
    "aria-valuenow": Math.max(0, shownAt),
    "aria-valuetext": shownRow ? hourWords : "Now",
    "data-playhead": phone || undefined,
  });
  const svgProps = (at: Section) => ({
    onPointerMove: phone ? undefined : onMove(at),
    onPointerLeave: phone ? undefined : onLeave,
    onClick: phone ? tapRow(at) : onClick,
    className: "block",
  });
  /** A label's x kept in the window of the hours, `margin` from its edges. */
  const clampX = (x: number, margin: number) =>
    Math.min(Math.max(x, from + margin), scrolled + width - margin);
  // Below a figure group's own width, every other one.
  const figureEvery = 3 * px >= 46 ? 3 : 6;
  /**
   * Whether a group of figures, `half` either side of `x`, escapes being cut
   * by the window of hours: wholly past it, or whole inside it and clear of
   * the fade at its edges. One that would be cut is not drawn; the line and
   * the area carry on under it.
   */
  const whole = (x: number, half: number) =>
    x + half <= from ||
    x - half >= scrolled + width ||
    (x - half >= from + EDGE_FADE && x + half <= scrolled + width - EDGE_FADE);
  /** What says the hour on a section's rail: Now, and the cursor's tag. */
  const railMarks = (at: Section) => {
    // Kept inside the hours by its own width once it has been drawn: on a
    // phone the waves' reading is wider than the wind's, and a guess let it
    // run under the names' column, cutting off "Now".
    const tagWidth = tagWidths.current[at];
    const half = Math.max(
      phone ? 84 : heldHere ? 54 : 44,
      tagWidth ? tagWidth / 2 + 4 : 0,
    );
    return (
      <>
        {seen({ time: now }) &&
          X(now) >= from &&
          X(now) <= scrolled + width &&
          !(tagRow && Math.abs(mid(tagRow) - X(now)) < TAG_CLEAR) && (
            <span
              className={s.nowTag()}
              style={{ left: Math.max(X(now), from + 18) }}
              data-now-tag={at}
            >
              Now
            </span>
          )}
        {tagRow && (phone || tagAt === at) && (
          <span
            className={s.cursorSpot()}
            style={{ left: clampX(mid(tagRow), half) }}
          >
            <span
              className={s.cursorTag({
                className: keyFocus ? s.cursorTagFocus() : undefined,
              })}
              ref={(el) => {
                const w = el?.offsetWidth;
                if (!w || Math.abs((tagWidths.current[at] ?? 0) - w) < 2)
                  return;
                tagWidths.current[at] = w;
                remeasured((n) => n + 1);
              }}
              data-cursor-tag={at}
              data-held={heldHere || undefined}
              data-measured={
                phone && at === "wind" && isNow && nowMeasured
                  ? nowMeasured.paired.station.id
                  : undefined
              }
            >
              <span data-cursor-hour>{tagWords}</span>
              {phone && tagReading(at, tagRow) && (
                <span>{` · ${tagReading(at, tagRow)}`}</span>
              )}
              {heldHere && letGo}
            </span>
          </span>
        )}
      </>
    );
  };
  /** The days along the head of a section's graph, on its hours. */
  const dayHeads = (at: Section) => (
    <div className={s.dayHeads()} style={{ top: pinnedAt }}>
      <div
        className={s.headCover({
          className: folded && "-translate-x-full",
        })}
      />
      <div
        className={s.headStrip()}
        style={{ paddingLeft: lead || undefined }}
        ref={at === "wind" ? heads : waveHeads}
        data-day-heads={at}
      >
        <div className={s.headRow()} style={{ width: W }}>
          {days.map(({ day, sun, midnight }, i) => {
            if (!drawn(midnight)) return null;
            const names = dayNames(day.date, now);
            const dayLeft = Math.max(0, X(midnight));
            const dayWidth = X(midnight + 24 * HOUR) - dayLeft;
            // How much of the day has room for its name, on the graph and
            // on the screen: a name that cannot fit whole is not drawn, nor a
            // daylight range without the name before it.
            const room = Math.min(
              dayWidth,
              Math.min(X(midnight + 24 * HOUR), scrolled + width) -
                Math.max(dayLeft, from),
            );
            if (room < 140) return null;
            const roomy = wide && room >= 270;
            // As the day cards over the page name the days: "Today 7",
            // "Tue 8".
            const title = `${names.relative === "Today" ? "Today" : names.short} ${Number(day.date.slice(8, 10))}`;
            return (
              <div
                key={day.date}
                className={s.dayHead({
                  className: i === 0 ? s.dayHeadFirst() : undefined,
                })}
                style={{ left: dayLeft, width: dayWidth }}
              >
                <span
                  className={s.dayHeadName()}
                  style={{ left: stickAt(0) }}
                  data-day-head={day.date}
                >
                  {title}
                  {sun.firstLight && sun.lastLight && roomy && (
                    <span className={s.dayHeadLight()}>
                      {clock(sun.firstLight)}–{clock(sun.lastLight)}
                    </span>
                  )}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
  /** On a phone, a tap on a row asks it for its label; a second puts it away. */
  const tapRow = (at: Section) => (e: React.MouseEvent<SVGSVGElement>) => {
    if (shownAt < 0) return;
    const next = place(at, shownAt, e.clientY);
    setCard((was) => (was && next && was.band === next.band ? null : next));
  };
  useEffect(() => {
    if (!phone || !card) return;
    const away = (e: PointerEvent) => {
      if (
        !(e.target as Element).closest("[data-spot-graph], [data-wave-graph]")
      )
        setCard(null);
    };
    window.addEventListener("pointerdown", away);
    return () => window.removeEventListener("pointerdown", away);
  }, [phone, card]);
  const waveModels = waves?.lines.map((l) => waveModelName(l.id)).join(", ");
  // Whether any hour stands its models' dots on its bar.
  const dotted = Object.values(windTo.hours).some((v) => v[3] > 0);
  return (
    <>
      {arrowsAt &&
        createPortal(
          <>
            <Button
              variant="quiet"
              size="sm"
              icon
              aria-label="Earlier days"
              disabled={scrolled <= 1}
              onClick={() => stepDay(-1)}
              data-hours-back
            >
              <ChevronLeft size={16} strokeWidth={1.75} aria-hidden="true" />
            </Button>
            <Button
              variant="quiet"
              size="sm"
              icon
              aria-label="Later days"
              disabled={scrolled >= W - width - 1}
              onClick={() => stepDay(1)}
              data-hours-on
            >
              <ChevronRight size={16} strokeWidth={1.75} aria-hidden="true" />
            </Button>
          </>,
          arrowsAt,
        )}
      <section aria-labelledby="week-wind" data-week-section="wind">
        <WeekHead id="week-wind" title="Wind">
          {aside}
          {switcher}
        </WeekHead>
        {windTabs}
        <div className={s.gbox()} ref={gbox}>
          {dayHeads("wind")}
          <BandNames
            height={GH}
            folded={folded}
            bands={(Object.keys(ROW) as WindBand[]).map((band) => {
              const [y, h] = ROW[band]!;
              return [
                WIND_NAME[band],
                band === "stars"
                  ? y + 10
                  : band === "wind"
                    ? y + 40
                    : band === "dir"
                      ? y + 18
                      : band === "tide"
                        ? y + 30
                        : band === "sky"
                          ? y + 20
                          : y + Math.min(h, 40) / 2,
                [y, h],
                band === "dir" && speed.unit
                  ? speed.unit
                  : band === "rain"
                    ? "mm"
                    : band === "current"
                      ? unitLabel(currentUnits(units))
                      : null,
                lower.open[band] ?? 1,
                WIND_GLYPH[band],
              ];
            })}
          />
          <div {...graphProps("wind")} ref={ref} data-spot-graph>
            <div className="relative" style={{ width: W }}>
              <svg
                ref={windSvg}
                width={W}
                height={GH}
                viewBox={`0 0 ${W} ${GH}`}
                {...svgProps("wind")}
                data-graph-svg
              >
                <defs>
                  {clips("wind")}
                  {deepAt !== null && (
                    <clipPath id="spot-deep">
                      <rect x={0} y={0} width={W} height={TY(deepAt)} />
                    </clipPath>
                  )}
                </defs>
                {frame(GH, ay, true)}
                {ROW.stars && (
                  <g data-band="stars" {...part("wind", "stars")}>
                    {rows.map((r, i) =>
                      // Only where there are stars: an hour rated none says so
                      // in its label, not with a grey dash the length of the
                      // night.
                      r.rating?.stars && seen(r) ? (
                        <Pips
                          key={i}
                          x={X(r.time) + 2}
                          y={ROW.stars![0]}
                          width={r.step * px - 4}
                          n={r.rating.stars}
                          lit="fill-stars-4"
                          data-stars={r.rating.stars}
                        />
                      ) : null,
                    )}
                  </g>
                )}
                {/* In the band's own place, so a row folding above moves it
                    without drawing it again. */}
                <g transform={`translate(0 ${wy})`}>
                  <WindBars
                    hours={graphHours}
                    to={windTo}
                    h={wh}
                    X={X}
                    px={px}
                  />
                </g>
                {readings.length > 0 && (
                  <g data-measured={measured!.station.id}>
                    {/* On a ground-coloured halo, so the gold reads over the
                      wind's own colours and the paper alike. */}
                    {measuredLine && (
                      <>
                        <path
                          d={measuredLine}
                          className="fill-none stroke-ground"
                          strokeWidth={4.4}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                        <path
                          d={measuredLine}
                          className="fill-none stroke-buoy"
                          strokeWidth={2}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          data-measured-line
                        />
                      </>
                    )}
                    {readings.map((r) =>
                      r.gustKn === null ? null : (
                        <circle
                          key={`g${r.time}`}
                          cx={rx(r)}
                          cy={Y(r.gustKn)}
                          r={2.3}
                          className="fill-ground stroke-buoy"
                          strokeWidth={1.4}
                          data-measured-gust={r.time}
                        />
                      ),
                    )}
                    {readings.map((r) => (
                      <circle
                        key={`w${r.time}`}
                        cx={rx(r)}
                        cy={Y(r.windKn)}
                        r={2.6}
                        className="fill-buoy stroke-ground"
                        strokeWidth={1.2}
                        data-measured-wind={r.time}
                      />
                    ))}
                  </g>
                )}
                {[10, 20, 30].map((k) => (
                  <text
                    key={k}
                    x={W - 6}
                    y={Y(k) - 3}
                    textAnchor="end"
                    className="fill-ink-muted font-body text-caption"
                  >
                    {speed.say(k)}
                  </text>
                ))}
                {ROW.dir && (
                  <g data-band="direction" {...part("wind", "dir")}>
                    {/* What the gusts do to the stars, hour by hour: a bar under the
                    figures, never through them. */}
                    {rated &&
                      windRows.map((r, i) => {
                        const g = gustReading(
                          r.hour.wind!.wind_kn,
                          r.hour.wind!.gust_kn,
                          rider,
                        );
                        return g?.kind === "costs" || g?.kind === "over" ? (
                          <rect
                            key={i}
                            x={X(r.time) + 1}
                            y={ROW.dir![0] + 38}
                            width={Math.max(1, r.step * px - 2)}
                            height={3}
                            rx={1.5}
                            className="fill-gust"
                            fillOpacity={g.kind === "over" ? 0.9 : 0.45}
                            data-gust-tint={g.kind}
                          />
                        ) : null;
                      })}
                    {windRows
                      .filter(
                        (r) =>
                          dublinHour(r.time) % figureEvery === 0 &&
                          whole(mid(r), 20),
                      )
                      .map((r, i) => (
                        <g key={i}>
                          <g
                            transform={`translate(${mid(r)},${ROW.dir![0] + 9}) rotate(${r.hour.wind!.direction_deg + 180})`}
                          >
                            <path
                              d={ARROW}
                              className={
                                isOff(r.shore)
                                  ? "fill-none stroke-pen"
                                  : "fill-none stroke-ink"
                              }
                              strokeWidth={1.8}
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          </g>
                          <text
                            x={mid(r)}
                            y={ROW.dir![0] + 34}
                            textAnchor="middle"
                            className={`fill-ink font-body text-body font-semibold tabular-nums ${halo(r.time)}`}
                            data-wind-figure={speed.say(r.hour.wind!.wind_kn)}
                          >
                            {speed.say(r.hour.wind!.wind_kn)}
                            {speed.gust(
                              r.hour.wind!.wind_kn,
                              r.hour.wind!.gust_kn,
                            ) !== null && (
                              <tspan
                                dx={3}
                                dy={-6}
                                className="fill-gust-ink text-caption"
                                data-gust={speed.say(
                                  speed.gust(
                                    r.hour.wind!.wind_kn,
                                    r.hour.wind!.gust_kn,
                                  )!,
                                )}
                              >
                                {speed.say(
                                  speed.gust(
                                    r.hour.wind!.wind_kn,
                                    r.hour.wind!.gust_kn,
                                  )!,
                                )}
                              </tspan>
                            )}
                          </text>
                        </g>
                      ))}
                  </g>
                )}
                {ROW.tide && (
                  <g data-band="tide" {...part("wind", "tide")}>
                    {curve.line && (
                      <>
                        <path d={curve.area} className="fill-sea-3" />
                        {deepAt !== null && (
                          <path
                            d={curve.area}
                            className="fill-depth"
                            fillOpacity={0.9}
                            clipPath="url(#spot-deep)"
                          />
                        )}
                        <path
                          d={curve.line}
                          className="fill-none stroke-ink-2"
                          strokeWidth={1.4}
                        />
                      </>
                    )}
                    {turns
                      .filter(
                        (t) =>
                          t.time >= start &&
                          t.time <= end &&
                          seen(t) &&
                          X(t.time) >= from - 34 &&
                          X(t.time) <= scrolled + width + 34,
                      )
                      .map((t, i) => (
                        <text
                          key={i}
                          x={clampX(X(t.time), 18)}
                          y={
                            t.tide === "high"
                              ? TY(t.height) - 6
                              : TY(t.height) + 15
                          }
                          textAnchor="middle"
                          className={`fill-ink-2 font-body text-caption ${halo(t.time)}`}
                        >
                          {clock(t.time)}
                        </text>
                      ))}
                  </g>
                )}
                <LowerBands
                  rows={rows}
                  seen={seen}
                  apart={apart}
                  lower={lower.at}
                  X={X}
                  px={px}
                  W={W}
                  hover={hover}
                  halo={halo}
                  models={models}
                  blend={blend}
                  current={current}
                  rain={rain}
                  units={units}
                  whole={whole}
                  cut={(band) => part("wind", band)}
                />
                {nightOver(GH)}
                {marks("wind", ay)}
              </svg>
              {lower.at.current && current.columns.length === 0 && (
                // Said once, and kept in view as the hours scroll under it.
                <div
                  className="pointer-events-none absolute left-0"
                  style={{
                    top: lower.at.current[0] + 10,
                    width: W,
                    opacity: lower.open.current,
                  }}
                >
                  <span
                    className="sticky inline-block font-body text-caption text-ink-muted"
                    style={{ left: stickAt(12) }}
                    data-current-note
                  >
                    {current.note ?? "Current: reading…"}
                  </span>
                </div>
              )}
              {railMarks("wind")}
              {ROW.sky && (
                // The sky's glyphs, cut to the row's open share as it opens
                // or folds, as the drawn rows are.
                <div
                  className="pointer-events-none absolute left-0 overflow-hidden"
                  style={{
                    top: ROW.sky[0],
                    height: ROW.sky[1] * (lower.open.sky ?? 1),
                    width: W,
                    opacity: lower.open.sky,
                  }}
                  data-band="sky"
                >
                  {rows
                    .filter(
                      (r) =>
                        r.hour.weather &&
                        dublinHour(r.time) % figureEvery === 0 &&
                        seen(r) &&
                        whole(mid(r) + 11, 22),
                    )
                    .map((r, i) => (
                      <span
                        key={i}
                        className={s.sky({
                          className: halo(r.time) ? s.skyNight() : undefined,
                        })}
                        style={{ left: mid(r) - 10, top: 4 }}
                      >
                        <SkyGlyph
                          weather={r.hour.weather!}
                          size={16}
                          dark={!r.hour.daylight}
                        />
                        {r.hour.weather!.air_c !== null &&
                          `${Math.round(r.hour.weather!.air_c)}°`}
                      </span>
                    ))}
                </div>
              )}
            </div>
          </div>
          {card?.section === "wind" && labelFor("wind", card)}
        </div>
      </section>
      {waves && waveStack && (
        <section aria-labelledby="week-waves" data-week-section="waves">
          <WeekHead id="week-waves" title="Waves" className="mt-6">
            {/* The wave models read, named on a desktop. A phone's count of
                them said nothing a rider acts on; the key names them with
                their row on. */}
            {waveModels && wide && (
              <span className={s.weekSub()}>{waveModels}</span>
            )}
          </WeekHead>
          {waveTabs}
          <div className={s.gbox()} ref={waveBox}>
            {dayHeads("waves")}
            <BandNames
              height={waveStack.height}
              folded={folded}
              bands={(Object.keys(waveStack.at) as WaveBand[]).map((band) => {
                const [y, h] = waveStack.at[band]!;
                return [
                  WAVE_NAME[band],
                  band === "waves"
                    ? y + 18
                    : band === "wdir"
                      ? y + 18
                      : y + Math.min(h, 40) / 2,
                  [y, h],
                  band === "wdir" ? heights.unit : null,
                  waveStack.open[band] ?? 1,
                  WAVE_GLYPH[band],
                ];
              })}
            />
            <div {...graphProps("waves")} ref={waveRef} data-wave-graph>
              <div className="relative" style={{ width: W }}>
                <svg
                  ref={waveSvg}
                  width={W}
                  height={waveStack.height}
                  viewBox={`0 0 ${W} ${waveStack.height}`}
                  {...svgProps("waves")}
                  data-wave-svg
                >
                  <defs>{clips("waves")}</defs>
                  {frame(waveStack.height, waveStack.axis, false)}
                  <WaveBands
                    rows={rows}
                    waves={waves}
                    rated={waveRated}
                    seen={seen}
                    apart={apart}
                    bands={waveStack.at}
                    X={X}
                    px={px}
                    W={W}
                    hover={hover}
                    whole={whole}
                    halo={halo}
                    pointed={card?.section === "waves" ? card.band : null}
                    cut={(band) => part("waves", band)}
                  />
                  {nightOver(waveStack.height)}
                  {marks("waves", waveStack.axis)}
                </svg>
                {railMarks("waves")}
                {partsEnded !== null && (
                  // Said once, and kept in view as the hours scroll under it.
                  <div
                    className="pointer-events-none absolute left-0"
                    style={{ top: partsEnded, width: W }}
                  >
                    <span
                      className="sticky inline-block font-body text-caption text-ink-muted"
                      style={{ left: stickAt(12) }}
                      data-parts-note
                    >
                      {NO_SWELL_SPLIT}
                    </span>
                  </div>
                )}
              </div>
            </div>
            {card?.section === "waves" && labelFor("waves", card)}
          </div>
        </section>
      )}
      {/* One key for both sections, in groups as the graph's bands run, each
          mark drawn as the graph draws it. Closed until it is asked for. */}
      <Disclosure
        title="Key"
        as="span"
        small
        className="px-1 pt-3 wide:px-4"
        data-disclosure="key"
      >
        <div className={s.legend()} data-legend>
          {/* The glyph each row of the graphs is named by, beside its name:
              where a rider looks one up. Only the rows that are drawn. */}
          <KeyGroup name="The rows" data-glyph-legend>
            {(
              [
                ["stars", "Stars", !!ROW.stars || !!waveStack?.at.wstars],
                ["wind", "Wind", true],
                ["direction", "Direction", !!ROW.dir || !!waveStack?.at.wdir],
                ["models", "Models", !!ROW.blend || !!waveStack?.at.wblend],
                ["sky", "Sky", !!ROW.sky],
                ["rain", "Rain", !!ROW.rain],
                ["tide", "Tide", !!ROW.tide],
                ["current", "Current", !!ROW.current],
                ["waves", "Waves", !!waveStack?.at.waves],
                ["period", "Period", !!waveStack?.at.period],
              ] as const
            )
              .filter(([, , drawn]) => drawn)
              .map(([glyph, name]) => (
                <KeyItem key={glyph} glyph={glyph} data-glyph-key={glyph}>
                  {name}
                </KeyItem>
              ))}
          </KeyGroup>
          <KeyGroup name="Wind">
            <KeyItem mark="wind">Wind, an hour a bar</KeyItem>
            <KeyItem mark="gust">Gust</KeyItem>
            {rated && <KeyItem mark="stars">An hour with stars</KeyItem>}
            {dotted && (
              <KeyItem mark="dots">
                Each model&rsquo;s wind, on the blend
              </KeyItem>
            )}
            {readings.length > 0 && (
              <KeyItem mark="measured" data-measured-key>
                Measured at {pairedName(measured!)}, wind and gust
              </KeyItem>
            )}
          </KeyGroup>
          {/* The key says what is drawn: a row switched off has none. The
              models' colours are the dots' too. */}
          {(ROW.blend || dotted) && (
            <KeyGroup
              name={`Models${speed.unit ? `, ${speed.unit}` : ""}`}
              data-models-legend
            >
              {models.map((m) => {
                const at = shownRow
                  ? m.points.find((p) => p.time === shownRow.time)
                  : undefined;
                return (
                  <KeyItem
                    key={m.id}
                    hue={modelHue(m.id).wind}
                    dashed={DASHED.has(m.id)}
                    figure={at ? speed.say(at.kn) : ""}
                    data-model-key={m.id}
                  >
                    {modelName(m.id)}
                  </KeyItem>
                );
              })}
              {models.length > 1 && (
                <KeyItem
                  mark="blend"
                  figure={(() => {
                    const b = shownRow ? blend.get(shownRow.time) : undefined;
                    return b ? speed.say(b.kn) : "";
                  })()}
                  data-model-key="blend"
                >
                  Blend
                </KeyItem>
              )}
              {ROW.blend && models.length > 1 && (
                <KeyItem mark="spread">Where models disagree</KeyItem>
              )}
            </KeyGroup>
          )}
          {rated && ROW.dir && (
            <KeyGroup name="Gusts">
              <KeyItem mark="costs">Costs a star</KeyItem>
              <KeyItem mark="over">Past too much: no stars</KeyItem>
            </KeyGroup>
          )}
          {(!dark ||
            ROW.rain ||
            ROW.current ||
            (ROW.tide && deepAt !== null)) && (
            <KeyGroup name="Sky and water" wide>
              {!dark && <KeyItem mark="dark">Dark</KeyItem>}
              {ROW.rain && <KeyItem mark="rain">Rain, mm/h</KeyItem>}
              {ROW.current && (
                <KeyItem mark="current">
                  Current: where it runs, in {unitLabel(currentUnits(units))}
                </KeyItem>
              )}
              {ROW.tide && deepAt !== null && (
                <KeyItem mark="depth">
                  1 m of water or more at the launch
                </KeyItem>
              )}
            </KeyGroup>
          )}
        </div>
        {waves && waveStack && (
          <div className={s.legend()} data-wave-legend>
            <KeyGroup name="Waves">
              <KeyItem mark="sea">
                {waveModel === WAVE_BLEND
                  ? "Wave height: the blend, the finest model where it has none"
                  : waveModel
                    ? `Wave height: ${waveModelName(waveModel)}, and the next model past its run`
                    : "Wave height: the finest model at each hour"}
              </KeyItem>
              {waves.rows.some((w) => w && swellShare(w) !== null) && (
                <KeyItem mark="windsea">Swell below, wind sea above</KeyItem>
              )}
              {waveStack.at.wdir && (
                <KeyItem mark="waves">
                  Arrow: where they run; figure:{" "}
                  {heights.unit === "ft" ? "feet" : "metres"}
                </KeyItem>
              )}
            </KeyGroup>
            {waveStack.at.wblend && (
              <KeyGroup
                name={`Models, ${heights.unit}`}
                wide
                data-wave-models-legend
              >
                {waves.lines.map((l) => {
                  const own = waveAt?.models[l.id];
                  const detail = modelEntry(l.id)?.detail;
                  return (
                    <KeyItem
                      key={l.id}
                      stroke={waveHue(l.id).stroke}
                      dashed={DASHED.has(l.id)}
                      figure={own ? heights.figure(own.height_m) : ""}
                      data-model-key={l.id}
                    >
                      {waveModelName(l.id)}
                      {detail && (
                        <span className="text-ink-muted"> · {detail}</span>
                      )}
                    </KeyItem>
                  );
                })}
                {waves.blended && (
                  <KeyItem
                    mark="blend"
                    figure={
                      waveAt?.blendM != null
                        ? heights.figure(waveAt.blendM)
                        : ""
                    }
                    data-model-key="blend"
                  >
                    Blend
                  </KeyItem>
                )}
                {waves.lines.length > 1 && (
                  <KeyItem mark="spread">Where models disagree</KeyItem>
                )}
              </KeyGroup>
            )}
            {PART_ROWS.some(([key]) => waveStack.at[key]) && (
              <KeyGroup name="Swell">
                <KeyItem mark="swell">
                  Each train: how high, its period, where it runs
                </KeyItem>
              </KeyGroup>
            )}
          </div>
        )}
      </Disclosure>
    </>
  );
}

/** The partition bands, by key: a band of the waves' section only where it has data. */
const WAVE_PART: Record<string, true> = Object.fromEntries(
  PART_ROWS.map(([key]) => [key, true]),
);

/** The height left clear along the top of each plot for the hour's tag. */
const RAIL = 24;
/** How far in from a window's edge a figure stands clear of its fade, `mask-fade-x`. */
const EDGE_FADE = 12;
/**
 * The band names' column on a phone, as the theme's `graph-narrow`: the hours
 * run under it and start this far in, clear of it.
 */
const NAMES_NARROW = 36;
/** How far the hours move one way before the names fold or come back. */
const FOLD_AFTER = 4;
/** A day has to show this many pixels to count as in view, on the strip. */
const WHOLE_DAY_PX = 48;
/** How near the cursor's tag can stand to the Now tag before Now gives way. */
const TAG_CLEAR = 64;
/** The hour card's columns: the names, the figures, the gusts or periods. */
const CARD_COLUMNS = "1fr auto auto";
/** The hour label's widest, and its gap from the hour's column, for placing it. */
const LABEL_WIDTH = 256;
const LABEL_GAP = 10;

/**
 * A section's band names, in a column of their own beside the hours, each in
 * a strip as tall as its band.
 */
function BandNames({
  height,
  bands,
  folded,
}: {
  height: number;
  /** Put away to the left, on a phone, while the hours are moved on. */
  folded: boolean;
  /**
   * Each band's name, its middle, its span, what its figures are in, and
   * how far open it is (1, open, if not said).
   */
  bands: (readonly [
    string,
    number,
    readonly [number, number],
    (string | null)?,
    number?,
    Reading?,
  ])[];
}) {
  const s = styles();
  return (
    <div className={s.gl()} style={{ height }}>
      <div
        className={s.glSlide({ className: folded && "-translate-x-full" })}
        data-band-names={folded ? "folded" : "shown"}
      >
        {bands.map(([name, middle, [y, h], unit, open = 1, glyph]) => (
          // Cut to the band's open share as it opens or folds, and fading.
          <div
            key={name}
            className={s.glBand({
              className: open < 1 ? "overflow-hidden" : undefined,
            })}
            style={{
              top: y,
              height: open < 1 ? h * open : h,
              opacity: open < 1 ? open : undefined,
            }}
          >
            <div style={{ paddingTop: middle - 8 - y }}>
              {glyph ? (
                <span className={s.glGlyph()} data-band-name={name}>
                  <ReadingGlyph of={glyph} name={name} />
                </span>
              ) : (
                <span className={s.glName()} data-band-name={name}>
                  {name}
                </span>
              )}
              {unit && <span className={s.glUnit()}>{unit}</span>}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * A line of the hour's card, all on one line: a mark, a name, the figure,
 * and in a smaller, quieter column of its own beside it the gust or the
 * period, so the figures stand in a column down the card. The total, under
 * the card's rule, is in ink; `strong` is the row under the pointer.
 */
function CardRow({
  mark,
  name,
  figure,
  aside,
  total = false,
  strong = false,
  ...data
}: {
  mark?: React.ReactNode;
  name: React.ReactNode;
  figure: React.ReactNode;
  aside?: string;
  total?: boolean;
  strong?: boolean;
  "data-card-model"?: string;
  "data-card-part"?: string;
  "data-card-row"?: string;
  "data-card-total"?: boolean;
}) {
  const s = styles();
  return (
    <span className={s.cardRow()} {...data}>
      <span
        className={s.cardRowName({
          className: total || strong ? "text-ink" : undefined,
        })}
      >
        {mark}
        {name}
      </span>
      <b className={s.cardRowFigure()}>{figure}</b>
      <span className={s.cardRowAside()}>{aside}</span>
    </span>
  );
}

/**
 * A model's line, small, as the graph draws it: in its colour, dashed if it
 * is; or a wind model's dot, as it stands on the Wind row's bars (`dot`), or
 * the measured wind's gold dot (`measured`).
 */
function ModelMark({
  wind,
  wave,
  blend = false,
  dot = false,
  measured = false,
}: {
  wind?: string;
  wave?: string;
  blend?: boolean;
  dot?: boolean;
  measured?: boolean;
}) {
  const id = wind ?? wave ?? "";
  if (dot || measured)
    return (
      <svg
        className="size-2 shrink-0 overflow-visible"
        viewBox="0 0 8 8"
        aria-hidden="true"
      >
        <circle
          cx={4}
          cy={4}
          r={3.5}
          fill={wind ? modelHue(wind).wind : undefined}
          className={measured ? "fill-buoy" : undefined}
        />
      </svg>
    );
  return (
    <svg
      className="h-1.5 w-3.5 shrink-0 overflow-visible"
      viewBox="0 0 14 6"
      aria-hidden="true"
    >
      <path
        d="M1 3H13"
        fill="none"
        stroke={wind ? modelHue(wind).wind : undefined}
        className={
          blend ? "stroke-ink" : wave ? waveHue(wave).stroke : undefined
        }
        strokeWidth={blend ? 2.5 : 2}
        strokeLinecap="round"
        strokeDasharray={!blend && DASHED.has(id) ? "3 2" : undefined}
      />
    </svg>
  );
}

/** What a key's mark is: one of the graph's own, or a model's line in its hue. */
type KeyMarkKind =
  | "wind"
  | "gust"
  | "stars"
  | "dots"
  | "windsea"
  | "measured"
  | "spread"
  | "costs"
  | "over"
  | "waves"
  | "current"
  | "depth"
  | "dark"
  | "rain"
  | "blend"
  | "sea"
  | "swell";

/** A group of the key under the graph: a small heading, and its marks. */
function KeyGroup({
  name,
  wide = false,
  children,
  ...data
}: {
  name: string;
  /** Its words are long: the whole width on a phone. */
  wide?: boolean;
  children: React.ReactNode;
  "data-models-legend"?: boolean;
  "data-wave-models-legend"?: boolean;
  "data-glyph-legend"?: boolean;
}) {
  const s = styles();
  return (
    <div
      className={s.kGroup({ className: wide ? "max-wide:col-span-2" : "" })}
      {...data}
    >
      <span className={s.kHead()}>{name}</span>
      <ul className={s.kList()}>{children}</ul>
    </div>
  );
}

/**
 * One mark of the key, drawn as the graph draws it, at one size for every
 * mark: `mark` is the kind, or a model's line in its colour, `hue` (a wind
 * model's) or `stroke` (a wave model's class), dashed if its line is. A
 * model's figure at the hour read out sits in a slot of its own, kept
 * whether there is a figure or not, so the key never rewraps as the hours
 * move.
 */
function KeyItem({
  mark,
  glyph,
  hue,
  stroke,
  dashed = false,
  figure,
  children,
  ...data
}: {
  mark?: KeyMarkKind;
  /** A row's glyph, as the graph's column draws it, in place of a mark. */
  glyph?: Reading;
  hue?: string;
  stroke?: string;
  dashed?: boolean;
  figure?: string;
  children: React.ReactNode;
  "data-model-key"?: string;
  "data-measured-key"?: boolean;
  "data-glyph-key"?: string;
}) {
  const s = styles();
  return (
    <li className={s.kItem()} {...data}>
      {glyph ? (
        <span className={s.kGlyph()}>
          <ReadingGlyph of={glyph} size={14} />
        </span>
      ) : (
        <svg
          className={s.kMark()}
          viewBox="0 0 20 12"
          aria-hidden="true"
          data-key-mark={mark ?? "model"}
        >
          {mark ? (
            <KeyMark mark={mark} />
          ) : (
            // A model's own line, in its hue (the ruling of 2026-09-16).
            <path
              d="M0 6H20"
              fill="none"
              stroke={hue}
              className={stroke}
              strokeWidth={1.6}
              strokeLinecap="round"
              strokeDasharray={dashed ? DASH : undefined}
            />
          )}
        </svg>
      )}
      <span className={s.kWords()}>{children}</span>
      {figure !== undefined && <b className={s.kFigure()}>{figure}</b>}
    </li>
  );
}

function KeyMark({ mark }: { mark: KeyMarkKind }) {
  switch (mark) {
    // The Wind row's bars, as it draws them: the wind, the gust a fainter
    // part above, in the stars' pink where the hour has stars; a model's dot.
    case "wind":
    case "stars":
      return (
        <g className={mark === "stars" ? "fill-stars-4" : "fill-line-strong"}>
          <rect x={1} y={6} width={5} height={6} rx={1} />
          <rect x={7.5} y={3} width={5} height={9} rx={1} />
          <rect x={14} y={5} width={5} height={7} rx={1} />
        </g>
      );
    case "gust":
      return (
        <>
          <rect
            x={7.5}
            y={0}
            width={5}
            height={12}
            rx={1}
            className="fill-line-strong/40"
          />
          <rect
            x={7.5}
            y={5}
            width={5}
            height={7}
            rx={1}
            className="fill-line-strong"
          />
        </>
      );
    case "dots":
      return (
        <>
          <rect
            x={7.5}
            y={2}
            width={5}
            height={10}
            rx={1}
            className="fill-line-strong"
          />
          <circle
            cx={10}
            cy={3.5}
            r={2.2}
            className="fill-ink-2 stroke-ground"
          />
          <circle
            cx={10}
            cy={7.5}
            r={2.2}
            className="fill-ink-muted stroke-ground"
          />
        </>
      );
    case "measured":
      return (
        <>
          <path
            d="M1 8C6 6 9 7 14 5S18 4 19 4"
            className="fill-none stroke-buoy"
            strokeWidth={2}
            strokeLinecap="round"
          />
          <circle
            cx={7}
            cy={6.8}
            r={2.4}
            className="fill-buoy stroke-ground"
            strokeWidth={1}
          />
          <circle
            cx={13}
            cy={1.6}
            r={2}
            className="fill-ground stroke-buoy"
            strokeWidth={1.3}
          />
        </>
      );
    case "spread":
      return (
        <path
          d="M0 4C5 1.5 10 3 20 1.5V10C12 11 6 9.5 0 10.5Z"
          className="fill-ink"
          fillOpacity={0.14}
        />
      );
    case "costs":
    case "over":
      return (
        <rect
          x={0}
          y={4.5}
          width={20}
          height={3}
          rx={1.5}
          className="fill-gust"
          fillOpacity={mark === "over" ? 0.9 : 0.45}
        />
      );
    case "waves":
    case "current":
      return (
        <g transform="translate(10 6) rotate(45) scale(0.8)">
          <path
            d={ARROW}
            className={
              mark === "waves"
                ? "fill-none stroke-depth"
                : "fill-none stroke-ink-2"
            }
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      );
    case "depth":
      return (
        <rect
          x={0}
          y={1}
          width={20}
          height={10}
          rx={2}
          className="fill-depth"
          fillOpacity={0.9}
        />
      );
    case "dark":
      return (
        <rect
          x={0}
          y={0}
          width={20}
          height={12}
          rx={2}
          className="fill-ink"
          fillOpacity={0.09}
        />
      );
    case "blend":
      return (
        <path
          d="M0 6H20"
          className="fill-none stroke-ink"
          strokeWidth={2.5}
          strokeLinecap="round"
        />
      );
    // The Waves row's bars: the swell below, the wind sea above.
    case "sea":
    case "windsea":
      return (
        <>
          {[
            [1, 5, 8],
            [7.5, 2, 6],
            [14, 4, 7],
          ].map(([x, y, split]) => (
            <g key={x}>
              <rect
                x={x}
                y={y}
                width={5}
                height={12 - y}
                rx={1}
                className={mark === "sea" ? "fill-depth" : "fill-sea-1"}
              />
              {mark === "windsea" && (
                <rect
                  x={x}
                  y={split}
                  width={5}
                  height={12 - split}
                  rx={1}
                  className="fill-depth"
                />
              )}
            </g>
          ))}
        </>
      );
    case "swell":
      return (
        <>
          <path
            d="M0 9C5 7 9 8 14 7S18 6 20 6V12H0Z"
            className="fill-sea-1"
            fillOpacity={0.55}
          />
          <path
            d="M0 9C5 7 9 8 14 7S18 6 20 6"
            className="fill-none stroke-depth"
            strokeWidth={1.2}
          />
        </>
      );
    case "rain":
      return (
        <g className="fill-weather-rain">
          <rect x={1} y={7} width={5} height={5} rx={1} />
          <rect x={7.5} y={3} width={5} height={9} rx={1} />
          <rect x={14} y={5} width={5} height={7} rx={1} />
        </g>
      );
  }
}

/** The top of the Wind row's scale, in knots: a wind past it is drawn at it. */
const WIND_TOP = 36;
/** A wind's height on the Wind row, `h` tall, from the row's top. */
const windY = (kn: number, h: number) =>
  h - (Math.min(Math.max(kn, 0), WIND_TOP) / WIND_TOP) * h;

/**
 * What the Wind row's bars ease (`WindBars`), each by its hour's time: the
 * wind, the gust (null where none), how far in the stars' pink (1 where the
 * hour has stars) and how far in the models' dots are (1 where the hour is
 * the blend's); and each model's own wind, by its id and the hour's time.
 */
interface WindBarsTo {
  [key: string]: Eased;
  hours: Record<
    string,
    readonly [kn: number, gust: number | null, stars: number, dots: number]
  >;
  models: Record<string, Record<string, number>>;
}

/**
 * The Wind row, an hour a bar, as the data is hourly (a three-hour row is a
 * bar three hours wide): the wind as the bar, the gust as a fainter part of
 * it above, the bar in the stars' pink where the hour has stars. Where the
 * hour is the blend's, a dot in each model's colour stands at its own wind
 * on the bar. Drawn from the row's top, and moved there whole, so a row
 * folding above it moves it without drawing it again; when the model or the
 * hours change, every bar and dot eases from where it stood (`useEased`),
 * and an hour one model has and the other has not grows from the foot or
 * goes down to it. `hours` is every hour on the graph, with a bar or not.
 */
const WindBars = memo(function WindBars({
  hours,
  to,
  h,
  X,
  px,
}: {
  hours: readonly { time: number; step: number }[];
  to: WindBarsTo;
  /** The row's height. */
  h: number;
  X: (t: number) => number;
  px: number;
}) {
  const at = useEased(to, true);
  const gap = px >= 12 ? 2 : 1;
  const dot = px >= 14 ? 2.4 : 1.8;
  return (
    <g data-wind-bars>
      {hours.map((hour) => {
        const v = at.hours[hour.time];
        if (!v) return null;
        const [kn, gust, stars] = v;
        const x = X(hour.time) + gap / 2;
        const w = Math.max(1, hour.step * px - gap);
        const top = windY(kn, h);
        const rx = Math.min(2, w / 3);
        return (
          <g key={hour.time} data-bar-hour={hour.time}>
            {gust !== null && gust > kn && (
              <rect
                x={x}
                y={windY(gust, h)}
                width={w}
                height={h - windY(gust, h)}
                rx={rx}
                className="fill-line-strong/40"
                data-gust-bar={Math.round(gust)}
              />
            )}
            {gust !== null && gust > kn && stars > 0 && (
              <rect
                x={x}
                y={windY(gust, h)}
                width={w}
                height={h - windY(gust, h)}
                rx={rx}
                className="fill-stars-4/30"
                opacity={stars}
              />
            )}
            <rect
              x={x}
              y={top}
              width={w}
              height={h - top}
              rx={rx}
              className="fill-line-strong"
              data-wind-bar={Math.round(kn)}
              data-bar-stars={stars >= 1 || undefined}
            />
            {stars > 0 && (
              <rect
                x={x}
                y={top}
                width={w}
                height={h - top}
                rx={rx}
                className="fill-stars-4"
                opacity={stars}
              />
            )}
          </g>
        );
      })}
      {Object.entries(at.models).map(([id, points]) => (
        <g key={id} data-model-dots={id}>
          {hours.map((hour) => {
            const dots = at.hours[hour.time]?.[3];
            const kn = points[hour.time];
            return dots && kn !== undefined ? (
              <circle
                key={hour.time}
                cx={X(hour.time) + (hour.step * px) / 2}
                cy={windY(kn, h)}
                r={dot}
                fill={modelHue(id).wind}
                opacity={dots}
                className="stroke-ground"
                strokeWidth={1}
                data-model-dot={id}
              />
            ) : null;
          })}
        </g>
      ))}
    </g>
  );
});

/** What the Waves row's bars ease (`WaveBars`), by each hour's time: its whole sea, and the swell's share of it. */
type WaveBarsTo = Record<string, readonly [m: number, swell: number | null]>;

/**
 * The Waves row, an hour a bar on the wind's hours: as high as the whole sea
 * (the lead model's, or the blend's), the swell below and the wind sea above
 * it, in the shares of the sea they carry; one colour where the model does
 * not split the sea. Drawn from the row's top and moved there whole, as the
 * wind's bars are, an hour that comes or goes growing or shrinking at the
 * foot; `most` is the row's scale, eased with the others.
 */
const WaveBars = memo(function WaveBars({
  hours,
  to,
  most,
  h,
  X,
  px,
}: {
  hours: readonly { time: number; step: number }[];
  to: WaveBarsTo;
  most: number;
  h: number;
  X: (t: number) => number;
  px: number;
}) {
  const at = useEased(to, true);
  const gap = px >= 12 ? 2 : 1;
  const HY = (m: number) => h - (Math.min(m, most) / most) * (h - 4);
  return (
    <g data-wave-bars>
      {hours.map((hour) => {
        const v = at[hour.time];
        if (!v) return null;
        const [m, share] = v;
        const x = X(hour.time) + gap / 2;
        const w = Math.max(1, hour.step * px - gap);
        const top = HY(m);
        const rx = Math.min(2, w / 3);
        const split = share === null ? null : top + (h - top) * (1 - share);
        return (
          <g key={hour.time} data-bar-hour={hour.time}>
            <rect
              x={x}
              y={top}
              width={w}
              height={h - top}
              rx={rx}
              className={split === null ? "fill-depth/60" : "fill-sea-1"}
              data-wave-bar={m.toFixed(1)}
              data-wave-split={split === null ? undefined : share!.toFixed(2)}
            />
            {split !== null && (
              <rect
                x={x}
                y={split}
                width={w}
                height={h - split}
                rx={rx}
                className="fill-depth"
                data-swell-bar
              />
            )}
          </g>
        );
      })}
    </g>
  );
});

/**
 * The wind section's bands under its sky, each a row of the chart's old dock
 * carried here when the dock gave way to the chart's scrub bar, on the
 * graph's own hours, its scroll, its nights and its pointer:
 *
 * - Models: every model the rider blends (Settings), its own wind as its
 *   own line in its own colour, the global models dashed, and their blend in
 *   ink over the band from the lowest model to the highest (`windBlend`), on
 *   the tens either side of the week's model winds so the lines fill the
 *   band. The blend is said here and nowhere else: the headline wind, and
 *   the stars, stay the one model's own.
 * - Rain: each row's mm/h as a bar, on the square root the dock's rain tint
 *   reads (force5/src/rain.ts), so a wet hour of 0.2 mm shows and a downpour
 *   still fits; the figure every third hour it rains.
 * - Current: where the water runs, and how fast; with none, the dock's note.
 */
function LowerBands({
  rows,
  seen,
  apart,
  lower,
  X,
  px,
  W,
  hover,
  halo,
  models,
  blend,
  current,
  rain,
  units,
  whole,
  cut,
}: {
  rows: readonly SpotRow[];
  /** Whether a row is drawn: not with the night left out and it after dark. */
  seen: (row: Pick<SpotRow, "time">) => boolean;
  /** Whether a night left out stands between two times: a line breaks there. */
  apart: (a: number, b: number) => boolean;
  lower: Stack<WindBand>["at"];
  X: (t: number) => number;
  px: number;
  W: number;
  hover: number | null;
  /** The class that keeps a figure clear of the night's shade at its time. */
  halo: (t: number) => string;
  models: readonly ModelSeries[];
  blend: ReadonlyMap<number, WindBlendAt>;
  current: SpotCurrents;
  rain: ReadonlyMap<number, number>;
  units: Units;
  /** Whether figures `half` either side of `x` escape being cut by the window. */
  whole: (x: number, half: number) => boolean;
  /** A band's clip and fade while it is part open (`Graph`'s `part`). */
  cut: (band: WindBand) => React.SVGProps<SVGGElement>;
}) {
  const speed = useSpeed();
  const mid = (r: Pick<SpotRow, "time" | "step">) =>
    X(r.time) + (r.step * px) / 2;
  const third = (r: SpotRow) => dublinHour(r.time) % 3 === 0 && seen(r);
  const caption = "font-body text-caption";
  const hovered = hover === null ? null : rows[hover];
  // The Models row's scale, on the tens either side of the week's model
  // winds so the lines fill the band rather than a strip of a scale from
  // calm to 36 kn, and every model's line and the blend's, each by its
  // hour's time: eased as the models or the hours change (`useEased`).
  const modelsTo = useMemo(() => {
    const kns = models.flatMap((m) => m.points.filter(seen).map((p) => p.kn));
    const lo = kns.length ? Math.floor(Math.min(...kns) / 10) * 10 : 0;
    const hi = Math.max(
      lo + 10,
      kns.length ? Math.ceil(Math.max(...kns) / 10) * 10 : 20,
    );
    return {
      lo,
      hi,
      lines: Object.fromEntries(
        models.map((m) => [
          m.id,
          Object.fromEntries(
            m.points.filter(seen).map((p) => [p.time, p.kn] as const),
          ) as Record<string, number>,
        ]),
      ),
      blend: Object.fromEntries(
        [...blend].map(
          ([time, b]) => [time, [b.kn, b.low, b.high] as const] as const,
        ),
      ) as Record<string, readonly [number, number, number]>,
    };
  }, [models, blend, seen]);
  const eased = useEased(modelsTo);
  /** A line through points in runs, broken where a reading is missing. */
  const lineOf = (
    points: readonly { time: number; step: number }[],
    y: (i: number) => number,
  ) => {
    const out: (readonly [number, number])[][] = [];
    points.forEach((p, i) => {
      const before = points[i - 1];
      if (
        !before ||
        before.time + before.step * HOUR !== p.time ||
        apart(before.time, p.time)
      )
        out.push([]);
      out.at(-1)!.push([mid(p), y(i)]);
    });
    return out
      .filter((run) => run.length > 1)
      .map(smoothPath)
      .join("");
  };
  return (
    <>
      {lower.rain &&
        (() => {
          const [y, h] = lower.rain;
          const bar = h - 14;
          return (
            <g data-band="rain" {...cut("rain")}>
              <line
                x1={0}
                x2={W}
                y1={y + h}
                y2={y + h}
                className="stroke-line"
              />
              {rows.map((r, i) => {
                if (!seen(r)) return null;
                const rate = rowRain(rain, r);
                const tint = rate === null ? 0 : rainTint(rate);
                if (!tint) return null;
                const tall = Math.max(2, tint * bar);
                return (
                  <rect
                    key={i}
                    x={X(r.time) + 1}
                    y={y + h - tall}
                    width={Math.max(1, r.step * px - 2)}
                    height={tall}
                    rx={1.5}
                    className="fill-weather-rain"
                    data-rain={rate!.toFixed(2)}
                  />
                );
              })}
              {rows.filter(third).map((r, i) => {
                const rate = rowRain(rain, r);
                return rate === null ||
                  rate < DRY_MM_PER_HOUR ||
                  !whole(mid(r), 14) ? null : (
                  <text
                    key={i}
                    x={mid(r)}
                    y={y + 9}
                    textAnchor="middle"
                    className={`fill-ink-2 ${caption} ${halo(r.time)}`}
                  >
                    {rate < 0.1 ? "<0.1" : rate.toFixed(1)}
                  </text>
                );
              })}
            </g>
          );
        })()}
      {lower.blend &&
        (() => {
          const [y, h] = lower.blend;
          const { lo, hi } = eased;
          // Clamped: a model reaching an hour mid-ease lands on its final value
          // while the scale is still on its way, and must not leave the row.
          const MY = (k: number) =>
            y + h - Math.min(1, Math.max(0, (k - lo) / (hi - lo))) * h;
          // The blend's at an hour, eased: its wind, its low and its high.
          const at = (t: number) => {
            const b = blend.get(t)!;
            return eased.blend[t] ?? [b.kn, b.low, b.high];
          };
          // The blend's hours, in the rows' order, drawn where two models or
          // more feed it: with one, the blend is that model's own line.
          const blended =
            models.length > 1
              ? rows.filter((r) => seen(r) && blend.has(r.time))
              : [];
          const spread = blended.length
            ? (() => {
                const parts: string[] = [];
                let run: SpotRow[] = [];
                const flush = () => {
                  if (run.length > 1) {
                    const top = run.map(
                      (r) => [mid(r), MY(at(r.time)[2])] as const,
                    );
                    const bot = run
                      .map((r) => [mid(r), MY(at(r.time)[1])] as const)
                      .reverse();
                    parts.push(
                      `${smoothPath(top)}L${smoothPath(bot).slice(1)}Z`,
                    );
                  }
                  run = [];
                };
                blended.forEach((r, i) => {
                  const before = blended[i - 1];
                  if (
                    before &&
                    (before.time + before.step * HOUR !== r.time ||
                      apart(before.time, r.time))
                  )
                    flush();
                  run.push(r);
                });
                flush();
                return parts.join("");
              })()
            : "";
          const blendLine = lineOf(blended, (i) => MY(at(blended[i].time)[0]));
          return (
            <g
              data-band="wind-blend"
              data-scale={`${modelsTo.lo}-${modelsTo.hi}`}
              {...cut("blend")}
            >
              {/* The tens of the scale it is going to, each where the
                  scale moving under it puts it. */}
              {Array.from(
                { length: (modelsTo.hi - modelsTo.lo) / 10 + 1 },
                (_, i) => modelsTo.lo + i * 10,
              )
                // Only those inside the band as the scale moves under them.
                .filter((k) => k >= lo - 0.01 && k <= hi + 0.01)
                .map((k) => (
                  <g key={k}>
                    <line
                      x1={0}
                      x2={W}
                      y1={MY(k)}
                      y2={MY(k)}
                      className="stroke-line"
                      strokeDasharray="2 4"
                    />
                    <text
                      x={W - 6}
                      y={MY(k) - 3}
                      textAnchor="end"
                      className={`fill-ink-muted ${caption}`}
                    >
                      {speed.say(k)}
                    </text>
                  </g>
                ))}
              {spread && (
                <path d={spread} className="fill-ink" fillOpacity={0.06} />
              )}
              {models.map((m) => {
                // A model's line breaks where it has no reading, rather than
                // drawing a guess across the hole.
                const points = m.points.filter(seen);
                return (
                  <path
                    key={m.id}
                    d={lineOf(points, (i) =>
                      MY(eased.lines[m.id]?.[points[i].time] ?? points[i].kn),
                    )}
                    fill="none"
                    stroke={modelHue(m.id).wind}
                    strokeWidth={1.6}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                    strokeDasharray={DASHED.has(m.id) ? DASH : undefined}
                    data-model={m.id}
                  />
                );
              })}
              {blendLine && (
                <path
                  d={blendLine}
                  className="fill-none stroke-ink"
                  strokeWidth={2.2}
                  strokeLinejoin="round"
                  data-blend
                />
              )}
              {hovered &&
                seen(hovered) &&
                models.map((m) => {
                  const p = m.points.find((q) => q.time === hovered.time);
                  return p ? (
                    <circle
                      key={m.id}
                      cx={mid(p)}
                      cy={MY(p.kn)}
                      r={3}
                      fill={modelHue(m.id).wind}
                      className="stroke-ground"
                      strokeWidth={1.5}
                    />
                  ) : null;
                })}
              {hovered &&
                seen(hovered) &&
                models.length > 1 &&
                blend.has(hovered.time) && (
                  <circle
                    cx={mid(hovered)}
                    cy={MY(blend.get(hovered.time)!.kn)}
                    r={3.5}
                    className="fill-ink stroke-ground"
                    strokeWidth={1.5}
                  />
                )}
            </g>
          );
        })()}
      {lower.current && current.columns.length > 0 && (
        <g data-band="current" {...cut("current")}>
          {rows.map((r, i) => {
            const reading = current.columns[i];
            if (!reading || !third(r) || !whole(mid(r), 14)) return null;
            const [y] = lower.current!;
            return (
              <g key={i}>
                {reading.speed >= MIN_ARROW_MS && (
                  <g
                    transform={`translate(${mid(r)},${y + 10}) rotate(${reading.towards})`}
                  >
                    <path
                      d={ARROW}
                      className="fill-none stroke-ink-2"
                      strokeWidth={1.8}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </g>
                )}
                <text
                  x={mid(r)}
                  y={y + 34}
                  textAnchor="middle"
                  className={`fill-ink-2 ${caption} ${halo(r.time)}`}
                  data-current={currentFigure(reading.speed, units)}
                >
                  <title>
                    {`${currentText(reading.speed, units)}${reading.speed >= MIN_ARROW_MS ? ` towards ${compass(reading.towards)}` : ""}${current.model ? ` · ${current.model}` : ""}`}
                  </title>
                  {currentFigure(reading.speed, units)}
                </text>
              </g>
            );
          })}
        </g>
      )}
    </>
  );
}

/**
 * The Waves section's bands (`WAVE_BANDS`), on the wind's hours:
 *
 * - Waves: the blended height (the models' median, `waveWeek`) as an area in
 *   the sea's colour, over the band from the lowest model to the highest;
 *   where the blend is missing, the leading model's own height.
 * - Direction: where the sea runs, as the arrow points, and its height.
 * - Period: the peak period, every third hour.
 * - Models: every wave model's own line through its own steps, in its
 *   own colour, the global ones dashed; the blend's in ink where it is
 *   published.
 * - The swells and the wind sea: the lead model's own split, each its
 *   height as a low area and, every sixth hour, where it runs, how high and
 *   its period. One model's split, never averaged with another's.
 */
function WaveBands({
  rows,
  waves,
  rated,
  seen,
  apart,
  bands,
  X,
  px,
  W,
  hover,
  whole,
  halo,
  pointed,
  cut,
}: {
  rows: readonly SpotRow[];
  waves: WaveWeek;
  /** Each row's wave stars, or null where it is not rated. */
  rated: readonly (WaveRating | null)[];
  seen: (row: Pick<SpotRow, "time">) => boolean;
  apart: (a: number, b: number) => boolean;
  bands: Stack<WaveBand>["at"];
  X: (t: number) => number;
  px: number;
  W: number;
  hover: number | null;
  /** Whether figures `half` either side of `x` escape being cut by the window. */
  whole: (x: number, half: number) => boolean;
  /** The class that keeps a figure clear of the night's shade at its time. */
  halo: (t: number) => string;
  /** The row under the pointer: over a swell, the other swells fade. */
  pointed: string | null;
  /** A band's clip and fade while it is part open (`Graph`'s `part`). */
  cut: (band: WaveBand) => React.SVGProps<SVGGElement>;
}) {
  const heights = useHeights();
  const feet = heights.unit === "ft";
  const mid = (r: Pick<SpotRow, "time" | "step">) =>
    X(r.time) + (r.step * px) / 2;
  const caption = "font-body text-caption";
  const third = (r: SpotRow) => dublinHour(r.time) % 3 === 0 && seen(r);
  const sixth = (r: SpotRow) => dublinHour(r.time) % 6 === 3 && seen(r);
  const at = useMemo(
    () =>
      rows
        .map((row, i) => ({
          row,
          w: waves.rows[i],
          held: waves.rows[i]?.held ?? false,
        }))
        .filter(
          (p): p is { row: SpotRow; w: WaveRow; held: boolean } =>
            p.w !== null && p.w.heightM !== null && seen(p.row),
        ),
    [rows, waves, seen],
  );
  // What eases as the sea's model or the hours change (`useEased`): the
  // scale, every wave model's line and the blend's, the models' range and
  // each train's height, each by its hour's time.
  const easedTo = useMemo(() => {
    // Every wave model's height and the blend's on one scale, in half metres.
    const top = Math.max(
      0,
      ...at.map((p) => p.w.highM ?? p.w.heightM!),
      ...waves.lines.flatMap((l) => l.points.map((p) => p.m)),
    );
    const byTime = <T extends Eased>(pairs: (readonly [number, T])[]) =>
      Object.fromEntries(pairs) as Record<string, T>;
    return {
      most: Math.max(1.5, Math.ceil(top * 2) / 2),
      lines: Object.fromEntries(
        waves.lines.map((l) => [
          l.id,
          byTime(l.points.filter(seen).map((p) => [p.time, p.m] as const)),
        ]),
      ),
      blend: byTime(
        at.flatMap((p) =>
          p.w.blendM === null ? [] : [[p.row.time, p.w.blendM] as const],
        ),
      ),
      range: byTime(
        at.flatMap((p) =>
          p.w.lowM === null || p.w.highM === null
            ? []
            : [[p.row.time, [p.w.lowM, p.w.highM] as const] as const],
        ),
      ),
      parts: Object.fromEntries(
        PART_ROWS.map(([key]) => [
          key,
          byTime(
            rows.flatMap((row, i) => {
              const h = partOf(waves.rows[i], key)?.heightM ?? null;
              return h === null || !seen(row) ? [] : [[row.time, h] as const];
            }),
          ),
        ]),
      ),
    };
  }, [at, rows, waves, seen]);
  const eased = useEased(easedTo);
  const most = eased.most;
  // The sea's bars, each its hour's whole height, the swell under the wind
  // sea; on every hour of the graph, so one going has its place to go from.
  const seaHours = useMemo(
    () => rows.filter(seen).map((row) => ({ time: row.time, step: row.step })),
    [rows, seen],
  );
  const seaTo = useMemo(
    () =>
      Object.fromEntries(
        at.map((p) => [p.row.time, [p.w.heightM!, swellShare(p.w)] as const]),
      ) as WaveBarsTo,
    [at],
  );
  // The scale's lines, each a height in metres: on the half metre, or on
  // whole feet in steps that leave a few lines at any height of sea.
  // The lines of the scale it is going to, each where the scale moving under
  // it puts it.
  const goal = easedTo.most;
  const feetTop = goal * FEET_PER_METRE;
  const feetStep =
    feetTop <= 6 ? 2 : feetTop <= 12 ? 4 : feetTop <= 24 ? 6 : 10;
  const ticks = feet
    ? Array.from(
        { length: Math.floor(feetTop / feetStep) },
        (_, i) => ((i + 1) * feetStep) / FEET_PER_METRE,
      )
    : Array.from(
        { length: Math.floor(goal / (goal > 3 ? 1 : 0.5)) },
        (_, i) => (i + 1) * (goal > 3 ? 1 : 0.5),
      );
  /**
   * Runs of the hours drawn, broken at a gap or a night left out. A `held`
   * hour keeps its run whole, between two of a coarse run's steps, and is not
   * drawn itself: the line goes through the steps.
   */
  const runsOf = <
    T extends { row: Pick<SpotRow, "time" | "step">; held: boolean },
  >(
    items: readonly T[],
  ): T[][] => {
    const out: T[][] = [];
    items.forEach((item, i) => {
      const before = items[i - 1];
      if (
        !before ||
        before.row.time + before.row.step * HOUR < item.row.time ||
        apart(before.row.time, item.row.time)
      )
        out.push([]);
      out.at(-1)!.push(item);
    });
    return out
      .map((run) => run.filter((item) => !item.held))
      .filter((run) => run.length > 1);
  };
  const band = (
    items: readonly { row: SpotRow; w: WaveRow; held: boolean }[],
    y: (m: number) => number,
  ) =>
    runsOf(items.filter((p) => p.w.lowM !== null && p.w.highM !== null))
      .map((run) => {
        const range = (p: (typeof run)[number]) =>
          eased.range[p.row.time] ?? [p.w.lowM!, p.w.highM!];
        const hi = run.map((p) => [mid(p.row), y(range(p)[1])] as const);
        const lo = run
          .map((p) => [mid(p.row), y(range(p)[0])] as const)
          .reverse();
        return `${smoothPath(hi)}L${smoothPath(lo).slice(1)}Z`;
      })
      .join("");
  const hovered = hover === null ? null : rows[hover];
  const hoveredWave = hover === null ? null : waves.rows[hover];
  const scale = (y: number, h: number, ticks: readonly number[]) =>
    ticks
      .filter((m) => m <= most)
      .map((m) => {
        const yy = y + h - (m / most) * (h - 4);
        return (
          <g key={m}>
            <line
              x1={0}
              x2={W}
              y1={yy}
              y2={yy}
              className="stroke-line"
              strokeDasharray="2 4"
            />
            <text
              x={W - 6}
              y={yy - 3}
              textAnchor="end"
              className={`fill-ink-muted ${caption}`}
            >
              {feet ? `${Math.round(m * FEET_PER_METRE)} ft` : `${m} m`}
            </text>
          </g>
        );
      });
  return (
    <>
      {bands.waves &&
        (() => {
          const [y, h] = bands.waves;
          return (
            <g data-band="waves">
              {scale(y, h, ticks)}
              {/* In the band's own place, so a row folding above moves it
                  without drawing it again. */}
              <g transform={`translate(0 ${y})`}>
                <WaveBars
                  hours={seaHours}
                  to={seaTo}
                  most={most}
                  h={h}
                  X={X}
                  px={px}
                />
              </g>
            </g>
          );
        })()}
      {bands.wdir &&
        (() => {
          const [y] = bands.wdir;
          return (
            <g data-band="wave-direction" {...cut("wdir")}>
              {at
                .filter((p) => third(p.row) && !p.held && whole(mid(p.row), 14))
                .map(({ row, w }, i) => (
                  <g key={i}>
                    {w.from !== null && (
                      <g
                        transform={`translate(${mid(row)},${y + 9}) rotate(${w.from + 180})`}
                      >
                        <path
                          d={ARROW}
                          className="fill-none stroke-depth"
                          strokeWidth={1.8}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </g>
                    )}
                    <text
                      x={mid(row)}
                      y={y + 34}
                      textAnchor="middle"
                      className={`fill-ink font-body text-body font-semibold tabular-nums ${halo(row.time)}`}
                      data-wave-height={w.heightM!.toFixed(1)}
                    >
                      {heights.figure(w.heightM!)}
                    </text>
                  </g>
                ))}
            </g>
          );
        })()}
      {bands.wstars &&
        (() => {
          const [y] = bands.wstars;
          // Only where there are stars, as the wind's pips.
          return (
            <g data-band="wstars" {...cut("wstars")}>
              {rows.map((r, i) => {
                const n = rated[i]?.stars ?? 0;
                return n && seen(r) ? (
                  <Pips
                    key={i}
                    x={X(r.time) + 2}
                    y={y}
                    width={r.step * px - 4}
                    n={n}
                    lit="fill-wave-stars-4"
                    data-wave-stars={n}
                  />
                ) : null;
              })}
            </g>
          );
        })()}
      {bands.period &&
        (() => {
          const [y, h] = bands.period;
          return (
            <g data-band="period" {...cut("period")}>
              {at
                .filter(
                  (p) =>
                    third(p.row) &&
                    !p.held &&
                    p.w.periodS !== null &&
                    whole(mid(p.row), 14),
                )
                .map(({ row, w }, i) => (
                  <text
                    key={i}
                    x={mid(row)}
                    y={y + h / 2 + 4}
                    textAnchor="middle"
                    className={`fill-ink-2 ${caption} ${halo(row.time)}`}
                    data-wave-period={Math.round(w.periodS!)}
                  >
                    {Math.round(w.periodS!)}s
                  </text>
                ))}
            </g>
          );
        })()}
      {bands.wblend &&
        (() => {
          const [y, h] = bands.wblend;
          const BY = (m: number) =>
            y + h - (Math.min(m, most) / most) * (h - 4);
          const blended = at
            .filter((p) => p.w.blendM !== null)
            .map((p) => ({ ...p, held: p.w.blendHeld }));
          return (
            <g data-band="wave-blend" {...cut("wblend")}>
              {scale(
                y,
                h,
                ticks.filter((m) => m < goal),
              )}
              <path
                d={band(at, BY)}
                className="fill-ink"
                fillOpacity={0.06}
                data-wave-spread
              />
              {waves.lines.map((l) => {
                const points = l.points.filter(seen);
                // Through its own steps alone: a three-hourly model's line
                // goes from step to step, and breaks across a night left out.
                const lines: (readonly [number, number])[][] = [];
                points.forEach((p, i) => {
                  const before = points[i - 1];
                  if (
                    !before ||
                    p.time - before.time > 6 * HOUR ||
                    apart(before.time, p.time)
                  )
                    lines.push([]);
                  lines
                    .at(-1)!
                    .push([mid(p), BY(eased.lines[l.id]?.[p.time] ?? p.m)]);
                });
                return (
                  <path
                    key={l.id}
                    d={lines
                      .filter((run) => run.length > 1)
                      .map(smoothPath)
                      .join("")}
                    className={`fill-none ${waveHue(l.id).stroke}`}
                    strokeWidth={1.6}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeDasharray={DASHED.has(l.id) ? DASH : undefined}
                    data-model={l.id}
                  />
                );
              })}
              {blended.length > 1 && (
                <path
                  d={runsOf(blended)
                    .map((run) =>
                      smoothPath(
                        run.map(
                          (p) =>
                            [
                              mid(p.row),
                              BY(eased.blend[p.row.time] ?? p.w.blendM!),
                            ] as const,
                        ),
                      ),
                    )
                    .join("")}
                  className="fill-none stroke-ink"
                  strokeWidth={2.2}
                  strokeLinejoin="round"
                  data-blend
                />
              )}
              {hovered &&
                seen(hovered) &&
                waves.lines.map((l) => {
                  const own = hoveredWave?.models[l.id];
                  return own ? (
                    <circle
                      key={l.id}
                      cx={mid(hovered)}
                      cy={BY(own.height_m)}
                      r={3}
                      className={`${waveHue(l.id).fill} stroke-ground`}
                      strokeWidth={1.5}
                    />
                  ) : null;
                })}
              {hovered && seen(hovered) && hoveredWave?.blendM != null && (
                <circle
                  cx={mid(hovered)}
                  cy={BY(hoveredWave.blendM)}
                  r={3.5}
                  className="fill-ink stroke-ground"
                  strokeWidth={1.5}
                />
              )}
            </g>
          );
        })()}
      {PART_ROWS.map(([key]) => {
        const at2 = bands[key];
        if (!at2) return null;
        const [y, h] = at2;
        const PY = (m: number) => y + h - (Math.min(m, most) / most) * (h - 18);
        const parts = rows
          .map((row, i) => ({
            row,
            part: partOf(waves.rows[i], key),
            held: waves.rows[i]?.held ?? false,
          }))
          .filter(
            (p): p is { row: SpotRow; part: WavePartHour; held: boolean } =>
              p.part !== null && seen(p.row),
          );
        const lines = runsOf(parts).map((run) =>
          run.map(
            (p) =>
              [
                mid(p.row),
                PY(eased.parts[key]?.[p.row.time] ?? p.part.heightM!),
              ] as const,
          ),
        );
        return (
          <g key={key} {...cut(key)}>
            <g
              data-band={key}
              opacity={
                pointed && pointed in WAVE_PART && pointed !== key
                  ? 0.4
                  : undefined
              }
            >
              {lines.map((pts, i) => (
                <path
                  key={i}
                  d={`${smoothPath(pts)}L${pts.at(-1)![0]},${y + h}L${pts[0][0]},${y + h}Z`}
                  className="fill-sea-1"
                  fillOpacity={0.55}
                />
              ))}
              <path
                d={lines.map(smoothPath).join("")}
                className="fill-none stroke-depth"
                strokeWidth={1.2}
              />
              {parts
                .filter(
                  (p) => sixth(p.row) && !p.held && whole(mid(p.row) + 10, 28),
                )
                .map(({ row, part }, i) => (
                  <g key={i}>
                    {part.from !== null && (
                      <g
                        transform={`translate(${mid(row) - 17},${y + 8}) rotate(${part.from + 180}) scale(0.85)`}
                      >
                        <path
                          d={ARROW}
                          className="fill-none stroke-depth"
                          strokeWidth={1.8}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </g>
                    )}
                    <text
                      x={mid(row) - 6}
                      y={y + 12}
                      className={`fill-ink-2 ${caption} ${halo(row.time)}`}
                      data-part={key}
                    >
                      <tspan className="fill-ink font-semibold">
                        {heights.figure(part.heightM!)}
                      </tspan>
                      {part.periodS !== null && ` ${Math.round(part.periodS)}s`}
                    </text>
                  </g>
                ))}
            </g>
          </g>
        );
      })}
    </>
  );
}

function HourTable({
  forecast,
  rows,
  date,
  now,
  turns,
  depthAt,
  rider,
  rated,
  rain,
  facing,
  switcher,
  aside = null,
  modelTabs = null,
}: {
  forecast: SpotForecast;
  rows: SpotRow[];
  date: string;
  now: number;
  turns: ReturnType<typeof tideTurns>;
  depthAt: (t: number) => number | null;
  rider: Rider;
  /** False at a point on the open water: no stars, no wing, no launch. */
  rated: boolean;
  rain: ReadonlyMap<number, number>;
  /** The beach's seaward bearing, for the wave's face, or null. */
  facing: number | null;
  /** The Graph | Table switch, at the Wind heading's right, as over the graphs. */
  switcher: React.ReactNode;
  /** In the Wind heading, before the switch: a phone's Model and rows button. */
  aside?: React.ReactNode;
  /**
   * The model tabs, on a desktop, under the heading: the model moves the
   * table's wind and stars. The rows' switches are the graphs'; the table
   * always gives every column.
   */
  modelTabs?: React.ReactNode;
}) {
  const speed = useSpeed();
  const heights = useHeights();
  const s = styles();
  const light = rows.filter((r) => r.hour.daylight);
  return (
    <section aria-labelledby="week-wind" data-week-section="table">
      <WeekHead id="week-wind" title="Wind">
        {aside}
        {switcher}
      </WeekHead>
      {modelTabs && <div className={s.tabsRow()}>{modelTabs}</div>}
      <div className={s.scroller()}>
        <div className={s.scrolled()}>
          <table className={s.table()} data-hour-table>
            <thead>
              <tr>
                <th className={s.th({ className: s.hour() })}>
                  {date ? dayNames(date, now).long : ""}
                </th>
                {/* Each column under the glyph its row has on the graph,
                    with the unit of its figures; the glyph says its name to
                    a screen reader and on a hover. The face, the gusts and
                    the air have no row of their own, so keep their words. */}
                {rated && (
                  <th className={s.th()}>
                    <ReadingGlyph of="stars" name="Stars" />
                  </th>
                )}
                <th className={s.th()}>
                  <span className={s.thGlyph()}>
                    <ReadingGlyph of="wind" name="Wind" /> {speed.unit}
                  </span>
                </th>
                <th className={s.th({ className: s.narrow() })}>Gusts</th>
                <th className={s.th()}>
                  <ReadingGlyph of="direction" name="Direction" />
                </th>
                {/* A point reads one model an hour: no range to give. */}
                {rated && (
                  <th className={s.th({ className: s.narrow() })}>
                    <span className={s.thGlyph()}>
                      <ReadingGlyph of="models" name="Models" /> {speed.unit}
                    </span>
                  </th>
                )}
                <th className={s.th()}>Face {heights.unit}</th>
                <th className={s.th()}>
                  <span className={s.thGlyph()}>
                    <ReadingGlyph of="waves" name="Waves" /> {heights.unit}
                  </span>
                </th>
                <th className={s.th({ className: s.narrow() })}>
                  <ReadingGlyph of="period" name="Period" />
                </th>
                {turns.length > 0 && (
                  <th className={s.th()}>
                    <ReadingGlyph of="tide" name="Tide" />
                  </th>
                )}
                <th className={s.th({ className: s.narrow() })}>Air</th>
                <th className={s.th({ className: s.narrow() })}>
                  <span className={s.thGlyph()}>
                    <ReadingGlyph of="rain" name="Rain" /> mm/h
                  </span>
                </th>
              </tr>
            </thead>
            <tbody>
              {light.map((r) => {
                const w = r.hour.wind;
                const d = depthAt(r.time);
                const g = w ? gustReading(w.wind_kn, w.gust_kn, rider) : null;
                const wet = rowRain(rain, r);
                return (
                  <tr
                    key={r.time}
                    data-hour={new Date(r.time).toISOString()}
                    className={
                      !rated || r.rating?.stars ? undefined : "text-ink-muted"
                    }
                  >
                    <td className={s.td({ className: s.hour() })}>
                      {clock(r.time)}
                    </td>
                    {rated && (
                      <StarsCell
                        row={r}
                        forecast={forecast}
                        wing={
                          r.rating?.stars
                            ? `${r.rating.wing.own ?? r.rating.wing.recommended} m²`
                            : null
                        }
                      />
                    )}
                    <td className={s.td()}>
                      <b className="font-semibold text-ink">
                        {w ? speed.say(w.wind_kn) : "–"}
                      </b>
                      {w && speed.gust(w.wind_kn, w.gust_kn) !== null && (
                        <span className="text-gust-ink">
                          {" "}
                          {speed.say(speed.gust(w.wind_kn, w.gust_kn)!)}
                        </span>
                      )}
                    </td>
                    <td
                      className={s.td({
                        className: `${s.narrow()} ${
                          rated && g && g.kind !== "fine" ? "text-gust-ink" : ""
                        }`,
                      })}
                      data-gust-cell={g?.kind}
                    >
                      {g ? g.text : "–"}
                    </td>
                    <td
                      className={s.td({
                        className: isOff(r.shore) ? s.off() : undefined,
                      })}
                    >
                      {w ? compass(w.direction_deg) : "–"}
                      {shoreWord(r.shore) && ` · ${shoreWord(r.shore)}`}
                    </td>
                    {rated && (
                      <td className={s.td({ className: s.narrow() })}>
                        {w
                          ? `${speed.say(w.min_kn)}–${speed.say(w.max_kn)}`
                          : "–"}
                      </td>
                    )}
                    <td className={s.td()} data-face-cell>
                      {r.hour.waves?.height_m == null
                        ? "–"
                        : heights.faceFigure(
                            seaFace(
                              {
                                height: r.hour.waves.height_m,
                                period: r.hour.waves.period_s,
                                direction: r.hour.waves.direction_deg,
                              },
                              facing,
                            ),
                          )}
                    </td>
                    <td className={s.td()}>
                      {r.hour.waves?.height_m == null
                        ? "–"
                        : heights.figure(r.hour.waves.height_m)}
                    </td>
                    <td className={s.td({ className: s.narrow() })}>
                      {r.hour.waves?.period_s == null
                        ? "–"
                        : `${r.hour.waves.period_s} s`}
                    </td>
                    {turns.length > 0 && (
                      <td className={s.td()} data-tide-cell>
                        {tideHeightAt(turns, r.time)?.toFixed(1) ?? "–"} m
                        {d !== null && (
                          <span className="text-ink-2">
                            {" "}
                            · launch {d.toFixed(1)} m
                          </span>
                        )}
                      </td>
                    )}
                    <td className={s.td({ className: s.narrow() })}>
                      {r.hour.weather?.air_c == null
                        ? "–"
                        : `${Math.round(r.hour.weather.air_c)}°`}
                    </td>
                    <td
                      className={s.td({ className: s.narrow() })}
                      data-rain-cell
                    >
                      {wet === null
                        ? "–"
                        : wet < DRY_MM_PER_HOUR
                          ? "0"
                          : wet < 0.1
                            ? "<0.1"
                            : wet.toFixed(1)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}

/**
 * An hour's stars in the table: an orange or red Met Éireann warning, or a
 * notice against bathing, stands where the stars were, as its square and one
 * word ("Orange warning", "Water"); a yellow warning or any other notice
 * rides beside them, the square alone. A press says why, in words
 * (ui/RatingTip.tsx).
 */
function StarsCell({
  row,
  forecast,
  wing,
}: {
  row: SpotRow;
  forecast: SpotForecast;
  /**
   * The wing the hour would take ("5 m²"), said only where it has stars:
   * in an hour too light to ride it is the largest size every time.
   */
  wing: string | null;
}) {
  const warned = (row.warning?.ids ?? [])
    .map((id) => forecast.warnings.items.find((item) => item.id === id))
    .filter((item) => item !== undefined)
    .map(warningName)
    .join("; ");
  const watered =
    (row.water?.ids ?? [])
      .map((id) => forecast.water_quality.items.find((item) => item.id === id))
      .filter((item) => item !== undefined)
      .map(noticeWords)
      .join("; ") || "Bathing water notice";
  const taken = standIn(row);
  const beside = besideMark(row);
  const warningWords = row.warning
    ? warned || `${LEVEL_LABEL[row.warning.level]} warning`
    : "";
  const label = `${clock(row.time)}: ${
    taken?.level === "water"
      ? `no stars: ${watered}`
      : taken
        ? `no stars: ${warningWords}`
        : row.rating
          ? starsText(row.rating)
          : row.hour.daylight
            ? "no wind reading"
            : "dark, not rated"
  }${row.warning && !row.warning.replaces_rating ? `; ${warningWords}` : ""}${row.water && taken?.level !== "water" ? `; ${watered}` : ""}`;
  return (
    <td
      className={styles().td()}
      data-stars={row.rating ? row.rating.stars : undefined}
      data-hour-warning={row.warning?.level}
      data-hour-water={
        row.water
          ? row.water.replaces_rating
            ? "replaces"
            : "beside"
          : undefined
      }
    >
      <span className="inline-flex items-center">
        <RatingTip
          label={label}
          detail={
            <div className="grid gap-1.5" data-hour-tip>
              {row.warning && (
                <p className="m-0 flex items-center gap-1.5" data-tip-warning>
                  <NoticeMark level={row.warning.level} />
                  <span>
                    {warningWords}
                    {row.warning.replaces_rating
                      ? ": no stars while it is in force."
                      : ": the stars stand beside it."}
                  </span>
                </p>
              )}
              {row.water && (
                <p className="m-0 flex items-center gap-1.5" data-tip-water>
                  <NoticeMark
                    level={row.water.replaces_rating ? "water" : "water-advice"}
                  />
                  <span>
                    {watered}
                    {row.water.replaces_rating
                      ? ": no stars while it stands."
                      : ": the stars stand beside it."}
                  </span>
                </p>
              )}
              <p className="m-0 font-semibold">
                {taken?.level === "water"
                  ? "Bathing water notice."
                  : taken
                    ? "Met Éireann warning."
                    : row.rating
                      ? starsText(row.rating)
                      : row.hour.daylight
                        ? "No wind reading."
                        : "Dark, not rated."}
              </p>
              {!!row.rating?.reasons.length && (
                <ul className="m-0 pl-4">
                  {row.rating.reasons.map((reason) => (
                    <li key={reason}>{reason}</li>
                  ))}
                </ul>
              )}
            </div>
          }
        >
          {taken ? (
            <NoticeMark level={taken.level}>{taken.word}</NoticeMark>
          ) : (
            <span className="inline-flex items-center gap-1.5">
              {row.rating ? <Stars n={row.rating.stars} size={12} /> : "–"}
              {beside && <NoticeMark level={beside} />}
            </span>
          )}
        </RatingTip>
        {wing && !taken && (
          <span className={styles().wing()} data-hour-wing>
            {wing}
          </span>
        )}
      </span>
    </td>
  );
}
