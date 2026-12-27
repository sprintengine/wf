/**
 * A button that opens a small panel under itself: the Following menu, a
 * thread's overflow, the reaction picker. A disclosure, as the site menu is,
 * not a menubar: the panel holds ordinary buttons, Tab moves through them,
 * and Escape, a press outside or focus leaving closes it.
 */
import { Check } from "lucide-react";
import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Button, type ButtonProps } from "./Button";
import { RING, tv } from "./tv";

export const popoverStyles = tv({
  slots: {
    base: "relative inline-flex",
    // The kit's floating card (ui/Card `float`), hung from its trigger: the
    // ground with the float shadow, and in dark a faint edge. Padded clear of
    // its corner, so a row's ring is not cut by it.
    panel:
      "absolute z-popover flex w-max min-w-44 flex-col gap-0.5 rounded-surface bg-ground p-1.5 font-body shadow-float animate-menu-in motion-reduce:animate-none dark:ring-1 dark:ring-line",
    // A row of a panel that is a list of choices: a wash under the pointer.
    item: [
      "flex min-h-control-md w-full cursor-pointer items-center justify-start gap-2 rounded-control border-0 bg-transparent px-2.5 text-left font-body text-body font-medium whitespace-nowrap text-ink-2",
      "pointer-coarse:min-h-touch not-disabled:hover:bg-sunken not-disabled:hover:text-ink",
      RING,
    ],
    check: "ml-auto shrink-0",
  },
  variants: {
    align: { start: { panel: "left-0" }, end: { panel: "right-0" } },
    // Over the trigger where what is under it would be covered: the reply
    // slot is docked over the foot of the stream.
    side: {
      bottom: { panel: "top-full mt-1" },
      top: { panel: "bottom-full mb-1" },
    },
    // The picker is a grid of faces, not a list of words.
    grid: { true: { panel: "min-w-0 grid grid-cols-6 gap-0.5" } },
    // It takes something away: the warm ink, as the kit's danger button has.
    danger: { true: { item: "text-warn not-disabled:hover:text-warn" } },
    // The choice that stands: heavier, and ticked.
    chosen: { true: { item: "font-semibold text-ink" } },
  },
  defaultVariants: { align: "end", side: "bottom" },
});

type TriggerProps = Pick<ButtonProps, "variant" | "size" | "pressed"> &
  (
    | { icon: true; "aria-label": string }
    | { icon?: false; "aria-label"?: string }
  );

export type PopoverProps = TriggerProps & {
  /** What the trigger shows. */
  label: ReactNode;
  align?: "start" | "end";
  side?: "top" | "bottom";
  grid?: boolean;
  /** Names the panel for a screen reader. */
  panelLabel: string;
  disabled?: boolean;
  className?: string;
  /** Told when the panel opens or closes, for a parent that stays drawn while it is open. */
  onOpenChange?: (open: boolean) => void;
  /** The panel's content, given the way to close it. */
  children: (close: () => void) => ReactNode;
};

export interface PopoverItemProps {
  /** One of several, and the one that stands: said with `aria-current` and a tick. */
  chosen?: boolean;
  /** It removes something for good, and says so in the warm ink. */
  danger?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}

/** A row of a panel that lists choices or actions. */
export function PopoverItem({
  chosen,
  danger,
  disabled,
  onClick,
  children,
}: PopoverItemProps) {
  const styles = popoverStyles({ chosen: chosen === true, danger });
  return (
    <button
      type="button"
      className={styles.item()}
      aria-current={chosen ? "true" : undefined}
      disabled={disabled}
      onClick={onClick}
    >
      {children}
      {chosen && (
        <Check
          className={styles.check()}
          size={14}
          strokeWidth={1.5}
          aria-hidden="true"
        />
      )}
    </button>
  );
}

/** How close a panel may come to the screen's edge. */
const MARGIN = 8;

/** The edge a panel hangs from: the other one where this runs off the screen. */
export function fitAlign(
  align: "start" | "end",
  panel: { left: number; right: number },
  width: number,
): "start" | "end" {
  if (align === "end" && panel.left < MARGIN) return "start";
  if (align === "start" && panel.right > width - MARGIN) return "end";
  return align;
}

/**
 * How far a panel has to be moved to stand clear of both edges of the screen:
 * a wide one hung from a button in the middle of a phone runs off whichever
 * edge it is hung from.
 */
export function fitShift(
  panel: { left: number; right: number },
  width: number,
): number {
  if (panel.right > width - MARGIN)
    return Math.max(width - MARGIN - panel.right, MARGIN - panel.left);
  return Math.max(0, MARGIN - panel.left);
}

export function Popover({
  label,
  align = "end",
  side,
  grid,
  panelLabel,
  disabled,
  className,
  onOpenChange,
  children,
  ...trigger
}: PopoverProps) {
  const [open, setOpenState] = useState(false);
  const panelId = useId();
  const root = useRef<HTMLSpanElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [fitted, setFitted] = useState(align);
  const [shift, setShift] = useState(0);
  const styles = popoverStyles({ align: fitted, side, grid });

  const setOpen = (next: boolean) => {
    setOpenState(next);
    onOpenChange?.(next);
  };
  // Closing by choice puts the focus back on the trigger; one engine never
  // focuses a button that was clicked, and would drop it onto the body.
  const close = () => {
    setOpen(false);
    button.current?.focus();
  };

  // Measured before it is painted, from the edge it was asked to hang from.
  useLayoutEffect(() => {
    const box = open ? panel.current?.getBoundingClientRect() : undefined;
    setFitted(box ? fitAlign(align, box, window.innerWidth) : align);
    setShift(0);
  }, [open, align]);
  useLayoutEffect(() => {
    const box = open ? panel.current?.getBoundingClientRect() : undefined;
    // From where it hangs, so less what it has been moved already.
    if (box)
      setShift(
        fitShift(
          { left: box.left - shift, right: box.right - shift },
          window.innerWidth,
        ),
      );
  }, [open, fitted, shift]);

  useEffect(() => {
    if (!open) return;
    panel.current?.querySelector<HTMLElement>("button, a[href]")?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      close();
    };
    const onPointerDown = (event: Event) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKeyDown, true);
    document.addEventListener("pointerdown", onPointerDown, true);
    return () => {
      document.removeEventListener("keydown", onKeyDown, true);
      document.removeEventListener("pointerdown", onPointerDown, true);
    };
    // `close` and `setOpen` are this render's, and only read while open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  return (
    <span
      ref={root}
      className={styles.base({ className })}
      onBlur={(event) => {
        if (
          open &&
          !event.currentTarget.contains(event.relatedTarget as Node | null)
        )
          setOpen(false);
      }}
    >
      <Button
        {...trigger}
        ref={button}
        disabled={disabled}
        aria-expanded={open}
        // The controlled element only exists while the panel does.
        aria-controls={open ? panelId : undefined}
        onClick={() => (open ? close() : setOpen(true))}
      >
        {label}
      </Button>
      {open && (
        <div
          ref={panel}
          id={panelId}
          className={styles.panel()}
          style={shift ? { translate: `${shift}px 0` } : undefined}
          role="group"
          aria-label={panelLabel}
          // One engine does not focus a button that is pressed: the focus
          // would fall to the body, and the blur above would take the panel
          // away before the press became a click.
          onMouseDown={(event) => event.preventDefault()}
        >
          {children(close)}
        </div>
      )}
    </span>
  );
}
