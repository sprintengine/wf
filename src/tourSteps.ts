/**
 * The tour's steps (src/Tour.tsx), and how it follows the rider: by where they
 * are, so one who goes ahead by themselves is met where they are.
 */
export type TourStep =
  /** Offered, on a first visit. */
  | "offer"
  /** The wind the stars are rated on, on the setting itself. */
  | "wind"
  /** The wind directions, the same. */
  | "shore"
  /** A spot in the finder, and the way to its page. */
  | "spot"
  /** The forecast as a table or a graph. */
  | "view"
  /** The spot's Social tab. */
  | "social"
  /** The chart, and its time. */
  | "chart"
  /** What the chart shows, in its Layers sheet. */
  | "layers";

/** The steps in order; a build with no Social tab has no step for it. */
export const tourSteps = (social: boolean): readonly TourStep[] => [
  "wind",
  "shore",
  "spot",
  "view",
  ...(social ? (["social"] as const) : []),
  "chart",
  "layers",
];

/** Where on the site the rider is, as far as the tour goes. */
export type TourPlace =
  | "wind"
  | "shore"
  | "finder"
  | "forecast"
  | "social"
  | "chart"
  | "layers"
  | null;

/** Where each step has something to say, in the order they are come to. */
const SAID_AT: Record<TourStep, TourPlace> = {
  offer: "finder",
  wind: "wind",
  shore: "shore",
  spot: "finder",
  view: "forecast",
  social: "social",
  chart: "chart",
  layers: "layers",
};
export const saidAt = (step: TourStep): TourPlace => SAID_AT[step];

/** What can be gone ahead to from each step, by going there. */
const AHEAD: Partial<Record<TourStep, readonly TourStep[]>> = {
  wind: ["shore", "spot"],
  shore: ["spot"],
  spot: ["view"],
  view: ["social", "chart"],
  social: ["chart"],
  chart: ["layers"],
};

/** The step for where the rider has gone: the same one, unless it is ahead. */
export const follow = (step: TourStep, place: TourPlace): TourStep =>
  AHEAD[step]?.find((ahead) => SAID_AT[ahead] === place) ?? step;
