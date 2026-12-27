/**
 * The chosen hour (now, where none is chosen) on one card: the wind large,
 * its stars and the way it blows at the shore in words, then the waves, the
 * tide and the weather in a row under it. At now the wind is the paired
 * station's reading, where it has a fresh one. In the card's head, the hour,
 * and the next good time as the way to it.
 */
import { ArrowRight } from "lucide-react";
import { shoreAngle } from "../../../force5/src/stars";
import { DRY_MM_PER_HOUR } from "../../../force5/src/rain";
import {
  NETWORK_LABEL,
  observationAge,
  type SeaTemperatureNetwork,
} from "../../../force5/src/seaTemperature";
import type { Face, Sea } from "../../../force5/src/waveFace";
import type { WaveRating } from "../../../force5/src/waveStars";
import {
  measuredAt,
  pairedName,
  type MeasuredReading,
} from "../../../force5/src/windObs";
import type { SpotForecast, SpotSea } from "../../../mcp/api/forecast";
import { ReadingGlyph, type Reading } from "../../../shared/web/readingGlyphs";
import { Button, NoticeMark } from "../../../ui";
import { tv } from "../../../ui/tv";
import { SkyGlyph } from "../glyphs";
import {
  clock,
  compass,
  compassWords,
  dayNames,
  dublinDate,
  tideHeightAt,
  tideTrend,
  type SpotRow,
  type StarWindow,
  type TideTurn,
} from "../spot";
import { restrictionShort } from "../WaterQuality";
import type { WaveRow } from "./blends";
import { rowRain } from "./detail";
import { standIn } from "./report";
import { Stars, isOff, shoreWords, useHeights, useSpeed } from "./said";

const styles = tv({
  slots: {
    root: "flex min-w-0 flex-col gap-4 rounded-surface bg-sunken on-card p-4 wide:gap-5 wide:p-5",
    head: "flex flex-wrap items-center justify-between gap-x-4 gap-y-1 font-body text-body text-ink-2",
    when: "font-semibold text-ink",
    // The way to the next good time: words and an arrow, no frame, its
    // target reaching out past them.
    next: "-mx-2 -my-1.5 h-auto gap-1.5 px-2 py-1.5 font-normal whitespace-normal text-ink-2",
    nextGo:
      "inline-flex items-center gap-1.5 font-semibold whitespace-nowrap text-ink tabular-nums",
    wind: "flex min-w-0 flex-col gap-3",
    figure: "flex min-w-0 items-center gap-3.5",
    big: "font-body text-wind text-ink tabular-nums",
    beside: "grid gap-0.5 font-body text-prose font-semibold text-ink",
    gust: "text-gust-ink tabular-nums",
    // One height with stars, a notice or the dark in it, so the page under
    // the card holds still as the hour changes.
    stars: "flex h-7 min-w-0 items-center",
    line: "font-body text-prose text-ink-2",
    off: "text-pen-ink",
    foot: "mt-auto grid auto-cols-fr grid-flow-col gap-3 border-0 border-t border-line pt-4",
    part: "flex min-w-0 flex-col gap-1",
    name: "flex items-center gap-2 font-body text-body text-ink-muted",
    partFigure:
      "flex min-w-0 flex-wrap items-center gap-x-1.5 font-body text-lead font-semibold text-ink tabular-nums",
    unit: "text-body font-medium text-ink-2",
    small: "font-body text-body text-ink-2 tabular-nums",
  },
});

const ARROW = "M0 6V-6M-3.5 -2.5L0 -6.5l3.5 4";

/**
 * The next good window: the first run of hours ahead with three stars or
 * more, a tap taking the page's hour to its best; with none ahead, the next
 * stars at all, and with none of those, that there are none.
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
  if (!w) return <span data-next-window>No good time in this forecast</span>;
  const end = clock(w.to);
  return (
    <Button
      variant="quiet"
      className={s.next()}
      onClick={() => onPick(w.best)}
      data-next-window
    >
      {w.good ? "Next good time" : "Next time with stars"}
      <span className={s.nextGo()}>
        <Stars n={w.stars} />
        {dayNames(dublinDate(w.from), now).short} {clock(w.from)}–
        {end === "00:00" ? "24:00" : end}
        <ArrowRight size={15} aria-hidden="true" />
      </span>
    </Button>
  );
}

function Name({ of, children }: { of: Reading; children: string }) {
  return (
    <span className={styles().name()}>
      <ReadingGlyph of={of} size={16} />
      {children}
    </span>
  );
}

export function HourCard({
  row,
  at,
  atNow,
  next,
  onPick,
  waves,
  waveRating,
  waveFace,
  waveSea,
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
  /** The chosen hour's row, or null where the week has none. */
  row: SpotRow | null;
  /** The moment the card reads: the hour chosen, or now itself. */
  at: number;
  atNow: boolean;
  next: StarWindow | null;
  onPick: (time: number) => void;
  /** The waves at the hour, as the Waves section has them, or null. */
  waves: WaveRow | null;
  /** The hour's wave stars, or null where it is not rated. */
  waveRating: WaveRating | null;
  /** The hour's wave face on the beach, or null with no sea read. */
  waveFace: Face | null;
  /**
   * The sea that the face is of: the whole sea, or the swell that earned the
   * hour's wave stars. Null with no sea read.
   */
  waveSea: Sea | null;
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
  turns: readonly TideTurn[];
  /** The rain in each hour, mm/h, by the hour's time (`rainPerHour`). */
  rain: ReadonlyMap<number, number>;
  forecast: SpotForecast;
}) {
  const speed = useSpeed();
  const heights = useHeights();
  const s = styles();
  // Where the sea beside the face comes from: the swell that earned the
  // stars where one did, else the whole sea.
  const swellFrom = waveSea ? waveSea.direction : (waves?.from ?? null);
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
  const shore = !measured
    ? row?.shore
    : facing === null || measured.reading.from === null
      ? null
      : shoreAngle(measured.reading.from, facing);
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
    <span className={s.line()}>Dark</span>
  ) : (
    <Stars n={row?.rating?.stars ?? 0} size={28} />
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
  const day = dayNames(dublinDate(at), now);
  return (
    <div className={s.root()} data-hour-cards>
      <div className={s.head()}>
        <span className={s.when()} data-hour-when>
          {atNow
            ? "Now"
            : `${day.relative === "Tomorrow" ? day.long : day.relative}, ${clock(at)}`}
        </span>
        {rated && <NextWindow window={next} now={now} onPick={onPick} />}
      </div>
      <div className={s.wind()} data-card-wind>
        <span className="sr-only">Wind </span>
        <div
          className={s.figure()}
          data-card-figure="wind"
          data-measured={measured ? measured.paired.station.id : undefined}
        >
          <span className={s.big()}>{wind ? speed.say(wind.kn) : "–"}</span>{" "}
          {wind && (
            <span className={s.beside()}>
              {speed.unit && <span>{speed.rowUnitWords} </span>}
              {gust !== null && (
                <span className={s.gust()}>gusts {speed.say(gust)}</span>
              )}
            </span>
          )}
          {wind?.from != null && (
            <svg
              width={36}
              height={36}
              viewBox="-8 -8 16 16"
              aria-hidden="true"
              className="shrink-0"
            >
              <path
                d={ARROW}
                transform={`rotate(${wind.from + 180})`}
                className={
                  isOff(shore) ? "fill-none stroke-pen" : "fill-none stroke-ink"
                }
                strokeWidth={1.4}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          )}
        </div>
        {stars && (
          <div className={s.stars()} data-your-stars>
            {stars}
          </div>
        )}
        <span
          className={s.line({
            className: isOff(shore) ? s.off() : undefined,
          })}
          data-card-line="wind"
        >
          {wind?.from != null && `From the ${compassWords(wind.from)}`}
          {wind?.from != null && shoreWords(shore) && ", "}
          {wind && shoreWords(shore)}
          {!wind && "No wind forecast"}
        </span>
        {measured && (
          <span className={s.small()} data-wind-source>
            Measured at {pairedName(measured.paired)},{" "}
            {measuredAt(measured.reading.time)}
          </span>
        )}
      </div>
      <div className={s.foot()}>
        {(hasWaves || sea) && (
          <div className={s.part()} data-card-waves>
            <Name of="waves">{hasWaves ? "Waves" : "Water"}</Name>
            <div
              className={s.partFigure()}
              data-card-figure="waves"
              title={
                waveFace && !waveFace.shoaled
                  ? "This is the height of the waves out at sea"
                  : undefined
              }
            >
              {hasWaves ? (
                waves?.heightM == null || !waveFace ? (
                  "–"
                ) : (
                  <>
                    {heights.faceFigure(waveFace)}{" "}
                    <span className={s.unit()}>{heights.unit} face</span>
                  </>
                )
              ) : (
                sea && (
                  <>
                    {sea.celsius.toFixed(1)}{" "}
                    <span className={s.unit()}>°C</span>
                  </>
                )
              )}
            </div>
            {hasWaves && rated && waveRating && (
              <Stars n={waveRating.stars} waves />
            )}
            <span className={s.small()} data-card-line="waves">
              {hasWaves ? (
                <>
                  {waveSea && (
                    <span data-card-swell>
                      {heights.swell(waveSea.height, waveSea.period)}
                    </span>
                  )}
                  {waveSea && swellFrom != null && " · "}
                  {swellFrom != null && compass(swellFrom)}
                  {(waveSea || swellFrom != null) && sea && " · "}
                  {seaWords}
                  {waves?.heightM == null &&
                    waves?.from == null &&
                    !sea &&
                    "No wave forecast"}
                </>
              ) : (
                seaWords
              )}
            </span>
          </div>
        )}
        {turns.length > 0 && (
          <div className={s.part()} data-card-tide>
            <Name of="tide">Tide</Name>
            <div className={s.partFigure()} data-card-figure="tide">
              {tide === null ? (
                "–"
              ) : (
                <>
                  {tide.toFixed(1)} <span className={s.unit()}>m</span>
                </>
              )}
            </div>
            <span className={s.small()} data-card-line="tide">
              {turn
                ? `${trend === "rising" ? "Rising" : "Falling"} to ${clock(turn.time)}${dublinDate(turn.time) === dublinDate(at) ? "" : ` ${dayNames(dublinDate(turn.time), now).short}`}`
                : "No tide forecast"}
            </span>
          </div>
        )}
        <div className={s.part()} data-card-weather>
          <Name of="sky">Weather</Name>
          <div className={s.partFigure()} data-card-figure="weather">
            {weather?.air_c == null ? "–" : `${Math.round(weather.air_c)}°`}
            {weather && (
              <SkyGlyph
                weather={weather}
                size={20}
                dark={!row?.hour.daylight}
              />
            )}
          </div>
          <span className={s.small()} data-card-line="weather">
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
              : "No weather forecast"}
          </span>
        </div>
      </div>
    </div>
  );
}
