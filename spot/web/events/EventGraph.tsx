/**
 * The day of an event, drawn: the wind as the Spot finder's cards have it
 * (shared/web/WindGraph.tsx), the tide under it as a wave on the same hours, its high and low water written, and a band down
 * both where the event is.
 */
import type { Units } from "../../../force5/src/units";
import {
  WindColumn,
  WindCurves,
  namedBlocks,
  windScale,
} from "../../../shared/web/WindGraph";
import { tv } from "../../../ui/tv";
import { smoothPath } from "../report/report";
import { HOUR, clock, tideCurve, type TideTurn } from "../spot";
import type { EventHour } from "./eventWind";

const styles = tv({
  slots: {
    base: "relative grid gap-2",
    band: "absolute -inset-y-1 rounded-control bg-ink/8",
    wind: "relative grid auto-cols-fr grid-flow-col",
    block: "group/block relative flex min-w-0 flex-col gap-1 text-center",
    tide: "relative h-20 text-glow-tide-ink",
    wave: "absolute inset-0 size-full overflow-hidden rounded-b-mark",
    turn: "absolute text-label font-medium whitespace-nowrap text-ink tabular-nums",
    high: "top-0",
    low: "bottom-0.5",
  },
});

/** The wave's own height, and the room over and under it for its words. */
const WAVE = { height: 80, head: 22, foot: 24 };
/** How near an end a turn's words stand against it, not centred on the turn. */
const EDGE = 0.14;

/** The high and low waters the graph has room to name: those in its hours. */
export function turnsIn(
  turns: readonly TideTurn[],
  hours: readonly EventHour[],
): TideTurn[] {
  const [from, to] = spanOf(hours);
  return turns.filter((turn) => turn.time >= from && turn.time <= to);
}

/** From the left edge of the first hour's column to the right of the last's. */
function spanOf(hours: readonly EventHour[]): [number, number] {
  const last = hours.length - 1;
  const step = (i: number) =>
    (hours[i + 1]?.time ?? NaN) - (hours[i]?.time ?? NaN) || HOUR;
  return [
    hours[0].time - step(0) / 2,
    hours[last].time + step(Math.max(0, last - 1)) / 2,
  ];
}

/**
 * How far across the graph a time is, 0 to 1: each hour is at the middle of
 * its column, whether the next is one hour on or three.
 */
export function acrossOf(hours: readonly EventHour[]) {
  const [from, to] = spanOf(hours);
  const n = hours.length;
  const points = [
    [from, 0],
    ...hours.map((h, i) => [h.time, (i + 0.5) / n]),
    [to, 1],
  ];
  return (time: number) => {
    const i = Math.min(
      points.length - 1,
      Math.max(
        1,
        points.findIndex(([at]) => at >= time),
      ),
    );
    const [[a, x], [b, z]] = [points[i - 1], points[i]];
    return x + ((z - x) * (time - a)) / (b - a);
  };
}

export function EventGraph({
  hours,
  turns,
  units,
  said,
}: {
  hours: readonly EventHour[];
  turns: readonly TideTurn[];
  units: Units;
  /** The whole of it in words, for a screen reader. */
  said: string;
}) {
  const s = styles();
  const first = hours.findIndex((h) => h.on);
  const after = first + hours.filter((h) => h.on).length;
  const named = namedBlocks(hours.length, -1);
  const y = windScale(hours);
  const across = acrossOf(hours);
  const curve = tideCurve(turns, ...spanOf(hours));
  const heights = curve.map((p) => p.height);
  const [low, high] = [Math.min(...heights), Math.max(...heights)];
  const { height, head, foot } = WAVE;
  const line = smoothPath(
    curve.map((p) => [
      across(p.time) * 1000,
      head + ((high - p.height) / (high - low || 1)) * (height - head - foot),
    ]),
  );
  const ends = [curve[0], curve[curve.length - 1]];
  return (
    <div className={s.base()} role="img" aria-label={said} data-event-graph>
      <i
        className={s.band()}
        style={{
          left: `${(first / hours.length) * 100}%`,
          width: `${((after - first) / hours.length) * 100}%`,
        }}
      />
      <div className={s.wind()}>
        <WindCurves hours={hours} />
        {hours.map((hour, i) => (
          <div
            key={hour.time}
            className={s.block()}
            data-on={hour.on || undefined}
          >
            <WindColumn
              hour={hour}
              y={y}
              units={units}
              name={clock(hour.time).slice(0, 2)}
              named={named[i]}
              marked={hour.on}
            />
          </div>
        ))}
      </div>
      {curve.length > 1 && (
        <div className={s.tide()} data-event-tide>
          <svg
            className={s.wave()}
            viewBox={`0 0 1000 ${height}`}
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <path
              d={`${line}L${across(ends[1].time) * 1000},${height}L${across(ends[0].time) * 1000},${height}Z`}
              fill="currentColor"
              opacity={0.22}
            />
            <path
              d={line}
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              vectorEffect="non-scaling-stroke"
            />
          </svg>
          {turnsIn(turns, hours).map((turn) => {
            const x = across(turn.time);
            return (
              <span
                key={turn.time}
                className={s.turn({
                  className: turn.tide === "high" ? s.high() : s.low(),
                })}
                style={
                  x < EDGE
                    ? { left: 4 }
                    : x > 1 - EDGE
                      ? { right: 4 }
                      : { left: `${x * 100}%`, transform: "translateX(-50%)" }
                }
              >
                {turn.tide === "high" ? "High" : "Low"} {clock(turn.time)},{" "}
                {turn.height.toFixed(1)} m
              </span>
            );
          })}
        </div>
      )}
    </div>
  );
}
