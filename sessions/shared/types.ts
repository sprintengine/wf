/**
 * A recorded session its rider has saved. It is theirs to look back on, in
 * their own list, until they delete it, and nobody else's to see until they
 * choose. There are two choices for each: to publish it (`published`), which
 * puts it on their profile for other members and counts it on the
 * leaderboards, and to put it on the map for everyone, for a day (`onMap`).
 *
 * What is sent is only what is drawn and counted. The file, the clock times in
 * it and the ends of the track (cut.ts) stay on the rider's
 * device.
 */

/** How long a session is on the map. */
export const SHARED_HOURS = 24;
/** How many one rider can have on it at once. */
export const SHARED_AT_ONCE = 3;
/** How far from a spot an activity still counts as there: the beach beside it. */
export const AT_SPOT_KM = 5;
/** How many a spot's page is given, the latest. */
export const AT_SPOT_MAX = 24;
/** How many the map is given, the newest. */
export const SESSIONS_MAX = 200;
export const LINES_MAX = 600;
export const POINTS_MAX = 3000;
/** Faster than anyone has gone on a wing: a file that says so was not one. */
export const FASTEST_KNOTS = 45;
/** How many places a leaderboard has. */
export const BOARD_MAX = 50;

/** The coast the map covers: a session further off could not be seen on it. */
export const COAST = { west: -13, south: 50.5, east: -4.5, north: 56.5 };

export const onTheCoast = (lon: number, lat: number) =>
  lon >= COAST.west &&
  lon <= COAST.east &&
  lat >= COAST.south &&
  lat <= COAST.north;

/** Longitude, then latitude. */
export type Position = [number, number];

/** A stretch ridden at one of the track's speeds (track.ts `SPEED_BANDS`). */
export interface SharedLine {
  band: number;
  points: Position[];
}

/** What a session comes to: worked out on the rider's device, from the file. */
export interface SessionFigures {
  km: number;
  minutes: number;
  topKnots: number | null;
  jibes: number;
}

export interface SessionInput extends SessionFigures {
  /** The day it was ridden in Ireland, YYYY-MM-DD: never the time. */
  day: string;
  lines: SharedLine[];
  published: boolean;
  onMap: boolean;
}

/** What may be changed about one that is saved. */
export type SessionChange = Partial<Pick<SessionInput, "published" | "onMap">>;

/** A saved session, as a rider's list has it. */
export interface SavedSession extends SessionFigures {
  id: string;
  day: string;
  /** The nearest riding place, or null with none near. */
  spotId: string | null;
  spotName: string | null;
  /** When it goes from the map, ISO, or null while it is not on it. */
  until: string | null;
  published: boolean;
  /** Its route as a small drawing: an SVG path in a box 100 by 100. */
  sketch: string;
  /** How many riders reported it: for the site's team alone. */
  flags?: number;
}

/** A session on the map, as the map marks it. */
export interface SharedSession extends SavedSession {
  /** The rider's nickname. */
  name: string;
  /** Their picture (site/shared/face.ts). An older answer has none. */
  face?: number;
  /** The rider's handle, where they have a profile: something published. */
  rider: string | null;
  /** A point of its own line: where it is put with no riding place near. */
  at: Position;
  until: string;
  mine: boolean;
}

export interface SharedSessions {
  sessions: SharedSession[];
}

/** One ridden at a spot, as the spot's page has it: published, or on the map. */
export interface SpotSession extends SavedSession {
  /** The rider's nickname. */
  name: string;
  /** Their picture (site/shared/face.ts). */
  face: number;
  mine: boolean;
  /** The reader has added them. */
  friend?: true;
  /** On the site now. Only told to somebody signed in. */
  online?: true;
}

export const FRIENDS_FIRST_DAYS = 14;

export interface SpotSessions {
  /** Friends' from the last FRIENDS_FIRST_DAYS days, then the rest: the latest first in each. */
  sessions: SpotSession[];
  /** How many more a member would be given. */
  more: number;
}

export interface SessionTrack {
  lines: SharedLine[];
}

/** A rider's own sessions, the latest first, or what another has published. */
export interface RiderSessions {
  handle: string;
  name: string;
  /** Their picture (site/shared/face.ts). An older answer has none. */
  face?: number;
  mine: boolean;
  sessions: SavedSession[];
  /** Theirs now: first, second and third places on the leaderboards. */
  trophies: Trophy[];
  /** The months and years they won, the latest first. An older answer has none. */
  awards?: Award[];
}

export const BOARDS = ["speed", "distance", "longest", "jibes"] as const;
/** The fastest once, the furthest in all, the furthest in one, or the most jibes in all. */
export type Board = (typeof BOARDS)[number];

export const PERIODS = ["month", "year", "all"] as const;
/** This month, this year, or since the start. */
export type Period = (typeof PERIODS)[number];

export interface Standing {
  /** Riders level with each other share a place. */
  place: number;
  handle: string;
  name: string;
  /** Their picture (site/shared/face.ts). An older answer has none. */
  face?: number;
  value: number;
  mine: boolean;
  /** On the site now. Only told to somebody signed in. */
  online?: true;
}

export interface Trophy {
  board: Board;
  period: Period;
  /** 1, 2 or 3. */
  place: number;
}

/** A month or a year that was won: "2027-01" or "2027". It is kept for good. */
export interface Award {
  board: Board;
  period: string;
  value: number;
  /** Its page's, told to its rider alone: whoever has it can see the page. */
  id?: string;
}

/** An award on its own page, for anybody with its link. */
export interface SharedAward extends Award {
  id: string;
  /** The rider's nickname. */
  name: string;
  /** Their picture (site/shared/face.ts). */
  face: number;
}

export interface Winner {
  board: Board;
  value: number;
  handle: string;
  name: string;
  /** Their picture (site/shared/face.ts). */
  face: number;
}
/** The last year and the last month that were won, where there are any. */
export interface Winners {
  periods: { period: string; winners: Winner[] }[];
}

/** What a rider has won and not been shown yet. */
export interface FreshAwards {
  awards: Award[];
  /** The last month whose winners are picked, or null before the first. */
  upTo: string | null;
}

/** Every board of one period. */
export type Leaderboards = Record<Board, Leaderboard>;

export interface Leaderboard {
  standings: Standing[];
  /** The reader's own place, wherever it is, or null with none. */
  mine: Standing | null;
}

/** A watch that sends its rides to its rider's list (sessions/shared/watch.ts). */
export interface LinkedWatch {
  id: string;
  /** The day it was linked, YYYY-MM-DD in Ireland. */
  linked: string;
}

/** The middle point of the longest line: on the water, and never an end of the track. */
export function markOf(lines: readonly SharedLine[]): Position {
  const longest = lines.reduce((a, b) =>
    b.points.length > a.points.length ? b : a,
  );
  return longest.points[longest.points.length >> 1];
}
