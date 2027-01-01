/**
 * Another rider's page, what they have published (/riders/<handle>), and the
 * leaderboards, which need a sign-in. They are the site's frame round one page
 * each, and the sign-in, which is loaded for whoever has one or asks for it.
 * A rider's own are parts of their account (src/AccountPages.tsx).
 */
import { Suspense, lazy } from "react";
import { CHART_HREF, riderFromPath } from "../../../force5/src/siteNav";
import { Button, Empty } from "../../../ui";
import { SpotFrame } from "../Frame";
import { LeaderboardsPage } from "./LeaderboardsPage";
import { RiderPage } from "./RiderPage";
import { useReader } from "./useSessions";

const AccountRider = lazy(() => import("../../../shared/web/AccountRider"));

export default function RidersApp() {
  const reader = useReader();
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
              handle
                ? "Sign in to see this rider"
                : "Sign in to see the leaderboards"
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
            {reader.none && "You can’t sign in right now."}
          </Empty>
        </main>
      ) : handle ? (
        <RiderPage reader={reader} handle={handle} />
      ) : (
        <LeaderboardsPage reader={reader} />
      )}
      {reader.asked && (
        <Suspense fallback={null}>
          <AccountRider />
        </Suspense>
      )}
    </SpotFrame>
  );
}
