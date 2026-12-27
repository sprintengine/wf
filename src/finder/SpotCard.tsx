/**
 * A place on the spot finder: its picture from above, small and square, with
 * the ride rose on it; beside it the name, the county, its best stars on the
 * day shown and the hours that have them, with the heart a rider keeps it by.
 * Under them the day's wind as one large bar, three hours to a block, each its
 * speed in the wind's own colour (`WindBar`), and a line of words for the
 * waves, the tide's next turn and the weather at the hour shown.
 *
 * Pressing the card, its picture too, opens the place's own page (the
 * owner's ruling of 2026-11-02: the chart is a button away in the top bar);
 * only the heart and the bar, which picks an hour, do anything else.
 *
 * The picture is the spot page's own, cut from the chart's satellite
 * composites (spot/web/satellite.ts), loaded lazily as the card scrolls in;
 * the rose is the loupe's (force5/src/focus.ts), at the loupe's distance,
 * for the hour picked on the day's row, or the hour the day stands at.
 *
 * The same card stands over a phone's map for the spot tapped there
 * (src/SpotPeek.tsx).
 */
import { useEffect, useState, type KeyboardEvent, type ReactNode } from "react";
import { Heart } from "lucide-react";
import { faintRose, loupeRose, roseScale } from "../../force5/src/focus";
import { Loupe } from "../../shared/web/Loupe";
import { useSize } from "../../shared/web/useSize";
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
import { skyGlyph } from "../../shared/web/glyphSet";
import { ReadingGlyph } from "../../shared/web/readingGlyphs";
import { spotHref } from "../../force5/src/siteNav";
import type { Rider } from "../../force5/src/stars";
import type { Units, WaveUnits } from "../../force5/src/units";
import type { Spot } from "../../force5/src/weather";
import { Button } from "../../ui/Button";
import { Pressable } from "../../ui/Pressable";
import { Skeleton } from "../../ui/Skeleton";
import { StarGlyphs } from "../../ui/StarGlyphs";
import { Tag } from "../../ui/Tag";
import { tv } from "../../ui/tv";
import {
  inFrame,
  lift,
  loadSpotPictures,
  spotPicture,
  type SpotPictures,
} from "../../spot/web/satellite";
import type { PlaceHour } from "../ratings";
import { clock, type StripColumn } from "../strip";
import { dayBlocks, goodHours, type Best, type DayRow } from "./finder";
import type { Readings } from "./useReadings";

export const cardStyles = tv({
  slots: {
    // On a quiet card: the picture small and square, so the 10 m satellite
    // stays sharp, beside the name and the day's best; the wind under both.
    card: [
      "group/card relative grid min-w-0 cursor-pointer grid-cols-card gap-x-3.5 gap-y-3 rounded-surface bg-sunken p-3.5",
      "transition duration-fast motion-reduce:transition-none hover:inset-ring-1 hover:inset-ring-line-strong",
    ],
    pictureBox: "relative block w-full self-start",
    picture: "relative aspect-square overflow-hidden rounded-control bg-sea-1",
    framed: "rounded-control",
    image: "absolute inset-0 block size-full object-cover",
    at: "pointer-events-none absolute right-1 bottom-1 px-1.5 py-0 text-eyebrow font-semibold",
    km: "pointer-events-none absolute top-1 left-1 px-1.5 py-0 text-eyebrow font-semibold",
    head: "flex min-w-0 items-start gap-2",
    names: "flex min-w-0 flex-1 flex-col gap-0.5",
    name: "m-0 line-clamp-2 min-w-0 font-body text-lead leading-tight font-semibold wrap-break-word text-ink",
    nameLink:
      "rounded-control text-ink no-underline not-disabled:hover:text-chart-magenta",
    meta: "truncate font-body text-body text-ink-muted",
    // The day's best stars, and the hours that have them.
    best: "flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 font-body text-body text-ink-muted",
    bestHours: "font-semibold whitespace-nowrap text-ink tabular-nums",
    // The wind measured now at the nearest station: a small square of the
    // readings' gold, the figures, and where.
    measured: "truncate font-body text-label text-ink-2",
    measuredMark:
      "mr-1.5 inline-block size-1.5 rounded-full bg-buoy align-middle",
    measuredFigure: "font-semibold text-ink tabular-nums",
    star: "-mt-1.5 -mr-1.5",
    // The day's wind, a block for each three hours with its hour under it.
    wind: "col-span-2 grid auto-cols-fr grid-flow-col gap-0.5",
    block:
      "group/block flex min-w-0 cursor-pointer flex-col items-stretch gap-1 text-center font-body",
    speed: [
      "flex h-9 items-center justify-center rounded-mark text-prose font-semibold text-wind-ink tabular-nums",
      "group-first/block:rounded-l-control group-last/block:rounded-r-control",
    ],
    speedDeep: "text-wind-ink-deep",
    speedNone: "bg-line text-ink-muted",
    // The block the page's hour is in, ringed inside itself.
    speedOn: "inset-ring-2 inset-ring-ink",
    hour: "text-label text-ink-muted tabular-nums",
    hourOn: "font-semibold text-ink",
    // The waves, the tide and the weather, each its glyph and a figure.
    line: "col-span-2 m-0 flex min-h-5 flex-wrap items-center gap-x-4 gap-y-1 font-body text-body text-ink-2 tabular-nums",
    reading: "inline-flex items-center gap-1.5 whitespace-nowrap",
    glyph: "shrink-0 text-ink-muted",
    // A card while the places are read: the shapes of its parts, each the
    // size the card's own will be, so nothing moves when it lands.
    ghostPicture: "aspect-square min-h-0 w-full",
    ghostName: "h-4 w-40 max-w-full",
    ghostWords: "m-0 font-body text-prose text-ink-muted",
    ghostMeta: "w-24",
    ghostStar: "size-control-sm shrink-0 pointer-coarse:size-touch",
    ghostWind: "col-span-2 mb-4.5 h-9 min-h-0 w-full rounded-control",
    ghostLine: "my-1 w-48 max-w-full",
  },
});

/** The list of pictures, read once a page; null until it is, and with none published. */
function useSpotPictures(): SpotPictures | null {
  const [pictures, setPictures] = useState<SpotPictures | null>(null);
  useEffect(() => {
    let live = true;
    void loadSpotPictures().then((p) => live && setPictures(p));
    return () => {
      live = false;
    };
  }, []);
  return pictures;
}

/**
 * The place from above, north up, with the ride rose on it for the hour. No
 * picture published (or one that will not load): the rose on the sea's tint.
 */
export function SpotPicture({
  spot,
  hour,
  rider,
  units,
  className,
  children,
}: {
  spot: Spot;
  hour: PlaceHour | null;
  rider: Rider;
  units: Units;
  className?: string;
  children?: ReactNode;
}) {
  const s = cardStyles();
  const pictures = useSpotPictures();
  const picture = pictures ? spotPicture(pictures, spot) : null;
  const [failed, setFailed] = useState(false);
  const [ref, size] = useSize<HTMLDivElement>();
  const shown = picture && !failed ? picture : null;
  const place = size && shown ? inFrame(shown, size.width, size.height) : null;
  const short = size ? Math.min(size.width, size.height) : 0;
  // The loupe's distance, where the picture says how far that is, held to
  // a third of the frame so the place around it shows; a third of it with
  // no picture to measure against.
  const r = place
    ? Math.min(
        0.33 * short,
        roseScale(units).metres / place.metresPerScreenPixel,
      )
    : 0.33 * short;
  const loupe =
    hour && hour.windKn !== null
      ? loupeRose(rider, hour, spot.facing ?? null, units)
      : null;
  const faint = hour ? faintRose(rider, hour, spot.facing ?? null) : null;
  return (
    <div
      className={s.picture({ className })}
      ref={ref}
      data-spot-picture
      data-rose-from={loupe ? Math.round(loupe.rose.windFrom) : undefined}
    >
      {shown && (
        <img
          className={s.image({ className: lift(shown) })}
          src={shown.urls.high}
          width={shown.width}
          height={shown.height}
          alt={
            spot.county
              ? `Satellite view of ${spot.name}, Co. ${spot.county}`
              : `Satellite view of ${spot.name}`
          }
          loading="lazy"
          decoding="async"
          onError={() => setFailed(true)}
        />
      )}
      {size && r > 0 && (
        <Loupe
          width={size.width}
          height={size.height}
          cx={place ? place.x : size.width / 2}
          cy={place ? place.y : size.height / 2}
          r={r}
          loupe={loupe}
          faint={faint}
          scale={null}
          small
          className="pointer-events-none"
        />
      )}
      {children}
    </div>
  );
}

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
  const where = [spot.county ? `Co. ${spot.county}` : null]
    .filter(Boolean)
    .join(" · ");
  return (
    <article
      className={s.card()}
      data-spot-card={spot.id}
      data-best={best?.stars}
      data-best-day={best?.day ?? undefined}
      aria-label={spot.name}
      onClick={(event) => {
        if ((event.target as Element).closest("button, a, [data-bar]")) return;
        window.location.assign(href);
      }}
    >
      <div className={s.pictureBox()} data-card-picture>
        <SpotPicture
          spot={spot}
          hour={roseAt === null ? null : (row?.[roseAt] ?? null)}
          rider={rider}
          units={units}
          className={s.framed()}
        >
          {km !== null && (
            <Tag tone="glass" className={s.km()} data-km>
              {km < 0.5 ? "<1 km" : `${Math.round(km)} km`}
            </Tag>
          )}
          {(picked !== null || !isToday) && (
            <Tag
              tone="glass"
              className={s.at()}
              data-picked-hour={picked !== null || undefined}
              data-rose-hour
            >
              {clock(shown)}
            </Tag>
          )}
        </SpotPicture>
      </div>
      <div className={s.head()}>
        <div className={s.names()}>
          <h3 className={s.name()}>
            <a className={s.nameLink()} href={href}>
              {spot.name}
            </a>
          </h3>
          {where && <span className={s.meta()}>{where}</span>}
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
              <i className={s.measuredMark()} aria-hidden="true" />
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
          <WindBar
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

/**
 * The day's wind as one bar, first light to last, a block for each three
 * hours: its speed in the wind's own colour with the hour under it. The block
 * that the page's hour is in is ringed; none is for an hour off either end
 * (today after dark, or before first light). A press on a block picks its
 * hour on every card; the arrow keys go from block to block.
 */
function WindBar({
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
  const blocks = dayBlocks(day.hours);
  if (!blocks.length) return null;
  const on = blocks.findIndex((b) => b.from <= shown && shown < b.to);
  const step = (event: KeyboardEvent<HTMLElement>, i: number) => {
    const by =
      event.key === "ArrowLeft" ? -1 : event.key === "ArrowRight" ? 1 : 0;
    const to = blocks[i + by];
    if (!by || !to) return;
    event.preventDefault();
    event.stopPropagation();
    onPick(to.hour.time);
    event.currentTarget.parentElement
      ?.querySelector<HTMLElement>(`[data-block="${to.hour.time}"]`)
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
      {blocks.map(({ hour }, i) => {
        const kn = (hour.at === null ? null : row?.[hour.at]?.windKn) ?? null;
        const time = clock(hour.time);
        return (
          <Pressable
            key={hour.time}
            className={s.block()}
            tabIndex={i === Math.max(on, 0) ? 0 : -1}
            aria-pressed={i === on}
            aria-label={`${time}, ${kn === null ? "no wind forecast" : `${speedShort(kn, units)}${units === "bft" ? "" : ` ${unitLabel(units)}`}`}`}
            onClick={() => onPick(hour.time)}
            onKeyDown={(event) => step(event, i)}
            data-block={hour.time}
          >
            <span
              className={s.speed({
                className: [
                  kn === null
                    ? s.speedNone()
                    : kn >= DEEP_KN
                      ? s.speedDeep()
                      : undefined,
                  i === on ? s.speedOn() : undefined,
                ],
              })}
              style={kn === null ? undefined : { background: windCss(kn) }}
            >
              {kn === null ? "–" : speedShort(kn, units)}
            </span>
            <span
              className={s.hour({
                className: i === on ? s.hourOn() : undefined,
              })}
            >
              {time.slice(0, 2)}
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
    <p className={s.line()} data-card-line>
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
