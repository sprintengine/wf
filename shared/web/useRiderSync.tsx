/**
 * Keeps a signed-in rider's own star rating in step with their account
 * (./riderSync.ts): once when the page knows who is signed in, which is also
 * the moment they sign in, and again whenever this device changes the
 * rating. Reads their name and picture for the top of the page too
 * (./face.ts), and says that they are here (./useOnline.ts). Draws nothing.
 * Every section with a sign-in mounts it inside its auth provider; the map and
 * the spot pages mount it through AccountRider, only on a device that has
 * signed in before.
 */
import { useCallback, useEffect, useMemo, useRef } from "react";
import { useSiteAuth } from "./auth";
import type { User } from "../../site/shared/types";
import { forgetFace, keepFace } from "./face";
import { request } from "./http";
import { useOnline } from "./useOnline";
import {
  PREFS_EVENT,
  riderApi,
  setSignedInHint,
  syncRider,
  type PrefsChange,
} from "./riderSync";

export function RiderSync() {
  const { loaded, signedIn, userId, getToken } = useSiteAuth();
  const token = useRef(getToken);
  token.current = getToken;
  const ask = useCallback(() => token.current(), []);
  const api = useMemo(() => riderApi(ask), [ask]);
  useOnline(loaded && signedIn, ask);

  useEffect(() => {
    if (!loaded) return;
    setSignedInHint(signedIn);
    if (!signedIn || !userId) return forgetFace();
    let here = true;
    request<User>(
      {
        prefix: "/api",
        subject: "Your account",
        getToken: () => token.current(),
      },
      "GET",
      "/me",
    ).then(
      (user) => here && keepFace(user),
      // Offline: the face the device kept stands.
      () => {},
    );
    let running = false;
    let again = false;
    // One round at a time; a change made during one is sent by the next.
    const sync = async () => {
      if (running) {
        again = true;
        return;
      }
      running = true;
      try {
        do {
          again = false;
          await syncRider(api, userId);
        } while (again);
      } catch {
        // Offline, or the account's API is down: the device's copy stands,
        // and the next change or visit tries again.
      } finally {
        running = false;
      }
    };
    void sync();
    const onChange = (event: Event) => {
      if ((event as CustomEvent<PrefsChange>).detail === "device") void sync();
    };
    window.addEventListener(PREFS_EVENT, onChange);
    return () => {
      here = false;
      window.removeEventListener(PREFS_EVENT, onChange);
    };
  }, [loaded, signedIn, userId, api]);

  return null;
}
