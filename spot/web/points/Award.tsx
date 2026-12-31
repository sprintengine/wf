/** The points a rider has just earned, arriving. */
import { levelOf } from "../../../points/shared/types";
import { LevelMark } from "../../../ui";
import { tv } from "../../../ui/tv";
import { ClimbBar, levelName } from "./ClimbBar";

const styles = tv({
  slots: {
    base: "grid justify-items-center gap-4 pt-4 pb-6 text-center",
    points:
      "animate-points-in font-display text-award font-semibold tracking-tight text-chart-magenta italic motion-reduce:animate-none",
    words: "m-0 text-prose text-ink-2",
  },
});

export function Award({
  earned,
  points,
  children,
}: {
  earned: number;
  /** Every point they have, these included. */
  points: number;
  children: string;
}) {
  const s = styles();
  const level = levelOf(points);
  const risen = levelOf(points - earned) !== level;
  return (
    <div role="status" data-award={earned}>
      <div className={s.base()}>
        <LevelMark level={level} size={136} decorative arriving />
        {earned > 0 && <span className={s.points()}>+{earned}</span>}
        <p className={s.words()}>
          {risen ? `You’re now a ${levelName(level)}` : children}
        </p>
      </div>
      <ClimbBar points={points} earned={earned} />
    </div>
  );
}
