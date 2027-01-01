/** Who won the last month, and the last year: on the leaderboards, with their badges. */
import { riderHref } from "../../../force5/src/siteNav";
import { periodName } from "../../../sessions/shared/awards";
import type { Winners as Won } from "../../../sessions/shared/types";
import { BOARD_WORDS, boardFigure } from "../../../sessions/shared/words";
import { Avatar, FadeText, Figure, Heading, Link } from "../../../ui";
import { tv } from "../../../ui/tv";
import { AwardBadge } from "./AwardBadge";
import { awardSize } from "./Awards";

const styles = tv({
  slots: {
    base: "grid gap-4",
    list: "m-0 grid list-none grid-cols-1 gap-3 p-0 sm:grid-cols-2 rail:grid-cols-4",
    winner: "flex min-w-0 items-center gap-4 rounded-surface bg-sunken p-4",
    words: "grid min-w-0 flex-1 gap-1.5",
    won: "text-body text-ink-2",
    who: "flex min-w-0 items-center gap-2",
    name: "min-w-0 flex-1 text-prose font-semibold",
  },
});

export function Winners({ periods }: Won) {
  const s = styles();
  return periods.map(({ period, winners }) => (
    <section
      key={period}
      className={s.base()}
      aria-labelledby={`won-${period}`}
    >
      <Heading id={`won-${period}`}>{periodName(period)}’s winners</Heading>
      <ul className={s.list()}>
        {winners.map(({ board, value, handle, name, face }) => {
          const [figure, unit] = boardFigure({ board, value });
          return (
            <li key={`${board} ${handle}`} className={s.winner()}>
              <AwardBadge
                award={{ board, period }}
                className={`${awardSize(period)} shrink-0`}
              />
              <div className={s.words()}>
                <span className={s.won()}>{BOARD_WORDS[board].won}</span>
                <span className={s.who()}>
                  <Avatar name={name} face={face} size="xs" />
                  <FadeText className={s.name()}>
                    <Link href={riderHref(handle)}>{name}</Link>
                  </FadeText>
                </span>
                <Figure value={figure} unit={unit || undefined} />
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  ));
}
