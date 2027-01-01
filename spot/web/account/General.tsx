/** General, the first part of a rider's account: who they are, and the ways out. */
import { useState } from "react";
import { NameDialog } from "../../../comments/web/NameDialog";
import { useAccount } from "../../../shared/web/account";
import { DeleteAccount } from "../../../shared/web/DeleteAccount";
import { useFace } from "../../../shared/web/face";
import { FEATURES } from "../../../shared/web/features";
import { useExactTitle } from "../../../shared/web/usePageTitle";
import { ACCOUNT_TITLE } from "../../../site/shared/pageTitle";
import { Avatar, Button, PartHead, Row, Rows, Skeleton } from "../../../ui";
import { tv } from "../../../ui/tv";

const styles = tv({
  slots: {
    base: "grid max-w-form content-start gap-6",
    who: "flex items-center gap-5 max-rail:gap-4",
    name: "m-0 min-w-0 font-body text-title text-balance wrap-anywhere text-ink",
    actions: "flex flex-wrap items-center gap-2",
  },
});

export default function General() {
  useExactTitle(ACCOUNT_TITLE);
  const s = styles();
  const auth = useAccount();
  const face = useFace();
  const [naming, setNaming] = useState(false);
  if (!auth?.loaded || !face?.name)
    return (
      <div aria-busy="true" aria-label="Loading">
        <Skeleton className="w-64 max-w-full" />
      </div>
    );
  return (
    <>
      <PartHead title="General" />
      <div className={s.base()}>
        <div className={s.who()}>
          <Avatar name={face.name} face={face.face} src={face.src} size="xl" />
          <p className={s.name()}>{face.name}</p>
        </div>
        <Rows>
          <Row
            inList
            onClick={() => setNaming(true)}
            title="Nickname"
            chevron
          />
          {auth.manage && (
            <Row
              inList
              onClick={auth.manage}
              title="Email and password"
              chevron
            />
          )}
          {FEATURES.community && (
            <Row
              inList
              href="/community/u/me"
              title="Community profile"
              chevron
            />
          )}
        </Rows>
        <div className={s.actions()}>
          <Button size="sm" onClick={() => void auth.signOut()}>
            Sign out
          </Button>
          <DeleteAccount auth={auth} />
        </div>
      </div>
      <NameDialog
        open={naming}
        auth={auth}
        hint="Shown beside what you share"
        onSaved={() => {}}
        onClose={() => setNaming(false)}
      />
    </>
  );
}
