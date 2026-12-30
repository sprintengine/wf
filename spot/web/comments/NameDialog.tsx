/**
 * The name a member's comments and shared sessions carry, which starts as the one they signed in
 * with: seen and changed here, with the way to sign out.
 */
import { useEffect, useId, useState } from "react";
import type { SiteAuth } from "../../../shared/web/auth";
import { request, type ApiSettings } from "../../../shared/web/http";
import {
  USER_LIMITS,
  type User,
  type UserInput,
} from "../../../site/shared/types";
import { Button, Dialog, Field, TextInput } from "../../../ui";

const said = (reason: unknown) =>
  reason instanceof Error ? reason.message : "That did not work. Try again.";

export function NameDialog({
  open,
  auth,
  hint = "Shown beside your comments",
  onSaved,
  onClose,
}: {
  open: boolean;
  auth: SiteAuth;
  /** Where the name is shown. */
  hint?: string;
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
        setName(user.displayName);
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
    const input: UserInput = {
      displayName: name.trim(),
      county: me.county,
      contactEmail: me.contactEmail,
      contactPhone: me.contactPhone,
      contactWhatsapp: me.contactWhatsapp,
      bio: me.bio,
    };
    setBusy(true);
    setError(null);
    request<User>(api, "PUT", "/me", input)
      .then(
        () => {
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
      title="Your name"
      busy={busy}
      onClose={onClose}
      actions={
        <>
          <Button disabled={busy} onClick={() => void auth.signOut()}>
            Sign out
          </Button>
          <Button
            variant="primary"
            disabled={busy || !me || name.trim().length < 2}
            onClick={save}
          >
            {busy ? "Saving…" : "Save"}
          </Button>
        </>
      }
    >
      <Field label="Name" hint={hint} htmlFor={id} error={error ?? undefined}>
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
