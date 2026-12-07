/**
 * The site's missing page, for an address nothing answers: the usual top bar,
 * the search in it, one line and the two ways on. The same state the market's
 * and the community's missing pages draw (ui/Empty.tsx), so a wrong link looks
 * the same wherever it lands, in the rider's own theme.
 */
import { Link2Off } from "lucide-react";
import { CHART_HREF, FINDER_HREF } from "../../force5/src/siteNav";
import { MISSING_PAGE_TITLE } from "../../site/shared/pageTitle";
import { useExactTitle } from "../../shared/web/usePageTitle";
import { Button, Empty } from "../../ui";
import { SpotFrame } from "./Frame";

export default function MissingPage() {
  useExactTitle(MISSING_PAGE_TITLE);
  return (
    <SpotFrame back={CHART_HREF}>
      <main>
        <Empty
          as="h1"
          title="That page does not exist"
          // A broken link. Not the compass: that is the direction's glyph
          // (shared/web/readingGlyphs.tsx).
          icon={<Link2Off size={24} strokeWidth={1.75} />}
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
