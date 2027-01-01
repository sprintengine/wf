/**
 * The spot bundle's frame (a spot's page, the spot index, How the stars
 * work): the site's one top bar (ui/TopBar.tsx) the full width of the window,
 * over a page that uses the whole width too: a spot report has a lot to show,
 * and the wider the window the more of the week it shows.
 *
 * The bar's search goes to the spot picked, here in this bundle; its Chart
 * button opens the full chart (on this spot, from a spot's page).
 */
import type { ReactNode } from "react";
import { SiteMenu } from "../../force5/src/SiteMenu";
import {
  FINDER_HREF,
  isAccountPath,
  isAddWebcamPath,
  isFriendsPath,
  isLeaderboardsPath,
  isLostFoundPath,
  isPointsPath,
  isRidersPath,
  isSettingsPath,
  isStarsPath,
  isTrackPath,
  spotHref,
} from "../../force5/src/siteNav";
import { openPage } from "../../shared/web/openPage";
import { SpotSearch, TopBar } from "../../ui";
import { tv } from "../../ui/tv";

const styles = tv({
  slots: {
    root: "flex min-h-dvh flex-col bg-ground font-body text-prose text-ink antialiased",
    // The same edge as the bar's, so the wordmark and the page line up.
    page: "flex w-full flex-1 flex-col",
    // On a spot's report the bar stays at the top of the screen, and the
    // report's day cards pin under it.
    pinned: "sticky top-0",
  },
  variants: {
    // A page that is one window tall, for a chart that takes what is left.
    fill: { true: { root: "h-dvh", page: "min-h-0" } },
    // A page that opens on a picture from edge to edge (Empty, wide).
    bleed: { false: { page: "px-safe-4 wide:px-safe-6" } },
  },
});

export function SpotFrame({
  back,
  pinned = false,
  fill = false,
  bleed = false,
  children,
}: {
  /**
   * Where the bar's Chart button goes: the full chart, on this spot. Left
   * out on what is pressed on the map: the button is the way back to it.
   */
  back?: string;
  /** Whether the bar stays at the top of the screen: a spot's report. */
  pinned?: boolean;
  /** Whether the page is one window tall and does not scroll: a chart. */
  fill?: boolean;
  /** Whether what is on it runs to the screen's edges: a missing page. */
  bleed?: boolean;
  children: ReactNode;
}) {
  const s = styles({ fill, bleed });
  return (
    <div className={s.root()}>
      <TopBar
        className={pinned ? s.pinned() : undefined}
        search={<SpotSearch onPick={(spot) => openPage(spotHref(spot.id))} />}
        view={
          back ? { to: "chart", href: back } : { to: "map", href: FINDER_HREF }
        }
        menu={
          <SiteMenu
            current={
              isStarsPath(window.location.pathname)
                ? "stars"
                : isLostFoundPath(window.location.pathname)
                  ? "lost-found"
                  : isLeaderboardsPath(window.location.pathname)
                    ? "leaderboards"
                    : isFriendsPath(window.location.pathname)
                      ? "friends"
                      : isRidersPath(window.location.pathname) ||
                          isTrackPath(window.location.pathname)
                        ? "sessions"
                        : isAccountPath(window.location.pathname)
                          ? "account"
                          : isPointsPath(window.location.pathname)
                            ? "contributions"
                            : isAddWebcamPath(window.location.pathname)
                              ? "add-webcam"
                              : isSettingsPath(window.location.pathname)
                                ? "settings"
                                : null
            }
          />
        }
      />
      <div className={s.page()}>{children}</div>
    </div>
  );
}
