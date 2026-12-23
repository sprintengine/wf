/**
 * The forecast under the full chart's strip of hours, for the spot or the
 * point chosen on the chart (src/ScrubBar.tsx): a column for every third
 * hour, standing under that hour's figure and sliding with it, and a row for
 * each reading the place has. The hour's stars, the wind's bearing, the wind
 * and the gust on the map's own wind colours, the sea's height, the sky and
 * the air, and along the foot the tide's curve with its high and low waters.
 * A point off a spot has the wind's rows alone. The hours after dark are
 * dimmed, and the hours' own line is plain: the table says the rest.
 *
 * The rows are named by the site's glyphs in a gutter at the strip's left
 * end (`StripTableKey`), which stands still while the columns slide.
 */
import type { ReactNode } from "react";
import { ReadingGlyph, type Reading } from "../shared/web/readingGlyphs";
import { windCss } from "../force5/src/weather";
import {
  speedShort,
  unitLabel,
  waveFigure,
  type Units,
  type WaveUnits,
} from "../force5/src/units";
import type { Readings } from "./finder/useReadings";
import { WindArrow } from "./glyphs";
import type { PlaceHour } from "./ratings";
import { clock } from "./strip";
import { nearestIndex, type Notch } from "./stripHours";
import { tideHeight } from "./stripWind";
import WeatherGlyph from "./WeatherGlyph";
import * as mapCopy from "../copy/map";

const HOUR = 3600000;

/** Where the strip has laid its hours, for what stands under them. */
export interface StripGeometry {
  /** A time's place along the strip's content, in pixels. */
  x: (time: number) => number;
  /** The content's whole width. */
  width: number;
  hourPx: number;
  /** The strip's notches: every hour, each third with its figure. */
  marks: readonly Notch[];
}

/** What the table reads of one place, a value for each of the strip's columns. */
export interface StripTableData {
  /** The columns' times. */
  times: readonly number[];
  hours: readonly PlaceHour[];
  /** The sky, the air, the sea and the tide, where the place has them: a named spot. */
  readings: Readings | null;
  units: Units;
  waveUnits: WaveUnits;
}

type Row = "stars" | "from" | "wind" | "gust" | "sea" | "sky" | "air" | "tide";
const ROW_H: Record<Row, number> = {
  stars: 24,
  from: 20,
  wind: 24,
  gust: 24,
  sea: 22,
  sky: 24,
  air: 20,
  tide: 54,
};
/** The row's glyph in the gutter; the gust has its own, and the air its unit. */
const ROW_GLYPH: Partial<Record<Row, Reading>> = {
  stars: "stars",
  from: "direction",
  wind: "wind",
  sea: "waves",
  sky: "sky",
  tide: "tide",
};

const some = <T,>(values: readonly (T | null | undefined)[] | undefined) =>
  !!values?.some((value) => value !== null && value !== undefined);

/** The rows the place has something for, top to bottom. */
export function tableRows(data: StripTableData): Row[] {
  const { hours, readings } = data;
  const rows: Row[] = [];
  if (hours.some((hour) => hour.rating)) rows.push("stars");
  if (hours.some((hour) => hour.from !== null)) rows.push("from");
  if (hours.some((hour) => hour.windKn !== null)) rows.push("wind");
  if (hours.some((hour) => hour.gustKn !== null)) rows.push("gust");
  if (some(readings?.sea)) rows.push("sea");
  if (some(readings?.sky)) rows.push("sky");
  if (some(readings?.air)) rows.push("air");
  if ((readings?.tides.length ?? 0) >= 2) rows.push("tide");
  return rows;
}

/** The gust: one streak of the wind run on ahead of the others, to a point. */
function GustGlyph() {
  return (
    <svg
      width={14}
      height={14}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <title>{mapCopy.gust}</title>
      <path d="M3 7h7M3 12h17M16 8l4 4-4 4M3 17h5" />
    </svg>
  );
}

/** The glyphs that name the rows, at the strip's left end, the wind's and the sea's with their units. */
export function StripTableKey({
  rows,
  units,
  waveUnits,
}: {
  rows: readonly Row[];
  units: Units;
  waveUnits: WaveUnits;
}) {
  const unit: Partial<Record<Row, string>> = {
    wind: unitLabel(units),
    sea: waveUnits,
  };
  return (
    <div className="st-key" aria-hidden="true">
      {rows.map((row) => (
        <span key={row} style={{ height: ROW_H[row] }} data-row={row}>
          {ROW_GLYPH[row] ? (
            <ReadingGlyph of={ROW_GLYPH[row]} size={14} />
          ) : row === "gust" ? (
            <GustGlyph />
          ) : (
            "°C"
          )}
          {unit[row] && <small>{unit[row]}</small>}
        </span>
      ))}
    </div>
  );
}

/** The tide's row: its curve over the hours, filled, and each water's time and height. */
function TideRow({
  data,
  g,
  first,
  last,
}: {
  data: StripTableData;
  g: StripGeometry;
  first: number;
  last: number;
}) {
  const tides = data.readings?.tides ?? [];
  const heights = tides.map((tide) => tide.height);
  const low = Math.min(...heights);
  const high = Math.max(...heights);
  const h = ROW_H.tide;
  /** The curve keeps the row's lower part: the waters' words stand over it. */
  const y = (height: number) =>
    h - 4 - ((height - low) / Math.max(0.1, high - low)) * (h - 26);
  const points: string[] = [];
  let from: number | null = null;
  let to = 0;
  for (let t = first; t <= last; t += HOUR / 4) {
    const height = tideHeight(tides, t);
    if (height === null) continue;
    from ??= g.x(t);
    to = g.x(t);
    points.push(`${to.toFixed(1)} ${y(height).toFixed(1)}`);
  }
  if (from === null) return <div className="st-row" style={{ height: h }} />;
  return (
    <div className="st-row st-tide" style={{ height: h }} data-row="tide">
      <svg width={g.width} height={h} aria-hidden="true">
        <path
          className="st-tide-fill"
          d={`M${from} ${h}L${points.join("L")}L${to} ${h}Z`}
        />
        <path className="st-tide-line" d={`M${points.join("L")}`} />
      </svg>
      {tides.map((tide) => {
        const time = Date.parse(tide.time);
        if (time < first || time > last) return null;
        return (
          <span
            key={tide.time}
            className="st-water"
            style={{ left: g.x(time) }}
            data-kind={tide.kind}
          >
            {clock(time)} <b>{tide.height.toFixed(1)} m</b>
          </span>
        );
      })}
    </div>
  );
}

/** The table's rows, laid along the strip's content under its hours. */
export function StripTable({
  data,
  rows,
  g,
}: {
  data: StripTableData;
  rows: readonly Row[];
  g: StripGeometry;
}) {
  const { times, hours, readings, units, waveUnits } = data;
  const first = times[0] ?? 0;
  const last = times[times.length - 1] ?? first;
  /** Every third hour, each with the strip's column nearest it. */
  const columns = g.marks.flatMap((mark) => {
    if (mark.kind === "hour") return [];
    const at = nearestIndex(times, mark.time);
    return at >= 0 && Math.abs(times[at] - mark.time) <= HOUR * 1.5
      ? [{ time: mark.time, at }]
      : [];
  });
  const width = g.hourPx * 3;
  const cells = (row: Row, cell: (at: number) => ReactNode) => (
    <div
      key={row}
      className="st-row"
      style={{ height: ROW_H[row] }}
      data-row={row}
    >
      {columns.map(({ time, at }) => {
        const content = cell(at);
        return content === null ? null : (
          <span
            key={time}
            className="st-cell"
            style={{ left: g.x(time), width }}
            data-dark={hours[at]?.daylight === false ? "" : undefined}
          >
            {content}
          </span>
        );
      })}
    </div>
  );
  const speed = (kn: number | null | undefined) =>
    kn === null || kn === undefined ? null : (
      <b className="st-wind" style={{ background: windCss(kn) }}>
        {speedShort(kn, units)}
      </b>
    );
  return (
    <div className="strip-table" style={{ width: g.width }} data-strip-table>
      {rows.map((row) => {
        switch (row) {
          case "stars":
            return cells(row, (at) => {
              const hour = hours[at];
              // A lit hour that earns none says so; the dark has no stars to say.
              if (!hour?.daylight || !hour.rating) return null;
              const stars = hour.rating.stars;
              return (
                <b className="st-stars" data-stars={stars}>
                  {stars}
                </b>
              );
            });
          case "from":
            return cells(row, (at) => {
              const from = hours[at]?.from;
              return from === null || from === undefined ? null : (
                <WindArrow from={from} size={14} />
              );
            });
          case "wind":
            return cells(row, (at) => speed(hours[at]?.windKn));
          case "gust":
            return cells(row, (at) => speed(hours[at]?.gustKn));
          case "sea":
            return cells(row, (at) => {
              const sea = readings?.sea[at];
              return sea ? waveFigure(sea.height, waveUnits) : null;
            });
          case "sky":
            return cells(row, (at) => {
              const sky = readings?.sky[at];
              return sky ? (
                <WeatherGlyph
                  weather={sky}
                  size={18}
                  dark={hours[at]?.daylight === false}
                />
              ) : null;
            });
          case "air":
            return cells(row, (at) => {
              const air = readings?.air[at];
              return air === null || air === undefined
                ? null
                : `${Math.round(air)}°`;
            });
          case "tide":
            return (
              <TideRow key={row} data={data} g={g} first={first} last={last} />
            );
        }
      })}
    </div>
  );
}
