/**
 * Who is signed in, beside the menu button on every page: their face, which
 * is the way to their account. Nothing where nobody is. The site menu brings
 * it (force5/src/SiteMenu.tsx), and with it the sign-in, on a device that has
 * signed in before, for the pages that do not load it themselves.
 */
import { UserRound } from "lucide-react";
import { Suspense, lazy, useState } from "react";
import { accountHref } from "../force5/src/siteNav";
import { useFace } from "../shared/web/face";
import { FEATURES } from "../shared/web/features";
import { signedInHint } from "../shared/web/signedIn";
import { Avatar } from "./Avatar";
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

/** The face alone, for the site menu's head. */
export function AccountLink() {
  const face = useFace();
  const href = accountHref(FEATURES);
  const s = accountFaceStyles();
  if (!face || !href) return null;
  return (
    <a
      href={href}
      className={s.base()}
      aria-label={face.name ? `Your account, ${face.name}` : "Your account"}
      title="Your account"
      data-account-face
    >
      {face.name ? (
        <Avatar name={face.name} src={face.src} size="sm" />
      ) : (
        <span className={s.unnamed()}>
          <UserRound size={18} strokeWidth={1.75} aria-hidden="true" />
        </span>
      )}
    </a>
  );
}

export function AccountFace() {
  const [load] = useState(
    () => signedInHint() || Boolean(import.meta.env.VITE_MARKET_DEV_USER),
  );
  return (
    <>
      <AccountLink />
      {load && (
        <Suspense fallback={null}>
          <AccountRider />
        </Suspense>
      )}
    </>
  );
}
