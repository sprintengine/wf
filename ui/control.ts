import { NO_RING, tv } from "./tv";

/**
 * The box a text field, a text area and a select share, and the bare element
 * inside it. The box is what is drawn: it takes the border, the hover and the
 * ring, so a prefix or a chevron sits inside the same outline as the text.
 */
export const controlStyles = tv({
  slots: {
    // A filled field: the soft card's grey, no rule round it, the ink edge
    // and a soft ring of the accent when it holds the focus.
    box: [
      "flex min-h-11 min-w-0 items-center gap-2.5 rounded-control border border-transparent bg-well px-3.5",
      "font-body text-ink transition-colors duration-fast",
      "focus-within:border-ink focus-within:ring-3 focus-within:ring-focus/20",
      // Wrong is said by the Field's message as well as by the warm edge. The
      // ground stays the field's own: a form with four things missing was
      // four red slabs, which read as an alarm rather than as a list.
      "group-data-invalid/field:border-warn",
      "has-aria-invalid:border-warn",
    ],
    input: [
      "w-full min-w-0 flex-1 self-stretch border-0 bg-transparent p-0",
      "font-body text-prose font-normal text-inherit",
      "placeholder:text-ink-muted placeholder:opacity-100 disabled:cursor-default",
      // On the field, not its box: a box holds a send button too, and one with
      // nothing to send yet is still a box to write in.
      "disabled:text-ink-disabled disabled:opacity-60",
      // A focused field under 16px makes a phone zoom the page, so on a touch
      // device a field takes the input step, which is 16.
      "pointer-coarse:text-input",
      NO_RING,
    ],
    // A message, over the pictures going with it.
    stack: "grid min-w-0 flex-1 gap-2 pb-2.5",
    // A unit or a currency sign, or the select's chevron.
    adornment: "shrink-0 font-body text-body text-ink-muted",
  },
  variants: {
    // A filter that is narrowing the results, as opposed to sitting at "any":
    // an ink edge, so it is not said by colour alone.
    active: {
      true: { box: "border-ink" },
    },
    kind: {
      text: {},
      area: {
        box: "items-start",
        // Three large controls tall before anything is written, as the design
        // bundle always drew a text area.
        input: "min-h-34.5 resize-y py-3 leading-normal",
      },
      // One line that grows as it is written, then scrolls.
      message: {
        box: "items-end",
        input:
          "field-sizing-content max-h-60 min-h-10.5 resize-none self-center py-2.5 leading-normal",
      },
      select: {
        box: "relative",
        input: "cursor-pointer appearance-none pr-6 text-ellipsis",
        adornment: "pointer-events-none absolute right-3 font-normal",
      },
    },
    // A button inside the box, at its end: the box closes up round it.
    ended: {
      true: { box: "gap-1 py-1 pr-1", input: "max-h-30 min-h-8 py-1.5" },
    },
  },
  defaultVariants: { kind: "text" },
});
