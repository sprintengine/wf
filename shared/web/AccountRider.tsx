/**
 * The account's side of the rider, for the pages that have no sign-in of
 * their own (the map, the spot pages, Our model, explained): the site's auth
 * provider with nothing in it but RiderSync. It says the session to the page
 * (account.ts). Loaded on its own, and only on a device that has signed in
 * before (riderSync.ts `signedInHint`) or when a reader presses Sign in, so a
 * reader who never signs in never downloads the identity provider.
 */
import { useHoldsAccount } from "./account";
import { SiteAuthProvider, useInSiteAuth } from "./auth";
import { RiderSync } from "./useRiderSync";

export default function AccountRider() {
  // The top bar brings one to every page, those with a sign-in of their own
  // too. Which of the two registers first there is down to when this bundle
  // arrives (a child's effects run before its parent's), so it is not asked.
  return useInSiteAuth() ? null : <Rider />;
}

function Rider() {
  // A spot page opened over the map has one, and so may the map under it.
  if (!useHoldsAccount()) return null;
  return (
    <SiteAuthProvider home="/">
      <RiderSync />
    </SiteAuthProvider>
  );
}
