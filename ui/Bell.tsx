/**
 * The bell, beside the account of whoever is signed in, with how many
 * notifications are new. On a phone it is the way to their page
 * (/notifications); where there is room a press opens the newest few under it.
 */
import { Bell as BellIcon } from "lucide-react";
import { Suspense, lazy, useEffect, useRef, useState } from "react";
import {
  NOTIFICATIONS_HREF,
  hasNotifications,
  isNotificationsPath,
} from "../force5/src/siteNav";
import { useFace } from "../shared/web/face";
import { FEATURES } from "../shared/web/features";
import { useUnread } from "../shared/web/unread";
import { Button } from "./Button";
import { Count } from "./Count";
import { NO_RING, tv } from "./tv";

const Latest = lazy(() => import("../spot/web/notifications/Latest"));

const styles = tv({
  slots: {
    base: "relative inline-flex",
    // Hung off the button's shoulder, clear of the bell.
    count: "pointer-events-none absolute -top-1 -right-1",
    panel: [
      "absolute top-full right-0 z-popover mt-2 grid w-100 gap-1 rounded-surface bg-ground p-3 font-body text-ink shadow-float dark:ring-1 dark:ring-line",
      NO_RING,
    ],
  },
});

/** Where there is room for the list under the bell: the theme's rail breakpoint. */
const WIDE = "(min-width: 56.25rem)";

export function Bell({ className }: { className?: string }) {
  // Whoever is signed in is known before the sign-in has loaded (face.ts).
  return useFace() && hasNotifications(FEATURES) ? (
    <SignedInBell className={className} />
  ) : null;
}

function SignedInBell({ className }: { className?: string }) {
  const s = styles();
  const { api, unread } = useUnread();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const bell = useRef<HTMLAnchorElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    panel.current?.focus();
    const onPress = (event: PointerEvent) => {
      if (!box.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      // The bell's, and not the map's or the page's over it.
      event.stopPropagation();
      setOpen(false);
      bell.current?.focus();
    };
    const wide = window.matchMedia(WIDE);
    const onWidth = () => setOpen(false);
    document.addEventListener("pointerdown", onPress, true);
    window.addEventListener("keydown", onKey, true);
    wide.addEventListener("change", onWidth);
    return () => {
      document.removeEventListener("pointerdown", onPress, true);
      window.removeEventListener("keydown", onKey, true);
      wide.removeEventListener("change", onWidth);
    };
  }, [open]);

  return (
    <div className={s.base({ className })} ref={box}>
      <Button
        ref={bell}
        href={NOTIFICATIONS_HREF}
        icon
        aria-label={unread ? `Notifications, ${unread} new` : "Notifications"}
        title="Notifications"
        aria-expanded={open || undefined}
        data-bell
        onClick={(event) => {
          if (
            event.button !== 0 ||
            event.metaKey ||
            event.ctrlKey ||
            event.shiftKey ||
            event.altKey ||
            !api ||
            isNotificationsPath(window.location.pathname) ||
            !window.matchMedia(WIDE).matches
          )
            return;
          event.preventDefault();
          setOpen(!open);
        }}
      >
        <BellIcon size={18} strokeWidth={1.75} aria-hidden="true" />
      </Button>
      <Count value={unread} className={s.count()} />
      {open && api && (
        <div
          ref={panel}
          role="dialog"
          aria-label="Notifications"
          tabIndex={-1}
          className={s.panel()}
          // A link in it was followed, even to the page already open.
          onClick={(event) => {
            if ((event.target as Element).closest("a")) setOpen(false);
          }}
        >
          <Suspense fallback={null}>
            <Latest api={api} />
          </Suspense>
        </div>
      )}
    </div>
  );
}
