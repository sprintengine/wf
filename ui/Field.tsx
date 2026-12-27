import type { ReactNode } from "react";
import { tv } from "./tv";

export const fieldStyles = tv({
  slots: {
    // `group/field` is what lets the control inside read `data-invalid`.
    base: "group/field grid min-w-0 content-start gap-2",
    // The label above in grey, in sentence case; a hint under the control.
    head: "flex min-w-0 items-baseline justify-between gap-2",
    label: "font-body text-body font-medium text-ink-2",
    // Said once, at the end of the label's line, so a field that may be left
    // is no taller than one that may not.
    optional: "shrink-0 font-body text-label text-ink-muted",
    hint: "font-body text-body leading-normal text-ink-muted",
    error: "font-body text-body text-warn",
  },
});

export interface FieldProps {
  label: ReactNode;
  hint?: ReactNode;
  /** It may be left empty, and says so beside its name. */
  optional?: boolean;
  /** What is wrong, in words. The control inside turns warm with it. */
  error?: string;
  htmlFor?: string;
  className?: string;
  children: ReactNode;
}

/** A label, the control it names, and what is wrong with it if anything is. */
export function Field({
  label,
  hint,
  optional = false,
  error,
  htmlFor,
  className,
  children,
}: FieldProps) {
  const styles = fieldStyles();
  return (
    <div
      className={styles.base({ className })}
      data-invalid={error ? "" : undefined}
    >
      <div className={styles.head()}>
        <label className={styles.label()} htmlFor={htmlFor}>
          {label}
        </label>
        {optional && <span className={styles.optional()}>Optional</span>}
      </div>
      {children}
      {hint && <small className={styles.hint()}>{hint}</small>}
      {error && (
        <span className={styles.error()} role="alert">
          {error}
        </span>
      )}
    </div>
  );
}
