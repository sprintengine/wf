/**
 * What the site's team sees on a member's profile: whether they are suspended,
 * and the way to suspend them or to lift it. The API tells the suspension to
 * staff alone, so its absence is what keeps this off everyone else's page.
 */
import { Ban } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { Button, Dialog, Field, Notice, Select } from "../../../ui";
import { tv } from "../../../ui/tv";
import type { MemberProfile } from "../../shared/types";
import { useApi } from "../api";

export const suspensionStyles = tv({ slots: { open: "self-start" } });

const DAY = 24 * 60 * 60 * 1000;

export const SUSPEND_FOR = [
  { days: 1, label: "A day" },
  { days: 7, label: "A week" },
  { days: 30, label: "30 days" },
  { days: 365, label: "A year" },
] as const;

export const suspendUntil = (days: number, now = new Date()) =>
  new Date(now.getTime() + days * DAY).toISOString();

const date = new Intl.DateTimeFormat("en-IE", { dateStyle: "long" });

/** The day it ends, or null where there is none or it has run out. */
export function suspendedTo(
  until: string | null | undefined,
  now = new Date(),
): string | null {
  if (!until || Date.parse(until) <= now.getTime()) return null;
  return date.format(new Date(until));
}

const said = (error: unknown) =>
  error instanceof Error ? error.message : "That did not work. Try again.";

export interface SuspensionProps {
  member: Pick<MemberProfile, "id" | "displayName" | "role" | "suspendedUntil">;
}

export function Suspension({ member }: SuspensionProps) {
  const api = useApi();
  const styles = suspensionStyles();
  const [until, setUntil] = useState(member.suspendedUntil);
  const [asking, setAsking] = useState(false);
  const [days, setDays] = useState<number>(SUSPEND_FOR[1].days);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const id = useId();
  useEffect(() => setUntil(member.suspendedUntil), [member.suspendedUntil]);

  // Staff cannot be suspended, their own account included.
  if (member.suspendedUntil === undefined || member.role === "staff")
    return null;

  const set = (to: string | null) => {
    setBusy(true);
    setError(null);
    api
      .suspend(member.id, to)
      .then(
        (now) => {
          setUntil(now.suspendedUntil);
          setAsking(false);
        },
        (failure: unknown) => setError(said(failure)),
      )
      .finally(() => setBusy(false));
  };

  const ends = suspendedTo(until);
  if (ends)
    return (
      <Notice
        level="warn"
        title={`Suspended until ${ends}`}
        action={
          <Button size="sm" disabled={busy} onClick={() => set(null)}>
            {busy ? "Lifting…" : "Lift suspension"}
          </Button>
        }
      >
        {error ?? "They can read everything and post nothing."}
      </Notice>
    );

  return (
    <>
      <Button
        size="sm"
        className={styles.open()}
        onClick={() => {
          setError(null);
          setAsking(true);
        }}
      >
        <Ban size={15} strokeWidth={1.75} aria-hidden="true" />
        <span>Suspend…</span>
      </Button>
      <Dialog
        open={asking}
        title={`Suspend ${member.displayName}`}
        busy={busy}
        onClose={() => setAsking(false)}
        actions={
          <>
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => setAsking(false)}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              disabled={busy}
              onClick={() => set(suspendUntil(days))}
            >
              {busy ? "Suspending…" : "Suspend"}
            </Button>
          </>
        }
      >
        <p>
          They can still read everything, but cannot post, react or sell, and
          their ads are hidden, until it ends. What they have written stays.
        </p>
        <Field label="For how long?" htmlFor={id} error={error ?? undefined}>
          <Select
            id={id}
            value={days}
            disabled={busy}
            onChange={(event) => setDays(Number(event.target.value))}
          >
            {SUSPEND_FOR.map((length) => (
              <option key={length.days} value={length.days}>
                {length.label}
              </option>
            ))}
          </Select>
        </Field>
      </Dialog>
    </>
  );
}
