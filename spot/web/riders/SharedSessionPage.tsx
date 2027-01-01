/**
 * The page of a session that is on the map, at /activity/<id>, for everyone
 * while it is there: its route, how long its rider was out, how far they went
 * and how fast. The arrow before its name goes back to where the reader was
 * (shared/web/BackButton.tsx).
 */
import { Flag, Trash2 } from "lucide-react";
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
  CHART_HREF,
  FINDER_HREF,
  riderHref,
  sharedSessionFromPath,
  sharedSessionHref,
  spotHref,
} from "../../../force5/src/siteNav";
import type { SharedLine, SharedSession } from "../../../sessions/shared/types";
import {
  sessionDay,
  sessionName,
  timeLeft,
} from "../../../sessions/shared/words";
import { activityPicture } from "../../../share/shared/links";
import { BackButton } from "../../../shared/web/BackButton";
import { ShareButton } from "../../../shared/web/ShareDialog";
import { FEATURES } from "../../../shared/web/features";
import { said } from "../../../shared/web/http";
import { sessionsApi } from "../../../shared/web/sessionsApi";
import { usePress } from "../../../shared/web/usePress";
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
import { SessionRide } from "./SessionRide";

const Comments = lazy(() => import("../../../comments/web/Comments"));
const AccountRider = lazy(() => import("../../../shared/web/AccountRider"));

const styles = tv({
  slots: {
    main: "grid w-full max-w-form content-start gap-6 pt-5 pb-12",
    // An event's page's (../events/EventPage.tsx).
    head: "flex min-w-0 items-start gap-1",
    back: "-ml-2.5 shrink-0 pointer-coarse:-ml-3",
    name: "min-w-0 flex-1 wrap-anywhere",
    line: "m-0 text-prose text-ink-2",
    foot: "flex flex-wrap items-center gap-2 border-0 border-t border-line pt-4 *:first:-ml-3",
    quiet: "m-0 text-body text-ink-muted",
    error: "m-0 text-body text-warn",
  },
});

export default function SharedSessionPage() {
  const s = styles();
  const id = sharedSessionFromPath(window.location.pathname);
  const { reader, asked, auth, loadAccount, getToken, press } = usePress();
  const token = useRef(getToken);
  token.current = getToken;
  const api = useMemo(() => sessionsApi(() => token.current()), []);

  /** Null where it is not on the map, undefined until that is known. */
  const [session, setSession] = useState<SharedSession | null | undefined>();
  const [lines, setLines] = useState<SharedLine[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const [reported, setReported] = useState(false);
  useExactTitle(session ? forecastTitle(`${session.name}’s activity`) : null);

  const turns = useRef(0);
  const load = useCallback(async () => {
    const turn = ++turns.current;
    try {
      const found = (await api.list()).find((one) => one.id === id) ?? null;
      if (turn === turns.current) setSession(found);
    } catch (reason) {
      if (turn === turns.current) setError(said(reason));
    }
  }, [api, id]);
  // Who is reading decides whether it is theirs, so it is read again as they sign in.
  useEffect(() => {
    void load();
    return () => void turns.current++;
  }, [load, reader]);
  const there = session?.id;
  useEffect(() => {
    if (!there) return;
    let left = false;
    api.track(there).then(
      (read) => !left && setLines(read),
      (reason: unknown) => !left && setError(said(reason)),
    );
    return () => {
      left = true;
    };
  }, [api, there]);

  const run = (work: () => Promise<unknown>, then: () => void) => {
    setBusy(true);
    setError(null);
    void work()
      .then(then)
      .catch((reason: unknown) => setError(said(reason)))
      .finally(() => setBusy(false));
  };
  const staff = session?.flags !== undefined;

  return (
    <SpotFrame back={CHART_HREF} bleed={session === null}>
      {session === null ? (
        <main>
          <Empty
            as="h1"
            wide
            title="That activity is off the map"
            actions={<Button href={FINDER_HREF}>Back to the map</Button>}
          >
            Activities are on the map for 24 hours.
          </Empty>
        </main>
      ) : (
        <main className={s.main()} data-session-page>
          <div
            className={s.head({
              className: session ? undefined : "items-center",
            })}
          >
            <BackButton
              className={s.back()}
              href={session?.spotId ? spotHref(session.spotId) : FINDER_HREF}
              to={(session?.spotId && session.spotName) || "the Spot finder"}
            />
            {session ? (
              <Heading level="page" className={s.name()}>
                {session.name}’s activity
              </Heading>
            ) : (
              error === null && (
                <div aria-busy="true" aria-label="Loading">
                  <Skeleton className="w-64 max-w-full" />
                </div>
              )
            )}
          </div>
          {session && (
            <>
              <p className={s.line()}>
                {session.spotId && session.spotName && (
                  <>
                    Near{" "}
                    <Link href={spotHref(session.spotId)}>
                      {session.spotName}
                    </Link>
                    ,{" "}
                  </>
                )}
                {sessionDay(session.day)}
              </p>
              <div>
                <ShareButton
                  what={`${session.name}’s activity`}
                  heading="Share this activity"
                  variant="primary"
                  worded
                  things={[
                    {
                      title: `${session.name}’s activity, ${sessionName(session)}`,
                      href: sharedSessionHref(session.id),
                      picture: activityPicture(session.id),
                    },
                  ]}
                />
              </div>
              <SessionRide session={session} lines={lines} />
              {session.rider && (
                <div>
                  <Link href={riderHref(session.rider)}>
                    See more of {session.name}’s activities
                  </Link>
                </div>
              )}
            </>
          )}
          {error !== null && (
            <p className={s.error()} role="alert">
              {error}
            </p>
          )}
          {session && (
            <div className={s.foot()}>
              {session.mine || staff ? (
                <Button
                  variant="quiet"
                  size="sm"
                  disabled={busy}
                  onClick={() => setAsking(true)}
                >
                  <Trash2 size={16} strokeWidth={1.75} aria-hidden="true" />
                  {session.mine ? "Take it off the map" : "Delete"}
                </Button>
              ) : (
                <Button
                  variant="quiet"
                  size="sm"
                  disabled={busy || reported}
                  onClick={() =>
                    press(() =>
                      run(
                        () => api.flag(session.id),
                        () => setReported(true),
                      ),
                    )
                  }
                >
                  <Flag size={16} strokeWidth={1.75} aria-hidden="true" />
                  {reported ? "Reported" : "Report a problem"}
                </Button>
              )}
              <p className={s.quiet()}>
                {timeLeft(session.until, Date.now())}
                {session.flags ? `, reported by ${session.flags}` : ""}
              </p>
            </div>
          )}
          {FEATURES.comments && session && (
            <Suspense fallback={null}>
              <Comments
                className="pt-3"
                on={{ kind: "activities", id: session.id }}
                auth={auth}
                asked={asked}
                onSignIn={loadAccount}
                now={Date.now()}
              />
            </Suspense>
          )}
          {session && (
            <ConfirmDialog
              open={asking}
              title={
                session.mine
                  ? "Take this activity off the map?"
                  : "Delete this activity?"
              }
              confirmLabel={session.mine ? "Take it off" : "Delete"}
              busy={busy}
              onConfirm={() =>
                run(
                  () =>
                    session.mine
                      ? api.change(session.id, { onMap: false })
                      : api.remove(session.id),
                  () => setSession(null),
                )
              }
              onCancel={() => setAsking(false)}
            >
              {session.mine
                ? "It stays in your activities."
                : "It goes from the map, the rider’s own activities and the leaderboards."}
            </ConfirmDialog>
          )}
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
