/**
 * A message's reactions: a chip per emoji with its count, and the picker that
 * adds one. The picker offers the fixed list and nothing else; the API
 * refuses anything outside it.
 */
import { SmilePlus } from "lucide-react";
import { Button, Chip, Popover } from "../../../ui";
import { tv } from "../../../ui/tv";
import { REACTIONS, type Message, type Reaction } from "../../shared/types";

export const reactionStyles = tv({
  slots: {
    base: "flex flex-wrap items-center gap-1.5",
    count: "tabular-nums",
    // A face is read as a picture: a step up from a button's words.
    face: "text-prose",
  },
});

/** The chips to draw: the emoji with at least one reaction, in the list's own order. */
export function reactionChips(
  message: Pick<Message, "reactions" | "myReactions">,
): { emoji: Reaction; count: number; mine: boolean }[] {
  return REACTIONS.flatMap((emoji) => {
    const count = message.reactions[emoji] ?? 0;
    return count > 0
      ? [{ emoji, count, mine: message.myReactions?.includes(emoji) ?? false }]
      : [];
  });
}

export interface ReactionsProps {
  message: Pick<Message, "reactions" | "myReactions">;
  /** Put this reaction on, or take it off. Signed out, the page asks for a sign-in. */
  onReact: (emoji: Reaction, on: boolean) => void;
  /** The add button beside the chips. A message's toolbar has one of its own. */
  picker?: boolean;
  className?: string;
}

export function Reactions({
  message,
  onReact,
  picker = false,
  className,
}: ReactionsProps) {
  const chips = reactionChips(message);
  if (!chips.length && !picker) return null;
  const styles = reactionStyles();
  return (
    <div className={styles.base({ className })}>
      {chips.map(({ emoji, count, mine }) => (
        <Chip
          key={emoji}
          pressed={mine}
          aria-label={`${emoji} ${count}, ${mine ? "take yours off" : "add yours"}`}
          onClick={() => onReact(emoji, !mine)}
        >
          <span aria-hidden="true">{emoji}</span>
          <span aria-hidden="true" className={styles.count()}>
            {count}
          </span>
        </Chip>
      ))}
      {picker && (
        <ReactionPicker mine={message.myReactions ?? []} onReact={onReact} />
      )}
    </div>
  );
}

export interface ReactionPickerProps {
  mine: readonly Reaction[];
  onReact: (emoji: Reaction, on: boolean) => void;
  onOpenChange?: (open: boolean) => void;
  /** Which way the faces open. A message's toolbar opens them upwards. */
  side?: "top" | "bottom";
}

/** The panel's faces: the fixed twelve and nothing else, each a toggle. */
export function ReactionFaces({
  mine,
  onReact,
}: Pick<ReactionPickerProps, "mine" | "onReact">) {
  return REACTIONS.map((emoji) => {
    const on = mine.includes(emoji);
    return (
      <Button
        key={emoji}
        variant="quiet"
        size="sm"
        icon
        className={reactionStyles().face()}
        pressed={on}
        aria-label={emoji}
        onClick={() => onReact(emoji, !on)}
      >
        {emoji}
      </Button>
    );
  });
}

/** The add button, and the faces under it. */
export function ReactionPicker({
  mine,
  onReact,
  onOpenChange,
  side,
}: ReactionPickerProps) {
  return (
    <Popover
      variant="quiet"
      size="sm"
      side={side}
      icon
      aria-label="Add a reaction"
      panelLabel="Reactions"
      grid
      onOpenChange={onOpenChange}
      label={<SmilePlus size={16} strokeWidth={1.75} aria-hidden="true" />}
    >
      {(close) => (
        <ReactionFaces
          mine={mine}
          onReact={(emoji, on) => {
            close();
            onReact(emoji, on);
          }}
        />
      )}
    </Popover>
  );
}
