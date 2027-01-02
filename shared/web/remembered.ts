/**
 * What the community, the marketplace and the leaderboards last answered, kept
 * in this browser so that a page opened again is drawn at once from what it
 * said before, while the API is asked for what it says now.
 *
 * It is one reader's: what was answered to somebody signed in is never drawn
 * for anybody else, and it goes when they sign out. Only what a page lists is
 * kept: nothing typed, and nobody's contact details.
 */
import { signedInHint } from "./signedIn";

const WHO_KEY = "wingfoil:remembered.who";
const PREFIX = "wingfoil:remembered.v1:";
/** Older than this, it is not drawn. */
export const REMEMBERED_MAX_AGE_MS = 3 * 24 * 3600 * 1000;
/** How many answers are kept, the newest, and the longest that is. */
export const REMEMBERED_LIMIT = 30;
export const REMEMBERED_MAX_LENGTH = 100_000;

/** The little of a session it is asked by (./auth.tsx `SiteAuth`). */
export interface RememberedFor {
  loaded: boolean;
  signedIn: boolean;
  userId: string | null;
}

const GUEST = "-";
const nameOf = (auth: RememberedFor) =>
  auth.signedIn ? (auth.userId ?? GUEST) : GUEST;

const storage = (): Storage | null => {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
};

const keys = (device: Storage): string[] =>
  Array.from({ length: device.length }, (_, i) => device.key(i)).filter(
    (key): key is string => !!key?.startsWith(PREFIX),
  );

/** Everything kept, gone: on signing out. */
export function forgetRemembered(): void {
  const device = storage();
  if (!device) return;
  try {
    for (const key of keys(device)) device.removeItem(key);
    device.removeItem(WHO_KEY);
  } catch {
    // Storage blocked: there is nothing in it.
  }
}

/**
 * Whether what is kept is this reader's. Before the sign-in has loaded it is
 * taken to be whoever this browser remembers: a member where one was signed
 * in, and nobody where none was.
 */
function isTheirs(device: Storage, auth: RememberedFor): boolean {
  const who = device.getItem(WHO_KEY);
  if (who === null) return false;
  return auth.loaded
    ? who === nameOf(auth)
    : (who !== GUEST) === signedInHint();
}

interface Kept {
  at: number;
  value: unknown;
}

/** What `name` last answered this reader, or null. */
export function remembered<T>(
  name: string,
  auth: RememberedFor,
  now = Date.now(),
): T | null {
  const device = storage();
  if (!device) return null;
  try {
    if (!isTheirs(device, auth)) return null;
    const kept = JSON.parse(
      device.getItem(PREFIX + name) ?? "null",
    ) as Kept | null;
    return kept && now - kept.at < REMEMBERED_MAX_AGE_MS && now >= kept.at
      ? (kept.value as T)
      : null;
  } catch {
    return null;
  }
}

/** Keeps what `name` has just answered this reader. */
export function remember(
  name: string,
  auth: RememberedFor,
  value: unknown,
  now = Date.now(),
): void {
  const device = storage();
  if (!device || !auth.loaded) return;
  try {
    if (!isTheirs(device, auth)) {
      forgetRemembered();
      device.setItem(WHO_KEY, nameOf(auth));
    }
    const text = JSON.stringify({ at: now, value });
    if (text.length > REMEMBERED_MAX_LENGTH)
      return device.removeItem(PREFIX + name);
    device.setItem(PREFIX + name, text);
    const all = keys(device);
    if (all.length <= REMEMBERED_LIMIT) return;
    const age = (key: string) =>
      (JSON.parse(device.getItem(key) ?? "{}") as Partial<Kept>).at ?? 0;
    for (const { key } of all
      .map((key) => ({ key, at: age(key) }))
      .sort((a, b) => b.at - a.at)
      .slice(REMEMBERED_LIMIT))
      device.removeItem(key);
  } catch {
    // No room, or storage blocked: the page waits for the API, as it would.
  }
}

/** Takes `name` back out: it is not there any more, or not theirs to see. */
export function unremember(name: string): void {
  try {
    storage()?.removeItem(PREFIX + name);
  } catch {
    // Storage blocked: there is nothing in it.
  }
}
