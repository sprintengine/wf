import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";
import type { PushMessage } from "../notifications/shared/types";

/** `public/sw.js` is a file with no build: run here as a browser runs it. */
const SOURCE = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), "../public/sw.js"),
  "utf8",
);
const MESSAGE: PushMessage = {
  id: "n1",
  title: "Oisín replied to you at Inch Beach",
  body: "Yes, since Friday",
  href: "/spot/inch#comments",
};

function worker(query = "?api=") {
  const on = new Map<string, (event: unknown) => void>();
  const showNotification = vi.fn(async () => {});
  const openWindow = vi.fn(async () => {});
  const fetch = vi.fn(async () => new Response(null, { status: 204 }));
  new Function("self", "fetch", SOURCE)(
    {
      location: { href: `https://example.com/sw.js${query}` },
      addEventListener: (type: string, heard: (event: unknown) => void) =>
        on.set(type, heard),
      clients: { openWindow },
      registration: {
        showNotification,
        pushManager: {
          getSubscription: async () => ({ endpoint: "https://push/1" }),
        },
      },
    },
    fetch,
  );
  const say = async (type: string, event: object) => {
    let done: unknown;
    on.get(type)!({ ...event, waitUntil: (until: unknown) => (done = until) });
    await done;
  };
  return { on, say, showNotification, openWindow, fetch };
}

describe("the service worker", () => {
  it("shows what it is sent", async () => {
    const { say, showNotification } = worker();
    await say("push", { data: { json: () => MESSAGE } });
    expect(showNotification).toHaveBeenCalledWith(
      MESSAGE.title,
      expect.objectContaining({
        body: MESSAGE.body,
        data: { id: MESSAGE.id, href: MESSAGE.href },
      }),
    );
  });

  it("opens the page of one that is pressed, and says it was read", async () => {
    const { say, openWindow, fetch } = worker("?api=https%3A%2F%2Fapi.test");
    const close = vi.fn();
    await say("notificationclick", {
      notification: { close, data: { id: MESSAGE.id, href: MESSAGE.href } },
    });
    expect(close).toHaveBeenCalled();
    expect(openWindow).toHaveBeenCalledWith(MESSAGE.href);
    expect(fetch).toHaveBeenCalledWith(
      "https://api.test/api/notifications/opened",
      expect.objectContaining({
        body: JSON.stringify({ endpoint: "https://push/1", id: MESSAGE.id }),
      }),
    );
  });

  // One that answered requests could keep an old release on a phone.
  it("answers no request of the site's", () => {
    expect([...worker().on.keys()]).not.toContain("fetch");
  });
});
