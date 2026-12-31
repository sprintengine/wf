/**
 * Every rating at once: a grid of small squares, two readings across and up,
 * each square in the colour of the stars that the two get together. The
 * square under the pointer is read out beside it, with the numbers that the
 * edges of the picture stand at.
 */
import { useState, type PointerEvent, type ReactNode } from "react";
import { Card } from "../../../ui";
import { tv } from "../../../ui/tv";
import { useWidth } from "../useWidth";
import { GREEN, PINK } from "./Patches";

const styles = tv({
  slots: {
    card: "grid gap-5 wide:grid-cols-5 wide:gap-6",
    plot: "min-w-0 wide:col-span-3",
    picture: "block cursor-crosshair select-none",
    tick: "fill-ink-muted font-body text-caption tabular-nums",
    axis: "fill-ink-2 font-body text-label font-medium",
    quiet: "fill-ink-muted font-body text-label font-medium",
    loud: "fill-ink-inverse font-body text-label font-semibold",
    ring: "pointer-events-none fill-none stroke-ink",
    side: "flex min-w-0 flex-col gap-5 wide:col-span-2 wide:justify-center",
    key: "grid gap-1.5",
    keyRow: "flex gap-1",
    keyEnds: "flex justify-between font-body text-label text-ink-muted",
    facts: "m-0 grid gap-2 border-0 border-t border-line pt-4",
    fact: "flex items-baseline justify-between gap-3 font-body text-body",
    term: "text-ink-2",
    figure: "m-0 font-semibold whitespace-nowrap text-ink tabular-nums",
  },
});

const LEFT = 26;
const RIGHT = 8;
const FOOT = 38;

export interface GridLabel {
  text: string;
  /** Its middle, in columns and rows from the bottom left. */
  col: number;
  row: number;
  /** The columns it has to fit in. */
  cols: number;
  /** On the five-star squares, not the grey. */
  loud?: boolean;
}

export interface Tick {
  /** The middle of the column or row it names. */
  at: number;
  text: string;
}

export function StarGrid({
  cols,
  rows,
  stars,
  waves = false,
  across,
  up,
  colTicks,
  rowTicks,
  labels,
  start,
  label,
  readout,
  facts,
}: {
  cols: number;
  rows: number;
  /** The stars of a square, from the bottom left; null for no square. */
  stars: (col: number, row: number) => number | null;
  waves?: boolean;
  across: string;
  up: string;
  colTicks: readonly Tick[];
  rowTicks: readonly Tick[];
  labels: readonly GridLabel[];
  /** The square read out before the reader has pointed at one. */
  start: readonly [number, number];
  /** What the picture says, for a reader who cannot see it. */
  label: string;
  readout: (col: number, row: number) => ReactNode;
  facts: readonly (readonly [string, string])[];
}) {
  const s = styles();
  const fills = waves ? GREEN : PINK;
  const [ref, width] = useWidth<HTMLDivElement>(420, 200);
  const [chosen, setChosen] = useState<readonly [number, number]>(start);
  const cell = (width - LEFT - RIGHT) / cols;
  const H = cell * rows;
  const top = 18;
  const X = (col: number) => LEFT + col * cell;
  const Y = (row: number) => top + H - (row + 1) * cell;

  const paths: string[] = fills.map(() => "");
  for (let c = 0; c < cols; c++)
    for (let r = 0; r < rows; r++) {
      const n = stars(c, r);
      if (n === null) continue;
      const side = (cell - 1).toFixed(2);
      paths[n] +=
        `M${X(c).toFixed(1)} ${Y(r).toFixed(1)}h${side}v${side}h-${side}z`;
    }

  const point = (event: PointerEvent<SVGSVGElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const c = Math.floor((event.clientX - box.left - LEFT) / cell);
    const r = Math.floor((top + H - (event.clientY - box.top)) / cell);
    if (c < 0 || c >= cols || r < 0 || r >= rows) return;
    if (stars(c, r) !== null) setChosen([c, r]);
  };

  return (
    <Card className={s.card()}>
      <div className={s.plot()} ref={ref}>
        <svg
          className={s.picture()}
          width={width}
          height={top + H + FOOT}
          role="img"
          aria-label={label}
          onPointerMove={point}
          onPointerDown={point}
          data-star-grid={waves ? "waves" : "wind"}
        >
          {fills.map((fill, n) => (
            <path
              key={fill}
              className={fill}
              d={paths[n]}
              data-grid-stars={n}
            />
          ))}
          {rowTicks.map((tick) => (
            <text
              key={tick.text}
              className={s.tick()}
              x={LEFT - 6}
              y={Y(tick.at) + cell / 2 + 4}
              textAnchor="end"
            >
              {tick.text}
            </text>
          ))}
          {colTicks.map((tick) => (
            <text
              key={tick.text}
              className={s.tick()}
              x={X(tick.at) + cell / 2}
              y={top + H + 14}
              textAnchor="middle"
            >
              {tick.text}
            </text>
          ))}
          <text className={s.axis()} x={0} y={11}>
            {up}
          </text>
          <text
            className={s.axis()}
            x={width - RIGHT}
            y={top + H + 32}
            textAnchor="end"
          >
            {across}
          </text>
          {labels
            .filter(({ text, cols: room }) => text.length * 6.4 < room * cell)
            .map((at) => {
              // Cleared of the lines between the squares, to be read.
              const wide = at.text.length * 6.4 + 8;
              return (
                <g key={at.text} className="pointer-events-none">
                  <rect
                    className={fills[at.loud ? 5 : 0]}
                    x={X(at.col) - wide / 2}
                    y={Y(at.row) + cell / 2 - 9}
                    width={wide}
                    height={18}
                  />
                  <text
                    className={at.loud ? s.loud() : s.quiet()}
                    x={X(at.col)}
                    y={Y(at.row) + cell / 2 + 4}
                    textAnchor="middle"
                  >
                    {at.text}
                  </text>
                </g>
              );
            })}
          <rect
            className={s.ring()}
            x={X(chosen[0]) - 2.5}
            y={Y(chosen[1]) - 2.5}
            width={cell + 4}
            height={cell + 4}
            rx={3}
            strokeWidth={2}
          />
        </svg>
      </div>
      <div className={s.side()}>
        <div data-grid-readout>{readout(...chosen)}</div>
        <dl className={s.facts()}>
          {facts.map(([term, figure]) => (
            <div key={term} className={s.fact()}>
              <dt className={s.term()}>{term}</dt>
              <dd className={s.figure()}>{figure}</dd>
            </div>
          ))}
        </dl>
        <div className={s.key()} aria-hidden="true">
          <div className={s.keyRow()}>
            {fills.map((fill) => (
              <svg key={fill} className="h-3 w-0 min-w-0 flex-1 rounded-mark">
                <rect className={fill} width="100%" height="100%" />
              </svg>
            ))}
          </div>
          <div className={s.keyEnds()}>
            <span>No stars</span>
            <span>Five stars</span>
          </div>
        </div>
      </div>
    </Card>
  );
}
