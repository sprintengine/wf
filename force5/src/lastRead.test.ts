import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  LAST_READ_MAX_AGE_MS,
  forgetReads,
  lastReadAt,
  noteRead,
  onNewerRead,
  readPlaces,
} from "./lastRead";
import {
  availableModels,
  clearManifestCache,
  loadManifest,
  openManifest,
  requireModel,
} from "./manifests";
import { pointerOf, windManifest } from "./testing";
import { forecastUrl } from "./urls";

const URL_ = forecastUrl(requireModel("ecmwf").manifestUrl);
const NOON = Date.parse("2026-12-30T12:00:00Z");

/** A device that keeps what it is told, and forgets nothing. */
function device() {
  const kept = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
  });
}

const pointer = (runTime: string) =>
  pointerOf(windManifest({ model: "ecmwf", runTime }));
const answer = (body: unknown, tag: string) =>
  new Response(JSON.stringify(body), { headers: { etag: tag } });

beforeEach(() => {
  vi.useFakeTimers({ now: NOON });
  clearManifestCache();
  forgetReads();
  device();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  forgetReads();
});

describe("when a pointer was last known to be the newest", () => {
  it("is kept on the device for six hours, and for the Irish day", () => {
    expect(lastReadAt("a", NOON)).toBeNull();
    noteRead("a", NOON);
    forgetReads();
    expect(lastReadAt("a", NOON + 1000)).toBe(NOON);
    expect(lastReadAt("a", NOON + LAST_READ_MAX_AGE_MS)).toBeNull();
    const late = Date.parse("2026-12-30T23:30:00Z");
    noteRead("b", late);
    expect(lastReadAt("b", late + 60_000)).toBe(late);
    expect(lastReadAt("b", late + 60 * 60_000)).toBeNull();
  });

  it("is never trusted where the device keeps nothing", () => {
    vi.stubGlobal("localStorage", undefined);
    forgetReads();
    expect(lastReadAt("a", NOON)).toBeNull();
  });
});

describe("the map's pointer", () => {
  it("waits for the newest on a first visit", async () => {
    const asked = vi.fn(async () =>
      answer(pointer("2026-12-30T00:00:00Z"), "1"),
    );
    vi.stubGlobal("fetch", asked);
    await openManifest("ecmwf");
    expect(asked).toHaveBeenCalledTimes(1);
    expect(lastReadAt(URL_)).toBe(NOON);
  });

  it("opens on the last one read, and hears of a newer", async () => {
    noteRead(URL_, NOON - 60 * 60_000);
    const old = pointer("2026-12-30T00:00:00Z");
    const fresh = pointer("2026-12-30T06:00:00Z");
    let release = () => {};
    const held = new Promise<void>((done) => (release = done));
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_: string, init: RequestInit) => {
        if (init.cache === "force-cache") return answer(old, "1");
        await held;
        return answer(fresh, "2");
      }),
    );
    const newer = vi.fn();
    const stop = onNewerRead(newer);
    expect((await openManifest("ecmwf")).runTime).toBe(old.runTime);
    // A reader that asks for the newest is never given the last.
    const newest = loadManifest("ecmwf");
    release();
    expect((await newest).runTime).toBe(fresh.runTime);
    await vi.advanceTimersByTimeAsync(300);
    expect(newer).toHaveBeenCalledTimes(1);
    expect((await openManifest("ecmwf")).runTime).toBe(fresh.runTime);
    stop();
  });

  it("asks nothing more where the last was read minutes ago", async () => {
    noteRead(URL_, NOON - 2 * 60_000);
    const asked = vi.fn(async () =>
      answer(pointer("2026-12-30T00:00:00Z"), "1"),
    );
    vi.stubGlobal("fetch", asked);
    await openManifest("ecmwf");
    await vi.advanceTimersByTimeAsync(300);
    expect(asked).toHaveBeenCalledTimes(1);
  });

  it("keeps the last where the network does not answer", async () => {
    noteRead(URL_, NOON - 60 * 60_000);
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_: string, init: RequestInit) => {
        if (init.cache === "force-cache")
          return answer(pointer("2026-12-30T00:00:00Z"), "1");
        throw new TypeError("offline");
      }),
    );
    await openManifest("ecmwf");
    await vi.advanceTimersByTimeAsync(300);
    const [model] = await availableModels(undefined, [requireModel("ecmwf")]);
    expect(model.available).toBe(true);
  });
});

describe("the site's own lists of places", () => {
  const places = [{ id: "gb-rhosneigr" }];

  it("open on the one this browser has where the network has no answer", async () => {
    noteRead("/riding-locations.json");
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_: string, init?: RequestInit) => {
        if (init?.cache === "force-cache") return answer(places, "1");
        throw new TypeError("Failed to fetch");
      }),
    );
    expect(await readPlaces("/riding-locations.json")).toEqual(places);
  });

  it("are waited for on a first visit, and kept for the next", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => answer(places, "1")),
    );
    expect(await readPlaces("/riding-locations.json")).toEqual(places);
    expect(lastReadAt("/riding-locations.json")).toBe(NOON);
  });

  it("are not kept where the server has none", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("", { status: 503 })),
    );
    await expect(readPlaces("/riding-locations.json")).rejects.toThrow();
    expect(lastReadAt("/riding-locations.json")).toBeNull();
  });
});
