/**
 * Sharing the session on the map: what everyone will see, how much of its ends
 * is left out, and the name it goes under; then, once it is shared, the way to
 * it, a link, and the way to take it down. The chart over it draws the very
 * line that will be sent (share.ts).
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { sharedSessionHref } from "../../../force5/src/siteNav";
import type {
  SessionInput,
  SharedSession,
} from "../../../sessions/shared/types";
import { timeLeft } from "../../../sessions/shared/words";
import type { SiteAuth } from "../../../shared/web/auth";
import { request } from "../../../shared/web/http";
import { sessionsApi } from "../../../shared/web/sessionsApi";
import type { User } from "../../../site/shared/types";
import { Button, Card, Heading, Segmented } from "../../../ui";
import { tv } from "../../../ui/tv";
import { NameDialog } from "../comments/NameDialog";
import { HIDES, type Hide } from "./share";

const styles = tv({
  slots: {
    card: "grid gap-4",
    words: "m-0 max-w-form text-prose text-ink-2",
    row: "flex flex-wrap items-center gap-x-3 gap-y-2 text-body text-ink-2",
    label: "font-medium text-ink",
    actions: "flex flex-wrap items-center gap-2",
    error: "m-0 text-body text-warn",
  },
});

const said = (reason: unknown) =>
  reason instanceof Error ? reason.message : "That did not work. Try again.";

const distance = (hide: Hide) => (hide === 1000 ? "1 km" : `${hide} m`);

export function ShareCard({
  auth,
  asked,
  onSignIn,
  input,
  hide,
  onHide,
  shared,
  onShared,
  onClose,
}: {
  /** Null until the page has loaded the sign-in. */
  auth: SiteAuth | null;
  /** The page is loading it, or has. */
  asked: boolean;
  /** Loads it, and keeps the track while they are away. */
  onSignIn: () => void;
  /** What would be sent. */
  input: SessionInput;
  hide: Hide;
  onHide: (hide: Hide) => void;
  shared: SharedSession | null;
  onShared: (session: SharedSession | null) => void;
  onClose: () => void;
}) {
  const s = styles();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState<string | null>(null);
  const session = useRef(auth);
  session.current = auth;
  const getToken = async () => (await session.current?.getToken()) ?? null;
  const api = useMemo(() => sessionsApi(getToken), []);

  const signedIn = Boolean(auth?.signedIn);
  const readName = () =>
    request<User>(
      { prefix: "/api", subject: "Your account", getToken },
      "GET",
      "/me",
    ).then(
      (me) => setName(me.displayName),
      (reason: unknown) => setError(said(reason)),
    );
  useEffect(() => {
    if (signedIn) void readName();
    // The name is the one signed in's, read once for each.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signedIn, auth?.userId]);

  // Signed out, the press waits for the sign-in to load, and then opens it.
  const [pressed, setPressed] = useState(false);
  useEffect(() => {
    if (!pressed || !auth?.loaded) return;
    setPressed(false);
    if (!auth.signedIn) auth.signIn();
  }, [pressed, auth]);
  const none = auth?.provider === "none";

  const run = (work: Promise<void>) => {
    setBusy(true);
    setError(null);
    void work
      .catch((reason: unknown) => setError(said(reason)))
      .finally(() => setBusy(false));
  };

  const failed = error !== null && (
    <p className={s.error()} role="alert">
      {error}
    </p>
  );

  if (shared) {
    const link = new URL(sharedSessionHref(shared.id), window.location.href);
    return (
      <Card className={s.card()} data-shared>
        <Heading level="card" as="h2">
          Your session is on the map
        </Heading>
        <p className={s.words()} role="status">
          Everyone can see it. {timeLeft(shared.until, Date.now())}, and then
          it’s deleted.
        </p>
        <div className={s.actions()}>
          <Button variant="primary" href={link.pathname + link.search}>
            See it on the map
          </Button>
          <Button
            onClick={() =>
              void navigator.clipboard.writeText(link.href).then(
                () => setCopied(true),
                () => setError("The link could not be copied."),
              )
            }
          >
            {copied ? "Link copied" : "Copy link"}
          </Button>
          <Button
            variant="quiet"
            disabled={busy}
            onClick={() =>
              run(api.takeDown(shared.id).then(() => onShared(null)))
            }
          >
            Take it down
          </Button>
        </div>
        {failed}
      </Card>
    );
  }

  const empty = input.lines.length === 0;
  return (
    <Card className={s.card()} data-share>
      <Heading level="card" as="h2">
        Share on the map for 24 hours
      </Heading>
      <p className={s.words()}>
        {empty
          ? "There is nothing left of your track to share. Hide less of it, or choose a longer session."
          : "Everyone will see the line above, your nickname, the day, and your distance, time and top speed. Check that it doesn’t show where you live."}
      </p>
      <div className={s.row()}>
        <span className={s.label()}>Hide near the start and finish</span>
        <Segmented
          size="sm"
          aria-label="Hide near the start and finish"
          options={HIDES.map((metres) => ({
            value: String(metres),
            label: distance(metres),
          }))}
          value={String(hide)}
          onChange={(value) => onHide(Number(value) as Hide)}
        />
      </div>
      {signedIn && name !== null && (
        <div className={s.row()}>
          <span>
            <span className={s.label()}>Nickname</span> {name}
          </span>
          <Button size="sm" variant="quiet" onClick={() => setNaming(true)}>
            Change
          </Button>
        </div>
      )}
      <div className={s.actions()}>
        {signedIn ? (
          <Button
            variant="primary"
            disabled={busy || empty || name === null}
            onClick={() => run(api.share(input).then(onShared))}
          >
            {busy ? "Sharing…" : "Share"}
          </Button>
        ) : (
          <Button
            variant="primary"
            disabled={none || (asked && !auth?.loaded)}
            onClick={() => {
              setPressed(true);
              onSignIn();
            }}
          >
            Sign in to share
          </Button>
        )}
        <Button variant="quiet" disabled={busy} onClick={onClose}>
          Cancel
        </Button>
        {none && <span>You can’t sign in right now</span>}
      </div>
      {failed}
      {auth && signedIn && (
        <NameDialog
          open={naming}
          auth={auth}
          hint="Shown with your sessions on the map"
          onSaved={() => void readName()}
          onClose={() => setNaming(false)}
        />
      )}
    </Card>
  );
}
