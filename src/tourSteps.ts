/**
 * The tour's four steps (src/Tour.tsx), and how it follows the rider: by where
 * they are and what they have pressed, so one who goes on by themselves is met
 * where they are.
 */
export type TourStep =
  /** Offered, on a first visit. */
  | "offer"
  /** The Spot finder's map and its list go together. */
  | "list"
  /** The stars are the rider's own. */
  | "stars"
  /** Setting them, in Settings. */
  | "wind"
  /** The way to a spot's page, which ends it. */
  | "spot";

export const TOUR_STEPS: readonly TourStep[] = [
  "list",
  "stars",
  "wind",
  "spot",
];

/** What the tour sees of the site. */
export interface TourWorld {
  place: "finder" | "settings" | "spot" | null;
  /** The list is a button away from the map, and not beside it. */
  narrow: boolean;
  listShown: boolean;
}

/** The step for what the rider has just done; null once the tour is done. */
export function follow(step: TourStep, w: TourWorld): TourStep | null {
  if (step === "offer") return step;
  if (w.place === "spot") return step === "spot" ? null : step;
  if (w.place === "settings") return step === "spot" ? step : "wind";
  if (w.place === null) return step;
  if (step === "wind") return "spot";
  if (w.narrow && step === "list" && w.listShown) return "stars";
  if (w.narrow && step === "stars" && !w.listShown) return "list";
  return step;
}

/** Where a step has something to say. */
export const saidAt = (step: TourStep): TourWorld["place"] =>
  step === "wind" ? "settings" : "finder";
