/**
 * The wind's stars, to try: a rider on the water, and the wind and the gusts
 * on a slider each. Over each slider is the scale it runs along, in the
 * stars' own colours, so the reader sees the stars of every wind at once, and
 * the rider kneels, flies or falls with it. The stars are rateHour's
 * (force5/src/stars.ts) and so are the scales.
 */
import { useRef, useState, type RefObject } from "react";
import {
  gustStars,
  rateHour,
  starsText,
  windBand,
  windStars,
  type Rider,
} from "../../../force5/src/stars";
import { Slider, StarGlyphs } from "../../../ui";
import { tv } from "../../../ui/tv";
import { useWidth } from "../useWidth";
import { useFrames } from "./useFrames";

export const sceneStyles = tv({
  slots: {
    card: "overflow-hidden rounded-surface bg-sunken on-card",
    head: "flex min-h-16 items-center gap-x-4 gap-y-1.5 px-4 py-3 max-wide:flex-col max-wide:items-start wide:px-5",
    words: "font-body text-prose font-medium text-ink",
    picture: "block w-full select-none",
    controls: "grid gap-5 p-4 wide:p-5",
    control: "grid gap-1.5 font-body text-body font-medium text-ink-2",
    sky: "fill-scene-sky",
    far: "fill-scene-sea-1",
    near: "fill-scene-sea-3",
    foam: "fill-none stroke-scene-foam",
    body: "fill-scene-foam",
    limb: "fill-none stroke-scene-foam",
    wing: "fill-scene-sun",
    edge: "fill-none stroke-scene-foam",
    foil: "fill-none stroke-scene-foam",
    // The scale ends where the slider's thumb does: half a thumb in at the
    // start, and at the end the figure beside the track as well.
    scale: "mr-19.5 ml-2.5 flex h-6 overflow-hidden rounded-control",
    run: "flex min-w-0 items-center justify-center overflow-hidden font-body text-label font-semibold whitespace-nowrap max-wide:text-caption tabular-nums",
  },
});

const RUN = [
  "bg-well text-ink-muted",
  "bg-stars-1 text-ink",
  "bg-stars-2 text-ink",
  "bg-stars-3 text-ink",
  "bg-stars-4 text-ink-inverse",
  "bg-stars-5 text-ink-inverse",
] as const;

/** The strongest wind and gust the reader can set. */
const TOP_KN = 50;

/** The stars of each knot along a slider, as runs in the stars' colours. */
function Scale({
  starsAt,
  light,
  name,
}: {
  starsAt: (kn: number) => number;
  /** What the run with no stars at the start says, where there is one. */
  light?: string;
  name: string;
}) {
  const s = sceneStyles();
  const runs: { stars: number; from: number; knots: number }[] = [];
  // A run is centred on the knots the thumb rests on.
  for (let kn = 0; kn <= TOP_KN; kn++) {
    const stars = starsAt(kn);
    const knots = kn === 0 || kn === TOP_KN ? 0.5 : 1;
    const last = runs.at(-1);
    if (last?.stars === stars) last.knots += knots;
    else runs.push({ stars, from: kn, knots });
  }
  return (
    <div className={s.scale()} aria-hidden="true" data-star-scale={name}>
      {runs.map((run) => (
        <span
          key={run.from}
          className={s.run({ className: RUN[run.stars] })}
          style={{ flex: `${run.knots} 1 0` }}
          data-run={`${run.from}:${run.stars}`}
        >
          {run.stars === 0
            ? run.from === 0
              ? light
              : "Too strong"
            : run.knots >= 4
              ? `${run.stars}★`
              : run.knots >= 2
                ? run.stars
                : null}
        </span>
      ))}
    </div>
  );
}

type Pose = "kneel" | "fly" | "fall";

/** A number from 0 to 1 that is always the same for the same `i`. */
const scatter = (i: number) => {
  const x = Math.sin(i * 127.1 + 11.7) * 43758.5453;
  return x - Math.floor(x);
};
const f = (n: number) => n.toFixed(1);

export function WindScene({ rider }: { rider: Rider }) {
  const s = sceneStyles();
  const band = windBand(rider);
  const [wind, setWind] = useState(() => Math.round(band.sweetLow) + 2);
  const [gusts, setGusts] = useState(() => Math.round(band.sweetLow) + 6);
  // A gust is never under the wind it is a gust of.
  const gust = Math.max(wind, gusts);
  const rated = rateHour(
    { windKn: wind, gustKn: gust, from: null, daylight: true },
    { facing: null },
    rider,
  )!;
  const strong = gust > band.max || rated.session === "too-gusty";
  const words = strong
    ? "The gusts are too strong"
    : wind < band.min
      ? "Too light to get up"
      : rated.stars === 0
        ? "Too strong"
        : rated.potential > rated.stars
          ? "The gusts take stars off"
          : wind > band.sweetHigh
            ? "Stronger than your sweet spot"
            : wind < band.sweetLow
              ? "A bit light"
              : "Your sweet spot";
  const pose: Pose =
    wind < band.min ? "kneel" : rated.stars === 0 ? "fall" : "fly";

  return (
    <section className={s.card()} aria-label="Try a wind" data-try-wind>
      <div className={s.head()} aria-live="polite">
        <StarGlyphs
          stars={rated.stars}
          potential={rated.potential}
          rest="faint"
          size={28}
          label={starsText(rated)}
        />
        <span className={s.words()}>{words}</span>
      </div>
      <Picture wind={wind} gust={gust} pose={pose} words={words} />
      <div className={s.controls()}>
        <label className={s.control()}>
          Wind
          <Scale
            name="wind"
            starsAt={(kn) => Math.round(windStars(kn, band))}
            light="Too light"
          />
          <Slider
            min={0}
            max={TOP_KN}
            value={wind}
            onChange={setWind}
            unit=" kn"
            aria-label="Wind"
            aria-valuetext={`${wind} knots`}
          />
        </label>
        <label className={s.control()}>
          Gusts
          <Scale
            name="gusts"
            starsAt={(kn) =>
              kn > band.max ? 0 : Math.round(gustStars(kn, band))
            }
          />
          <Slider
            min={0}
            max={TOP_KN}
            value={gust}
            onChange={setGusts}
            unit=" kn"
            aria-label="Gusts"
            aria-valuetext={`${gust} knots`}
          />
        </label>
      </div>
    </section>
  );
}

/** The rider from the side, the wind behind them. A gust leans them back. */
function Picture({
  wind,
  gust,
  pose,
  words,
}: {
  wind: number;
  gust: number;
  pose: Pose;
  words: string;
}) {
  const s = sceneStyles();
  const [ref, W] = useWidth<HTMLDivElement>(720);
  const svg = useRef<SVGSVGElement>(null);
  const air = useRef<SVGPathElement>(null);
  const far = useRef<SVGPathElement>(null);
  const near = useRef<SVGPathElement>(null);
  const caps = useRef<SVGPathElement>(null);
  const figure = useRef<SVGGElement>(null);
  const lean = useRef<SVGGElement>(null);
  const loose = useRef<SVGGElement>(null);
  const narrow = W < 520;
  const H = narrow ? 240 : 290;
  const base = H - 74;
  const size = narrow ? 0.95 : 1.2;
  const at = W * (narrow ? 0.42 : 0.46);
  // The wind moves the air by its speed, so a change of wind changes only how
  // fast it goes from here, never where it is.
  const blown = useRef({ t: 0, x: 0 });

  useFrames(svg, (t) => {
    // A gust comes through every five seconds, and goes.
    const puff = Math.max(0, Math.sin((t / 5) * 2 * Math.PI)) ** 2;
    const now = wind + (gust - wind) * puff;
    const step = Math.max(0, t - blown.current.t);
    blown.current = { t, x: blown.current.x + step * now * 11 };

    const chop = Math.min(9, 0.6 + wind * 0.2);
    const sea = (x: number, y: number, k: number) =>
      y +
      chop * k * Math.sin(x / 62 - t * 1.3 * k) +
      chop * 0.45 * k * Math.sin(x / 23 - t * 2.1 + k * 4);
    const fill = (y: number, k: number) => {
      let d = `M0 ${H}`;
      for (let x = 0; x <= W + 8; x += 8) d += `L${x} ${f(sea(x, y, k))}`;
      return `${d}V${H}Z`;
    };
    far.current?.setAttribute("d", fill(base - 12, 0.7));
    near.current?.setAttribute("d", fill(base, 1));

    // The air: a line for each breath, longer and faster as it blows.
    const long = 8 + now * 3.2;
    let lines = "";
    if (now >= 2)
      for (let i = 0; i < (narrow ? 12 : 20); i++) {
        const span = W + 240;
        const x =
          ((scatter(i) * span +
            blown.current.x * (0.7 + 0.6 * scatter(i + 40))) %
            span) -
          200;
        const y = 16 + scatter(i + 80) * (base - 60);
        lines += `M${f(x)} ${f(y)}q${f(long / 2)} ${f(-3 - 3 * puff)} ${f(long)} 0`;
      }
    air.current?.setAttribute("d", lines);
    air.current?.setAttribute("opacity", f(0.25 + 0.45 * puff));

    // White horses, from about fifteen knots.
    let white = "";
    for (let i = 0; i < Math.max(0, Math.min(24, (now - 13) * 1.1)); i++) {
      const x = (scatter(i + 200) * (W + 40) + t * 14) % (W + 40);
      const y = base + 6 + scatter(i + 240) * 58;
      const w = 5 + scatter(i + 280) * 12;
      white += `M${f(x - w)} ${f(y)}q${f(w)} -5 ${f(w * 2)} 0`;
    }
    caps.current?.setAttribute("d", white);

    const y = sea(at, base, 1);
    const roll = 3 * Math.sin(t * 1.7);
    figure.current?.setAttribute(
      "transform",
      pose === "fly"
        ? `translate(${f(at)} ${f(base - 34 * size + 2.5 * Math.sin(t * 1.9))}) scale(${size})`
        : `translate(${f(at)} ${f(y - 2)}) rotate(${f(roll)}) scale(${size})`,
    );
    lean.current?.setAttribute(
      "transform",
      `rotate(${f(8 - Math.min(38, now * 0.95) + Math.sin(t * 2.3))} -2 -6)`,
    );
    loose.current?.setAttribute(
      "transform",
      `translate(78 -44) rotate(${f(24 + 16 * Math.sin(t * 7) + 8 * Math.sin(t * 11))})`,
    );
  });

  return (
    <div ref={ref}>
      <svg
        ref={svg}
        className={s.picture()}
        height={H}
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`A wing foiler in ${wind} knots with gusts of ${gust}, ${
          pose === "kneel"
            ? "kneeling on the board"
            : pose === "fall"
              ? "in the water beside an upturned board"
              : "up on the foil"
        }. ${words}.`}
        data-pose={pose}
      >
        <rect className={s.sky()} width={W} height={H} />
        <path
          ref={air}
          className={s.foam()}
          strokeWidth={1.6}
          strokeLinecap="round"
        />
        <path ref={far} className={s.far()} />
        <g ref={figure}>
          {pose === "fly" && <Flying lean={lean} />}
          {pose === "kneel" && <Kneeling />}
          {pose === "fall" && <Fallen loose={loose} />}
        </g>
        <path ref={near} className={s.near()} opacity={0.72} />
        <path
          ref={caps}
          className={s.foam()}
          strokeWidth={2.4}
          strokeLinecap="round"
        />
      </svg>
    </div>
  );
}

const BOARD =
  "M-46 0Q-46 -5 -38 -5.500L38 -6Q50 -7 55 -11Q50 2.500 34 4L-38 4Q-46 4 -46 0Z";
const WING =
  "M50 -60C70 -96 48 -142 -16 -150C12 -132 22 -112 22 -90C32 -84 42 -74 50 -60Z";
const EDGE = "M50 -60C70 -96 48 -142 -16 -150";

function Board() {
  const s = sceneStyles();
  return (
    <>
      <path
        className={s.foil()}
        d="M-10 4L-15 56M-34 57H12"
        strokeWidth={3}
        strokeLinecap="round"
      />
      <path
        className={s.foil()}
        d="M0 56H20M-39 57H-29"
        strokeWidth={4.5}
        strokeLinecap="round"
      />
      <path className={s.body()} d={BOARD} />
    </>
  );
}

function Limbs({ d, width }: { d: string; width: number }) {
  return (
    <path
      className={sceneStyles().limb()}
      d={d}
      strokeWidth={width}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  );
}

function Wing() {
  const s = sceneStyles();
  return (
    <g transform="translate(5 -14) scale(0.82)">
      <path className={s.wing()} d={WING} />
      <path
        className={s.edge()}
        d={EDGE}
        strokeWidth={6}
        strokeLinecap="round"
      />
    </g>
  );
}

function Flying({ lean }: { lean: RefObject<SVGGElement | null> }) {
  const s = sceneStyles();
  return (
    <>
      <Board />
      <g ref={lean}>
        <Wing />
        <Limbs d="M-20 -8L-15 -27L-4 -42M18 -9L12 -29L-4 -42" width={8} />
        <Limbs d="M-4 -44L-3 -68" width={13} />
        <Limbs d="M-2 -70L14 -78L25 -92M-2 -70L18 -71L36 -78" width={5.5} />
        <circle className={s.body()} cx={-3} cy={-86} r={8} />
      </g>
    </>
  );
}

function Kneeling() {
  const s = sceneStyles();
  return (
    <>
      <Board />
      <g transform="translate(46 74) rotate(20)">
        <Wing />
      </g>
      <Limbs d="M-26 -9L2 -10L-9 -32" width={8.5} />
      <Limbs d="M-9 -34L-3 -55" width={13} />
      <Limbs d="M-2 -57L10 -44L26 -42" width={5.5} />
      <circle className={s.body()} cx={-1} cy={-73} r={8} />
    </>
  );
}

function Fallen({ loose }: { loose: RefObject<SVGGElement | null> }) {
  const s = sceneStyles();
  return (
    <>
      <g transform="translate(-48 0) rotate(172)">
        <Board />
      </g>
      <path
        className={s.foil()}
        d="M30 -20Q52 -20 74 -44"
        strokeWidth={1.4}
        opacity={0.7}
      />
      <g ref={loose}>
        <g transform="translate(-20 104)">
          <Wing />
        </g>
      </g>
      <Limbs d="M16 4L30 -20" width={5.5} />
      <circle className={s.body()} cx={8} cy={-6} r={8} />
    </>
  );
}
