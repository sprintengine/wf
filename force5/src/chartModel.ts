/**
 * The models the full chart draws, chosen in its Layers sheet and kept apart
 * from the rider's own model (force5/src/lead.ts), which rates every star:
 * the chart is opened to watch the weather coming in off the Atlantic, so it
 * draws ECMWF, whose crop reaches far out over the ocean, unless the rider
 * picks another. The Spot finder's map, the list, the spot pages and every
 * star keep the rider's model.
 *
 * Kept free of the map's code: the page's entry reads it (force5/src/boot.ts)
 * to ask for the chart's manifest before the map has arrived.
 */

/** The wind models the chart can draw, ECMWF first: force5/src/models.ts `MAP_MODEL_IDS`. */
export const CHART_MODELS = ["ecmwf", "harmonie", "icon-eu", "gfs"] as const;
export type ChartModel = (typeof CHART_MODELS)[number];
export const DEFAULT_CHART_MODEL: ChartModel = "ecmwf";

/** The chart's wind models by name, as the spot page names them. */
export const CHART_MODEL_NAMES: Record<ChartModel, string> = {
  ecmwf: "ECMWF",
  harmonie: "HARMONIE",
  "icon-eu": "ICON-EU",
  gfs: "GFS",
};

/** The wave models the chart's Waves field can draw, ECMWF's first. */
export const CHART_WAVE_MODELS = ["ecmwf-wave", "mi-swan"] as const;
export type ChartWaveModel = (typeof CHART_WAVE_MODELS)[number];
export const DEFAULT_CHART_WAVE_MODEL: ChartWaveModel = "ecmwf-wave";

export const isChartModel = (value: unknown): value is ChartModel =>
  (CHART_MODELS as readonly unknown[]).includes(value);

/** A stored chart model, or the default where there is none or it is not one. */
export const parseChartModel = (value: unknown): ChartModel =>
  isChartModel(value) ? value : DEFAULT_CHART_MODEL;

/** A stored wave model for the chart, or the default. */
export const parseChartWaveModel = (value: unknown): ChartWaveModel =>
  (CHART_WAVE_MODELS as readonly unknown[]).includes(value)
    ? (value as ChartWaveModel)
    : DEFAULT_CHART_WAVE_MODEL;
