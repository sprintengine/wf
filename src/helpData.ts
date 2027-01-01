/**
 * What Help (src/HelpPage.tsx) reads from the map under it (src/App.tsx): what
 * each layer draws now, the rider's stars and where the data comes from. The
 * page asks as it opens, since the map says none of it until then.
 */
import { useEffect, useSyncExternalStore, type ReactNode } from "react";
import type { StarsFrom } from "../force5/src/lead";
import type { Rider } from "../force5/src/stars";
import type { WaveUnits } from "../force5/src/units";
import type { WaveFrameModel } from "../force5/src/waveFrames";
import type FoilLegend from "./FoilLegend";

export interface HelpData {
  scale: string;
  rider: Rider;
  /** The rider's model, which the stars rate, and ECMWF past its run. */
  starsFrom: StarsFrom;
  /** The models the blend lays over each other (the display options). */
  blendModels: readonly string[];
  /** The tidal-depth key's readings (src/FoilLegend.tsx). */
  foil: Parameters<typeof FoilLegend>[0];
  /**
   * The Weather field, the sky and the rain: whether it is on, and what it
   * draws at the hour shown (or why it draws nothing there).
   */
  rain: { on: boolean; line: string | null };
  /**
   * The Waves field: whether it is on, what it draws at the hour shown (or
   * why it draws nothing there), and the wave model it draws (ECMWF's when
   * none is named, as src/useWaves.ts reads).
   */
  waves: {
    on: boolean;
    line: string | null;
    units?: WaveUnits;
    model?: WaveFrameModel;
  };
  sources: ReactNode;
  /** "Satellite: high tide (≈4.6 m)" while the image is on, else null. */
  satellite: string | null;
  /** Why the image is not drawn, when it was asked for and could not be. */
  satelliteError: string | null;
  /** The images' tides at the station nearest the map's centre, once known. */
  satelliteTides: { name: string; high: number; low: number } | null;
}

let asked = false;
let data: HelpData | null = null;
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((listener) => listener());
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

/** For the map: whether Help is open. */
export const useHelpAsked = () => useSyncExternalStore(subscribe, () => asked);

/** For the map: what the page is shown. */
export function giveHelp(next: HelpData): void {
  data = next;
  tell();
}

/** For the page: what the map has, or null until it is there. */
export function useHelpData(): HelpData | null {
  useEffect(() => {
    asked = true;
    tell();
    return () => {
      asked = false;
      tell();
    };
  }, []);
  return useSyncExternalStore(subscribe, () => data);
}
