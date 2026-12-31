import { useRef, useState, type ReactNode } from "react";
import { Button, type ButtonProps } from "./Button";
import { RING_WITHIN, tv } from "./tv";

/** The files a browser's control holds, handed over and then forgotten. */
function take(input: HTMLInputElement, onFiles: (files: File[]) => void) {
  const files = [...(input.files ?? [])];
  // Forgotten first, so that the same file can be chosen twice.
  input.value = "";
  if (files.length) onFiles(files);
}

interface Asked {
  /** The kinds of file offered, as an input's `accept`. */
  accept?: string;
  /** Several at once. */
  multiple?: boolean;
  /** What was chosen: never empty, and one file unless `multiple`. */
  onFiles: (files: File[]) => void;
  className?: string;
}

export type FileButtonProps = Asked &
  Pick<ButtonProps, "variant" | "size"> &
  (
    | { icon: true; "aria-label": string }
    | { icon?: false; "aria-label"?: string }
  ) & {
    disabled?: boolean;
    /** Opens a phone's own camera at once: the one on its back. */
    capture?: "environment";
    /** What the button says, "Choose a file", or its icon. */
    children: ReactNode;
  };

/**
 * A button that asks for a file. The browser's own control is hidden behind
 * it, out of the tab order and unseen by a screen reader: the button is the
 * control.
 */
export function FileButton({
  accept,
  capture,
  multiple,
  onFiles,
  ...button
}: FileButtonProps) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <input
        ref={input}
        type="file"
        accept={accept}
        capture={capture}
        multiple={multiple}
        hidden
        onChange={(event) => take(event.currentTarget, onFiles)}
      />
      <Button {...button} onClick={() => input.current?.click()} />
    </>
  );
}

/*
 * The way to add a picture, in the shape of what it will become: a filled tile
 * with no frame, a shade deeper under the pointer or under a dragged file.
 */
export const fileTileStyles = tv({
  slots: {
    base: [
      "relative grid cursor-pointer place-items-center overflow-hidden rounded-control bg-well p-2",
      "text-center font-body text-body text-ink-muted transition-colors duration-fast",
      "hover:bg-raised hover:text-ink data-over:bg-raised data-over:text-ink",
      RING_WITHIN,
    ],
    words: "flex flex-col items-center gap-1.5",
    // The browser's own control, over the whole tile and invisible on it.
    input: "absolute inset-0 cursor-pointer opacity-0",
  },
});

export interface FileTileProps extends Asked {
  /** Its name, for a screen reader. */
  "aria-label": string;
  /** An icon, and a word or two under it where the tile has room. */
  children: ReactNode;
}

/** A tile among pictures that adds more: pressed, or a file dropped on it. */
export function FileTile({
  accept,
  multiple,
  onFiles,
  className,
  "aria-label": label,
  children,
}: FileTileProps) {
  const [over, setOver] = useState(false);
  const styles = fileTileStyles();
  return (
    <label
      className={styles.base({ className })}
      data-over={over || undefined}
      onDragOver={(event) => {
        event.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(event) => {
        event.preventDefault();
        setOver(false);
        const files = [...event.dataTransfer.files];
        if (files.length) onFiles(multiple ? files : files.slice(0, 1));
      }}
    >
      <input
        className={styles.input()}
        type="file"
        accept={accept}
        multiple={multiple}
        aria-label={label}
        onChange={(event) => take(event.currentTarget, onFiles)}
      />
      <span className={styles.words()}>{children}</span>
    </label>
  );
}
