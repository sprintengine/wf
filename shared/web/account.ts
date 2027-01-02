/**
 * Who is signed in, for the pages that load the sign-in late or not at all
 * (AccountRider): the map, and a spot page opened over it. The identity
 * provider may stand once in a page, so of the AccountRiders mounted the first
 * holds it, and every page reads the session from here.
 */
import { useLayoutEffect, useState, useSyncExternalStore } from "react";
import type { SiteAuth } from "./auth";

let auth: SiteAuth | null = null;
let holders: object[] = [];
const listeners = new Set<() => void>();

const said = () => {
  for (const listener of [...listeners]) listener();
};
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export function publishAccount(next: SiteAuth | null): void {
  auth = next;
  said();
}

/** The page's session, or null while no sign-in has been loaded. */
export const useAccount = (): SiteAuth | null =>
  useSyncExternalStore(
    subscribe,
    () => auth,
    () => null,
  );

/**
 * Whether the caller is the one to hold the provider, for as long as it is
 * mounted. A section with a sign-in of its own (`first`) takes it from the map
 * it was opened over, and gives it back as it closes.
 */
export function useHoldsAccount(first = false): boolean {
  const [me] = useState(() => ({}));
  useLayoutEffect(() => {
    holders = first ? [me, ...holders] : [...holders, me];
    said();
    return () => {
      holders = holders.filter((holder) => holder !== me);
      said();
    };
  }, [me, first]);
  return useSyncExternalStore(
    subscribe,
    () => holders[0] === me,
    () => first,
  );
}
