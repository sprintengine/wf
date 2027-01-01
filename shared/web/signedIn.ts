/** What a page knows of a sign-in before it has loaded one, kept on the device. */
import { BRAND, brandOfHost, HOME_BRAND } from "../../site/shared/brand";
import { dropMentions } from "./mentionList";

/**
 * Whether a page is to load the sign-in: the device has signed in before, or
 * this tab has opened the sign-in and it has not been heard from since. A page
 * that never does either never pays for it.
 *
 * The second is what a sign-in comes back to. The identity provider leaves
 * the page as it finishes, before the page can say that it did, and a sign-in
 * with Google is still to be finished by the page it comes back to.
 *
 * Never in the landing page's frames (src/main.tsx), which are pictures.
 */
export const SIGNED_IN_KEY = "wingfoil:signed-in";
const SIGNING_IN_KEY = "wingfoil:signing-in";

/** Whether this build has anything to sign in with (auth.tsx). */
export const canSignIn = () =>
  Boolean(
    import.meta.env.VITE_CLERK_PUBLISHABLE_KEY ||
    import.meta.env.VITE_MARKET_DEV_USER ||
    import.meta.env.VITE_MARKET_DEV_SWITCH,
  );

export function signedInHint(): boolean {
  try {
    if (globalThis.window && window.self !== window.top) return false;
    return (
      globalThis.localStorage?.getItem(SIGNED_IN_KEY) === "1" ||
      globalThis.sessionStorage?.getItem(SIGNING_IN_KEY) === "1"
    );
  } catch {
    return false;
  }
}

/** On the address of a page whose reader came to sign in. */
const SIGN_IN_QUERY = "signin";

/**
 * Where a reader signs in from this page, when that is not here. The identity
 * provider answers wingfoil.ie alone, so on the site's other address Sign in
 * leads to the same page there, which opens the sign-in.
 */
export function signInElsewhere(at: Location = window.location) {
  if (BRAND.id === HOME_BRAND.id || !brandOfHost(at.hostname)) return null;
  const there = new URL(at.pathname + at.search + at.hash, HOME_BRAND.origin);
  there.searchParams.set(SIGN_IN_QUERY, "1");
  return there.href;
}

let cameToSignIn = false;

/**
 * Whether the reader was sent here to sign in, once. Read off the address as
 * the page starts (src/main.tsx), before anything else rewrites it.
 */
export function takeSignInRequest(): boolean {
  const asked = cameToSignIn;
  cameToSignIn = false;
  return asked;
}

export function readSignInRequest(): void {
  const here = new URL(window.location.href);
  if (!here.searchParams.has(SIGN_IN_QUERY)) return;
  here.searchParams.delete(SIGN_IN_QUERY);
  window.history.replaceState(
    window.history.state,
    "",
    here.pathname + here.search + here.hash,
  );
  if (!canSignIn()) return;
  cameToSignIn = true;
  setSigningIn();
}

/** The reader has opened the sign-in, and may come back on another page. */
export function setSigningIn(): void {
  try {
    globalThis.sessionStorage?.setItem(SIGNING_IN_KEY, "1");
  } catch {
    // Storage blocked: the page they come back to loads it when asked.
  }
}

export function setSignedInHint(on: boolean): void {
  try {
    if (on) {
      globalThis.localStorage?.setItem(SIGNED_IN_KEY, "1");
      globalThis.sessionStorage?.removeItem(SIGNING_IN_KEY);
    } else {
      globalThis.localStorage?.removeItem(SIGNED_IN_KEY);
      dropMentions();
    }
  } catch {
    // Storage blocked: the map simply does not sync.
  }
}
