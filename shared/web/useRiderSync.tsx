/**
 * Keeps a signed-in rider's own star rating in step with their account
 * (./riderSync.ts): once when the page knows who is signed in, which is also
 * the moment they sign in, and again whenever this device changes the
 * rating. Reads their name and picture for the top of the page too
 * (./face.ts), and says that they are here (./useOnline.ts). Draws nothing but
 * an award they have just won (./awardNews.ts).
 * Every section with a sign-in mounts it inside its auth provider; the map and
 * the spot pages mount it through AccountRider, only on a device that has
 * signed in before.
 */
import {
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useSiteAuth } from "./auth";
import type { User } from "../../site/shared/types";
import type { Award } from "../../sessions/shared/types";
import { awardsAsked, awardsToAsk } from "./awardNews";
import { forgetFace, keepFace, useFace } from "./face";
import { FEATURES } from "./features";
import { request } from "./http";
import { sessionsApi } from "./sessionsApi";
import { useOnline } from "./useOnline";
import {
  PREFS_EVENT,
  riderApi,
  setSignedInHint,
  syncRider,
  type PrefsChange,
} from "./riderSync";

const AwardNews = lazy(() => import("../../spot/web/riders/AwardNews"));

/** What they have won since they were last told, asked for once a month. */
function News({
  userId,
  ask,
}: {
  userId: string;
  ask: () => Promise<string | null>;
}) {
  const api = useMemo(() => sessionsApi(ask), [ask]);
  const face = useFace();
  const [awards, setAwards] = useState<Award[]>([]);
  useEffect(() => {
    const month = awardsToAsk(userId);
    if (!month) return;
    let here = true;
    api.freshAwards().then(
      (fresh) => {
        if (!here) return;
        setAwards(fresh.awards);
        // With something to show, not until it has been.
        if (!fresh.awards.length) awardsAsked(userId, month, fresh);
      },
      // The next page asks again.
      () => {},
    );
    return () => {
      here = false;
    };
  }, [api, userId]);
  if (!awards.length || !face?.name) return null;
  return (
    <Suspense fallback={null}>
      <AwardNews
        awards={awards}
        name={face.name}
        onSeen={() => void api.seenAwards().catch(() => {})}
      />
    </Suspense>
  );
}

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

  return FEATURES.sessions && loaded && signedIn && userId ? (
    <News key={userId} userId={userId} ask={ask} />
  ) : null;
}
