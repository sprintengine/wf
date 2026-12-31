/**
 * Who is signed in, beside the menu button on every page but the chart: their face, which
 * is the way to their account. Where nobody is, a plain figure in its place
 * opens the sign-in. The site menu brings it (force5/src/SiteMenu.tsx), and
 * with it the sign-in itself, on a device that has signed in before or once it
 * is asked for, on the pages that do not load it themselves.
 */
import { UserRound } from "lucide-react";
import { Suspense, lazy, useEffect, useState } from "react";
import { accountHref } from "../force5/src/siteNav";
import { useAccount } from "../shared/web/account";
import { useFace } from "../shared/web/face";
import { FEATURES } from "../shared/web/features";
import { canSignIn, signedInHint } from "../shared/web/signedIn";
import { Avatar } from "./Avatar";
import { Button } from "./Button";
import { RING, tv } from "./tv";

const AccountRider = lazy(() => import("../shared/web/AccountRider"));

export const accountFaceStyles = tv({
  slots: {
    base: [
      "inline-grid size-control-md shrink-0 place-items-center rounded-full pointer-coarse:size-touch",
      "transition-opacity duration-fast hover:opacity-85",
      RING,
    ],
    unnamed:
      "inline-grid size-control-sm place-items-center rounded-full bg-well text-ink",
  },
});

/** The way in, for a page: whether it is to load the sign-in, and a press of it. */
export function useSignIn() {
  const auth = useAccount();
  const [load, setLoad] = useState(
    () => signedInHint() || Boolean(import.meta.env.VITE_MARKET_DEV_USER),
  );
  const [pressed, setPressed] = useState(false);
  useEffect(() => {
    if (!pressed || !auth?.loaded) return;
    setPressed(false);
    if (!auth.signedIn) auth.signIn();
  }, [pressed, auth]);
  return {
    load,
    signIn: () => {
      setLoad(true);
      setPressed(true);
    },
  };
}

/** The face, or the way in where nobody is signed in. Alone in the site menu's head. */
export function AccountLink({ onSignIn }: { onSignIn: () => void }) {
  const face = useFace();
  const href = accountHref(FEATURES);
  const s = accountFaceStyles();
  if (!href) return null;
  if (!face)
    return canSignIn() ? (
      <Button icon aria-label="Sign in" title="Sign in" onClick={onSignIn}>
        <UserRound size={18} strokeWidth={1.75} aria-hidden="true" />
      </Button>
    ) : null;
  return (
    <a
      href={href}
      className={s.base()}
      aria-label={face.name ? `Your account, ${face.name}` : "Your account"}
      title="Your account"
      data-account-face
    >
      {face.name ? (
        <Avatar name={face.name} face={face.face} src={face.src} size="sm" />
      ) : (
        <span className={s.unnamed()}>
          <UserRound size={18} strokeWidth={1.75} aria-hidden="true" />
        </span>
      )}
    </a>
  );
}

export function AccountFace({
  load,
  signIn,
  beside,
}: ReturnType<typeof useSignIn> & { beside: boolean }) {
  return (
    <>
      {beside && <AccountLink onSignIn={signIn} />}
      {load && (
        <Suspense fallback={null}>
          <AccountRider />
        </Suspense>
      )}
    </>
  );
}
