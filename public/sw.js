/*
 * The site's service worker, for two things.
 *
 * It shows what the site tells a rider of on their phone or computer with the
 * site shut, once they have turned that on (shared/web/push.ts), and opens it
 * when it is pressed. The messages are notifications/shared/types.ts's
 * PushMessage.
 *
 * And it keeps the page itself: the HTML every address is answered with and the
 * code it was last drawn from, so that the site opens with no signal
 * (shared/web/shell.ts). Every address is asked of the network first, and the
 * page kept is the answer only where the network has none within PATIENCE_MS:
 * nobody with a connection is shown an old release. Nothing else is kept here:
 * the forecast is in the browser's own cache (force5/src/lastRead.ts), and no
 * answer of the API's ever is.
 */
const API = new URL(self.location.href).searchParams.get("api") ?? "";

const SHELL = "wingfoil-shell-v1";
/** How long the network has before the page kept is drawn in its place. */
const PATIENCE_MS = 2500;
/** The page's own code, named for its content. */
const isCode = (path) => path.startsWith("/assets/");
/** The site's code in an HTML page: what tells one release from another. */
const entryOf = (html) =>
  /<script type="module"[^>]* src="([^"]+)"/.exec(html)?.[1] ?? null;
/** An address that is a page, not a file, a picture or the API. */
const isPage = (path) =>
  !/^\/(api|share|weather|marine)\//.test(path) && !/\.[a-z0-9]+$/i.test(path);

/** The page was last answered from here: its code is too. */
let kept = false;

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) =>
  event.waitUntil(self.clients.claim()),
);

async function page(request, asked) {
  const shell = await (await caches.open(SHELL)).match("/");
  if (!shell) return asked;
  let timer;
  const answer = await Promise.race([
    asked.catch(() => null),
    new Promise((done) => (timer = setTimeout(done, PATIENCE_MS, null))),
  ]);
  clearTimeout(timer);
  kept = !answer;
  return answer ?? shell;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  if (request.mode === "navigate") {
    if (isPage(url.pathname)) event.respondWith(page(request, fetch(request)));
  } else if (kept && isCode(url.pathname))
    event.respondWith(
      caches.match(request.url).then((hit) => hit ?? fetch(request)),
    );
});

/**
 * Keeps the page that said it is drawn, and the code it was drawn from, all of
 * which the browser has just read: nothing but the HTML of a new release is
 * asked of the network. What an older release was drawn from goes.
 */
async function keep({ entry, files }) {
  const cache = await caches.open(SHELL);
  const shell = await cache.match("/");
  const same = !!shell && entryOf(await shell.text()) === entry;
  let fresh;
  if (!same) {
    fresh = await fetch("/", { cache: "no-cache" });
    // A release on its way out: on the next visit.
    if (!fresh.ok || entryOf(await fresh.clone().text()) !== entry) return;
    for (const old of await cache.keys()) await cache.delete(old);
  }
  await Promise.all(
    files.filter(isCode).map(async (path) => {
      if (await cache.match(path)) return;
      const file = await fetch(path, { cache: "force-cache" });
      if (!file.ok) throw new Error(`${path} ${file.status}`);
      await cache.put(path, file);
    }),
  );
  // Last, so that a page is never kept without its code.
  if (fresh) await cache.put("/", fresh);
}

self.addEventListener("message", (event) => {
  if (event.data?.type === "drawn")
    event.waitUntil(keep(event.data).catch(() => {}));
});

self.addEventListener("push", (event) => {
  const { id, title, body, href } = event.data.json();
  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      tag: id,
      data: { id, href },
      icon: "/icon-192.png",
    }),
  );
});

const opened = async (id) => {
  const subscription = await self.registration.pushManager.getSubscription();
  if (!subscription) return;
  await fetch(`${API}/api/notifications/opened`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ endpoint: subscription.endpoint, id }),
  }).catch(() => {});
};

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const { id, href } = event.notification.data;
  event.waitUntil(Promise.all([self.clients.openWindow(href), opened(id)]));
});
