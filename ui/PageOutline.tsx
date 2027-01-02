/**
 * The shape of a page whose own code is still on its way: the top bar's line,
 * a heading and what stands under it, so a press on a link is answered at once.
 *
 * It is in the entry's bundle, as ui/Failed.tsx is, and for the same reason
 * imports nothing of the kit, `tv` included: the bar's classes are
 * ui/TopBar.tsx's own, written out.
 */
const styles = {
  page: "flex min-h-dvh flex-col bg-ground",
  bar: "flex h-16 shrink-0 items-center justify-between border-0 border-b border-line px-safe-6 max-wide:h-14 max-wide:px-safe-4",
  main: "flex flex-col gap-4 px-safe-6 pt-8 max-wide:px-safe-4 max-wide:pt-5",
  part: "block animate-pulse rounded-control bg-line motion-reduce:animate-none",
};

const part = (size: string) => (
  <span className={`${styles.part} ${size}`} aria-hidden="true" />
);

export function PageOutline() {
  return (
    <div
      className={styles.page}
      role="status"
      aria-busy="true"
      aria-label="Loading"
      data-page-outline
    >
      <div className={styles.bar}>
        {part("h-5 w-32")}
        {part("h-5 w-20")}
      </div>
      <div className={styles.main}>
        {part("h-8 w-3/5 max-w-80")}
        {part("h-3 w-4/5 max-w-120")}
        {part("h-40 w-full")}
        {part("h-3 w-full")}
        {part("h-3 w-4/5")}
      </div>
    </div>
  );
}
