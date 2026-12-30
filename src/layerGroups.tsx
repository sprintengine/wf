import type { SatelliteOption } from "../force5/src/satellite";
import type { ChartLayers } from "../force5/src/WindMap";
import type { FocusStyle } from "../force5/src/focus";
import type { WindLayers } from "../force5/src/windLayer";
import { DEFAULT_WIND } from "../force5/src/windLayers";

/** The currents and the depths are drawn from the zoom the spots are (force5/src/WindMap.tsx). */
const CLOSER_IN = "Drawn when you zoom in to a bay";

/** What the chart draws, and the way to change each part of it. */
export interface LayerChoices {
  /**
   * The wind's two layers. Here, the particles; the coloured wind is the
   * Wind field, chosen beside them in the chart's Layers (src/LayersSheet.tsx).
   */
  wind: WindLayers;
  onWind: (wind: WindLayers) => void;
  layers: ChartLayers;
  onLayersChange: (layers: ChartLayers) => void;
  /** What is drawn round the chosen spot: the loupe, or nothing. */
  focusStyle: FocusStyle;
  onFocusStyle: (style: FocusStyle) => void;
  /**
   * What a layer that is on cannot draw just now, in a few words: the
   * currents at an hour they do not reach.
   */
  notes?: Partial<Record<"currents", string | null>>;
}

/**
 * The chart a first visit opens on (src/App.tsx): the particles, the
 * tidal depth (the Tide field), the names, and no loupe.
 */
export const LAYER_DEFAULTS: {
  wind: WindLayers;
  layers: ChartLayers;
  satellite: SatelliteOption;
  /** The sessions riders have shared (src/SharedSessions.tsx). */
  sessions: boolean;
  focusStyle: FocusStyle;
} = {
  wind: DEFAULT_WIND,
  layers: {
    // Off by default (the owner's ruling of 2026-11-03): a first visit's
    // eye went to the figures in the water, and the chart is lighter without.
    depths: false,
    names: true,
    // The tidal depth and the rain follow the map's one field
    // (force5/src/mapField.ts): the depth under Tide, the rain under
    // Weather. A first visit has Tide.
    foil: true,
    // Off by default: nothing of it is read until a rider asks for it.
    currents: false,
    rain: false,
    // The measured wind at the weather stations and buoys. On the Spot
    // finder's plain map always (src/App.tsx); on the full chart off until
    // asked for, so the forecast's own wind is the chart's first word there.
    live: false,
  },
  satellite: "off",
  sessions: true,
  focusStyle: "off",
};

/** One layer: its name, whether it is on, and its switch. */
export interface LayerSwitch {
  id: string;
  name: string;
  on: boolean;
  press: () => void;
  /** The chart part it switches, for the specs and the stored choice. */
  layer?: keyof ChartLayers;
  /** What it draws, where the name does not say; or what it cannot draw just now, while it is on. */
  note?: string | null;
}

/**
 * The layers a rider switches on the full chart, in the order its Layers
 * sheet (src/LayersSheet.tsx) lists them, a row each: the wind measured
 * at the stations, the sea's currents and depths, the wind's particles, and
 * the loupe round the chosen spot. What colours the map (the coloured wind, the waves, the sky
 * and rain, the tidal depth) is the field, chosen above them, not a layer
 * (the ruling of 2026-11-07), and the satellite photo under the chart is a
 * choice of three, on a row of its own. The names are always drawn, the
 * depths (their tints, contours, soundings and the land's relief) are one
 * switch, off until asked for (the ruling of 2026-11-03), and the loupe is on
 * or off (the range ring went on 2026-11-08).
 */
export function layerSwitches({
  wind,
  onWind,
  layers,
  onLayersChange,
  focusStyle,
  onFocusStyle,
  notes = {},
}: LayerChoices): LayerSwitch[] {
  const part = (
    key: keyof ChartLayers,
    name: string,
    note: string,
  ): LayerSwitch => ({
    id: key,
    name,
    on: layers[key],
    press: () => onLayersChange({ ...layers, [key]: !layers[key] }),
    layer: key,
    note: (layers[key] && key === "currents" && notes[key]) || note,
  });
  return [
    part("live", "Measured wind", "At weather stations and buoys"),
    part("currents", "Currents", CLOSER_IN),
    part("depths", "Depths", CLOSER_IN),
    {
      id: "wind-particles",
      name: "Moving wind lines",
      on: wind.particles,
      press: () => onWind({ ...wind, particles: !wind.particles }),
    },
    {
      id: "focus-loupe",
      name: "Compass round your spot",
      on: focusStyle === "loupe",
      press: () => onFocusStyle(focusStyle === "loupe" ? "off" : "loupe"),
    },
  ];
}
