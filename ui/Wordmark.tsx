import { useId } from "react";
import { tv, type VariantProps } from "./tv";
import { BRAND } from "../site/shared/brand";
import {
  FADED,
  R_AT,
  R_GREY,
  R_TIP,
  STOP,
  WORD,
  WORD_END,
} from "./wingfoilerMark";

/*
 * The wordmark. wingfoil.ie is set: "wingfoil" in Fraunces, semibold and a
 * little tight, then ".ie" in the accent and Fraunces' italic. wingfoiler is
 * drawn (wingfoilerMark.ts), with no domain after it. With a spot's name on its
 * own page and the Force 5 lettering (Force5.tsx), the only Fraunces on the site.
 */
export const wordmarkStyles = tv({
  slots: {
    base: "inline-block font-display leading-none font-semibold tracking-tight whitespace-nowrap text-ink optical-wordmark",
    domain: "font-medium text-chart-magenta italic",
    drawn: "block overflow-visible",
    accent: "text-chart-magenta",
  },
  variants: {
    size: {
      // The top bar and the menu's head: 23px, 21 on a phone.
      md: { base: "text-wordmark max-wide:text-wordmark-sm" },
      // A larger mark, where a page is about the site itself.
      lg: { base: "text-title" },
    },
  },
  defaultVariants: { size: "md" },
});

/**
 * wingfoiler as it is drawn, one em tall in the text around it, in its ink.
 * `accent` is a class to colour the r's tip and the full stop with, in place of
 * the magenta.
 */
export function WingfoilerMark({ accent }: { accent?: string }) {
  const fade = useId();
  const styles = wordmarkStyles();
  const end = accent ?? styles.accent();
  return (
    <svg
      className={styles.drawn()}
      viewBox={`0 -86 ${WORD_END} 100`}
      width={`${WORD_END / 100}em`}
      height="1em"
      fill="currentColor"
      role="img"
      aria-label={BRAND.name}
      focusable="false"
    >
      <linearGradient
        id={fade}
        gradientUnits="userSpaceOnUse"
        x1="0"
        x2={WORD_END}
      >
        <stop offset="0.08" stopColor="currentColor" />
        <stop
          offset={(R_AT + R_GREY) / WORD_END}
          stopColor="currentColor"
          stopOpacity={FADED}
        />
        <stop
          offset={(R_AT + R_TIP) / WORD_END}
          className={end}
          stopColor="currentColor"
        />
      </linearGradient>
      <path fill={`url(#${fade})`} d={WORD} />
      <circle className={end} cx={R_AT + STOP.x} cy={STOP.y} r={STOP.r} />
    </svg>
  );
}

export type WordmarkProps = VariantProps<typeof wordmarkStyles> & {
  className?: string;
};

/**
 * The site's name, wingfoil.ie or another brand's (site/shared/brand.ts), read
 * as the name it is; a link round it names where it goes.
 */
export function Wordmark({ size, className }: WordmarkProps) {
  const styles = wordmarkStyles({ size });
  return (
    <span className={styles.base({ className })}>
      {BRAND.id === "uk" ? (
        <WingfoilerMark />
      ) : (
        <>
          {BRAND.mark[0]}
          <span className={styles.domain()}>{BRAND.mark[1]}</span>
        </>
      )}
    </span>
  );
}
