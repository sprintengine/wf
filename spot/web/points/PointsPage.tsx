/** How points work, at /points: a bundle of its own in the spot pages' frame. */
import { CHART_HREF } from "../../../force5/src/siteNav";
import { COMMENTS_A_DAY, LEVELS, WORTH } from "../../../points/shared/types";
import { FEATURES } from "../../../shared/web/features";
import { useExactTitle } from "../../../shared/web/usePageTitle";
import { POINTS_TITLE } from "../../../site/shared/pageTitle";
import { Card, Heading, LevelMark } from "../../../ui";
import { tv } from "../../../ui/tv";
import { SpotFrame } from "../Frame";
import { levelName, pointsWords } from "./ClimbBar";

const styles = tv({
  slots: {
    page: "mx-auto grid w-full max-w-page content-start gap-5 pt-7 pb-12 max-sm:pt-5",
    quiet: "m-0 text-prose text-ink-muted",
    detail: "text-body text-ink-muted",
    levels:
      "m-0 grid list-none grid-cols-2 gap-3.5 p-0 sm:grid-cols-3 wide:grid-cols-6",
    level: "grid h-full justify-items-start gap-1",
    mark: "mb-3 justify-self-center",
    ways: "m-0 grid list-none p-0",
    way: "grid grid-cols-4 items-baseline gap-x-4 gap-y-0.5 border-0 border-t border-line py-3 text-prose first:border-t-0 wide:grid-cols-5",
    what: "col-span-3 wide:col-span-2",
    pays: "text-right font-semibold tabular-nums wide:text-left",
    counts: "col-span-4 text-ink-2 max-wide:text-body wide:col-span-2",
  },
});

const WAYS: readonly [string, number, string][] = [
  ["Leave a comment", WORTH.comment, `Up to ${COMMENTS_A_DAY} a day`],
  ["Somebody upvotes your comment", WORTH.upvote, "One for each person"],
  ...(FEATURES.sessions
    ? ([["Save an activity", WORTH.activity, "Once a day"]] satisfies [
        string,
        number,
        string,
      ][])
    : []),
  ["Rate the conditions", WORTH.rating, "Once a day at each spot"],
  [
    "Video of the conditions",
    WORTH.video.conditions,
    "With when and where you filmed it",
  ],
  ["Another webcam", WORTH.anotherWebcam, "Each one after your first"],
  [
    "Webcam on a grey day",
    WORTH.video["webcam-grey"],
    "Your first, under cloud",
  ],
  [
    "Add a webcam",
    WORTH.video.webcam,
    "Your first, level and wide, by day, nobody in it",
  ],
];

export default function PointsPage() {
  useExactTitle(POINTS_TITLE);
  const s = styles();
  return (
    <SpotFrame back={CHART_HREF}>
      <main className={s.page()}>
        <Heading level="page">How points work</Heading>
        <ol className={s.levels()} aria-label="The levels">
          {LEVELS.map(({ level, from }) => (
            <li key={level}>
              <Card className={s.level()}>
                <LevelMark
                  className={s.mark()}
                  level={level}
                  size={56}
                  decorative
                />
                <strong>{levelName(level)}</strong>
                <span className={s.detail()}>
                  {from ? pointsWords(from) : "When you join"}
                </span>
              </Card>
            </li>
          ))}
        </ol>
        <Card>
          <ul className={s.ways()} aria-label="What earns points">
            {WAYS.map(([what, points, counts]) => (
              <li key={what} className={s.way()}>
                <strong className={s.what()}>{what}</strong>
                <span className={s.pays()}>{points}</span>
                <span className={s.counts()}>{counts}</span>
              </li>
            ))}
          </ul>
        </Card>
        <p className={s.quiet()}>Videos count once we have checked them.</p>
      </main>
    </SpotFrame>
  );
}
