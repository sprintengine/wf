import { useRef } from "react";
import { Button, type ButtonProps } from "./Button";

export interface FileButtonProps {
  /** What the button says: "Choose a file". */
  children: string;
  /** The kinds of file offered, as an input's `accept`. */
  accept?: string;
  onFile: (file: File) => void;
  variant?: ButtonProps["variant"];
  size?: ButtonProps["size"];
  className?: string;
}

/**
 * A button that asks for one file. The browser's own control is hidden behind
 * it, and forgets the file once it is handed over, so that the same one can
 * be chosen twice.
 */
export function FileButton({
  children,
  accept,
  onFile,
  variant,
  size,
  className,
}: FileButtonProps) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <input
        ref={input}
        type="file"
        accept={accept}
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) onFile(file);
          event.target.value = "";
        }}
      />
      <Button
        variant={variant}
        size={size}
        className={className}
        onClick={() => input.current?.click()}
      >
        {children}
      </Button>
    </>
  );
}
