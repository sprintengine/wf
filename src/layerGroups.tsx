import type { ReactNode } from "react";
import type { SatelliteOption } from "../force5/src/satellite";
import type { ChartLayers } from "../force5/src/WindMap";
import type { FocusStyle } from "../force5/src/focus";
import type { WindLayers } from "../force5/src/windLayer";
import { DEFAULT_WIND } from "../force5/src/windLayers";
import {
  CurrentsGlyph,
  HighTideGlyph,
  LiveWindGlyph,
  LoupeGlyph,
  LowTideGlyph,
  ParticlesGlyph,
  SoundingsGlyph,
} from "./chartGlyphs";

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
  /** The satellite image under the chart: off, or which tide's. */
  satellite: SatelliteOption;
  onSatellite: (option: SatelliteOption) => void;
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
  focusStyle: "off",
};

/** One layer: its name, its glyph, whether it is on, and its switch. */
export interface LayerTile {
  id: string;
  name: string;
  glyph: ReactNode;
  on: boolean;
  press: () => void;
  /** The chart part it switches, for the specs and the stored choice. */
  layer?: keyof ChartLayers;
  /** What it cannot draw just now, while it is on. */
  note?: string | null;
}

export interface LayerGroup {
  id: "wind" | "sea" | "ground" | "focus";
  name: string;
  tiles: LayerTile[];
}

/**
 * The layers a rider switches on the full chart, in the groups and the order
 * its Layers sheet (src/LayersSheet.tsx) shows them: the wind, the sea, the
 * satellite photo under the chart, and the loupe round the chosen spot. What
 * colours the map (the coloured wind, the waves, the sky and rain, the tidal
 * depth) is the field, chosen above them, not a layer (the ruling of
 * 2026-11-07). The names are always drawn, the depths (their tints, contours,
 * soundings and the land's relief) are one switch under the Sea, off until
 * asked for (the ruling of 2026-11-03), the satellite is high tide, low tide
 * or none, and the loupe is on or off (the range ring went on 2026-11-08).
 */
export function layerGroups({
  wind,
  onWind,
  layers,
  onLayersChange,
  satellite,
  onSatellite,
  focusStyle,
  onFocusStyle,
  notes = {},
}: LayerChoices): LayerGroup[] {
  const part = (
    key: keyof ChartLayers,
    name: string,
    glyph: ReactNode,
  ): LayerTile => ({
    id: key,
    name,
    glyph,
    on: layers[key],
    press: () => onLayersChange({ ...layers, [key]: !layers[key] }),
    layer: key,
    note: layers[key] && key === "currents" ? notes[key] : null,
  });
  return [
    {
      id: "wind",
      name: "Wind",
      tiles: [
        {
          id: "wind-particles",
          name: "Particles",
          glyph: <ParticlesGlyph size={16} />,
          on: wind.particles,
          press: () => onWind({ ...wind, particles: !wind.particles }),
        },
        part("live", "Live wind", <LiveWindGlyph size={16} />),
      ],
    },
    {
      id: "sea",
      name: "Sea",
      tiles: [
        part("currents", "Currents", <CurrentsGlyph size={16} />),
        part("depths", "Depths", <SoundingsGlyph size={16} />),
      ],
    },
    {
      id: "ground",
      name: "Satellite photo",
      tiles: [
        {
          id: "satellite",
          name:
            satellite === "low"
              ? "Satellite, low tide"
              : "Satellite, high tide",
          glyph:
            satellite === "low" ? (
              <LowTideGlyph size={16} />
            ) : (
              <HighTideGlyph size={16} />
            ),
          on: satellite !== "off",
          // Off, then high tide, then low, then off again.
          press: () =>
            onSatellite(
              satellite === "off"
                ? "high"
                : satellite === "high"
                  ? "low"
                  : "off",
            ),
        },
      ],
    },
    {
      id: "focus",
      name: "Round your spot",
      tiles: [
        {
          id: "focus-loupe",
          name: "Loupe",
          glyph: <LoupeGlyph size={16} />,
          on: focusStyle === "loupe",
          press: () => onFocusStyle(focusStyle === "loupe" ? "off" : "loupe"),
        },
      ],
    },
  ];
}
