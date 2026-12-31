import { useId } from "react";
import { tv, type VariantProps } from "./tv";
import { BRAND, BRANDS, type BrandId } from "../site/shared/brand";
import { FADE, SPRAY, STOP, WINGFOILER, WINGFOIL_IE } from "./wordmarkArt";

/*
 * The wordmark, drawn for each brand (wordmarkArt.ts): the name in Fraunces
 * with a wave in its letters. wingfoil.ie ends in ".ie" in the accent;
 * wingfoiler has no domain, and ends in the accent's full stop. With a spot's
 * name on its own page and the Force 5 lettering (Force5.tsx), the only
 * Fraunces on the site.
 */
export const wordmarkStyles = tv({
  slots: {
    base: "inline-block leading-none whitespace-nowrap text-ink",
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

/** How much of the ink the fainter of the wave and the rest of a letter keeps. */
const FAINT = 0.65;

export interface WordmarkArtProps {
  /** Whose name; the site's own. */
  brand?: BrandId;
  /**
   * Which part of the letters is the fainter: the wave and its spray, as the
   * site has it, or everything but them.
   */
  wave?: "faint" | "bright";
  /** A class to colour the accent with, in place of the magenta. */
  accent?: string;
}

/** The name as it is drawn, one em tall in the text around it, in its ink. */
export function WordmarkArt({
  brand = BRAND.id,
  wave = "faint",
  accent,
}: WordmarkArtProps) {
  const id = useId();
  const styles = wordmarkStyles();
  const end = accent ?? styles.accent();
  const uk = brand === "uk";
  const { word, width, water } = uk ? WINGFOILER : WINGFOIL_IE;
  const all = { x: -10, y: -100, width: width + 20, height: 140 };
  const letters = (
    <>
      <path fill={uk ? `url(#${id}fade)` : undefined} d={word} />
      {!uk && <path className={end} d={WINGFOIL_IE.end} />}
    </>
  );
  const sea = (
    <>
      <path d={water} />
      <image {...SPRAY} preserveAspectRatio="none" />
    </>
  );
  return (
    <svg
      className={styles.drawn()}
      viewBox={`0 -86 ${width} 100`}
      width={`${width / 100}em`}
      height="1em"
      fill="currentColor"
      role="img"
      aria-label={BRANDS[brand].name}
      focusable="false"
    >
      {uk && (
        <linearGradient
          id={`${id}fade`}
          gradientUnits="userSpaceOnUse"
          x1="0"
          x2={width}
        >
          <stop offset="0.08" stopColor="currentColor" />
          <stop
            offset={FADE.grey / width}
            stopColor="currentColor"
            stopOpacity={FADE.ink}
          />
          <stop
            offset={FADE.tip / width}
            className={end}
            stopColor="currentColor"
          />
        </linearGradient>
      )}
      {wave === "faint" ? (
        <mask id={`${id}wave`} maskUnits="userSpaceOnUse" {...all}>
          <rect {...all} fill="white" />
          <g fill="black" opacity={1 - FAINT}>
            {sea}
          </g>
        </mask>
      ) : (
        <mask
          id={`${id}wave`}
          maskUnits="userSpaceOnUse"
          style={{ maskType: "alpha" }}
          {...all}
        >
          {sea}
        </mask>
      )}
      {wave === "bright" && <g opacity={FAINT}>{letters}</g>}
      <g mask={`url(#${id}wave)`}>{letters}</g>
      {uk && <circle className={end} cx={STOP.x} cy={STOP.y} r={STOP.r} />}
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
  return (
    <span className={wordmarkStyles({ size }).base({ className })}>
      <WordmarkArt />
    </span>
  );
}
