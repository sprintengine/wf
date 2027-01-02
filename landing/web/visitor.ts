/**
 * Who is shown the landing page (landing/web/LandingApp.tsx).
 *
 * A first-time visitor who opens the site's root is shown it. Somebody who
 * has used the site before is not: `/` is the Spot finder for them, as it
 * always was. Nor is somebody who opens the installed site, which on an iPhone
 * keeps nothing of what the browser did. `/?welcome` shows the page to anybody, so that a regular can
 * still read it and it can be linked to.
 *
 * "Used the site before" is read from what the site keeps on the device.
 * Every page but the landing page leaves `VISITED_KEY` behind, and the keys
 * that the site already kept count too, so nobody who was using the site
 * before the landing page existed is shown it.
 *
 * Small and free of everything else: src/main.tsx reads it before it asks for
 * any bundle.
 */

import { startFirstVisit } from "../../shared/web/firstVisit";

/** Left on the device by every page but the landing page. */
export const VISITED_KEY = "wingfoil.visited.v1";

/**
 * What the site already kept on a device: saved spots
 * (shared/web/favourites.ts), settings (force5/src/prefs.ts) and the tour
 * having been offered, as the site kept it until 31 December 2026.
 */
export const OLDER_KEYS: readonly string[] = [
  "wingfoil.spots.v1",
  "force5.prefs.v1",
  "wingfoil.tour.v1",
];

/** The root's query that shows the landing page to anybody. */
export const WELCOME_PARAM = "welcome";
export const WELCOME_HREF = `/?${WELCOME_PARAM}`;

type Store = Pick<Storage, "getItem" | "setItem">;

const device = (): Store | null => {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
};

/** Whether this device has used the site before. */
export function hasVisited(storage: Store | null = device()): boolean {
  // A browser that keeps nothing would be shown the landing page on every
  // visit, so it is treated as a regular's.
  if (!storage) return true;
  try {
    return [VISITED_KEY, ...OLDER_KEYS].some(
      (key) => storage.getItem(key) !== null,
    );
  } catch {
    return true;
  }
}

/**
 * Records that this device has used the site, and, the first time, that this
 * is its first visit (shared/web/firstVisit.ts). `first` is false in a build
 * that has no first visits (the end-to-end build's).
 */
export function markVisited(storage: Store | null = device(), first = true) {
  if (first && !hasVisited(storage)) startFirstVisit(storage);
  try {
    storage?.setItem(VISITED_KEY, "1");
  } catch {
    // Best effort: the visitor is shown the landing page once more.
  }
}

/**
 * Whether this address opens the landing page: the root with `?welcome`, or
 * the bare root on a device that has not used the site. `forNewVisitors` is
 * false in a build that keeps the root for the Spot finder alone (the
 * end-to-end build, `VITE_LANDING_FIRST_VISIT=0`).
 */
export function opensLanding(
  location: Pick<Location, "pathname" | "search">,
  visited: boolean,
  forNewVisitors = true,
): boolean {
  if (location.pathname !== "/") return false;
  if (new URLSearchParams(location.search).has(WELCOME_PARAM)) return true;
  const bare = location.search === "" || location.search === "?";
  return bare && forNewVisitors && !visited;
}
