/**
 * The box a comment is written in. An @ opens a list over it of what can be
 * named: the reader's own activities, events, spots and other riders. The
 * arrow keys and Enter pick from it, or a press; Escape puts it away.
 */
import {
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type Ref,
  useImperativeHandle,
} from "react";
import { favourites } from "../../shared/web/favourites";
import {
  MISSED_FRESH_MS,
  keptMentions,
  mentionList,
} from "../../shared/web/mentionList";
import { Avatar, TextArea } from "../../ui";
import { HOVER, tv } from "../../ui/tv";
import {
  COMMENT_MAX,
  type Mentionable,
  type MentionList,
} from "../shared/types";
import { MentionGlyph } from "./MentionGlyph";
import { edited, lookingFor, withPicked, type Draft } from "./draft";
import { KIND_WORD, matchesFor } from "./matches";

const styles = tv({
  slots: {
    base: "relative",
    list: "absolute inset-x-0 z-popover m-0 grid max-h-80 max-w-form list-none content-start gap-0.5 overflow-y-auto rounded-surface bg-ground p-1.5 shadow-float dark:ring-1 dark:ring-line",
    row: [
      "flex min-h-control-md min-w-0 cursor-pointer items-center gap-2.5 rounded-control px-2 py-1 text-body text-ink-2",
      "pointer-coarse:min-h-touch",
      HOVER,
    ],
    glyph: "shrink-0",
    words: "flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2",
    name: "min-w-0 font-semibold wrap-anywhere text-ink",
    detail: "min-w-0 text-ink-muted",
  },
  variants: {
    active: { true: { row: "bg-sunken" } },
    under: {
      true: { list: "top-full mt-1" },
      false: { list: "bottom-full mb-1" },
    },
  },
  defaultVariants: { under: false },
});

/** With less than this over the box, the list goes under it if there is more there. */
const ENOUGH_ROOM = 240;
/** Clear of what it stops at. */
const GAP = 12;

/**
 * Where there is room for the list: over the box, up to what is pinned there or
 * its dialog's head, or under it, down to a phone's keyboard.
 */
function roomFor(field: HTMLElement): { under: boolean; room: number } {
  const dialog = field.closest("dialog");
  let top = window.visualViewport?.offsetTop ?? 0;
  if (dialog) {
    let body = field.parentElement;
    while (body && body.parentElement !== dialog) body = body.parentElement;
    top = Math.max(top, body?.getBoundingClientRect().top ?? 0);
  } else
    for (const pinned of document.querySelectorAll(
      "[data-top-bar], [data-when-bar]",
    ))
      top = Math.max(top, pinned.getBoundingClientRect().bottom);
  const box = field.getBoundingClientRect();
  const view = window.visualViewport;
  const foot = view ? view.offsetTop + view.height : window.innerHeight;
  const over = box.top - top - GAP;
  const below = foot - box.bottom - GAP;
  // A dialog's body would have to be scrolled to see what is under the box.
  return !dialog && over < ENOUGH_ROOM && below > over
    ? { under: true, room: below }
    : { under: false, room: over };
}

export interface MentionBoxHandle {
  /** Types an @ where the caret is, which opens the list. */
  start(): void;
  /** Names whoever is being replied to, and goes to the box. */
  reply(to: Mentionable): void;
}

export function MentionBox({
  ref,
  draft,
  onChange,
  busy,
  userId,
  authors,
  fetchList,
}: {
  ref?: Ref<MentionBoxHandle>;
  draft: Draft;
  onChange: (draft: Draft) => void;
  busy: boolean;
  userId: string;
  /** Whoever else has written here. */
  authors: readonly Mentionable[];
  fetchList: () => Promise<MentionList>;
}) {
  const s = styles();
  const listId = useId();
  const field = useRef<HTMLTextAreaElement>(null);
  const [caret, setCaret] = useState(0);
  const [row, setRow] = useState(0);
  const [focused, setFocused] = useState(false);
  const [items, setItems] = useState<readonly Mentionable[]>([]);
  /** Where the @ stands whose list Escape put away. */
  const [away, setAway] = useState<number | null>(null);

  const asked = lookingFor(draft, caret);
  const open = asked !== null && asked.start !== away && focused && !busy;
  const query = asked?.query ?? "";
  const matches = useMemo(() => {
    if (!open) return [];
    // A friend who has written here too is there once, as a friend.
    const friends = new Set(items.flatMap((i) => (i.friend ? [i.name] : [])));
    const writers = authors.filter((a) => !friends.has(a.name));
    const names = new Set(writers.map((a) => a.name));
    return matchesFor(
      [
        ...writers,
        ...items.filter((i) => i.kind !== "riders" || !names.has(i.name)),
      ],
      query,
      favourites().get().starred,
    );
  }, [open, query, authors, items]);
  const active = matches[Math.min(row, matches.length - 1)];

  // Kept in the browser: the API is asked when there is none, or it is old,
  // or has nothing by a name that is typed.
  const missed = open && query.trim().length > 1 && !matches.length;
  const fetching = useRef(fetchList);
  fetching.current = fetchList;
  useLayoutEffect(() => {
    if (!open) return;
    let left = false;
    setItems(keptMentions(userId) ?? []);
    mentionList(
      userId,
      () => fetching.current(),
      undefined,
      missed ? MISSED_FRESH_MS : undefined,
    ).then(
      (list) => !left && setItems(list),
      // What is kept, and whoever wrote here, can still be picked.
      () => {},
    );
    return () => {
      left = true;
    };
  }, [open, userId, missed]);

  useLayoutEffect(() => {
    if (active)
      document
        .getElementById(`${listId}-${active.kind}-${active.id}`)
        ?.scrollIntoView({ block: "nearest" });
  }, [active, listId]);

  // The list ends under the top bar and the days, wherever the page is scrolled to.
  const [place, setPlace] = useState<ReturnType<typeof roomFor> | null>(null);
  useLayoutEffect(() => {
    if (!open) return;
    const measure = () => setPlace(field.current && roomFor(field.current));
    measure();
    const view = window.visualViewport;
    window.addEventListener("scroll", measure, {
      capture: true,
      passive: true,
    });
    view?.addEventListener("resize", measure);
    return () => {
      window.removeEventListener("scroll", measure, { capture: true });
      view?.removeEventListener("resize", measure);
    };
  }, [open, draft.text]);

  // Where the caret goes once the box has the words it goes among.
  const going = useRef<number | null>(null);
  useLayoutEffect(() => {
    if (going.current === null) return;
    field.current?.focus();
    field.current?.setSelectionRange(going.current, going.current);
    going.current = null;
  }, [draft]);
  const change = (next: { draft: Draft; caret: number }, move = true) => {
    if (move) going.current = next.caret;
    setCaret(next.caret);
    setRow(0);
    onChange(next.draft);
  };

  const pick = (item: Mentionable) => {
    if (asked) change(withPicked(draft, asked.start, caret, item));
  };

  useImperativeHandle(ref, () => ({
    start() {
      const at = field.current?.selectionStart ?? draft.text.length;
      const before = draft.text.slice(0, at);
      const typed = before && !/[\s(]$/.test(before) ? " @" : "@";
      setAway(null);
      setFocused(true);
      change(
        edited(draft, before + typed + draft.text.slice(at), at + typed.length),
      );
    },
    reply(to) {
      field.current?.scrollIntoView({ block: "center" });
      const there = draft.picked.find(({ item }) => item.name === to.name);
      if (there) {
        going.current = draft.text.length;
        onChange({ ...draft });
        return;
      }
      // In front of whatever has been written already.
      const { draft: named } = withPicked(draft, 0, 0, to);
      change({ draft: named, caret: named.text.length });
    },
  }));

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (!active || event.nativeEvent.isComposing) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      const step = event.key === "ArrowDown" ? 1 : -1;
      setRow(
        (matches.indexOf(active) + step + matches.length) % matches.length,
      );
    } else if (event.key === "Enter" || event.key === "Tab") pick(active);
    else if (event.key === "Escape") {
      // The list's, and not the dialog's the box may stand in.
      event.stopPropagation();
      setAway(asked!.start);
    } else return;
    event.preventDefault();
  };

  return (
    <div className={s.base()}>
      {matches.length > 0 && (
        <ul
          id={listId}
          className={styles({ under: place?.under }).list()}
          style={
            place
              ? { maxHeight: `min(var(--spacing) * 80, ${place.room}px)` }
              : undefined
          }
          role="listbox"
          aria-label="Mention"
        >
          {matches.map((item) => (
            <li
              key={`${item.kind}-${item.id}`}
              id={`${listId}-${item.kind}-${item.id}`}
              role="option"
              aria-selected={item === active}
              className={styles({ active: item === active }).row()}
              // Keeps the focus, and the caret, in the box.
              onPointerDown={(event) => event.preventDefault()}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => pick(item)}
            >
              {item.friend ? (
                <Avatar name={item.name} face={item.face} size="xs" />
              ) : (
                <MentionGlyph
                  kind={item.kind}
                  size={18}
                  className={s.glyph()}
                />
              )}
              <span className="sr-only">{KIND_WORD[item.kind]}</span>
              <span className={s.words()}>
                <span className={s.name()}>{item.name}</span>
                {(item.detail || item.hidden) && (
                  <span className={s.detail()}>
                    {[item.detail, item.hidden && "only you can see it"]
                      .filter(Boolean)
                      .join(", ")}
                  </span>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
      <TextArea
        ref={field}
        grow
        rows={2}
        maxLength={COMMENT_MAX}
        placeholder="@ to mention riders, activities, events or spots"
        aria-label="Your comment"
        aria-autocomplete="list"
        aria-controls={matches.length ? listId : undefined}
        aria-activedescendant={
          active ? `${listId}-${active.kind}-${active.id}` : undefined
        }
        value={draft.text}
        readOnly={busy}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onChange={({ target }) => {
          setAway(null);
          const next = edited(draft, target.value, target.selectionStart);
          // The browser has put the caret, unless a name went whole.
          change(next, next.draft.text !== target.value);
        }}
        onSelect={(event) => setCaret(event.currentTarget.selectionStart)}
        onKeyDown={onKeyDown}
      />
    </div>
  );
}
