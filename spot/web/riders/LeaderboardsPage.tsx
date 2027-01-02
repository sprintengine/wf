/**
 * The leaderboards, at /leaderboards: a cup for each of the four and who holds
 * it, then the top ten of the one chosen: its first three on a podium, and the
 * others in order, each with a bar as long as their share of the leader's. A
 * place nobody has yet is drawn empty, and a button shows the riders after the
 * tenth. It counts
 * what riders have published (sessions/api/router.ts), of this month, this
 * year or all time.
 */
import { useCallback, useState } from "react";
import {
  DASHBOARD_HREF,
  TRACK_HREF,
  riderHref,
} from "../../../force5/src/siteNav";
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
import { Winners } from "./Winners";
import { useLoaded, type Reader } from "./useSessions";

const styles = tv({
  slots: {
    main: "mx-auto grid w-full max-w-page content-start gap-8 pt-7 pb-14 max-sm:gap-6 max-sm:pt-5",
    head: "flex flex-wrap items-end justify-between gap-x-5 gap-y-4",
    acts: "flex flex-wrap gap-2",
    cups: "grid grid-cols-2 gap-3 rail:grid-cols-4",
    cup: "flex h-full w-full items-center justify-start gap-4 rounded-surface bg-sunken p-4 text-left transition-colors duration-fast hover:bg-raised max-wide:flex-col max-wide:items-start max-wide:gap-3",
    cupWords: "grid min-w-0 gap-1.5",
    cupName: "text-body text-ink-2",
    cupWho: "text-prose font-semibold text-ink",
    board: "grid gap-6",
    standings: "grid items-start gap-x-12 gap-y-6 rail:grid-cols-2",
    podium:
      "m-0 mx-auto grid w-full max-w-form list-none grid-cols-3 items-end gap-2 p-0 wide:gap-4",
    face: "ring-3 ring-offset-3 ring-offset-ground",
    nobody: "size-control-md shrink-0 rounded-full bg-sunken",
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
    more: "justify-self-center",
  },
  variants: {
    chosen: { true: { cup: "bg-raised" } },
    small: { true: { nobody: "size-control-sm" } },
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

/** The places a board shows at first, whether or not anyone has them. */
const TOP = 10;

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
    asked("period", PERIODS, "all"),
  );
  const show = (by: Board, over: Period) => {
    setBoard(by);
    setPeriod(over);
    window.history.replaceState(
      window.history.state,
      "",
      `?by=${by}&period=${over}`,
    );
  };
  const read = useCallback(() => api.leaderboards(period), [api, period]);
  const { loaded, again } = useLoaded(
    signedIn ? read : null,
    `boards/${period}`,
  );
  const readWinners = useCallback(() => api.winners(), [api]);
  const { loaded: won } = useLoaded(
    signedIn ? readWinners : null,
    "boards/winners",
  );
  const all = loaded.state === "ready" ? loaded.value : null;

  return (
    <main className={s.main()}>
      <div className={s.head()}>
        <Heading level="page">Leaderboards</Heading>
        <div className={s.acts()}>
          <Button variant="primary" href={TRACK_HREF}>
            Publish an activity
          </Button>
          <Button href={DASHBOARD_HREF}>Your activities</Button>
        </div>
      </div>
      <Segmented
        aria-label="Activities from"
        className="justify-self-start"
        options={PERIODS.map((value) => ({
          value,
          label: PERIOD_WORDS[value],
        }))}
        value={period}
        onChange={(next) => show(board, next)}
      />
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
          {won.state === "ready" && <Winners {...won.value} />}
        </>
      )}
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
        {leader && <FadeText className={s.cupWho()}>{leader.name}</FadeText>}
      </span>
    </Pressable>
  );
}

function Standings({ board, standings, mine }: Leaderboard & { board: Board }) {
  const s = styles();
  const { top, unit } = BOARD_WORDS[board];
  const [all, setAll] = useState(false);
  const shown = all ? standings : standings.slice(0, TOP);
  const first = shown.slice(0, 3);
  const best = standings[0]?.value ?? 0;
  // The reader, where they come after the riders shown.
  const me = standings.find((rider) => rider.mine) ?? mine;
  const apart = me && !shown.some((rider) => rider.mine) ? me : null;
  /** The places nobody has, from one to another. */
  const free = (from: number, to: number) =>
    Array.from({ length: to }, (_, at) => at + 1).filter(
      (place) => place >= from && place > shown.length,
    );
  return (
    <section className={s.board()} aria-labelledby="board">
      <Heading id="board">
        Top {Math.max(TOP, shown.length)} {top}
      </Heading>
      <div className={s.standings()}>
        <ol className={s.podium()}>
          {first.map((rider, at) => {
            const step = styles({ step: (at + 1) as 1 | 2 | 3 });
            return (
              <li
                key={rider.handle}
                className={step.step()}
                value={rider.place}
              >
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
          {free(1, 3).map((place) => {
            const step = styles({ step: place as 1 | 2 | 3 });
            return (
              <li key={place} className={step.step()} value={place}>
                <span className={step.nobody()} />
                <span className={step.block()}>{placeWords(place)}</span>
              </li>
            );
          })}
        </ol>
        <div className={s.others()}>
          <ol className={s.list()} start={4}>
            {shown.slice(3).map((rider) => (
              <Rider key={rider.handle} {...{ board, rider, best }} />
            ))}
            {free(4, TOP).map((place) => (
              <li key={place} className={s.row()} value={place}>
                <span className={s.place()}>{place}</span>
                <span className={s.nobody({ small: true })} />
                <Figure value="–" />
              </li>
            ))}
          </ol>
          {apart && (
            <ol className={s.list({ className: s.after() })}>
              <Rider {...{ board, best }} rider={apart} />
            </ol>
          )}
          {standings.length > shown.length && (
            <Button className={s.more()} onClick={() => setAll(true)}>
              Show more
            </Button>
          )}
        </div>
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
