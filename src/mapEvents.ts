/**
 * What the button for events (src/EventsMenu.tsx) and the events on the map
 * (src/MapEvents.tsx) share: which of what riders put on the map is shown,
 * kept on this device, and whether the reader has asked to add an event.
 */
import type { ItemFace } from "../force5/src/mapItems";
import {
  EVENT_KIND_NAMES,
  type EventKind,
  type MapEvent,
} from "../events/shared/types";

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

/** What stands for an event with neither a picture nor a name behind it. */
const ICONS: Record<EventKind, readonly string[]> = {
  session: [
    "M2.5 9c3-3 6 3 9.5 0s6-3 9.5 0",
    "M2.5 15.5c3-3 6 3 9.5 0s6-3 9.5 0",
  ],
  meetup: ["M4.5 6.5h15v13h-15z", "M4.5 10.5h15M8.5 4v4M15.5 4v4"],
  cleanup: ["M5 19c0-9 5-14 14-14 0 9-5 14-14 14Z", "M5 19l8-8"],
  lesson: ["M3 9.5l9-4 9 4-9 4z", "M7 11.5v4.5c3 2 7 2 10 0v-4.5"],
  race: ["M6 20.5v-16", "M6 5h12l-3 4 3 4H6"],
  swap: ["M4 8.5h14l-3.5-3.5", "M20 15.5H6l3.5 3.5"],
  other: ["M4.5 6.5h15v13h-15z", "M4.5 10.5h15M8.5 4v4M15.5 4v4"],
};

/**
 * A brand or club's name as a circle has room for it: a short one whole, a
 * longer one's initials ("Copper Coast Foilers" is CCF).
 */
export function shortName(name: string): string {
  const words = name
    .split(/[\s-]+/)
    .filter((word) => /[\p{L}\p{N}]/u.test(word));
  const whole = words.join(" ");
  if ([...whole].length <= 4) return whole;
  return words
    .slice(0, 3)
    .map((word) => [...word][0].toUpperCase())
    .join("");
}

export function eventFace({
  photoUrl,
  by,
  kind,
}: Pick<MapEvent, "photoUrl" | "by" | "kind">): ItemFace {
  if (photoUrl) return { picture: photoUrl };
  const letters = by && shortName(by);
  return letters ? { letters } : { icon: ICONS[kind] };
}

/** "Beach clean, 10:00 to 12:00". */
export const eventLine = ({
  kind,
  from,
  to,
}: Pick<MapEvent, "kind" | "from" | "to">) =>
  `${kind === "other" ? "" : `${EVENT_KIND_NAMES[kind]}, `}${from} to ${to}`;

/** "Sat 13 June", with the year when it is not this one. */
export const eventDay = (day: string, today: string) =>
  new Intl.DateTimeFormat("en-GB", {
    timeZone: "UTC",
    weekday: "short",
    day: "numeric",
    month: "long",
    ...(day.slice(0, 4) === today.slice(0, 4) ? {} : { year: "numeric" }),
  })
    .format(Date.parse(`${day}T12:00:00Z`))
    .replace(",", "");

/** A clock time some hours on, and no later than the last minute of the day. */
export function hoursOn(time: string, hours: number): string {
  const hour = Number(time.slice(0, 2)) + hours;
  return hour > 23
    ? "23:59"
    : `${String(hour).padStart(2, "0")}${time.slice(2)}`;
}
