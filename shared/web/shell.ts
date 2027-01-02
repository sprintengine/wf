/**
 * Keeps the page on the device, for the site to open with no signal: the
 * service worker (public/sw.js) is put in place once a page has been drawn, and
 * told which code it was drawn from. It asks the network first for every
 * address, so a release is seen at once by whoever has a connection.
 */
import { API_ROOT } from "./http";

/** One worker for the site, for this and for notifications (./push.ts). */
export const WORKER_URL = `/sw.js?api=${encodeURIComponent(API_ROOT)}`;

/** After the page, its map and its forecast, which it must not share the line with. */
const SETTLED_MS = 6000;

/** The code this page has read, by its path. */
const codeRead = (): string[] => [
  ...new Set(
    [
      ...performance.getEntriesByType("resource").map(({ name }) => name),
      ...[
        ...document.querySelectorAll<HTMLLinkElement>(
          'link[rel="stylesheet"], link[rel="modulepreload"]',
        ),
      ].map(({ href }) => href),
    ]
      .map((url) => new URL(url, window.location.href))
      .filter(
        ({ origin, pathname }) =>
          origin === window.location.origin && pathname.startsWith("/assets/"),
      )
      .map(({ pathname }) => pathname),
  ),
];

async function keepShell(): Promise<void> {
  const entry = document
    .querySelector('script[type="module"][src]')
    ?.getAttribute("src");
  if (!entry || !navigator.onLine) return;
  await navigator.serviceWorker.register(WORKER_URL, { scope: "/" });
  const { active } = await navigator.serviceWorker.ready;
  active?.postMessage({
    type: "drawn",
    entry,
    files: [...new Set([entry, ...codeRead()])],
  });
}

/** From the entry, on a page that is the site's own and not a picture of it. */
export function startShell(): void {
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;
  const settle = () =>
    window.setTimeout(() => void keepShell().catch(() => {}), SETTLED_MS);
  if (document.readyState === "complete") settle();
  else window.addEventListener("load", settle, { once: true });
}
