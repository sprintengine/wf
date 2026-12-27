import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "./Button";
import { tv } from "./tv";

export const pagerStyles = tv({
  slots: {
    base: "flex items-center justify-center gap-3 pt-2 max-wide:gap-1",
    pages: "flex items-center gap-1",
    // A figure, so the figures' face.
    page: "font-mono tabular-nums",
    gap: "font-mono text-label text-ink-muted",
    word: "max-wide:sr-only",
    hidden: "sr-only",
  },
});

export interface PagerProps {
  /** The page in view, counted from one. */
  page: number;
  pageSize: number;
  total: number;
  onPage: (page: number) => void;
  className?: string;
}

/** How many pages `total` rows make. Never none: an empty list is one page. */
export const pageCount = (total: number, pageSize: number) =>
  Math.max(1, Math.ceil(total / pageSize));

/**
 * The pages to write out: the first, the last, the one in view and its
 * neighbours. `null` is a gap, and only ever stands for two pages or more.
 */
export function pagesShown(page: number, pages: number): (number | null)[] {
  const shown: (number | null)[] = [];
  let last = 0;
  for (let n = 1; n <= pages; n++) {
    if (n !== 1 && n !== pages && Math.abs(n - page) > 1) continue;
    if (n - last === 2) shown.push(n - 1);
    else if (n - last > 2) shown.push(null);
    shown.push(n);
    last = n;
  }
  return shown;
}

/** Previous, the pages, and next. Nothing when everything fits on one page. */
export function Pager({
  page,
  pageSize,
  total,
  onPage,
  className,
}: PagerProps) {
  const pages = pageCount(total, pageSize);
  if (pages <= 1) return null;
  const styles = pagerStyles();
  return (
    <nav className={styles.base({ className })} aria-label="Pages">
      <Button
        variant="outline"
        size="sm"
        disabled={page <= 1}
        onClick={() => onPage(page - 1)}
      >
        <ChevronLeft size={16} aria-hidden="true" />
        <span className={styles.word()}>Previous</span>
      </Button>
      <span className={styles.hidden()} aria-live="polite">
        Page {page} of {pages}
      </span>
      <span className={styles.pages()}>
        {pagesShown(page, pages).map((n, i) =>
          n === null ? (
            <span key={`gap-${i}`} className={styles.gap()} aria-hidden="true">
              …
            </span>
          ) : (
            <Button
              key={n}
              variant={n === page ? "soft" : "quiet"}
              size="sm"
              icon
              className={styles.page()}
              aria-label={`Page ${n}`}
              aria-current={n === page ? "page" : undefined}
              onClick={() => n !== page && onPage(n)}
            >
              {n}
            </Button>
          ),
        )}
      </span>
      <Button
        variant="outline"
        size="sm"
        disabled={page >= pages}
        onClick={() => onPage(page + 1)}
      >
        <span className={styles.word()}>Next</span>{" "}
        <ChevronRight size={16} aria-hidden="true" />
      </Button>
    </nav>
  );
}
