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
import { sessionName, timeLeft } from "../../../sessions/shared/words";
import { useAccount } from "../../../shared/web/account";
import { FEATURES } from "../../../shared/web/features";
import { said } from "../../../shared/web/http";
import type { SessionsApi } from "../../../shared/web/sessionsApi";
import {
  Button,
  ConfirmDialog,
  Dialog,
  Link,
  Rows,
  SwitchRow,
} from "../../../ui";
import { SessionRide } from "./SessionRide";
import { SessionPictureButton } from "../track/SessionPicture";

const Comments = lazy(() => import("../../../comments/web/Comments"));

const ERROR = "m-0 text-body text-warn";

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
  const auth = useAccount();
  const staff = session.flags !== undefined;

  return (
    <>
      <Dialog
        open
        size="wide"
        title={sessionName(session)}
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
                <SessionPictureButton
                  session={session}
                  lines={() => lines}
                  href={
                    session.until ? sharedSessionHref(session.id) : undefined
                  }
                />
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
        <SessionRide session={session} lines={lines} />
        {own && (
          <Rows as="div">
            <SwitchRow
              title="Publish"
              detail="On your profile and the leaderboards"
              checked={session.published}
              disabled={busy}
              onChange={(published) => change({ published })}
            />
            <SwitchRow
              title="Show on the map"
              detail={
                session.until
                  ? timeLeft(session.until, Date.now())
                  : "For 24 hours"
              }
              checked={session.until !== null}
              disabled={busy}
              onChange={(onMap) => change({ onMap })}
            />
          </Rows>
        )}
        {session.until && (
          <Link href={sharedSessionHref(session.id)}>Its page</Link>
        )}
        {FEATURES.comments && (
          <Suspense fallback={null}>
            <Comments
              className="pt-3"
              on={{ kind: "activities", id: session.id }}
              auth={auth}
              asked
              onSignIn={() => {}}
              now={Date.now()}
            />
          </Suspense>
        )}
        {error !== null && (
          <p className={ERROR} role="alert">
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
        This cannot be undone.
      </ConfirmDialog>
    </>
  );
}
