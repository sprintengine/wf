/**
 * Your session on the chart, at /track: open the GPX file that a watch's app
 * exports, and see where you rode. The file is read in the page and is never
 * sent anywhere or kept.
 */
import { Suspense, lazy, useState } from "react";
import { CHART_HREF } from "../../../force5/src/siteNav";
import { useExactTitle } from "../../../shared/web/usePageTitle";
import { TRACK_TITLE } from "../../../site/shared/pageTitle";
import { Card, Empty, FileButton, Figure } from "../../../ui";
import { tv } from "../../../ui/tv";
import { SpotFrame } from "../Frame";
import { SPEED_BANDS, readGpx, sessionOf, type Session } from "./track";

const TrackMap = lazy(() => import("./TrackMap"));

const styles = tv({
  slots: {
    page: "flex min-h-0 flex-1 flex-col gap-3 pt-3 pb-safe-4",
    head: "flex flex-wrap items-center gap-x-5 gap-y-2",
    day: "m-0 text-prose font-semibold text-ink",
    // Under the day on a phone, beside it on a wide window.
    figures:
      "order-last m-0 flex w-full gap-8 wide:order-none wide:w-auto wide:pl-3",
    name: "text-body text-ink-muted",
    amount: "m-0 pt-0.5",
    chart: "relative flex min-h-0 flex-1 flex-col",
    // At the top, clear of the chart’s credit along the foot of a phone.
    key: "absolute top-3 left-3 flex items-center gap-4 px-3 py-2 text-label text-ink",
    band: "flex items-center gap-1.5 whitespace-nowrap tabular-nums",
    stroke: "h-1 w-5 rounded-full",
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

/** The session's figures, each under its name. */
const figures = ({ km, minutes, topKnots }: Session) =>
  [
    ["Distance", km.toFixed(1), "km"],
    ["Time", length(minutes), "min"],
    ...(topKnots === null
      ? []
      : [["Top speed", topKnots.toFixed(1), "kn"] as const]),
  ] as const;

/** The key to the line: each colour, and the speeds it is drawn at. */
const bands = (top: number) =>
  ["bg-ink-muted", "bg-ink", "bg-chart-magenta"].map((colour, i) => {
    const edge = (n: number) => Math.round((top * n) / SPEED_BANDS);
    return [
      colour,
      `${edge(i)}–${edge(i + 1)}${i === SPEED_BANDS - 1 ? " kn" : ""}`,
    ] as const;
  });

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

  const drawn = session !== null && !failed;
  return (
    <SpotFrame back={CHART_HREF} fill={drawn} bleed={!drawn}>
      <main className={drawn ? s.page() : undefined}>
        {session && drawn ? (
          <>
            <div className={s.head()}>
              <h1 className={s.day()}>{day.format(session.start)}</h1>
              <FileButton {...file} className={s.other()} size="sm">
                Open another
              </FileButton>
              <dl className={s.figures()}>
                {figures(session).map(([name, value, unit]) => (
                  <div key={name}>
                    <dt className={s.name()}>{name}</dt>
                    <dd className={s.amount()}>
                      <Figure value={value} unit={unit} />
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
            <Suspense fallback={null}>
              <div className={s.chart()}>
                <TrackMap session={session} />
                {session.topKnots !== null && (
                  <Card kind="float" className={s.key()}>
                    {bands(session.topKnots).map(([colour, speeds]) => (
                      <span key={speeds} className={s.band()}>
                        <span className={s.stroke({ className: colour })} />
                        {speeds}
                      </span>
                    ))}
                  </Card>
                )}
              </div>
            </Suspense>
          </>
        ) : (
          <Empty
            as="h1"
            wide
            title={
              failed ? "This file has no track in it" : "See where you rode"
            }
            alert={failed}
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
