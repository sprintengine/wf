/**
 * Your session on the chart, at /track: open the GPX file that a watch's app
 * exports, and see where you rode. The file is read in the page and is never
 * sent anywhere or kept.
 */
import { Route } from "lucide-react";
import { Suspense, lazy, useState } from "react";
import { CHART_HREF } from "../../../force5/src/siteNav";
import { useExactTitle } from "../../../shared/web/usePageTitle";
import { TRACK_TITLE } from "../../../site/shared/pageTitle";
import { Empty, FileButton, Figure } from "../../../ui";
import { tv } from "../../../ui/tv";
import { SpotFrame } from "../Frame";
import { readGpx, sessionOf, type Session } from "./track";

const TrackMap = lazy(() => import("./TrackMap"));

const styles = tv({
  slots: {
    page: "flex min-h-0 flex-1 flex-col gap-3 pt-3 pb-safe-4",
    head: "flex flex-wrap items-center gap-x-5 gap-y-2",
    day: "m-0 text-prose font-semibold text-ink",
    // Under the day on a phone, beside it on a wide window.
    figures:
      "order-last flex w-full items-baseline gap-5 wide:order-none wide:w-auto",
    other: "ml-auto wide:order-last",
  },
});

const day = new Intl.DateTimeFormat("en-IE", {
  weekday: "short",
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Dublin",
});

function length(minutes: number) {
  const hours = Math.floor(minutes / 60);
  return hours ? `${hours} h ${minutes % 60}` : String(minutes);
}

export default function TrackPage() {
  useExactTitle(TRACK_TITLE);
  const s = styles();
  const [session, setSession] = useState<Session | null>(null);
  const [failed, setFailed] = useState(false);

  const open = async (file: File) => {
    const read = sessionOf(readGpx(await file.text()));
    setFailed(!read);
    if (read) setSession(read);
  };

  const file = {
    accept: ".gpx,application/gpx+xml,application/xml,text/xml",
    onFiles: ([chosen]: File[]) => void open(chosen),
  };

  return (
    <SpotFrame back={CHART_HREF} fill>
      <main className={s.page()}>
        {session && !failed ? (
          <>
            <div className={s.head()}>
              <h1 className={s.day()}>{day.format(session.start)}</h1>
              <FileButton {...file} className={s.other()} size="sm">
                Open another
              </FileButton>
              <div className={s.figures()}>
                <Figure value={session.km.toFixed(1)} unit="km" />
                <Figure value={length(session.minutes)} unit="min" />
                {session.topKnots !== null && (
                  <Figure
                    value={session.topKnots.toFixed(1)}
                    unit="kn top speed"
                  />
                )}
              </div>
            </div>
            <Suspense fallback={null}>
              <TrackMap session={session} />
            </Suspense>
          </>
        ) : (
          <Empty
            as="h1"
            title={
              failed ? "This file has no track in it" : "See where you rode"
            }
            alert={failed}
            icon={<Route size={24} strokeWidth={1.75} />}
            actions={
              <FileButton {...file} variant="primary">
                Choose a file
              </FileButton>
            }
          >
            In Garmin Connect on a computer, open your session and choose Export
            to GPX. The file stays on your device.
          </Empty>
        )}
      </main>
    </SpotFrame>
  );
}
