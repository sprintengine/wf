import { tv, type VariantProps } from "./tv";

/*
 * An hour's stars, as the chart draws them: solid for the stars that the hour
 * gets for this rider, an outline for each star that the gusts or the shore took away, and a
 * small dot for each of the five it does not reach. Shape carries the
 * difference. The dark is not rated: an empty slot of the same width, so a
 * row of hours stays in line.
 *
 * The solid stars are in the stars' own colours, by how many the hour earns
 * (ui/theme.css `stars-1` … `stars-5`): wherever stars are drawn, a count of
 * them has the one colour it has on the map's lights, the spot finder's cards
 * and the chart's row of stars (the owner's ruling of 2026-11-01). On an ink
 * fill (`tone: "inverse"`) they stay the fill's own ink, and so does a
 * rating that is not a rider's stars (`inked`: a seller's, in the market),
 * since those colours mean the riding stars and nothing else.
 *
 * `coloured` is the spot finder's way (ruling of 2026-10-25): the rest of
 * the five outlined rather than dotted, and the potential not drawn.
 */
export const starGlyphsStyles = tv({
  slots: {
    base: "inline-block shrink-0 overflow-visible align-middle",
    solid: "fill-current",
    faded: "fill-none stroke-current opacity-50",
    dot: "fill-current opacity-25",
    // The rest of the five as whole stars, faint, where there is room to read
    // a rating as five stars (`rest: "faint"`).
    unlit: "fill-line",
    // The coloured way: the earned stars in their colour with a faint ink
    // edge, the rest of the five outlined in ink, fainter still with none.
    earned: "stroke-ink/55",
    rest: "fill-none stroke-ink/45",
    none: "fill-none stroke-ink/25",
  },
  variants: {
    // Whatever the text around it is, by default.
    tone: {
      ink: { base: "text-ink" },
      // On an ink fill: a selected column, a light.
      inverse: { base: "text-ink-inverse", unlit: "fill-line-strong" },
      // The best of the week, where magenta marks it.
      magenta: { base: "text-chart-magenta" },
    },
  },
});

/**
 * The stars' own colours, by how many (ui/theme.css `stars-1` … `stars-5`):
 * written out whole so the theme's scan finds each class.
 */
const STAR_FILL = [
  "",
  "fill-stars-1",
  "fill-stars-2",
  "fill-stars-3",
  "fill-stars-4",
  "fill-stars-5",
] as const;

/**
 * The wave stars' own colours, a leaf green pale to deep
 * (ui/theme.css `wave-stars-1` … `wave-stars-5`, force5/src/waveStars.ts).
 */
const WAVE_FILL = [
  "",
  "fill-wave-stars-1",
  "fill-wave-stars-2",
  "fill-wave-stars-3",
  "fill-wave-stars-4",
  "fill-wave-stars-5",
] as const;

/** The chart's star, a five-point at radius 5 round the origin. */
const STAR =
  "M0,-5 L1.47,-2.02 4.76,-1.55 2.38,0.77 2.94,4.05 0,2.5 -2.94,4.05 -2.38,0.77 -4.76,-1.55 -1.47,-2.02Z";

/**
 * "3 of 5 stars, 4 on the wind alone", or "No stars at night"; the waves'
 * "3 of 5 wave stars, 4 on the swell alone".
 */
export function starsLabel(
  stars: number | null,
  potential?: number,
  waves = false,
): string {
  if (stars == null) return "No stars at night";
  const pot = Math.max(potential ?? stars, stars);
  return (
    `${stars} of 5 ${waves ? "wave stars" : "stars"}` +
    (pot > stars ? `, ${pot - stars} taken off` : "")
  );
}

export type StarGlyphsProps = VariantProps<typeof starGlyphsStyles> & {
  /** Solid stars, 0 to 5. Null for a dark hour, which is not rated. */
  stars: number | null;
  /** What the wind alone would give: the outlines after the solid ones. */
  potential?: number;
  /** Pixels per star. */
  size?: number;
  /**
   * `"five"` draws all five places, dots where the hour falls short: the
   * chart's way, and the default. `"potential"` stops at the last outline,
   * for a cell too narrow to hold five.
   */
  slots?: "five" | "potential";
  /**
   * The stars in their own colours, by how many the hour gets (pale pink
   * for one to deep magenta for five), and the rest of the five outlined in
   * ink rather than dotted: the spot finder's cards, and only there for now.
   * The potential is not drawn.
   */
  coloured?: boolean;
  /**
   * How the stars an hour falls short of are drawn, with all five places: a
   * `"dot"` each, the chart's way and the default, or a `"faint"` star.
   */
  rest?: "dot" | "faint";
  /** Not a rider's stars (a seller's rating): the solid stars in ink. */
  inked?: boolean;
  /**
   * The wave stars (force5/src/waveStars.ts), not the wind's: the solid ones
   * in the wave stars' green, and said as wave stars.
   */
  waves?: boolean;
  /**
   * What a screen reader hears. `starsLabel` by default. An empty string says
   * the words are already beside it (a button that names the day's stars):
   * the stars are then decoration, hidden, not an image with no name.
   */
  label?: string;
  className?: string;
};

export function StarGlyphs({
  stars,
  potential,
  size = 12,
  slots = "five",
  tone,
  coloured = false,
  inked = false,
  rest = "dot",
  waves = false,
  label,
  className,
}: StarGlyphsProps) {
  const styles = starGlyphsStyles({ tone });
  const fill = waves ? WAVE_FILL : STAR_FILL;
  // The mockup's 2px at 12px, and 1px at the dock's 10px, where five stars
  // and their gaps must stay inside a 73px column's padding.
  const gap = Math.max(1, Math.floor(size / 6));
  const solid = Math.min(5, stars ?? 0);
  const pot = coloured ? solid : Math.max(potential ?? solid, solid);
  const count = slots === "five" ? 5 : Math.max(pot, stars == null ? 5 : 1);
  const width = count * size + (count - 1) * gap;
  const k = size / 10.4;
  return (
    <svg
      className={styles.base({ className })}
      width={width}
      height={size}
      viewBox={`0 0 ${width} ${size}`}
      {...(label === ""
        ? { "aria-hidden": true }
        : {
            role: "img",
            "aria-label":
              label ??
              starsLabel(stars, coloured ? undefined : potential, waves),
          })}
    >
      {stars != null &&
        Array.from({ length: count }, (_, i) => {
          const x = i * (size + gap) + size / 2;
          const y = size / 2;
          const at = `translate(${x} ${y + 0.4}) scale(${k})`;
          if (coloured)
            return (
              <path
                key={i}
                className={
                  i < solid
                    ? `${fill[solid]} ${styles.earned()}`
                    : solid
                      ? styles.rest()
                      : styles.none()
                }
                d={STAR}
                strokeWidth={0.9 / k}
                strokeLinejoin="round"
                transform={at}
              />
            );
          if (i < solid)
            return (
              <path
                key={i}
                className={
                  inked || tone === "inverse"
                    ? styles.solid()
                    : `${fill[solid]} ${styles.earned()}`
                }
                d={STAR}
                transform={`translate(${x} ${y + 0.4}) scale(${k})`}
              />
            );
          if (i < pot)
            return (
              <path
                key={i}
                className={styles.faded()}
                d={STAR}
                strokeWidth={0.95 / k}
                transform={`translate(${x} ${y + 0.4}) scale(${k})`}
              />
            );
          if (rest === "faint")
            return (
              <path
                key={i}
                className={styles.unlit()}
                d={STAR}
                transform={at}
              />
            );
          return (
            <circle
              key={i}
              className={styles.dot()}
              cx={x}
              cy={y}
              r={size * 0.07}
            />
          );
        })}
    </svg>
  );
}
