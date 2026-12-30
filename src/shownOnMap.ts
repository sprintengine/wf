/**
 * What the button for events (src/EventsMenu.tsx) and the events on the map
 * (src/MapEvents.tsx) share: which of what riders put on the map is shown,
 * kept on this device, and whether the reader has asked to add an event.
 */
import { FEATURES } from "../shared/web/features";

/** Whether this build has anything for that button to show. */
export const EVENTS_MENU =
  FEATURES.events || FEATURES.lostFound || FEATURES.sessions;

const KEY = "wingfoil.map-shown.v1";

export interface ShownOnMap {
  events: boolean;
  lostFound: boolean;
  sessions: boolean;
}

export interface MapEventsState extends ShownOnMap {
  adding: boolean;
}

function kept(): ShownOnMap {
  let was: Partial<ShownOnMap> | null = null;
  try {
    was = JSON.parse(localStorage.getItem(KEY) ?? "null");
  } catch {
    // Storage shut, or something else's words in it: the defaults.
  }
  return {
    events: was?.events !== false,
    lostFound: was?.lostFound !== false,
    sessions: was?.sessions !== false,
  };
}

let state: MapEventsState | null = null;
const listeners = new Set<() => void>();

export const mapEventsState = (): MapEventsState =>
  (state ??= { ...kept(), adding: false });

export function changeMapEvents(change: Partial<MapEventsState>): void {
  const next = { ...mapEventsState(), ...change };
  state = next;
  if ("events" in change || "lostFound" in change || "sessions" in change)
    try {
      const { events, lostFound, sessions } = next;
      localStorage.setItem(
        KEY,
        JSON.stringify({ events, lostFound, sessions }),
      );
    } catch {
      // Kept for this visit only.
    }
  for (const listener of [...listeners]) listener();
}

export function onMapEvents(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
