import { useId } from "react";
import spray from "./spray.webp";
import { tv } from "./tv";

/*
 * The sea in a good wind: the wordmark's wave, its spray blown back off the
 * crest, and the wordmark's pink dot over it, and nobody on it. The picture at
 * the head of a page with nothing on it (ui/Empty.tsx), the same in both
 * themes, its last wave the page's own ground. Drawn as tall as its box, so a
 * wider one gains sea.
 */
export const seaSceneStyles = tv({
  slots: {
    base: "relative h-55 w-full overflow-hidden rounded-t-surface bg-scene-sky",
    drawing: "absolute inset-0 size-full",
    sun: "fill-scene-sun",
    spray: "fill-scene-sea-1",
    crest: "text-scene-sea-1",
    foot: "text-scene-sea-3",
    ground: "fill-ground",
  },
  variants: {
    // Across the whole page, under the top bar.
    wide: { true: { base: "rounded-none wide:h-76" } },
  },
});

/** The drawing's own height; its crest stands at 0 across and 57 up. */
const HEIGHT = 118;
/** Where the water's level is in it, from the top. */
const LEVEL = 92;
/** Swells either side of the crest: enough for the widest screen. */
const SWELLS = 7;
const swell = "c50 0 40 -7 75 -7s35 7 75 7".repeat(SWELLS);
/** The back of the wave, up to its crest, and its steep front. */
const CREST =
  "C-114.7 -11 -89.3 -13.3 -64 -19C-59.7 -20 -55.5 -20.8 -51.2 -22.1C-46.9 -23.5 -42.7 -25.3 -38.4 -27.2C-34.1 -29.1 -29.9 -30.9 -25.6 -33.5C-21.3 -36.1 -17.1 -36.6 -12.8 -42.8C-10.4 -46.3 -8 -56.3 -5.6 -56.3C-4.9 -56.4 -4.3 -55.7 -3.6 -55.4C-2.9 -55 -2.3 -54.6 -1.6 -54.2C-0.9 -53.7 -0.3 -53.2 0.4 -52.6C0.9 -52.2 1.4 -51.8 1.9 -51.3C2.4 -50.7 2.9 -50.2 3.4 -49.6C4.5 -48.3 5.6 -46.5 6.8 -44.8C8.1 -42.6 9.5 -40 10.8 -37.7C12.4 -35.1 14 -32.5 15.5 -30.3C17.6 -27.6 19.6 -25.5 21.6 -23.7C24.3 -21.3 27 -20.1 29.7 -18.8C33.3 -17.1 36.9 -16.4 40.5 -15.5C45.9 -14.2 51.3 -14 56.7 -13.4C69.5 -11.9 82.2 -10.5 95 -10.5";
const WATER = `M${-140 - 150 * SWELLS} -11${swell}${CREST}${swell}V40H${-140 - 150 * SWELLS}Z`;
/** The page's ground, as the nearest wave. */
const GROUND = `M-1200 17${"q42 -7 85 0t85 0".repeat(14)}V40H-1200Z`;
/** The spray, white on black (ui/spray.webp), where it leaves the crest. */
const SPRAY = { x: -141, y: -92, width: 160, height: 92 };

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
          <linearGradient
            id={`${id}-water`}
            gradientUnits="userSpaceOnUse"
            x2="0"
            y1="-32"
            y2={HEIGHT - LEVEL}
          >
            <stop className={styles.crest()} stopColor="currentColor" />
            <stop
              className={styles.foot()}
              offset="1"
              stopColor="currentColor"
            />
          </linearGradient>
          <mask id={`${id}-spray`} maskUnits="userSpaceOnUse" {...SPRAY}>
            <image href={spray} preserveAspectRatio="none" {...SPRAY} />
          </mask>
        </defs>
        {/* The crest a little right of the middle, however wide the box. */}
        <svg
          x="56%"
          width="100%"
          height="100%"
          viewBox={`0 0 ${HEIGHT} ${HEIGHT}`}
          preserveAspectRatio="xMinYMax meet"
          overflow="visible"
        >
          <g transform={`translate(0 ${LEVEL})`}>
            <circle className={styles.sun()} cx="56" cy="-68" r="11.5" />
            <rect
              className={styles.spray()}
              mask={`url(#${id}-spray)`}
              {...SPRAY}
            />
            <path fill={`url(#${id}-water)`} d={WATER} />
            <path className={styles.ground()} d={GROUND} />
          </g>
        </svg>
      </svg>
    </div>
  );
}
