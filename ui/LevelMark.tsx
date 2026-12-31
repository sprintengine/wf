import type { LevelId } from "../points/shared/types";
import { tv } from "./tv";

/*
 * The mark of a rider's level in the community, from a drop of water to a
 * lighthouse: each stands on the same wave, and lights up as it rises. The
 * mark is the ink of the text around it, and its light the chart's magenta.
 */
export const levelMarkStyles = tv({
  slots: {
    base: "inline-block shrink-0 overflow-visible align-middle",
    line: "fill-none stroke-current",
    fill: "fill-current",
    light: "fill-chart-magenta",
  },
  variants: {
    // Rising into place, and then its light coming on.
    arriving: {
      true: {
        base: "animate-mark-in motion-reduce:animate-none",
        light: "animate-light-up motion-reduce:animate-none",
      },
    },
  },
});

const SEA = "M4 43q5-4.5 10 0t10 0 10 0 10 0";
/** Each mark's solid parts, its strokes and its light. */
const MARKS = {
  newcomer: {
    name: "Newcomer",
    fill: "M24 4C30 13 34 18.5 34 24a10 10 0 0 1-20 0C14 18.5 18 13 24 4Z",
  },
  float: {
    name: "Float",
    fill: "M12.2 22.5a12 12 0 0 1 23.6 0ZM12.2 26.5h23.6a12 12 0 0 1-4.3 7.5h-15a12 12 0 0 1-4.3-7.5Z",
    line: "M24 11V7",
  },
  buoy: {
    name: "Buoy",
    fill: "M24 2.9a3.6 3.6 0 1 0 0 7.2 3.6 3.6 0 0 0 0-7.2ZM20.4 12.5h7.2l2.4 8.5H18ZM16.9 25h14.2l2.8 10H14.1Z",
  },
  beacon: {
    name: "Beacon",
    fill: "M18 9.5h12V16H18ZM20 7h8L24 3Z",
    line: "M19.5 17 14 36M28.5 17 34 36M17.5 25h13M15.5 32h17",
    light: "M33 12.5 45 6.5Q47.5 12.5 45 18.5Z",
  },
  lightship: {
    name: "Lightship",
    fill: "M4 26.5h40l-5 10H9.5ZM11 18h9v6h-9ZM28 19.5h8V24h-8ZM24 4.4a4.6 4.6 0 1 0 0 9.2 4.6 4.6 0 0 0 0-9.2Z",
    line: "M24 25V12",
    light: "M31 9 42 3.5Q44.5 9 42 14.5ZM17 9 6 3.5Q3.5 9 6 14.5Z",
  },
  lighthouse: {
    name: "Lighthouse",
    fill: "M24 0 29.5 4.5h-11ZM20 6h8v5.5h-8ZM16.8 13h14.4v3H16.8ZM19.2 17.8h9.6l.7 4.7H18.5ZM18.2 25h11.6l.8 5H17.4ZM7 38.5 11 33l4.5 1.5L18 32h12l3 1 3.5-1.5 5 7Z",
    light: "M30.5 8.8 43 1.5Q46.5 8.8 43 16ZM17.5 8.8 5 1.5Q1.5 8.8 5 16Z",
  },
} satisfies Record<
  LevelId,
  { name: string; fill: string; line?: string; light?: string }
>;

export type Level = LevelId;

/** The levels, lowest first, as they are written. */
export const levels = Object.entries(MARKS).map(([level, { name }]) => ({
  level: level as Level,
  name,
}));

export interface LevelMarkProps {
  level: Level;
  /** Its width and height, in pixels. */
  size?: number;
  /** The level's name is written beside it, so it is not said again. */
  decorative?: boolean;
  /** Just earned: it arrives, and lights up. */
  arriving?: boolean;
  className?: string;
}

/** The mark of a rider's level, said as the level's name. */
export function LevelMark({
  level,
  size = 28,
  decorative,
  arriving,
  className,
}: LevelMarkProps) {
  const s = levelMarkStyles({ arriving });
  const mark: { name: string; fill: string; line?: string; light?: string } =
    MARKS[level];
  return (
    <svg
      className={s.base({ className })}
      width={size}
      height={size}
      viewBox="0 0 48 48"
      focusable="false"
      {...(decorative
        ? { "aria-hidden": true }
        : { role: "img", "aria-label": mark.name })}
    >
      <path className={s.fill()} d={mark.fill} />
      <path
        className={s.line()}
        strokeWidth="3"
        strokeLinecap="round"
        d={`${mark.line ?? ""}${SEA}`}
      />
      {mark.light && <path className={s.light()} d={mark.light} />}
    </svg>
  );
}
