/**
 * The months and years a rider has won, on their page: a shelf of badges, the
 * latest first. Their own open to be shared.
 */
import { useState } from "react";
import { periodWords } from "../../../sessions/shared/awards";
import type { Award } from "../../../sessions/shared/types";
import { BOARD_WORDS } from "../../../sessions/shared/words";
import { Button, Heading, Pressable } from "../../../ui";
import { tv } from "../../../ui/tv";
import { AwardBadge } from "./AwardBadge";
import { AwardDialog } from "./AwardDialog";

const styles = tv({
  slots: {
    base: "grid gap-4",
    shelf:
      "m-0 grid list-none grid-cols-3 gap-x-2 gap-y-6 rounded-surface bg-sunken px-3 py-5 wide:grid-cols-4 wide:px-5 wide:py-6 rail:grid-cols-6",
    award:
      "grid w-full content-start justify-items-center gap-0.5 rounded-control text-center",
    // A year's is taller than a month's.
    art: "mb-2 grid h-28 place-items-center",
    won: "text-body font-semibold text-ink",
    when: "text-body text-ink-muted",
    more: "justify-self-center",
  },
});

/** Two rows of them on a laptop, and four on a phone. */
const PAGE = 12;

export const awardSize = (period: string) =>
  period.length === 4 ? "h-28" : "h-22";

export function Awards({
  awards,
  name,
}: {
  awards: readonly Award[];
  /** Whose they are. */
  name: string;
}) {
  const s = styles();
  const [shown, setShown] = useState(PAGE);
  const [open, setOpen] = useState<Award | null>(null);
  if (!awards.length) return null;
  return (
    <section className={s.base()} aria-labelledby="awards">
      <Heading id="awards">Awards</Heading>
      <ul className={s.shelf()}>
        {awards.slice(0, shown).map((award) => {
          const { board, period } = award;
          const words = (
            <>
              <span className={s.art()}>
                <AwardBadge award={award} className={awardSize(period)} />
              </span>
              <span className={s.won()}>{BOARD_WORDS[board].won}</span>
              <span className={s.when()}>{periodWords(period)}</span>
            </>
          );
          return (
            <li key={`${board} ${period}`}>
              {award.id ? (
                <Pressable
                  className={s.award()}
                  aria-haspopup="dialog"
                  onClick={() => setOpen(award)}
                >
                  {words}
                </Pressable>
              ) : (
                <div className={s.award()}>{words}</div>
              )}
            </li>
          );
        })}
      </ul>
      {awards.length > shown && (
        <Button className={s.more()} onClick={() => setShown(shown + PAGE)}>
          Show more
        </Button>
      )}
      {open && (
        <AwardDialog award={open} name={name} onClose={() => setOpen(null)} />
      )}
    </section>
  );
}
