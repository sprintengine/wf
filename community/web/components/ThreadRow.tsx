/**
 * A thread, as a row of a list: the face of who started it, the title, the
 * last thing said in it, and a grey line of who by, where it was posted and
 * when it last moved. Beside the rail a row ends with the faces of who is in
 * it and how many replies it has. The whole row is one link to the thread.
 *
 * One markup for both widths. Below the rail breakpoint the thumbnail and the
 * faces stand down, and the count alone ends the row.
 */
import { Pin } from "lucide-react";
import type { ReactNode } from "react";
import { Avatar, Excerpt, Faces, Figure } from "../../../ui";
import { RING_INSIDE, tv } from "../../../ui/tv";
import type { FollowReason, Member, Thread } from "../../shared/types";
import { MENTION_PATTERN } from "../../shared/validate";
import { paths, routed } from "../router";
import { keepRanges } from "../thread";
import { faceOf } from "../../../site/shared/face";

export const threadRowStyles = tv({
  slots: {
    // A row in the list's soft card (ThreadList), a wash under the pointer.
    row: [
      "group flex items-start gap-4 px-4 py-4 text-ink no-underline transition-colors duration-fast",
      "not-disabled:hover:bg-line max-rail:gap-3 max-rail:py-3",
      RING_INSIDE,
    ],
    face: "shrink-0",
    main: "grid min-w-0 flex-1 gap-1",
    // The grey line under it all: who by, where it was posted, and when.
    byline:
      "m-0 flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-1 font-body text-body text-ink-muted tabular-nums",
    // On a phone the face says it, and the line stays one line.
    by: "inline-flex gap-2 max-rail:sr-only",
    why: "text-ink-2",
    title: [
      "m-0 flex items-baseline gap-2 font-body text-prose leading-tight font-medium text-balance text-ink-2",
      "decoration-1 underline-offset-3 group-hover:underline",
    ],
    titleText: "min-w-0",
    preview: "m-0 font-body text-body text-ink-2",
    // A thumbnail: a control's corner.
    thumb:
      "h-14.25 w-19 shrink-0 rounded-control bg-ground object-cover max-rail:hidden",
    // At the row's end: who is in it, how many replies, and how many are new.
    stats: "flex shrink-0 items-center gap-4 self-center",
    faces: "max-rail:hidden",
    count: "grid min-w-8 justify-items-end gap-1.5",
    fresh:
      "inline-flex h-5.5 items-center rounded-full bg-inverse px-2 font-body text-label font-medium leading-none whitespace-nowrap text-ink-inverse tabular-nums",
    hidden: "sr-only",
    pinned: [
      "group flex min-h-touch items-center gap-3 px-4 py-2 text-prose text-ink no-underline transition-colors duration-fast",
      "not-disabled:hover:bg-line",
      RING_INSIDE,
    ],
    pin: "shrink-0 text-ink-muted",
    pinnedTitle:
      "min-w-0 flex-1 font-body leading-tight font-semibold wrap-break-word decoration-1 underline-offset-3 group-hover:underline",
    pinnedLabel: "shrink-0 font-body text-body text-ink-muted",
  },
  variants: {
    // Unread is weight and a count in words, never a dot or colour alone.
    unread: { true: { title: "font-semibold text-ink" } },
  },
});

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const dayAndMonth = new Intl.DateTimeFormat("en-IE", {
  day: "numeric",
  month: "short",
});
const dayMonthYear = new Intl.DateTimeFormat("en-IE", {
  day: "numeric",
  month: "short",
  year: "numeric",
});

/** How long ago, as a reader would say it. Past a week it is the date. */
export function ago(iso: string, now: Date = new Date()): string {
  const then = new Date(iso);
  const elapsed = now.getTime() - then.getTime();
  if (elapsed < MINUTE) return "Just now";
  if (elapsed < HOUR) return `${Math.floor(elapsed / MINUTE)} min ago`;
  if (elapsed < DAY) return `${Math.floor(elapsed / HOUR)} h ago`;
  const days = Math.floor(elapsed / DAY);
  if (days === 1) return "Yesterday";
  if (days < 7) return `${days} days ago`;
  return (
    then.getFullYear() === now.getFullYear() ? dayAndMonth : dayMonthYear
  ).format(then);
}

/** Past this the number stops being read, so it stops being counted. */
const MOST_NEW = 99;

export const newCount = (unread: number) =>
  unread > MOST_NEW ? `${MOST_NEW}+ new` : `${unread} new`;

export const replyWords = (count: number) =>
  count === 1 ? "1 reply" : `${count} replies`;

/**
 * What is new on a thread for this reader, in the units the row already
 * counts in. The API's `unread` is every message past the last one read, and
 * for a thread never opened that takes in the opening post: "1 reply" over
 * "2 new" says two things at once. So a thread never opened is new as a
 * whole, and an opened one has so many new replies. Null when nothing is.
 */
export type Fresh =
  { kind: "thread" } | { kind: "replies"; count: number } | null;

export function freshOf(thread: Pick<Thread, "unread" | "lastReadSeq">): Fresh {
  const unread = thread.unread ?? 0;
  if (unread <= 0) return null;
  return thread.lastReadSeq === null
    ? { kind: "thread" }
    : { kind: "replies", count: unread };
}

/** The pill's words: "New" for a thread never opened, "2 new" replies. */
function FreshWords({ fresh }: { fresh: NonNullable<Fresh> }) {
  const styles = threadRowStyles();
  return fresh.kind === "thread" ? (
    <>
      New<span className={styles.hidden()}> thread</span>
    </>
  ) : (
    <>
      {newCount(fresh.count)}
      <span className={styles.hidden()}>
        {fresh.count === 1 ? " reply" : " replies"}
      </span>
    </>
  );
}

/** Why a thread is in the Following feed, as the row says it. */
export const WHY: Record<FollowReason, string> = {
  started: "You started this",
  replied: "You replied",
  followed: "You follow this thread",
  channel: "You follow this channel",
};

/**
 * The line under the title. A body keeps a mention as <@user_id>; the row
 * knows the few people around the thread, and names the ones it can. A reply
 * is led by who said it; the opening post is the author's, who is named below.
 */
export function previewLine(thread: Thread): string | null {
  if (!thread.preview) return null;
  const known: Member[] = [
    thread.author,
    thread.preview.author,
    ...thread.participants,
  ];
  const text = thread.preview.text.replace(MENTION_PATTERN, (_, id: string) => {
    const member = known.find((m) => m.id === id);
    return member ? `@${member.handle}` : "@member";
  });
  return thread.replyCount > 0
    ? `${thread.preview.author.displayName}: ${text}`
    : text;
}

/** Parts of a line, with the chart's middle dot between them. */
function dot(parts: ReactNode[]): ReactNode[] {
  return parts.flatMap((part, i) =>
    i
      ? [
          <span key={`dot-${i}`} aria-hidden="true">
            ·
          </span>,
          part,
        ]
      : [part],
  );
}

export interface ThreadRowProps {
  thread: Thread;
  /** Name the channel on the row: everywhere but inside the channel itself. */
  showChannel: boolean;
  /** Draw a pinned thread as the one quiet line it is at the head of a channel. */
  pinnedLine?: boolean;
  now?: Date;
}

export function ThreadRow({
  thread,
  showChannel,
  pinnedLine = false,
  now,
}: ThreadRowProps) {
  const fresh = freshOf(thread);
  const styles = threadRowStyles({ unread: fresh !== null });
  const to = routed(paths.thread(thread.id, thread.slug));
  const title = keepRanges(thread.title);

  if (pinnedLine && thread.pinned)
    return (
      <a {...to} className={styles.pinned()}>
        <Pin
          className={styles.pin()}
          size={15}
          strokeWidth={1.5}
          aria-hidden="true"
        />
        <span className={styles.pinnedTitle()}>{title}</span>
        {fresh && (
          <span className={styles.fresh()}>
            <FreshWords fresh={fresh} />
          </span>
        )}
        <span className={styles.pinnedLabel()}>Pinned</span>
      </a>
    );

  const preview = previewLine(thread);
  const replies = thread.replyCount;
  return (
    <a {...to} className={styles.row()}>
      <Avatar
        name={thread.author.displayName}
        face={faceOf(thread.author)}
        src={thread.author.avatarUrl}
        className={styles.face()}
      />
      <div className={styles.main()}>
        <h2 className={styles.title()}>
          <span className={styles.titleText()}>{title}</span>
        </h2>
        {preview && (
          <p className={styles.preview()}>
            <Excerpt text={preview} />
          </p>
        )}
        <p className={styles.byline()}>
          <span className={styles.by()}>
            <span>{thread.author.displayName}</span>
            <span aria-hidden="true">·</span>
          </span>
          {dot(
            [
              showChannel && <span key="channel">{thread.channel.name}</span>,
              ...thread.tags.map((tag) => (
                <span key={tag.id}>{tag.label}</span>
              )),
              thread.why && (
                <span key="why" className={styles.why()}>
                  {WHY[thread.why]}
                </span>
              ),
              <time key="when" dateTime={thread.lastMessageAt}>
                {ago(thread.lastMessageAt, now)}
              </time>,
            ].filter(Boolean),
          )}
        </p>
      </div>
      {thread.thumbnail && (
        <img
          className={styles.thumb()}
          src={thread.thumbnail.url}
          alt=""
          loading="lazy"
        />
      )}
      {(replies > 0 || fresh) && (
        <div className={styles.stats()}>
          {replies > 0 && thread.participants.length > 0 && (
            <Faces
              className={styles.faces()}
              on="sunken"
              people={thread.participants.slice(0, 3).map((member) => ({
                id: member.id,
                name: member.displayName,
                face: faceOf(member),
                src: member.avatarUrl,
              }))}
            />
          )}
          <span className={styles.count()}>
            {replies > 0 && (
              <Figure value={replies} label={replyWords(replies)} />
            )}
            {fresh && (
              <span className={styles.fresh()}>
                <FreshWords fresh={fresh} />
              </span>
            )}
          </span>
        </div>
      )}
    </a>
  );
}
