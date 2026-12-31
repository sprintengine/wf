/**
 * What riders have put at a spot: what is on there, the activities they have
 * shared and what has been said, read as the page opens for the tabs to say
 * how much is new, and again as they are changed.
 */
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react";
import type { CommentsPage } from "../../../comments/shared/types";
import { AHEAD_DAYS, type MapEvent } from "../../../events/shared/types";
import type { SpotSessions } from "../../../sessions/shared/types";
import { eventsApi } from "../../../shared/web/eventsApi";
import { FEATURES } from "../../../shared/web/features";
import { request } from "../../../shared/web/http";
import { sessionsApi, type SessionsApi } from "../../../shared/web/sessionsApi";
import { HOUR, clock, dublinDate, dublinMidnight } from "../spot";
import { countFresh, loadSeen, saveSeen } from "./fresh";

/** The page's tabs. */
export type SpotTab = "forecast" | "social";

/** Whether the build has anything to put on a Social tab. */
export const HAS_SOCIAL =
  FEATURES.events ||
  FEATURES.sessions ||
  FEATURES.comments ||
  FEATURES.lostFound;

/** Undefined while it is read, null where it could not be. */
type Read<T> = T | null | undefined;

export interface Social {
  /** Every event ahead, at every spot, soonest first. */
  events: Read<readonly MapEvent[]>;
  /** Those of them here. */
  here: readonly MapEvent[];
  activities: Read<SpotSessions>;
  /** How many comments there are. */
  comments: number;
  /** How many of all of it are new to this device. */
  fresh: number;
  sessions: SessionsApi;
  again: () => void;
}

const NONE: readonly never[] = [];

export function useSocial({
  id,
  on,
  tab,
  now,
  reader,
  getToken,
}: {
  id: string;
  /** Off for a point on the open water, which has none of it. */
  on: boolean;
  tab: SpotTab;
  now: number;
  /** Who is reading, for which of it is theirs and what they may see. */
  reader: string | null;
  getToken: () => Promise<string | null>;
}): Social {
  const token = useRef(getToken);
  token.current = getToken;
  const api = useMemo(() => {
    const ask = () => token.current();
    return {
      events: eventsApi(ask),
      sessions: sessionsApi(ask),
      comments: {
        prefix: "/api/comments",
        subject: "Comments",
        getToken: ask,
      },
    };
  }, []);
  const [events, setEvents] = useState<Read<readonly MapEvent[]>>();
  const [activities, setActivities] = useState<Read<SpotSessions>>();
  const [said, setSaid] = useState<Read<CommentsPage>>();
  const [attempt, setAttempt] = useState(0);
  const today = dublinDate(now);

  useEffect(() => {
    if (!on) return;
    let left = false;
    const read = <T>(
      from: Promise<NoInfer<T>>,
      set: Dispatch<SetStateAction<Read<T>>>,
    ) =>
      void from.then(
        (value) => !left && set(() => value),
        // What was read before stands.
        () => !left && set((was) => was ?? null),
      );
    const last = dublinDate(dublinMidnight(today) + AHEAD_DAYS * 24 * HOUR);
    if (FEATURES.events) read(api.events.list(today, last), setEvents);
    if (FEATURES.sessions) read(api.sessions.atSpot(id), setActivities);
    if (FEATURES.comments)
      read(request<CommentsPage>(api.comments, "GET", `/spots/${id}`), setSaid);
    return () => {
      left = true;
    };
  }, [api, id, on, today, reader, tab, attempt]);

  // Until it is over, not until its day is.
  const time = clock(now);
  const here = useMemo(
    () =>
      (events ?? NONE).filter(
        (event) =>
          event.spotId === id && (event.day > today || event.to > time),
      ),
    [events, id, today, time],
  );

  const [seen, setSeen] = useState(() => loadSeen(id));
  const looking = tab === "social";
  useEffect(() => {
    if (!looking || (!events && !activities && !said)) return;
    const next = {
      at: Date.now(),
      ids: [...here, ...(activities?.sessions ?? [])].map((one) => one.id),
    };
    saveSeen(id, next);
    setSeen(next);
  }, [looking, id, events, here, activities, said]);

  return {
    events,
    here,
    activities,
    comments: said?.count ?? 0,
    fresh: countFresh(
      {
        events: here,
        rides: activities?.sessions ?? NONE,
        comments: said?.comments ?? NONE,
      },
      seen,
      now,
    ),
    sessions: api.sessions,
    again: () => setAttempt((n) => n + 1),
  };
}
