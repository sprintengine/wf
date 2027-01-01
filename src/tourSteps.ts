/**
 * The order of the tour (src/Tour.tsx), and how it follows the rider. Each
 * step is done on the site itself, so the step shown goes by where the rider
 * is and what they have pressed, and one who wanders off is met where they are.
 */
export type TourStep =
  /** Offered, on a first visit. */
  | "offer"
  | "finder"
  | "zoom"
  | "list"
  | "spot"
  | "forecast"
  | "hours"
  | "social"
  | "comments"
  | "chart"
  | "layers"
  | "field"
  | "end";

/** What the tour sees of the site. */
export interface TourWorld {
  /** The page shown, or null for one the tour has nothing to say on. */
  place: "finder" | "spot" | "chart" | null;
  /** The list is a button away from the map, and not beside it. */
  narrow: boolean;
  listShown: boolean;
  /** The rider has zoomed in since the step began. */
  zoomed: boolean;
  /** The hour by hour forecast is in sight. */
  hoursSeen: boolean;
  /** The spot's Social tab is open. */
  social: boolean;
  layersOpen: boolean;
}

const ON_FINDER: readonly TourStep[] = ["finder", "zoom", "list", "spot"];
const ON_CHART: readonly TourStep[] = ["layers", "field"];

/** The step for what the rider has just done, or the same one. */
export function follow(step: TourStep, w: TourWorld): TourStep {
  if (step === "offer" || step === "end" || w.place === null) return step;
  if (w.place === "finder") {
    if (step === "finder") return "zoom";
    if (step === "zoom" && !w.zoomed) return step;
    if (step === "chart") return step;
    if (ON_CHART.includes(step)) return "chart";
    return w.narrow && !w.listShown ? "list" : "spot";
  }
  if (w.place === "chart") {
    if (ON_FINDER.includes(step)) return "finder";
    if (step === "layers") return w.layersOpen ? "field" : step;
    // Shut again, the sheet is out of the way of the map it changed.
    if (step === "field") return w.layersOpen ? step : "end";
    return w.layersOpen ? "field" : "layers";
  }
  if (ON_FINDER.includes(step)) return "forecast";
  if (ON_CHART.includes(step)) return "chart";
  if (step === "forecast" && w.hoursSeen) return "hours";
  if (step === "social" && w.social) return "comments";
  return step;
}

/** The steps that are counted, on this screen and in this build. */
export function tourOrder(
  narrow: boolean,
  social: boolean,
  fromChart: boolean,
): TourStep[] {
  return [
    ...(fromChart ? (["finder"] as const) : []),
    "zoom",
    ...(narrow ? (["list"] as const) : []),
    "spot",
    "forecast",
    "hours",
    ...(social ? (["social", "comments"] as const) : []),
    "chart",
    "layers",
    "field",
  ];
}
