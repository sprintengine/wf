/**
 * An event's page, at /event/<id>: what it is, who is going, the photos they
 * have added. Pressed on the Spot Finder's map it opens over it, and the way
 * back is the map as it was (src/PagesOverMap.tsx). Nobody is named.
 */
import { ArrowLeft, Check, Flag, Trash2 } from "lucide-react";
import {
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  EVENT_KIND_NAMES,
  KEPT_DAYS,
  type MapEvent,
} from "../../../events/shared/types";
import { eventDay } from "../../../events/shared/words";
import {
  CHART_HREF,
  FINDER_HREF,
  eventHref,
  eventIdFromPath,
  spotHref,
} from "../../../force5/src/siteNav";
import { eventPicture } from "../../../share/shared/links";
import { ShareButton } from "../../../shared/web/ShareDialog";
import { eventsApi } from "../../../shared/web/eventsApi";
import { FEATURES } from "../../../shared/web/features";
import { ApiRequestError, said } from "../../../shared/web/http";
import { useExactTitle } from "../../../shared/web/usePageTitle";
import { forecastTitle } from "../../../site/shared/pageTitle";
import {
  Button,
  ConfirmDialog,
  Empty,
  Heading,
  Link,
  Skeleton,
} from "../../../ui";
import { tv } from "../../../ui/tv";
import { SpotFrame } from "../Frame";
import { dublinDate } from "../spot";
import { usePress } from "../../../shared/web/usePress";
import { EventPhotos } from "./EventPhotos";

const Comments = lazy(() => import("../../../comments/web/Comments"));
const AccountRider = lazy(() => import("../../../shared/web/AccountRider"));

const styles = tv({
  slots: {
    main: "grid w-full max-w-form content-start gap-6 pt-5 pb-12",
    picture: "block max-h-80 w-full rounded-surface object-cover",
    facts: "grid gap-1 text-prose text-ink-2",
    line: "m-0 wrap-anywhere",
    details:
      "m-0 text-prose leading-normal wrap-anywhere whitespace-pre-wrap text-ink-2",
    acts: "flex flex-wrap items-center gap-3",
    foot: "flex flex-wrap items-center gap-2 border-0 border-t border-line pt-4 *:first:-ml-3",
    quiet: "m-0 text-body text-ink-muted",
    error: "m-0 text-body text-warn",
  },
});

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

  const back = (
    <div>
      <Button className="-ml-3" variant="quiet" size="sm" href={FINDER_HREF}>
        <ArrowLeft size={16} strokeWidth={1.75} aria-hidden="true" />
        Back to the map
      </Button>
    </div>
  );
  const today = dublinDate(Date.now());
  const over = event !== null && event.day < today;
  const team = event?.flags !== undefined;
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
          {back}
          {alert || (
            <div aria-busy="true" aria-label="Loading">
              <Skeleton className="w-64 max-w-full" />
            </div>
          )}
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
          {back}
          {event.photoUrl && (
            <img className={s.picture()} src={event.photoUrl} alt="" />
          )}
          <Heading level="page">{event.title}</Heading>
          <div className={s.facts()}>
            <p className={s.line()}>
              {eventDay(event.day, today)}, {event.from} to {event.to}
            </p>
            <p className={s.line()}>
              <Link href={spotHref(event.spotId)}>{event.spotName}</Link>
            </p>
            {(event.by || event.kind !== "other") && (
              <p className={s.line()}>
                {event.kind !== "other" && EVENT_KIND_NAMES[event.kind]}
                {event.by &&
                  (event.kind === "other"
                    ? `By ${event.by}`
                    : `, by ${event.by}`)}
              </p>
            )}
          </div>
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
            {event.going > 0 && (
              <span className={s.quiet()}>
                {event.going} {over ? "there" : "going"}
              </span>
            )}
            <ShareButton
              what={event.title}
              heading="Share this event"
              variant="quiet"
              things={[
                {
                  title: `${event.title}, ${eventDay(event.day, today)}, ${event.spotName}`,
                  href: eventHref(event.id),
                  picture: event.photoUrl ?? eventPicture(event.id),
                },
              ]}
            />
          </div>
          <EventPhotos event={event} over={over} api={api} onChanged={load} />
          {alert}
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
                Reported {event.flags === 1 ? "once" : `${event.flags} times`},
                keep it
              </Button>
            )}
            {over && (
              <p className={s.quiet()}>
                This event is over. It’s deleted {KEPT_DAYS} days after its day.
              </p>
            )}
          </div>
          {FEATURES.comments && (
            <Suspense fallback={null}>
              <Comments
                className="pt-3"
                on={{ kind: "events", id: event.id }}
                auth={auth}
                asked={asked}
                onSignIn={loadAccount}
                now={Date.now()}
              />
            </Suspense>
          )}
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
            onCancel={() => setRemoving(false)}
          >
            It’s deleted, and nobody can see it any more.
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
