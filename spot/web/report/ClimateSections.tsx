/**
 * The spot page's History tab: what an average month is like here. How many
 * days it blows, how high the waves are and how often long swell
 * comes, each as one bar a month with its figure on it, and where the wind
 * and the waves come from. Static numbers from Copernicus Marine's records of
 * the past (spot/web/report/climate.ts).
 */
import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { unitLabel, type Units } from "../../../force5/src/units";
import { windCss } from "../../../force5/src/windCss";
import { tv } from "../../../ui/tv";
import { windSay } from "../spot";
import { useWidth } from "../useWidth";
import {
  COMPASS16,
  MONTHS,
  WIND_EDGES,
  climatePath,
  longSwell,
  parseClimate,
  percent,
  type Climate,
  type ClimateWaves,
} from "./climate";
import { useHeights } from "./said";

const styles = tv({
  slots: {
    section: "pt-5",
    head: "mb-3.5 flex flex-wrap items-center justify-between gap-2.5",
    h2: "m-0 font-body text-lead font-semibold text-ink",
    pair: "grid gap-3 rail:grid-cols-detail",
    card: "min-w-0 rounded-surface bg-sunken on-card p-4 wide:px-5",
    cardTop: "mb-3 flex flex-wrap items-center justify-between gap-2.5",
    h3: "m-0 font-body text-prose font-semibold text-ink",
    note: "m-0 font-body text-body text-ink-muted",
    chart: "block w-full",
    // The floating card: the rating card's look (ui/RatingTip.tsx).
    tip: "pointer-events-none fixed z-dialog rounded-surface bg-ground px-3.5 py-3 text-left text-ink shadow-float dark:ring-1 dark:ring-line",
    tipHead: "m-0 font-body text-body font-semibold",
    tipText: "m-0 font-body text-body text-ink-2 tabular-nums",
  },
});
const s = styles();

// Chart text and lines, as the spot page's graph draws them.
const TICK = "fill-ink-muted font-body text-caption";
const GRID = "stroke-line";
const HIT = "fill-transparent hover:fill-ink/5";

/* ------------------------------------------------------------------ data */

const cache = new Map<string, Promise<Climate | null>>();

function loadClimate(id: string): Promise<Climate | null> {
  let p = cache.get(id);
  if (!p) {
    p = fetch(`${import.meta.env.BASE_URL}${climatePath(id)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        const c = parseClimate(json);
        return c && c.id === id ? c : null;
      })
      .catch(() => null);
    cache.set(id, p);
  }
  return p;
}

/** Undefined while it is read, null for a spot with none. */
function useClimate(id: string): Climate | null | undefined {
  const [climate, setClimate] = useState<Climate | null>();
  useEffect(() => {
    let live = true;
    setClimate(undefined);
    void loadClimate(id).then((c) => live && setClimate(c));
    return () => {
      live = false;
    };
  }, [id]);
  return climate;
}

/**
 * Whether the place is sheltered water, which the open sea's waves do not
 * reach (its year has no waves: a lake, a lough, the inside of a harbour):
 * null while its year is read, and false with no year to read (`id` null,
 * or no file), so the week shows its waves as before.
 */
export function useSheltered(id: string | null): boolean | null {
  const [known, setKnown] = useState<{ id: string; sheltered: boolean } | null>(
    null,
  );
  useEffect(() => {
    if (id === null) return;
    let live = true;
    void loadClimate(id).then(
      (c) => live && setKnown({ id, sheltered: c?.sheltered ?? false }),
    );
    return () => {
      live = false;
    };
  }, [id]);
  if (id === null) return false;
  return known?.id === id ? known.sheltered : null;
}

/* ------------------------------------------------------------- the card */

interface Tip {
  title: string;
  text: string;
  x: number;
  y: number;
}
type ShowTip = (tip: Tip | null) => void;
const TipContext = createContext<ShowTip>(() => {});

const TIP_GAP = 14;
const TIP_MARGIN = 12;

function TipCard({ tip }: { tip: Tip }) {
  const ref = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState<{ left: number; top: number } | null>(
    null,
  );
  useLayoutEffect(() => {
    const box = ref.current;
    if (!box) return;
    const w = box.offsetWidth;
    const h = box.offsetHeight;
    let left = tip.x + TIP_GAP;
    let top = tip.y + TIP_GAP;
    if (left + w > window.innerWidth - TIP_MARGIN) left = tip.x - w - TIP_GAP;
    if (top + h > window.innerHeight - TIP_MARGIN) top = tip.y - h - TIP_GAP;
    setPlace({
      left: Math.max(TIP_MARGIN, left),
      top: Math.max(TIP_MARGIN, top),
    });
  }, [tip]);
  return createPortal(
    <div
      ref={ref}
      className={s.tip()}
      role="status"
      data-climate-tip
      style={place ?? { left: -9999, top: 0 }}
    >
      <p className={s.tipHead()}>{tip.title}</p>
      <p className={s.tipText()}>{tip.text}</p>
    </div>,
    document.body,
  );
}

/* --------------------------------------------------------------- charts */

const PLOT_H = 236;
const AXIS_B = 22;

function monthLabel(i: number, column: number) {
  return column >= 44 ? MONTHS[i].slice(0, 3) : MONTHS[i][0];
}

/** A slice of a circle about (c, c), from its centre, between two bearings. */
function wedge(c: number, r: number, from: number, to: number) {
  const at = (deg: number) => {
    const t = (deg * Math.PI) / 180;
    return `${c + r * Math.sin(t)},${c - r * Math.cos(t)}`;
  };
  return `M${c},${c}L${at(from)}A${r},${r} 0 0 1 ${at(to)}Z`;
}

/** Where it comes from: a wedge for each sixteenth of the compass. */
function Rose({
  rose,
  label,
  what,
  fill,
  color,
}: {
  /** Per sixteenth from north, thousandths of the time. */
  rose: number[];
  label: string;
  /** "Wind" or "Waves", for the card: "Wind from the SW". */
  what: string;
  fill?: string;
  color?: string;
}) {
  const show = useContext(TipContext);
  const size = PLOT_H;
  const c = size / 2;
  const R = c - 18;
  const most = Math.max(...rose, 1);
  return (
    <svg
      className="mx-auto block"
      width={size}
      height={size}
      aria-label={label}
    >
      {[1 / 3, 2 / 3, 1].map((f) => (
        <circle
          key={f}
          cx={c}
          cy={c}
          r={R * f}
          className={`fill-none ${GRID}`}
        />
      ))}
      {rose.map((v, i) => {
        const title = `${what} from the ${COMPASS16[i]}`;
        const text = `${percent(v / 1000)} of the time`;
        const at = (e: { clientX: number; clientY: number }) =>
          show({ title, text, x: e.clientX, y: e.clientY });
        return (
          <g key={i}>
            {v > 0 && (
              <path
                d={wedge(c, (v / most) * R, i * 22.5 - 9.5, i * 22.5 + 9.5)}
                className={fill}
                style={color ? { fill: color } : undefined}
              />
            )}
            <path
              d={wedge(c, R + 6, i * 22.5 - 11.25, i * 22.5 + 11.25)}
              className={HIT}
              data-tip-target=""
              role="img"
              aria-label={`${title}: ${text}`}
              onPointerEnter={at}
              onPointerMove={at}
              onPointerDown={at}
              onPointerLeave={() => show(null)}
            />
          </g>
        );
      })}
      {(["N", "E", "S", "W"] as const).map((n, k) => {
        const a = (k * Math.PI) / 2;
        return (
          <text
            key={n}
            x={c + (R + 11) * Math.sin(a)}
            y={c - (R + 11) * Math.cos(a) + 4}
            textAnchor="middle"
            className="pointer-events-none fill-ink font-body text-caption font-semibold"
          >
            {n}
          </text>
        );
      })}
    </svg>
  );
}

/* -------------------------------------------------------------- sections */

/** One figure a month: a bar with its number on it, and no scale to read. */
function Bars({
  values,
  say,
  fill,
  color,
  label,
}: {
  values: number[];
  say: (v: number) => string;
  fill?: string;
  color?: string;
  label: string;
}) {
  const [ref, width] = useWidth<HTMLDivElement>(600);
  const top = Math.max(...values, 0.001);
  const plot = PLOT_H - AXIS_B - 24;
  const col = width / 12;
  const bar = Math.min(44, col * 0.72);
  return (
    <div ref={ref}>
      <svg
        className={s.chart()}
        width={width}
        height={PLOT_H}
        role="img"
        aria-label={`${label}: ${values.map((v, i) => `${MONTHS[i]} ${say(v)}`).join(", ")}`}
      >
        {values.map((v, i) => {
          const h = Math.max(3, (v / top) * plot);
          const x = col * i + (col - bar) / 2;
          const y = 24 + plot - h;
          return (
            <g key={i}>
              <rect
                x={x}
                y={y}
                width={bar}
                height={h}
                rx={4}
                className={fill}
                style={color ? { fill: color } : undefined}
              />
              <text
                x={x + bar / 2}
                y={y - 7}
                textAnchor="middle"
                className="fill-ink font-body text-body font-semibold"
              >
                {say(v)}
              </text>
              <text
                x={x + bar / 2}
                y={PLOT_H - 5}
                textAnchor="middle"
                className={TICK}
              >
                {monthLabel(i, col)}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className={s.card()}>
      <div className={s.cardTop()}>
        <h3 className={s.h3()}>{title}</h3>
      </div>
      {children}
    </div>
  );
}

const total = (r: number[]) => r.reduce((a, b) => a + b, 0);
const whole = (v: number) => String(Math.round(v));
const METRES_PER_FOOT = 0.3048;

function WindSection({ climate, units }: { climate: Climate; units: Units }) {
  // Force's figures are bands of their own; there the knots are clearer.
  const u: Units = units === "bft" ? "kn" : units;
  const days = `Average days a month over ${windSay(WIND_EDGES[0], u)} ${unitLabel(u)}`;
  const from = "Average wind direction";
  const color = windCss(18);
  return (
    <div className={s.pair()} data-climate-wind>
      <Card title={days}>
        <Bars
          values={climate.wind.days}
          say={whole}
          color={color}
          label={days}
        />
      </Card>
      <Card title={from}>
        <Rose
          rose={climate.wind.rose.map(total)}
          label={from}
          what="Wind"
          color={color}
        />
      </Card>
    </div>
  );
}

function WavesSection({ waves }: { waves: ClimateWaves }) {
  const { unit } = useHeights();
  const height = `Average wave height in ${unit === "ft" ? "feet" : "metres"}`;
  const from = "Average wave direction";
  const swell = "Average days a month with powerful swell";
  return (
    <section
      className={s.section()}
      aria-labelledby="history-waves"
      data-climate-waves
    >
      <div className={s.head()}>
        <h2 className={s.h2()} id="history-waves">
          Waves
        </h2>
      </div>
      <div className="grid gap-3">
        <div className={s.pair()}>
          <Card title={height}>
            <Bars
              values={waves.mean.map((m) =>
                unit === "ft" ? m / METRES_PER_FOOT : m,
              )}
              say={(v) => v.toFixed(1)}
              fill="fill-sea-1"
              label={height}
            />
          </Card>
          <Card title={from}>
            <Rose
              rose={waves.rose.map(total)}
              label={from}
              what="Waves"
              fill="fill-sea-1"
            />
          </Card>
        </div>
        <Card title={swell}>
          <Bars
            values={longSwell(waves)}
            say={whole}
            fill="fill-sea-1"
            label={swell}
          />
        </Card>
      </div>
    </section>
  );
}

/** The spot's average year, under the History tab's own heading. */
export function ClimateSections({
  spotId,
  units,
}: {
  spotId: string;
  units: Units;
}) {
  const climate = useClimate(spotId);
  const [tip, setTip] = useState<Tip | null>(null);
  useEffect(() => {
    if (!tip) return;
    const close = () => setTip(null);
    window.addEventListener("scroll", close, { passive: true, capture: true });
    return () => window.removeEventListener("scroll", close, { capture: true });
  }, [tip]);
  if (climate === undefined) return null;
  if (climate === null)
    return <p className={s.note()}>No history for this spot yet</p>;
  return (
    <TipContext.Provider value={setTip}>
      <div data-climate>
        <WindSection climate={climate} units={units} />
        {climate.waves && <WavesSection waves={climate.waves} />}
        {climate.sheltered && (
          <section className={s.section()} data-climate-sheltered>
            <div className={s.head()}>
              <h2 className={s.h2()}>Waves</h2>
            </div>
            <p className={s.note()}>Sheltered from the open sea</p>
          </section>
        )}
      </div>
      {tip && <TipCard tip={tip} />}
    </TipContext.Provider>
  );
}
