/**
 * A rider's sessions: your own, all of them, the Activities of your account
 * (src/AccountPages.tsx, /dashboard), and another's at /riders/<handle>, what
 * they have published. The cups they hold, what it all
 * comes to, the distance by month, and each session as a card with its route
 * drawn on it, which opens to the chart (SessionDialog.tsx). On another's page
 * the sessions are first, and there is the button that adds them as a friend,
 * their community points, and what they are going to once each has added the
 * other.
 */
import { useCallback, useMemo, useState } from "react";
import {
  DASHBOARD_HREF,
  LEADERBOARDS_HREF,
  TRACK_HREF,
  activityFromSearch,
  eventHref,
  riderHref,
} from "../../../force5/src/siteNav";
import type {
  RiderSessions,
  SavedSession,
  Trophy as Won,
} from "../../../sessions/shared/types";
import {
  BOARD_WORDS,
  PERIOD_WORDS,
  boardValue,
  placeWords,
  sessionDay,
} from "../../../sessions/shared/words";
import type { RiderCard } from "../../../friends/shared/types";
import { levelOf } from "../../../points/shared/types";
import type { FriendsApi } from "../../../shared/web/friendsApi";
import { ApiRequestError, said } from "../../../shared/web/http";
import type { SessionsApi } from "../../../shared/web/sessionsApi";
import { useExactTitle } from "../../../shared/web/usePageTitle";
import { DASHBOARD_TITLE, riderTitle } from "../../../site/shared/pageTitle";
import {
  Avatar,
  Button,
  Card,
  Empty,
  Figure,
  Heading,
  LevelMark,
  PartHead,
  Popover,
  PopoverItem,
  Pressable,
  Row,
  Rows,
  Skeleton,
  Tag,
  levels,
} from "../../../ui";
import { tv } from "../../../ui/tv";
import { dublinDate } from "../spot";
import { Awards } from "./Awards";
import { MonthBars } from "./MonthBars";
import { SessionDialog } from "./SessionDialog";
import { Trophy } from "./Trophy";
import { WatchDialog } from "./WatchDialog";
import { lastMonths, totalsOf } from "./totals";
import { useLoaded, type Reader } from "./useSessions";

const styles = tv({
  slots: {
    main: "mx-auto grid w-full max-w-page content-start gap-8 pt-7 pb-14 max-sm:gap-6 max-sm:pt-5",
    part: "grid content-start gap-8 max-sm:gap-6",
    head: "flex flex-wrap items-center gap-x-5 gap-y-4",
    // Beside the buttons while there is room for a name, else over them.
    who: "grid min-w-0 flex-1 gap-1 wide:min-w-80",
    line: "m-0 text-prose text-ink-2",
    acts: "flex flex-wrap gap-2 max-wide:w-full",
    cups: "m-0 grid list-none grid-cols-2 gap-3 p-0 rail:grid-cols-4",
    cup: "flex items-center gap-3.5 rounded-surface bg-sunken p-4 max-wide:flex-col max-wide:items-start max-wide:gap-3",
    cupWords: "grid gap-0.5",
    cupName: "text-prose font-semibold text-ink",
    from: "grid gap-0.5 text-body text-ink-muted",
    online: "m-0 text-prose font-semibold text-chart-magenta",
    points: "m-0 flex items-center gap-2 text-prose text-ink-2",
    // Another's activities: on a phone one row to swipe, so that what is
    // under them is not a long way down.
    strip:
      "m-0 grid list-none grid-cols-cards gap-3 p-0 max-wide:-mx-4 max-wide:flex max-wide:overflow-x-auto max-wide:px-4 max-wide:scrollbar-none",
    stripItem: "max-wide:w-64 max-wide:shrink-0",
    small: "text-body text-ink-muted",
    top: "grid gap-3 rail:grid-cols-hero",
    figures: "m-0 grid grid-cols-2 gap-3",
    figure: "grid content-start gap-3",
    name: "text-body text-ink-2",
    value: "m-0 grid gap-1.5",
    number: "text-headline text-ink tabular-nums max-wide:text-title",
    unit: "ml-1 text-body text-ink-muted",
    section: "grid gap-4",
    cards: "m-0 grid list-none grid-cols-cards gap-3 p-0",
    card: "grid h-full w-full grid-cols-1 content-start justify-stretch overflow-hidden rounded-surface bg-sunken",
    sketch: "block h-44 w-full bg-sea p-5 text-chart-magenta",
    words: "grid gap-2 p-4",
    place: "grid gap-0.5",
    spot: "text-prose font-semibold text-ink",
    day: "text-body text-ink-muted",
    row: "flex flex-wrap gap-x-4 gap-y-1",
    more: "justify-self-center",
  },
});

/** How many sessions stand on the page at first, and come with each press. */
const PAGE = 12;

export function RiderPage({
  reader,
  handle,
}: {
  reader: Reader;
  /** Another's page, or null for the reader's own. */
  handle: string | null;
}) {
  const s = styles();
  const { api, friends, signedIn } = reader;
  const read = useCallback(
    async (): Promise<Shown> =>
      handle
        ? theirs(api, friends, handle)
        : { rider: await api.mine(), card: null },
    [api, friends, handle],
  );
  const { loaded, again, set } = useLoaded(signedIn ? read : null);
  const { rider, card } =
    loaded.state === "ready" ? loaded.value : { rider: null, card: null };
  useExactTitle(handle && rider ? riderTitle(rider.name) : DASHBOARD_TITLE);

  // The reader's own is a part of a page, which has its <main>.
  const Main = handle ? "main" : "div";
  const main = handle ? s.main() : s.part();
  if (loaded.state === "failed")
    return (
      <Main className={main}>
        <Empty
          as="h1"
          title={
            loaded.status === 404
              ? "No published activities here"
              : "The activities could not be loaded"
          }
          alert={loaded.status !== 404}
          actions={
            loaded.status === 404 ? (
              <Button href={LEADERBOARDS_HREF}>Leaderboards</Button>
            ) : (
              <Button onClick={again}>Try again</Button>
            )
          }
        >
          {loaded.message}
        </Empty>
      </Main>
    );
  if (!rider)
    return (
      <Main className={main} aria-busy="true" aria-label="Loading">
        <Skeleton className="h-18 w-64 max-w-full" />
        <Skeleton className="h-64 w-full" />
      </Main>
    );
  if (!handle && !rider.sessions.length)
    return (
      <Empty
        as="h1"
        title="No activities yet"
        actions={
          <>
            <Button variant="primary" href={TRACK_HREF}>
              Add an activity
            </Button>
            <LinkWatch api={api} />
          </>
        }
      />
    );
  return (
    <Sessions
      reader={reader}
      rider={rider}
      card={card}
      own={!handle}
      onFriend={again}
      onChange={(sessions) => {
        set({ rider: { ...rider, sessions }, card });
        // What is published decides the cups.
        again();
      }}
    />
  );
}

/** "14 activities, 28 hours on the water". */
function totalWords(activities: number, minutes: number) {
  const [n, unit] =
    minutes < 60
      ? [Math.round(minutes), "minute"]
      : [Math.round(minutes / 60), "hour"];
  return `${activities} ${activities === 1 ? "activity" : "activities"}, ${n} ${unit}${n === 1 ? "" : "s"} on the water`;
}

interface Shown {
  rider: RiderSessions;
  /** Null for the reader's own page, and where friends could not be read. */
  card: RiderCard | null;
}

const gone = (reason: unknown) =>
  reason instanceof ApiRequestError && reason.status === 404;

/** A friend who has published nothing yet has a page all the same. */
async function theirs(
  api: SessionsApi,
  friends: FriendsApi,
  handle: string,
): Promise<Shown> {
  const [rides, card] = await Promise.all([
    api.rider(handle).catch((reason: unknown) => {
      if (gone(reason)) return reason as ApiRequestError;
      throw reason;
    }),
    friends.rider(handle).catch(() => null),
  ]);
  if (!(rides instanceof ApiRequestError)) return { rider: rides, card };
  if (!card) throw rides;
  const { name, face, mine } = card;
  return {
    rider: {
      handle: card.handle,
      name,
      face,
      mine,
      sessions: [],
      trophies: [],
    },
    card,
  };
}

function Sessions({
  reader,
  rider,
  card,
  own,
  onFriend,
  onChange,
}: {
  reader: Reader;
  rider: RiderSessions;
  card: RiderCard | null;
  own: boolean;
  /** They have been added, or taken off. */
  onFriend: () => void;
  onChange: (sessions: SavedSession[]) => void;
}) {
  const s = styles();
  const { sessions } = rider;
  const [openId, setOpenId] = useState(() =>
    activityFromSearch(window.location.search),
  );
  const [shown, setShown] = useState(PAGE);
  const totals = useMemo(() => totalsOf(sessions), [sessions]);
  const months = useMemo(
    () => lastMonths(sessions, dublinDate(Date.now())),
    [sessions],
  );
  const open = sessions.find((session) => session.id === openId) ?? null;
  const published = sessions.some((session) => session.published);
  const activities = (
    <section className={s.section()} aria-labelledby="sessions">
      <Heading id="sessions">Activities</Heading>
      <ul className={own ? s.cards() : s.strip()}>
        {sessions.slice(0, shown).map((session) => (
          <li key={session.id} className={own ? undefined : s.stripItem()}>
            <Ride
              session={session}
              own={own}
              onPress={() => setOpenId(session.id)}
            />
          </li>
        ))}
      </ul>
      {sessions.length > shown && (
        <Button className={s.more()} onClick={() => setShown(shown + PAGE)}>
          Show more
        </Button>
      )}
    </section>
  );
  const Main = own ? "div" : "main";
  return (
    <Main className={own ? s.part() : s.main()}>
      {own ? (
        <PartHead
          className="mb-0"
          title="Activities"
          lead={totalWords(sessions.length, totals.minutes)}
          actions={
            <>
              <Button variant="primary" href={TRACK_HREF}>
                Add an activity
              </Button>
              <LinkWatch api={reader.api} />
              {published && (
                <Button href={riderHref(rider.handle)}>What others see</Button>
              )}
              <Button
                href={LEADERBOARDS_HREF}
                // On a phone it is one press away, in the menu.
                className="max-wide:hidden"
              >
                Leaderboards
              </Button>
            </>
          }
        />
      ) : (
        <div className={s.head()}>
          <Avatar
            name={rider.name}
            face={rider.face}
            size="lg"
            online={card?.online}
          />
          <div className={s.who()}>
            <Heading level="page">{rider.name}</Heading>
            {card?.online && <p className={s.online()}>Online now</p>}
            {!sessions.length && <p className={s.line()}>No activities yet</p>}
            {card && card.points !== null && <Points points={card.points} />}
          </div>
          <div className={s.acts()}>
            {rider.mine && (
              <Button href={DASHBOARD_HREF}>Your activities</Button>
            )}
            {card && !card.mine && (
              <FriendButton
                api={reader.friends}
                card={card}
                onChange={onFriend}
              />
            )}
            <Button href={LEADERBOARDS_HREF}>Leaderboards</Button>
          </div>
        </div>
      )}

      {!own && sessions.length > 0 && activities}

      {card && card.going.length > 0 && (
        <section className={s.section()} aria-labelledby="going">
          <Heading id="going">Going to</Heading>
          <Rows>
            {card.going.map((event) => (
              <Row
                key={event.id}
                inList
                href={eventHref(event.id)}
                title={event.title}
                detail={`${event.spotName}, ${sessionDay(event.day)}, ${event.from}`}
                chevron
              />
            ))}
          </Rows>
        </section>
      )}

      <Cups trophies={rider.trophies} />
      <Awards awards={rider.awards ?? []} name={rider.name} />

      {sessions.length > 0 && (
        <div className={s.top()}>
          <dl className={s.figures()}>
            <Total
              name="Top speed"
              value={
                totals.fastest
                  ? boardValue("speed", totals.fastest.topKnots!)
                  : "–"
              }
              unit="kn"
              from={totals.fastest}
            />
            <Total
              name="Longest activity"
              value={boardValue("longest", totals.longest?.km ?? 0)}
              unit="km"
              from={totals.longest}
            />
            <Total
              name="Total distance"
              value={boardValue("distance", totals.km)}
              unit="km"
            />
            <Total name="Jibes" value={boardValue("jibes", totals.jibes)} />
          </dl>
          <MonthBars months={months} />
        </div>
      )}

      {own && activities}

      {open && (
        <SessionDialog
          api={reader.api}
          session={open}
          own={own}
          mine={rider.mine}
          onChange={(next) =>
            onChange(sessions.map((was) => (was.id === next.id ? next : was)))
          }
          onRemove={() => {
            setOpenId(null);
            onChange(sessions.filter((was) => was.id !== open.id));
          }}
          onClose={() => setOpenId(null)}
        />
      )}
    </Main>
  );
}

/** Their level, and the points that come to it. */
function Points({ points }: { points: number }) {
  const s = styles();
  const level = levelOf(points);
  const name = levels.find((l) => l.level === level)!.name;
  return (
    <p className={s.points()}>
      <LevelMark level={level} size={22} decorative />
      {name}, {points} community {points === 1 ? "point" : "points"}
    </p>
  );
}

/** Adds them at a press. Once added it says so, and holds the way to undo it. */
function FriendButton({
  api,
  card,
  onChange,
}: {
  api: FriendsApi;
  card: RiderCard;
  onChange: () => void;
}) {
  const s = styles();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const press = async (work: Promise<void>) => {
    setBusy(true);
    setFailed(null);
    try {
      await work;
      onChange();
    } catch (reason) {
      setFailed(said(reason));
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      {card.added ? (
        <Popover
          label="Friends"
          panelLabel={card.name}
          disabled={busy}
          variant="soft"
        >
          {(close) => (
            <PopoverItem
              onClick={() => {
                close();
                void press(api.remove(card.handle));
              }}
            >
              Remove friend
            </PopoverItem>
          )}
        </Popover>
      ) : (
        <Button
          variant="primary"
          disabled={busy}
          onClick={() => void press(api.add(card.handle))}
        >
          {card.addedYou ? "Add back" : "Add friend"}
        </Button>
      )}
      {failed && (
        <p className={s.small()} role="alert">
          {failed}
        </p>
      )}
    </>
  );
}

function LinkWatch({ api }: { api: Reader["api"] }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>Link your watch</Button>
      {open && <WatchDialog api={api} onClose={() => setOpen(false)} />}
    </>
  );
}

/** The cups they hold: for each leaderboard the best place, over the longest time. */
function Cups({ trophies }: { trophies: readonly Won[] }) {
  const s = styles();
  const best = new Map<string, Won>();
  for (const won of trophies) {
    const was = best.get(won.board);
    if (!was || won.place < was.place) best.set(won.board, won);
  }
  if (!best.size) return null;
  return (
    <ul className={s.cups()} aria-label="Trophies">
      {[...best.values()]
        .sort((a, b) => a.place - b.place)
        .map(({ board, period, place }) => (
          <li key={board} className={s.cup()}>
            <Trophy place={place} size="lg" />
            <span className={s.cupWords()}>
              <span className={s.cupName()}>{BOARD_WORDS[board].won}</span>
              <span className={s.small()}>
                {placeWords(place)}, {PERIOD_WORDS[period].toLowerCase()}
              </span>
            </span>
          </li>
        ))}
    </ul>
  );
}

function Total({
  name,
  value,
  unit,
  from = null,
}: {
  name: string;
  value: string;
  unit?: string;
  /** The session it was set in. */
  from?: SavedSession | null;
}) {
  const s = styles();
  return (
    <Card className={s.figure()}>
      <dt className={s.name()}>{name}</dt>
      <dd className={s.value()}>
        <span>
          <span className={s.number()}>{value}</span>
          {unit && <span className={s.unit()}>{unit}</span>}
        </span>
        {from && (
          <span className={s.from()}>
            {from.spotName && <span>{from.spotName}</span>}
            <span>{sessionDay(from.day)}</span>
          </span>
        )}
      </dd>
    </Card>
  );
}

function Ride({
  session,
  own,
  onPress,
}: {
  session: SavedSession;
  own: boolean;
  onPress: () => void;
}) {
  const s = styles();
  return (
    <Pressable className={s.card()} onClick={onPress} data-ride>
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
        <span className={s.place()}>
          <span className={s.spot()}>{session.spotName ?? "Activity"}</span>
          <span className={s.day()}>{sessionDay(session.day)}</span>
        </span>
        <span className={s.row()}>
          {session.topKnots !== null && (
            <Figure value={session.topKnots.toFixed(1)} unit="kn" />
          )}
          <Figure value={session.km.toFixed(1)} unit="km" />
          <Figure
            value={session.jibes}
            unit={session.jibes === 1 ? "jibe" : "jibes"}
          />
        </span>
        {own && (
          <span className={s.small()}>
            {session.published ? "Published" : "Only you can see it"}
            {session.until && ", on the map"}
          </span>
        )}
        {session.flags ? <Tag tone="off">Reported</Tag> : null}
      </span>
    </Pressable>
  );
}
