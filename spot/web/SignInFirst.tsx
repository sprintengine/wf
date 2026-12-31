/**
 * Signed out, in a dialog on a spot's page: the way in, which comes back to
 * the page with the dialog open (`param`, in the address).
 */
import { useEffect, useState } from "react";
import type { SiteAuth } from "../../shared/web/auth";
import { Button } from "../../ui";

export interface AskSignIn {
  auth: SiteAuth | null;
  /** The page is loading the sign-in, or has. */
  asked: boolean;
  onSignIn: () => void;
}

export function SignInFirst({
  auth,
  asked,
  onSignIn,
  param,
  children,
}: AskSignIn & { param: string; children: string }) {
  const [pressed, setPressed] = useState(false);
  const none = auth?.provider === "none";
  useEffect(() => {
    if (!pressed || !auth?.loaded) return;
    setPressed(false);
    if (auth.signedIn) return;
    window.history.replaceState(window.history.state, "", `?${param}`);
    auth.signIn();
  }, [pressed, auth, param]);
  return (
    <div>
      <Button
        variant="primary"
        disabled={none || (asked && !auth?.loaded)}
        onClick={() => {
          setPressed(true);
          onSignIn();
        }}
      >
        {none ? "You can’t sign in right now" : children}
      </Button>
    </div>
  );
}
