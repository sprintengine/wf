/**
 * Your activity on the chart, at /track: open the GPX file that a watch's app
 * exports, and see where you rode. The file is read in the page and is never
 * sent anywhere or kept. A rider can take a picture of it to post
 * (SessionPicture.tsx), and a signed-in one may save the line it drew and its
 * figures to their own sessions (SaveCard.tsx; what is sent is share.ts's to
 * say), and choose there who else may see it.
 */
import { Suspense, lazy, useMemo, useState } from "react";
import { CHART_HREF } from "../../../force5/src/siteNav";
import {
  HIDES,
  newBlur,
  onTheMap,
  sessionInput,
  sharedLines,
  type Hide,
} from "../../../sessions/shared/cut";
import {
  SPEED_BANDS,
  sessionOf,
  speedLines,
  type Session,
} from "../../../sessions/shared/track";
import type { SavedSession } from "../../../sessions/shared/types";
import { bandSpeeds, sessionFigures } from "../../../sessions/shared/words";
import { useAccount } from "../../../shared/web/account";
import { FEATURES } from "../../../shared/web/features";
import { signedInHint } from "../../../shared/web/riderSync";
import { useExactTitle } from "../../../shared/web/usePageTitle";
import { TRACK_TITLE } from "../../../site/shared/pageTitle";
import { Button, Card, Empty, FileButton, Figure } from "../../../ui";
import { tv } from "../../../ui/tv";
import { SpotFrame } from "../Frame";
import { SaveCard } from "./SaveCard";
import { SessionPictureButton } from "./SessionPicture";
import { gpxSport, onLand, readGpx } from "./gpx";
import { forgetWaiting, keepWaiting, takeWaiting } from "./waiting";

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
  const [failed, setFailed] = useState<"no track" | "on land" | null>(null);
  const [saving, setSaving] = useState(waited !== null);
  const [saved, setSaved] = useState<SavedSession | null>(null);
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
      session && saving
        ? sessionInput(session, sharedLines(session, hide, blur))
        : null,
    [session, saving, hide, blur],
  );
  const whole = useMemo(() => {
    if (!session) return null;
    const [first] = session.runs[0];
    return {
      lines: speedLines(session).map(({ band, points }) => ({
        band,
        points: points.map((p) => [p.lon, p.lat] as const),
      })),
      start: [first.lon, first.lat] as const,
    };
  }, [session]);
  const drawing = useMemo(
    () => (input ? { lines: input.lines, start: null } : whole),
    [input, whole],
  );
  const inIreland = useMemo(
    () => session !== null && onTheMap(session),
    [session],
  );

  const open = async (file: File) => {
    const text = await file.text();
    if (onLand(gpxSport(text))) return setFailed("on land");
    const read = sessionOf(readGpx(text));
    setFailed(read ? null : "no track");
    if (!read) return;
    forgetWaiting();
    setSession(read);
    setSaving(false);
    setSaved(null);
  };

  const file = {
    accept: ".gpx,application/gpx+xml,application/xml,text/xml",
    onFiles: ([chosen]: File[]) => void open(chosen),
  };

  const drawn = session !== null && failed === null;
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
                {FEATURES.sessions && !saving && (
                  <Button
                    size="sm"
                    variant="primary"
                    onClick={() => setSaving(true)}
                  >
                    Save this activity
                  </Button>
                )}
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
                {whole && drawing && (
                  <TrackMap frame={whole.lines} drawing={drawing} />
                )}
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
              <SaveCard
                auth={auth}
                asked={account}
                onSignIn={() => {
                  keepWaiting(session, hide);
                  setAccount(true);
                }}
                input={input}
                hide={hide}
                onHide={setHide}
                mappable={inIreland}
                saved={saved}
                onSaved={(next) => {
                  forgetWaiting();
                  setSaved(next);
                }}
                onClose={() => {
                  forgetWaiting();
                  setSaving(false);
                }}
              />
            )}
          </>
        ) : (
          <Empty
            as="h1"
            wide
            title={
              failed === "no track"
                ? "This file has no track in it"
                : failed
                  ? "This file is from a ride on land"
                  : "See where you rode"
            }
            alert={failed !== null}
            actions={
              <FileButton {...file} variant="primary">
                Choose a file
              </FileButton>
            }
          >
            In Garmin Connect on a computer, open your activity and choose
            Export to GPX. Then choose that file here.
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
