/**
 * The tour's three steps (src/Tour.tsx), and how it follows the rider: by where
 * they are and what they have pressed, so one who goes on by themselves is met
 * where they are.
 */
export type TourStep =
  /** Offered, on a first visit. */
  | "offer"
  /** The Spot finder's map and its list. */
  | "list"
  /** Personalising the stars, on the setting itself. */
  | "wind"
  /** The way to a spot's page, which ends it. */
  | "spot";

export const TOUR_STEPS: readonly TourStep[] = ["list", "wind", "spot"];

/** Where on the site the rider is, as far as the tour goes. */
export type TourPlace = "finder" | "settings" | "spot" | null;

/** The step for what the rider has just done; null once the tour is done. */
export function follow(step: TourStep, place: TourPlace): TourStep | null {
  if (step === "offer") return step;
  if (place === "spot") return step === "spot" ? null : step;
  if (place === "settings") return step === "spot" ? step : "wind";
  return place === "finder" && step === "wind" ? "spot" : step;
}

/** Where a step has something to say. */
export const saidAt = (step: TourStep): TourPlace =>
  step === "wind" ? "settings" : "finder";
