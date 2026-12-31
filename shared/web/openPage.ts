/**
 * Goes to a page of the site, as a press on a link to it would. Where the page
 * on screen can draw it itself (the map, src/PagesOverMap.tsx; a spot's page,
 * src/SpotPages.tsx) it takes the event and nothing is loaded again; anywhere
 * else it is a page load.
 */
export const OPEN_EVENT = "wingfoil:open";

export function openPage(href: string): void {
  const taken = !window.dispatchEvent(
    new CustomEvent(OPEN_EVENT, { detail: href, cancelable: true }),
  );
  if (!taken) window.location.assign(href);
}
