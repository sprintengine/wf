/**
 * Your session on the chart, at /track: open the GPX file that a watch's app
 * exports, and see where you rode. The file is read in the page and is never
 * sent anywhere or kept. A rider can take a picture of it to post
 * (SessionPicture.tsx), and a signed-in one may put the line it drew on the map
 * for everyone, for a day (ShareCard.tsx; what is sent is share.ts's to say).
 */
import { Suspense, lazy, useMemo, useState } from "react";
import { CHART_HREF } from "../../../force5/src/siteNav";
import type { SharedSession } from "../../../sessions/shared/types";
import { bandSpeeds, sessionFigures } from "../../../sessions/shared/words";
import { useAccount } from "../../../shared/web/account";
import { FEATURES } from "../../../shared/web/features";
import { signedInHint } from "../../../shared/web/riderSync";
import { useExactTitle } from "../../../shared/web/usePageTitle";
import { TRACK_TITLE } from "../../../site/shared/pageTitle";
import { Button, Card, Empty, FileButton, Figure } from "../../../ui";
import { tv } from "../../../ui/tv";
import { SpotFrame } from "../Frame";
import { SessionPictureButton } from "./SessionPicture";
import { ShareCard } from "./ShareCard";
import {
  HIDES,
  forgetWaiting,
  keepWaiting,
  newBlur,
  onTheMap,
  sessionInput,
  sharedLines,
  takeWaiting,
  type Hide,
} from "./share";
import { SPEED_BANDS, readGpx, sessionOf, type Session } from "./track";

const TrackMap = lazy(() => import("./TrackMap"));
// The sign-in, for a rider who shares, or has signed in here before.
const AccountRider = lazy(() => import("../../../shared/web/AccountRider"));

/** A track that waited here while its rider signed in, read once. */
const waited = FEATURES.sessions ? takeWaiting() : null;

const styles = tv({
  slots: {
    page: "flex min-h-0 flex-1 flex-col gap-3 pt-3 pb-safe-4",
    head: "flex flex-wrap items-center gap-x-5 gap-y-2",
    day: "m-0 text-prose font-semibold text-ink",
    // Under the day on a phone, beside it on a wide window.
    figures:
      "order-last m-0 flex w-full gap-8 wide:order-none wide:w-auto wide:pl-3",
    name: "text-body text-ink-muted",
    amount: "m-0 pt-0.5",
    chart: "relative flex min-h-0 flex-1 flex-col",
    // At the top, clear of the chart’s credit along the foot of a phone.
    key: "absolute top-3 left-3 flex items-center gap-4 px-3 py-2 text-label text-ink",
    band: "flex items-center gap-1.5 whitespace-nowrap tabular-nums",
    stroke: "h-1 w-5 rounded-full",
    others: "ml-auto flex flex-wrap items-center gap-2 wide:order-last",
    far: "text-body text-ink-muted",
  },
});

const day = new Intl.DateTimeFormat("en-IE", {
  weekday: "short",
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Dublin",
});

/** The key to the line: each colour, and the speeds it is drawn at. */
const COLOURS = ["bg-ink-muted", "bg-ink", "bg-chart-magenta"];
const bands = (top: number) =>
  bandSpeeds(top, SPEED_BANDS).map(
    (speeds, i) => [COLOURS[i], speeds] as const,
  );

export default function TrackPage() {
  useExactTitle(TRACK_TITLE);
  const s = styles();
  const [session, setSession] = useState<Session | null>(
    waited?.session ?? null,
  );
  const [failed, setFailed] = useState(false);
  const [sharing, setSharing] = useState(waited !== null);
  const [shared, setShared] = useState<SharedSession | null>(null);
  const [hide, setHide] = useState<Hide>(waited?.hide ?? HIDES[0]);
  const auth = useAccount();
  const [account, setAccount] = useState(
    () =>
      FEATURES.sessions &&
      (signedInHint() || Boolean(import.meta.env.VITE_MARKET_DEV_USER)),
  );
  // One for each session: the same circles whichever size is tried.
  const blur = useMemo(() => newBlur(), [session]);
  const input = useMemo(
    () =>
      session && sharing
        ? sessionInput(session, sharedLines(session, hide, blur))
        : null,
    [session, sharing, hide, blur],
  );
  const canShare = useMemo(
    () => session !== null && onTheMap(session),
    [session],
  );

  const open = async (file: File) => {
    const read = sessionOf(readGpx(await file.text()));
    setFailed(!read);
    if (!read) return;
    forgetWaiting();
    setSession(read);
    setSharing(false);
    setShared(null);
  };

  const file = {
    accept: ".gpx,application/gpx+xml,application/xml,text/xml",
    onFiles: ([chosen]: File[]) => void open(chosen),
  };

  const drawn = session !== null && !failed;
  return (
    <SpotFrame back={CHART_HREF} fill={drawn} bleed={!drawn}>
      <main className={drawn ? s.page() : undefined}>
        {session && drawn ? (
          <>
            <div className={s.head()}>
              <h1 className={s.day()}>{day.format(session.start)}</h1>
              <div className={s.others()}>
                <FileButton {...file} size="sm">
                  Open another
                </FileButton>
                <SessionPictureButton
                  variant={FEATURES.sessions ? "outline" : "primary"}
                  session={sessionInput(session, [])}
                  lines={() => sharedLines(session, HIDES[0], blur)}
                />
                {FEATURES.sessions &&
                  !sharing &&
                  (canShare ? (
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={() => setSharing(true)}
                    >
                      Share on the map
                    </Button>
                  ) : (
                    <span className={s.far()}>
                      You can share sessions in Ireland
                    </span>
                  ))}
              </div>
              <dl className={s.figures()}>
                {sessionFigures(session).map(([name, value, unit]) => (
                  <div key={name}>
                    <dt className={s.name()}>{name}</dt>
                    <dd className={s.amount()}>
                      <Figure value={value} unit={unit} />
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
            <Suspense fallback={null}>
              <div className={s.chart()}>
                <TrackMap session={session} shared={input?.lines} />
                {session.topKnots !== null && (
                  <Card kind="float" className={s.key()}>
                    {bands(session.topKnots).map(([colour, speeds]) => (
                      <span key={speeds} className={s.band()}>
                        <span className={s.stroke({ className: colour })} />
                        {speeds}
                      </span>
                    ))}
                  </Card>
                )}
              </div>
            </Suspense>
            {input && (
              <ShareCard
                auth={auth}
                asked={account}
                onSignIn={() => {
                  keepWaiting(session, hide);
                  setAccount(true);
                }}
                input={input}
                hide={hide}
                onHide={setHide}
                shared={shared}
                onShared={(next) => {
                  forgetWaiting();
                  setShared(next);
                  if (!next) setSharing(false);
                }}
                onClose={() => {
                  forgetWaiting();
                  setSharing(false);
                }}
              />
            )}
          </>
        ) : (
          <Empty
            as="h1"
            wide
            title={
              failed ? "This file has no track in it" : "See where you rode"
            }
            alert={failed}
            actions={
              <FileButton {...file} variant="primary">
                Choose a file
              </FileButton>
            }
          >
            In Garmin Connect on a computer, open your session and choose Export
            to GPX. The file stays on your device.
          </Empty>
        )}
      </main>
      {account && (
        <Suspense fallback={null}>
          <AccountRider />
        </Suspense>
      )}
    </SpotFrame>
  );
}
