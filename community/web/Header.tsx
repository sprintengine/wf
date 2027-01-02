/**
 * The community's header: the site's one top bar (ui/TopBar.tsx), with what
 * a member does from any page in it: start a thread, read the bell. Which section this is, the page's own heading says.
 */
import { openPage } from "../../shared/web/openPage";
import { PlusCircle } from "lucide-react";
import { SiteMenu } from "../../force5/src/SiteMenu";
import { CHART_HREF, spotHref } from "../../force5/src/siteNav";
import { useSiteAuth } from "../../shared/web/auth";
import { Button, SpotSearch, TopBar } from "../../ui";
import { tv } from "../../ui/tv";
import { Bell } from "./components/Bell";
import { routed } from "./router";

export const headerStyles = tv({
  slots: {
    // On a phone the way to start a thread is the page's own, not the bar's.
    newThread: "max-rail:hidden",
    // As far apart as what is beside the site menu on every other page.
    menu: "flex items-center gap-2 max-wide:gap-1",
  },
});

/** A spot picked in the bar's search opens that spot's own page. */
const openSpot = (spot: { id: string }) => openPage(spotHref(spot.id));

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
      menu={
        <div className={styles.menu()}>
          {auth.signedIn && (
            <Bell unread={unread} onUnread={onUnread} pathname={pathname} />
          )}
          <SiteMenu current="community" />
        </div>
      }
      actions={
        auth.signedIn &&
        newThread && (
          <nav aria-label="Community">
            <Button
              {...routed(newThread)}
              variant={accentNew ? "primary" : "outline"}
              className={styles.newThread()}
            >
              <PlusCircle size={18} strokeWidth={1.75} aria-hidden="true" />
              <span>New thread</span>
            </Button>
          </nav>
        )
      }
    />
  );
}
