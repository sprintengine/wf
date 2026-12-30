/**
 * A recorded session its rider has shared on the map: for a day, and then it
 * is deleted. What is sent is only what is drawn. The file, the clock times in
 * it and the ends of the track (spot/web/track/share.ts) stay on the rider's
 * device.
 */

/** How long a session is on the map. */
export const SHARED_HOURS = 24;
/** How many one rider can have on it at once. */
export const SHARED_AT_ONCE = 3;
/** How many the map is given, the newest. */
export const SESSIONS_MAX = 200;
export const LINES_MAX = 600;
export const POINTS_MAX = 3000;

/** The coast the map covers: a session further off could not be seen on it. */
export const COAST = { west: -13, south: 50.5, east: -4.5, north: 56.5 };

export const onTheCoast = (lon: number, lat: number) =>
  lon >= COAST.west &&
  lon <= COAST.east &&
  lat >= COAST.south &&
  lat <= COAST.north;

/** Longitude, then latitude. */
export type Position = [number, number];

/** A stretch ridden at one of the track's speeds (spot/web/track/track.ts `SPEED_BANDS`). */
export interface SharedLine {
  band: number;
  points: Position[];
}

export interface SessionInput {
  /** The day it was ridden in Ireland, YYYY-MM-DD: never the time. */
  day: string;
  km: number;
  minutes: number;
  topKnots: number | null;
  lines: SharedLine[];
}

/** A shared session as the map marks it. */
export interface SharedSession extends Omit<SessionInput, "lines"> {
  id: string;
  /** The rider's nickname. */
  name: string;
  /** The nearest riding place, or null with none near. */
  spotId: string | null;
  spotName: string | null;
  /** A point of its own line: where it is put with no riding place near. */
  at: Position;
  /** When it goes, ISO. */
  until: string;
  mine: boolean;
  /** How many riders reported it: for the site's team alone. */
  flags?: number;
}

export interface SharedSessions {
  sessions: SharedSession[];
}

export interface SessionTrack {
  lines: SharedLine[];
}
