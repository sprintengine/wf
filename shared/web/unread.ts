/**
 * How many notifications are new, for the bell on whichever page. Asked for as
 * the page opens, as it is come back to, and once a minute while it is looked at.
 */
import { useEffect, useMemo, useSyncExternalStore } from "react";
import { useAccount } from "./account";
import { notificationsApi, type NotificationsApi } from "./notificationsApi";

const EVERY_MS = 60_000;

let unread = 0;
const listeners = new Set<() => void>();
export function setUnread(next: number): void {
  if (next === unread) return;
  unread = next;
  listeners.forEach((listener) => listener());
}
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

/** The reader's notifications, and how many are new; no api until they are signed in. */
export function useUnread(): { api: NotificationsApi | null; unread: number } {
  const auth = useAccount();
  const signedIn = Boolean(auth?.signedIn);
  const getToken = auth?.getToken;
  const api = useMemo(
    () => (signedIn && getToken ? notificationsApi(getToken) : null),
    [signedIn, getToken],
  );
  useEffect(() => {
    if (!api) return setUnread(0);
    const ask = () => {
      if (document.visibilityState === "visible")
        // Offline: the number it has stands.
        void api.unread().then(setUnread, () => {});
    };
    ask();
    const timer = window.setInterval(ask, EVERY_MS);
    window.addEventListener("focus", ask);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", ask);
    };
  }, [api]);
  return { api, unread: useSyncExternalStore(subscribe, () => unread) };
}
