/**
 * The house rules: what is asked of anyone who posts, in the fewest words that
 * say it. Linked from the rail and from the new-thread dialog. It promises
 * only what the community does (community/api/handlers/moderation.ts).
 */
import { FEATURES } from "../../../shared/web/features";
import { usePageTitle } from "../../../shared/web/usePageTitle";
import { Row, Rows } from "../../../ui";
import { COMMUNITY, PageHead } from "../components/PageHead";

export interface Rule {
  title: string;
  detail: string;
}

export const rules = (market: boolean): Rule[] => [
  {
    title: "Be sound",
    detail: "Talk to people here as you would on the beach.",
  },
  {
    title: "Say what you know, and how you know it",
    detail:
      "People go on the water on advice about conditions and safety. If you are guessing, say so.",
  },
  {
    title: "No advertising",
    detail: market
      ? "Selling your own gear goes in the marketplace."
      : "That includes shops, schools and gear for sale.",
  },
  {
    title: "Keep private things private",
    detail: "No phone numbers, addresses or photos of people who would mind.",
  },
  {
    title: "Report what is wrong",
    detail:
      "Use the flag on a message. Only the site’s team sees the report. They can remove a message, lock a thread or suspend an account.",
  },
];

export function Rules() {
  usePageTitle("House rules", "Community");
  return (
    <>
      <PageHead dateline={COMMUNITY} title="House rules" />
      <Rows>
        {rules(FEATURES.market).map((rule) => (
          <Row key={rule.title} inList {...rule} />
        ))}
      </Rows>
    </>
  );
}
