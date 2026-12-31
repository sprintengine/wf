import type { Page } from "@playwright/test";

/**
 * What the identity provider's own server sends a page: its script, which the
 * real `@clerk/clerk-react` in the build starts and reads the session from.
 * Stood in for here with somebody signed in, or nobody, so that these tests
 * need no account and no key. Everything on our side of it is what the live
 * site runs.
 */
const NAME = "every-page";

function script(signedIn: boolean): string {
  return `(() => {
    const user = ${signedIn} ? {
      id: "dev_${NAME}", username: "${NAME}",
      primaryEmailAddress: { emailAddress: "${NAME}@example.com" },
    } : null;
    const session = user && {
      id: "sess_${NAME}", status: "active", user, lastActiveToken: { jwt: { claims: { sub: "dev_${NAME}", sid: "sess_${NAME}", __raw: "session" } } },
      getToken: async () => "dev:${NAME}",
    };
    const now = { client: { sessions: session ? [session] : [] }, session, user, organization: null };
    window.Clerk = {
      ...now, version: "5", loaded: false, status: "loading", isSignedIn: !!user,
      load: async function () { this.loaded = true; this.status = "ready"; window.__clerkLoaded = true; },
      on() {}, off() {},
      addListener(listener) { listener(now); return () => {}; },
      __unstable__updateProps: async () => {},
      openSignIn() {}, openUserProfile() {}, signOut: async () => {},
    };
  })();`;
}

/** Answer for the provider, on a device that has signed in before or never has. */
export async function visitor(page: Page, signedIn: boolean) {
  // Put there before the page's own scripts, rather than answered for as a
  // request: Playwright turns the browser's cache off where it answers any, and
  // what arrives from the cache arrives in another order (every-page.spec.ts).
  await page.addInitScript(script(signedIn));
  await page.addInitScript((known) => {
    localStorage.setItem("wingfoil.visited.v1", "1");
    if (known) localStorage.setItem("wingfoil:signed-in", "1");
  }, signedIn);
}

/** Whether the page has loaded the sign-in and read the session from it. */
export const sessionRead = (page: Page) =>
  page.waitForFunction(
    () => (window as { __clerkLoaded?: boolean }).__clerkLoaded === true,
  );
