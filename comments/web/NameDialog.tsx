/**
 * The nickname a member's comments and shared sessions carry, seen and changed
 * here, with the way to sign out.
 */
import { useEffect, useId, useState } from "react";
import type { SiteAuth } from "../../shared/web/auth";
import { keepFace } from "../../shared/web/face";
import { request, type ApiSettings } from "../../shared/web/http";
import {
  USER_LIMITS,
  type User,
  type UserInput,
} from "../../site/shared/types";
import { Button, Dialog, Field, TextInput } from "../../ui";

const said = (reason: unknown) =>
  reason instanceof Error ? reason.message : "That did not work. Try again.";

export function NameDialog({
  open,
  auth,
  hint = "Shown beside your comments",
  onSkip,
  onSaved,
  onClose,
}: {
  open: boolean;
  auth: SiteAuth;
  /** Where the name is shown. */
  hint?: string;
  /**
   * Asked as a comment is posted, of someone who has never chosen a name: the
   * way to post it without one.
   */
  onSkip?: () => void;
  onSaved: () => void;
  onClose: () => void;
}) {
  const id = useId();
  const [me, setMe] = useState<User | null>(null);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { getToken } = auth;
  const api: ApiSettings = {
    prefix: "/api",
    subject: "Your account",
    getToken,
  };

  useEffect(() => {
    if (!open) return;
    let here = true;
    setMe(null);
    setError(null);
    request<User>(api, "GET", "/me").then(
      (user) => {
        if (!here) return;
        setMe(user);
        setName(onSkip ? "" : user.displayName);
      },
      (reason: unknown) => here && setError(said(reason)),
    );
    return () => {
      here = false;
    };
    // Read as it opens, and not again while it is open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const save = () => {
    if (!me) return;
    // The row is written whole, so what is not changed here is sent back.
    const input: UserInput = { ...me, displayName: name.trim() };
    setBusy(true);
    setError(null);
    request<User>(api, "PUT", "/me", input)
      .then(
        (user) => {
          keepFace(user);
          onSaved();
          onClose();
        },
        (reason: unknown) => setError(said(reason)),
      )
      .finally(() => setBusy(false));
  };

  return (
    <Dialog
      open={open}
      title={onSkip ? "Set a nickname?" : "Your nickname"}
      busy={busy}
      onClose={onClose}
      actions={
        <>
          {onSkip ? (
            <Button disabled={busy} onClick={onSkip}>
              Skip
            </Button>
          ) : (
            <Button disabled={busy} onClick={() => void auth.signOut()}>
              Sign out
            </Button>
          )}
          <Button
            variant="primary"
            disabled={busy || !me || name.trim().length < 2}
            onClick={save}
          >
            {busy ? "Saving…" : onSkip ? "Save and post" : "Save"}
          </Button>
        </>
      }
    >
      <Field
        label="Nickname"
        hint={onSkip && me ? `Without one you’re ${me.displayName}` : hint}
        htmlFor={id}
        error={error ?? undefined}
      >
        <TextInput
          id={id}
          value={name}
          maxLength={USER_LIMITS.displayNameMax}
          disabled={busy || !me}
          onChange={(event) => setName(event.target.value)}
        />
      </Field>
    </Dialog>
  );
}
