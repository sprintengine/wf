/**
 * A reading's glyph where it stands alone, that says its word when it is
 * asked: under a pointer, or for a moment after a tap, in a small tag beside
 * it. The site names its readings by glyphs and not by words (the owner's
 * ruling of 2026-12-07); this is how a rider who does not know one finds out,
 * on a phone as well as with a mouse.
 *
 * It is no stop for the Tab key: a screen reader has the word already, in the
 * text, and a graph's rail of ten would be ten stops that do nothing else.
 */
import { useEffect, useState, type ReactNode } from "react";
import { Pressable } from "../../ui";
import { tv } from "../../ui/tv";
import { READING_NAME, ReadingGlyph, type Reading } from "./readingGlyphs";

const styles = tv({
  slots: {
    // A thumb's reach round a small glyph, drawn as nothing, so the line it
    // stands in is no taller for it.
    base: [
      "relative inline-flex shrink-0 cursor-help items-center text-ink-2",
      "before:absolute before:-inset-2.5",
    ],
    tag: [
      "pointer-events-none absolute top-1/2 left-full z-1 ml-1.5 -translate-y-1/2 rounded-full bg-inverse px-2 py-0.5",
      "font-body text-label font-semibold whitespace-nowrap text-ink-inverse",
    ],
  },
});

/** How long a tap leaves the word up. */
const SAID_MS = 2000;

export function GlyphName({
  of,
  name = READING_NAME[of],
  size = 18,
  className,
}: {
  of: Reading;
  name?: string;
  size?: number;
  className?: string;
}) {
  return (
    <GlyphSaid name={name} className={className}>
      <ReadingGlyph of={of} size={size} />
    </GlyphSaid>
  );
}

/** Any small picture that says its words the same way. */
export function GlyphSaid({
  name,
  className,
  children,
}: {
  name: string;
  className?: string;
  children: ReactNode;
}) {
  const s = styles();
  const [said, setSaid] = useState<"over" | "tapped" | null>(null);
  useEffect(() => {
    if (said !== "tapped") return;
    const timer = window.setTimeout(() => setSaid(null), SAID_MS);
    return () => window.clearTimeout(timer);
  }, [said]);
  return (
    <Pressable
      tabIndex={-1}
      className={s.base({ className })}
      onPointerEnter={(event) =>
        event.pointerType === "mouse" && setSaid("over")
      }
      onPointerLeave={(event) => event.pointerType === "mouse" && setSaid(null)}
      onClick={() => setSaid((was) => was ?? "tapped")}
      data-glyph-name
    >
      {children}
      <span className="sr-only">{name}</span>
      {said && (
        <span className={s.tag()} aria-hidden="true" data-glyph-said>
          {name}
        </span>
      )}
    </Pressable>
  );
}
