/**
 * The arrow before a page's name that goes back to where the reader was: a
 * spot, the map, a list, as they left it. Where nothing of the site's is
 * behind the page (a shared link, a new tab) it is a link to `href` instead.
 */
import { ArrowLeft } from "lucide-react";
import type { MouseEvent } from "react";
import { Button } from "../../ui";

/**
 * Whether the page before this one is the site's: it opened over the map
 * (`overMap`, src/PagesOverMap.tsx) or from a page of the site's own
 * (`fromSite`, shared/web/openPage.ts), or the browser says the reader came
 * from this origin.
 */
export function cameFromSite(
  state: unknown,
  referrer: string,
  origin: string,
  entries: number,
): boolean {
  if (entries < 2) return false;
  const behind = state as { overMap?: unknown; fromSite?: unknown } | null;
  if (behind?.overMap || behind?.fromSite) return true;
  try {
    return new URL(referrer).origin === origin;
  } catch {
    return false;
  }
}

export function BackButton({
  href,
  to,
  className,
}: {
  /** Where it goes with nothing behind the page, and what that is called. */
  href: string;
  to: string;
  className?: string;
}) {
  const back = cameFromSite(
    window.history.state,
    document.referrer,
    window.location.origin,
    window.history.length,
  );
  return (
    <Button
      icon
      variant="quiet"
      href={href}
      className={className}
      aria-label={back ? "Back" : `Back to ${to}`}
      data-back
      onClick={(event: MouseEvent<HTMLAnchorElement>) => {
        if (
          !back ||
          event.button !== 0 ||
          event.metaKey ||
          event.ctrlKey ||
          event.shiftKey ||
          event.altKey
        )
          return;
        event.preventDefault();
        window.history.back();
      }}
    >
      <ArrowLeft size={20} strokeWidth={1.75} aria-hidden="true" />
    </Button>
  );
}
