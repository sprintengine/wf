/**
 * Saving the session: how much of its ends is left out, who else may see it,
 * and the name it goes under; then, once it is saved, the way to it. The chart
 * over it draws the very line that will be sent (sessions/shared/cut.ts).
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { DASHBOARD_HREF, sharedSessionHref } from "../../../force5/src/siteNav";
import { HIDES, type Hide, type Recording } from "../../../sessions/shared/cut";
import type { SavedSession } from "../../../sessions/shared/types";
import type { SiteAuth } from "../../../shared/web/auth";
import { request, said } from "../../../shared/web/http";
import { sessionsApi } from "../../../shared/web/sessionsApi";
import type { User } from "../../../site/shared/types";
import { Button, Card, Checkbox, Heading, Segmented } from "../../../ui";
import { tv } from "../../../ui/tv";
import { NameDialog } from "../../../comments/web/NameDialog";

const styles = tv({
  slots: {
    card: "grid gap-4",
    words: "m-0 max-w-form text-prose text-ink-2",
    row: "flex flex-wrap items-center gap-x-3 gap-y-2 text-body text-ink-2",
    label: "font-medium text-ink",
    choices: "grid justify-items-start",
    actions: "flex flex-wrap items-center gap-2",
    error: "m-0 text-body text-warn",
  },
});

const distance = (hide: Hide) => (hide === 1000 ? "1 km" : `${hide} m`);

/** What they chose last time, on this device: the next one starts there. */
const PUBLISH_KEY = "wingfoil:publish-sessions";
const publishedLast = () => {
  try {
    return localStorage.getItem(PUBLISH_KEY) === "1";
  } catch {
    return false;
  }
};

export function SaveCard({
  auth,
  asked,
  onSignIn,
  input,
  hide,
  onHide,
  mappable,
  saved,
  onSaved,
  onClose,
}: {
  /** Null until the page has loaded the sign-in. */
  auth: SiteAuth | null;
  /** The page is loading it, or has. */
  asked: boolean;
  /** Loads it, and keeps the track while they are away. */
  onSignIn: () => void;
  /** What would be sent. */
  input: Recording;
  hide: Hide;
  onHide: (hide: Hide) => void;
  /** Whether the site's map covers it. */
  mappable: boolean;
  saved: SavedSession | null;
  onSaved: (session: SavedSession) => void;
  onClose: () => void;
}) {
  const s = styles();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [published, setPublished] = useState(publishedLast);
  const [onMap, setOnMap] = useState(false);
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

  if (saved)
    return (
      <Card className={s.card()} data-saved>
        <Heading level="card" as="h2">
          Activity saved
        </Heading>
        <p className={s.words()} role="status">
          {saved.published
            ? "It’s on your profile, and it counts on the leaderboards."
            : saved.until
              ? "It’s on the map for 24 hours."
              : "Only you can see it."}
        </p>
        <div className={s.actions()}>
          <Button variant="primary" href={DASHBOARD_HREF}>
            See your activities
          </Button>
          {saved.until && (
            <Button href={sharedSessionHref(saved.id)}>
              See it on the map
            </Button>
          )}
        </div>
      </Card>
    );

  const save = async () => {
    const made = await api.save({
      ...input,
      published,
      onMap: onMap && mappable,
    });
    try {
      localStorage.setItem(PUBLISH_KEY, published ? "1" : "0");
    } catch {
      // Storage is off: it is asked again next time.
    }
    onSaved(made);
  };

  const empty = input.lines.length === 0;
  return (
    <Card className={s.card()} data-save>
      <Heading level="card" as="h2">
        Save this activity
      </Heading>
      {empty && (
        <p className={s.words()}>
          There is nothing left of your track to save. Hide less of it, or
          choose a longer activity.
        </p>
      )}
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
      <div className={s.choices()}>
        <Checkbox
          checked={published}
          onChange={(event) => setPublished(event.target.checked)}
        >
          Publish it on my profile and the leaderboards
        </Checkbox>
        {mappable && (
          <Checkbox
            checked={onMap}
            onChange={(event) => setOnMap(event.target.checked)}
          >
            Show it on the map for 24 hours
          </Checkbox>
        )}
      </div>
      <p className={s.words()}>
        {published || (onMap && mappable)
          ? "Others will see the line above, your nickname, the day and your figures. Check that it doesn’t show where you live."
          : "Only you will see it. You can publish it later."}
      </p>
      {signedIn && name !== null && (published || onMap) && (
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
            onClick={() => run(save())}
          >
            {busy ? "Saving…" : "Save"}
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
            Sign in to save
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
          hint="Shown with your activities"
          onSaved={() => void readName()}
          onClose={() => setNaming(false)}
        />
      )}
    </Card>
  );
}
