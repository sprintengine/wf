/**
 * Events on the map: what the site and the API (events/api) say to each
 * other. Plain data and small rules, imported by both sides.
 */

export const TITLE_MAX = 60;
export const BY_MAX = 40;
export const DETAILS_MAX = 1000;
/** How far ahead an event can be put up. */
export const AHEAD_DAYS = 180;
/** An event is deleted by itself this long after its day. */
export const KEPT_DAYS = 30;
/** How many photos one person can add to an event, and how many it holds. */
export const PHOTOS_EACH = 10;
export const PHOTOS_MAX = 100;

export const EVENT_KINDS = [
  "session",
  "meetup",
  "cleanup",
  "lesson",
  "race",
  "swap",
  "other",
] as const;
export type EventKind = (typeof EVENT_KINDS)[number];

export const EVENT_KIND_NAMES: Record<EventKind, string> = {
  session: "Group session",
  meetup: "Meet-up",
  cleanup: "Beach clean",
  lesson: "Lesson or demo",
  race: "Race",
  swap: "Gear swap",
  other: "Something else",
};

/** What its author says. The day and the times are Irish: YYYY-MM-DD, HH:MM. */
export interface EventInput {
  kind: EventKind;
  title: string;
  spotId: string;
  day: string;
  from: string;
  /** Later the same day. */
  to: string;
  /** The brand or club whose event it is. */
  by: string | null;
  details: string;
  photoKey: string | null;
}

/** A photo somebody who is going has added. Who, is told to nobody. */
export interface EventPhoto {
  id: string;
  url: string;
  /** The reader added it. */
  mine: boolean;
}

export interface MapEvent extends Omit<EventInput, "photoKey"> {
  id: string;
  spotName: string;
  photoUrl: string | null;
  /** In the order they were added. */
  photos: EventPhoto[];
  /** How many have said they are going. Who they are is told to their friends alone. */
  going: number;
  /** The nicknames of those of them who are the reader's friends, each having added the other. */
  friends?: string[];
  /** The reader is one of them. */
  iAmGoing: boolean;
  /** The reader put it up. */
  mine: boolean;
  /** How many people have flagged it. Sent to the site's team only. */
  flags?: number;
}

export interface EventsList {
  /** Soonest first. */
  events: MapEvent[];
}
