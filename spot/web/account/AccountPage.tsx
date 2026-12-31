/**
 * A rider's account, at /account, while the community is switched off: what
 * they are called, their sign-in, and the ways out. With the community on, the
 * account is their profile in it (force5/src/siteNav.ts `accountHref`).
 */
import { useState } from "react";
import { NameDialog } from "../../../comments/web/NameDialog";
import { CHART_HREF } from "../../../force5/src/siteNav";
import { SiteAuthProvider, useSiteAuth } from "../../../shared/web/auth";
import { DeleteAccount } from "../../../shared/web/DeleteAccount";
import { useFace } from "../../../shared/web/face";
import { useExactTitle } from "../../../shared/web/usePageTitle";
import { RiderSync } from "../../../shared/web/useRiderSync";
import { Avatar, Button, Empty, Heading, Skeleton } from "../../../ui";
import { tv } from "../../../ui/tv";
import { SpotFrame } from "../Frame";

const styles = tv({
  slots: {
    page: "grid content-start gap-6 py-6",
    head: "flex items-center gap-7 max-rail:gap-4",
    actions: "flex flex-wrap items-center gap-2",
  },
});

export default function AccountPage() {
  useExactTitle("Your account | wingfoil.ie");
  return (
    <SiteAuthProvider home="/">
      <RiderSync />
      <Account />
    </SiteAuthProvider>
  );
}

function Account() {
  const auth = useSiteAuth();
  const face = useFace();
  const [naming, setNaming] = useState(false);
  const s = styles();
  const none = auth.provider === "none";
  if (auth.loaded && !auth.signedIn)
    return (
      <SpotFrame back={CHART_HREF} bleed>
        <main>
          <Empty
            as="h1"
            wide
            title="Sign in to see your account"
            actions={
              <Button variant="primary" disabled={none} onClick={auth.signIn}>
                Sign in
              </Button>
            }
          >
            {none && "You can’t sign in right now."}
          </Empty>
        </main>
      </SpotFrame>
    );
  return (
    <SpotFrame back={CHART_HREF}>
      <main className={s.page()}>
        {auth.loaded && face?.name ? (
          <div className={s.head()}>
            <Avatar
              name={face.name}
              face={face.face}
              src={face.src}
              size="xl"
            />
            <Heading level="page">{face.name}</Heading>
          </div>
        ) : (
          <div aria-busy="true" aria-label="Loading">
            <Skeleton className="w-64 max-w-full" />
          </div>
        )}
        {auth.loaded && (
          <div className={s.actions()}>
            <Button size="sm" onClick={() => setNaming(true)}>
              Change nickname
            </Button>
            {auth.manage && (
              <Button size="sm" onClick={auth.manage}>
                Email and password
              </Button>
            )}
            <Button size="sm" onClick={() => void auth.signOut()}>
              Sign out
            </Button>
            <DeleteAccount />
          </div>
        )}
      </main>
      <NameDialog
        open={naming}
        auth={auth}
        hint="Shown beside what you share"
        onSaved={() => {}}
        onClose={() => setNaming(false)}
      />
    </SpotFrame>
  );
}
