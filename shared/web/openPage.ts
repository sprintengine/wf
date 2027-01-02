/**
 * Goes to a page of the site, as a press on a link to it would. Where the page
 * on screen can draw it itself (src/PagesOverMap.tsx) it takes the event and
 * nothing is loaded again; on the landing page it is a page load.
 */
export const OPEN_EVENT = "wingfoil:open";

export function openPage(href: string): void {
  const taken = !window.dispatchEvent(
    new CustomEvent(OPEN_EVENT, { detail: href, cancelable: true }),
  );
  if (!taken) window.location.assign(href);
}

/** How many pages over the map this history entry is, 0 for the map itself. */
export const pagesOverMap = (): number => {
  const state = history.state as { overMap?: unknown } | null;
  return typeof state?.overMap === "number" ? state.overMap : 0;
};

/**
 * A new history entry for a page opened from another. Over the map it counts
 * one more, so that the way back to the map knows how far that is; `first` is
 * the one that opens over the map itself. Over a page loaded alone it says only
 * that the site is behind it, which its way back asks
 * (shared/web/BackButton.tsx).
 */
export function pushPage(url: string | URL, first = false): void {
  const pages = pagesOverMap();
  history.pushState(
    pages || first ? { overMap: pages + 1 } : { fromSite: true },
    "",
    url,
  );
}
