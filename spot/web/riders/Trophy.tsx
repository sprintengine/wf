/** A cup, for a place on a leaderboard: gold, silver or bronze, its number on it. */
import { tv } from "../../../ui/tv";

const styles = tv({
  slots: { base: "shrink-0", number: "fill-face-ink font-body font-bold" },
  variants: {
    place: {
      1: { base: "text-medal-gold" },
      2: { base: "text-medal-silver" },
      3: { base: "text-medal-bronze" },
    },
    size: { md: { base: "size-12" }, lg: { base: "size-16" } },
  },
  defaultVariants: { size: "md" },
});

/** Decoration: the place is always written beside it. */
export function Trophy({
  place,
  size,
  className,
}: {
  place: number;
  size?: "md" | "lg";
  className?: string;
}) {
  const s = styles({ place: place as 1 | 2 | 3, size });
  return (
    <svg viewBox="0 0 48 48" className={s.base({ className })} aria-hidden>
      <path
        d="M12 10H5.5c0 8 3 12.5 9 13.5M36 10h6.5c0 8-3 12.5-9 13.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="3.5"
        strokeLinecap="round"
      />
      <path
        d="M11 5h26v11.5C37 25 31.5 30 24 30S11 25 11 16.5ZM21.5 29h5v7h-5ZM14 38.5a3 3 0 0 1 3-3h14a3 3 0 0 1 3 3V43H14Z"
        fill="currentColor"
      />
      <text
        x="24"
        y="21.5"
        textAnchor="middle"
        fontSize="14"
        className={s.number()}
      >
        {place}
      </text>
    </svg>
  );
}
