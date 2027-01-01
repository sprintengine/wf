/**
 * What the Settings page (src/SettingsParts.tsx) reads from the map under it
 * (src/App.tsx): the wind models that answered, and the rider's week at a spot
 * of theirs. The page asks as it opens, since the map reads neither until then.
 */
import { useEffect, useSyncExternalStore } from "react";
import type { ModelAvailability } from "../force5/src/manifests";
import type { SettingsWeek } from "./SettingsParts";

export interface SettingsData {
  /** The wind models, and whether each one's forecast could be read. */
  models: readonly ModelAvailability[];
  /** The rider's week at a spot of theirs; null until one is rated. */
  week: SettingsWeek | null;
}

let asked = false;
let data: SettingsData = { models: [], week: null };
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((listener) => listener());
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

/** For the map: whether the Settings page is open. */
export const useSettingsAsked = () =>
  useSyncExternalStore(subscribe, () => asked);

/** For the map: what the page is shown. */
export function giveSettings(next: SettingsData): void {
  if (next.models === data.models && next.week === data.week) return;
  data = next;
  tell();
}

/** For the page: what the map has, asked for while the page is open. */
export function useSettingsData(): SettingsData {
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
