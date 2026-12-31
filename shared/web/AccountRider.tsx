/**
 * The account's side of the rider, for the pages that have no sign-in of
 * their own (the map, the spot pages, Our model, explained): the site's auth
 * provider with nothing in it but RiderSync. It says the session to the page
 * (account.ts). Loaded on its own, and only on a device that has signed in
 * before (riderSync.ts `signedInHint`) or when a reader presses Sign in, so a
 * reader who never signs in never downloads the identity provider.
 */
import { useHoldsAccount } from "./account";
import { SiteAuthProvider } from "./auth";
import { RiderSync } from "./useRiderSync";

export default function AccountRider() {
  // A spot page opened over the map has one, and so may the map under it.
  if (!useHoldsAccount()) return null;
  return (
    <SiteAuthProvider home="/">
      <RiderSync />
    </SiteAuthProvider>
  );
}
