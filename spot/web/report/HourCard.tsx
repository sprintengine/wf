/**
 * The chosen hour (now, where none is chosen) on one card: the wind large,
 * the way it blows at the shore drawn beside it, its stars, then the waves, the
 * tide and the weather in a row under it. At now the wind is the paired
 * station's reading, where it has a fresh one, and no word says that it is
 * now; another hour is named beside the stars. Last, under a line, the next
 * good time as the way to it.
 */
import { useMemo } from "react";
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
import { Button, NoticeMark, Skeleton } from "../../../ui";
import { tv } from "../../../ui/tv";
import { SkyGlyph } from "../glyphs";
import {
  clock,
  compass,
  dayNames,
  dublinDate,
  tideHeightAt,
  type SpotRow,
  type StarWindow,
  type TideTurn,
} from "../spot";
import { restrictionShort } from "../WaterQuality";
import type { WaveRow } from "./blends";
import { rowRain } from "./detail";
import { standIn } from "./report";
import { Stars, useHeights, useSpeed } from "./said";
import { ShoreWind } from "./ShoreWind";

const styles = tv({
  slots: {
    root: "flex min-w-0 flex-col gap-4 rounded-surface bg-sunken on-card p-4 wide:gap-5 wide:p-5",
    when: "ml-auto font-body text-body font-semibold whitespace-nowrap text-ink tabular-nums",
    ahead: "border-0 border-t border-line pt-4 font-body text-body text-ink-2",
    // The way to the next good time: words and an arrow, no frame, its
    // target reaching out past them.
    next: "-mx-2 -my-1.5 h-auto max-w-full flex-wrap justify-start gap-1.5 px-2 py-1.5 font-normal whitespace-normal text-ink-2",
    nextGo:
      "inline-flex items-center gap-1.5 font-semibold whitespace-nowrap text-ink tabular-nums",
    wind: "flex min-w-0 flex-col gap-3",
    figure: "flex min-w-0 items-center gap-3.5",
    big: "font-body text-wind text-ink tabular-nums",
    beside: "grid gap-0.5 font-body text-prose font-semibold text-ink",
    gust: "text-gust-ink tabular-nums",
    // One height with stars, a notice, the dark or no forecast in it. The
    // card is one height at every hour, so the page under it holds still as
    // the hour changes: a line that some hours lack keeps its place, and one
    // whose words wrap keeps the room of the week's longest (`hold`).
    stars: "flex h-7 min-w-0 items-center gap-3",
    // The waves' stars, or at night their empty place: last, where it shows
    // as no gap.
    waveStars: "flex h-3.5 items-center",
    // ui-lint-allow: the words held come from the element, so no token has them
    hold: "grid *:col-start-1 *:row-start-1 after:invisible after:col-start-1 after:row-start-1 after:content-[attr(data-hold)]",
    line: "font-body text-prose text-ink-2",
    foot: "mt-auto grid auto-cols-fr grid-flow-col gap-3",
    part: "flex min-w-0 flex-col gap-1",
    name: "flex items-center gap-2 font-body text-body text-ink-muted",
    partFigure:
      "flex min-w-0 items-center gap-x-1.5 font-body text-lead whitespace-nowrap font-semibold text-ink tabular-nums",
    unit: "text-body font-medium text-ink-2",
    small: "font-body text-body text-ink-2 tabular-nums",
  },
});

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

/** The longest of some words: the room that a line of them has to keep. */
const longest = (words: readonly string[]) =>
  words.reduce((a, b) => (b.length > a.length ? b : a), "");

/** The room kept for the waves and the weather while they are being read. */
const WAVES_TO_COME = "under 1 ft @ 10 s swell · WSW · water 10.0 °C";
const WEATHER_TO_COME = "feels 10° · dry";

const seaDegrees = (sea: SpotSea) => `water ${sea.celsius.toFixed(1)} °C`;

/** How the air feels and how wet it is, at a row. */
function weatherWords(
  row: SpotRow | null,
  rain: ReadonlyMap<number, number>,
): string {
  const weather = row?.hour.weather;
  if (!row || !weather) return "No weather forecast";
  const wet = rowRain(rain, row);
  return (
    [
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
      .join(" · ") ||
    (weather.description ?? "")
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
  pending,
  sea,
  now,
  rated,
  facing,
  measured,
  station,
  week,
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
  /** The waves and the weather are still being read: a shape in their place. */
  pending: boolean;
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
  /** Whether `measured` is there at now, whichever hour the card reads. */
  station: boolean;
  /** Every hour the card can read: the room its lines keep is theirs. */
  week: {
    rows: readonly SpotRow[];
    seas: readonly (Sea | null)[];
  };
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
      <span>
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
  const turn = tide === null ? null : turns.find((t) => t.time > at);
  const weather = row?.hour.weather ?? null;
  const seaFrom =
    sea &&
    `Measured ${observationAge((now - Date.parse(sea.time)) / 3600000)} at the ${sea.station} ${NETWORK_LABEL[sea.network as SeaTemperatureNetwork] ?? "station"}, ${sea.distance_km < 10 ? sea.distance_km.toFixed(1) : Math.round(sea.distance_km)} km from here`;
  const whenAt = (time: number) => {
    const names = dayNames(dublinDate(time), now);
    return `${names.relative === "Tomorrow" ? names.long : names.relative}, ${clock(time)}`;
  };
  // What each line that wraps has to have room for, whichever hour is read.
  const room = useMemo(
    () => ({
      waves: longest(
        week.seas.map((w) =>
          [
            w && heights.swell(w.height, w.period),
            w && w.direction != null && compass(w.direction),
            sea && seaDegrees(sea),
          ]
            .filter(Boolean)
            .join(" · "),
        ),
      ),
      weather: longest(week.rows.map((r) => weatherWords(r, rain))),
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [week.rows, week.seas, heights.unit, sea, rain, now],
  );
  return (
    <div className={s.root()} data-hour-cards>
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
            <ShoreWind
              from={wind.from}
              facing={facing}
              shore={shore ?? null}
              size={44}
            />
          )}
        </div>
        <div className={s.stars()} data-your-stars={stars ? "" : undefined}>
          {wind ? (
            stars
          ) : (
            <span className={s.line()} data-card-line="wind">
              No wind forecast
            </span>
          )}
          {!atNow && (
            <span className={s.when()} data-hour-when>
              {whenAt(at)}
            </span>
          )}
        </div>
        {station && (
          <span
            className={s.small()}
            data-wind-source={measured ? "" : undefined}
          >
            {measured
              ? `Measured at ${pairedName(measured.paired)}, ${measuredAt(measured.reading.time)}`
              : "Forecast"}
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
                  pending ? (
                    <Skeleton className="my-2 w-16" />
                  ) : (
                    "–"
                  )
                ) : (
                  <>
                    {heights.faceFigure(waveFace)}{" "}
                    <span className={s.unit()}>{heights.unit} face</span>
                  </>
                )
              ) : (
                sea && (
                  <span data-sea-temperature title={seaFrom ?? undefined}>
                    {sea.celsius.toFixed(1)}{" "}
                    <span className={s.unit()}>°C</span>
                  </span>
                )
              )}
            </div>
            {hasWaves && (
              <span
                className={s.small({ className: s.hold() })}
                data-hold={pending ? WAVES_TO_COME : room.waves}
                data-card-line="waves"
              >
                <span>
                  {waveSea && (
                    <span data-card-swell>
                      {heights.swell(waveSea.height, waveSea.period)}
                    </span>
                  )}
                  {waveSea && swellFrom != null && " · "}
                  {swellFrom != null && compass(swellFrom)}
                  {(waveSea || swellFrom != null) && sea && " · "}
                  {sea && (
                    <span data-sea-temperature title={seaFrom ?? undefined}>
                      {seaDegrees(sea)}
                    </span>
                  )}
                  {waves?.heightM == null &&
                    waves?.from == null &&
                    !sea &&
                    !pending &&
                    "No wave forecast"}
                </span>
              </span>
            )}
            {hasWaves && rated && (
              <span className={s.waveStars()}>
                {waveRating && <Stars n={waveRating.stars} waves />}
              </span>
            )}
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
            <span
              className={s.small({ className: s.hold() })}
              data-hold="Next high 00:00 Wed"
              data-card-line="tide"
            >
              <span>
                {turn
                  ? `Next ${turn.tide} ${clock(turn.time)}${dublinDate(turn.time) === dublinDate(at) ? "" : ` ${dayNames(dublinDate(turn.time), now).short}`}`
                  : "No tide forecast"}
              </span>
            </span>
          </div>
        )}
        <div className={s.part()} data-card-weather>
          <Name of="sky">Weather</Name>
          <div className={s.partFigure()} data-card-figure="weather">
            {weather?.air_c != null ? (
              `${Math.round(weather.air_c)}°`
            ) : pending ? (
              <Skeleton className="my-2 w-12" />
            ) : (
              "–"
            )}
            {weather && (
              <SkyGlyph
                weather={weather}
                size={20}
                dark={!row?.hour.daylight}
              />
            )}
          </div>
          <span
            className={s.small({ className: s.hold() })}
            data-hold={pending && !weather ? WEATHER_TO_COME : room.weather}
            data-card-line="weather"
          >
            <span>{pending && !weather ? "" : weatherWords(row, rain)}</span>
          </span>
        </div>
      </div>
      {rated && (
        <div className={s.ahead()}>
          <NextWindow window={next} now={now} onPick={onPick} />
        </div>
      )}
    </div>
  );
}
