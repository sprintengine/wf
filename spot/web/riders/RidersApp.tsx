/**
 * The riders' pages, all of which need a sign-in: a rider's own sessions
 * (/dashboard), what another has published (/riders/<handle>), and the
 * leaderboards. They are the site's frame round one page each, and the
 * sign-in, which is loaded for whoever has one or asks for it.
 */
import { Suspense, lazy } from "react";
import {
  CHART_HREF,
  DASHBOARD_HREF,
  isLeaderboardsPath,
  riderFromPath,
} from "../../../force5/src/siteNav";
import { Button, Empty } from "../../../ui";
import { SpotFrame } from "../Frame";
import { LeaderboardsPage } from "./LeaderboardsPage";
import { RiderPage } from "./RiderPage";
import { useReader } from "./useSessions";

const AccountRider = lazy(() => import("../../../shared/web/AccountRider"));

export default function RidersApp() {
  const reader = useReader();
  const boards = isLeaderboardsPath(window.location.pathname);
  const handle = riderFromPath(window.location.pathname);
  const out = reader.signedIn === false;
  return (
    <SpotFrame back={CHART_HREF} bleed={out}>
      {out ? (
        <main>
          <Empty
            as="h1"
            wide
            title={
              boards
                ? "Sign in to see the leaderboards"
                : handle
                  ? "Sign in to see this rider"
                  : "Every session you ride, in one place"
            }
            actions={
              <Button
                variant="primary"
                disabled={reader.none}
                onClick={reader.signIn}
              >
                Sign in
              </Button>
            }
          >
            {reader.none
              ? "You can’t sign in right now."
              : boards || handle
                ? "Top speeds, distances and jibes, from riders’ own watches."
                : "See your top speed, your distance and your jibes, from the watch you ride with."}
          </Empty>
        </main>
      ) : boards ? (
        <LeaderboardsPage reader={reader} />
      ) : (
        <RiderPage
          key={handle ?? DASHBOARD_HREF}
          reader={reader}
          handle={handle}
        />
      )}
      {reader.asked && (
        <Suspense fallback={null}>
          <AccountRider />
        </Suspense>
      )}
    </SpotFrame>
  );
}
