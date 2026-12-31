import type { ReactNode } from "react";
import { SeaScene } from "./SeaScene";
import { tv } from "./tv";

/*
 * Nothing here yet, nothing found, not found, could not load: where the list
 * or the page would be, the sea and its wave (SeaScene.tsx), then an Inter title, a line or two,
 * something worth opening instead, and at most two buttons. A part of a page
 * that failed is a `Notice` instead, and the rest of the page stays.
 */
export const emptyStyles = tv({
  slots: {
    base: "grid min-w-0 gap-5 font-body",
    page: "grid min-w-0 gap-5 pb-14",
    words: "grid min-w-0 gap-2",
    title: "m-0 font-body text-title text-balance text-ink",
    body: "grid max-w-form gap-2 text-prose leading-normal text-pretty text-ink-2",
    actions: "flex flex-wrap gap-2",
  },
  variants: {
    // The page is this and nothing else: the picture runs edge to edge, and
    // the words keep the page's own margin.
    wide: {
      true: {
        page: "mx-auto w-full max-w-page px-safe-4 pt-4 wide:px-safe-6",
        title: "text-big max-wide:text-big-sm",
      },
    },
  },
});

export interface EmptyProps {
  title: string;
  /** The title's level in the page's outline: a heading where it is the page's. */
  as?: "h1" | "h2" | "p";
  /** A whole page with no margin of its own: the picture runs edge to edge. */
  wide?: boolean;
  className?: string;
  /** Only what the title and the buttons cannot say: why, in a line. */
  children?: ReactNode;
  /** Something worth opening instead: spots with stars, threads with replies. */
  instead?: ReactNode;
  /** At most two buttons: the way on. */
  actions?: ReactNode;
  /** Something failed just now: read out at once, as a `Notice`'s alert is. */
  alert?: boolean;
}

/** Where a list would be, when there is nothing to list. */
export function Empty({
  title,
  as: Tag = "h2",
  wide = false,
  className,
  children,
  instead,
  actions,
  alert = false,
}: EmptyProps) {
  const styles = emptyStyles({ wide });
  return (
    <div className={styles.base({ className })}>
      <SeaScene wide={wide} />
      <div className={styles.page()} role={alert ? "alert" : undefined}>
        <div className={styles.words()}>
          <Tag className={styles.title()}>{title}</Tag>
          {children && <div className={styles.body()}>{children}</div>}
        </div>
        {instead}
        {actions && <div className={styles.actions()}>{actions}</div>}
      </div>
    </div>
  );
}
