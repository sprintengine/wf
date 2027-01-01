/**
 * The page of one award, at /award/<id>, for whoever its rider has sent the
 * link to: the badge, who won it and with what. It needs no sign-in, and
 * nothing on the site leads to it.
 */
import { Suspense, lazy, useEffect, useMemo, useState } from "react";
import {
  CHART_HREF,
  LEADERBOARDS_HREF,
  awardFromPath,
} from "../../../force5/src/siteNav";
import type { SharedAward } from "../../../sessions/shared/types";
import { said } from "../../../shared/web/http";
import { signedInHint } from "../../../shared/web/riderSync";
import { sessionsApi } from "../../../shared/web/sessionsApi";
import { useExactTitle } from "../../../shared/web/usePageTitle";
import { forecastTitle } from "../../../site/shared/pageTitle";
import { Avatar, Button, Empty, Heading, Skeleton } from "../../../ui";
import { tv } from "../../../ui/tv";
import { SpotFrame } from "../Frame";
import { AwardShown } from "./AwardDialog";

const AccountRider = lazy(() => import("../../../shared/web/AccountRider"));

const styles = tv({
  slots: {
    main: "mx-auto grid w-full max-w-form content-start justify-items-center gap-7 pt-10 pb-14",
    who: "flex min-w-0 items-center gap-3",
  },
});

export default function AwardPage() {
  const s = styles();
  const id = awardFromPath(window.location.pathname);
  const api = useMemo(() => sessionsApi(async () => null), []);
  const [award, setAward] = useState<SharedAward | null>(null);
  const [failed, setFailed] = useState<{ gone: boolean; why: string } | null>(
    id ? null : { gone: true, why: "" },
  );
  useExactTitle(award ? forecastTitle(`${award.name}’s award`) : null);
  useEffect(() => {
    if (!id) return;
    let left = false;
    api.award(id).then(
      (read) => !left && setAward(read),
      (reason: unknown) =>
        !left &&
        setFailed({
          gone: (reason as { status?: number }).status === 404,
          why: said(reason),
        }),
    );
    return () => {
      left = true;
    };
  }, [api, id]);
  const boards = (
    <Button variant="primary" href={LEADERBOARDS_HREF}>
      Leaderboards
    </Button>
  );
  return (
    <SpotFrame back={CHART_HREF} bleed={failed !== null}>
      {failed ? (
        <main>
          <Empty
            as="h1"
            wide
            title={
              failed.gone
                ? "That award is not here"
                : "The award could not be loaded"
            }
            alert={!failed.gone}
            actions={boards}
          >
            {!failed.gone && failed.why}
          </Empty>
        </main>
      ) : award ? (
        <main className={s.main()} data-award-page>
          <div className={s.who()}>
            <Avatar name={award.name} face={award.face} size="md" />
            <Heading level="page">{award.name}</Heading>
          </div>
          <AwardShown award={award} />
          {boards}
        </main>
      ) : (
        <main className={s.main()} aria-busy="true" aria-label="Loading">
          <Skeleton className="h-64 w-64 max-w-full" />
        </main>
      )}
      {signedInHint() && (
        <Suspense fallback={null}>
          <AccountRider />
        </Suspense>
      )}
    </SpotFrame>
  );
}
