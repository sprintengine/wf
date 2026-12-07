import { ChevronDown } from "lucide-react";
import type { ReactNode, Ref, SelectHTMLAttributes } from "react";
import { controlStyles } from "./control";
import { RING_WITHIN, tv } from "./tv";

export type SelectProps = SelectHTMLAttributes<HTMLSelectElement> & {
  /** A filter that is narrowing the results, as opposed to sitting at "any". */
  active?: boolean;
  /**
   * The page's own face for the choice, in place of the kit's box: a small
   * chip that names what is chosen in its own words. The native select is
   * laid unseen over it, so a press opens the platform's picker.
   */
  face?: ReactNode;
  ref?: Ref<HTMLSelectElement>;
};

const faced = tv({
  slots: {
    box: ["relative inline-flex rounded-full", RING_WITHIN],
    // Unseen, and a thumb's height round a face that is smaller than one.
    // At the input step, so a phone does not zoom the page to open it.
    input:
      "absolute -inset-x-1 -inset-y-3 cursor-pointer appearance-none border-0 text-input opacity-0",
  },
});

/** A native select: the platform's own picker, in the kit's box. */
export function Select({ active, face, className, ...props }: SelectProps) {
  if (face !== undefined) {
    const s = faced();
    return (
      <span className={s.box({ className })}>
        {face}
        <select {...props} className={s.input()} />
      </span>
    );
  }
  const styles = controlStyles({ kind: "select", active });
  return (
    <div className={styles.box({ className })}>
      <select {...props} className={styles.input()} />
      <ChevronDown
        className={styles.adornment()}
        size={16}
        aria-hidden="true"
      />
    </div>
  );
}
