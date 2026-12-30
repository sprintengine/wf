/**
 * The sessions riders have shared, on either map for a day
 * (sessions/api/router.ts). Each is an item at the spot nearest to where it
 * was ridden, its rider's letter on their colour, beside any events there
 * (force5/src/mapItems.ts). Pressed, its route and a card open
 * (src/OpenSession.tsx).
 */
import type { Map as ChartMap } from "maplibre-gl";
import {
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { onItemPressed, setMapItems } from "../force5/src/mapItems";
import { SESSION_PARAM, tidySearch } from "../force5/src/siteNav";
import type { Spot } from "../force5/src/weather";
import type { SharedSession } from "../sessions/shared/types";
import { sessionLine } from "../sessions/shared/words";
import { useAccount } from "../shared/web/account";
import { sessionsApi } from "../shared/web/sessionsApi";
import { letterFace } from "../ui/Avatar";

const OpenSession = lazy(() => import("./OpenSession"));

const READ_AGAIN_MS = 5 * 60_000;

/** The session the address opens the map on, or null. */
const asked = () =>
  new URLSearchParams(window.location.search).get(SESSION_PARAM);

/** The session's word out of the address, once it is let go of. */
function forgetAsked() {
  const url = new URL(window.location.href);
  if (!url.searchParams.has(SESSION_PARAM)) return;
  url.searchParams.delete(SESSION_PARAM);
  window.history.replaceState(
    window.history.state,
    "",
    url.pathname + tidySearch(url.searchParams) + url.hash,
  );
}

export default function SharedSessions({
  map,
  spots,
  reducedMotion,
}: {
  map: ChartMap;
  spots: readonly Spot[];
  reducedMotion: boolean;
}) {
  const auth = useAccount();
  const session = useRef(auth);
  session.current = auth;
  const api = useMemo(
    () => sessionsApi(async () => (await session.current?.getToken()) ?? null),
    [],
  );

  const [all, setAll] = useState<readonly SharedSession[]>([]);
  const [openId, setOpenId] = useState<string | null>(asked);
  const [gone, setGone] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  // Who is reading decides which are theirs, so it is read again as they sign in.
  const reader = auth?.userId ?? null;
  const load = useCallback(async () => {
    try {
      const next = await api.list();
      setNow(Date.now());
      setAll(next);
      const wanted = asked();
      setGone(wanted !== null && !next.some((s) => s.id === wanted));
    } catch {
      // The map is whole without them: they are asked for again in a while.
    }
  }, [api]);
  useEffect(() => {
    void load();
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void load();
    }, READ_AGAIN_MS);
    return () => window.clearInterval(timer);
  }, [load, reader]);

  const there = useMemo(
    () => all.filter((s) => Date.parse(s.until) > now),
    [all, now],
  );
  const open = there.find((s) => s.id === openId) ?? null;

  const press = useCallback((id: string) => {
    setGone(false);
    setOpenId(id);
  }, []);
  const close = useCallback(() => {
    forgetAsked();
    setGone(false);
    setOpenId(null);
  }, []);

  useEffect(() => {
    setMapItems(
      "sessions",
      there.map((s) => ({
        id: s.id,
        place: s.spotId
          ? { spotId: s.spotId }
          : {
              id: `session-${s.id}`,
              lon: s.at[0],
              lat: s.at[1],
              name: "A shared activity",
            },
        face: letterFace(s.name),
        title: s.name,
        detail: sessionLine(s),
        onPress: press,
      })),
    );
  }, [there, press]);
  useEffect(() => () => setMapItems("sessions", []), []);
  // One card at a time: an event's opens where this one stands.
  useEffect(
    () => onItemPressed((source) => source !== "sessions" && close()),
    [close],
  );

  if (!open && !gone) return null;
  const spot = spots.find((s) => s.id === open?.spotId);
  return (
    <Suspense fallback={null}>
      <OpenSession
        key={open?.id ?? "gone"}
        map={map}
        session={open}
        spotAt={spot ? [spot.lon, spot.lat] : null}
        now={now}
        signedIn={Boolean(auth?.signedIn)}
        reducedMotion={reducedMotion}
        readRoute={api.track}
        onTakeDown={async (id) => {
          if (open?.mine) await api.change(id, { onMap: false });
          else await api.remove(id);
          setAll((was) => was.filter((s) => s.id !== id));
          close();
        }}
        onReport={api.flag}
        onClose={close}
      />
    </Suspense>
  );
}
