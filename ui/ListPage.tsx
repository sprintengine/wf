import { ArrowLeft, ChevronRight } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "./Button";
import { NO_RING, RING, tv } from "./tv";

/*
 * A page of parts: its list down the left, each row with its icon, and the
 * chosen part beside it. Your account and Help are drawn with it. Each row is a
 * link, since each part has an address of its own. Under 900px there is room
 * for one of the two, so the list is the first screen and a part the next,
 * with the way back over it.
 *
 *   <ListPage title="Help" home="/help" groups={…} named="stars" first="key">
 *     {(part) => …}
 *   </ListPage>
 */
export const listPageStyles = tv({
  slots: {
    base: "mx-auto grid w-full max-w-page content-start gap-x-12 pt-7 pb-14 max-rail:pt-5 rail:grid-cols-shell",
    list: "grid min-w-0 content-start gap-5 self-start max-rail:gap-6 rail:sticky rail:top-7",
    title:
      "m-0 font-body text-title text-ink max-rail:text-big-sm rail:px-3 rail:pb-1",
    group: "grid max-rail:rounded-surface max-rail:bg-sunken max-rail:px-4",
    name: "m-0 font-body text-body font-medium text-ink-muted max-rail:pt-3 rail:px-3 rail:pb-1",
    rows: "m-0 grid list-none gap-0.5 p-0 max-rail:gap-0 max-rail:divide-y max-rail:divide-line",
    row: [
      "flex min-h-9.5 items-center gap-2.5 rounded-control px-3 max-rail:min-h-14 max-rail:gap-3.5 max-rail:px-0",
      "font-body text-prose font-medium text-ink-2 no-underline transition-colors duration-fast max-rail:text-ink",
      "rail:hover:bg-sunken rail:hover:text-ink",
      RING,
    ],
    glyph: "inline-grid size-5 shrink-0 place-items-center",
    words: "min-w-0 flex-1",
    // What a setting stands at: on a phone, where the row has room for it.
    value: "text-body font-normal text-ink-muted rail:hidden",
    chevron: "shrink-0 text-ink-muted rail:hidden",
    part: ["min-w-0", NO_RING],
    back: "-mt-2 mb-2 -ml-3",
  },
  variants: {
    // The part beside the list: its row on a soft pill, and in semibold.
    current: {
      true: { row: "rail:bg-sunken rail:font-semibold rail:text-ink" },
    },
  },
});

export interface ListPageRow {
  id: string;
  name: string;
  glyph: ReactNode;
  href: string;
  /** What it stands at, in a word or two, on a phone. */
  value?: ReactNode;
  /** Not listed where a part is a screen of its own. */
  wideOnly?: boolean;
}

export interface ListPageGroup {
  /** Its name over the rows, or none for the page's own first ones. */
  name?: string;
  rows: readonly ListPageRow[];
}

export interface ListPageProps {
  title: string;
  /** The list's own address: where a phone goes back to. */
  home: string;
  groups: readonly ListPageGroup[];
  /** The part the address names, or null for the list. */
  named: string | null;
  /** The one a wide screen opens on where the address names none. */
  first: string;
  children: (part: string) => ReactNode;
}

/** Under this the list and the part are a screen each (`rail`, ui/theme.css). */
const NARROW = "(max-width: 56.24rem)";

function useNarrow(): boolean {
  const [narrow, setNarrow] = useState(
    () => typeof window !== "undefined" && window.matchMedia(NARROW).matches,
  );
  useEffect(() => {
    const media = window.matchMedia(NARROW);
    const change = () => setNarrow(media.matches);
    change();
    media.addEventListener("change", change);
    return () => media.removeEventListener("change", change);
  }, []);
  return narrow;
}

export function ListPage({
  title,
  home,
  groups,
  named,
  first,
  children,
}: ListPageProps) {
  const s = listPageStyles();
  const narrow = useNarrow();
  const shown = named ?? (narrow ? null : first);
  const list = useRef<HTMLElement>(null);
  const part = useRef<HTMLElement>(null);
  // A part takes the place of what had the focus, or of the whole screen on a
  // phone: the focus goes to the part, or to the row it was opened from.
  const was = useRef(shown);
  useEffect(() => {
    const from = was.current;
    was.current = shown;
    if (from === shown) return;
    const row = (id: string | null) =>
      list.current?.querySelector<HTMLElement>(`[data-row="${id}"]`);
    if (shown && narrow) part.current?.focus({ preventScroll: true });
    else if (document.activeElement === document.body || narrow)
      row(shown ?? from)?.focus({ preventScroll: true });
  }, [shown, narrow]);

  const nameOf = (id: string) =>
    groups.flatMap(({ rows }) => rows).find((row) => row.id === id)?.name;
  const Title = shown ? "p" : "h1";
  const nav = (
    <nav className={s.list()} aria-label={title} ref={list}>
      <Title className={s.title()}>{title}</Title>
      {groups
        .filter((group) => group.rows.length)
        .map((group) => (
          <div key={group.name ?? ""} className={s.group()}>
            {group.name && <p className={s.name()}>{group.name}</p>}
            <ul className={s.rows()} aria-label={group.name}>
              {group.rows
                .filter((row) => !(narrow && row.wideOnly))
                .map((row) => (
                  <li key={row.id}>
                    <a
                      className={listPageStyles({
                        current: row.id === shown,
                      }).row()}
                      href={row.href}
                      data-row={row.id}
                      aria-current={row.id === shown ? "page" : undefined}
                    >
                      <span className={s.glyph()} aria-hidden="true">
                        {row.glyph}
                      </span>
                      <span className={s.words()}>{row.name}</span>
                      {row.value && (
                        <span className={s.value()}>{row.value}</span>
                      )}
                      <ChevronRight
                        className={s.chevron()}
                        size={18}
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                    </a>
                  </li>
                ))}
            </ul>
          </div>
        ))}
    </nav>
  );
  return (
    <main className={s.base()} data-list-page>
      {(!narrow || !shown) && nav}
      {shown && (
        <section
          className={s.part()}
          ref={part}
          tabIndex={-1}
          aria-label={nameOf(shown)}
          data-part={shown}
        >
          {narrow && (
            <Button
              variant="quiet"
              size="sm"
              className={s.back()}
              href={home}
              data-back
            >
              <ArrowLeft size={18} strokeWidth={1.75} aria-hidden="true" />
              {title}
            </Button>
          )}
          {children(shown)}
        </section>
      )}
    </main>
  );
}

export const partHeadStyles = tv({
  slots: {
    base: "mb-6 flex flex-wrap items-center justify-between gap-x-5 gap-y-4",
    words: "grid min-w-0 gap-1.5",
    title: "m-0 font-body text-title text-balance text-ink",
    lead: "m-0 max-w-form font-body text-prose text-ink-2",
    actions: "flex flex-wrap gap-2",
  },
});

/** The head of a part: its name, a line under it, and what there is to do. */
export function PartHead({
  title,
  lead,
  actions,
  className,
}: {
  title: string;
  className?: string;
  lead?: ReactNode;
  actions?: ReactNode;
}) {
  const s = partHeadStyles();
  return (
    <div className={s.base({ className })}>
      <div className={s.words()}>
        <h1 className={s.title()}>{title}</h1>
        {lead && <p className={s.lead()}>{lead}</p>}
      </div>
      {actions && <div className={s.actions()}>{actions}</div>}
    </div>
  );
}
