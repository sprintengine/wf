/**
 * The parts of the site that are switched on, fixed when the site is built.
 *
 * Each is off unless its variable is "1" at build time: VITE_FEATURE_GUST,
 * VITE_FEATURE_MARKET, VITE_FEATURE_COMMUNITY, VITE_FEATURE_COMMENTS (the
 * comments on spots, lost and found things and listings),
 * VITE_FEATURE_LOST_FOUND, VITE_FEATURE_SESSIONS
 * (riders' activities, their profiles, friends and the leaderboards), VITE_FEATURE_EVENTS
 * (events on the maps), VITE_FEATURE_BRITAIN (Britain's riding places),
 * VITE_FEATURE_POINTS (what riders earn for helping:
 * ratings, upvotes, levels and their pages). Off, a section leaves the site menu (the community
 * stays there as "Coming soon"), its paths send the reader on to the map at `/` (src/main.tsx), and
 * Gust never appears. The API has the same
 * switches without the VITE_ (market/api/src/env.ts), so a section that is
 * off here cannot be reached around the page either: turn both on together.
 */
export interface SiteFeatures {
  gust: boolean;
  market: boolean;
  community: boolean;
  comments: boolean;
  lostFound: boolean;
  events: boolean;
  sessions: boolean;
  /** Britain's riding places, beside Ireland's (src/britishPlaces.ts). */
  britain: boolean;
  points: boolean;
}

const on = (value: string | undefined) => value === "1";

export const FEATURES: Readonly<SiteFeatures> = {
  gust: on(import.meta.env.VITE_FEATURE_GUST),
  market: on(import.meta.env.VITE_FEATURE_MARKET),
  community: on(import.meta.env.VITE_FEATURE_COMMUNITY),
  comments: on(import.meta.env.VITE_FEATURE_COMMENTS),
  lostFound: on(import.meta.env.VITE_FEATURE_LOST_FOUND),
  events: on(import.meta.env.VITE_FEATURE_EVENTS),
  sessions: on(import.meta.env.VITE_FEATURE_SESSIONS),
  britain: on(import.meta.env.VITE_FEATURE_BRITAIN),
  points: on(import.meta.env.VITE_FEATURE_POINTS),
};
