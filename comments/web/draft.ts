/**
 * A comment being written, in a plain text box: its words, and which stretches
 * of them were picked from the @ list. A picked name moves with the words
 * round it, goes whole when it is backspaced, and is only words again once it
 * has been changed.
 */
import { markOf } from "../shared/marks";
import type { Mentionable } from "../shared/types";

export interface Picked {
  start: number;
  end: number;
  item: Mentionable;
}
export interface Draft {
  text: string;
  picked: readonly Picked[];
}
export const EMPTY: Draft = { text: "", picked: [] };

const moved = (p: Picked, by: number): Picked => ({
  ...p,
  start: p.start + by,
  end: p.end + by,
});

/** The draft after the box was changed to `text`, its caret now at `caret`. */
export function edited(
  was: Draft,
  text: string,
  caret: number,
): { draft: Draft; caret: number } {
  // What was changed is what stands between the parts that are the same.
  const after = text.slice(caret);
  const tail = was.text.endsWith(after) ? after.length : 0;
  const most = Math.min(was.text.length, text.length) - tail;
  let head = 0;
  while (head < most && was.text[head] === text[head]) head++;
  const cutEnd = was.text.length - tail;
  const by = text.length - was.text.length;

  const touched = was.picked.find((p) => p.start < cutEnd && p.end > head);
  if (touched && by === -1 && cutEnd - head === 1)
    return {
      draft: {
        text: was.text.slice(0, touched.start) + was.text.slice(touched.end),
        picked: was.picked.flatMap((p) =>
          p === touched
            ? []
            : p.start >= touched.end
              ? moved(p, touched.start - touched.end)
              : p,
        ),
      },
      caret: touched.start,
    };
  return {
    draft: {
      text,
      picked: was.picked.flatMap((p) =>
        p.end <= head ? p : p.start >= cutEnd ? moved(p, by) : [],
      ),
    },
    caret,
  };
}

/** What is being looked for: the words from an @ to the caret, if it is at some. */
export function lookingFor(
  { text, picked }: Draft,
  caret: number,
): { start: number; query: string } | null {
  const match = /(?:^|[\s(])@((?:[^\s@][^\n@]{0,39})?)$/.exec(
    text.slice(0, caret),
  );
  if (!match) return null;
  const start = caret - match[1].length - 1;
  return picked.some((p) => p.start <= start && start < p.end)
    ? null
    : { start, query: match[1] };
}

/** The draft with what was looked for finished as this one. */
export function withPicked(
  draft: Draft,
  start: number,
  caret: number,
  item: Mentionable,
): { draft: Draft; caret: number } {
  const name = `@${item.name}`;
  const rest = draft.text.slice(caret);
  const text = `${draft.text.slice(0, start)}${name}${/^\s/.test(rest) ? "" : " "}${rest}`;
  const by = text.length - draft.text.length;
  const end = start + name.length;
  return {
    draft: {
      text,
      picked: [
        ...draft.picked.flatMap((p) =>
          p.end <= start ? p : p.start >= caret ? moved(p, by) : [],
        ),
        { start, end, item },
      ].sort((a, b) => a.start - b.start),
    },
    caret: end + 1,
  };
}

/** What is sent: a mark where each picked name stands. */
export function written({ text, picked }: Draft): string {
  let out = "";
  let from = 0;
  for (const { start, end, item } of picked) {
    out += text.slice(from, start) + markOf(item);
    from = end;
  }
  return out + text.slice(from);
}
