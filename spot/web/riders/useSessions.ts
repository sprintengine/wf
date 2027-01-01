/** Who is reading, for the riders' pages: each of them needs a sign-in. */
import { useEffect, useMemo, useRef, useState } from "react";
import { useAccount } from "../../../shared/web/account";
import { signedInHint } from "../../../shared/web/riderSync";
import { sessionsApi, type SessionsApi } from "../../../shared/web/sessionsApi";
import { friendsApi, type FriendsApi } from "../../../shared/web/friendsApi";
import {
  notificationsApi,
  type NotificationsApi,
} from "../../../shared/web/notificationsApi";
import { said } from "../../../shared/web/http";

export interface Reader {
  api: SessionsApi;
  friends: FriendsApi;
  notifications: NotificationsApi;
  /** For an API that only one page reads. */
  getToken: () => Promise<string | null>;
  /** Null until it is known whether anybody is signed in. */
  signedIn: boolean | null;
  userId: string | null;
  /** The page has asked for the sign-in to be loaded. */
  asked: boolean;
  /** Nobody can sign in to this build. */
  none: boolean;
  signIn: () => void;
}

/**
 * `own`: what is open is the reader's own, so the sign-in is loaded to ask who
 * they are, whether or not this device remembers anybody signing in.
 */
export function useReader(own = false): Reader {
  const auth = useAccount();
  const [asked, setAsked] = useState(
    () => signedInHint() || Boolean(import.meta.env.VITE_MARKET_DEV_USER),
  );
  if (own && !asked) setAsked(true);
  const [pressed, setPressed] = useState(false);
  const session = useRef(auth);
  session.current = auth;
  const apis = useMemo(() => {
    const getToken = async () => (await session.current?.getToken()) ?? null;
    return {
      getToken,
      api: sessionsApi(getToken),
      friends: friendsApi(getToken),
      notifications: notificationsApi(getToken),
    };
  }, []);
  // The press waits for the sign-in to load, and then opens it.
  useEffect(() => {
    if (!pressed || !auth?.loaded) return;
    setPressed(false);
    if (!auth.signedIn) auth.signIn();
  }, [pressed, auth]);
  return {
    ...apis,
    signedIn: auth?.loaded ? auth.signedIn : asked ? null : false,
    userId: auth?.userId ?? null,
    asked,
    none: auth?.provider === "none",
    signIn: () => {
      setAsked(true);
      setPressed(true);
    },
  };
}

export type Loaded<T> =
  | { state: "loading" }
  | { state: "failed"; status: number; message: string }
  | { state: "ready"; value: T };

/** What `read` answers, read again when it changes. Null waits. */
export function useLoaded<T>(read: (() => Promise<T>) | null) {
  const [loaded, setLoaded] = useState<Loaded<T>>({ state: "loading" });
  const [turn, setTurn] = useState(0);
  useEffect(() => {
    if (!read) return;
    let left = false;
    setLoaded((was) => (was.state === "failed" ? { state: "loading" } : was));
    read().then(
      (value) => !left && setLoaded({ state: "ready", value }),
      (reason: unknown) =>
        !left &&
        setLoaded({
          state: "failed",
          status: (reason as { status?: number }).status ?? 0,
          message: said(reason),
        }),
    );
    return () => {
      left = true;
    };
  }, [read, turn]);
  return {
    loaded,
    again: () => setTurn((n) => n + 1),
    set: (value: T) => setLoaded({ state: "ready", value }),
  };
}
