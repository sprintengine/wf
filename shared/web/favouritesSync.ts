/**
 * Keeps a signed-in rider's favourite spots on their account, so that they are
 * told of what happens there and have them on their other devices. What was
 * starred and unstarred here since the last time is done to the account's, and
 * the device then has what the account has.
 */
import { favourites, type FavouritesStore } from "./favourites";
import type { NotificationsApi } from "./notificationsApi";

/** What the account had when this device last heard from it, and whose it was. */
const SYNCED_KEY = "wingfoil.spots.synced.v1";

/** The account's spots with this device's changes since `base` made to them. */
export function mergeFavourites(
  base: readonly string[],
  here: readonly string[],
  account: readonly string[],
): string[] {
  const starred = here.filter((id) => !base.includes(id));
  const unstarred = base.filter((id) => !here.includes(id));
  return [
    ...starred,
    ...account.filter((id) => !starred.includes(id) && !unstarred.includes(id)),
  ];
}

const same = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((id, i) => id === b[i]);

interface Synced {
  userId: string;
  spots: string[];
}

function synced(storage: Pick<Storage, "getItem">): Synced | null {
  try {
    const kept = JSON.parse(storage.getItem(SYNCED_KEY) ?? "null");
    return kept && Array.isArray(kept.spots) ? kept : null;
  } catch {
    return null;
  }
}

export async function syncFavourites(
  api: Pick<NotificationsApi, "favourites" | "setFavourites">,
  userId: string,
  store: Pick<FavouritesStore, "get" | "adopt"> = favourites(),
  storage: Pick<Storage, "getItem" | "setItem"> = localStorage,
): Promise<void> {
  const last = synced(storage);
  const account = await api.favourites();
  const here = store.get().starred;
  // Somebody else's, still on a device they have signed out of, are not this
  // rider's: only what has been starred since is.
  const base = last?.spots ?? [];
  const next =
    last && last.userId !== userId
      ? mergeFavourites(base, [...here, ...base], account)
      : mergeFavourites(base, here, account);
  const spots = same(next, account) ? account : await api.setFavourites(next);
  // Starred while the account was answering: kept, and sent by the next round.
  const since = store.get().starred;
  store.adopt(mergeFavourites(here, since, spots));
  storage.setItem(
    SYNCED_KEY,
    JSON.stringify({ userId, spots } satisfies Synced),
  );
}
