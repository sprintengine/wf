import type { ButtonHTMLAttributes, Ref } from "react";
import { RING, tv } from "./tv";

/*
 * A press target with no look of its own, for a thing that is itself what is
 * pressed: a photograph's thumbnail, a day's card, a heading that folds. It
 * brings what every control owes (the reset, the ring, the cursor, a button's
 * type) and draws nothing, so the thing keeps its own shape. Anything whose
 * words are what is pressed is a Button, a Chip or a Row instead.
 */
export const pressableStyles = tv({
  base: [
    "cursor-pointer touch-manipulation border-0 bg-transparent p-0 text-left font-body text-ink",
    "transition-colors duration-fast disabled:cursor-default",
    RING,
  ],
});

export type PressableProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  ref?: Ref<HTMLButtonElement>;
};

export function Pressable({ className, ...props }: PressableProps) {
  return (
    <button
      type="button"
      {...props}
      className={pressableStyles({ className })}
    />
  );
}
