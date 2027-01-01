/**
 * The riders' pages, all of which need a sign-in: a rider's own sessions
 * (/dashboard), what another has published (/riders/<handle>), their friends
 * (/friends) and the leaderboards. They are the site's frame round one page each, and the
 * sign-in, which is loaded for whoever has one or asks for it.
 */
import { Suspense, lazy, useCallback } from "react";
import {
  CHART_HREF,
  DASHBOARD_HREF,
  friendFromSearch,
  isFriendsPath,
  isLeaderboardsPath,
  riderFromPath,
} from "../../../force5/src/siteNav";
import { Button, Empty } from "../../../ui";
import { SpotFrame } from "../Frame";
import { FriendsPage } from "./FriendsPage";
import { LeaderboardsPage } from "./LeaderboardsPage";
import { RiderPage } from "./RiderPage";
import { useLoaded, useReader } from "./useSessions";

const AccountRider = lazy(() => import("../../../shared/web/AccountRider"));

export default function RidersApp() {
  const reader = useReader();
  const boards = isLeaderboardsPath(window.location.pathname);
  const friends = isFriendsPath(window.location.pathname);
  const code = friends ? friendFromSearch(window.location.search) : null;
  const handle = riderFromPath(window.location.pathname);
  const out = reader.signedIn === false;
  // Whose link was opened, for somebody who has yet to sign in.
  const invite = useCallback(
    () => reader.friends.invite(code!),
    [reader.friends, code],
  );
  const { loaded: from } = useLoaded(out && code ? invite : null);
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
                : friends
                  ? from.state === "ready"
                    ? `Sign in to add ${from.value.name}`
                    : "Sign in to add friends"
                  : handle
                    ? "Sign in to see this rider"
                    : "Every activity in one place"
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
      ) : friends ? (
        <FriendsPage reader={reader} code={code} />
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
