/** One of the reader's awards, large, and the way to share it. */
import { awardHref } from "../../../force5/src/siteNav";
import { periodWords } from "../../../sessions/shared/awards";
import type { Award } from "../../../sessions/shared/types";
import { BOARD_WORDS, boardFigure } from "../../../sessions/shared/words";
import { awardPicture } from "../../../share/shared/links";
import { ShareButton } from "../../../shared/web/ShareDialog";
import { Button, Dialog, Figure } from "../../../ui";
import { tv } from "../../../ui/tv";
import { AwardBadge } from "./AwardBadge";

const styles = tv({
  slots: {
    base: "grid justify-items-center gap-1.5 text-center",
    art: "mb-3 h-56 motion-safe:animate-mark-in",
    won: "text-title text-balance text-ink",
    when: "text-prose text-ink-2",
  },
});

/** The badge, what for, when, and the figure: here and on its own page. */
export function AwardShown({ award }: { award: Award }) {
  const s = styles();
  const [value, unit] = boardFigure(award);
  return (
    <div className={s.base()}>
      <AwardBadge award={award} className={s.art()} />
      <strong className={s.won()}>{BOARD_WORDS[award.board].won}</strong>
      <span className={s.when()}>{periodWords(award.period)}</span>
      <Figure value={value} unit={unit || undefined} />
    </div>
  );
}

export function AwardDialog({
  award,
  name,
  title = "Your award",
  aside,
  onClose,
}: {
  award: Award;
  name: string;
  title?: string;
  /** Which of several it is. */
  aside?: string;
  onClose: () => void;
}) {
  const what = `${BOARD_WORDS[award.board].won}, ${periodWords(award.period)}`;
  return (
    <Dialog
      open
      title={title}
      aside={aside}
      onClose={onClose}
      actions={
        <>
          <Button onClick={onClose}>Close</Button>
          {award.id && (
            <ShareButton
              what={what}
              heading="Share your award"
              variant="primary"
              worded
              things={[
                {
                  title: `${name}, ${what}`,
                  href: awardHref(award.id),
                  picture: awardPicture(award.id),
                },
              ]}
            />
          )}
        </>
      }
    >
      <AwardShown award={award} />
    </Dialog>
  );
}
