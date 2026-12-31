/**
 * The last forecast of each spot the rider opened, kept in the browser
 * (IndexedDB), so its page is drawn at once on the next visit while the new one
 * is read (useSpotForecast.ts). It only ever stands in for the seconds that the
 * read takes: the read replaces it, and a read that fails replaces it with the
 * page's error.
 *
 * One is used on the Irish day it was read, for six hours, by the code that
 * wrote it, and for the model it was read for. Without the database (a private
 * window, a browser that refuses it) nothing is kept and the page waits for the
 * read, as on a first visit.
 */
import type { StarsFrom } from "../../force5/src/lead";
import type { SpotForecast } from "../../mcp/api/forecast";
import { HOUR, dublinDate } from "./spot";

export const SAVED_MAX_AGE_MS = 6 * HOUR;
/** How many are kept, the most recently read. */
export const SAVED_LIMIT = 12;

export interface SavedForecast {
  key: string;
  at: number;
  /** The code that wrote it: a new build may read the forecast into another shape. */
  build: string;
  /** The forecast, as JSON: compared with the new one as it is. */
  text: string;
}

export const savedKey = (id: string, from: StarsFrom) =>
  `${id}|${from.model}|${from.then}`;

/** This file's own address in a build, which its hash makes new with its code. */
const BUILD = import.meta.url;

export const usable = (
  saved: SavedForecast | undefined,
  now: number,
  build = BUILD,
): saved is SavedForecast =>
  !!saved &&
  saved.build === build &&
  saved.at <= now &&
  now - saved.at < SAVED_MAX_AGE_MS &&
  dublinDate(saved.at) === dublinDate(now);

/** The keys past the newest `limit`. */
export const surplus = (
  all: readonly Pick<SavedForecast, "key" | "at">[],
  limit = SAVED_LIMIT,
) =>
  [...all]
    .sort((a, b) => b.at - a.at)
    .slice(limit)
    .map((one) => one.key);

const STORE = "forecasts";

let opened: Promise<IDBDatabase> | null = null;
const database = () =>
  (opened ??= new Promise((resolve, reject) => {
    const request = indexedDB.open("wingfoil.spots.v1", 1);
    request.onupgradeneeded = () =>
      request.result.createObjectStore(STORE, { keyPath: "key" });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  }));

const answer = <T>(request: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

/** Longer than this for the database, and the page goes on without it. */
const PATIENCE_MS = 300;

export async function readSaved(
  key: string,
  now: number,
): Promise<{ forecast: SpotForecast; text: string } | null> {
  try {
    const saved = await Promise.race([
      database().then((db) =>
        answer<SavedForecast | undefined>(
          db.transaction(STORE).objectStore(STORE).get(key),
        ),
      ),
      new Promise<undefined>((done) => setTimeout(done, PATIENCE_MS)),
    ]);
    return usable(saved, now)
      ? { forecast: JSON.parse(saved.text) as SpotForecast, text: saved.text }
      : null;
  } catch {
    return null;
  }
}

export async function save(key: string, text: string, at: number) {
  try {
    const db = await database();
    const store = db.transaction(STORE, "readwrite").objectStore(STORE);
    store.put({ key, at, build: BUILD, text } satisfies SavedForecast);
    const all = await answer<SavedForecast[]>(store.getAll());
    for (const old of surplus(all)) store.delete(old);
  } catch {
    // Nothing is kept: the next visit reads the forecast first.
  }
}
