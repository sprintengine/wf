/** A session's route on the chart, in its speeds, and its figures. */
import { Suspense, lazy } from "react";
import type { SavedSession, SharedLine } from "../../../sessions/shared/types";
import { allFigures, bandSpeeds } from "../../../sessions/shared/words";
import { Figure, Skeleton } from "../../../ui";
import { tv } from "../../../ui/tv";

const TrackMap = lazy(() => import("../track/TrackMap"));

const styles = tv({
  slots: {
    chart: "relative flex h-80 flex-col max-wide:h-64",
    waiting: "h-full w-full",
    key: "m-0 flex flex-wrap gap-4 text-label text-ink-2 tabular-nums",
    band: "flex items-center gap-1.5",
    stroke: "h-1 w-5 rounded-full",
    figures: "m-0 grid grid-cols-specs gap-x-6 gap-y-4",
    name: "text-body text-ink-muted",
    amount: "m-0 pt-0.5",
  },
});

const COLOURS = ["bg-ink-muted", "bg-ink", "bg-chart-magenta"];

export function SessionRide({
  session,
  lines,
}: {
  session: SavedSession;
  /** Null until they are read. */
  lines: SharedLine[] | null;
}) {
  const s = styles();
  return (
    <>
      <div className={s.chart()}>
        <Suspense fallback={<Skeleton className={s.waiting()} />}>
          {lines ? (
            <TrackMap
              frame={lines}
              drawing={{ lines, start: null }}
              label="The activity on the chart"
            />
          ) : (
            <Skeleton className={s.waiting()} />
          )}
        </Suspense>
      </div>
      {session.topKnots !== null && (
        <p className={s.key()} aria-label="Speeds on the route">
          {bandSpeeds(session.topKnots).map((speeds, i) => (
            <span key={speeds} className={s.band()}>
              <span className={s.stroke({ className: COLOURS[i] })} />
              {speeds}
            </span>
          ))}
        </p>
      )}
      <dl className={s.figures()}>
        {allFigures(session).map(([name, value, unit]) => (
          <div key={name}>
            <dt className={s.name()}>{name}</dt>
            <dd className={s.amount()}>
              <Figure value={value} unit={unit} />
            </dd>
          </div>
        ))}
      </dl>
    </>
  );
}
