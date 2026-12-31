import type { EventKind } from "../../events/shared/types";

/**
 * The lines of each kind of event's glyph, on a 24-unit grid: on the map for
 * one with neither a picture nor a name behind it, and on its page.
 */
export const EVENT_KIND_ICONS: Record<EventKind, readonly string[]> = {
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
