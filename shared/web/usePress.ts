/**
 * What a reader presses on a page anyone can read, where the press needs a
 * sign-in: it waits for the sign-in to load and to be done, and then runs.
 */
import { useEffect, useRef, useState } from "react";
import { useAccount } from "./account";
import { signedInHint } from "./riderSync";

export function usePress() {
  const auth = useAccount();
  const session = useRef(auth);
  session.current = auth;
  const [asked, setAsked] = useState(
    () => signedInHint() || Boolean(import.meta.env.VITE_MARKET_DEV_USER),
  );
  const [want, setWant] = useState<{ run: () => void } | null>(null);
  const sentTo = useRef<object | null>(null);
  useEffect(() => {
    if (!want || !auth?.loaded) return;
    // With no sign-in to be had, the API's own answer says so.
    if (auth.signedIn || auth.provider === "none") {
      setWant(null);
      want.run();
    } else if (sentTo.current !== want) {
      // Once a press: closing the sign-in is an answer too.
      sentTo.current = want;
      auth.signIn();
    }
  }, [want, auth]);
  return {
    /** Who is reading, or null. */
    reader: auth?.signedIn ? auth.userId : null,
    /** Whether the page is to load the sign-in (shared/web/AccountRider.tsx). */
    asked,
    /** The session itself, and a way to load it with nothing pressed yet: what the comments take. */
    auth,
    loadAccount: () => setAsked(true),
    getToken: async () => (await session.current?.getToken()) ?? null,
    press: (run: () => void) => {
      setAsked(true);
      setWant({ run });
    },
  };
}
