/**
 * Says that a signed-in rider is here, for the pink ring round their picture
 * (friends/api): as a page opens, and every two minutes while it is looked at.
 */
import { useEffect } from "react";
import { ONLINE_PING_MS } from "../../friends/shared/types";
import { FEATURES } from "./features";
import { friendsApi } from "./friendsApi";

export function useOnline(
  signedIn: boolean,
  getToken: () => Promise<string | null>,
) {
  useEffect(() => {
    if (!signedIn || !FEATURES.sessions) return;
    const api = friendsApi(getToken);
    let last = -Infinity;
    const say = () => {
      if (document.visibilityState !== "visible") return;
      // A tab that is gone back to says so at once, but not at every glance.
      if (performance.now() - last < ONLINE_PING_MS / 2) return;
      last = performance.now();
      // Offline, or switched off on the API: nobody is waiting for it.
      api.online().catch(() => {});
    };
    say();
    const timer = window.setInterval(say, ONLINE_PING_MS);
    document.addEventListener("visibilitychange", say);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", say);
    };
  }, [signedIn, getToken]);
}
