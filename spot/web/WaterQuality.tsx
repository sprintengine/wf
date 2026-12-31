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

/** "Bathing is prohibited at Portmarnock, Velvet Strand Beach". */
export const noticeWords = (item: Pick<WaterItem, "restriction" | "beach">) =>
  `${item.restriction} at ${item.beach}`;

/**
 * The restriction in two or three words, where it stands in for the stars
 * (the Your stars card): "Swimming banned", "Advice not to swim".
 */
export function restrictionShort(item: Pick<WaterItem, "restriction">) {
  const words = item.restriction.toLowerCase();
  if (/prohibit/.test(words)) return "Swimming banned";
  if (/advi[cs]e/.test(words)) return "Advice not to swim";
  return "Swimming restricted";
}

/**
 * The notices, a card each; those in `folded` kept for the group's "more"
 * (Notices.tsx). Null with none, or none checked.
 */
export function WaterNotices({
  water,
  id,
  folded,
}: {
  water: WaterAnswer;
  /** The list's own id: "more" names it. */
  id: string;
  folded?: ReadonlySet<string>;
}) {
  const s = noticeListStyles();
  if (water.status !== "current" || !water.items.length) return null;
  return (
    <ul
      className={s.list()}
      id={id}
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
            title={item.restriction}
            detailsLabel={`Details of the notice: ${item.restriction}, at ${item.beach}`}
            details={
              <div className={s.more()}>
                <p className={s.line()}>
                  {item.cause && `${item.cause}. `}
                  {item.beach}
                  {item.km !== undefined && `, ${item.km.toFixed(1)} km away`}
                  {item.notice && (
                    <>
                      {" · "}
                      <Link href={item.notice}>The council&rsquo;s notice</Link>
                    </>
                  )}
                </p>
                <p className={s.source()}>
                  From the EPA (CC BY 4.0),{" "}
                  <Link href={BEACHES_PAGE}>beaches.ie</Link>
                </p>
              </div>
            }
          >
            {item.when}
            {item.replaces_ratings && (
              <>
                {" · "}
                <strong className={s.effect()}>no stars while it lasts</strong>
              </>
            )}
          </Notice>
        </li>
      ))}
    </ul>
  );
}
