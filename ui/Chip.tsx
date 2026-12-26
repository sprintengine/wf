import { X } from "lucide-react";
import type {
  AnchorHTMLAttributes,
  ButtonHTMLAttributes,
  ReactNode,
  Ref,
} from "react";
import { DISABLED, RING, tv, type VariantProps } from "./tv";

/*
 * A choice you can press: a capsule outlined in a hairline when it is off,
 * and filled in a soft grey with its words in ink and semibold when it is on
 * (the ruling of 2026-12-07). On is said by the fill against the outline and
 * by the weight, never by the colour alone, and `aria-pressed` with them.
 * Never in capitals. A word that only describes something is a Tag, not a
 * Chip.
 *
 * `lit` is the map's layer chips alone (the ruling of 2026-11-07): off, a
 * ghost, no edge and no fill, its line icon and its word muted; on, it glows
 * in its layer's own colour (`glow`), a fifth of it for the fill, its edge and
 * its icon in that colour and its word in full ink. On is said by the fill and
 * the edge, never by the colour alone, and `aria-pressed` with them.
 */
export const chipStyles = tv({
  slots: {
    base: [
      "inline-flex h-control-sm shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-3",
      "font-body text-body font-medium whitespace-nowrap no-underline",
      "relative touch-manipulation transition-colors duration-fast",
      // A thumb's reach on a touch screen: a band to touch height across it,
      // so the row keeps its size and nothing around it moves. The band is
      // laid from inside the 1px edge, so it reaches 7px past each side to
      // make 44px.
      "pointer-coarse:before:absolute pointer-coarse:before:inset-x-0 pointer-coarse:before:-inset-y-1.75",
      RING,
      DISABLED,
    ],
    remove: "-mr-1 opacity-60",
    icon: "inline-flex shrink-0",
  },
  variants: {
    variant: {
      /*
       * Off, the hairline round it and its words in the second ink, the
       * control's grey under the pointer. On, the hairline's grey fills it,
       * its edge goes and its words are in ink and semibold. Under the
       * pointer it stays as it is, so the grey of a hover is never taken
       * for on.
       */
      soft: {
        base: [
          "border-line bg-transparent text-ink-2 not-disabled:hover:bg-well",
          "aria-pressed:border-transparent aria-pressed:bg-line aria-pressed:font-semibold aria-pressed:text-ink not-disabled:aria-pressed:hover:bg-line",
        ],
      },
      lit: {
        base: [
          "group border border-transparent bg-transparent pl-2.5 text-ink-muted",
          "not-disabled:hover:bg-well not-disabled:hover:text-ink-2 not-disabled:aria-pressed:hover:text-ink",
          "aria-pressed:text-ink motion-reduce:transition-none",
        ],
        icon: "transition-colors duration-fast motion-reduce:transition-none",
      },
    },
    glow: {
      none: {},
      wind: {
        base: "aria-pressed:border-glow-wind-edge aria-pressed:bg-glow-wind/20 not-disabled:aria-pressed:hover:bg-glow-wind/30",
        icon: "group-aria-pressed:text-glow-wind-ink",
      },
      waves: {
        base: "aria-pressed:border-glow-waves-edge aria-pressed:bg-glow-waves/20 not-disabled:aria-pressed:hover:bg-glow-waves/30",
        icon: "group-aria-pressed:text-glow-waves-ink",
      },
      weather: {
        base: "aria-pressed:border-glow-weather-edge aria-pressed:bg-glow-weather/20 not-disabled:aria-pressed:hover:bg-glow-weather/30",
        icon: "group-aria-pressed:text-glow-weather-ink",
      },
      tide: {
        base: "aria-pressed:border-glow-tide-edge aria-pressed:bg-glow-tide/20 not-disabled:aria-pressed:hover:bg-glow-tide/30",
        icon: "group-aria-pressed:text-glow-tide-ink",
      },
    },
    // A chip that is a link is on by being the current one. A link cannot be
    // pressed, so its fill is written for it rather than read from the state,
    // and last, over the fill the variant gives it.
    current: {
      true: {
        base: "border-transparent bg-line font-semibold text-ink not-disabled:hover:bg-line",
      },
    },
  },
  defaultVariants: { variant: "soft", glow: "none" },
});

interface Shared extends Omit<VariantProps<typeof chipStyles>, "current"> {
  /** On, for a choice; omit it for a filter in use that a press takes away. */
  pressed?: boolean;
  /** A filter in use: the cross that says a press takes it away. */
  removable?: boolean;
  /** A small line icon before the word: a lit chip's, in its glow when on. */
  icon?: ReactNode;
  children: ReactNode;
}

type AsButton = Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  "aria-pressed" | "children"
> & { href?: undefined; ref?: Ref<HTMLButtonElement> };

/** With an `href`, a choice that rides in the address: a link, not a button. */
type AsLink = Omit<
  AnchorHTMLAttributes<HTMLAnchorElement>,
  "aria-current" | "children"
> & { href: string; ref?: Ref<HTMLAnchorElement> };

export type ChipProps = Shared & (AsButton | AsLink);

/** A choice in a row of them, or a filter in use that a press clears. */
export function Chip(props: ChipProps) {
  const {
    pressed,
    removable = false,
    variant,
    glow,
    icon,
    className,
    children,
    ...rest
  } = props;
  const link = rest.href !== undefined;
  const styles = chipStyles({ variant, glow, current: link && pressed });
  const body = (
    <>
      {icon && (
        <span className={styles.icon()} aria-hidden="true">
          {icon}
        </span>
      )}
      {children}
      {removable && (
        <X className={styles.remove()} size={14} aria-hidden="true" />
      )}
    </>
  );
  if (rest.href !== undefined)
    return (
      <a
        {...rest}
        className={styles.base({ className })}
        aria-current={pressed ? "true" : undefined}
      >
        {body}
      </a>
    );
  return (
    <button
      type="button"
      {...rest}
      className={styles.base({ className })}
      aria-pressed={pressed}
    >
      {body}
    </button>
  );
}
