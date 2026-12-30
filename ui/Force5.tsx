import { tv, type VariantProps } from "./tv";

/*
 * Force 5, the name of our wind and wave model, as it is lettered: an F made of
 * the feathers the old charts drew for a force 5 wind (two long and a short),
 * the rest in the wordmark's Fraunces, and the 5 in its magenta italic. It is
 * set in the text around it, and takes its size and its ink.
 *
 * The letters are there as text under the drawn F, so the name can be found on
 * the page and copied.
 */
export const force5Styles = tv({
  slots: {
    base: "relative font-display text-force5 font-semibold tracking-tight whitespace-nowrap optical-wordmark",
    letter: "absolute left-0 opacity-0",
    feathers: "inline h-force5 w-auto fill-current align-baseline",
    rest: "",
    // Its top leans over what follows: a hair of room for it.
    five: "pr-0.5 text-chart-magenta italic",
  },
  variants: {
    short: {
      // The F and the 5 alone, for a mark over a picture.
      true: { rest: "absolute left-0 opacity-0" },
    },
  },
});

/** The staff and its three feathers in hundredths of an em: 71.6 is Fraunces' capital. */
const FEATHERS =
  "M0 12.5H13V71.6H0ZM0 12.5L52 0V9.6L0 22.1ZM0 32.5L52 20V29.6L0 42.1ZM0 52.5L28.6 45.6V55.2L0 62.1Z";

export type Force5Props = VariantProps<typeof force5Styles> & {
  className?: string;
};

/** "Force 5", lettered; `short` is the F and the 5. */
export function Force5({ short, className }: Force5Props) {
  const s = force5Styles({ short });
  return (
    <span className={s.base({ className })} role="img" aria-label="Force 5">
      <span className={s.letter()}>F</span>
      <svg
        className={s.feathers()}
        viewBox="0 0 53.5 71.6"
        aria-hidden="true"
        focusable="false"
      >
        <path d={FEATHERS} />
      </svg>
      <span className={s.rest()}>orce </span>
      <span className={s.five()}>5</span>
    </span>
  );
}
