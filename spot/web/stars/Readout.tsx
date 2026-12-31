import type { ReactNode } from "react";
import { tv } from "../../../ui/tv";

const styles = tv({
  slots: {
    base: "grid gap-2",
    title: "font-body text-lead text-ink tabular-nums",
    words: "m-0 font-body text-body text-ink-2 tabular-nums",
  },
});

/** One square of a grid in words: what it is, its stars, and why. */
export function Readout({
  title,
  words,
  children,
}: {
  title: string;
  words: string;
  /** The stars. */
  children: ReactNode;
}) {
  const s = styles();
  return (
    <div className={s.base()}>
      <span className={s.title()}>{title}</span>
      {children}
      <p className={s.words()}>{words}</p>
    </div>
  );
}
