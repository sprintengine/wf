import type { ReactNode } from "react";
import { RING, tv, type VariantProps } from "./tv";

/*
 * The small round button an explanation is behind: an "i" for the small
 * print, a "?" for how a thing works. The glyph is small because it sits in a
 * line of words; an invisible band round it gives a thumb its 44px, so the
 * target grows and nothing moves. `ink` is for over the map, where a hairline
 * would be lost: filled, and a step larger.
 */
export const infoButtonStyles = tv({
  base: [
    "relative inline-grid shrink-0 cursor-pointer place-items-center rounded-full border p-0 align-middle",
    "font-body text-label leading-none font-semibold no-underline transition-colors duration-fast",
    RING,
  ],
  variants: {
    tone: {
      outline: [
        "size-4.5 border-line-strong bg-ground text-ink-muted",
        "not-disabled:hover:border-ink not-disabled:hover:bg-ground not-disabled:hover:text-ink",
        "aria-expanded:border-ink aria-expanded:text-ink",
        "pointer-coarse:before:absolute pointer-coarse:before:-inset-3.25",
      ],
      ink: [
        "size-5 border-ink bg-ink text-ink-inverse not-disabled:hover:bg-ink not-disabled:hover:opacity-90",
        "pointer-coarse:before:absolute pointer-coarse:before:-inset-3",
      ],
    },
  },
  defaultVariants: { tone: "outline" },
});

export type InfoButtonProps = VariantProps<typeof infoButtonStyles> & {
  /** What it explains: its name for a screen reader, and its tooltip. */
  label: string;
  /** The mark in it. */
  children?: ReactNode;
  className?: string;
} & (
    | { href: string; onOpen?: undefined; open?: undefined }
    | {
        href?: undefined;
        /** Opens the dialog the explanation is in. */
        onOpen: () => void;
        /** Whether that dialog is open, where the caller knows. */
        open?: boolean;
      }
  );

/** What it opens is a dialog, so it says so; with an `href` it is a link. */
export function InfoButton({
  label,
  tone,
  children = "i",
  className,
  href,
  onOpen,
  open,
}: InfoButtonProps) {
  const classes = infoButtonStyles({ tone, className });
  if (href !== undefined)
    return (
      <a className={classes} href={href} aria-label={label} title={label}>
        {children}
      </a>
    );
  return (
    <button
      type="button"
      className={classes}
      aria-label={label}
      title={label}
      aria-haspopup="dialog"
      aria-expanded={open}
      onClick={onOpen}
    >
      {children}
    </button>
  );
}
