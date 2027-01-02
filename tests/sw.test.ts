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
  const fetch = vi.fn(
    async (_url?: unknown, _init?: unknown) =>
      new Response(null, { status: 204 }),
  );
  const kept = new Map<string, Response>();
  const pathOf = (key: string) =>
    key.startsWith("https:") ? new URL(key).pathname : key;
  const cache = {
    match: async (key: string) => kept.get(pathOf(key))?.clone(),
    put: async (key: string, value: Response) => void kept.set(key, value),
    keys: async () => [...kept.keys()],
    delete: async (key: string) => kept.delete(key),
  };
  const caches = { open: async () => cache, match: cache.match };
  new Function("self", "fetch", "caches", SOURCE)(
    {
      location: {
        href: `https://example.com/sw.js${query}`,
        origin: "https://example.com",
      },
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
    caches,
  );
  /** What it answers a request with, or nothing where it leaves it alone. */
  const ask = (request: object) => {
    let answered: Promise<Response> | undefined;
    on.get("fetch")!({
      request,
      respondWith: (reply: Promise<Response>) => (answered = reply),
    });
    return answered;
  };
  const say = async (type: string, event: object) => {
    let done: unknown;
    on.get(type)!({ ...event, waitUntil: (until: unknown) => (done = until) });
    await done;
  };
  return { on, say, ask, kept, showNotification, openWindow, fetch };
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

  describe("with the page kept", () => {
    const html = (entry: string) =>
      `<script type="module" crossorigin src="/assets/${entry}.js"></script>`;
    const answer = (body: string) => new Response(body, { status: 200 });
    const text = async (reply: unknown) =>
      (await (reply as Promise<Response>)).text();
    const navigate = (path: string) => ({
      method: "GET",
      mode: "navigate",
      url: `https://example.com${path}`,
    });
    const drawn = (entry: string, ...files: string[]) => ({
      data: { type: "drawn", entry: `/assets/${entry}.js`, files },
    });

    it("asks the network first, so a release is seen at once", async () => {
      const { say, ask, fetch } = worker();
      fetch.mockResolvedValue(answer(html("old")));
      await say("message", drawn("old"));
      fetch.mockResolvedValue(answer(html("new")));
      expect(await text(ask(navigate("/spot/keel")))).toBe(html("new"));
    });

    it("is the kept page, and its code, where the network has no answer", async () => {
      const { say, ask, fetch } = worker();
      fetch.mockImplementation(async (url) =>
        answer(url === "/" ? html("a") : `code of ${url}`),
      );
      await say("message", drawn("a", "/assets/a.js", "/api/me"));
      const code = {
        method: "GET",
        mode: "cors",
        url: "https://example.com/assets/a.js",
      };
      expect(ask(code)).toBeUndefined();
      fetch.mockRejectedValue(new TypeError("offline"));
      expect(await text(ask(navigate("/")))).toBe(html("a"));
      expect(await text(ask(code))).toBe("code of /assets/a.js");
      // The API, the files and the pictures are never answered from here.
      for (const path of ["/api/me", "/share/spot/keel", "/robots.txt"])
        expect(ask(navigate(path))).toBeUndefined();
    });

    it("drops the last release's code with its page, and keeps no page of another's", async () => {
      const { say, fetch, kept } = worker();
      fetch.mockImplementation(async (url) =>
        answer(url === "/" ? html("a") : "code"),
      );
      await say("message", drawn("a", "/assets/a.js"));
      // The page is of a release the network does not answer with yet.
      await say("message", drawn("b", "/assets/b.js"));
      expect([...kept.keys()]).toEqual(["/assets/a.js", "/"]);
      fetch.mockImplementation(async (url) =>
        answer(url === "/" ? html("b") : "code"),
      );
      await say("message", drawn("b", "/assets/b.js"));
      expect([...kept.keys()]).toEqual(["/assets/b.js", "/"]);
    });

    it("is the network's own failure where there is no page kept", async () => {
      const { ask, fetch } = worker();
      fetch.mockRejectedValue(new TypeError("offline"));
      await expect(ask(navigate("/"))).rejects.toThrow("offline");
    });
  });
});
