/**
 * What a page that could not be drawn leaves in its place: one line and a way
 * to load it again, never an empty screen. React takes the whole page away when
 * a part of it throws, and a page whose own bundle did not arrive (the network
 * dropped, or a deploy replaced the file) throws the same way.
 *
 * It is in the entry's bundle (src/main.tsx), since it stands for the bundles
 * that failed, so it imports nothing of the kit, `tv` included: the classes are
 * the filled Button's, written out.
 */
import { Component, type ReactNode } from "react";

const styles = {
  page: "grid min-h-dvh content-center justify-items-center gap-5 bg-ground px-safe-4 text-center font-body text-ink",
  title: "m-0 font-body text-title text-balance",
  button:
    "inline-flex h-control-md cursor-pointer items-center justify-center rounded-full border border-transparent bg-accent px-4 font-body text-body font-medium text-accent-ink hover:opacity-90 pointer-coarse:min-h-touch focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current",
};

export function FailedPage() {
  return (
    <main role="alert" className={styles.page}>
      <h1 className={styles.title}>This page didn’t load</h1>
      <button
        type="button"
        className={styles.button}
        onClick={() => window.location.reload()}
      >
        Reload
      </button>
    </main>
  );
}

export class PageBoundary extends Component<
  {
    children: ReactNode;
    /** What stands for a part of a page, which the rest does without. */
    instead?: ReactNode;
  },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    const { children, instead = <FailedPage /> } = this.props;
    return this.state.failed ? instead : children;
  }
}
