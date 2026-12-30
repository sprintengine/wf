/**
 * The rider's watches: linking one, by the code that our app shows on it, and
 * unlinking it. A linked watch sends its rides to the rider's own list, where
 * they are private, like the ones added from a file.
 */
import { useEffect, useId, useState } from "react";
import type { LinkedWatch } from "../../../sessions/shared/types";
import { sessionDay } from "../../../sessions/shared/words";
import { said } from "../../../shared/web/http";
import type { SessionsApi } from "../../../shared/web/sessionsApi";
import { Button, Dialog, Field, Row, Rows, TextInput } from "../../../ui";

export function WatchDialog({
  api,
  onClose,
}: {
  api: SessionsApi;
  onClose: () => void;
}) {
  const id = useId();
  const [watches, setWatches] = useState<LinkedWatch[]>([]);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [linked, setLinked] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = (work: Promise<unknown>) => {
    setBusy(true);
    setError(null);
    void work
      .then(api.watches)
      .then(setWatches)
      .catch((reason: unknown) => setError(said(reason)))
      .finally(() => setBusy(false));
  };
  useEffect(() => {
    let left = false;
    api.watches().then(
      (read) => !left && setWatches(read),
      (reason: unknown) => !left && setError(said(reason)),
    );
    return () => {
      left = true;
    };
  }, [api]);

  return (
    <Dialog
      open
      title="Link your watch"
      busy={busy}
      onClose={onClose}
      actions={
        linked ? (
          <Button variant="primary" onClick={onClose}>
            Done
          </Button>
        ) : (
          <Button
            variant="primary"
            type="submit"
            form={`${id}-form`}
            disabled={busy || code.trim().length < 6}
          >
            {busy ? "Linking…" : "Link"}
          </Button>
        )
      }
    >
      {linked ? (
        <p className="m-0" role="status">
          Your watch is linked. Only you can see what it sends.
        </p>
      ) : (
        <form
          id={`${id}-form`}
          onSubmit={(event) => {
            event.preventDefault();
            run(api.linkWatch(code).then(() => setLinked(true)));
          }}
        >
          <Field
            label="Code"
            hint="In the wingfoil.ie app on your watch, choose Link to site"
            htmlFor={id}
            error={error ?? undefined}
          >
            <TextInput
              id={id}
              value={code}
              maxLength={10}
              autoComplete="one-time-code"
              autoCapitalize="characters"
              spellCheck={false}
              disabled={busy}
              onChange={(event) => setCode(event.target.value)}
            />
          </Field>
        </form>
      )}
      {watches.length > 0 && (
        <Rows aria-label="Linked watches">
          {watches.map((watch) => (
            <Row
              key={watch.id}
              title="Garmin watch"
              detail={`Linked ${sessionDay(watch.linked)}`}
              end={
                <Button
                  variant="quiet"
                  disabled={busy}
                  onClick={() => run(api.unlinkWatch(watch.id))}
                >
                  Unlink
                </Button>
              }
            />
          ))}
        </Rows>
      )}
    </Dialog>
  );
}
