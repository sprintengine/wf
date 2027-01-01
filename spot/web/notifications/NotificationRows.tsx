/**
 * Notifications, a row each: who it was or what kind of event, what happened,
 * what was said, and when. The whole row goes to where it happened, and going
 * there is what reads it.
 */
import type { Notification } from "../../../notifications/shared/types";
import { commentWhen } from "../../../comments/web/when";
import { EVENT_KIND_ICONS } from "../../../shared/web/eventKindIcons";
import { Avatar, Excerpt, Skeleton } from "../../../ui";
import { RING_INSIDE, tv } from "../../../ui/tv";
import { HOUR } from "../spot";

const styles = tv({
  slots: {
    list: "m-0 grid list-none gap-0.5 p-0",
    row: [
      "flex items-start gap-3 rounded-control px-3 py-3 font-body text-prose text-ink-2 no-underline transition-colors duration-fast",
      "not-disabled:hover:bg-line",
      RING_INSIDE,
    ],
    lead: "shrink-0",
    kind: "grid size-control-sm place-items-center rounded-full bg-inverse text-ink-inverse",
    text: "grid min-w-0 flex-1 gap-0.5",
    title: "leading-snug font-medium wrap-break-word text-ink",
    detail: "text-body text-ink-2",
    when: "text-body text-ink-muted",
    fresh:
      "inline-flex h-5.5 shrink-0 items-center rounded-full bg-inverse px-2 text-label font-medium text-ink-inverse",
    loading: "flex items-center gap-3 px-3 py-3",
    lines: "grid flex-1 gap-2",
    none: "m-0 px-3 py-3 font-body text-prose text-ink-muted",
  },
  variants: {
    // A filled row, and the word at its end: never a dot, never colour alone.
    unread: { true: { row: "bg-well", title: "font-semibold" } },
  },
});

const MINUTE = HOUR / 60;

/** "12 min ago", and past a day as a comment says it. */
export function agoWords(at: number, now: number): string {
  const since = now - at;
  if (since < MINUTE) return "Just now";
  if (since < HOUR) return `${Math.floor(since / MINUTE)} min ago`;
  if (since < 24 * HOUR) return `${Math.floor(since / HOUR)} h ago`;
  return commentWhen(at, now);
}

function Row({
  item,
  onOpen,
}: {
  item: Notification;
  onOpen: (item: Notification) => void;
}) {
  const s = styles({ unread: item.unread });
  return (
    <a
      href={item.href}
      className={s.row()}
      onClick={() => onOpen(item)}
      data-notification={item.kind}
    >
      <span className={s.lead()}>
        {item.who ? (
          <Avatar
            size="sm"
            name={item.who.name}
            face={item.who.face}
            friend={item.who.friend}
          />
        ) : (
          item.eventKind && (
            <span className={s.kind()}>
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                {EVENT_KIND_ICONS[item.eventKind].map((d) => (
                  <path key={d} d={d} />
                ))}
              </svg>
            </span>
          )
        )}
      </span>
      <span className={s.text()}>
        <span className={s.title()}>{item.title}</span>
        <Excerpt className={s.detail()} text={item.detail} />
        <time className={s.when()} dateTime={item.at}>
          {agoWords(Date.parse(item.at), Date.now())}
        </time>
      </span>
      {item.unread && <span className={s.fresh()}>New</span>}
    </a>
  );
}

export function NotificationRows({
  items,
  onOpen,
}: {
  /** Null while they load. */
  items: readonly Notification[] | null;
  onOpen: (item: Notification) => void;
}) {
  const s = styles();
  if (!items)
    return (
      <div aria-busy="true" aria-label="Loading">
        {[0, 1, 2].map((n) => (
          <div key={n} className={s.loading()}>
            <Skeleton shape="circle" />
            <span className={s.lines()}>
              <Skeleton />
              <Skeleton className="w-1/3" />
            </span>
          </div>
        ))}
      </div>
    );
  if (!items.length) return <p className={s.none()}>Nothing yet</p>;
  return (
    <ul className={s.list()}>
      {items.map((item) => (
        <li key={item.id}>
          <Row item={item} onOpen={onOpen} />
        </li>
      ))}
    </ul>
  );
}
