/** How far a rider is from their level to the next. */
import type { CSSProperties, ReactNode } from "react";
import { climbOf } from "../../../points/shared/types";
import { Card, LevelMark, levels, type Level } from "../../../ui";
import { tv } from "../../../ui/tv";

const styles = tv({
  slots: {
    base: "grid gap-3.5",
    ends: "flex items-center justify-between gap-3 text-prose font-semibold",
    end: "flex items-center gap-2.5",
    next: "text-ink-muted",
    bar: "h-2 overflow-hidden rounded-full bg-raised",
    done: "h-full rounded-full bg-ink",
    foot: "flex min-h-control-sm items-center justify-between gap-3 text-body text-ink-muted",
  },
  variants: {
    // Just moved on.
    fresh: {
      true: {
        done: "animate-climb bg-chart-magenta motion-reduce:animate-none",
      },
    },
  },
});

const percent = (share: number) => `${Math.max(2, Math.round(share * 100))}%`;
export const levelName = (id: Level) =>
  levels.find(({ level }) => level === id)!.name;
export const pointsWords = (n: number) =>
  `${n.toLocaleString("en-IE")} ${n === 1 ? "point" : "points"}`;

export function ClimbBar({
  points,
  earned = 0,
  children,
}: {
  points: number;
  /** How many of them have only now come in. */
  earned?: number;
  /** Right of what is left to go. */
  children?: ReactNode;
}) {
  const s = styles({ fresh: earned > 0 });
  const { level, next, share } = climbOf(points);
  const was = climbOf(points - earned);
  const from = was.level === level ? was.share : 0;
  return (
    <Card className={s.base()} data-climb>
      <div className={s.ends()}>
        <span className={s.end()}>
          <LevelMark level={level} decorative />
          {levelName(level)}
        </span>
        {next && (
          <span className={s.end({ className: s.next() })}>
            {levelName(next.level)}
            <LevelMark level={next.level} decorative />
          </span>
        )}
      </div>
      <div className={s.bar()} aria-hidden="true">
        <div
          className={s.done()}
          style={
            {
              width: percent(share),
              "--climb-from": percent(from),
            } as CSSProperties
          }
        />
      </div>
      {(next || children) && (
        <div className={s.foot()}>
          <span>{next && `${pointsWords(next.toGo)} to go`}</span>
          {children}
        </div>
      )}
    </Card>
  );
}
