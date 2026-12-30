/**
 * Lost and found, at /lost-and-found: what riders have lost and found at the
 * spots, newest first, and /lost-and-found/<id>, one report. Anyone can read
 * it. Reporting and answering take a sign-in, which the page loads when it is
 * first needed. Nobody is named: two people see each other's email address
 * once the one who made the report says yes to the other's answer.
 */
import {
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  reportTitle,
  type Answer,
  type Kind,
  type Mine,
  type Report,
  type ReportsPage,
} from "../../../lostfound/shared/types";
import {
  CHART_HREF,
  LOST_FOUND_HREF,
  newReportKind,
  reportIdFromPath,
} from "../../../force5/src/siteNav";
import { SpotOptions, usePlaces } from "../../../shared/web/AskDialog";
import { useAccount } from "../../../shared/web/account";
import { FEATURES } from "../../../shared/web/features";
import { said } from "../../../shared/web/http";
import { signedInHint } from "../../../shared/web/riderSync";
import { useExactTitle } from "../../../shared/web/usePageTitle";
import { LOST_FOUND_TITLE } from "../../../site/shared/pageTitle";
import {
  Button,
  ConfirmDialog,
  Dialog,
  Heading,
  Link,
  Segmented,
  Select,
  Skeleton,
} from "../../../ui";
import { tv } from "../../../ui/tv";
import { SpotFrame } from "../Frame";
import { dublinDate } from "../spot";
import { lostFoundApi } from "./api";
import { AnswerDialog, ReportDialog, YesDialog } from "./dialogs";
import { ReportCard, type Act } from "./ReportCard";

const Comments = lazy(() => import("../../../comments/web/Comments"));
const AccountRider = lazy(() => import("../../../shared/web/AccountRider"));

const styles = tv({
  slots: {
    main: "grid w-full content-start gap-8 pt-7 pb-12 max-sm:pt-5",
    acts: "flex flex-wrap items-center gap-2",
    section: "grid gap-4",
    filters: "flex flex-wrap items-center gap-3",
    spot: "w-60 max-w-full",
    list: "m-0 grid list-none items-start gap-3 p-0 wide:grid-cols-2",
    one: "max-w-form",
    comments: "pt-5",
    part: "grid gap-3 border-0 border-t border-line pt-3",
    answer: "grid gap-2",
    words:
      "m-0 text-prose leading-normal wrap-anywhere whitespace-pre-wrap text-ink",
    quiet: "m-0 text-body leading-normal text-ink-muted",
    error: "m-0 text-body text-warn",
  },
});

/** What the reader pressed, which waits for the sign-in where it needs one. */
type Want =
  | { what: "report"; kind: Kind }
  | { what: "yes"; answerId: string }
  | { what: Act; report: Report };

const KIND_OPTIONS = [
  { value: "all", label: "All" },
  { value: "found", label: "Found" },
  { value: "lost", label: "Lost" },
] as const;

export default function LostFoundPage() {
  useExactTitle(LOST_FOUND_TITLE);
  const s = styles();
  const auth = useAccount();
  const [account, setAccount] = useState(
    () => signedInHint() || Boolean(import.meta.env.VITE_MARKET_DEV_USER),
  );
  const session = useRef(auth);
  session.current = auth;
  const api = useMemo(
    () => lostFoundApi(async () => (await session.current?.getToken()) ?? null),
    [],
  );
  const reader = auth?.signedIn ? auth.userId : null;
  const today = dublinDate(Date.now());
  const counties = usePlaces();
  const only = reportIdFromPath(window.location.pathname);

  const [kind, setKind] = useState<Kind | null>(null);
  const [spot, setSpot] = useState(() =>
    new URLSearchParams(window.location.search).get("spot"),
  );
  const [page, setPage] = useState<ReportsPage | null>(null);
  const [mine, setMine] = useState<Mine | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);

  // Read again once it is known who is reading, for which of them are theirs.
  const reading = useRef(0);
  const load = useCallback(() => {
    const turn = ++reading.current;
    const latest =
      <T,>(set: (value: T) => void) =>
      (value: T) => {
        if (turn === reading.current) set(value);
      };
    const wrong = latest((reason: unknown) => setFailed(said(reason)));
    setFailed(null);
    (only
      ? api.one(only).then((report) => ({ reports: [report], more: false }))
      : api.list({ kind, spot })
    ).then(latest(setPage), wrong);
    if (reader) api.mine().then(latest(setMine), wrong);
    else setMine(null);
  }, [api, kind, spot, only, reader]);
  useEffect(() => {
    load();
    return () => void reading.current++;
  }, [load]);

  const more = () => {
    const before = page?.reports.at(-1)?.id;
    if (!before) return;
    const turn = reading.current;
    setLoadingMore(true);
    api
      .list({ kind, spot, before })
      .then(
        (next) =>
          turn === reading.current &&
          setPage(
            (was) =>
              was && { ...next, reports: [...was.reports, ...next.reports] },
          ),
        (reason: unknown) =>
          turn === reading.current && setFailed(said(reason)),
      )
      .finally(() => setLoadingMore(false));
  };

  const [want, setWant] = useState<Want | null>(null);
  const [asking, setAsking] = useState<Want | null>(null);
  const sentTo = useRef<Want | null>(null);
  const none = auth?.provider === "none";
  useEffect(() => {
    if (!want || !auth?.loaded || none) return;
    if (auth.signedIn) {
      setAsking(want);
      setWant(null);
    } else if (sentTo.current !== want) {
      // Once a press: closing the sign-in is an answer too.
      sentTo.current = want;
      auth.signIn();
    }
  }, [want, auth, none]);
  const ask = (next: Want) => {
    setAccount(true);
    setWant(next);
  };
  // The way here from another page's own button: the form, already open.
  useEffect(() => {
    const kind = newReportKind(window.location.search);
    if (kind) ask({ what: "report", kind });
    // Once, as the page opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const act = (what: Act, report: Report) => {
    if (what === "keep")
      api.keep(report.id).then(load, (r: unknown) => setFailed(said(r)));
    else ask({ what, report });
  };
  const sayNo = (answerId: string) =>
    api.no(answerId).then(load, (r: unknown) => setFailed(said(r)));
  const close = () => setAsking(null);
  const about = <W extends Act>(what: W) =>
    asking?.what === what ? (asking as { report: Report }).report : null;

  const yours = mine && (mine.reports.length > 0 || mine.answers.length > 0);
  // What stands under Yours is not said again in the list.
  const cards = (page?.reports ?? []).filter(
    (report) => only || !yours || !(report.mine || report.answered),
  );
  const answersTo = (id: string) =>
    mine?.reports.find((own) => own.report.id === id);
  const under = (id: string) => {
    const own = answersTo(id);
    return (
      own && (
        <>
          {own.answers.length > 0 && (
            <div className={s.part()}>
              {own.answers.map((answer) => (
                <Answered
                  key={answer.id}
                  answer={answer}
                  onYes={() => ask({ what: "yes", answerId: answer.id })}
                  onNo={() => void sayNo(answer.id)}
                />
              ))}
            </div>
          )}
          {own.matches.length > 0 && (
            <div className={s.part()} data-matches>
              <Heading level="card" as="h4">
                {own.report.kind === "lost"
                  ? "Could this be it?"
                  : "Someone may be looking for it"}
              </Heading>
              {own.matches.map((match) => (
                <ReportCard
                  key={match.id}
                  inside
                  report={match}
                  today={today}
                  onAct={act}
                />
              ))}
            </div>
          )}
        </>
      )
    );
  };

  return (
    <SpotFrame back={CHART_HREF}>
      <main className={s.main()}>
        <div className={s.section()}>
          <Heading
            level="page"
            lead="Found something at a spot, or left something behind? Post it here. Nobody sees your name."
          >
            Lost and found
          </Heading>
          <div className={s.acts()}>
            <Button
              variant="primary"
              disabled={none}
              onClick={() => ask({ what: "report", kind: "found" })}
            >
              I found something
            </Button>
            <Button
              disabled={none}
              onClick={() => ask({ what: "report", kind: "lost" })}
            >
              I lost something
            </Button>
            {none && (
              <span className={s.quiet()}>You can’t sign in right now</span>
            )}
          </div>
        </div>

        {yours && !only && (
          <section className={s.section()} aria-labelledby="yours">
            <Heading id="yours">Yours</Heading>
            <ul className={s.list()}>
              {mine.reports.map(({ report }) => (
                <li key={report.id}>
                  <ReportCard report={report} today={today} onAct={act}>
                    {under(report.id)}
                  </ReportCard>
                </li>
              ))}
              {mine.answers.map(({ report, answer }) => (
                <li key={answer.id}>
                  <ReportCard report={report} today={today} onAct={act}>
                    <div className={s.part()}>
                      <Given kind={report.kind} answer={answer} />
                    </div>
                  </ReportCard>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className={s.section()} aria-label="Reports">
          {only ? (
            <Link href={LOST_FOUND_HREF}>All lost and found</Link>
          ) : (
            <div className={s.filters()}>
              <Segmented
                aria-label="Show"
                options={KIND_OPTIONS}
                value={kind ?? "all"}
                onChange={(value) => setKind(value === "all" ? null : value)}
              />
              <Select
                className={s.spot()}
                aria-label="Spot"
                active={spot !== null}
                value={spot ?? ""}
                onChange={(event) => setSpot(event.target.value || null)}
              >
                <option value="">All spots</option>
                <SpotOptions counties={counties} />
              </Select>
            </div>
          )}
          {page === null && failed === null && (
            <div aria-busy="true" aria-label="Loading">
              <Skeleton className="w-64 max-w-full" />
            </div>
          )}
          {page?.reports.length === 0 && (
            <p className={s.quiet()}>
              {spot || kind ? "Nothing here with these filters" : "Nothing yet"}
            </p>
          )}
          {cards.length > 0 && (
            <ul className={only ? s.list({ className: s.one() }) : s.list()}>
              {cards.map((report) => (
                <li key={report.id}>
                  <ReportCard report={report} today={today} onAct={act}>
                    {only && under(report.id)}
                    {only &&
                      mine?.answers
                        .filter((given) => given.report.id === report.id)
                        .map(({ answer }) => (
                          <div key={answer.id} className={s.part()}>
                            <Given kind={report.kind} answer={answer} />
                          </div>
                        ))}
                  </ReportCard>
                </li>
              ))}
            </ul>
          )}
          {FEATURES.comments && only && cards.length > 0 && (
            <Suspense fallback={null}>
              <Comments
                className={s.comments()}
                on={{ kind: "lost-found", id: only }}
                note="Your nickname is shown with a comment, and everyone can read it"
                auth={auth}
                asked={account}
                onSignIn={() => setAccount(true)}
                now={Date.now()}
              />
            </Suspense>
          )}
          {failed !== null && (
            <div className={s.acts()}>
              <p className={s.error()} role="alert">
                {failed}
              </p>
              {page === null && !only && (
                <Button onClick={load}>Try again</Button>
              )}
            </div>
          )}
          {page?.more && (
            <div>
              <Button disabled={loadingMore} onClick={more}>
                {loadingMore ? "Loading…" : "Show older"}
              </Button>
            </div>
          )}
        </section>
      </main>

      <ReportDialog
        kind={asking?.what === "report" ? asking.kind : null}
        spot={spot}
        today={today}
        counties={counties}
        api={api}
        onDone={load}
        onClose={close}
      />
      <AnswerDialog
        report={about("answer")}
        api={api}
        onDone={load}
        onClose={close}
      />
      <YesDialog
        answerId={asking?.what === "yes" ? asking.answerId : null}
        api={api}
        onDone={load}
        onClose={close}
      />
      <Sure
        flagging={about("flag")}
        takingDown={about("takeDown")}
        onFlag={(report) => api.flag(report.id)}
        onTakeDown={async (report) => {
          await api.takeDown(report.id);
          // Its own page has nothing left to show.
          if (only) window.location.assign(LOST_FOUND_HREF);
          else load();
        }}
        onClose={close}
      />
      {account && (
        <Suspense fallback={null}>
          <AccountRider />
        </Suspense>
      )}
    </SpotFrame>
  );
}

/** An answer to a report of yours. */
function Answered({
  answer,
  onYes,
  onNo,
}: {
  answer: Answer;
  onYes: () => void;
  onNo: () => void;
}) {
  const s = styles();
  return (
    <div className={s.answer()} data-answer={answer.id}>
      <p className={s.words()}>{answer.message}</p>
      {answer.state === "waiting" && (
        <div className={s.acts()}>
          <Button size="sm" onClick={onYes}>
            Yes, that’s it
          </Button>
          <Button size="sm" variant="quiet" onClick={onNo}>
            No
          </Button>
        </div>
      )}
      {answer.state === "no" && <p className={s.quiet()}>You said no</p>}
      <Address answer={answer} />
    </div>
  );
}

/** An answer you gave. */
function Given({ kind, answer }: { kind: Kind; answer: Answer }) {
  const s = styles();
  const them = kind === "found" ? "finder" : "owner";
  return (
    <div className={s.answer()} data-given={answer.id}>
      <p className={s.words()}>{answer.message}</p>
      {answer.state !== "yes" && (
        <p className={s.quiet()}>
          {answer.state === "waiting"
            ? `Waiting for the ${them} to answer. Come back here to see what they say.`
            : `The ${them} said no`}
        </p>
      )}
      <Address answer={answer} />
    </div>
  );
}

function Address({ answer }: { answer: Answer }) {
  const s = styles();
  return answer.email ? (
    <p className={s.words()}>
      It’s a match. Write to{" "}
      <Link href={`mailto:${answer.email}`}>{answer.email}</Link>
    </p>
  ) : null;
}

/** Are you sure, for taking one down and for telling the team about one. */
function Sure({
  flagging,
  takingDown,
  onFlag,
  onTakeDown,
  onClose,
}: {
  flagging: Report | null;
  takingDown: Report | null;
  onFlag: (report: Report) => Promise<void>;
  onTakeDown: (report: Report) => Promise<void>;
  onClose: () => void;
}) {
  const s = styles();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => setError(null), [flagging, takingDown]);
  const go = (work: Promise<void>) => {
    setBusy(true);
    setError(null);
    work
      .then(onClose, (reason: unknown) => setError(said(reason)))
      .finally(() => setBusy(false));
  };
  const problem = error && (
    <p className={s.error()} role="alert">
      {error}
    </p>
  );
  return (
    <>
      <ConfirmDialog
        open={takingDown !== null}
        title="Take this down?"
        confirmLabel="Take down"
        busy={busy}
        onConfirm={() => takingDown && go(onTakeDown(takingDown))}
        onCancel={onClose}
      >
        <p className="m-0">
          It’s deleted, with any answers and email addresses. If you’ve found a
          match, wait until you’ve been in touch.
        </p>
        {problem}
      </ConfirmDialog>
      <Dialog
        open={flagging !== null}
        title="Report a problem?"
        busy={busy}
        onClose={onClose}
        actions={
          <>
            <Button disabled={busy} onClick={onClose}>
              Cancel
            </Button>
            <Button
              variant="primary"
              disabled={busy}
              onClick={() => flagging && go(onFlag(flagging))}
            >
              {busy ? "Sending…" : "Report"}
            </Button>
          </>
        }
      >
        <p className="m-0">
          The site’s team will look at “
          {flagging ? reportTitle(flagging) : null}”. The person who posted it
          isn’t told.
        </p>
        {problem}
      </Dialog>
    </>
  );
}
