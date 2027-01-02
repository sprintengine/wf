/**
 * The last forecast this browser read, for the map and the finder to open on
 * while they ask whether there is a newer one.
 *
 * Nothing is stored twice: the browser already keeps every file it has read,
 * and a run's own files for a year, since they never change. Only the small
 * pointers, which name the newest run, have to be asked for again. A page that
 * opens on the pointer it read last finds all it draws from at hand, and the
 * question whether the pointer has moved on is asked behind it
 * (./manifests.ts `openManifest`, src/useSpotBlend.ts).
 *
 * What is kept here is when each pointer was last known to be the newest. One
 * is opened on for six hours, on the Irish day it was read: after that the page
 * waits for the answer, as on a first visit.
 */
const KEY = "wingfoil.read.v1";
export const LAST_READ_MAX_AGE_MS = 6 * 60 * 60 * 1000;

// Not timeline.ts's `irishMidnight`: the entry imports this, and carries nothing
// of the forecast.
const IRISH_DAY = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Dublin",
});
const sameDay = (a: number, b: number) =>
  IRISH_DAY.format(a) === IRISH_DAY.format(b);

const storage = (): Storage | null => {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
};

let times: Record<string, number> | null = null;
function readTimes(): Record<string, number> {
  if (times) return times;
  try {
    const kept: unknown = JSON.parse(storage()?.getItem(KEY) ?? "{}");
    times =
      kept && typeof kept === "object" ? (kept as Record<string, number>) : {};
  } catch {
    times = {};
  }
  return times;
}

/** When `url` was last known to be the newest, or null where that is too long ago. */
export function lastReadAt(url: string, now = Date.now()): number | null {
  const at = readTimes()[url];
  return Number.isFinite(at) &&
    at <= now &&
    now - at < LAST_READ_MAX_AGE_MS &&
    sameDay(at, now)
    ? at
    : null;
}

/** The server has just said that what this browser holds of `url` is the newest. */
export function noteRead(url: string, now = Date.now()): void {
  const device = storage();
  if (!device) return;
  const kept = Object.entries(readTimes()).filter(
    ([, at]) => now - at < LAST_READ_MAX_AGE_MS,
  );
  times = { ...Object.fromEntries(kept), [url]: now };
  try {
    device.setItem(KEY, JSON.stringify(times));
  } catch {
    // Best effort: the next visit waits for the answer.
  }
}

/** For tests: read the device again. */
export const forgetReads = () => void (times = null);

/**
 * `url` as this browser last read it, without asking whether it is still the
 * newest, and when it last was; or null where there is no such copy to open
 * on. The browser may have let the file go: it is fetched then.
 */
export async function lastRead(
  url: string,
  now = Date.now(),
): Promise<{ response: Response; at: number } | null> {
  const at = lastReadAt(url, now);
  if (at === null) return null;
  try {
    const response = await fetch(url, {
      cache: "force-cache",
      signal: AbortSignal.timeout(20000),
    });
    return response.ok ? { response, at } : null;
  } catch {
    return null;
  }
}

/**
 * One of the site's own lists of places, which change with a release, if that:
 * the one this browser has will do, and the newest is asked for behind it for
 * the next visit. `early` is a request already made for it (./boot.ts).
 */
export async function readPlaces<T>(
  url: string,
  signal?: AbortSignal,
  early?: Promise<Response>,
): Promise<T> {
  const newest = (signal?: AbortSignal) =>
    fetch(url, { cache: "no-cache", signal });
  const last = early ? null : await lastRead(url);
  if (last)
    void newest()
      .then(async (r) => {
        if (!r.ok) return;
        await r.arrayBuffer();
        noteRead(url);
      })
      .catch(() => {});
  const response = last?.response ?? (await (early ?? newest(signal)));
  if (!response.ok) throw new Error("The spots could not be loaded.");
  const places = (await response.json()) as T;
  if (!last) noteRead(url);
  return places;
}

const listeners = new Set<() => void>();
let telling = 0;
/** Calls `listener` once a page that opened on the last forecast has a newer one. */
export function onNewerRead(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
/** Said for each pointer that moved on; those that come together are told once. */
export function newerRead(): void {
  if (telling) return;
  telling = 1;
  setTimeout(() => {
    telling = 0;
    for (const listener of [...listeners]) listener();
  }, 250);
}
