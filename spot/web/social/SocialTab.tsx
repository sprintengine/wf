/**
 * A spot's Social tab: the events ahead there, each with the forecast for its
 * own hours, or those near it where it has none; the activities riders have
 * shared; and the comments, beside them where there is room.
 */
import { useEffect, useMemo, useState, type ReactNode } from "react";
import type { MapEvent } from "../../../events/shared/types";
import {
  TRACK_HREF,
  eventHref,
  spotLostFoundHref,
} from "../../../force5/src/siteNav";
import type { Rider } from "../../../force5/src/stars";
import { distanceKm } from "../../../force5/src/windObs";
import type { RidingSpot, SpotForecast } from "../../../mcp/api/forecast";
import type { SpotSession } from "../../../sessions/shared/types";
import { goingWords } from "../../../events/shared/words";
import { sessionDay } from "../../../sessions/shared/words";
import { eventFace } from "../../../shared/web/eventFace";
import { FEATURES } from "../../../shared/web/features";
import {
  Avatar,
  Button,
  Figure,
  Heading,
  Pressable,
  Row,
  Rows,
  Skeleton,
  loadPlaces,
} from "../../../ui";
import { tv } from "../../../ui/tv";
import { eventWind, inForecast } from "../events/eventWind";
import { Stars, useSpeed } from "../report/said";
import { SessionDialog } from "../riders/SessionDialog";
import type { Social } from "./useSocial";

const styles = tv({
  slots: {
    base: "grid gap-x-10 gap-y-9 pt-5 rail:grid-cols-detail",
    side: "grid min-w-0 content-start gap-9",
    section: "grid min-w-0 gap-4",
    head: "flex min-h-control-md flex-wrap items-center justify-between gap-3",
    line: "m-0 text-prose text-ink-muted",
    failed: "flex flex-wrap items-center gap-3 text-body text-warn",
    face: "grid size-control-md place-items-center overflow-hidden rounded-full text-label font-semibold",
    picture: "size-full object-cover",
    wind: "grid justify-items-end gap-1 font-semibold text-ink",
    // Cards side by side, and on a phone a row to swipe, so that the
    // comments under them stay close.
    cards: [
      "m-0 grid list-none grid-cols-cards gap-3 p-0",
      // Beside the comments, two of them, and more where there is room.
      "rail:max-cards:grid-cols-2",
      "max-wide:-mx-4 max-wide:flex max-wide:overflow-x-auto max-wide:px-4 max-wide:scrollbar-none",
    ],
    item: "max-wide:w-60 max-wide:shrink-0",
    card: "grid h-full w-full grid-cols-1 content-start justify-stretch overflow-hidden rounded-surface bg-sunken text-left",
    sketch: "block h-32 w-full bg-sea p-4 text-chart-magenta",
    words: "grid gap-3 p-4",
    who: "flex items-center gap-2.5",
    names: "grid min-w-0",
    // What is said in it for a screen reader alone stays in it, and not past
    // the end of a phone's row of cards.
    name: "relative text-prose font-semibold wrap-anywhere text-ink",
    friend: "ml-2 inline-block text-body font-normal text-ink-muted",
    day: "text-body text-ink-muted",
    figures: "flex flex-wrap gap-x-4 gap-y-1",
  },
});

/** How far off an event is still offered, where a spot has none. */
const NEAR_KM = 30;
const NEAR_MAX = 5;

/** The events at the spots near one, where it has none of its own. */
function useNear(spot: RidingSpot, social: Social): readonly MapEvent[] {
  const wanted = Boolean(social.events?.length) && !social.here.length;
  const [close, setClose] = useState<ReadonlySet<string> | null>(null);
  useEffect(() => {
    if (!wanted) return;
    let left = false;
    loadPlaces().then(
      (places) =>
        !left &&
        setClose(
          new Set(
            places
              .filter(
                (place) =>
                  place.id !== spot.id && distanceKm(place, spot) <= NEAR_KM,
              )
              .map((place) => place.id),
          ),
        ),
      // The tab is whole without them.
      () => {},
    );
    return () => {
      left = true;
    };
  }, [wanted, spot]);
  return wanted && close
    ? social.events!.filter((e) => close.has(e.spotId)).slice(0, NEAR_MAX)
    : [];
}

export default function SocialTab({
  spot,
  forecast,
  rider,
  social,
  now,
  onAdd,
  onSignIn,
  comments,
}: {
  spot: RidingSpot;
  forecast: SpotForecast;
  rider: Rider;
  social: Social;
  now: number;
  onAdd: () => void;
  /** Signs the reader in; left out once they are, or while it is not known. */
  onSignIn?: () => void;
  comments: ReactNode;
}) {
  const s = styles();
  const near = useNear(spot, social);
  const lost = (className: string) =>
    FEATURES.lostFound && (
      <Rows className={className}>
        <Row
          inList
          href={spotLostFoundHref(spot.id)}
          title="Lost and found"
          detail={`Gear lost or found at ${spot.name}`}
          chevron
        />
      </Rows>
    );
  return (
    <div className={s.base()} data-social>
      <div className={s.side()}>
        {FEATURES.events && (
          <section className={s.section()} aria-labelledby="events">
            <div className={s.head()}>
              <Heading id="events">Upcoming events</Heading>
              <Button onClick={onAdd}>Add an event</Button>
            </div>
            <Loaded of={social.events} again={social.again}>
              {social.here.length > 0 && (
                <Rows>
                  {social.here.map((event) => (
                    <EventRow
                      key={event.id}
                      event={event}
                      wind={{ forecast, rider, now }}
                    />
                  ))}
                </Rows>
              )}
              {near.length > 0 && (
                <>
                  <p className={s.line()}>No events here. Nearby:</p>
                  <Rows>
                    {near.map((event) => (
                      <EventRow key={event.id} event={event} />
                    ))}
                  </Rows>
                </>
              )}
            </Loaded>
          </section>
        )}
        {FEATURES.sessions && (
          <section className={s.section()} aria-labelledby="activities">
            <div className={s.head()}>
              <Heading id="activities">Activities</Heading>
              <Button href={TRACK_HREF}>Add an activity</Button>
            </div>
            <Loaded of={social.activities} again={social.again}>
              <Activities spot={spot} social={social} onSignIn={onSignIn} />
            </Loaded>
          </section>
        )}
        {lost("max-rail:hidden")}
      </div>
      <div className={s.side()}>
        {comments}
        {lost("rail:hidden")}
      </div>
    </div>
  );
}

/** A list once it is read, or why it is not here. */
function Loaded({
  of,
  again,
  children,
}: {
  of: unknown;
  again: () => void;
  children: ReactNode;
}) {
  if (of === undefined)
    return (
      <div aria-busy="true" aria-label="Loading">
        <Skeleton shape="block" className="h-16" />
      </div>
    );
  if (of === null)
    return (
      <div className={styles().failed()} role="alert">
        This could not be loaded
        <Button size="sm" onClick={again}>
          Try again
        </Button>
      </div>
    );
  return children;
}

function EventRow({
  event,
  wind: asked,
}: {
  event: MapEvent;
  /** What its hours' wind is read from; left out for one somewhere else. */
  wind?: { forecast: SpotForecast; rider: Rider; now: number };
}) {
  const s = styles();
  const speed = useSpeed();
  const wind =
    asked && inForecast(event.day, asked.now)
      ? eventWind(asked.forecast, event, asked.now, asked.rider)
      : null;
  return (
    <Row
      inList
      href={eventHref(event.id)}
      data-event={event.id}
      lead={<EventFace event={event} />}
      title={event.title}
      detail={
        <>
          {!asked && `${event.spotName}, `}
          {sessionDay(event.day)}, {event.from}
          {event.going > 0 && ` · ${goingWords(event)}`}
          {event.by && ` · ${event.by}`}
        </>
      }
      end={
        wind && (
          <span className={s.wind()}>
            <Figure value={speed.range(wind.lo, wind.hi)} unit={speed.unit} />
            {wind.stars !== null && <Stars n={wind.stars} />}
          </span>
        )
      }
      chevron
    />
  );
}

function EventFace({ event }: { event: MapEvent }) {
  const s = styles();
  const face = eventFace(event);
  if ("picture" in face)
    return (
      <span className={s.face()}>
        <img className={s.picture()} src={face.picture} alt="" loading="lazy" />
      </span>
    );
  return (
    <span
      className={s.face()}
      style={{ background: face.background, color: face.ink }}
      aria-hidden="true"
    >
      {"icon" in face ? (
        <svg
          width={20}
          height={20}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.75}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          {face.icon.map((d) => (
            <path key={d} d={d} />
          ))}
        </svg>
      ) : (
        face.letters
      )}
    </span>
  );
}

function Activities({
  spot,
  social,
  onSignIn,
}: {
  spot: RidingSpot;
  social: Social;
  onSignIn?: () => void;
}) {
  const s = styles();
  const [openId, setOpenId] = useState<string | null>(null);
  const { sessions, more } = useMemo(
    () => social.activities ?? { sessions: [], more: 0 },
    [social.activities],
  );
  const open = sessions.find((session) => session.id === openId);
  return (
    <>
      {sessions.length > 0 && (
        <ul className={s.cards()}>
          {sessions.map((session) => (
            <li key={session.id} className={s.item()}>
              <Activity
                session={session}
                spot={spot}
                onPress={() => setOpenId(session.id)}
              />
            </li>
          ))}
        </ul>
      )}
      {onSignIn && more > 0 && (
        <div>
          <Button onClick={onSignIn}>
            Sign in to see {more}
            {sessions.length > 0 && " more"}
          </Button>
        </div>
      )}
      {open && (
        <SessionDialog
          api={social.sessions}
          session={open}
          own={false}
          mine={open.mine}
          onChange={social.again}
          onRemove={() => {
            setOpenId(null);
            social.again();
          }}
          onClose={() => setOpenId(null)}
        />
      )}
    </>
  );
}

function Activity({
  session,
  spot,
  onPress,
}: {
  session: SpotSession;
  spot: RidingSpot;
  onPress: () => void;
}) {
  const s = styles();
  return (
    <Pressable className={s.card()} onClick={onPress} data-ride={session.id}>
      <svg
        className={s.sketch()}
        viewBox="-2 -2 104 104"
        aria-hidden="true"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinejoin="round"
        strokeLinecap="round"
      >
        <path d={session.sketch} vectorEffect="non-scaling-stroke" />
      </svg>
      <span className={s.words()}>
        <span className={s.who()}>
          <Avatar
            name={session.name}
            face={session.face}
            size="sm"
            online={session.online}
          />
          <span className={s.names()}>
            <span className={s.name()}>
              {session.name}
              {session.friend && <span className={s.friend()}>Friend</span>}
              {session.online && <span className="sr-only">, online now</span>}
            </span>
            <span className={s.day()}>
              {sessionDay(session.day)}
              {/* The beach beside this one, by its name. */}
              {session.spotId !== spot.id &&
                session.spotName &&
                `, ${session.spotName}`}
            </span>
          </span>
        </span>
        <span className={s.figures()}>
          {session.topKnots !== null && (
            <Figure value={session.topKnots.toFixed(1)} unit="kn" />
          )}
          <Figure value={session.km.toFixed(1)} unit="km" />
        </span>
      </span>
    </Pressable>
  );
}
