import { useEffect, useId, useState } from "react";
import { Button, Dialog, Tag } from "../../../ui";
import { linkStyles } from "../../../ui/Link";
import { tv } from "../../../ui/tv";
import { useApi } from "../api";
import {
  Age,
  Empty,
  Field,
  LoadError,
  Notice,
  PageSkeleton,
  Select,
  TextInput,
  errorMessage,
  useAsync,
} from "../components";
import { Link, paths } from "../router";
import {
  LIMITS,
  REPORT_REASONS,
  type ReportedListing,
} from "../../shared/types";

const DAY = 24 * 60 * 60 * 1000;
// The lengths a member's profile in the community offers.
const SPANS = [
  { days: 1, label: "A day" },
  { days: 7, label: "A week" },
  { days: 30, label: "30 days" },
  { days: 365, label: "A year" },
];

export const reportsStyles = tv({
  slots: {
    list: "m-0 flex list-none flex-col divide-y divide-line rounded-surface bg-sunken p-0 on-card",
    item: "flex min-w-0 flex-col gap-3 px-4 py-4",
    head: "flex flex-wrap items-center gap-x-3 gap-y-1",
    title: "font-body text-prose font-semibold wrap-anywhere",
    about: "m-0 text-body text-ink-muted",
    reports: "m-0 flex list-none flex-col gap-2 p-0",
    report: "flex min-w-0 flex-col gap-1",
    reason: "font-body text-prose font-semibold",
    said: "m-0 max-w-measure text-prose whitespace-pre-wrap wrap-anywhere",
    actions: "flex flex-wrap items-center gap-2",
  },
});

const reasonLabel = (id: string) =>
  REPORT_REASONS.find((r) => r.id === id)?.label ?? id;

type Asking = { what: "takedown" | "suspend"; about: ReportedListing };

/** What members have reported, for the site's team to settle one by one. */
export default function ReportsTab() {
  const api = useApi();
  const result = useAsync(() => api.reports(), [api]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [asking, setAsking] = useState<Asking | null>(null);
  const styles = reportsStyles();

  const act = async (work: () => Promise<unknown>) => {
    setBusy(true);
    setError("");
    try {
      await work();
      setAsking(null);
      result.reload();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  if (result.error)
    return (
      <LoadError
        title="The reports could not be loaded"
        message={result.error}
        onRetry={result.reload}
      />
    );
  if (!result.data) return <PageSkeleton />;
  if (!result.data.length)
    return (
      <Empty title="No reports to look at">
        <p>When a member reports a listing, it waits here for you.</p>
      </Empty>
    );

  return (
    <>
      {error && !asking && <Notice level="warn" alert title={error} />}
      <ul className={styles.list()} aria-label="Reported listings">
        {result.data.map((item) => {
          const { listing, reports, sellerSuspendedUntil } = item;
          return (
            <li key={listing.id} className={styles.item()}>
              <div className={styles.head()}>
                <Link
                  to={paths.listing(listing.id)}
                  className={linkStyles({ className: styles.title() })}
                >
                  {listing.title}
                </Link>
                {listing.status !== "active" && (
                  <Tag tone="off">
                    {listing.status === "sold" ? "Sold" : "Removed"}
                  </Tag>
                )}
                {sellerSuspendedUntil && <Tag tone="off">Seller suspended</Tag>}
              </div>
              <p className={styles.about()}>
                Listed by{" "}
                <Link
                  to={paths.seller(listing.seller.id)}
                  className={linkStyles()}
                >
                  {listing.seller.displayName}
                </Link>
              </p>
              <ul className={styles.reports()}>
                {reports.map((r) => (
                  <li key={r.id} className={styles.report()}>
                    <span className={styles.reason()}>
                      {reasonLabel(r.reason)}
                    </span>
                    {r.note && <p className={styles.said()}>{r.note}</p>}
                    <span className={styles.about()}>
                      {r.reporter.displayName} ·{" "}
                      <Age iso={r.createdAt} prefix="" />
                    </span>
                  </li>
                ))}
              </ul>
              <div className={styles.actions()}>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={busy}
                  onClick={() => {
                    setError("");
                    setAsking({ what: "takedown", about: item });
                  }}
                >
                  Take down
                </Button>
                <Button
                  variant="soft"
                  size="sm"
                  disabled={busy}
                  onClick={() => act(() => api.dismissReports(listing.id))}
                >
                  {listing.status === "active" ? "Leave it up" : "Close report"}
                </Button>
                <Button
                  variant="quiet"
                  size="sm"
                  disabled={busy}
                  onClick={() => {
                    if (sellerSuspendedUntil)
                      return void act(() =>
                        api.suspendSeller(listing.seller.id, null),
                      );
                    setError("");
                    setAsking({ what: "suspend", about: item });
                  }}
                >
                  {sellerSuspendedUntil ? "Lift suspension" : "Suspend seller"}
                </Button>
              </div>
            </li>
          );
        })}
      </ul>
      <TakedownDialog
        open={asking?.what === "takedown"}
        busy={busy}
        error={error}
        onClose={() => setAsking(null)}
        onConfirm={(reason) =>
          asking && act(() => api.takeDown(asking.about.listing.id, reason))
        }
      />
      <SuspendDialog
        open={asking?.what === "suspend"}
        name={asking?.about.listing.seller.displayName ?? ""}
        busy={busy}
        error={error}
        onClose={() => setAsking(null)}
        onConfirm={(days) =>
          asking &&
          act(() =>
            api.suspendSeller(
              asking.about.listing.seller.id,
              new Date(Date.now() + days * DAY).toISOString(),
            ),
          )
        }
      />
    </>
  );
}

interface AskProps<T> {
  open: boolean;
  busy: boolean;
  error: string;
  onClose: () => void;
  onConfirm: (value: T) => void;
}

function TakedownDialog({
  open,
  busy,
  error,
  onClose,
  onConfirm,
}: AskProps<string>) {
  const [reason, setReason] = useState("");
  const id = useId();
  useEffect(() => {
    if (open) setReason("");
  }, [open]);
  return (
    <Dialog
      open={open}
      title="Take this listing down"
      busy={busy}
      onClose={onClose}
      actions={
        <>
          <Button variant="outline" disabled={busy} onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="primary"
            disabled={busy || reason.trim().length < 4}
            onClick={() => onConfirm(reason.trim())}
          >
            {busy ? "Taking down…" : "Take down"}
          </Button>
        </>
      }
    >
      <p>
        It leaves the marketplace, its photos are deleted and the seller cannot
        relist it. This cannot be undone.
      </p>
      <Field
        label="Why?"
        hint="The seller sees this"
        htmlFor={id}
        error={error || undefined}
      >
        <TextInput
          id={id}
          value={reason}
          maxLength={LIMITS.takedownReasonMax}
          disabled={busy}
          onChange={(e) => setReason(e.target.value)}
        />
      </Field>
    </Dialog>
  );
}

function SuspendDialog({
  open,
  name,
  busy,
  error,
  onClose,
  onConfirm,
}: AskProps<number> & { name: string }) {
  const [days, setDays] = useState(SPANS[1].days);
  const id = useId();
  useEffect(() => {
    if (open) setDays(SPANS[1].days);
  }, [open]);
  return (
    <Dialog
      open={open}
      title={`Suspend ${name}`}
      busy={busy}
      onClose={onClose}
      actions={
        <>
          <Button variant="outline" disabled={busy} onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="primary"
            disabled={busy}
            onClick={() => onConfirm(days)}
          >
            {busy ? "Suspending…" : "Suspend"}
          </Button>
        </>
      }
    >
      <p>
        Their listings are hidden, and they cannot list, review or post in the
        community until it ends.
      </p>
      <Field label="For how long?" htmlFor={id} error={error || undefined}>
        <Select
          id={id}
          value={String(days)}
          disabled={busy}
          onChange={(e) => setDays(Number(e.target.value))}
        >
          {SPANS.map((s) => (
            <option key={s.days} value={s.days}>
              {s.label}
            </option>
          ))}
        </Select>
      </Field>
    </Dialog>
  );
}
