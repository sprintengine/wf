/**
 * A riding place's own page, at /spot/<id>: the spot report
 * (report/SpotReport.tsx), with the warnings that take the
 * stars (Notices.tsx) over it and the other notices under the wind and the
 * waves. `src/main.tsx` lazy-loads it, so it never carries the map,
 * MapLibre or the other sections; it reads the published forecast through
 * the MCP server's own reduction, so the page and an agent can never be told
 * two different forecasts.
 *
 * /spot with no id is the index of every place, by county; /stars is "How
 * the stars work" (StarsPage.tsx), the bundle's other page.
 */
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { starsFromAt } from "../../force5/src/lead";
import { loadPrefs, saveRider } from "../../force5/src/prefs";
import { useNightHours } from "../../shared/web/useNightHours";
import {
  CHART_HREF,
  isStarsPath,
  dayFromSearch,
  spotDayHref,
  spotHref,
  spotIdFromPath,
  addWebcamHref,
  eventHref,
} from "../../force5/src/siteNav";
import type { Rider } from "../../force5/src/stars";
import { type RidingSpot, type SpotForecast } from "../../mcp/api/forecast";
import { useAccount } from "../../shared/web/account";
import { FEATURES } from "../../shared/web/features";
import { eventsApi } from "../../shared/web/eventsApi";
import { favourites } from "../../shared/web/favourites";
import { onPrefsChange, signedInHint } from "../../shared/web/riderSync";
import {
  MISSING_SPOT_TITLE,
  pointForecastTitle,
  spotForecastTitle,
  spotIndexTitle,
} from "../../site/shared/pageTitle";
import { BestToday } from "../../shared/web/BestToday";
import { InstallOffer } from "../../shared/web/InstallOffer";
import { ShareButton } from "../../shared/web/ShareDialog";
import { brandFor } from "../../site/shared/brand";
import { countyName } from "../../site/shared/county";
import { openPage } from "../../shared/web/openPage";
import { usePress } from "../../shared/web/usePress";
import { useExactTitle } from "../../shared/web/usePageTitle";
import { spotPicture } from "../../share/shared/links";
import { Button, Empty, Heading, Row, Rows, Skeleton } from "../../ui";
import { RING, tv } from "../../ui/tv";
import { SpotFrame } from "./Frame";
import { KeepHeart } from "./glyphs";
import { loadSpotPictures } from "../../shared/web/satellite";
import StarsPage from "./StarsPage";
import { hasWind, useSpotForecast } from "./useSpotForecast";
import { SpotTabs } from "./social/SpotTabs";
import { HAS_SOCIAL, useSocial, type SpotTab } from "./social/useSocial";
import { atFromSearch } from "./report/detail";
import { HOUR, clock, dayNames, dublinDate, dublinMidnight } from "./spot";
import { SpotReport, type ReportPoint } from "./report/SpotReport";
import {
  SpotNotices,
  hasNotices,
  noticesOf,
  type NoticesPart,
} from "./Notices";

const styles = tv({
  slots: {
    main: "relative flex flex-col gap-4 pt-7 pb-12 max-sm:pt-5",
    address: "wrap-anywhere text-ink",
    // The index: a county a section, kept apart by space, its name beside
    // its places on a wide screen; the places in one soft card, as many
    // columns of plain links as fit.
    index: "flex flex-col gap-6 pt-6",
    jumps:
      "flex gap-2 pt-4 max-wide:-mx-4 max-wide:scrollbar-none max-wide:overflow-x-auto max-wide:px-4 wide:flex-wrap",
    county: "grid items-start gap-3 wide:grid-cols-shell wide:gap-6",
    countyHead: "scroll-mt-24 wide:pt-3.5",
    places:
      "m-0 grid list-none grid-cols-cards gap-x-6 rounded-surface bg-sunken on-card px-5 py-2 max-wide:px-4",
    place: [
      "flex min-h-10 items-center rounded-control font-body text-body font-medium text-ink no-underline",
      "transition-colors duration-fast hover:text-chart-magenta pointer-coarse:min-h-touch",
      RING,
    ],
    candidates: "w-full max-w-form text-left",
    // Where the tabs will stand under the name.
    reportTabs: "h-12 cards:hidden",
    foot: "mt-9",
    // The report's shape while it is read, in the report's own measures.
    report: "flex flex-col pb-12",
    reportTitle: "flex min-h-14 items-center gap-3 pt-2 pr-26 pb-2 pl-9",
    reportName:
      "m-0 font-display text-big-sm font-semibold text-ink wide:text-big",
    reportCounty:
      "hidden self-end pb-1 font-body text-prose whitespace-nowrap text-ink-muted wide:inline",
    reportDays: "mt-2 flex gap-2 overflow-hidden pt-2 pb-2.5",
    reportDay:
      "h-17.5 min-w-24 flex-1 shrink-0 animate-pulse rounded-surface bg-sunken on-card motion-reduce:animate-none wide:h-14 wide:min-w-36",
    reportHero: "mt-2 grid gap-3 wide:grid-cols-2",
    reportCard:
      "flex min-h-80 flex-col gap-4 rounded-surface bg-sunken on-card p-4 wide:p-5",
    // Its heading in line with the events', which has a button beside it.
    comments: "max-w-none rail:pt-2",
  },
});

// The account's copy of the rider, on a device that has signed in before.
const AccountRider = lazy(() => import("../../shared/web/AccountRider"));
// How it was, opened by a press.
const RateDialog = lazy(() => import("./points/RateDialog"));
// An event here, likewise.
const AddEvent = lazy(() => import("../../shared/web/AddEvent"));
// What riders put at a spot, and what they say about it.
const SocialTab = lazy(() => import("./social/SocialTab"));
const Comments = lazy(() => import("../../comments/web/Comments"));

export { warmSpot, warmSpots } from "./useSpotForecast";

export default function SpotApp() {
  const path = window.location.pathname;
  // Or on one where the reader presses Sign in, at the comments.
  const [account, setAccount] = useState(
    () => signedInHint() || Boolean(import.meta.env.VITE_MARKET_DEV_USER),
  );
  return (
    <>
      {isStarsPath(path) ? (
        <StarsPage />
      ) : (
        <SpotRoute
          id={spotIdFromPath(path)}
          account={account}
          onAccount={() => setAccount(true)}
        />
      )}
      {account && (
        <Suspense fallback={null}>
          <AccountRider />
        </Suspense>
      )}
    </>
  );
}

/**
 * Who the stars are for, kept on the device (force5.prefs.v1) and changed
 * from the model tabs over the Wind graph. Held above the page because the
 * forecast itself is read for it: the stars come from the model it names.
 */
function useRider() {
  const [rider, setRider] = useState<Rider>(() => loadPrefs().rider);
  // A rating adopted from the account, or changed in another tab.
  useEffect(() => onPrefsChange(() => setRider(loadPrefs().rider)), []);
  // Saved over what is stored now, so a change made on the map in another
  // tab, or the rider's own stars, are not undone.
  const changeRider = (next: Rider) => setRider(saveRider(next).rider);
  return [rider, changeRider] as const;
}

interface AccountProps {
  /** Whether the page has loaded the sign-in. */
  account: boolean;
  /** Loads it. */
  onAccount: () => void;
}

function SpotRoute({
  id,
  account,
  onAccount,
}: { id: string | null } & AccountProps) {
  const [attempt, setAttempt] = useState(0);
  const [rider, changeRider] = useRider();
  const state = useSpotForecast(id, attempt, starsFromAt(rider.starsFrom));
  const s = styles();
  // The same string the HTML was sent with (mcp/pages/head.ts), so the tab
  // does not change when the page runs. While the forecast is still loading
  // the HTML's title stands.
  const title =
    state.kind === "ready"
      ? state.point
        ? pointForecastTitle(state.spot.name)
        : spotForecastTitle(state.spot.name, state.spot.county)
      : state.kind === "unknown"
        ? MISSING_SPOT_TITLE
        : state.kind === "index"
          ? spotIndexTitle(state.spots.length, brandFor(state.spots))
          : null;
  useExactTitle(title);
  // The list of satellite pictures is read beside the forecast, not after it.
  useEffect(() => {
    if (id !== null) void loadSpotPictures();
  }, [id]);

  return (
    <SpotFrame
      back={CHART_HREF}
      pinned={state.kind === "ready" || state.kind === "loading"}
      bleed={state.kind === "error" || state.kind === "unknown"}
    >
      {(state.kind === "loading" || state.kind === "ready") && id !== null && (
        <InstallOffer className="mt-3" />
      )}
      {state.kind === "loading" &&
        (id === null ? <LoadingIndex /> : <LoadingSpot spot={state.spot} />)}
      {state.kind === "error" && (
        <main>
          <NoForecast as="h1" onRetry={() => setAttempt((n) => n + 1)} />
        </main>
      )}
      {state.kind === "unknown" && (
        <main>
          {/* The address goes in the line under the title, not in it: an
              address breaks at its hyphens, and a title that leaves "all”"
              alone on its last line is worse than one that never names it. */}
          <Empty
            as="h1"
            wide
            title="We couldn’t find this spot"
            instead={
              state.candidates.length > 0 ? (
                <Rows className={s.candidates()}>
                  {state.candidates.map((spot) => (
                    <PlaceRow key={spot.id} spot={spot} />
                  ))}
                </Rows>
              ) : (
                <BestToday />
              )
            }
            actions={
              <>
                {/* As the missing page's: the way on filled, the chart
                    quiet beside it. */}
                <Button variant="primary" href="/spot">
                  All spots
                </Button>
                <Button variant="quiet" href={CHART_HREF}>
                  Chart
                </Button>
              </>
            }
          >
            <p className="m-0">
              Nothing is called{" "}
              <span className={s.address()}>“{state.id}”</span>.{" "}
              {state.candidates.length
                ? "Did you mean one of these?"
                : "Its name may have changed."}
            </p>
          </Empty>
        </main>
      )}
      {state.kind === "index" && <SpotIndex spots={state.spots} />}
      {state.kind === "ready" && (
        <SpotPage
          spot={state.spot}
          forecast={state.forecast}
          point={state.point ?? null}
          pending={state.pending}
          rider={rider}
          onRider={changeRider}
          onRetry={() => setAttempt((n) => n + 1)}
          account={account}
          onAccount={onAccount}
        />
      )}
    </SpotFrame>
  );
}

/**
 * The forecast did not load: the whole page where not even the place is
 * known, or what stands under the place's name where only its wind is
 * missing. Never a page of empty meters, which reads as no wind.
 */
function NoForecast({ as, onRetry }: { as: "h1" | "h2"; onRetry: () => void }) {
  return (
    <Empty
      as={as}
      wide={as === "h1"}
      alert
      title="We couldn’t load the forecast"
      actions={
        <>
          <Button variant="primary" onClick={onRetry}>
            Try again
          </Button>
          <Button variant="quiet" href="/spot">
            All spots
          </Button>
        </>
      }
    >
      <p className="m-0">
        Check your internet connection. If it is working, try again in a few
        minutes.
      </p>
    </Empty>
  );
}

/**
 * The star a rider keeps a place by, shared with the map through
 * shared/web/favourites (localStorage `wingfoil.spots.v1`): starred here, it is
 * starred there, and a change in another tab arrives here too. Opening the
 * page counts as a visit, once.
 */
function KeepButton({ id, name }: { id: string; name: string }) {
  const store = useMemo(() => favourites(), []);
  const [on, setOn] = useState(() => store.isStarred(id));
  const counted = useRef(false);
  useEffect(() => {
    if (!counted.current) {
      counted.current = true;
      store.visit(id);
    }
    setOn(store.isStarred(id));
    return store.subscribe(() => setOn(store.isStarred(id)));
  }, [store, id]);
  return (
    // The heart alone at every width, as the finder's cards keep a place:
    // filled when it is kept, and named for a screen reader and a hover.
    <Button
      icon
      pressed={on ? "worded" : false}
      aria-label={`Save ${name}`}
      title={on ? "Saved" : "Save"}
      data-keep-star
      onClick={() => setOn(store.toggle(id))}
    >
      <KeepHeart on={on} />
    </Button>
  );
}

/** The day the page is on, today's to begin with, or the spot and its week. */
function ShareSpot({
  spot,
  day,
  now,
}: {
  spot: RidingSpot;
  day: string | null;
  now: number;
}) {
  const shown = day ?? dublinDate(now);
  const { short, date } = dayNames(shown, now);
  return (
    <ShareButton
      what={spot.name}
      heading={`Share ${spot.name}`}
      things={[
        {
          label: `${short} ${date}`,
          title: `${spot.name}, ${short} ${date}`,
          href: spotDayHref(spot.id, shown),
          picture: spotPicture(spot.id, shown),
        },
        {
          label: "The spot",
          title: spot.name,
          href: spotHref(spot.id),
          picture: spotPicture(spot.id),
        },
      ]}
    />
  );
}

/** A place it may have meant: its name and county, the way to its page. */
function PlaceRow({ spot }: { spot: RidingSpot }) {
  return (
    <Row
      inList
      href={spotHref(spot.id)}
      title={spot.name}
      detail={spot.county || undefined}
      chevron
    />
  );
}

function SpotIndex({ spots }: { spots: readonly RidingSpot[] }) {
  const s = styles();
  const counties = useMemo(() => {
    const groups = new Map<string, RidingSpot[]>();
    for (const spot of [...spots].sort((a, b) => a.name.localeCompare(b.name)))
      groups.set(spot.county || "Elsewhere", [
        ...(groups.get(spot.county || "Elsewhere") ?? []),
        spot,
      ]);
    return [...groups].sort(([a], [b]) => a.localeCompare(b));
  }, [spots]);
  // The rider's own places first, in the order they kept them.
  const kept = useMemo(
    () =>
      favourites()
        .get()
        .starred.flatMap((id) => spots.find((spot) => spot.id === id) ?? []),
    [spots],
  );
  const groups: [string, readonly RidingSpot[]][] = kept.length
    ? [["Your favourites", kept], ...counties]
    : counties;
  return (
    <main className={s.main()}>
      <Heading level="page" lead={`${spots.length} spots, listed by county.`}>
        Spot forecasts
      </Heading>
      {/* A long page: each county a press away from its top. */}
      <nav className={s.jumps()} aria-label="Counties" data-county-jumps>
        {counties.map(([county]) => (
          <Button
            key={county}
            variant="soft"
            size="sm"
            href={`#county-${county}`}
          >
            {county}
          </Button>
        ))}
      </nav>
      <div className={s.index()}>
        {groups.map(([county, places]) => (
          <section
            key={county}
            className={s.county()}
            aria-labelledby={`county-${county}`}
          >
            <Heading
              level="card"
              as="h2"
              id={`county-${county}`}
              className={s.countyHead()}
            >
              {county}
            </Heading>
            <ul className={s.places()}>
              {places.map((spot) => (
                <li key={spot.id}>
                  <a className={s.place()} href={spotHref(spot.id)}>
                    {spot.name}
                  </a>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </main>
  );
}

/** A link to the comments, or the tab as it is kept in the address. */
const tabFromHash = (): SpotTab =>
  HAS_SOCIAL && ["#social", "#comments"].includes(window.location.hash)
    ? "social"
    : "forecast";

/**
 * Which tab the page is on: the forecast, unless its address says otherwise.
 * It is kept there, in place, so that a link, a reload or a sign-in comes back
 * to it and Back still leaves the page.
 */
function useSpotTab() {
  const [tab, setTab] = useState(tabFromHash);
  useEffect(() => {
    const changed = () => setTab(tabFromHash());
    window.addEventListener("hashchange", changed);
    return () => window.removeEventListener("hashchange", changed);
  }, []);
  const openTab = (next: SpotTab) => {
    const { pathname, search } = window.location;
    window.history.replaceState(
      window.history.state,
      "",
      pathname + search + (next === "social" ? "#social" : ""),
    );
    setTab(next);
    window.scrollTo(0, 0);
  };
  return [tab, openTab] as const;
}

/** "3 events, 1 activity", without what there is none of. */
const counted = (...counts: [n: number, one: string, many: string][]) =>
  counts
    .filter(([n]) => n > 0)
    .map(([n, one, many]) => `${n} ${n === 1 ? one : many}`)
    .join(", ");

/**
 * A spot's page before its forecast: the name and the county as soon as they
 * are known, and under them the shape of the report (report/SpotReport.tsx), at
 * the sizes it comes in, so that nothing moves as it lands.
 */
function LoadingSpot({ spot }: { spot?: RidingSpot }) {
  const s = styles();
  return (
    <main
      className={s.report()}
      aria-busy="true"
      aria-label="Loading the forecast"
    >
      <div className={s.reportTitle()}>
        {spot ? (
          <>
            <h1 className={s.reportName()}>{spot.name}</h1>
            {spot.county && (
              <span className={s.reportCounty()}>
                {countyName(spot.county)}
              </span>
            )}
          </>
        ) : (
          <Skeleton className="h-8 w-56 max-w-full" />
        )}
      </div>
      {HAS_SOCIAL && <div className={s.reportTabs()} />}
      <div className={s.reportDays()}>
        {Array.from({ length: 10 }, (_, i) => (
          <span key={i} className={s.reportDay()} />
        ))}
      </div>
      <div className={s.reportHero()}>
        <div className={s.reportCard()}>
          <Skeleton className="h-14 w-40" />
          <Skeleton className="w-28" />
          <Skeleton className="mt-auto w-3/4" />
          <Skeleton className="w-1/2" />
        </div>
        <Skeleton shape="block" className="min-h-80" />
      </div>
      <Skeleton className="mt-9 h-5 w-24" />
      <Skeleton shape="block" className="mt-4 min-h-96" />
    </main>
  );
}

function LoadingIndex() {
  const s = styles();
  return (
    <main
      className={s.main()}
      aria-busy="true"
      aria-label="Loading the forecast"
    >
      <Skeleton className="h-10 w-80 max-w-full" />
      <Skeleton className="w-64 max-w-full" />
      <Skeleton shape="block" className="min-h-16" />
      <Skeleton shape="block" className="min-h-96" />
    </main>
  );
}

function SpotPage({
  spot,
  forecast,
  point,
  pending,
  rider,
  onRider,
  onRetry,
  account,
  onAccount,
}: {
  spot: RidingSpot;
  forecast: SpotForecast;
  /** A point on the open water: no star to keep it by, and no stars. */
  point: ReportPoint | null;
  /** The wind is in, and the waves and the weather are on their way. */
  pending?: boolean;
  rider: Rider;
  onRider: (rider: Rider) => void;
  /** Reads the forecast again, where no wind came with it. */
  onRetry: () => void;
} & AccountProps) {
  const auth = useAccount();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60000);
    return () => clearInterval(timer);
  }, []);
  const { units, blendModels, waveModel, waveUnits } = useMemo(
    () => loadPrefs(),
    [],
  );
  // Whether the week shows the hours after dark (Settings), kept on the
  // device and followed as it changes.
  const nightHours = useNightHours();
  // The hour a link opens the week at (`?at=`, siteNav's spotHref), read
  // once: the week opens there, and then it is the rider's.
  // One for a day (`?day=`) opens it as a press on the day would.
  const [at] = useState(() => {
    const day = dayFromSearch(window.location.search);
    if (day === null) return atFromSearch(window.location.search);
    return day === dublinDate(now) ? null : dublinMidnight(day) + 12 * HOUR;
  });
  const takesVideos = FEATURES.comments && !point;
  // How it was: `?rate` opens it, in the same way.
  const rates = FEATURES.points && !point;
  const [rating, setRating] = useState<{ open: boolean } | null>(() =>
    rates && new URLSearchParams(window.location.search).has("rate")
      ? { open: true }
      : null,
  );
  // An event here: the sign-in first, and then the form, on the day the page
  // is on: from this hour today, from midday on any other.
  const [adding, setAdding] = useState<{
    open: boolean;
    day: string;
    from: string;
  } | null>(null);
  const { getToken, press } = usePress();
  const token = useRef(getToken);
  token.current = getToken;
  const events = useMemo(() => eventsApi(() => token.current()), []);
  const addEvent = (shown: string | null) => {
    const today = dublinDate(now);
    const day = shown ?? today;
    const from = day === today ? clock(Math.floor(now / HOUR) * HOUR) : "12:00";
    onAccount();
    press(() => setAdding({ open: true, day, from }));
  };
  const hasSocial = HAS_SOCIAL && !point;
  const [shownTab, openTab] = useSpotTab();
  const tab = hasSocial ? shownTab : "forecast";
  const social = useSocial({
    id: spot.id,
    on: hasSocial,
    tab,
    now,
    reader: auth?.signedIn ? auth.userId : null,
    getToken,
  });
  const signedOut = account ? auth?.loaded && !auth.signedIn : true;
  const notices = (part: NoticesPart) => {
    const of = noticesOf(part, forecast.warnings, forecast.water_quality);
    return (
      hasNotices(of.warnings, of.water) && <SpotNotices part={part} {...of} />
    );
  };
  const report = (
    <SpotReport
      spot={spot}
      forecast={forecast}
      rider={rider}
      units={units}
      waveUnits={waveUnits}
      nightHours={nightHours}
      now={now}
      at={at}
      blendModels={blendModels}
      waveModel={waveModel}
      point={point}
      onRider={onRider}
      addWebcam={takesVideos ? addWebcamHref(spot.id) : undefined}
      actions={(day) =>
        !point && (
          <>
            <ShareSpot spot={spot} day={day} now={now} />
            <KeepButton id={spot.id} name={spot.name} />
          </>
        )
      }
      alerts={notices("taking")}
      notices={notices("rest")}
      tabs={hasSocial && <SpotTabs tab={tab} onTab={openTab} social={social} />}
      social={
        tab === "social"
          ? (day) => (
              <Suspense fallback={null}>
                <SocialTab
                  spot={spot}
                  forecast={forecast}
                  rider={rider}
                  social={social}
                  now={now}
                  onAdd={() => addEvent(day)}
                  onSignIn={
                    signedOut
                      ? () => {
                          onAccount();
                          press(() => {});
                        }
                      : undefined
                  }
                  comments={
                    FEATURES.comments && (
                      <Comments
                        className={styles().comments()}
                        on={{ kind: "spots", id: spot.id }}
                        auth={auth}
                        asked={account}
                        onSignIn={onAccount}
                        now={now}
                      />
                    )
                  }
                />
              </Suspense>
            )
          : null
      }
      foot={
        (rates || takesVideos || hasSocial) && (
          <Rows className={styles().foot()} data-foot>
            {rates && (
              <Row
                inList
                onClick={() => setRating({ open: true })}
                title="Rate the conditions"
                detail="Tell us how it was today"
                chevron
              />
            )}
            {takesVideos && (
              <Row
                inList
                href={addWebcamHref(spot.id)}
                title="Add a webcam"
                detail="Share a view with the community"
                chevron
              />
            )}
            {hasSocial && (
              <Row
                inList
                onClick={() => openTab("social")}
                title="Social"
                detail={
                  counted(
                    [social.here.length, "event", "events"],
                    [
                      social.activities?.sessions.length ?? 0,
                      "activity",
                      "activities",
                    ],
                    [social.comments, "comment", "comments"],
                  ) || `Events, activities and comments at ${spot.name}`
                }
                chevron
              />
            )}
          </Rows>
        )
      }
      pending={pending}
      failed={
        hasWind(forecast) ? undefined : <NoForecast as="h2" onRetry={onRetry} />
      }
    />
  );
  return (
    <>
      {report}
      {adding && (
        <Suspense fallback={null}>
          <AddEvent
            {...adding}
            spotId={spot.id}
            api={events}
            onAdded={(event) => openPage(eventHref(event.id))}
            onClose={() => setAdding({ ...adding, open: false })}
          />
        </Suspense>
      )}
      {rating && (
        <Suspense fallback={null}>
          <RateDialog
            spot={spot}
            forecast={forecast}
            rider={rider}
            units={units}
            now={now}
            open={rating.open}
            auth={auth}
            asked={account}
            onSignIn={onAccount}
            onClose={() => setRating({ open: false })}
            addWebcam={addWebcamHref(spot.id)}
          />
        </Suspense>
      )}
    </>
  );
}
