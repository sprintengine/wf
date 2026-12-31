/**
 * The account's side of the rider, for the pages that have no sign-in of
 * their own (the map, the spot pages, Our model, explained): the site's auth
 * provider with nothing in it but RiderSync, and the session said to the page
 * (account.ts) for a spot's comments. Loaded on its own, and only on a device
 * that has signed in before (riderSync.ts `signedInHint`) or when a reader
 * presses Sign in, so a reader who never signs in never downloads the
 * identity provider.
 */
import { useEffect } from "react";
import { publishAccount, useHoldsAccount } from "./account";
import { SiteAuthProvider, useSiteAuth } from "./auth";
import { RiderSync } from "./useRiderSync";

export default function AccountRider() {
  // A spot page opened over the map has one, and so may the map under it.
  if (!useHoldsAccount()) return null;
  return (
    <SiteAuthProvider home="/">
      <RiderSync />
      <Session />
    </SiteAuthProvider>
  );
}

function Session() {
  const auth = useSiteAuth();
  useEffect(() => {
    publishAccount(auth);
  }, [auth]);
  useEffect(() => () => publishAccount(null), []);
  return null;
}
