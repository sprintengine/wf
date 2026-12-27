import { useId } from "react";
import { tv } from "./tv";

/*
 * The sea at dusk: a headland, the sun half down and its light on the water,
 * and nobody on it. The picture at the head of a page with nothing on it
 * (ui/Empty.tsx), the same in both themes, its last wave the page's own
 * ground. Drawn from the foot up at one size, so a lower box loses sky and a
 * wider one gains sea; only the headland keeps to its half.
 */
export const seaSceneStyles = tv({
  slots: {
    base: "relative h-55 w-full overflow-hidden rounded-t-surface bg-scene-sky",
    drawing: "absolute inset-x-0 -bottom-5 h-85 w-full",
    land: "fill-scene-land",
    sun: "fill-scene-sun",
    far: "fill-scene-sea-1",
    mid: "fill-scene-sea-2",
    near: "fill-scene-sea-3",
    ground: "fill-ground",
  },
  variants: {
    // Across the whole page, under the top bar.
    wide: { true: { base: "rounded-none wide:h-76" } },
  },
});

/** Where the sea starts, in the drawing's own height of 340. */
const HORIZON = 190;
/** The sun's light on the water: how wide each line of it is, and how strong. */
const GLINTS = [
  [98, 0.8],
  [80, 0.65],
  [62, 0.5],
  [44, 0.35],
] as const;
/** Each line of waves, far to near: its height, and how long and tall a wave is. */
const WAVES = [
  { part: "mid", y: 245, length: 320, rise: 10 },
  { part: "near", y: 272, length: 427, rise: 12 },
  { part: "ground", y: 299, length: 256, rise: 10 },
] as const;

export function SeaScene({
  wide = false,
  className,
}: {
  wide?: boolean;
  className?: string;
}) {
  const id = useId();
  const styles = seaSceneStyles({ wide });
  return (
    <div className={styles.base({ className })} aria-hidden="true">
      <svg className={styles.drawing()}>
        <defs>
          {WAVES.map(({ part, y, length, rise }) => (
            <pattern
              key={part}
              id={`${id}-${part}`}
              y={y - rise}
              width={length}
              height={340}
              patternUnits="userSpaceOnUse"
            >
              <path
                className={styles[part]()}
                d={`M0 ${rise}q${length / 4} ${-rise} ${length / 2} 0t${length / 2} 0V340H0Z`}
              />
            </pattern>
          ))}
        </defs>
        <svg x="72%" overflow="visible">
          <circle className={styles.sun()} cy="178" r="50" />
        </svg>
        {/* Never as far as the sun, however narrow the page. */}
        <svg
          width="50%"
          height="340"
          viewBox="0 0 640 340"
          preserveAspectRatio="none"
        >
          <path
            className={styles.land()}
            d="M0 184C154 150 256 136 397 170S538 187 640 190H0Z"
          />
        </svg>
        <rect className={styles.far()} y={HORIZON} width="100%" height="150" />
        <svg x="72%" overflow="visible">
          {GLINTS.map(([width, opacity], i) => (
            <rect
              key={width}
              className={styles.sun()}
              x={-width / 2}
              y={HORIZON + 9 + 12 * i}
              width={width}
              height="4"
              rx="2"
              opacity={opacity}
            />
          ))}
        </svg>
        {WAVES.map(({ part, y, rise }) => (
          <rect
            key={part}
            y={y - rise}
            width="100%"
            height={340 - y + rise}
            fill={`url(#${id}-${part})`}
          />
        ))}
      </svg>
    </div>
  );
}
