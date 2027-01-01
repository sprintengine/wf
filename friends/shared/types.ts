/**
 * Friends: what the pages and the API (friends/api) say to each other. Plain
 * data, imported by both sides.
 *
 * Adding somebody takes one press and asks nobody, since it shows nothing a
 * member could not see before. What it would show, the events somebody is
 * going to, takes two: each has to have added the other.
 */

export interface Person {
  handle: string;
  name: string;
  /** Their picture (site/shared/face.ts). */
  face: number;
  /** On the site now, unless they hide it. Only told to somebody signed in. */
  online?: true;
}

export interface FriendSettings {
  /** Whether somebody who types their email is shown their nickname. */
  byEmail: boolean;
  /** Whether signed-in members are shown that they are online. */
  showOnline: boolean;
}

export interface Friends extends FriendSettings {
  /** Those the reader has added, by name. */
  friends: Person[];
  /** Those who added the reader and are not added back, the latest first. */
  addedYou: Person[];
  /** What the reader's own link ends in. */
  code: string;
}

/** Somebody a search found. */
export interface Found extends Person {
  /** Where they last published an activity, which tells two of a name apart. */
  spot: string | null;
  added: boolean;
}

/** Whose link it is, as whoever opens it is told, signed in or not. */
export interface Invite extends Person {
  mine: boolean;
  added: boolean;
}

/** An event a friend is going to. */
export interface GoingTo {
  id: string;
  title: string;
  spotName: string;
  day: string;
  from: string;
}

/** What a rider's page says beside their activities. */
export interface RiderCard extends Person {
  mine: boolean;
  added: boolean;
  addedYou: boolean;
  /** Null where the site gives none. */
  points: number | null;
  /** Empty unless each has added the other. */
  going: GoingTo[];
}

/** How somebody was found, where their nickname alone is not enough to add them. */
export interface FoundBy {
  code?: string;
  email?: string;
}

/** How often an open page says that its rider is there. */
export const ONLINE_PING_MS = 2 * 60 * 1000;
/** How long that holds: a ping, and time for a slow one. */
export const ONLINE_MS = 3 * 60 * 1000;

export const FRIENDS_MAX = 500;
/** How many a search answers with. */
export const FOUND_MAX = 8;
export const QUERY_MAX = 254;

export const isEmail = (text: string) =>
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text.trim());
