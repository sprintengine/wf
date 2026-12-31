/**
 * What Force 5 is made of, as a picture: the next fifteen days left to right,
 * for the wind and for the waves, each stretch in the squares of the forecast
 * that it comes from. The nearer the day, the smaller the squares
 * (force5/src/lead.ts for the wind, `WAVE_SOURCE_PREFERENCE` in
 * force5/src/waves.ts for the waves).
 */
import { tv } from "../../../ui/tv";
import { useWidth } from "../useWidth";

const styles = tv({
  slots: {
    card: "grid gap-5 rounded-surface bg-sunken on-card p-4 wide:p-5",
    row: "grid gap-1.5",
    title: "font-body text-body font-medium text-ink-2",
    parts: "flex gap-1.5",
    part: "grid min-w-max content-start gap-1",
    strip: "block h-14 w-0 min-w-full rounded-mark",
    name: "font-body text-label font-medium text-ink max-wide:text-caption",
    days: "font-body text-label text-ink-muted tabular-nums max-wide:text-caption",
  },
});

interface Part {
  name: string;
  /** The day it runs to. */
  to: number;
  /** Its squares, in pixels: the finer the forecast, the smaller. */
  cell: number;
}
const WIND: readonly Part[] = [
  { name: "HARMONIE", to: 2.5, cell: 4 },
  { name: "ECMWF", to: 15, cell: 14 },
];
const WAVES: readonly Part[] = [
  { name: "Met Office", to: 2.5, cell: 4 },
  { name: "SWAN", to: 6, cell: 5.6 },
  { name: "IBI", to: 10, cell: 7 },
  { name: "ECMWF", to: 15, cell: 14 },
];
const WIND_FILL = [
  "fill-wind-k05",
  "fill-wind-k09",
  "fill-wind-k10",
  "fill-wind-k15",
  "fill-wind-k20",
  "fill-wind-k25",
] as const;
const WAVE_FILL = [
  "fill-wave-stars-1",
  "fill-wave-stars-2",
  "fill-wave-stars-3",
  "fill-wave-stars-4",
  "fill-wave-stars-5",
] as const;
const HIGH = 56;

/** Weather going by, from 0 to 1: made up, the same for every reader. */
const weather = (x: number, y: number, seed: number) =>
  0.5 +
  0.28 * Math.sin(x / 47 + seed + y / 38) +
  0.22 * Math.sin(x / 19 - y / 15 + seed * 2);

export function Detail() {
  const s = styles();
  const [ref, width] = useWidth<HTMLDivElement>(700);
  return (
    <div ref={ref} className={s.card()} data-force5-days>
      <Row title="Wind" parts={WIND} fills={WIND_FILL} width={width} seed={1} />
      <Row
        title="Waves"
        parts={WAVES}
        fills={WAVE_FILL}
        width={width}
        seed={4}
      />
    </div>
  );
}

function Row({
  title,
  parts,
  fills,
  width,
  seed,
}: {
  title: string;
  parts: readonly Part[];
  fills: readonly string[];
  width: number;
  seed: number;
}) {
  const s = styles();
  return (
    <div className={s.row()}>
      <span className={s.title()}>{title}</span>
      <div className={s.parts()}>
        {parts.map((part, i) => {
          const from = i ? parts[i - 1].to : 0;
          const x0 = (from / 15) * width;
          const wide = ((part.to - from) / 15) * width;
          const { cell } = part;
          const squares = [];
          for (let x = 0; x < wide; x += cell)
            for (let y = 0; y < HIGH; y += cell) {
              const v = weather(x0 + x + cell / 2, y + cell / 2, seed);
              const n = Math.floor(v * fills.length);
              squares.push(
                <rect
                  key={`${x} ${y}`}
                  className={fills[Math.max(0, Math.min(fills.length - 1, n))]}
                  x={x}
                  y={y}
                  width={cell - 0.7}
                  height={cell - 0.7}
                />,
              );
            }
          return (
            <div
              key={part.name}
              className={s.part()}
              style={{ flex: `${part.to - from} 1 0` }}
            >
              <svg
                className={s.strip()}
                viewBox={`0 0 ${wide.toFixed(1)} ${HIGH}`}
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                {squares}
              </svg>
              <span className={s.name()}>{part.name}</span>
              <span className={s.days()}>
                {i ? `to day ${part.to}` : "2½ days"}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
