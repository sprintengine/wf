import type { HTMLAttributes } from "react";
import { tv } from "./tv";

/*
 * In a file of its own, apart from FadeText.tsx, so that the map, which shows
 * no excerpts, does not download it.
 */
export const excerptStyles = tv({
  slots: { base: "wrap-break-word", tail: "fade-tail" },
});

/** As long as the API's own excerpts are (community/api/repo.ts). */
const MOST = 140;
/** About how much of the end fades. */
const TAIL = 18;

/**
 * The words, and the few at the end that fade where there were more: cut at a
 * word, without the dots an API may have ended them with. No tail, no more.
 */
export function excerptParts(
  text: string,
  max = MOST,
): { words: string; tail: string } {
  const whole = text.trim();
  const marked = /\s*(?:…|\.{3})$/.test(whole);
  let words = whole.replace(/\s*(?:…|\.{3})$/, "");
  const long = words.length > max;
  if (long) {
    const cut = words.slice(0, max);
    const space = cut.lastIndexOf(" ");
    words = (space > max / 2 ? cut.slice(0, space) : cut).trimEnd();
  }
  // Somebody's own three dots, on something short, are theirs.
  if (!long && !(marked && whole.length >= max - 1))
    return { words: whole, tail: "" };
  const space = words.indexOf(" ", Math.max(0, words.length - TAIL));
  const at = space < 0 ? words.length - TAIL / 2 : space + 1;
  return { words: words.slice(0, at), tail: words.slice(at) };
}

export interface ExcerptProps extends Omit<
  HTMLAttributes<HTMLSpanElement>,
  "children"
> {
  text: string;
  /** The most characters shown. */
  max?: number;
}

/**
 * The start of something longer, a message under a thread's title, whose whole
 * is a press away. It wraps, and its last words fade where there is more.
 */
export function Excerpt({ text, max, className, ...props }: ExcerptProps) {
  const styles = excerptStyles();
  const { words, tail } = excerptParts(text, max);
  return (
    <span {...props} className={styles.base({ className })}>
      {words}
      {tail && <span className={styles.tail()}>{tail}</span>}
    </span>
  );
}
