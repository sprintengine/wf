/**
 * What riders put on the Spot Finder's map: the events of the day it shows
 * (events/api/router.ts), glowing at the hours they are on, and what was lost
 * and found lately. Each is an item at its spot (force5/src/mapItems.ts), and
 * a small row once its spot is pressed. Pressed itself, its own page opens
 * over the map: there is no card of it on the map.
 */
import {
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import type { MapEvent } from "../events/shared/types";
import { setMapItems, type ItemFace } from "../force5/src/mapItems";
import { eventHref, lostFoundHref } from "../force5/src/siteNav";
import { reportTitle, type Report } from "../lostfound/shared/types";
import { eventsApi, lostAndFound } from "../shared/web/eventsApi";
import { eventFace } from "../shared/web/eventFace";
import { FEATURES } from "../shared/web/features";
import { faceColours } from "../ui/Avatar";
import { usePress } from "../shared/web/usePress";
import { reportDays } from "../spot/web/lostfound/days";
import { openPage } from "../shared/web/openPage";
import { MAP_BACK_EVENT } from "./PagesOverMap";
import { changeMapEvents, mapEventsState, onMapEvents } from "./shownOnMap";
import { clock, irishDate } from "./strip";

const AccountRider = lazy(() => import("../shared/web/AccountRider"));
const AddEvent = lazy(() => import("../shared/web/AddEvent"));

const DAY = 86400000;
const READ_AGAIN_MS = 5 * 60_000;
/** Further than any forecast here goes. */
const AHEAD = 21;
/** How long a lost or found thing stands on the map: its page keeps it longer. */
const LOST_FOUND_DAYS = 14;

const LOST: ItemFace = {
  icon: ["M10.5 4a6.5 6.5 0 1 0 0 13a6.5 6.5 0 0 0 0-13Z", "M15.5 15.5l5 5"],
  ...faceColours("lost"),
};
const FOUND: ItemFace = {
  icon: ["M4 8l8-4 8 4v8l-8 4-8-4z", "M4 8l8 4 8-4M12 12v8"],
  ...faceColours("found"),
};

const openEvent = (id: string) => openPage(eventHref(id));
const openReport = (id: string) => openPage(lostFoundHref(id));

export default function MapEvents({
  time,
  spotId,
}: {
  /** The hour the map shows. */
  time: number;
  /** The spot that is open on it. */
  spotId: string | null;
}) {
  const shown = useSyncExternalStore(onMapEvents, mapEventsState);
  const { getToken, press } = usePress();
  const token = useRef(getToken);
  token.current = getToken;
  const api = useMemo(() => eventsApi(() => token.current()), []);

  const [events, setEvents] = useState<readonly MapEvent[]>([]);
  const [reports, setReports] = useState<readonly Report[]>([]);
  const day = irishDate(time);
  const hour = clock(time);
  const today = irishDate(Date.now());

  const turns = useRef(0);
  const load = useCallback(async () => {
    const turn = ++turns.current;
    const now = Date.now();
    // The map is whole without them: they are asked for again in a while.
    const nothing = () => null;
    const [nextEvents, nextReports] = await Promise.all([
      FEATURES.events
        ? api.list(irishDate(now), irishDate(now + AHEAD * DAY)).catch(nothing)
        : null,
      FEATURES.lostFound
        ? lostAndFound(irishDate(now - LOST_FOUND_DAYS * DAY)).catch(nothing)
        : null,
    ]);
    if (turn !== turns.current) return;
    if (nextEvents) setEvents(nextEvents);
    if (nextReports) setReports(nextReports);
  }, [api]);
  useEffect(() => {
    void load();
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void load();
    }, READ_AGAIN_MS);
    // Its page may have changed one, or taken it down.
    window.addEventListener(MAP_BACK_EVENT, load);
    return () => {
      turns.current++;
      window.clearInterval(timer);
      window.removeEventListener(MAP_BACK_EVENT, load);
    };
  }, [load]);

  const there = useMemo(
    () => (shown.events ? events.filter((e) => e.day === day) : []),
    [events, day, shown.events],
  );
  useEffect(() => {
    setMapItems(
      "events",
      there.map((e) => ({
        id: e.id,
        place: { spotId: e.spotId },
        face: eventFace(e),
        title: e.title,
        detail: e.from,
        live: e.from <= hour && hour < e.to,
        onPress: openEvent,
      })),
    );
  }, [there, hour]);
  useEffect(() => {
    setMapItems(
      "lost-found",
      (shown.lostFound ? reports : []).map((r) => ({
        id: r.id,
        place: { spotId: r.spotId },
        face: r.photoUrl
          ? { picture: r.photoUrl }
          : r.kind === "lost"
            ? LOST
            : FOUND,
        title: reportTitle(r),
        detail: reportDays(r, today),
        onPress: openReport,
      })),
    );
  }, [reports, shown.lostFound, today]);
  useEffect(
    () => () => {
      setMapItems("events", []);
      setMapItems("lost-found", []);
    },
    [],
  );

  /* ---- adding one, which takes a sign-in ---- */
  const [pressed, setPressed] = useState(false);
  const [adding, setAdding] = useState(false);
  useEffect(() => {
    if (!shown.adding) return;
    changeMapEvents({ adding: false });
    setPressed(true);
    press(() => setAdding(true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown.adding]);
  if (!pressed) return null;
  return (
    <Suspense fallback={null}>
      <AccountRider />
      <AddEvent
        open={adding}
        day={day}
        from={hour}
        spotId={spotId}
        api={api}
        onAdded={(event) => {
          changeMapEvents({ events: true });
          openEvent(event.id);
        }}
        onClose={() => setAdding(false)}
      />
    </Suspense>
  );
}
