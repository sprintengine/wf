/**
 * The community's header: the site's one top bar (ui/TopBar.tsx), with what
 * a member does from any page in it: start a thread, read the bell. Which section this is, the page's own heading says.
 */
import { LogIn, PlusCircle } from "lucide-react";
import { SiteMenu } from "../../force5/src/SiteMenu";
import { CHART_HREF, spotHref } from "../../force5/src/siteNav";
import { useSiteAuth } from "../../shared/web/auth";
import { Button, SpotSearch, TopBar } from "../../ui";
import { tv } from "../../ui/tv";
import { Bell } from "./components/Bell";
import { routed } from "./router";

export const headerStyles = tv({
  slots: {
    actions: "flex items-center gap-2 max-wide:gap-1",
    // On a phone the way to start a thread is the page's own, not the bar's.
    newThread: "max-rail:hidden",
    // The word beside the icon, where the row is wide enough to hold it.
    label: "hidden wide:inline",
  },
});

/** A spot picked in the bar's search opens that spot's own page. */
const openSpot = (spot: { id: string }) => location.assign(spotHref(spot.id));

export interface HeaderProps {
  /**
   * One filled action per view: New thread is it, except on a view that brings
   * a primary of its own, where it goes back to the outline.
   */
  accentNew: boolean;
  /**
   * Where New thread goes: `paths.newThread`, for the channel that is open.
   * Null where this member cannot start one, and the bar then offers none.
   */
  newThread: string | null;
  /** Unread notifications, from `useNotificationsCount`, and its `setCount`. */
  unread: number;
  onUnread: (count: number) => void;
  /** Where the reader is, for the bell: it opens nothing over its own page. */
  pathname: string;
}

export function Header({
  accentNew,
  newThread,
  unread,
  onUnread,
  pathname,
}: HeaderProps) {
  const auth = useSiteAuth();
  const styles = headerStyles();
  return (
    <TopBar
      search={<SpotSearch onPick={openSpot} />}
      view={{ to: "chart", href: CHART_HREF }}
      menu={<SiteMenu current="community" />}
      actions={
        <nav className={styles.actions()} aria-label="Community">
          {auth.signedIn ? (
            <>
              {newThread && (
                <Button
                  {...routed(newThread)}
                  variant={accentNew ? "primary" : "outline"}
                  className={styles.newThread()}
                >
                  <PlusCircle size={18} strokeWidth={1.75} aria-hidden="true" />
                  <span>New thread</span>
                </Button>
              )}
              <Bell unread={unread} onUnread={onUnread} pathname={pathname} />
            </>
          ) : (
            <Button
              variant="quiet"
              aria-label="Sign in"
              onClick={auth.signIn}
              disabled={auth.provider === "none" || !auth.loaded}
              title={
                auth.provider === "none"
                  ? "Signing in is not available on this version of the site"
                  : undefined
              }
            >
              <LogIn size={18} strokeWidth={1.75} aria-hidden="true" />
              <span className={styles.label()}>Sign in</span>
            </Button>
          )}
        </nav>
      }
    />
  );
}
