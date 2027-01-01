/**
 * Sharing a page of the site: the picture a chat will show of its link
 * (share/api/share.ts), and the link, to copy or to hand to the device's own
 * share sheet where it has one.
 */
import { Share } from "lucide-react";
import { useEffect, useState } from "react";
import { Button, type ButtonProps } from "../../ui/Button";
import { Dialog } from "../../ui/Dialog";
import { Segmented } from "../../ui/Segmented";
import { tv } from "../../ui/tv";

const styles = tv({
  slots: {
    // Its size is given, so that nothing moves as it arrives.
    picture:
      "block h-auto max-h-80 w-full object-cover rounded-surface bg-sunken dark:ring-1 dark:ring-line",
    address: "m-0 text-prose break-all text-ink-2",
    error: "m-0 text-body text-warn",
  },
});

/** One thing that can be shared. */
export interface Shareable {
  /** Among several, what this one is called: "Thu 31 Dec". */
  label?: string;
  /** What goes before the link: "Brandon Bay, Thu 31 Dec". */
  title: string;
  /** Its page, on this site. */
  href: string;
  /** Its picture. Left out, the address itself is shown. */
  picture?: string;
}

/** share/shared/pictures.ts, which would bring its letters with it. */
const PICTURE = { width: 1200, height: 630 };
const COPIED_MS = 2500;

/** Copies `url`, and says so for a moment. */
export function CopyLink({
  url,
  variant,
  onFailed,
}: {
  url: string;
  onFailed: (failed: boolean) => void;
} & Pick<ButtonProps, "variant">) {
  const [copied, setCopied] = useState(false);
  useEffect(() => setCopied(false), [url]);
  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), COPIED_MS);
    return () => window.clearTimeout(timer);
  }, [copied]);
  const copy = () =>
    void navigator.clipboard.writeText(url).then(
      () => {
        onFailed(false);
        setCopied(true);
      },
      () => onFailed(true),
    );
  return (
    <Button variant={variant} onClick={copy}>
      <span aria-live="polite">{copied ? "Link copied" : "Copy link"}</span>
    </Button>
  );
}

export function ShareDialog({
  open,
  title,
  things,
  onClose,
}: {
  open: boolean;
  title: string;
  /** What can be shared from here: one, or a choice of a few, opening on the first. */
  things: readonly Shareable[];
  onClose: () => void;
}) {
  const s = styles();
  const [at, setAt] = useState(0);
  const [failed, setFailed] = useState(false);
  const [missing, setMissing] = useState<string | null>(null);
  useEffect(() => {
    if (!open) return;
    setAt(0);
    setFailed(false);
  }, [open]);

  const thing = things[at] ?? things[0];
  const url = new URL(thing.href, window.location.origin).href;
  const sheet = typeof navigator.share === "function";
  const share = () =>
    void navigator
      .share({ title: thing.title, text: thing.title, url })
      .then(onClose, (reason: unknown) => {
        // Closing the sheet is an answer, not a failure.
        if (!(reason instanceof DOMException && reason.name === "AbortError"))
          setFailed(true);
      });

  return (
    <Dialog
      open={open}
      title={title}
      onClose={onClose}
      actions={
        <>
          <CopyLink
            url={url}
            variant={sheet ? "outline" : "primary"}
            onFailed={setFailed}
          />
          {sheet && (
            <Button variant="primary" onClick={share}>
              Share
            </Button>
          )}
        </>
      }
    >
      {things.length > 1 && (
        <Segmented
          full
          aria-label="What to share"
          options={things.map((one, i) => ({
            value: String(i),
            label: one.label ?? one.title,
          }))}
          value={String(at)}
          onChange={(value) => setAt(Number(value))}
        />
      )}
      {!thing.picture && <p className={s.address()}>{url}</p>}
      {open && thing.picture && missing !== thing.picture && (
        <img
          key={thing.picture}
          className={s.picture()}
          src={thing.picture}
          width={PICTURE.width}
          height={PICTURE.height}
          alt={`The picture sent with the link to ${thing.title}`}
          onError={() => setMissing(thing.picture ?? null)}
          data-share-picture
        />
      )}
      {failed && (
        <p className={s.error()} role="alert">
          That did not work. Copy the address from your browser instead.
        </p>
      )}
    </Dialog>
  );
}

/** The button that opens it: "Share" in words where it stands among others. */
export function ShareButton({
  what,
  heading,
  size,
  variant,
  things,
  worded = false,
}: {
  /** What it shares, for a screen reader: "Brandon Bay". */
  what: string;
  heading: string;
  worded?: boolean;
} & Pick<ButtonProps, "size" | "variant"> &
  Pick<Parameters<typeof ShareDialog>[0], "things">) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        // Named either way, which is all that `icon` asks.
        icon={!worded as true}
        size={size}
        variant={variant}
        aria-haspopup="dialog"
        aria-label={`Share ${what}`}
        title="Share"
        onClick={() => setOpen(true)}
        data-share
      >
        <Share
          size={size === "sm" ? 15 : 16}
          strokeWidth={1.75}
          aria-hidden="true"
        />
        {worded && "Share"}
      </Button>
      <ShareDialog
        open={open}
        title={heading}
        things={things}
        onClose={() => setOpen(false)}
      />
    </>
  );
}
