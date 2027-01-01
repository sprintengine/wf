/*
 * Shows what the site tells a rider of on their phone or computer, with the
 * site shut, and opens it when it is pressed. It is there once a rider has
 * turned that on (shared/web/push.ts), and does nothing else: it keeps no page
 * and answers no request, so the site is always the one that was released.
 *
 * The messages are notifications/shared/types.ts's PushMessage.
 */
const API = new URL(self.location.href).searchParams.get("api") ?? "";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) =>
  event.waitUntil(self.clients.claim()),
);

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
