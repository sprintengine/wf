/**
 * The leaderboards, at /leaderboards: a cup for each of the four and who holds
 * it, then the one chosen: its first three on a podium, and everyone else in
 * order, each with a bar as long as their share of the leader's. It counts
 * what riders have published (sessions/api/router.ts), of this month, this
 * year or all time.
 */
import { useCallback, useState } from "react";
import { DASHBOARD_HREF, riderHref } from "../../../force5/src/siteNav";
import {
  BOARDS,
  PERIODS,
  type Board,
  type Leaderboard,
  type Period,
  type Standing,
} from "../../../sessions/shared/types";
import {
  BOARD_WORDS,
  PERIOD_WORDS,
  boardValue,
  placeWords,
} from "../../../sessions/shared/words";
import { useExactTitle } from "../../../shared/web/usePageTitle";
import { LEADERBOARDS_TITLE } from "../../../site/shared/pageTitle";
import {
  Avatar,
  Button,
  Card,
  FadeText,
  Figure,
  Heading,
  Link,
  Notice,
  Pressable,
  Segmented,
  Skeleton,
} from "../../../ui";
import { tv } from "../../../ui/tv";
import { Trophy } from "./Trophy";
import { useLoaded, type Reader } from "./useSessions";

const styles = tv({
  slots: {
    main: "mx-auto grid w-full max-w-page content-start gap-8 pt-7 pb-14 max-sm:gap-6 max-sm:pt-5",
    cups: "grid grid-cols-2 gap-3 rail:grid-cols-4",
    cup: "flex h-full w-full items-center justify-start gap-4 rounded-surface bg-sunken p-4 text-left transition-colors duration-fast hover:bg-raised max-wide:flex-col max-wide:items-start max-wide:gap-3",
    cupWords: "grid min-w-0 gap-1.5",
    cupName: "text-body text-ink-2",
    cupWho: "text-prose font-semibold text-ink",
    standings: "grid items-start gap-x-12 gap-y-6",
    podium:
      "m-0 mx-auto grid w-full max-w-form list-none grid-cols-3 items-end gap-2 p-0 wide:gap-4",
    face: "ring-3 ring-offset-3 ring-offset-ground",
    others: "grid gap-3",
    step: "grid min-w-0 grid-cols-1 justify-items-center gap-3 text-center",
    who: "w-full text-prose font-semibold wide:text-lead",
    // On a phone the unit goes under the number.
    amount: "text-ink max-sm:flex-col max-sm:items-center max-sm:gap-0",
    block:
      "grid w-full origin-bottom place-items-center rounded-t-surface border-0 border-t-4 bg-sunken text-title text-ink-2 motion-safe:animate-rise",
    list: "m-0 grid list-none gap-1 p-0",
    row: "grid grid-cols-notice items-center gap-3 rounded-surface px-3 py-2.5",
    place: "text-center text-prose font-semibold text-ink-muted tabular-nums",
    rider: "flex min-w-0 items-center gap-3",
    riderWords: "grid min-w-0 flex-1 gap-2",
    track: "h-1.5 w-full overflow-hidden rounded-full bg-raised",
    bar: "h-full origin-left rounded-full bg-ink-muted",
    after: "border-0 border-t border-line pt-3",
    note: "m-0 max-w-form text-body text-ink-muted",
  },
  variants: {
    chosen: { true: { cup: "bg-raised" } },
    // The podium beside the rest of the order, where there is a rest.
    split: { true: { standings: "rail:grid-cols-2" } },
    mine: {
      true: { row: "bg-sunken", bar: "bg-chart-magenta", place: "text-ink" },
    },
    step: {
      // Read in order of place, and seen with the first in the middle.
      1: {
        step: "col-start-2 row-start-1",
        block: "h-36 border-medal-gold wide:h-52",
        face: "ring-medal-gold",
        // No wider than its step, on a phone.
        amount: "max-sm:*:first:text-title",
      },
      2: {
        step: "col-start-1 row-start-1",
        block: "h-24 border-medal-silver wide:h-36",
        face: "ring-medal-silver",
      },
      3: {
        step: "col-start-3 row-start-1",
        block: "h-16 border-medal-bronze wide:h-24",
        face: "ring-medal-bronze",
      },
    },
  },
});

/** The board the address asks for, and the period. */
const asked = <T extends string>(name: string, of: readonly T[], or: T): T => {
  const word = new URLSearchParams(window.location.search).get(name) as T;
  return of.includes(word) ? word : or;
};

export function LeaderboardsPage({ reader }: { reader: Reader }) {
  useExactTitle(LEADERBOARDS_TITLE);
  const s = styles();
  const { api, signedIn } = reader;
  const [board, setBoard] = useState<Board>(() => asked("by", BOARDS, "speed"));
  const [period, setPeriod] = useState<Period>(() =>
    asked("period", PERIODS, "year"),
  );
  const show = (by: Board, over: Period) => {
    setBoard(by);
    setPeriod(over);
    window.history.replaceState(null, "", `?by=${by}&period=${over}`);
  };
  const read = useCallback(() => api.leaderboards(period), [api, period]);
  const { loaded, again } = useLoaded(signedIn ? read : null);
  const all = loaded.state === "ready" ? loaded.value : null;

  return (
    <main className={s.main()}>
      <Heading
        level="page"
        aside={
          <Segmented
            aria-label="Activities from"
            options={PERIODS.map((value) => ({
              value,
              label: PERIOD_WORDS[value],
            }))}
            value={period}
            onChange={(next) => show(board, next)}
          />
        }
      >
        Leaderboards
      </Heading>
      {loaded.state === "failed" && (
        <Notice
          level="warn"
          alert
          title={loaded.message}
          action={
            <Button size="sm" variant="soft" onClick={again}>
              Try again
            </Button>
          }
        />
      )}
      {loaded.state === "loading" && (
        <div aria-busy="true" aria-label="Loading">
          <Skeleton className="h-64 w-full" />
        </div>
      )}
      {all && (
        <>
          <div className={s.cups()} role="group" aria-label="Leaderboard">
            {BOARDS.map((by) => (
              <Cup
                key={by}
                board={by}
                leader={all[by].standings[0]}
                chosen={by === board}
                onPress={() => show(by, period)}
              />
            ))}
          </div>
          <Standings
            // Drawn afresh, so its steps come up again.
            key={`${board} ${period}`}
            board={board}
            {...all[board]}
          />
        </>
      )}
      <p className={s.note()}>
        <Link href={DASHBOARD_HREF}>Your activities</Link>
      </p>
    </main>
  );
}

function Cup({
  board,
  leader,
  chosen,
  onPress,
}: {
  board: Board;
  leader: Standing | undefined;
  chosen: boolean;
  onPress: () => void;
}) {
  const s = styles({ chosen });
  const { won, unit } = BOARD_WORDS[board];
  return (
    <Pressable className={s.cup()} aria-pressed={chosen} onClick={onPress}>
      <Trophy place={1} />
      <span className={s.cupWords()}>
        <span className={s.cupName()}>{won}</span>
        <Figure
          value={leader ? boardValue(board, leader.value) : "–"}
          unit={leader && unit}
        />
        <FadeText className={s.cupWho()}>
          {leader?.name ?? "Nobody yet"}
        </FadeText>
      </span>
    </Pressable>
  );
}

function Standings({ board, standings, mine }: Leaderboard & { board: Board }) {
  const apart = !!mine && !standings.some((rider) => rider.mine);
  const s = styles({ split: standings.length > 3 || apart });
  const { title, unit } = BOARD_WORDS[board];
  if (!standings.length)
    return (
      <Card>
        <Heading
          aside={
            <Button href={DASHBOARD_HREF} variant="soft">
              Publish an activity
            </Button>
          }
        >
          This one is there to be won
        </Heading>
      </Card>
    );
  const first = standings.slice(0, 3);
  const best = standings[0].value;
  return (
    <section className={s.standings()} aria-label={title}>
      <ol className={s.podium()}>
        {first.map((rider, at) => {
          const step = styles({ step: (at + 1) as 1 | 2 | 3 });
          return (
            <li key={rider.handle} className={step.step()} value={rider.place}>
              <Avatar
                name={rider.name}
                face={rider.face}
                size={at ? "md" : "lg"}
                className={step.face()}
              />
              <FadeText className={s.who()}>
                <Link href={riderHref(rider.handle)}>
                  {rider.name}
                  {rider.online && (
                    <span className="sr-only">, online now</span>
                  )}
                </Link>
              </FadeText>
              <Figure
                className={step.amount()}
                size={at ? "md" : "lg"}
                value={boardValue(board, rider.value)}
                unit={unit}
              />
              <span
                className={step.block()}
                style={{ animationDelay: `${[240, 120, 0][at]}ms` }}
              >
                {placeWords(rider.place)}
              </span>
            </li>
          );
        })}
      </ol>
      <div className={s.others()}>
        {standings.length > 3 && (
          <ol className={s.list()} start={4}>
            {standings.slice(3).map((rider) => (
              <Rider key={rider.handle} {...{ board, rider, best }} />
            ))}
          </ol>
        )}
        {apart && (
          <ol className={s.list({ className: s.after() })}>
            <Rider {...{ board, best }} rider={mine} />
          </ol>
        )}
      </div>
    </section>
  );
}

function Rider({
  board,
  rider,
  best,
}: {
  board: Board;
  rider: Standing;
  best: number;
}) {
  const s = styles({ mine: rider.mine });
  return (
    <li className={s.row()} value={rider.place}>
      <span className={s.place()}>{rider.place}</span>
      <span className={s.rider()}>
        <Avatar
          name={rider.name}
          face={rider.face}
          size="sm"
          online={rider.online}
        />
        <span className={s.riderWords()}>
          <Link href={riderHref(rider.handle)}>
            {rider.name}
            {rider.mine && " (you)"}
            {rider.online && <span className="sr-only">, online now</span>}
          </Link>
          <span className={s.track()} aria-hidden="true">
            <span
              className={`block ${s.bar()}`}
              style={{ width: `${(rider.value / best) * 100}%` }}
            />
          </span>
        </span>
      </span>
      <Figure
        value={boardValue(board, rider.value)}
        unit={BOARD_WORDS[board].unit}
      />
    </li>
  );
}
