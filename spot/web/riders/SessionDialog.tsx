/**
 * One session, opened: its route on the chart and its figures. Its rider says
 * here who else may see it, takes a picture of it to post, and can delete it; another member can report it.
 */
import { Suspense, lazy, useEffect, useState } from "react";
import { sharedSessionHref } from "../../../force5/src/siteNav";
import type {
  SavedSession,
  SessionChange,
  SharedLine,
} from "../../../sessions/shared/types";
import {
  allFigures,
  bandSpeeds,
  sessionDay,
  timeLeft,
} from "../../../sessions/shared/words";
import { said } from "../../../shared/web/http";
import type { SessionsApi } from "../../../shared/web/sessionsApi";
import {
  Button,
  ConfirmDialog,
  Dialog,
  Figure,
  Link,
  Rows,
  Skeleton,
  SwitchRow,
} from "../../../ui";
import { tv } from "../../../ui/tv";
import { SessionPictureButton } from "../track/SessionPicture";

const TrackMap = lazy(() => import("../track/TrackMap"));

const styles = tv({
  slots: {
    chart: "relative flex h-80 flex-col max-wide:h-64",
    waiting: "h-full w-full",
    key: "m-0 flex flex-wrap gap-4 text-label text-ink-2 tabular-nums",
    band: "flex items-center gap-1.5",
    stroke: "h-1 w-5 rounded-full",
    figures: "m-0 grid grid-cols-specs gap-x-6 gap-y-4",
    name: "text-body text-ink-muted",
    amount: "m-0 pt-0.5",
    error: "m-0 text-body text-warn",
  },
});

const COLOURS = ["bg-ink-muted", "bg-ink", "bg-chart-magenta"];

export function SessionDialog({
  api,
  session,
  own,
  mine,
  onChange,
  onRemove,
  onClose,
}: {
  api: SessionsApi;
  session: SavedSession;
  /** On the reader's own dashboard, where it can be changed. */
  own: boolean;
  /** The reader's, wherever it is seen. */
  mine: boolean;
  onChange: (session: SavedSession) => void;
  onRemove: () => void;
  onClose: () => void;
}) {
  const s = styles();
  const [lines, setLines] = useState<SharedLine[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const [reported, setReported] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = (work: Promise<void>) => {
    setBusy(true);
    setError(null);
    void work
      .catch((reason: unknown) => setError(said(reason)))
      .finally(() => setBusy(false));
  };
  useEffect(() => {
    let left = false;
    api.track(session.id).then(
      (read) => !left && setLines(read),
      (reason: unknown) => !left && setError(said(reason)),
    );
    return () => {
      left = true;
    };
  }, [api, session.id]);
  const change = (what: SessionChange) =>
    run(api.change(session.id, what).then(onChange));
  const staff = session.flags !== undefined;

  return (
    <>
      <Dialog
        open
        size="wide"
        title={`${session.spotName ?? "Activity"}, ${sessionDay(session.day)}`}
        busy={busy}
        onClose={onClose}
        actions={
          own || staff ? (
            <>
              <Button
                variant="quiet"
                disabled={busy}
                onClick={() => setAsking(true)}
              >
                Delete
              </Button>
              {own && lines && (
                <SessionPictureButton session={session} lines={() => lines} />
              )}
            </>
          ) : (
            !mine && (
              <Button
                variant="quiet"
                disabled={busy || reported}
                onClick={() =>
                  run(api.flag(session.id).then(() => setReported(true)))
                }
              >
                {reported ? "Reported" : "Report"}
              </Button>
            )
          )
        }
      >
        <div className={s.chart()}>
          <Suspense fallback={<Skeleton className={s.waiting()} />}>
            {lines ? (
              <TrackMap
                frame={lines}
                drawing={{ lines, start: null }}
                label="The activity on the chart"
              />
            ) : (
              <Skeleton className={s.waiting()} />
            )}
          </Suspense>
        </div>
        {session.topKnots !== null && (
          <p className={s.key()} aria-label="Speeds on the route">
            {bandSpeeds(session.topKnots).map((speeds, i) => (
              <span key={speeds} className={s.band()}>
                <span className={s.stroke({ className: COLOURS[i] })} />
                {speeds}
              </span>
            ))}
          </p>
        )}
        <dl className={s.figures()}>
          {allFigures(session).map(([name, value, unit]) => (
            <div key={name}>
              <dt className={s.name()}>{name}</dt>
              <dd className={s.amount()}>
                <Figure value={value} unit={unit} />
              </dd>
            </div>
          ))}
        </dl>
        {own && (
          <Rows as="div">
            <SwitchRow
              title="Publish"
              detail="On your profile and the leaderboards, for other members"
              checked={session.published}
              disabled={busy}
              onChange={(published) => change({ published })}
            />
            <SwitchRow
              title="Show on the map"
              detail={
                session.until
                  ? timeLeft(session.until, Date.now())
                  : "For everyone, for 24 hours"
              }
              checked={session.until !== null}
              disabled={busy}
              onChange={(onMap) => change({ onMap })}
            />
          </Rows>
        )}
        {session.until && (
          <Link href={sharedSessionHref(session.id)}>See it on the map</Link>
        )}
        {error !== null && (
          <p className={s.error()} role="alert">
            {error}
          </p>
        )}
      </Dialog>
      <ConfirmDialog
        open={asking}
        title="Delete this activity?"
        confirmLabel="Delete"
        busy={busy}
        onConfirm={() => run(api.remove(session.id).then(onRemove))}
        onCancel={() => setAsking(false)}
      >
        It goes for good, with its place on the leaderboards.
      </ConfirmDialog>
    </>
  );
}
