/**
 * Which way the wind blows, to try: the beach from above, and a rider whom the
 * wind carries. The reader turns the wind round the ring, or along the slider.
 * The ring is in the stars' colours, by what each way of wind leaves of a good
 * wind for this rider (force5/src/stars.ts). As in Settings, each wind stands
 * where it would carry them, so offshore is out at sea.
 */
import { useRef, useState, type PointerEvent } from "react";
import {
  DIRECTION_OF,
  NEVER,
  directionCosts,
  rateHour,
  shoreAngle,
  windBand,
  type DirectionKey,
  type Rider,
} from "../../../force5/src/stars";
import { Slider, StarGlyphs } from "../../../ui";
import { tv } from "../../../ui/tv";
import { DIRECTION_NAME } from "../yourStars";
import { useFrames } from "./useFrames";

const styles = tv({
  slots: {
    card: "grid overflow-hidden rounded-surface bg-sunken on-card wide:grid-cols-2",
    picture: "block h-auto w-full select-none",
    side: "flex flex-col justify-center gap-3 p-4 wide:p-6",
    name: "font-body text-lead text-ink",
    words: "m-0 min-h-11 font-body text-prose text-ink-2",
    label: "grid gap-1.5 font-body text-body font-medium text-ink-2",
    sea: "fill-scene-sea-2",
    sand: "fill-scene-sand",
    foam: "fill-none stroke-scene-foam",
    ring: "stroke-scene-land",
    never: "fill-pen",
    onSea: "fill-scene-foam font-body text-body font-semibold",
    onSand: "fill-scene-land font-body text-body font-semibold",
    board: "fill-scene-foam",
    wing: "fill-scene-sun",
    grip: "cursor-grab touch-none fill-scene-foam stroke-scene-land active:cursor-grabbing",
    arrow: "pointer-events-none fill-none stroke-scene-land",
  },
});

/** The stars' fills, written out whole for the theme's scan. */
const FILL = [
  "fill-pen",
  "fill-stars-1",
  "fill-stars-2",
  "fill-stars-3",
  "fill-stars-4",
  "fill-stars-5",
] as const;

const SAYS: Record<DirectionKey, string> = {
  onshore: "It pushes you back to the beach.",
  crossOn: "It pushes you along, and back to the beach.",
  cross: "It blows along the beach.",
  crossOff: "It pushes you away from the beach.",
  offshore: "It blows you out to sea.",
};

const C = 170;
const INNER = 106;
const OUTER = 134;
const GRIP = (INNER + OUTER) / 2;
const f = (n: number) => n.toFixed(1);
/** A point `r` out, `a` degrees from straight onshore, which is down the page. */
const at = (a: number, r: number) =>
  [
    C + Math.sin((a * Math.PI) / 180) * r,
    C + Math.cos((a * Math.PI) / 180) * r,
  ] as const;
const point = (a: number, r: number) => at(a, r).map(f).join(" ");
const arc = (a: number, b: number) =>
  `M${point(a, INNER)}L${point(a, OUTER)}A${OUTER} ${OUTER} 0 0 0 ${point(b, OUTER)}L${point(b, INNER)}A${INNER} ${INNER} 0 0 1 ${point(a, INNER)}Z`;

/** Where one way of wind ends and the next starts, as `shoreAngle` cuts them. */
const CUTS = [-180, -150, -110, -70, -30, 30, 70, 110, 150, 180];
const PARTS = CUTS.slice(1).map((to, i) => ({ from: CUTS[i], to }));

const wayOf = (a: number) => DIRECTION_OF[shoreAngle(a, 0)];

export function BeachDial({ rider }: { rider: Rider }) {
  const s = styles();
  const [angle, setAngle] = useState(-128);
  const svg = useRef<SVGSVGElement>(null);
  const drift = useRef<SVGGElement>(null);
  const streaks = useRef<SVGPathElement>(null);
  const surf = useRef<SVGPathElement>(null);
  const costs = directionCosts(rider);
  const band = windBand(rider);
  const rate = (a: number) =>
    rateHour(
      {
        windKn: (band.sweetLow + band.sweetHigh) / 2,
        gustKn: null,
        from: a,
        daylight: true,
      },
      { facing: 0 },
      rider,
    )!;
  const rated = rate(angle);
  const way = wayOf(angle);
  const cost = costs[way];
  const effect =
    cost >= NEVER
      ? "It never gets stars."
      : cost > 0
        ? `It loses ${cost} star${cost === 1 ? "" : "s"}.`
        : "It loses no stars.";

  useFrames(svg, (t) => {
    // Carried off for three seconds, then back to where they started.
    const go = (t % 3.4) / 3;
    const [x, y] = at(angle, Math.min(1, go) * 74);
    drift.current?.setAttribute("transform", `translate(${f(x)} ${f(y)})`);
    drift.current?.setAttribute(
      "opacity",
      f(go > 0.8 ? Math.max(0, (1 - go) / 0.2) : Math.min(1, go / 0.08)),
    );
    let d = "";
    for (let i = -3; i <= 3; i++) {
      const along = ((t * 70 + (i + 3) * 61) % 230) - 115;
      const half = Math.sqrt(Math.max(0, 98 ** 2 - (i * 25) ** 2));
      const from = Math.max(-half, along - 16);
      const to = Math.min(half, along + 16);
      if (to <= from) continue;
      const [ux, uy] = [at(angle, 1)[0] - C, at(angle, 1)[1] - C];
      const p = (r: number) =>
        `${f(C + ux * r - uy * i * 25)} ${f(C + uy * r + ux * i * 25)}`;
      d += `M${p(from)}L${p(to)}`;
    }
    streaks.current?.setAttribute("d", d);
    let edge = "";
    for (let px = 0; px <= 340; px += 10)
      edge += `${px ? "L" : "M"}${px} ${f(C + 3 * Math.sin(px / 19 + t) + 3 * Math.sin(t * 0.9))}`;
    surf.current?.setAttribute("d", edge);
  });

  const turn = (event: PointerEvent<SVGElement>) => {
    const p = new DOMPoint(event.clientX, event.clientY).matrixTransform(
      svg.current!.getScreenCTM()!.inverse(),
    );
    const a = (Math.atan2(p.x - C, p.y - C) * 180) / Math.PI;
    setAngle(Math.round(a / 2) * 2);
  };

  return (
    <section
      className={s.card()}
      aria-label="Try a wind direction"
      data-beach-dial
    >
      <svg
        ref={svg}
        className={s.picture()}
        viewBox="0 0 340 340"
        role="img"
        aria-label={`The beach from above. ${DIRECTION_NAME[way]} wind. ${SAYS[way]} ${effect}`}
      >
        <rect className={s.sea()} width="340" height={C} />
        <rect className={s.sand()} y={C} width="340" height={C} />
        <path ref={surf} className={s.foam()} strokeWidth={5} opacity={0.9} />
        <text className={s.onSea()} x="14" y="26">
          Sea
        </text>
        <text className={s.onSand()} x="14" y="326">
          Beach
        </text>
        <g onPointerDown={turn} data-dial-ring>
          {PARTS.map(({ from, to }) => {
            const mid = (from + to) / 2;
            const key = wayOf(from === -30 ? 0 : mid);
            return (
              <path
                key={from}
                className={`${s.ring()} ${FILL[rate(from === -30 ? 0 : mid).stars]}`}
                d={arc(from, to)}
                strokeWidth={2.5}
                data-way={key}
              />
            );
          })}
        </g>
        <path
          ref={streaks}
          className={s.foam()}
          strokeWidth={2}
          strokeLinecap="round"
          opacity={0.45}
        />
        <g ref={drift}>
          <ellipse className={s.board()} rx="15" ry="5.5" />
          <path className={s.wing()} d="M-17 -7Q0 -25 17 -7Q0 -13 -17 -7Z" />
        </g>
        <g
          transform={`translate(${point(angle, GRIP)}) rotate(${f(-angle)})`}
          onPointerDown={(event) =>
            event.currentTarget.setPointerCapture(event.pointerId)
          }
          onPointerMove={(event) => {
            if (event.currentTarget.hasPointerCapture(event.pointerId))
              turn(event);
          }}
          data-dial-grip
        >
          <circle className={s.grip()} r="19" strokeWidth={2.5} />
          <path
            className={s.arrow()}
            d="M0 -9V9M-6 3L0 9L6 3"
            strokeWidth={3}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      </svg>
      <div className={s.side()}>
        <div className="grid gap-3" aria-live="polite">
          <StarGlyphs
            stars={rated.stars}
            potential={rated.potential}
            rest="faint"
            size={28}
          />
          <span className={s.name()} data-dial-way>
            {DIRECTION_NAME[way]}
          </span>
          <p className={s.words()}>
            {SAYS[way]}
            <br />
            {effect}
          </p>
        </div>
        <label className={s.label()}>
          Turn the wind
          <Slider
            min={-180}
            max={180}
            step={2}
            value={angle}
            onChange={setAngle}
            display={
              <svg
                className="inline-block"
                width="22"
                height="22"
                viewBox="-11 -11 22 22"
                aria-hidden="true"
              >
                <path
                  className="fill-none stroke-ink"
                  transform={`rotate(${-angle})`}
                  d="M0 -8V8M-5 3L0 8L5 3"
                  strokeWidth={2.2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            }
            aria-label="Wind direction"
            aria-valuetext={DIRECTION_NAME[way]}
          />
        </label>
      </div>
    </section>
  );
}
