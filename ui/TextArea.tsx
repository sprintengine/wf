import type { ReactNode, Ref, TextareaHTMLAttributes } from "react";
import { controlStyles } from "./control";

export type TextAreaProps = TextareaHTMLAttributes<HTMLTextAreaElement> & {
  /**
   * A message box: one line tall, growing with what is written up to a limit
   * and then scrolling, in place of a tall box to fill.
   */
  grow?: boolean;
  /** Beside the words, inside the box: a message's send button. */
  end?: ReactNode;
  /** Under the words, inside the box: the pictures going with them. */
  under?: ReactNode;
  ref?: Ref<HTMLTextAreaElement>;
};

export function TextArea({
  className,
  grow = false,
  end,
  under,
  ...props
}: TextAreaProps) {
  const styles = controlStyles({
    kind: grow ? "message" : "area",
    ended: end != null,
  });
  const field = <textarea {...props} className={styles.input()} />;
  return (
    <div className={styles.box({ className })}>
      {under ? (
        <div className={styles.stack()}>
          {field}
          {under}
        </div>
      ) : (
        field
      )}
      {end}
    </div>
  );
}
