/**
 * One day of a spot's forecast, large: a column an hour and a row a reading,
 * each row named in words with its unit. The hour pressed is the page's hour
 * (the card over it and the picture read it). The rows few riders use (rain,
 * the current, the swells, each model's own wind) wait under the day until
 * they are added.
 */
import { useEffect, useMemo, useRef, type ReactNode } from "react";
import {
  MIN_ARROW_MS,
  currentFigure,
  currentUnits,
} from "../../../force5/src/currentReading";
import { modelName } from "../../../force5/src/lead";
import type { DayRowKey } from "../../../force5/src/prefs";
import { DRY_MM_PER_HOUR } from "../../../force5/src/rain";
import { starsText } from "../../../force5/src/stars";
import { unitLabel, type Units } from "../../../force5/src/units";
import type { Face } from "../../../force5/src/waveFace";
import { windCss } from "../../../force5/src/windCss";
import type { SpotCurrents } from "../../../shared/web/useSpotCurrents";
import { Chip, NoticeMark, Pressable } from "../../../ui";
import { tv } from "../../../ui/tv";
import { SkyGlyph } from "../glyphs";
import {
  clock,
  compass,
  dublinHour,
  tideHeightAt,
  type SpotRow,
  type TideTurn,
} from "../spot";
import { PART_ROWS, partOf, type WaveRow } from "./blends";
import { columnAt, timeAtColumn } from "./dayHours";
import { rowRain, type ModelSeries } from "./detail";
import { standIn } from "./report";
import { isOff, useHeights, useSpeed } from "./said";

const styles = tv({
  slots: {
    // The names stay put while a phone's hours scroll under them.
    scroller:
      "overflow-x-auto overscroll-x-contain rounded-surface bg-sunken on-card scrollbar-none",
    grid: "relative grid min-w-full",
    name: "sticky left-0 z-2 flex min-w-0 flex-col justify-center border-0 border-t border-line bg-sunken pr-1 pl-3 font-body text-body font-semibold text-ink wide:pl-5",
    unit: "text-label font-normal text-ink-muted",
    cell: "flex min-w-0 items-center justify-center border-0 border-t border-line font-body text-body font-semibold text-ink tabular-nums",
    first: "border-t-0",
    hour: "h-11 font-medium text-ink-muted",
    hourOn: "font-semibold text-ink",
    row: "h-10",
    // The column of the chosen hour, behind its figures.
    on: "bg-ink/8",
    // Over the column: the whole of it is the button.
    press:
      "z-1 h-full w-full rounded-control outline-offset-0 not-disabled:hover:bg-ink/4",
    stars:
      "inline-flex size-7 items-center justify-center rounded-full font-body text-body font-semibold",
    none: "font-medium text-ink-muted",
    windCell: "relative h-40 items-end px-0.75",
    bars: "relative flex h-full w-full max-w-24 flex-col justify-end",
    gust: "absolute inset-x-0 bottom-0 rounded-t-control opacity-35",
    wind: "relative rounded-t-control pt-1 text-center font-body text-body font-semibold text-wind-ink wide:text-prose",
    windDark: "text-wind-ink-deep",
    arrow: "fill-none stroke-ink",
    arrowOff: "fill-none stroke-pen",
    whole: "relative border-0 border-t border-line",
    tide: "block h-20 w-full",
    turn: "pointer-events-none absolute -translate-x-1/2 rounded-control bg-sunken/90 px-1.5 py-0.5 font-body text-label font-semibold whitespace-nowrap text-ink tabular-nums",
    note: "flex items-center px-2 font-body text-body text-ink-muted",
    weather: "h-16 flex-col gap-1",
    small: "font-body text-caption font-normal text-ink-muted",
    two: "h-12 flex-col leading-none",
    foot: "mt-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-3",
    adds: "flex min-w-0 flex-wrap items-center gap-1.5",
    addsName: "mr-1 font-body text-body text-ink-muted",
  },
});

/** A circle in the stars' colour for how many, with ink that reads on it. */
const STAR_DISC = [
  "",
  "bg-stars-1 text-ink",
  "bg-stars-2 text-ink",
  "bg-stars-3 text-ink-inverse dark:text-ink",
  "bg-stars-4 text-ink-inverse",
  "bg-stars-5 text-ink-inverse",
];
/** The wind the bar's full height stands for, at the least. */
const LEAST_TOP_KN = 24;
/** From here the wind's ramp is dark: its figure is light. */
const DARK_FROM_KN = 43;
const TIDE_H = 80;
/** A train lower than this is not worth a row. */
const MIN_TRAIN_M = 0.15;

const ARROW = "M0 6V-6M-3.5 -2.5L0 -6.5l3.5 4";
function Arrow({ to, off = false }: { to: number; off?: boolean }) {
  const s = styles();
  return (
    <svg width={16} height={16} viewBox="-8 -8 16 16" aria-hidden="true">
      <path
        d={ARROW}
        transform={`rotate(${to})`}
        className={off ? s.arrowOff() : s.arrow()}
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

interface DayRow {
  key: string;
  name: string;
  unit?: string;
  /** What stands in an hour's column, or across them all (`whole`). */
  cell?: (row: SpotRow, i: number) => ReactNode;
  whole?: ReactNode;
  className?: string;
}

const ADDS: Record<DayRowKey, string> = {
  rain: "Rain",
  current: "Current",
  swells: "Swells",
  models: "Compare models",
};

export function DayGraph({
  hours,
  chosen,
  wide,
  units,
  rated,
  turns,
  waves,
  faces,
  rain,
  current,
  models,
  added,
  onAdd,
  onHour,
  modelTabs,
}: {
  /** The day's hours (`dayHours`), each with its place in the forecast. */
  hours: readonly { row: SpotRow; at: number }[];
  /** The page's hour, where it is one of these; else null. */
  chosen: number | null;
  wide: boolean;
  units: Units;
  /** False at a point on the open water: no stars. */
  rated: boolean;
  turns: readonly TideTurn[];
  /** The sea at each row of the forecast, or null on sheltered water. */
  waves: readonly (WaveRow | null)[] | null;
  faces: readonly (Face | null)[];
  rain: ReadonlyMap<number, number>;
  current: SpotCurrents;
  models: readonly ModelSeries[];
  added: readonly DayRowKey[];
  onAdd: (key: DayRowKey) => void;
  onHour: (time: number) => void;
  modelTabs: ReactNode;
}) {
  const s = styles();
  const speed = useSpeed();
  const heights = useHeights();
  const times = useMemo(() => hours.map(({ row }) => row.time), [hours]);
  const n = hours.length;
  const names = wide ? 116 : 84;
  const least = 34;

  // On a phone the chosen hour is brought beside the names.
  const scroller = useRef<HTMLDivElement>(null);
  const on = times.indexOf(chosen ?? -1);
  useEffect(() => {
    const box = scroller.current;
    if (!box || box.scrollWidth <= box.clientWidth) return;
    const column = (box.scrollWidth - names) / n;
    const left = column * Math.max(on, 0);
    const room = box.clientWidth - names;
    if (left < box.scrollLeft || left + column > box.scrollLeft + room)
      box.scrollLeft = left - room / 3;
  }, [on, n, names, times]);

  const top = Math.max(
    LEAST_TOP_KN,
    ...hours.map(({ row }) =>
      Math.max(row.hour.wind?.wind_kn ?? 0, row.hour.wind?.gust_kn ?? 0),
    ),
  );
  const tall = (kn: number) => `${(kn / top) * 92}%`;

  const swells = waves
    ? PART_ROWS.filter(([key]) =>
        hours.some(
          ({ at }) => (partOf(waves[at], key)?.heightM ?? 0) >= MIN_TRAIN_M,
        ),
      )
    : [];
  // A model whose run does not reach this day has no row.
  const modelsToday = models.filter((model) =>
    model.points.some((p) => times.includes(p.time)),
  );
  const canAdd: Record<DayRowKey, boolean> = {
    rain: true,
    current: true,
    swells: swells.length > 0,
    models: modelsToday.length > 0,
  };
  const has = (key: DayRowKey) => canAdd[key] && added.includes(key);
  const dash = <span className={s.none()}>–</span>;

  const rows: DayRow[] = [
    ...(rated
      ? [
          {
            key: "stars",
            name: "Stars",
            className: "h-13",
            cell: (row: SpotRow) => {
              const taken = standIn(row);
              const stars = row.rating?.stars ?? 0;
              return taken ? (
                <span title={taken.word}>
                  <NoticeMark level={taken.level} />
                </span>
              ) : !row.hour.daylight ? (
                dash
              ) : (
                <span
                  className={s.stars({
                    className: stars ? STAR_DISC[stars] : s.none(),
                  })}
                  data-day-stars={stars}
                >
                  {stars}
                </span>
              );
            },
          },
        ]
      : []),
    {
      key: "wind",
      name: "Wind",
      unit: speed.rowUnitWords,
      className: s.windCell(),
      cell: (row) => {
        const wind = row.hour.wind;
        if (!wind) return dash;
        const gust = speed.gust(wind.wind_kn, wind.gust_kn);
        const colour = windCss(wind.wind_kn);
        return (
          <span className={s.bars()}>
            {gust !== null && (
              <span
                className={s.gust()}
                style={{ height: tall(gust), background: colour }}
              />
            )}
            <span
              className={s.wind({
                className:
                  wind.wind_kn >= DARK_FROM_KN ? s.windDark() : undefined,
              })}
              style={{
                height: tall(wind.wind_kn),
                minHeight: 26,
                background: colour,
              }}
              data-day-wind={Math.round(wind.wind_kn)}
            >
              {speed.bare(wind.wind_kn)}
            </span>
          </span>
        );
      },
    },
    {
      key: "gusts",
      name: "Gusts",
      unit: speed.rowUnitWords,
      cell: (row) => {
        const wind = row.hour.wind;
        const gust = wind && speed.gust(wind.wind_kn, wind.gust_kn);
        return gust == null ? (
          dash
        ) : (
          <span className="text-gust-ink">{speed.bare(gust)}</span>
        );
      },
    },
    {
      key: "dir",
      name: "Blowing to",
      cell: (row) =>
        row.hour.wind ? (
          <span title={`From ${compass(row.hour.wind.direction_deg)}`}>
            <Arrow
              to={row.hour.wind.direction_deg + 180}
              off={isOff(row.shore)}
            />
          </span>
        ) : (
          dash
        ),
    },
    ...(waves
      ? [
          {
            key: "waves",
            name: "Waves",
            unit: `${heights.unit} face`,
            cell: (_: SpotRow, i: number) => {
              const face = faces[hours[i].at];
              return face ? heights.faceFigure(face) : dash;
            },
          },
        ]
      : []),
    ...(has("swells")
      ? swells.map(([key, name]) => ({
          key,
          name,
          unit: `${heights.unit}, seconds`,
          className: s.two(),
          cell: (_: SpotRow, i: number) => {
            const part = partOf(waves![hours[i].at], key);
            return !part || part.heightM! < MIN_TRAIN_M ? (
              dash
            ) : (
              <>
                {heights.figure(part.heightM!)}
                <span className={s.small()}>
                  {part.periodS === null
                    ? "–"
                    : `${Math.round(part.periodS)} s`}
                </span>
              </>
            );
          },
        }))
      : []),
    ...(turns.length
      ? [
          {
            key: "tide",
            name: "Tide",
            unit: "metres",
            whole: <TideCurve turns={turns} times={times} />,
          },
        ]
      : []),
    {
      key: "weather",
      name: "Weather",
      unit: "°C",
      className: s.weather(),
      cell: (row) => {
        const weather = row.hour.weather;
        return weather ? (
          <>
            <SkyGlyph weather={weather} size={20} dark={!row.hour.daylight} />
            {weather.air_c == null ? "–" : Math.round(weather.air_c)}
          </>
        ) : (
          dash
        );
      },
    },
    ...(has("rain")
      ? [
          {
            key: "rain",
            name: "Rain",
            unit: "mm an hour",
            cell: (row: SpotRow) => {
              const wet = rowRain(rain, row);
              return wet === null ? (
                dash
              ) : wet < DRY_MM_PER_HOUR ? (
                <span className={s.none()}>0</span>
              ) : wet < 0.1 ? (
                "<0.1"
              ) : (
                wet.toFixed(1)
              );
            },
          },
        ]
      : []),
    ...(has("current")
      ? [
          {
            key: "current",
            name: "Current",
            unit: unitLabel(currentUnits(units)),
            className: s.two(),
            ...(current.note !== null || !current.columns.length
              ? {
                  whole: (
                    <span className={s.note()}>
                      {current.note ?? "No current forecast here"}
                    </span>
                  ),
                }
              : {
                  cell: (_: SpotRow, i: number) => {
                    const reading = current.columns[hours[i].at];
                    return reading ? (
                      <>
                        {reading.speed >= MIN_ARROW_MS && (
                          <Arrow to={reading.towards} />
                        )}
                        {currentFigure(reading.speed, units)}
                      </>
                    ) : (
                      dash
                    );
                  },
                }),
          },
        ]
      : []),
    ...(has("models")
      ? modelsToday.map((model) => {
          const at = new Map(model.points.map((p) => [p.time, p.kn]));
          return {
            key: `model-${model.id}`,
            name: modelName(model.id),
            unit: speed.rowUnitWords,
            cell: (row: SpotRow) => {
              const kn = at.get(row.time);
              return kn === undefined ? dash : speed.bare(kn);
            },
          };
        })
      : []),
  ];

  const say = (row: SpotRow) => {
    const wind = row.hour.wind;
    const taken = standIn(row);
    return [
      clock(row.time),
      wind
        ? `${speed.bare(wind.wind_kn)} ${speed.rowUnitWords}`
        : "no wind forecast",
      wind && `from ${compass(wind.direction_deg)}`,
      !rated
        ? null
        : taken
          ? taken.word
          : row.rating && row.hour.daylight
            ? starsText(row.rating)
            : null,
    ]
      .filter(Boolean)
      .join(", ");
  };
  // One stop for the Tab key: the arrows move along the hours from it.
  const stop = Math.max(on, 0);
  const step = (event: React.KeyboardEvent<HTMLElement>, i: number) => {
    const to = { ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: n - 1 }[
      event.key
    ];
    if (to === undefined || to < 0 || to >= n) return;
    event.preventDefault();
    onHour(times[to]);
    event.currentTarget.parentElement
      ?.querySelector<HTMLElement>(`[data-day-hour="${times[to]}"]`)
      ?.focus();
  };

  return (
    <>
      <div ref={scroller} className={s.scroller()} data-day-graph>
        <div
          className={s.grid()}
          role="group"
          aria-label="Hours"
          style={{
            gridTemplateColumns: `${names}px repeat(${n}, minmax(${least}px, 1fr))`,
            gridTemplateRows: `repeat(${rows.length + 1}, auto)`,
          }}
        >
          {on >= 0 && (
            <span
              className={s.on()}
              style={{ gridColumn: on + 2, gridRow: "1 / -1" }}
              aria-hidden="true"
            />
          )}
          <span
            className={s.name({ className: s.first() })}
            style={{ gridColumn: 1, gridRow: 1 }}
            aria-hidden="true"
          />
          {hours.map(({ row }, i) => (
            <span
              key={row.time}
              className={s.cell({
                className: [
                  s.first(),
                  s.hour(),
                  i === on ? s.hourOn() : undefined,
                ],
              })}
              style={{ gridColumn: i + 2, gridRow: 1 }}
              aria-hidden="true"
            >
              {String(dublinHour(row.time)).padStart(2, "0")}
            </span>
          ))}
          {rows.map((line, r) => (
            <DayLine
              key={line.key}
              line={line}
              at={r + 2}
              hours={hours}
              columns={n}
            />
          ))}
          {hours.map(({ row }, i) => (
            <Pressable
              key={row.time}
              className={s.press()}
              style={{ gridColumn: i + 2, gridRow: "1 / -1" }}
              aria-label={say(row)}
              aria-pressed={i === on}
              tabIndex={i === stop ? 0 : -1}
              onClick={() => onHour(row.time)}
              onKeyDown={(event) => step(event, i)}
              data-day-hour={row.time}
            />
          ))}
        </div>
      </div>
      <div className={s.foot()}>
        <div className={s.adds()} role="group" aria-label="Add rows">
          <span className={s.addsName()} aria-hidden="true">
            Add rows
          </span>
          {(Object.keys(ADDS) as DayRowKey[])
            .filter((key) => canAdd[key])
            .map((key) => (
              <Chip
                key={key}
                pressed={added.includes(key)}
                onClick={() => onAdd(key)}
                data-day-add={key}
              >
                {ADDS[key]}
              </Chip>
            ))}
        </div>
        {modelTabs}
      </div>
    </>
  );
}

function DayLine({
  line,
  at,
  hours,
  columns,
}: {
  line: DayRow;
  at: number;
  hours: readonly { row: SpotRow; at: number }[];
  columns: number;
}) {
  const s = styles();
  return (
    <>
      <span
        className={s.name()}
        style={{ gridColumn: 1, gridRow: at }}
        data-day-row={line.key}
      >
        {line.name}
        {line.unit && <span className={s.unit()}>{line.unit}</span>}
      </span>
      {line.cell
        ? hours.map(({ row }, i) => (
            <span
              key={row.time}
              className={s.cell({ className: line.className ?? s.row() })}
              style={{ gridColumn: i + 2, gridRow: at }}
              aria-hidden="true"
              data-day-cell={line.key}
            >
              {line.cell!(row, i)}
            </span>
          ))
        : line.whole && (
            <span
              className={s.whole()}
              style={{ gridColumn: `2 / span ${columns}`, gridRow: at }}
            >
              {line.whole}
            </span>
          )}
    </>
  );
}

/** The tide across the day's hours, with its high and low waters named. */
function TideCurve({
  turns,
  times,
}: {
  turns: readonly TideTurn[];
  times: readonly number[];
}) {
  const s = styles();
  const n = times.length;
  const heights = turns.map((turn) => turn.height);
  const [low, high] = [Math.min(...heights), Math.max(...heights)];
  const y = (h: number) =>
    TIDE_H - 12 - ((h - low) / Math.max(0.1, high - low)) * (TIDE_H - 32);
  const points = Array.from({ length: n * 4 + 1 }, (_, i) => {
    const h = tideHeightAt(turns, timeAtColumn(times, i / 4));
    return h === null ? null : ([i / 4, y(h)] as const);
  }).filter((p) => p !== null);
  if (points.length < 2)
    return <span className={s.note()}>No tide forecast for this day</span>;
  const line = points.map(([x, h]) => `${x},${h.toFixed(1)}`).join("L");
  return (
    <>
      <svg
        className={s.tide()}
        viewBox={`0 0 ${n} ${TIDE_H}`}
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path
          d={`M${line}L${points.at(-1)![0]},${TIDE_H}L${points[0][0]},${TIDE_H}Z`}
          className="fill-glow-tide/35"
        />
        <path
          d={`M${line}`}
          className="fill-none stroke-glow-tide"
          strokeWidth={2}
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      {turns.map((turn) => {
        const at = columnAt(times, turn.time);
        if (at === null) return null;
        // Held clear of the ends, so its words are never cut there.
        const share = Math.min(Math.max(at / n, 0.09), 0.91);
        return (
          <span
            key={turn.time}
            className={s.turn()}
            style={{
              left: `${share * 100}%`,
              top:
                turn.tide === "high" ? y(turn.height) + 6 : y(turn.height) - 26,
            }}
          >
            {turn.tide === "high" ? "High" : "Low"} {clock(turn.time)} ·{" "}
            {turn.height.toFixed(1)}
          </span>
        );
      })}
    </>
  );
}
