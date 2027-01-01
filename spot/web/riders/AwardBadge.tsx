/** The badge of an award (sessions/shared/badge.ts), as tall as its class says. */
import { useId } from "react";
import { badgeOf, type Shape } from "../../../sessions/shared/badge";
import type { Award } from "../../../sessions/shared/types";

const drawn = (shapes: readonly Shape[]) =>
  shapes.map(({ path, colour, width, alpha }, i) =>
    width ? (
      <path
        key={i}
        d={path}
        fill="none"
        stroke={colour}
        strokeWidth={width}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    ) : (
      <path key={i} d={path} fill={colour} fillOpacity={alpha} />
    ),
  );

/** Decoration: what it is for is always written beside it. */
export function AwardBadge({
  award,
  className,
}: {
  award: Pick<Award, "board" | "period">;
  className?: string;
}) {
  const id = useId();
  const { width, height, under, scene, circle, over, mark } = badgeOf(award);
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className={className}
      aria-hidden="true"
      data-award={`${award.board} ${award.period}`}
    >
      <clipPath id={id}>
        <circle cx={circle.x} cy={circle.y} r={circle.r} />
      </clipPath>
      {drawn(under)}
      <g clipPath={`url(#${id})`}>{drawn(scene)}</g>
      {drawn(over)}
      <text
        x={mark.x}
        y={mark.y}
        textAnchor="middle"
        fontSize={mark.size}
        fill={mark.colour}
        className="font-body font-bold"
      >
        {mark.text}
      </text>
    </svg>
  );
}
