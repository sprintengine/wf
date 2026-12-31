/**
 * The waves' stars, to try: the sea from the side, rolling in and standing up
 * to break in front of a person on the beach, true to scale in height. The
 * reader sets the swell out at sea, its height and the seconds between its
 * waves, then the way it arrives and the wind on it. The face is
 * force5/src/waveFace.ts's and the stars are force5/src/waveStars.ts's.
 */
import { useRef, useState } from "react";
import { loadPrefs } from "../../../force5/src/prefs";
import { FEET_PER_METRE } from "../../../force5/src/units";
import { faceFigure, faceHeight } from "../../../force5/src/waveFace";
import {
  waveStars,
  type WaveHour,
  type WaveRating,
} from "../../../force5/src/waveStars";
import { Pressable, Slider, StarGlyphs } from "../../../ui";
import { tv } from "../../../ui/tv";
import { useWidth } from "../useWidth";
import { useFrames } from "./useFrames";
import { sceneStyles } from "./WindScene";

const styles = tv({
  slots: {
    water: "fill-scene-sea-1",
    sand: "fill-scene-sand",
    person: "fill-scene-land",
    limb: "fill-none stroke-scene-land",
    measure: "fill-none stroke-scene-sun",
    figure: "fill-scene-sun font-body text-prose font-semibold",
    choices: "grid gap-1.5",
    label: "font-body text-body font-medium text-ink-2",
    tiles: "grid grid-cols-3 gap-2",
    tile: "group grid content-start gap-1.5 rounded-control",
    frame:
      "block w-full overflow-hidden rounded-control ring-1 ring-line group-aria-pressed:ring-2 group-aria-pressed:ring-ink",
    name: "font-body text-body font-medium text-balance text-ink-2 group-aria-pressed:text-ink",
    effect: "font-body text-label text-ink-muted",
  },
});

type Arrives = "straight" | "slanted" | "past";
type Air = "calm" | "offshore" | "onshore";

/** Degrees off straight in to the beach. */
const OFF: Record<Arrives, number> = { straight: 0, slanted: 60, past: 110 };
const ARRIVES: readonly { id: Arrives; name: string }[] = [
  { id: "straight", name: "Straight in" },
  { id: "slanted", name: "At an angle" },
  { id: "past", name: "Past the beach" },
];
/** The wind on the waves, against a beach that faces 0°. */
const WIND: Record<Air, Pick<WaveHour, "windKn" | "windFrom">> = {
  calm: { windKn: 3, windFrom: 180 },
  offshore: { windKn: 10, windFrom: 180 },
  onshore: { windKn: 10, windFrom: 0 },
};
const AIRS: readonly { id: Air; name: string }[] = [
  { id: "calm", name: "No wind" },
  { id: "offshore", name: "Light offshore" },
  { id: "onshore", name: "Onshore" },
];

const rate = (
  height: number,
  period: number,
  off: number,
  wind: Pick<WaveHour, "windKn" | "windFrom">,
) => waveStars({ height, period, direction: off, facing: 0, ...wind })!;

/** What a choice does to an ordinary swell, worked out and not written down. */
function effect(off: number, wind: Pick<WaveHour, "windKn" | "windFrom">) {
  const plain = rate(1.5, 9, 0, { windKn: null, windFrom: null }).stars;
  const { stars } = rate(1.5, 9, off, wind);
  if (stars === 0) return "No stars";
  if (stars === plain) return "No change";
  const by = Math.abs(stars - plain);
  return `${stars > plain ? "+" : "−"}${by} star${by === 1 ? "" : "s"}`;
}

function wordsFor(rated: WaveRating): string {
  const why = new Set(rated.reasons);
  if (why.has("too-small")) return "Too small";
  if (why.has("chop")) return "Short, choppy waves";
  if (why.has("sheltered")) return "It misses the beach";
  if (why.has("small")) return "Small waves";
  if (why.has("messy")) return "The wind makes them messy";
  if (rated.stars === 5) return "Big gaps, clean waves";
  if (rated.stars >= 3) return "Good waves";
  return "Close together";
}

export function WaveScene() {
  const s = sceneStyles();
  const w = styles();
  const [units] = useState(() => loadPrefs().waveUnits);
  const feet = units === "ft";
  /** Out at sea, in the reader's unit. */
  const [height, setHeight] = useState(feet ? 3 : 1);
  const [period, setPeriod] = useState(9);
  const [arrives, setArrives] = useState<Arrives>("straight");
  const [air, setAir] = useState<Air>("calm");
  const metres = feet ? height / FEET_PER_METRE : height;
  const rated = rate(metres, period, OFF[arrives], WIND[air]);
  const words = wordsFor(rated);

  return (
    <section className={s.card()} aria-label="Try a wave" data-try-waves>
      <div className={s.head()} aria-live="polite">
        <StarGlyphs
          stars={rated.stars}
          potential={rated.potential}
          rest="faint"
          waves
          size={28}
        />
        <span className={s.words()}>{words}</span>
      </div>
      <Picture
        metres={metres}
        period={period}
        off={OFF[arrives]}
        air={air}
        feet={feet}
      />
      <div className={s.controls()}>
        <label className={s.control()}>
          Seconds between waves
          <Slider
            min={4}
            max={16}
            value={period}
            onChange={setPeriod}
            unit=" s"
            aria-label="Seconds between waves"
            aria-valuetext={`${period} seconds`}
          />
        </label>
        <label className={s.control()}>
          Wave height out at sea
          <Slider
            min={feet ? 1 : 0.2}
            max={feet ? 8 : 2.4}
            step={feet ? 1 : 0.2}
            value={height}
            onChange={setHeight}
            display={feet ? height : height.toFixed(1)}
            unit={` ${units}`}
            aria-label="Wave height out at sea"
            aria-valuetext={`${height} ${feet ? "feet" : "metres"}`}
          />
        </label>
        <div
          className={w.choices()}
          role="group"
          aria-label="The waves come in"
        >
          <span className={w.label()} aria-hidden="true">
            The waves come in
          </span>
          <div className={w.tiles()}>
            {ARRIVES.map(({ id, name }) => (
              <Pressable
                key={id}
                className={w.tile()}
                aria-pressed={arrives === id}
                onClick={() => setArrives(id)}
              >
                <FromAbove off={OFF[id]} />
                <span className={w.name()}>{name}</span>
                <span className={w.effect()}>
                  {effect(OFF[id], { windKn: null, windFrom: null })}
                </span>
              </Pressable>
            ))}
          </div>
        </div>
        <div className={w.choices()} role="group" aria-label="The wind on them">
          <span className={w.label()} aria-hidden="true">
            The wind on them
          </span>
          <div className={w.tiles()}>
            {AIRS.map(({ id, name }) => (
              <Pressable
                key={id}
                className={w.tile()}
                aria-pressed={air === id}
                onClick={() => setAir(id)}
              >
                <OneWave air={id} />
                <span className={w.name()}>{name}</span>
                <span className={w.effect()}>{effect(0, WIND[id])}</span>
              </Pressable>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

const f = (n: number) => n.toFixed(1);
const smooth = (x: number) => {
  const c = Math.max(0, Math.min(1, x));
  return c * c * (3 - 2 * c);
};

/** The sea from the side: a swell comes in from the left and breaks. */
function Picture({
  metres,
  period,
  off,
  air,
  feet,
}: {
  metres: number;
  period: number;
  off: number;
  air: Air;
  feet: boolean;
}) {
  const s = sceneStyles();
  const w = styles();
  const [ref, W] = useWidth<HTMLDivElement>(720);
  const svg = useRef<SVGSVGElement>(null);
  const water = useRef<SVGPathElement>(null);
  const foam = useRef<SVGPathElement>(null);
  const spray = useRef<SVGPathElement>(null);
  /** The swell's phase, so that a new period changes its pace and not its place. */
  const run = useRef({ t: 0, phase: 0 });
  const narrow = W < 520;
  const H = narrow ? 230 : 280;
  const base = H - 82;
  /** Pixels to the metre, up and down: the person and the waves alike. */
  const m = narrow ? 25 : 31;
  const face = faceHeight(metres, period, off);
  const shore = W * (narrow ? 0.76 : 0.8);
  const breaks = W * (narrow ? 0.52 : 0.6) - face.height * 8;
  const ground = (x: number) =>
    x < shore
      ? base + 80 * Math.pow(1 - x / shore, 0.5)
      : base - ((x - shore) / (W - shore)) * 20;
  const stands = W - (narrow ? 26 : 44);
  const foot = ground(stands);
  const top = foot - face.height * m;
  const figure = `${faceFigure(face, feet ? "ft" : "m")} ${feet ? "ft" : "m"}`;

  useFrames(svg, (t) => {
    const step = Math.max(0, t - run.current.t);
    // Two and a half times as fast as the sea, so that a long wait is not one.
    run.current = {
      t,
      phase: run.current.phase + (step * 2.5 * 2 * Math.PI) / period,
    };
    const length = period * (narrow ? 11 : 17);
    const messy = air === "onshore" ? 1 : 0;
    let phase = -run.current.phase;
    let d = `M-60 ${H}`;
    let white = "";
    let blown = "";
    let open = false;
    for (let x = -60; x <= W; x += 3) {
      const near = smooth((x - W * 0.12) / (breaks - W * 0.12));
      phase += ((3 * 2 * Math.PI) / length) * (1 + 0.5 * near);
      // Past where it breaks, what is left of it runs up the beach.
      const spent = x > breaks ? (x - breaks) / (shore - breaks) : 0;
      const tall =
        (metres + (face.height - metres) * near) *
        (spent ? Math.max(0, 1 - spent) ** 1.3 * 0.75 + 0.06 : 1);
      const crest = Math.pow((1 + Math.cos(phase)) / 2, 1.3 + 2.2 * near);
      const ruffled =
        messy *
        (2.6 * Math.sin(x / 5 + t * 5) + 2 * Math.sin(x / 8.5 - t * 4)) *
        (1 - 0.7 * spent);
      const y = base - tall * m * (crest - 0.3) - ruffled;
      // The top gets ahead of the foot as it steepens.
      const px = x + tall * m * 0.75 * near ** 3 * crest ** 2;
      d += `L${f(px)} ${f(y)}`;
      const breaking = x > breaks - 6 && spent < 1 && crest > 0.16;
      if (breaking) white += `${open ? "L" : "M"}${f(px)} ${f(y + 1)}`;
      open = breaking;
      if (x > W * 0.1 && x < breaks && crest > 0.97 && Math.cos(phase) > 0) {
        if (air === "offshore")
          for (let i = 0; i < 2; i++)
            blown += `M${f(px)} ${f(y - 1 - i * 4)}q${f(-10 - 8 * i)} ${f(-7 - 3 * Math.sin(t * 9 + i))} ${f(-24 - 10 * i)} ${f(-5 - i * 3)}`;
        if (messy) blown += `M${f(px - 8)} ${f(y - 1)}l16 1`;
      }
    }
    water.current?.setAttribute("d", `${d}V${H}Z`);
    foam.current?.setAttribute("d", white);
    spray.current?.setAttribute("d", blown);
  });

  return (
    <div ref={ref}>
      <svg
        ref={svg}
        className={s.picture()}
        height={H}
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`Waves ${period} seconds apart come in from the sea and break on the beach, ${figure} high, beside a person.`}
      >
        <rect className={s.sky()} width={W} height={H} />
        <path ref={water} className={w.water()} />
        <path
          ref={foam}
          className={s.foam()}
          strokeWidth={5}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          ref={spray}
          className={s.foam()}
          strokeWidth={1.6}
          strokeLinecap="round"
          opacity={0.75}
        />
        <path
          className={w.sand()}
          d={`M0 ${H}${Array.from({ length: 41 }, (_, i) => `L${f((i * W) / 40)} ${f(ground((i * W) / 40))}`).join("")}V${H}Z`}
        />
        {/* A person of 1.75 m, and the wave's face beside them. */}
        <g
          transform={`translate(${stands} ${f(foot)}) scale(${(1.75 * m) / 100})`}
        >
          <circle className={s.body()} cy={-90} r={10} />
          <path
            className={s.limb()}
            d="M0 -72V-46M-9 -2L0 -44L9 -2M-15 -44L-5 -72H5L15 -44"
            strokeWidth={9}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
        <path
          className={w.measure()}
          d={`M${stands - 26} ${f(top)}h8m-4 0V${f(foot)}m-4 0h8`}
          strokeWidth={2.4}
          strokeLinecap="round"
        />
        <text
          className={w.figure()}
          x={stands - 18}
          y={Math.min(top - 8, foot - 1.75 * m - 10)}
          textAnchor="middle"
          data-face
        >
          {figure}
        </text>
      </svg>
    </div>
  );
}

/** A tile: the swell's lines from above, the beach on the right. */
function FromAbove({ off }: { off: number }) {
  const s = sceneStyles();
  const w = styles();
  return (
    <svg className={w.frame()} viewBox="0 0 120 64" aria-hidden="true">
      <rect className={w.water()} width="120" height="64" />
      <g transform={`rotate(${-off} 48 32)`}>
        {[-60, -40, -20, 0, 20, 40, 60].map((x) => (
          <path
            key={x}
            className={s.foam()}
            d={`M${48 + x} -60V130`}
            strokeWidth={2}
            opacity={0.4}
          />
        ))}
      </g>
      <rect className={w.sand()} x="96" width="24" height="64" />
      <path
        className={w.measure()}
        transform={`rotate(${-off} 48 32)`}
        d="M28 32H68M60 24L68 32L60 40"
        strokeWidth={4}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** A tile: one wave from the side, and what the wind does to it. */
function OneWave({ air }: { air: Air }) {
  const s = sceneStyles();
  const w = styles();
  return (
    <svg className={w.frame()} viewBox="0 0 120 64" aria-hidden="true">
      <rect className={s.sky()} width="120" height="64" />
      <path
        className={w.water()}
        d={
          air === "onshore"
            ? "M0 50l7 -4 6 3 8 -6 6 2 8 -8 7 1 6 -8 7 0 5 -4 7 5 4 -1 5 11 6 -1 6 7 8 -3 8 4 8 -3 8 4V64H0Z"
            : "M0 50C28 50 40 40 52 26C58 19 68 19 73 26C68 27 69 36 74 42C82 50 98 50 120 50V64H0Z"
        }
      />
      {air === "offshore" && (
        <>
          <path
            className={s.foam()}
            d="M62 20Q50 12 38 15M56 22Q46 17 34 21"
            strokeWidth={2}
            strokeLinecap="round"
          />
          <path
            className={w.measure()}
            d="M112 16H86M93 9L86 16L93 23"
            strokeWidth={4}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      )}
      {air === "onshore" && (
        <path
          className={w.measure()}
          d="M8 16H34M27 9L34 16L27 23"
          strokeWidth={4}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
    </svg>
  );
}
