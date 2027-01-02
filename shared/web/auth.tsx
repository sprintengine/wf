/**
 * One small interface over "who is signed in", so the pages never import
 * Clerk directly. Three providers stand behind it:
 *
 * - Clerk, when VITE_CLERK_PUBLISHABLE_KEY is set (production).
 * - A fixed dev identity, when VITE_MARKET_DEV_USER is set and the API runs
 *   with MARKET_AUTH_MODE=dev. No Clerk account needed to develop. A build
 *   made with VITE_MARKET_DEV_SWITCH reads the name from the browser instead
 *   (`devUserNow`), which is how the e2e suite is several people on one build.
 * - Nobody, when neither is set: the section is read-only and says so.
 *
 * Every section of the site (the marketplace, the community) mounts the one
 * provider and reads the one hook, so a session means the same thing in each.
 */
import { ClerkProvider, useAuth, useClerk, useUser } from "@clerk/clerk-react";
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  type ReactNode,
} from "react";
import { publishAccount, useHoldsAccount } from "./account";
import { forgetFace } from "./face";
import { forgetRemembered } from "./remembered";
import {
  setSignedInHint,
  setSigningIn,
  signInElsewhere,
  takeSignInRequest,
} from "./signedIn";

export interface SiteAuth {
  provider: "clerk" | "dev" | "none";
  /** False until the provider knows whether there is a session. */
  loaded: boolean;
  signedIn: boolean;
  userId: string | null;
  /**
   * The nickname they chose with the identity provider, and their address for
   * prefilling a new profile. Never the real name a sign-in brought with it.
   */
  identity: { name: string | null; email: string | null };
  getToken(): Promise<string | null>;
  /** Opens the sign-in, which comes back to the address the page is at, `#` and all. */
  signIn(): void;
  /** Opens the account's email, password and linked accounts, where the provider keeps them. */
  manage: (() => void) | null;
  signOut(): Promise<void>;
}

const none: SiteAuth = {
  provider: "none",
  loaded: true,
  signedIn: false,
  userId: null,
  identity: { name: null, email: null },
  getToken: async () => null,
  signIn: () => {},
  manage: null,
  signOut: async () => {},
};

/** Nobody here, with a sign-in that is at wingfoil.ie (signedIn.ts). */
const elsewhere: SiteAuth = {
  ...none,
  provider: "clerk",
  signIn: () => window.location.assign(signInElsewhere()!),
};

const Ctx = createContext<SiteAuth | null>(null);

export const useSiteAuth = () => useContext(Ctx) ?? none;

/** Whether the caller stands under a SiteAuthProvider, which is then the page's one. */
export const useInSiteAuth = () => useContext(Ctx) !== null;

const publishableKey = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY as
  string | undefined;
const devUser = import.meta.env.VITE_MARKET_DEV_USER as string | undefined;
const devSwitch = Boolean(import.meta.env.VITE_MARKET_DEV_SWITCH);

/** Where a build made with VITE_MARKET_DEV_SWITCH keeps who is signed in. */
export const DEV_USER_KEY = "wingfoil:dev-user";

/**
 * The dev identity is one name a build, and a browser test needs several
 * people, and nobody, on the one build. So a build that asked for it reads the
 * name from localStorage on each load: a name the API's dev mode would take, or
 * nothing there for the build's own. It is a dev identity either way: the API
 * refuses `dev:` tokens in production, and a Clerk build never gets here.
 */
function devUserNow(): string | undefined {
  if (!devSwitch) return devUser;
  try {
    const kept = localStorage.getItem(DEV_USER_KEY);
    return kept && /^[A-Za-z0-9_-]{1,64}$/.test(kept) ? kept : devUser;
  } catch {
    return devUser;
  }
}

interface ProviderProps {
  /** The section's own root (`/market`), where a sign-out lands. */
  home: string;
  children: ReactNode;
}

/**
 * The sign-in of a section that has one of its own. The provider may stand once
 * in a page, and the map the section was opened over may hold it
 * (AccountRider): it is drawn from the moment that one has let go.
 */
export function SiteAuthProvider(props: ProviderProps) {
  return useHoldsAccount(true) ? <HeldAuthProvider {...props} /> : null;
}

/** The provider itself, for a caller that holds the page's one already. */
export function HeldAuthProvider({ home, children }: ProviderProps) {
  if (publishableKey && globalThis.window && signInElsewhere())
    return <Session value={elsewhere}>{children}</Session>;
  if (publishableKey) {
    return (
      <ClerkProvider
        publishableKey={publishableKey}
        afterSignOutUrl={home}
        signInFallbackRedirectUrl={home}
        signUpFallbackRedirectUrl={home}
      >
        <ClerkBridge home={home}>{children}</ClerkBridge>
      </ClerkProvider>
    );
  }
  return <DevOrNobody>{children}</DevOrNobody>;
}

let devProviders = 0;

function DevOrNobody({ children }: { children: ReactNode }) {
  // Clerk's provider throws where a page mounts two. So does this one, in a
  // build with dev identities, so that the e2e suite sees the page fail too.
  useEffect(() => {
    if (!devUser && !devSwitch) return;
    if (devProviders) throw new Error("Two SiteAuthProviders in one page.");
    devProviders++;
    return () => void devProviders--;
  }, []);
  // Once for the page: a new identity on every render would be a new session.
  const value = useMemo(() => {
    const name = devUserNow();
    return name ? devAuth(name) : none;
  }, []);
  return <Session value={value}>{children}</Session>;
}

/** The session, to what is under the provider and to the rest of the page (account.ts). */
function Session({
  value,
  children,
}: {
  value: SiteAuth;
  children: ReactNode;
}) {
  useEffect(() => publishAccount(value), [value]);
  useEffect(() => () => publishAccount(null), []);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

function devAuth(name: string): SiteAuth {
  return {
    provider: "dev",
    loaded: true,
    signedIn: true,
    userId: `dev_${name}`,
    identity: { name, email: `${name}@example.com` },
    getToken: async () => `dev:${name}`,
    signIn: () => {},
    manage: null,
    signOut: async () => {},
  };
}

function ClerkBridge({
  home,
  children,
}: {
  home: string;
  children: ReactNode;
}) {
  const { isLoaded, isSignedIn, userId, getToken, signOut } = useAuth();
  const { user } = useUser();
  const clerk = useClerk();
  const value = useMemo<SiteAuth>(
    () => ({
      provider: "clerk",
      loaded: isLoaded,
      signedIn: Boolean(isSignedIn),
      userId: userId ?? null,
      identity: {
        name: user?.username ?? null,
        email: user?.primaryEmailAddress?.emailAddress ?? null,
      },
      getToken: () => getToken(),
      signIn: () => {
        // A first sign-in, and one with Google, ends as a sign-up, whose way
        // back is an address of its own: left out, it is the site's root.
        const back = location.pathname + location.search + location.hash;
        setSigningIn();
        clerk.openSignIn({
          fallbackRedirectUrl: back,
          signUpFallbackRedirectUrl: back,
        });
      },
      manage: () => clerk.openUserProfile(),
      signOut: () => {
        // Forgotten first: the provider leaves the page as it signs out.
        setSignedInHint(false);
        forgetFace();
        forgetRemembered();
        return signOut({ redirectUrl: home });
      },
    }),
    [isLoaded, isSignedIn, userId, user, getToken, clerk, signOut, home],
  );
  useEffect(() => {
    // Sent here from the site's other address to sign in.
    if (isLoaded && takeSignInRequest() && !isSignedIn) value.signIn();
  }, [isLoaded, isSignedIn, value]);
  return <Session value={value}>{children}</Session>;
}
