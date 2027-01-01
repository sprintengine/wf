/**
 * A day's wind, an hour a column: the wind as an area in its own colours, the
 * gusts as a fainter one behind it, a figure for each, the hour's stars as a
 * strip in theirs, and the hour. On the Spot finder's cards
 * (src/finder/SpotCard.tsx), where a column is pressed, and on an event's page
 * (spot/web/events/EventGraph.tsx), where the event's own hours are marked.
 */
import { useId } from "react";
import { speedShort, type Units } from "../../force5/src/units";
import { windCss } from "../../force5/src/windCss";
import { tv } from "../../ui/tv";
import { areaPath } from "./paths";

const styles = tv({
  slots: {
    curves:
      "pointer-events-none absolute inset-x-0 top-0 h-24 w-full overflow-hidden rounded-b-mark",
    gusts: "opacity-25",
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
  },
});

export interface WindGraphHour {
  time: number;
  /** In knots; null where there is none forecast. */
  kn: number | null;
  gust: number | null;
  /** 0 to 5. */
  stars: number;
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

/** The most columns that each have room for their figures. */
export const ALL_NAMED = 12;

/**
 * Which of a day's columns have their hour and figures written: all of a short
 * day's, every second of a long one's. The hour shown (`on`, -1 with none)
 * always has its own, and the two beside it then give way.
 */
export function namedBlocks(count: number, on: number): boolean[] {
  return Array.from({ length: count }, (_, i) =>
    count <= ALL_NAMED || i === on
      ? true
      : i % 2 === 0 && (on < 0 || Math.abs(i - on) > 1),
  );
}

/** How far down the graph a speed stands, in pixels. */
export function windScale(hours: readonly WindGraphHour[]) {
  const top = Math.max(
    LEAST_TOP_KN,
    ...hours.map((h) => Math.max(h.kn ?? 0, h.gust ?? 0)),
  );
  const { height, head, foot } = GRAPH;
  return (kn: number) => height - foot - (kn / top) * (height - head - foot);
}

/** The two areas, behind the columns. */
export function WindCurves({ hours }: { hours: readonly WindGraphHour[] }) {
  const s = styles();
  const id = useId();
  const fill = `url(#${id})`;
  const { height } = GRAPH;
  const y = windScale(hours);
  // Each hour's reading at the middle of its column, the first and the last
  // carried on to the graph's edges.
  const width = hours.length * COLUMN;
  const xs = [0, ...hours.map((_, i) => (i + 0.5) * COLUMN), width];
  const area = (values: (number | null)[]) =>
    areaPath(xs, [values[0], ...values, values[values.length - 1]], y, height);
  return (
    <svg
      className={s.curves()}
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <linearGradient id={id} gradientUnits="userSpaceOnUse" x1={0} x2={width}>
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
        fill={fill}
      />
      <path d={area(hours.map((h) => h.kn))} fill={fill} />
    </svg>
  );
}

/** What is over the areas in one hour's column: its figures, stars and name. */
export function WindColumn({
  hour: { kn, gust, stars },
  y,
  units,
  name,
  named,
  shown = false,
  marked = shown,
}: {
  hour: WindGraphHour;
  y: (kn: number) => number;
  units: Units;
  /** The hour as it is written under the column. */
  name: string;
  /** Whether its figures and its name are written. */
  named: boolean;
  /** The hour shown, with a line down it. */
  shown?: boolean;
  /** Whether its name stands out: the hour shown, or an event's own. */
  marked?: boolean;
}) {
  const s = styles();
  return (
    <>
      <span className={s.plot()}>
        {shown && <i className={s.line()} />}
        {named && kn === null && (
          <span className={s.figure({ className: s.none() })}>–</span>
        )}
        {named && gust !== null && (
          <span
            className={s.figure({
              className: [s.gust(), shown ? s.gustOn() : undefined],
            })}
            style={{ bottom: GRAPH.height - y(Math.max(gust, kn ?? 0)) + 1 }}
            data-block-gust
          >
            {speedShort(gust, units)}
          </span>
        )}
        {named && kn !== null && (
          <span
            className={s.figure({
              className: [s.speed(), kn >= DEEP_KN ? s.speedDeep() : undefined],
            })}
            style={{
              top: y(kn) + 4,
              background: shown ? windCss(kn) : undefined,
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
      <span className={s.hour({ className: marked ? s.hourOn() : undefined })}>
        {named && name}
      </span>
    </>
  );
}
