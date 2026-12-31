/**
 * A place on the spot finder: its picture from above, small and square, with
 * the ride rose on it and no words over it, so the place can be seen; beside
 * it the name, the county and how far it is, its best stars on the day shown
 * and the hours that have them, with the heart a rider keeps it by. Under them
 * the day's light as a graph, an hour a column: the wind in its own colour
 * with the gusts behind it, and the hour's stars (`WindGraph`); and a line of
 * words for the waves, the tide's next turn and the weather at the hour shown.
 *
 * Pressing the card, its picture too, opens the place's own page (the
 * owner's ruling of 2026-11-02: the chart is a button away in the top bar);
 * only the heart and the graph, which picks an hour, do anything else.
 *
 * The picture is the spot page's own, cut from the chart's satellite
 * composites (shared/web/satellite.ts), loaded lazily as the card scrolls in,
 * with a small camera in its corner where the spot's page has a webcam;
 * the rose is the loupe's (force5/src/focus.ts), at the loupe's distance,
 * for the hour picked on the day's row, or the hour the day stands at.
 *
 * The same card stands over a phone's map for the spot tapped there
 * (src/SpotPeek.tsx).
 */
import { useId, type KeyboardEvent } from "react";
import { Heart } from "lucide-react";
import { speedShort, unitLabel } from "../../force5/src/units";
import {
  measuredAt,
  pairedName,
  type Paired,
  type WindReading,
} from "../../force5/src/windObs";
import { windCss } from "../../force5/src/windCss";
import { faceFigure, seaFace } from "../../force5/src/waveFace";
import { ChartGlyph } from "../../shared/web/ChartGlyph";
import { skyGlyph, webcamWater } from "../../shared/web/glyphSet";
import { ReadingGlyph } from "../../shared/web/readingGlyphs";
import { spotHref } from "../../force5/src/siteNav";
import { openPage } from "../../shared/web/openPage";
import type { Rider } from "../../force5/src/stars";
import type { Units, WaveUnits } from "../../force5/src/units";
import { compass, type Spot } from "../../force5/src/weather";
import { Button } from "../../ui/Button";
import { Pressable } from "../../ui/Pressable";
import { Skeleton } from "../../ui/Skeleton";
import { StarGlyphs } from "../../ui/StarGlyphs";
import { tv } from "../../ui/tv";
import { SpotPicture } from "../../shared/web/SpotPicture";
import { hasWebcam } from "../../shared/web/webcamSpots";
import type { PlaceHour } from "../ratings";
import { areaPath } from "../chart";
import { clock, type StripColumn } from "../strip";
import {
  dayBlocks,
  goodHours,
  namedBlocks,
  starsAt,
  type Best,
  type DayRow,
} from "./finder";
import type { Readings } from "./useReadings";
import { countyName } from "../../site/shared/county";

export const cardStyles = tv({
  slots: {
    // On a quiet card: the picture small and square, so the 10 m satellite
    // stays sharp, beside the name and the day's best; the graph under both.
    card: [
      "group/card relative grid min-w-0 cursor-pointer grid-cols-card gap-x-3.5 gap-y-3 rounded-surface bg-sunken p-3.5",
      "transition duration-fast motion-reduce:transition-none hover:inset-ring-1 hover:inset-ring-line-strong",
    ],
    pictureBox: "relative block w-full self-start",
    picture: "aspect-square rounded-control",
    // In the picture's corner, clear of the rose's ring.
    webcam:
      "absolute right-0.5 bottom-0.5 grid size-5 place-items-center rounded-full bg-photo-pill/80 text-photo-line",
    head: "flex min-w-0 items-start gap-2",
    names: "flex min-w-0 flex-1 flex-col gap-0.5",
    name: "m-0 min-w-0 font-body text-lead leading-tight font-semibold wrap-break-word text-ink",
    nameLink:
      "rounded-control text-ink no-underline not-disabled:hover:text-chart-magenta",
    meta: "font-body text-body text-ink-muted",
    km: "whitespace-nowrap tabular-nums",
    // The day's best stars, and the hours that have them.
    best: "flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 font-body text-body text-ink-muted",
    bestHours: "font-semibold whitespace-nowrap text-ink tabular-nums",
    // The wind measured now at the nearest station: the figures, and where.
    measured: "font-body text-label text-ink-2",
    measuredFigure: "font-semibold text-ink tabular-nums",
    star: "-mt-1.5 -mr-1.5",
    // The day's graph, and over it a column an hour with its figures, its
    // stars and its name.
    wind: "relative col-span-2 grid auto-cols-fr grid-flow-col",
    curves:
      "pointer-events-none absolute inset-x-0 top-0 h-24 w-full overflow-hidden rounded-b-mark",
    gusts: "opacity-25",
    block:
      "group/block relative flex min-w-0 cursor-pointer flex-col items-stretch gap-1 text-center font-body",
    // As tall as the graph (`GRAPH`). A figure may be wider than its column on
    // a long day, where the ones beside it are left out.
    plot: "relative block h-24",
    // The hour shown: a line down the graph, broken by its two figures.
    line: "absolute inset-y-0 left-1/2 w-0.5 -translate-x-1/2 bg-ink",
    figure:
      "absolute left-1/2 -translate-x-1/2 rounded-mark leading-none whitespace-nowrap tabular-nums",
    speed: "px-0.5 py-px text-prose leading-none font-semibold text-wind-ink",
    speedDeep: "text-wind-ink-deep",
    gust: "px-0.5 py-px text-label leading-none text-ink-2",
    gustOn: "bg-sunken font-semibold text-ink",
    none: "bottom-1 text-label text-ink-muted",
    stars:
      "mx-px h-1 group-first/block:rounded-l-full group-last/block:rounded-r-full",
    hour: "flex h-4 items-center justify-center text-label whitespace-nowrap text-ink-muted tabular-nums",
    hourOn: "font-semibold text-ink",
    // The waves, the tide and the weather, each its glyph and a figure.
    readings:
      "col-span-2 m-0 flex min-h-5 flex-wrap items-center gap-x-4 gap-y-1 font-body text-body text-ink-2 tabular-nums",
    reading: "inline-flex items-center gap-1.5 whitespace-nowrap",
    glyph: "shrink-0 text-ink-muted",
    // A card while the places are read: the shapes of its parts, each the
    // size the card's own will be, so nothing moves when it lands.
    ghostPicture: "aspect-square min-h-0 w-full",
    ghostName: "h-4 w-40 max-w-full",
    ghostWords: "m-0 font-body text-prose text-ink-muted",
    ghostMeta: "w-24",
    ghostStar: "size-control-sm shrink-0 pointer-coarse:size-touch",
    ghostWind: "col-span-2 mb-7 h-24 min-h-0 w-full rounded-control",
    ghostLine: "my-1 w-48 max-w-full",
  },
});

/** The heart a rider saves a place with, as the market saves a listing. */
export function SaveToggle({
  spot,
  on,
  onToggle,
  className,
}: {
  spot: Spot;
  on: boolean;
  onToggle: () => void;
  className?: string;
}) {
  return (
    <Button
      variant="quiet"
      size="sm"
      icon
      pressed={on ? "worded" : false}
      className={className}
      aria-label={`Save ${spot.name}`}
      title={on ? "Saved" : "Save"}
      onClick={(event) => {
        event.stopPropagation();
        onToggle();
      }}
    >
      <Heart
        size={16}
        strokeWidth={1.5}
        fill={on ? "currentColor" : "none"}
        aria-hidden="true"
      />
    </Button>
  );
}

export interface SpotCardProps {
  spot: Spot;
  km: number | null;
  row: readonly PlaceHour[] | undefined;
  strip: readonly StripColumn[];
  /** The day drawn hour by hour: today, or the one stepped to. */
  day: DayRow | null;
  /** Whether the day is today. */
  isToday: boolean;
  readings: Readings;
  /** The hour picked on the day's row, or null for the hour it stands at. */
  picked: number | null;
  /** The hour ringed on the day's row: the one picked, or the one it stands at. */
  shown: number;
  /** The strip's column the picture's rose is for, or null with none. */
  roseAt: number | null;
  now: number;
  rider: Rider;
  units: Units;
  waveUnits: WaveUnits;
  starred: boolean;
  onToggleStar: () => void;
  onPick: (time: number) => void;
  /** On the list, its best on the day shown, which put it where it is. */
  best?: Best;
  /**
   * On today, its nearest weather station or buoy and the wind it measured
   * last, while fresh (force5/src/windObs.ts); else null.
   */
  measured?: { paired: Paired; reading: WindReading } | null;
}

/** A card on the list. */
export function SpotCard(props: SpotCardProps) {
  const {
    spot,
    km,
    row,
    day,
    isToday,
    picked,
    shown,
    roseAt,
    rider,
    units,
    waveUnits,
    starred,
    onToggleStar,
    onPick,
    best,
    measured = null,
  } = props;
  const s = cardStyles();
  const href = spotHref(spot.id);
  const good = day && row ? goodHours(day, row, props.now) : null;
  const far = km === null ? null : km < 0.5 ? "<1 km" : `${Math.round(km)} km`;
  return (
    <article
      className={s.card()}
      data-spot-card={spot.id}
      data-best={best?.stars}
      data-best-day={best?.day ?? undefined}
      data-picked-hour={picked === null ? undefined : clock(shown)}
      data-rose-hour={picked === null && isToday ? undefined : clock(shown)}
      aria-label={spot.name}
      onClick={(event) => {
        if ((event.target as Element).closest("button, a, [data-bar]")) return;
        openPage(href);
      }}
    >
      <div className={s.pictureBox()} data-card-picture>
        <SpotPicture
          spot={spot}
          hour={roseAt === null ? null : (row?.[roseAt] ?? null)}
          rider={rider}
          units={units}
          className={s.picture()}
        />
        {hasWebcam(spot.id) && (
          <span className={s.webcam()} data-card-webcam>
            <ChartGlyph
              glyph={webcamWater}
              size={14}
              strokeWidth={1.8}
              title="Webcam"
            />
          </span>
        )}
      </div>
      <div className={s.head()}>
        <div className={s.names()}>
          <h3 className={s.name()}>
            <a className={s.nameLink()} href={href}>
              {spot.name}
            </a>
          </h3>
          {(spot.county || far) && (
            <span className={s.meta()}>
              {spot.county && countyName(spot.county)}
              {spot.county && far && " · "}
              {far && (
                <span className={s.km()} data-km>
                  {far}
                </span>
              )}
            </span>
          )}
          {day && row && (
            <span className={s.best()} data-card-best>
              {good ? (
                <>
                  <StarGlyphs stars={good.stars} size={14} rest="faint" />
                  <span className={s.bestHours()}>
                    {clock(good.from)}–{clock(good.to)}
                  </span>
                </>
              ) : (
                `No stars ${isToday ? "today" : "this day"}`
              )}
            </span>
          )}
          {measured && (
            <span
              className={s.measured()}
              data-card-measured={measured.paired.station.id}
              title={`Measured at ${pairedName(measured.paired)}, ${measuredAt(measured.reading.time)}`}
            >
              Now{" "}
              <b className={s.measuredFigure()}>
                {speedShort(measured.reading.windKn, units)}
                {measured.reading.gustKn !== null &&
                  ` g${speedShort(measured.reading.gustKn, units)}`}
              </b>
              {units === "bft" ? "" : ` ${unitLabel(units)}`}
              <span className="sr-only"> measured at</span>
              <span aria-hidden="true"> · </span>
              {pairedName(measured.paired)}
            </span>
          )}
        </div>
        <SaveToggle
          spot={spot}
          on={starred}
          onToggle={onToggleStar}
          className={s.star()}
        />
      </div>
      {day && (
        <>
          <WindGraph
            day={day}
            row={row}
            shown={shown}
            units={units}
            onPick={onPick}
          />
          <ReadingLine
            readings={props.readings}
            at={roseAt}
            time={shown}
            dark={roseAt !== null && row?.[roseAt]?.daylight === false}
            facing={spot.facing ?? null}
            waveUnits={waveUnits}
          />
        </>
      )}
    </article>
  );
}

/** From this wind on, the ramp is deep enough for light figures. */
const DEEP_KN = 43;

/** An hour's stars as the strip under its wind, by how many. */
const STARS_BG = [
  "bg-line",
  "bg-stars-1",
  "bg-stars-2",
  "bg-stars-3",
  "bg-stars-4",
  "bg-stars-5",
] as const;

/**
 * The graph's shape, in pixels: how tall it is (`h-24`), the room over the
 * strongest gust for its figure, and the foot under no wind at all, which
 * keeps the lightest wind's figure inside its colour.
 */
const GRAPH = { height: 96, head: 16, foot: 22 };
/** The least wind the graph's top stands for, so a light day looks light. */
const LEAST_TOP_KN = 24;
/** The drawing's own width for an hour: it is stretched to the card. */
const COLUMN = 40;

/**
 * The day's light as a graph, a column for every hour of it: the wind as an
 * area in its own colours, the gusts as a fainter one behind it, a figure for
 * each, the hour's stars as a strip in theirs, and the hour. A long day has
 * its figures at every second hour (finder.ts `namedBlocks`). The hour shown
 * has a line down it; there is none for an hour off either end (today after
 * dark, or before first light). A press on a column picks its hour on every
 * card; the arrow keys go from one to the next.
 */
function WindGraph({
  day,
  row,
  shown,
  units,
  onPick,
}: {
  day: DayRow;
  row: readonly PlaceHour[] | undefined;
  shown: number;
  units: Units;
  onPick: (time: number) => void;
}) {
  const s = cardStyles();
  const fill = useId();
  const blocks = dayBlocks(day.hours);
  if (!blocks.length) return null;
  const on = blocks.findIndex((b) => b.from <= shown && shown < b.to);
  const named = namedBlocks(blocks.length, on);
  const hours = blocks.map(({ hour }) => {
    const at = (hour.at === null ? null : row?.[hour.at]) ?? null;
    const kn = at?.windKn ?? null;
    return {
      time: hour.time,
      kn,
      gust: kn === null ? null : (at?.gustKn ?? null),
      from: kn === null ? null : (at?.from ?? null),
      stars: Math.min(5, starsAt(at) ?? 0),
    };
  });
  const top = Math.max(
    LEAST_TOP_KN,
    ...hours.map((h) => Math.max(h.kn ?? 0, h.gust ?? 0)),
  );
  const { height, head, foot } = GRAPH;
  const y = (kn: number) => height - foot - (kn / top) * (height - head - foot);
  // Each hour's reading at the middle of its column, the first and the last
  // carried on to the graph's edges.
  const width = hours.length * COLUMN;
  const xs = [0, ...hours.map((_, i) => (i + 0.5) * COLUMN), width];
  const area = (values: (number | null)[]) =>
    areaPath(xs, [values[0], ...values, values[values.length - 1]], y, height);
  const say = (kn: number) =>
    `${speedShort(kn, units)}${units === "bft" ? "" : ` ${unitLabel(units)}`}`;
  const step = (event: KeyboardEvent<HTMLElement>, i: number) => {
    const by =
      event.key === "ArrowLeft" ? -1 : event.key === "ArrowRight" ? 1 : 0;
    const to = hours[i + by];
    if (!by || !to) return;
    event.preventDefault();
    event.stopPropagation();
    onPick(to.time);
    event.currentTarget.parentElement
      ?.querySelector<HTMLElement>(`[data-block="${to.time}"]`)
      ?.focus();
  };
  return (
    <div
      className={s.wind()}
      role="group"
      aria-label="Wind"
      aria-busy={row === undefined || undefined}
      data-bar="wind"
      data-day-bars={day.date}
    >
      <svg
        className={s.curves()}
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <linearGradient
          id={fill}
          gradientUnits="userSpaceOnUse"
          x1={0}
          x2={width}
        >
          {hours.map(
            (h, i) =>
              h.kn !== null && (
                <stop
                  key={h.time}
                  offset={(i + 0.5) / hours.length}
                  stopColor={windCss(h.kn)}
                />
              ),
          )}
        </linearGradient>
        <path
          className={s.gusts()}
          d={area(hours.map((h) => h.gust))}
          fill={`url(#${fill})`}
        />
        <path d={area(hours.map((h) => h.kn))} fill={`url(#${fill})`} />
      </svg>
      {hours.map(({ time, kn, gust, from, stars }, i) => {
        const at = clock(time);
        const isOn = i === on;
        return (
          <Pressable
            key={time}
            className={s.block()}
            tabIndex={i === Math.max(on, 0) ? 0 : -1}
            aria-pressed={isOn}
            aria-label={
              kn === null
                ? `${at}, no wind forecast`
                : [
                    at,
                    say(kn),
                    gust === null ? null : `gusts ${say(gust)}`,
                    from === null ? null : `from ${compass(from)}`,
                    `${stars} ${stars === 1 ? "star" : "stars"}`,
                  ]
                    .filter(Boolean)
                    .join(", ")
            }
            onClick={() => onPick(time)}
            onKeyDown={(event) => step(event, i)}
            data-block={time}
          >
            <span className={s.plot()}>
              {isOn && <i className={s.line()} />}
              {named[i] && kn === null && (
                <span className={s.figure({ className: s.none() })}>–</span>
              )}
              {named[i] && gust !== null && (
                <span
                  className={s.figure({
                    className: [s.gust(), isOn ? s.gustOn() : undefined],
                  })}
                  style={{ bottom: height - y(Math.max(gust, kn ?? 0)) + 1 }}
                  data-block-gust
                >
                  {speedShort(gust, units)}
                </span>
              )}
              {named[i] && kn !== null && (
                <span
                  className={s.figure({
                    className: [
                      s.speed(),
                      kn >= DEEP_KN ? s.speedDeep() : undefined,
                    ],
                  })}
                  style={{
                    top: y(kn) + 4,
                    background: isOn ? windCss(kn) : undefined,
                  }}
                  data-block-wind
                >
                  {speedShort(kn, units)}
                </span>
              )}
            </span>
            <i
              className={s.stars({ className: STARS_BG[stars] })}
              data-block-stars={stars}
            />
            <span
              className={s.hour({ className: isOn ? s.hourOn() : undefined })}
            >
              {named[i] && at.slice(0, 2)}
            </span>
          </Pressable>
        );
      })}
    </div>
  );
}

/**
 * The rest of the hour shown, in a line of words: the wave's face on the beach
 * (left out
 * on water the open sea's waves do not reach), the tide's next turn, and the sky with the air. What is not
 * read is left out.
 */
function ReadingLine({
  readings,
  at,
  time,
  dark,
  facing,
  waveUnits,
}: {
  readings: Readings;
  /** The strip's column of the hour shown, or null with none. */
  at: number | null;
  time: number;
  dark: boolean;
  /** The beach's seaward bearing, for the wave's face. */
  facing: number | null;
  waveUnits: WaveUnits;
}) {
  const s = cardStyles();
  const sea =
    at === null || readings.inland ? null : (readings.sea[at] ?? null);
  const turn = readings.tides.find((t) => Date.parse(t.time) > time);
  const sky = at === null ? null : (readings.sky[at] ?? null);
  const air = at === null ? null : (readings.air[at] ?? null);
  return (
    <p className={s.readings()} data-card-line>
      {sea && (
        <span
          className={s.reading()}
          title="How tall the waves are at the beach"
          data-card-reading="waves"
        >
          <ReadingGlyph of="waves" size={16} className={s.glyph()} />
          <span className="sr-only">Waves </span>
          {faceFigure(seaFace(sea, facing), waveUnits)} {waveUnits}
        </span>
      )}
      {turn && (
        <span className={s.reading()} data-card-reading="tide">
          <ReadingGlyph of="tide" size={16} className={s.glyph()} />
          {turn.kind === "high" ? "High tide" : "Low tide"}{" "}
          {clock(Date.parse(turn.time))}
        </span>
      )}
      {(sky || air !== null) && (
        <span className={s.reading()} data-card-reading="weather">
          {sky ? (
            <ChartGlyph
              glyph={skyGlyph(sky.icon, dark)}
              size={18}
              title={sky.description}
              className="shrink-0"
            />
          ) : (
            <ReadingGlyph of="sky" size={16} className={s.glyph()} />
          )}
          {air !== null && `${Math.round(air)}°`}
        </span>
      )}
    </p>
  );
}

/**
 * A card's shape while the places themselves are read, with what is loading
 * said on the first (`words`). It is hidden from a screen reader: the list
 * that holds it says it is busy.
 */
export function CardSkeleton({ words }: { words?: string }) {
  const s = cardStyles();
  return (
    <div
      className={s.card({ className: "cursor-default" })}
      aria-hidden="true"
      data-card-skeleton
    >
      <Skeleton shape="block" className={s.ghostPicture()} />
      <div className={s.head()}>
        <div className={s.names()}>
          {words ? (
            <p className={s.ghostWords()}>{words}</p>
          ) : (
            <Skeleton className={s.ghostName()} />
          )}
          <Skeleton className={s.ghostMeta()} />
        </div>
        <Skeleton shape="circle" className={s.ghostStar()} />
      </div>
      <Skeleton shape="block" className={s.ghostWind()} />
      <Skeleton className={s.ghostLine()} />
    </div>
  );
}
