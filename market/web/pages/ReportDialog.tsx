import { useEffect, useId, useState } from "react";
import { Button, Dialog } from "../../../ui";
import { Field, Select, TextArea, errorMessage } from "../components";
import {
  LIMITS,
  REPORT_REASONS,
  type ReportInput,
  type ReportReason,
} from "../../shared/types";

/** Why a member reports a listing: a reason, and a note if they have more to say. */
export function ReportDialog({
  open,
  onReport,
  onClose,
}: {
  open: boolean;
  onReport: (input: ReportInput) => Promise<unknown>;
  onClose: () => void;
}) {
  const [reason, setReason] = useState<ReportReason>(REPORT_REASONS[0].id);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const reasonId = useId();
  const noteId = useId();

  useEffect(() => {
    if (!open) return;
    setReason(REPORT_REASONS[0].id);
    setNote("");
    setError("");
    setSent(false);
  }, [open]);

  const send = async () => {
    setBusy(true);
    setError("");
    try {
      await onReport({ reason, note: note || null });
      setSent(true);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      title={sent ? "Thanks, that has been sent" : "Report this listing"}
      busy={busy}
      onClose={onClose}
      actions={
        sent ? (
          <Button variant="primary" onClick={onClose}>
            Done
          </Button>
        ) : (
          <>
            <Button variant="outline" disabled={busy} onClick={onClose}>
              Cancel
            </Button>
            <Button variant="primary" disabled={busy} onClick={send}>
              {busy ? "Sending…" : "Send report"}
            </Button>
          </>
        )
      }
    >
      {sent ? (
        <p>
          The site’s team will look at it. The seller is not told who sent it.
        </p>
      ) : (
        <>
          <Field label="What is wrong with it?" htmlFor={reasonId}>
            <Select
              id={reasonId}
              value={reason}
              disabled={busy}
              onChange={(e) => setReason(e.target.value as ReportReason)}
            >
              {REPORT_REASONS.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field
            label="Anything to add?"
            optional
            htmlFor={noteId}
            error={error || undefined}
          >
            <TextArea
              id={noteId}
              value={note}
              maxLength={LIMITS.reportNoteMax}
              disabled={busy}
              onChange={(e) => setNote(e.target.value)}
            />
          </Field>
        </>
      )}
    </Dialog>
  );
}
