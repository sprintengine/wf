/**
 * The badge of an award, as shapes: the page draws them as an SVG
 * (spot/web/riders/AwardBadge.tsx) and the picture of a shared one on its own
 * canvas (share/shared/pictures.ts), which reads M, L, Q, C and Z with both
 * their figures, and nothing else. Each board has its scene and each month its
 * colours; a year's is a gold rosette with ribbons.
 */
import { isYear, periodMark } from "./awards.js";
import type { Award, Board } from "./types.js";

export interface Shape {
  path: string;
  colour: string;
  /** A line this wide, round at its ends, where it is not filled. */
  width?: number;
  alpha?: number;
}
export interface Badge {
  width: number;
  height: number;
  under: readonly Shape[];
  /** Seen only inside `circle`. */
  scene: readonly Shape[];
  circle: { x: number; y: number; r: number };
  over: readonly Shape[];
  mark: { text: string; x: number; y: number; size: number; colour: string };
}

const INK = "#0c0c0e";
const LINE = "#14181f";
const WHITE = "#ffffff";
const PINK = "#ff5aae";

/** The ring, the sky, the light low in it, the sun and the sea. */
type Palette = readonly [string, string, string, string, string];
const MONTHS: readonly Palette[] = [
  ["#a9d3ee", "#2d4a74", "#5f8fbd", "#eaf6ff", "#173a57"],
  ["#c9b8f2", "#3b2f66", "#7a62ad", "#efe6ff", "#1d3350"],
  ["#9fe0c0", "#2c6b62", "#5fae96", "#f3ffe0", "#17504f"],
  ["#bfe38a", "#3f86aa", "#8cc6d2", "#fff6b8", "#1c5a63"],
  ["#ffd96b", "#4a98ca", "#8fcfe8", "#fff2a8", "#17607a"],
  ["#ffc14d", "#e88c30", "#ffc062", "#fff3c4", "#0f6b78"],
  ["#ff9d5c", "#d9542f", "#f59a50", "#ffe9b0", "#0e5a72"],
  ["#ff8a8a", "#b93653", "#f07a68", "#ffe0b8", "#1b4a6a"],
  ["#ff9ad3", "#7c2f6b", "#d85f93", "#ffd9ec", "#17394f"],
  ["#f2a65a", "#5c2f2a", "#b85a36", "#ffd9a0", "#1f3b3f"],
  ["#aab4c6", "#343b4d", "#667084", "#e6ebf2", "#1b2a38"],
  ["#8fb8ff", "#141d3f", "#2b3d78", "#f4f7ff", "#0e1a30"],
];
const YEAR: Palette = ["#e3b341", "#7c0f55", "#c2307f", "#ffe2a0", "#17394f"];

/** How far a curve's handles reach for a quarter of a circle. */
const K = 0.5523;
const n = (value: number) => String(Math.round(value * 100) / 100);
const at = (...points: number[]) => points.map(n).join(" ");

const circle = (x: number, y: number, r: number) =>
  box(x - r, y - r, 2 * r, 2 * r, r);
function box(x: number, y: number, w: number, h: number, r = 0) {
  const [right, foot, k] = [x + w, y + h, r * (1 - K)];
  return (
    `M${at(x + r, y)}L${at(right - r, y)}C${at(right - k, y, right, y + k, right, y + r)}` +
    `L${at(right, foot - r)}C${at(right, foot - k, right - k, foot, right - r, foot)}` +
    `L${at(x + r, foot)}C${at(x + k, foot, x, foot - k, x, foot - r)}` +
    `L${at(x, y + r)}C${at(x, y + k, x + k, y, x + r, y)}Z`
  );
}
const waves = (y: number) =>
  `M-10 ${y}` +
  Array.from({ length: 10 }, (_, i) => {
    const x = -10 + i * 12;
    return `Q${at(x + 6, y + (i % 2 ? 5 : -5), x + 12, y)}`;
  }).join("");

/** Two jibes, as the line of a wake. */
const WAKE = `M22 66L66 66C${at(66 + 10.5 * K, 66, 76.5, 55.5 + 10.5 * K, 76.5, 55.5)}C${at(76.5, 55.5 - 10.5 * K, 66 + 10.5 * K, 45, 66, 45)}L38 45C${at(38 - 8.5 * K, 45, 29.5, 36.5 + 8.5 * K, 29.5, 36.5)}C${at(29.5, 36.5 - 8.5 * K, 38 - 8.5 * K, 28, 38, 28)}L62 28`;
const WING = "M33 58C36 34 56 19 82 22";

const SCENES: Record<Board, { sun: number; shapes: readonly Shape[] }> = {
  // A wing going flat out.
  speed: {
    sun: 36,
    shapes: [
      { path: "M14 33L34 33", colour: WHITE, width: 3.4 },
      { path: "M10 43L27 43", colour: WHITE, width: 3.4 },
      { path: "M16 53L28 53", colour: WHITE, width: 3.4 },
      {
        path: `${WING}C73 30 70 42 73 55C60 46 45 48 33 58Z`,
        colour: WHITE,
      },
      { path: `${WING}C64 25 46 38 33 58Z`, colour: PINK },
      { path: "M33 58Q52 36 82 22", colour: LINE, width: 2.4 },
    ],
  },
  // A compass.
  distance: {
    sun: 50,
    shapes: [
      { path: circle(50, 43, 23), colour: LINE },
      { path: circle(50, 43, 18.5), colour: WHITE },
      ...Array.from({ length: 8 }, (_, i): Shape => {
        const turn = (i * Math.PI) / 4;
        const on = (r: number) =>
          at(50 + r * Math.sin(turn), 43 - r * Math.cos(turn));
        return { path: `M${on(15.5)}L${on(12.5)}`, colour: LINE, width: 1.8 };
      }),
      { path: "M59.85 30.39L53.94 46.08L46.06 39.92Z", colour: PINK },
      { path: "M40.15 55.61L53.94 46.08L46.06 39.92Z", colour: LINE },
      { path: circle(50, 43, 2), colour: WHITE },
    ],
  },
  // A tern, which goes further than any other bird.
  longest: {
    sun: 68,
    shapes: [
      {
        path: "M9 31C22 22 36 25 46 38C50 36 54 36 57 38C64 23 77 17 92 20C80 27 72 36 66 47L69 55L59 50C51 54 43 50 41 44C32 34 22 30 9 31Z",
        colour: WHITE,
      },
      {
        path: "M9 31C16 26 23 25 30 27C24 28 17 29 9 31Z",
        colour: LINE,
      },
      {
        path: "M38.5 42.5C40 38 45 37 48 39.5L41 44.5Z",
        colour: LINE,
      },
      { path: "M40 43.5L31 48L42 47.5Z", colour: PINK },
    ],
  },
  // The wake of one jibe after another.
  jibes: {
    sun: 50,
    shapes: [
      { path: WAKE, colour: LINE, width: 11 },
      { path: WAKE, colour: WHITE, width: 5.5 },
      { path: "M58.5 14.5L81 28L58.5 41.5Z", colour: LINE },
      { path: "M61.5 20L75 28L61.5 36Z", colour: PINK },
    ],
  },
};

/** What is in the circle, in a box 100 by 100. */
function sceneOf(board: Board, [, sky, light, sun, sea]: Palette): Shape[] {
  const { sun: x, shapes } = SCENES[board];
  return [
    { path: box(0, 0, 100, 100), colour: sky },
    { path: box(0, 30, 100, 40), colour: light },
    {
      path: circle(x, 57, 21),
      colour: sun,
      // Behind a shape of its own it is fainter.
      alpha: x === 50 ? 0.55 : 1,
    },
    { path: box(0, 57, 100, 50), colour: sea },
    { path: waves(66), colour: light, width: 2.6 },
    ...shapes,
  ];
}

/** The petals round a year's: a small circle at each point of it. */
const PETALS = Array.from({ length: 20 }, (_, i) => {
  const turn = ((i + 0.5) * Math.PI) / 10;
  return circle(60 + 46.5 * Math.sin(turn), 60 - 46.5 * Math.cos(turn), 7.5);
});

export function badgeOf({ board, period }: Pick<Award, "board" | "period">) {
  const text = periodMark(period);
  if (!isYear(period)) {
    const palette = MONTHS[Number(period.slice(5)) - 1];
    return {
      width: 100,
      height: 100,
      under: [
        { path: circle(50, 50, 49), colour: palette[0] },
        { path: circle(50, 50, 45), colour: INK },
      ],
      scene: sceneOf(board, palette),
      circle: { x: 50, y: 50, r: 42 },
      over: [
        { path: box(27, 76, 46, 21, 10.5), colour: INK },
        { path: box(29.5, 78.5, 41, 16, 8), colour: palette[0] },
      ],
      mark: { text, x: 50, y: 90.8, size: 12, colour: INK },
    } satisfies Badge;
  }
  const moved = (shape: Shape): Shape => ({
    ...shape,
    path: shape.path.replace(
      /(-?[\d.]+) (-?[\d.]+)/g,
      (_, x: string, y: string) => at(Number(x) + 10, Number(y) + 10),
    ),
  });
  return {
    width: 120,
    height: 146,
    under: [
      {
        path: "M34 94L20 140L37 133L47 145L58 102Z",
        colour: "#b01c74",
      },
      {
        path: "M86 94L100 140L83 133L73 145L62 102Z",
        colour: "#d6338f",
      },
      ...PETALS.map((path) => ({ path, colour: YEAR[0] })),
      { path: circle(60, 60, 48), colour: "#f6d27a" },
      { path: circle(60, 60, 45), colour: INK },
    ],
    scene: sceneOf(board, YEAR).map(moved),
    circle: { x: 60, y: 60, r: 42 },
    over: [
      { path: box(26, 86, 68, 27, 13.5), colour: INK },
      { path: box(28.8, 88.8, 62.4, 21.4, 10.7), colour: YEAR[0] },
    ],
    mark: { text, x: 60, y: 105.3, size: 16.5, colour: INK },
  } satisfies Badge;
}
