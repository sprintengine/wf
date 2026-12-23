/**
 * The EPA's bathing water notices on a spot's page: each one standing at a
 * bathing water near the place, in the kit's notice card (ui/Notice.tsx): the
 * restriction as the council wrote it for a title, when it applies, "now"
 * while it does, and what it does to the stars; the cause, the bathing water,
 * how far it is and the council's notice under the chevron. A prohibition or
 * advice against bathing takes the stars (the `water` square), any other
 * notice leaves them (`water-advice`); force5/src/waterQuality.ts has the
 * rule, the MCP's `spotForecast` the notices. Nothing is shown with none, or
 * none checked.
 */
import { BEACHES_PAGE } from "../../force5/src/waterQuality";
import type { WaterAnswer, WaterItem } from "../../mcp/api/waterQuality";
import { Link, Notice } from "../../ui";
import { noticeListStyles } from "./Warnings";
import * as spotCopy from "../../copy/spot";
import { fill } from "../../copy/fillNodes";
import { say } from "../../copy/fill";

/** "Bathing is prohibited at Portmarnock, Velvet Strand Beach". */
export const noticeWords = (item: Pick<WaterItem, "restriction" | "beach">) =>
  say(spotCopy.restrictionAtBeach, {
    restriction: item.restriction,
    beach: item.beach,
  });

/**
 * The restriction in two or three words, where it stands in for the stars
 * (the Your stars card): "Swimming banned", "Advice not to swim".
 */
export function restrictionShort(item: Pick<WaterItem, "restriction">) {
  const words = item.restriction.toLowerCase();
  if (/prohibit/.test(words)) return spotCopy.swimmingBanned;
  if (/advi[cs]e/.test(words)) return spotCopy.adviceNotToSwim;
  return spotCopy.swimmingRestricted;
}

/**
 * The notices, a card each; those in `folded` kept for the group's "more"
 * (Notices.tsx). Null with none, or none checked.
 */
export function WaterNotices({
  water,
  folded,
}: {
  water: WaterAnswer;
  folded?: ReadonlySet<string>;
}) {
  const s = noticeListStyles();
  if (water.status !== "current" || !water.items.length) return null;
  return (
    <ul
      className={s.list()}
      id="water-quality"
      data-water-quality
      hidden={water.items.every((item) => folded?.has(`n:${item.id}`))}
    >
      {water.items.map((item) => (
        <li
          key={item.id}
          data-water-notice={item.replaces_ratings ? "replaces" : "beside"}
          hidden={folded?.has(`n:${item.id}`)}
        >
          <Notice
            level={item.replaces_ratings ? "water" : "water-advice"}
            compact
            aside={
              <>
                {fill(spotCopy.epaCCBY40BeachesIe, {
                  beachesIe: (
                    <Link href={BEACHES_PAGE}>{spotCopy.beachesIe}</Link>
                  ),
                })}
              </>
            }
            title={item.restriction}
            detailsLabel={`Details of the notice: ${item.restriction}, at ${item.beach}`}
            details={
              <p className={s.line()}>
                {item.cause && `${item.cause}. `}
                {item.beach}
                {item.km !== undefined &&
                  say(spotCopy.distanceKmAway, {
                    distance: item.km.toFixed(1),
                  })}
                {item.notice && (
                  <>
                    {" · "}
                    <Link href={item.notice}>{spotCopy.theCouncilsNotice}</Link>
                  </>
                )}
              </p>
            }
          >
            {item.when}
            {item.in_force_now && spotCopy.now}
            {" · "}
            {item.replaces_ratings ? (
              <strong className={s.effect()}>
                {spotCopy.noStarsWhileItLasts}
              </strong>
            ) : (
              spotCopy.doesNotChangeTheStars
            )}
          </Notice>
        </li>
      ))}
    </ul>
  );
}
