/**
 * The spot page's warnings and notices, one thin line each: Met Éireann's
 * weather warnings (./Warnings.tsx), then the EPA's bathing water notices
 * (./WaterQuality.tsx). Nothing with neither.
 *
 * They stand in two places. The ones that take the stars (an orange or a red
 * warning, a ban on bathing) are over the forecast (`part="taking"`), since
 * they answer the question the page is opened with. The rest are under the
 * wind and the waves (`part="rest"`), and past two of them the others open
 * from a "more". Each line names its source where there is room, and the
 * page's small print names both, with their licence.
 */
import { useState } from "react";
import type { WarningsAnswer } from "../../mcp/api/warnings";
import type { WaterAnswer } from "../../mcp/api/waterQuality";
import { Button } from "../../ui";
import { tv } from "../../ui/tv";
import { WarningNotices } from "./Warnings";
import { WaterNotices } from "./WaterQuality";

const styles = tv({
  slots: {
    group: "grid gap-1.5",
    more: "justify-self-start",
  },
});

/** Whether the page has any warning or notice to show. */
export const hasNotices = (warnings: WarningsAnswer, water: WaterAnswer) =>
  (warnings.status === "current" && warnings.items.length > 0) ||
  (water.status === "current" && water.items.length > 0);

/** How many notices show before the rest fold behind "more". */
export const NOTICES_SHOWN = 2;

/** Which of the notices: the ones that take the stars, or the others. */
export type NoticesPart = "taking" | "rest";

/** The warnings and notices of one part, the rest left out. */
export function noticesOf(
  part: NoticesPart,
  warnings: WarningsAnswer,
  water: WaterAnswer,
): { warnings: WarningsAnswer; water: WaterAnswer } {
  const taking = part === "taking";
  return {
    warnings:
      warnings.status === "current"
        ? {
            ...warnings,
            items: warnings.items.filter((w) => w.replaces_ratings === taking),
          }
        : warnings,
    water:
      water.status === "current"
        ? {
            ...water,
            items: water.items.filter((n) => n.replaces_ratings === taking),
          }
        : water,
  };
}

/**
 * The notices kept behind "more", as `w:<id>` (a warning) and `n:<id>` (a
 * bathing water notice): past the first `shown`.
 */
export function foldedNotices(
  warnings: WarningsAnswer,
  water: WaterAnswer,
  shown = NOTICES_SHOWN,
): Set<string> {
  return new Set(
    [
      ...(warnings.status === "current" ? warnings.items : []).map(
        (item) => `w:${item.id}`,
      ),
      ...(water.status === "current" ? water.items : []).map(
        (item) => `n:${item.id}`,
      ),
    ].slice(shown),
  );
}

export function SpotNotices({
  part,
  warnings,
  water,
}: {
  part: NoticesPart;
  /** That part's own (`noticesOf`). */
  warnings: WarningsAnswer;
  water: WaterAnswer;
}) {
  const s = styles();
  const [open, setOpen] = useState(false);
  const taking = part === "taking";
  // None that takes the stars is ever folded away.
  const more = taking ? new Set<string>() : foldedNotices(warnings, water);
  const folded = open ? undefined : more;
  const warned = warnings.status === "current" && warnings.items.length > 0;
  const watered = water.status === "current" && water.items.length > 0;
  const title = `notices-title-${part}`;
  return (
    <section className={s.group()} aria-labelledby={title} data-notices={part}>
      <h2 className="sr-only" id={title}>
        {taking ? "Warnings" : "Other warnings and notices"}
      </h2>
      <WarningNotices
        id={`warnings-${part}`}
        warnings={warnings}
        folded={folded}
      />
      <WaterNotices id={`water-${part}`} water={water} folded={folded} />
      {more.size > 0 && (
        <Button
          variant="quiet"
          size="sm"
          className={s.more()}
          aria-expanded={open}
          aria-controls={[
            warned && `warnings-${part}`,
            watered && `water-${part}`,
          ]
            .filter(Boolean)
            .join(" ")}
          data-notices-more
          onClick={() => setOpen((was) => !was)}
        >
          {open ? "Show fewer" : `Show ${more.size} more`}
        </Button>
      )}
    </section>
  );
}
