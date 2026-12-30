import { useEffect, useRef, type HTMLAttributes } from "react";
import { tv } from "./tv";

/*
 * Words that must stay on one line, where the line may be too short for them.
 * They are never cut off with three dots: they fade out at the end, and the
 * line runs across to show the rest while the pointer is over it, or over the
 * link or button it is in, and while the keyboard is on that. A finger cannot
 * hover and some readers ask for less motion, so for both the words wrap and
 * nothing is hidden. All of that is `fade-text` in ui/theme.css; what is here
 * only measures how far the line has to run.
 */
export const fadeTextStyles = tv({
  base: "fade-text block min-w-0",
});

/** How fast a line runs across, in pixels a second: a pace it can be read at. */
const PACE = 60;

type Measure = () => void;
let observer: ResizeObserver | null = null;
const measures = new WeakMap<Element, Measure>();

/** One observer for every line on the page, since a list has many. */
function observe(el: Element, measure: Measure) {
  observer ??= new ResizeObserver((entries) => {
    for (const { target } of entries) measures.get(target)?.();
  });
  measures.set(el, measure);
  observer.observe(el);
}
function unobserve(el: Element) {
  measures.delete(el);
  observer?.unobserve(el);
}

export type FadeTextProps = HTMLAttributes<HTMLSpanElement>;

/** One line of words that fades at its end and runs across under the pointer. */
export function FadeText({ className, children, ...props }: FadeTextProps) {
  const base = useRef<HTMLSpanElement>(null);
  const line = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const box = base.current;
    const words = line.current;
    if (!box || !words || typeof ResizeObserver === "undefined") return;
    const measure = () => {
      const over = Math.ceil(words.offsetWidth - box.clientWidth);
      box.toggleAttribute("data-over", over > 0);
      box.style.setProperty("--fade-run", `${-Math.max(over, 0)}px`);
      box.style.setProperty("--fade-time", `${Math.max(over, 0) / PACE}s`);
    };
    observe(box, measure);
    observe(words, measure);
    return () => {
      unobserve(box);
      unobserve(words);
    };
  }, []);
  return (
    <span {...props} ref={base} className={fadeTextStyles({ className })}>
      <span ref={line}>{children}</span>
    </span>
  );
}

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
