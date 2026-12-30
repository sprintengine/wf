/**
 * What riders put on either map: the events of the day it shows
 * (events/api/router.ts), glowing at the hours they are on, and what was lost
 * and found lately. Each is an item at its spot (force5/src/mapItems.ts). An
 * event pressed opens its card here; a lost or found thing, its own page.
 */
import { X } from "lucide-react";
import type { Map as ChartMap } from "maplibre-gl";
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
import {
  onItemPressed,
  setMapItems,
  type ItemFace,
} from "../force5/src/mapItems";
import { EVENT_PARAM, lostFoundHref, tidySearch } from "../force5/src/siteNav";
import { reportTitle, type Report } from "../lostfound/shared/types";
import { useAccount } from "../shared/web/account";
import { ApiRequestError } from "../shared/web/http";
import { FEATURES } from "../shared/web/features";
import { reportDays } from "../spot/web/lostfound/days";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import type { EventAct } from "./EventCard";
import { eventsApi, lostAndFound } from "./eventsApi";
import {
  changeMapEvents,
  eventFace,
  eventLine,
  mapEventsState,
  onMapEvents,
} from "./mapEvents";
import { clock, irishDate } from "./strip";

const AccountRider = lazy(() => import("../shared/web/AccountRider"));
const EventCard = lazy(() => import("./EventCard"));
const AddEvent = lazy(() => import("./AddEvent"));

const DAY = 86400000;
const READ_AGAIN_MS = 5 * 60_000;
/** Further than any forecast here goes. */
const AHEAD = 21;
/** How long a lost or found thing stands on the map: its page keeps it longer. */
const LOST_FOUND_DAYS = 14;

const LOST: ItemFace = {
  icon: ["M10.5 4a6.5 6.5 0 1 0 0 13a6.5 6.5 0 0 0 0-13Z", "M15.5 15.5l5 5"],
};
const FOUND: ItemFace = {
  icon: ["M4 8l8-4 8 4v8l-8 4-8-4z", "M4 8l8 4 8-4M12 12v8"],
};

/** What the reader pressed, which waits for the sign-in. */
type Want = { what: "add" } | { what: EventAct; event: MapEvent };

const openReport = (id: string) => window.location.assign(lostFoundHref(id));

/** The event the address opens the map on, or null. */
const asked = () =>
  new URLSearchParams(window.location.search).get(EVENT_PARAM);

/** The event's word out of the address, once it is let go of. */
function forgetAsked() {
  const url = new URL(window.location.href);
  if (!url.searchParams.has(EVENT_PARAM)) return;
  url.searchParams.delete(EVENT_PARAM);
  window.history.replaceState(
    window.history.state,
    "",
    url.pathname + tidySearch(url.searchParams) + url.hash,
  );
}

export default function MapEvents({
  map,
  time,
  spotId,
  reading,
  spotLink,
  onArrive,
}: {
  map: ChartMap;
  /** The hour the map shows. */
  time: number;
  /** The spot that is open on it. */
  spotId: string | null;
  /** A spot's forecast at that hour, in a few words. */
  reading: (spotId: string) => string;
  spotLink: (spotId: string) => string;
  /** The address opened the map on this event: the map goes to it. */
  onArrive: (event: MapEvent) => void;
}) {
  const shown = useSyncExternalStore(onMapEvents, mapEventsState);
  const auth = useAccount();
  const session = useRef(auth);
  session.current = auth;
  const api = useMemo(
    () => eventsApi(async () => (await session.current?.getToken()) ?? null),
    [],
  );
  const reader = auth?.signedIn ? auth.userId : null;

  const [events, setEvents] = useState<readonly MapEvent[]>([]);
  const [reports, setReports] = useState<readonly Report[]>([]);
  const [open, setOpen] = useState<MapEvent | null>(null);
  const opened = useRef<string | null>(null);
  opened.current = open?.id ?? null;
  const day = irishDate(time);
  const hour = clock(time);
  const today = irishDate(Date.now());

  // Who is reading decides which are theirs, so it is read again as they sign in.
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
    if (nextEvents) {
      setEvents(nextEvents);
      // The open one as it now is, read by itself where it is on another day.
      const id = opened.current;
      const now =
        nextEvents.find((e) => e.id === id) ??
        (id === null ? null : await api.one(id).catch(nothing));
      if (turn === turns.current && now)
        setOpen((was) => (was?.id === now.id ? now : was));
    }
    if (nextReports) setReports(nextReports);
  }, [api]);
  useEffect(() => {
    void load();
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void load();
    }, READ_AGAIN_MS);
    return () => {
      turns.current++;
      window.clearInterval(timer);
    };
  }, [load, reader]);

  const press = useCallback(
    (id: string) => setOpen(events.find((e) => e.id === id) ?? null),
    [events],
  );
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
        detail: eventLine(e),
        live: e.from <= hour && hour < e.to,
        onPress: press,
      })),
    );
  }, [there, hour, press]);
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

  const close = useCallback(() => {
    forgetAsked();
    setGone(false);
    setOpen(null);
  }, []);
  // The one the address names, which a link shared to it does. It is read by
  // itself: it may be further off than the map looks, or already over.
  const [gone, setGone] = useState(false);
  const arrive = useRef(onArrive);
  arrive.current = onArrive;
  useEffect(() => {
    const id = asked();
    if (!id || !FEATURES.events) return;
    let left = false;
    api.one(id).then(
      (event) => {
        if (left) return;
        changeMapEvents({ events: true });
        setOpen(event);
        arrive.current(event);
      },
      (reason: unknown) => {
        if (!left && reason instanceof ApiRequestError && reason.status === 404)
          setGone(true);
      },
    );
    return () => {
      left = true;
    };
  }, [api]);
  useEffect(
    () => onItemPressed((source) => source !== "events" && close()),
    [close],
  );
  // Hidden, none of them is open.
  useEffect(() => {
    if (!shown.events) close();
  }, [shown.events, close]);

  /* ---- what waits for a sign-in ---- */
  const [account, setAccount] = useState(false);
  const [want, setWant] = useState<Want | null>(null);
  const [asking, setAsking] = useState<Want | null>(null);
  const sentTo = useRef<Want | null>(null);
  const ask = (next: Want) => {
    setAccount(true);
    setWant(next);
  };
  useEffect(() => {
    if (!shown.adding) return;
    changeMapEvents({ adding: false });
    ask({ what: "add" });
  }, [shown.adding]);
  useEffect(() => {
    if (!want || !auth?.loaded) return;
    // With no sign-in to be had, the API's own answer says so.
    if (auth.signedIn || auth.provider === "none") {
      setAsking(want);
      setWant(null);
    } else if (sentTo.current !== want) {
      // Once a press: closing the sign-in is an answer too.
      sentTo.current = want;
      auth.signIn();
    }
  }, [want, auth]);

  return (
    <>
      {account && (
        <Suspense fallback={null}>
          <AccountRider />
        </Suspense>
      )}
      {gone && (
        <Card kind="float" className="event-card" data-event-gone>
          <div className="event-head">
            <p role="status">This event has been taken down</p>
            <Button
              variant="quiet"
              size="sm"
              icon
              aria-label="Close"
              onClick={close}
            >
              <X size={14} strokeWidth={1.75} aria-hidden="true" />
            </Button>
          </div>
        </Card>
      )}
      {open && (
        <Suspense fallback={null}>
          <EventCard
            key={open.id}
            map={map}
            event={open}
            today={today}
            shownDay={day}
            reading={reading(open.spotId)}
            spotHref={spotLink(open.spotId)}
            asked={
              asking && asking.what !== "add" && asking.event.id === open.id
                ? asking.what
                : null
            }
            onAsk={(what) => ask({ what, event: open })}
            onAnswered={() => setAsking(null)}
            api={api}
            onChanged={load}
            onGone={() => {
              setEvents((was) => was.filter((e) => e.id !== open.id));
              close();
            }}
            onClose={close}
          />
        </Suspense>
      )}
      {(asking?.what === "add" || account) && (
        <Suspense fallback={null}>
          <AddEvent
            open={asking?.what === "add"}
            day={day}
            from={hour}
            spotId={spotId}
            api={api}
            onAdded={(event) => {
              changeMapEvents({ events: true });
              setOpen(event);
              void load();
            }}
            onClose={() => setAsking(null)}
          />
        </Suspense>
      )}
    </>
  );
}
