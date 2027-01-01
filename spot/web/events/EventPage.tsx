/**
 * An event's page, at /event/<id>: its name, after an arrow back to where the
 * reader was (shared/web/BackButton.tsx); its picture with
 * what it is beside it, then the spot from above with the forecast beside it,
 * or the spot in its picture's place with none; what it is, the forecast for its hours (./EventForecast.tsx), who
 * is going, the photos they have added and what is said of it. Nobody is named.
 */
import { Check, Clock, Flag, MapPin, Trash2, Users } from "lucide-react";
import {
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  EVENT_KIND_NAMES,
  KEPT_DAYS,
  type MapEvent,
} from "../../../events/shared/types";
import { eventDay } from "../../../events/shared/words";
import { starsFromAt } from "../../../force5/src/lead";
import { loadPrefs, type Prefs } from "../../../force5/src/prefs";
import {
  CHART_HREF,
  FINDER_HREF,
  eventHref,
  eventIdFromPath,
  spotHref,
} from "../../../force5/src/siteNav";
import { eventPicture } from "../../../share/shared/links";
import { BackButton } from "../../../shared/web/BackButton";
import { SpotPicture } from "../../../shared/web/SpotPicture";
import { onPrefsChange } from "../../../shared/web/riderSync";
import { ShareButton } from "../../../shared/web/ShareDialog";
import { EVENT_KIND_ICONS } from "../../../shared/web/eventKindIcons";
import { eventsApi } from "../../../shared/web/eventsApi";
import { FEATURES } from "../../../shared/web/features";
import { ApiRequestError, said } from "../../../shared/web/http";
import { useExactTitle } from "../../../shared/web/usePageTitle";
import { forecastTitle } from "../../../site/shared/pageTitle";
import {
  Button,
  ConfirmDialog,
  Dialog,
  Empty,
  Heading,
  Link,
  Pressable,
  Skeleton,
} from "../../../ui";
import { tv } from "../../../ui/tv";
import { SpotFrame } from "../Frame";
import { dublinDate } from "../spot";
import { hasWind, useSpotForecast } from "../useSpotForecast";
import { usePress } from "../../../shared/web/usePress";
import { EventForecast } from "./EventForecast";
import { eventWind, inForecast } from "./eventWind";
import { EventPhotos, showsPhotos } from "./EventPhotos";

const Comments = lazy(() => import("../../../comments/web/Comments"));
const AccountRider = lazy(() => import("../../../shared/web/AccountRider"));

const styles = tv({
  slots: {
    // Two columns the width of the window: a picture, and what goes with it.
    main: "grid w-full content-start gap-x-8 gap-y-6 pt-5 pb-12 wide:grid-cols-pictured",
    // The spot page's: the arrow's glyph on the page's left edge, its round
    // target reaching out past it.
    head: "flex min-w-0 items-start gap-1",
    back: "-ml-2.5 shrink-0 pointer-coarse:-ml-3",
    name: "min-w-0 flex-1 wrap-anywhere",
    across: "wide:col-span-full",
    picture:
      "aspect-square w-full self-start overflow-hidden rounded-surface bg-well",
    photo: "block size-full object-cover",
    above: "aspect-4/3 overflow-hidden rounded-surface bg-sea-1",
    square: "self-start wide:aspect-square",
    // As tall as the forecast beside it.
    beside: "wide:aspect-auto wide:min-h-56",
    // The whole of its picture, which the square may cut.
    whole: "block max-h-svh w-full rounded-control bg-well object-contain",
    words: "grid min-w-0 content-start gap-6",
    facts: "m-0 grid list-none gap-2.5 p-0 text-prose text-ink-2",
    fact: "flex items-start gap-2.5 *:first:mt-0.5 *:first:shrink-0 *:first:text-ink-muted",
    line: "min-w-0 wrap-anywhere",
    details:
      "m-0 text-prose leading-normal wrap-anywhere whitespace-pre-wrap text-ink-2",
    acts: "flex flex-wrap items-center gap-3",
    foot: "flex flex-wrap items-center gap-2 border-0 border-t border-line pt-4 *:first:-ml-3",
    quiet: "m-0 text-body text-ink-muted",
    error: "m-0 text-body text-warn",
  },
});

const GLYPH = { size: 18, strokeWidth: 1.75, "aria-hidden": true } as const;

function Fact({ glyph, children }: { glyph: ReactNode; children: ReactNode }) {
  const s = styles();
  return (
    <li className={s.fact()}>
      {glyph}
      <span className={s.line()}>{children}</span>
    </li>
  );
}

/** The rider's stars and units, as they stand on the device. */
function usePrefs(): Prefs {
  const [prefs, setPrefs] = useState(loadPrefs);
  useEffect(() => onPrefsChange(() => setPrefs(loadPrefs())), []);
  return prefs;
}

export default function EventPage() {
  const s = styles();
  const id = eventIdFromPath(window.location.pathname);
  const { reader, asked, auth, loadAccount, getToken, press } = usePress();
  const token = useRef(getToken);
  token.current = getToken;
  const api = useMemo(() => eventsApi(() => token.current()), []);

  const [event, setEvent] = useState<MapEvent | null>(null);
  const [gone, setGone] = useState(id === null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [reported, setReported] = useState(false);
  const [removing, setRemoving] = useState(false);
  /** Its picture is open, whole. */
  const [large, setLarge] = useState(false);
  useExactTitle(event && forecastTitle(event.title));

  const turns = useRef(0);
  const load = useCallback(async () => {
    if (id === null) return;
    const turn = ++turns.current;
    try {
      const next = await api.one(id);
      if (turn === turns.current) setEvent(next);
    } catch (reason) {
      if (turn !== turns.current) return;
      if (reason instanceof ApiRequestError && reason.status === 404)
        setGone(true);
      else setError(said(reason));
    }
  }, [api, id]);
  // Who is reading decides what is theirs, so it is read again as they sign in.
  useEffect(() => {
    void load();
    return () => void turns.current++;
  }, [load, reader]);

  const run = (work: () => Promise<unknown>, then?: () => unknown) => {
    setBusy(true);
    setError(null);
    void work()
      .then(then)
      .catch((reason: unknown) => setError(said(reason)))
      .finally(() => setBusy(false));
  };

  const now = Date.now();
  const today = dublinDate(now);
  const over = event !== null && event.day < today;
  const ahead = event !== null && inForecast(event.day, now);
  const prefs = usePrefs();
  // With no day to read, only where the spots are.
  const state = useSpotForecast(
    ahead ? event.spotId : null,
    0,
    starsFromAt(prefs.rider.starsFrom),
  );
  const forecast = state.kind === "ready" ? state.forecast : null;
  const wind = useMemo(
    () =>
      forecast && event && eventWind(forecast, event, Date.now(), prefs.rider),
    [forecast, event, prefs],
  );
  const spot =
    state.kind === "ready"
      ? state.spot
      : state.kind === "index"
        ? state.spots.find((one) => one.id === event?.spotId)
        : undefined;
  const team = event?.flags !== undefined;
  // The spot from above: in its picture's place where it has none, and beside
  // the forecast where it has one.
  const above = (
    <div
      className={s.above({
        className: event?.photoUrl ? s.beside() : s.square(),
      })}
    >
      {spot && (
        <SpotPicture
          className="size-full"
          spot={spot}
          hour={wind?.start ?? null}
          rider={prefs.rider}
          units={prefs.units}
        />
      )}
    </div>
  );
  const hasPhotos = event !== null && showsPhotos(event);
  const alert = error !== null && (
    <p className={s.error()} role="alert">
      {error}
    </p>
  );

  return (
    <SpotFrame back={CHART_HREF} bleed={gone}>
      {gone ? (
        <main>
          <Empty
            as="h1"
            wide
            title="This event has been taken down"
            actions={<Button href={FINDER_HREF}>Back to the map</Button>}
          />
        </main>
      ) : !event ? (
        <main className={s.main()}>
          <div className={s.head({ className: ["items-center", s.across()] })}>
            <BackButton
              className={s.back()}
              href={FINDER_HREF}
              to="the Spot finder"
            />
            {alert || (
              <div aria-busy="true" aria-label="Loading">
                <Skeleton className="w-64 max-w-full" />
              </div>
            )}
          </div>
          {error !== null && (
            <div>
              <Button
                onClick={() => {
                  setError(null);
                  void load();
                }}
              >
                Try again
              </Button>
            </div>
          )}
        </main>
      ) : (
        <main className={s.main()} data-event-page={event.id}>
          <div className={s.head({ className: s.across() })}>
            <BackButton
              className={s.back()}
              href={spotHref(event.spotId)}
              to={event.spotName}
            />
            <Heading level="page" className={s.name()}>
              {event.title}
            </Heading>
          </div>
          {event.photoUrl ? (
            <Pressable
              className={s.picture()}
              aria-label="See the whole picture"
              onClick={() => setLarge(true)}
            >
              <img className={s.photo()} src={event.photoUrl} alt="" />
            </Pressable>
          ) : (
            above
          )}
          <div className={s.words()}>
            <ul className={s.facts()}>
              <Fact glyph={<Clock {...GLYPH} />}>
                {eventDay(event.day, today)}, {event.from} to {event.to}
              </Fact>
              <Fact glyph={<MapPin {...GLYPH} />}>
                <Link href={spotHref(event.spotId)}>{event.spotName}</Link>
              </Fact>
              {(event.by || event.kind !== "other") && (
                <Fact
                  glyph={
                    <svg
                      width={18}
                      height={18}
                      strokeWidth={1.75}
                      aria-hidden="true"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      {EVENT_KIND_ICONS[event.kind].map((d) => (
                        <path key={d} d={d} />
                      ))}
                    </svg>
                  }
                >
                  {event.kind !== "other" && EVENT_KIND_NAMES[event.kind]}
                  {event.by &&
                    (event.kind === "other"
                      ? `By ${event.by}`
                      : `, by ${event.by}`)}
                </Fact>
              )}
              {event.going > 0 && (
                <Fact glyph={<Users {...GLYPH} />}>
                  {event.going} {over ? "there" : "going"}
                </Fact>
              )}
            </ul>
            {event.details && <p className={s.details()}>{event.details}</p>}
            <div className={s.acts()}>
              <Button
                variant={event.iAmGoing ? undefined : "primary"}
                pressed={event.iAmGoing}
                disabled={busy}
                onClick={() => {
                  const yes = !event.iAmGoing;
                  press(() => run(() => api.going(event.id, yes), load));
                }}
              >
                {event.iAmGoing && (
                  <Check size={16} strokeWidth={1.75} aria-hidden="true" />
                )}
                {over ? "I was there" : "I’m going"}
              </Button>
              <ShareButton
                what={event.title}
                heading="Share this event"
                worded
                things={[
                  {
                    title: `${event.title}, ${eventDay(event.day, today)}, ${event.spotName}`,
                    href: eventHref(event.id),
                    picture: event.photoUrl ?? eventPicture(event.id),
                  },
                ]}
              />
            </div>
          </div>
          {!over && event.photoUrl && above}
          {!over && (
            <EventForecast
              className={event.photoUrl ? undefined : s.across()}
              event={event}
              now={now}
              prefs={prefs}
              state={
                !ahead
                  ? "later"
                  : state.kind === "loading" || state.kind === "index"
                    ? "loading"
                    : state.kind !== "ready" || !hasWind(state.forecast)
                      ? "failed"
                      : (wind ?? "none")
              }
            />
          )}
          {hasPhotos && (
            <EventPhotos event={event} over={over} api={api} onChanged={load} />
          )}
          <div
            className={s.words({
              className: hasPhotos ? undefined : s.across(),
            })}
          >
            {/* The question in front of the page says what went wrong with it. */}
            {!removing && alert}
            {FEATURES.comments && (
              <Suspense fallback={null}>
                <Comments
                  on={{ kind: "events", id: event.id }}
                  auth={auth}
                  asked={asked}
                  onSignIn={loadAccount}
                  now={Date.now()}
                />
              </Suspense>
            )}
            <div className={s.foot()}>
              {event.mine || team ? (
                <Button
                  variant="quiet"
                  size="sm"
                  disabled={busy}
                  onClick={() => setRemoving(true)}
                >
                  <Trash2 size={16} strokeWidth={1.75} aria-hidden="true" />
                  Take it down
                </Button>
              ) : (
                <Button
                  variant="quiet"
                  size="sm"
                  disabled={busy || reported}
                  onClick={() =>
                    press(() =>
                      run(
                        () => api.flag(event.id),
                        () => setReported(true),
                      ),
                    )
                  }
                >
                  <Flag size={16} strokeWidth={1.75} aria-hidden="true" />
                  {reported ? "Reported" : "Report a problem"}
                </Button>
              )}
              {!!event.flags && (
                <Button
                  size="sm"
                  disabled={busy}
                  onClick={() => run(() => api.keep(event.id), load)}
                >
                  Reported {event.flags === 1 ? "once" : `${event.flags} times`}
                  , keep it
                </Button>
              )}
              {over && (
                <p className={s.quiet()}>
                  This event is over. It’s deleted {KEPT_DAYS} days after its
                  day.
                </p>
              )}
            </div>
          </div>
          <Dialog
            open={large && event.photoUrl !== null}
            size="wide"
            title={event.title}
            onClose={() => setLarge(false)}
          >
            {event.photoUrl && (
              <img className={s.whole()} src={event.photoUrl} alt="" />
            )}
          </Dialog>
          <ConfirmDialog
            open={removing}
            title="Take this event down?"
            confirmLabel="Take it down"
            busy={busy}
            onConfirm={() =>
              run(
                () => api.takeDown(event.id),
                () => setGone(true),
              )
            }
            onCancel={() => {
              setError(null);
              setRemoving(false);
            }}
          >
            <p>It’s deleted, and nobody can see it any more.</p>
            {alert}
          </ConfirmDialog>
        </main>
      )}
      {asked && (
        <Suspense fallback={null}>
          <AccountRider />
        </Suspense>
      )}
    </SpotFrame>
  );
}
