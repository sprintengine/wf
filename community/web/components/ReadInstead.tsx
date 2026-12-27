/**
 * Threads worth opening from a page with nothing on it: those with replies
 * the reader has not seen, or, with none, the latest. Up to three, in the
 * list's own rows. Nothing while they load or if they cannot be had: they are
 * a way on, not what was asked for.
 */
import { Heading } from "../../../ui";
import { tv } from "../../../ui/tv";
import type { Thread } from "../../shared/types";
import { useThreadFeed, type FeedSource } from "../hooks";
import { threadListStyles } from "./ThreadList";
import { ThreadRow, freshOf } from "./ThreadRow";

export const readInsteadStyles = tv({
  slots: { base: "grid min-w-0 gap-3 pt-3" },
});

const LATEST: FeedSource = { kind: "latest" };
const MOST = 3;

/** What is offered, and the words over it. */
export function worthReading(threads: readonly Thread[]) {
  const replied = threads.filter(
    (thread) => freshOf(thread)?.kind === "replies",
  );
  return replied.length
    ? { title: "Threads with new replies", threads: replied.slice(0, MOST) }
    : { title: "Latest threads", threads: threads.slice(0, MOST) };
}

export function ReadInstead() {
  const { state } = useThreadFeed(LATEST);
  if (state.status !== "ready" || !state.items.length) return null;
  const { title, threads } = worthReading(state.items);
  return (
    <section className={readInsteadStyles().base()}>
      <Heading>{title}</Heading>
      <ul className={threadListStyles().list()}>
        {threads.map((thread) => (
          <li key={thread.id}>
            <ThreadRow thread={thread} showChannel />
          </li>
        ))}
      </ul>
    </section>
  );
}
