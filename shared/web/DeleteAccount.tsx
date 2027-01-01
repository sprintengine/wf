/**
 * The way out: deletes the account, whichever section it is asked from. The
 * dialog says what goes and what stays before anything does.
 */
import { useState } from "react";
import { Button, ConfirmDialog, Notice } from "../../ui";
import type { SiteAuth } from "./auth";
import { request } from "./http";

export function DeleteAccount({ auth }: { auth: SiteAuth }) {
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const remove = async () => {
    setBusy(true);
    setError(null);
    try {
      await request<void>(
        {
          prefix: "/api",
          subject: "Your account",
          getToken: () => auth.getToken(),
        },
        "DELETE",
        "/me",
      );
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "That did not work. Try again.",
      );
      setBusy(false);
      return;
    }
    // The session may already be refused: leaving the page ends it either way.
    await auth.signOut().catch(() => {});
    location.assign("/");
  };

  return (
    <div>
      <Button
        size="sm"
        variant="quiet"
        onClick={() => {
          setError(null);
          setAsking(true);
        }}
      >
        Delete account…
      </Button>
      <ConfirmDialog
        open={asking}
        title="Delete your account?"
        confirmLabel={busy ? "Deleting…" : "Delete account"}
        busy={busy}
        onConfirm={() => void remove()}
        onCancel={() => setAsking(false)}
      >
        <p>
          Your profile, sign-in, contact details, ads and photos are deleted
          everywhere on the site. This cannot be undone.
        </p>
        <p>
          What you wrote in threads and reviews stays, under the name “Former
          member”. Delete any message you do not want to leave behind first.
        </p>
        {error && <Notice level="warn" alert title={error} />}
      </ConfirmDialog>
    </div>
  );
}
