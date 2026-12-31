/**
 * Met Éireann's warnings on a spot's page: every one in force or still to
 * come at the place, each in the kit's notice card (ui/Notice.tsx): the
 * level's colour, a plain title that says the level in words ("Orange wind
 * warning for Kerry"), its validity, and whether it
 * takes the stars, with Met Éireann's kind, areas and words, and the credit
 * its licence asks for, under the chevron, under the wind and the waves (./Notices.tsx). A stormy day can
 * bring four or five, so each is kept to a line. Where an orange or red one
 * takes an hour's stars, the hour shows its mark instead (force5/src/warnings.ts
 * has the rule, the MCP's `spotForecast` the warnings). Nothing here is shown
 * when the warnings could not be checked.
 */
import {
  levelLabel,
  MET_WARNINGS_PAGE,
  validityText,
  warningKind,
} from "../../force5/src/warnings";
import {
  MET_OFFICE_DISCLAIMER,
  MET_OFFICE_WARNINGS_PAGE,
  metOfficeCredit,
} from "../../force5/src/ukWarnings";
import type { WarningItem, WarningsAnswer } from "../../mcp/api/warnings";
import { Link, Notice } from "../../ui";
import { tv } from "../../ui/tv";

export const noticeListStyles = tv({
  slots: {
    list: "m-0 grid list-none gap-1.5 p-0",
    effect: "font-medium text-ink",
    line: "m-0",
    more: "grid gap-1",
    // Whose words they are, last under the chevron.
    source: "m-0 text-ink-muted",
  },
});

/**
 * Met Éireann's headline without the "Status Yellow - " it opens with: the
 * title says the level in its own words. A headline that names another level
 * than its own, or nothing after it, is left as issued.
 */
export function headlineText(
  item: Pick<WarningItem, "level" | "headline">,
): string {
  const status = new RegExp(`^\\s*status\\s+${item.level}\\s*[-–—:]\\s*`, "i");
  const rest = item.headline.replace(status, "");
  return rest.trim() ? rest : item.headline;
}

/**
 * The notice's title, the level in words and then the headline:
 * "Orange wind warning for Kerry", "Yellow small craft warning for all
 * coasts of Ireland". Met Éireann capitalises the kind ("Small Craft
 * warning"); the words up to "warning" are put in sentence case, the places
 * after it left as written.
 */
export function warningTitle(
  item: Pick<WarningItem, "level" | "headline"> &
    Partial<Pick<WarningItem, "issuer">>,
): string {
  const rest = headlineText(item).trim();
  if (/^status\b/i.test(rest)) return rest;
  const level = levelLabel(item.level, item.issuer);
  if (rest.toLowerCase().startsWith(`${level.toLowerCase()} `)) return rest;
  const kind = rest.match(/^(.*?\bwarning)\b(.*)$/i);
  const words = kind
    ? kind[1].toLowerCase() + kind[2]
    : rest.charAt(0).toLowerCase() + rest.slice(1);
  return `${level} ${words}`;
}

/** "Orange wind warning", "Yellow small craft warning (marine)". */
export const warningName = (
  item: Pick<WarningItem, "level" | "type" | "marine"> &
    Partial<Pick<WarningItem, "issuer">>,
) =>
  `${levelLabel(item.level, item.issuer)} ${warningKind(item).toLowerCase()} warning${item.marine ? " (marine)" : ""}`;

/**
 * When a warning applies, in Irish time, as the second line says it:
 * "Mon 14 Sept, 13:00" to "16:00" the same day, or to "Tue 15 Sept, 10:00".
 */
export function warningWhen(item: Pick<WarningItem, "onset" | "expiry">): {
  onset: string;
  expiry: string;
} {
  const [from, to] = validityText({
    onset: Date.parse(item.onset),
    expiry: Date.parse(item.expiry),
  })
    .split(" – ")
    .map((part) => {
      const at = part.match(/^(.*) (\d{2}:\d{2})$/);
      return at ? { day: at[1], time: at[2] } : { day: part, time: "" };
    });
  const say = ({ day, time }: { day: string; time: string }) =>
    time ? `${day}, ${time}` : day;
  return {
    onset: say(from),
    expiry: from.day === to.day && to.time ? to.time : say(to),
  };
}

/**
 * The warnings, a notice each; those in `folded` kept for the group's "more"
 * (Notices.tsx). Null with none, or none checked.
 */
export function WarningNotices({
  warnings,
  id,
  folded,
}: {
  warnings: WarningsAnswer;
  /** The list's own id: "more" names it. */
  id: string;
  folded?: ReadonlySet<string>;
}) {
  const s = noticeListStyles();
  if (warnings.status !== "current" || !warnings.items.length) return null;
  return (
    <ul
      className={s.list()}
      id={id}
      data-warnings
      hidden={warnings.items.every((item) => folded?.has(`w:${item.id}`))}
    >
      {warnings.items.map((item) => {
        const when = warningWhen(item);
        return (
          <li
            key={item.id}
            data-warning={item.level}
            hidden={folded?.has(`w:${item.id}`)}
          >
            <Notice
              level={item.level}
              compact
              title={
                <>
                  {/* On a phone the kind and its level, the coast it names
                      under the chevron, so each stays a single line. */}
                  <span className="wide:hidden">
                    {warningName({ ...item, marine: false })}
                  </span>
                  <span className="hidden wide:inline" data-warning-headline>
                    {warningTitle(item)}
                  </span>
                </>
              }
              detailsLabel={`Details of the ${warningTitle(item).charAt(0).toLowerCase()}${warningTitle(item).slice(1)}`}
              details={
                <div className={s.more()}>
                  <p className={s.line({ className: "wide:hidden" })}>
                    {warningTitle(item)}
                  </p>
                  <p className={s.line()}>
                    {warningKind(item)} warning
                    {item.marine ? " (marine)" : ""}
                    {item.areas.length > 0 && `: ${item.areas.join(", ")}`}
                  </p>
                  {item.description
                    .split("\n")
                    .filter((line) => line.trim())
                    .map((line, index) => (
                      <p key={index} className={s.line()}>
                        {line}
                      </p>
                    ))}
                  <p className={s.source()}>
                    {item.issuer === "met-office" ? (
                      <>
                        {metOfficeCredit(new Date(item.issued).getFullYear())}.
                        Issued{" "}
                        {
                          validityText({
                            onset: Date.parse(item.issued),
                            expiry: Date.parse(item.issued),
                          }).split(" – ")[0]
                        }
                        .{" "}
                        <Link href={MET_OFFICE_WARNINGS_PAGE}>
                          The Met Office’s warnings
                        </Link>
                        . {MET_OFFICE_DISCLAIMER}
                      </>
                    ) : (
                      <>
                        Issued by Met Éireann (CC BY 4.0),{" "}
                        <Link href={MET_WARNINGS_PAGE}>met.ie</Link>
                      </>
                    )}
                  </p>
                </div>
              }
            >
              <time dateTime={item.onset}>{when.onset}</time> to{" "}
              <time dateTime={item.expiry}>{when.expiry}</time>
              {item.replaces_ratings && (
                <>
                  {" · "}
                  <strong className={s.effect()}>
                    no stars at these times
                  </strong>
                </>
              )}
            </Notice>
          </li>
        );
      })}
    </ul>
  );
}
