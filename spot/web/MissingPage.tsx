/**
 * The site's missing page, for an address nothing answers: the usual top bar,
 * the sea and its wave, one line, the spots with the most stars today and the two
 * ways on. The same state the market's and the community's missing pages draw (ui/Empty.tsx), so a wrong link looks
 * the same wherever it lands, in the rider's own theme.
 */
import { CHART_HREF, FINDER_HREF } from "../../force5/src/siteNav";
import { MISSING_PAGE_TITLE } from "../../site/shared/pageTitle";
import { useExactTitle } from "../../shared/web/usePageTitle";
import { BestToday } from "../../shared/web/BestToday";
import { Button, Empty } from "../../ui";
import { SpotFrame } from "./Frame";

export default function MissingPage() {
  useExactTitle(MISSING_PAGE_TITLE);
  return (
    <SpotFrame back={CHART_HREF} bleed>
      <main>
        <Empty
          as="h1"
          wide
          instead={<BestToday />}
          title="That page does not exist"
          actions={
            <>
              <Button variant="primary" href={FINDER_HREF}>
                Spot finder
              </Button>
              <Button variant="quiet" href={CHART_HREF}>
                Chart
              </Button>
            </>
          }
        >
          <p className="m-0">The link may be old or mistyped.</p>
        </Empty>
      </main>
    </SpotFrame>
  );
}
