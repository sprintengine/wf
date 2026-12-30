import { tv, type VariantProps } from "./tv";

/*
 * Force 5, the name of our wind and wave model, as it is lettered: the
 * wordmark's Fraunces, and the 5 in its magenta italic with its top drawn out
 * like a flag in the wind. It is set in the text around it, and takes its size
 * and its ink.
 *
 * The 5 is there as text under the drawn one, so the name can be found on the
 * page and copied.
 */
export const force5Styles = tv({
  slots: {
    // Inline, not a box: a screen reader puts a space round a box, and the
    // name is followed by a comma in a heading.
    base: "relative font-display text-force5 font-semibold tracking-tight whitespace-nowrap optical-wordmark",
    rest: "",
    digit: "absolute opacity-0",
    five: "inline h-force5 w-auto fill-chart-magenta align-baseline overflow-visible",
  },
  variants: {
    short: {
      // The F and the 5 alone, for a mark over a picture.
      true: { rest: "absolute left-0 opacity-0" },
    },
    round: {
      true: { base: "text-force5-mark" },
    },
  },
});

/** The logo: the F and the 5 in a fine ring, as tall as the capitals round it. */
export const force5MarkStyles = tv({
  base: "inline-grid size-force5-mark shrink-0 place-items-center rounded-full border border-current align-middle leading-none",
});

/** Fraunces' italic 5 in hundredths of an em, its top stretched to the right. */
const FIVE =
  "M2.6 57.8Q3.0 55.4 4.2 53.7Q5.3 52.0 7.0 51.1Q8.6 50.1 10.4 50.1Q13.6 50.1 14.9 52.2Q16.3 54.2 15.3 57.5L14.2 61.4Q13.0 65.7 14.9 68.0Q16.8 70.3 21.5 70.3Q24.7 70.3 27.7 68.5Q30.7 66.7 33.3 62.8Q35.8 58.9 37.5 52.6Q40.1 43.0 37.9 38.2Q35.7 33.4 30.1 33.4Q27.8 33.4 25.2 34.3Q22.6 35.3 19.9 37.1Q17.3 39.0 14.6 41.7Q13.5 42.3 12.9 42.7Q12.3 43.0 11.5 43.0Q10.8 43.0 10.5 42.5Q10.2 42.1 10.4 41.2L20.8 2.9Q21.2 1.8 22.0 1.1Q22.9 0.4 24.2 0.4Q24.9 0.4 25.5 0.6Q26.1 0.7 26.7 1.0Q29.4 2.4 32.3 3.6Q37.0 4.6 42.4 5.3Q48.0 5.8 53.8 5.6Q64.1 5.1 71.3 3.3Q78.6 1.3 83.0 -1.8Q84.1 -2.3 84.9 -2.6Q85.8 -2.9 86.5 -2.8Q87.0 -2.6 87.2 -2.3Q87.2 -1.9 86.5 -0.9Q80.6 8.0 70.2 12.7Q59.7 17.2 44.5 17.8Q33.7 18.0 28.3 16.4Q23.1 14.7 19.8 12.2L22.6 9.6L14.1 40.4L13.0 39.9Q16.6 36.5 20.0 34.3Q23.4 32.1 27.1 31.1Q30.8 30.0 35.2 30.0Q41.9 30.0 46.3 32.6Q50.6 35.3 52.1 40.1Q53.6 44.9 51.7 51.4Q49.8 58.0 45.3 62.8Q40.8 67.6 34.5 70.2Q28.1 72.8 20.6 72.8Q13.8 72.8 9.6 70.7Q5.3 68.6 3.6 65.2Q1.9 61.8 2.6 57.8Z";

export type Force5Props = VariantProps<typeof force5Styles> & {
  className?: string;
};

/** "Force 5", lettered; `short` is the F and the 5. */
export function Force5({ short, round, className }: Force5Props) {
  const s = force5Styles({ short, round });
  return (
    <span className={s.base({ className })} role="img" aria-label="Force 5">
      F<span className={s.rest()}>orce </span>
      <span className={s.digit()}>5</span>
      <svg
        className={s.five()}
        viewBox="2.4 0 85.3 71.6"
        aria-hidden="true"
        focusable="false"
      >
        <path d={FIVE} />
      </svg>
    </span>
  );
}

/** The logo of Force 5. Decoration: the name is written beside it. */
export function Force5Mark({ className }: { className?: string }) {
  return (
    <span className={force5MarkStyles({ className })} aria-hidden="true">
      <Force5 short round />
    </span>
  );
}
