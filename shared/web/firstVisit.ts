/**
 * A rider's first visit: the tour is offered on it (src/Tour.tsx), and
 * installing the site is not, so the two are never on the screen together.
 *
 * It lasts `FIRST_VISIT_MS` from the first page that is not the landing page
 * (landing/web/visitor.ts `markVisited`), however many pages are loaded in it.
 * A time and not the tab, since a phone keeps a tab open for weeks.
 */
export const FIRST_VISIT_KEY = "wingfoil.first-visit.v1";
/** Left once the tour was taken or turned down. */
export const TOUR_KEY = "wingfoil.tour.v2";
export const FIRST_VISIT_MS = 12 * 3600_000;

type Store = Pick<Storage, "getItem" | "setItem">;

const device = (): Store | null => {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
};

/** Records the start of a first visit. */
export function startFirstVisit(storage = device(), now = Date.now()) {
  try {
    storage?.setItem(FIRST_VISIT_KEY, String(now));
  } catch {
    // Best effort: the tour is in the menu.
  }
}

/** Whether this is still the rider's first visit. */
export function onFirstVisit(storage = device(), now = Date.now()): boolean {
  try {
    const since = storage?.getItem(FIRST_VISIT_KEY);
    return since != null && Math.abs(now - Number(since)) < FIRST_VISIT_MS;
  } catch {
    return false;
  }
}

/** Whether to offer the tour: on a first visit, until it is answered. */
export function offersTour(storage = device(), now = Date.now()): boolean {
  try {
    return onFirstVisit(storage, now) && storage?.getItem(TOUR_KEY) === null;
  } catch {
    return false;
  }
}

/** The tour was taken or turned down: it is not offered again. */
export function answerTour(storage = device()) {
  try {
    storage?.setItem(TOUR_KEY, "answered");
  } catch {
    // Best effort: it may be offered once more.
  }
}
