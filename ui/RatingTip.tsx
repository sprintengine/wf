/**
 * An hour's stars or its warning, explained where they are: hover them, focus
 * them or tap them and a card says what they rest on. The card is
 * positioned in the viewport and rendered into the document body, so a
 * table's horizontal scroller never clips it; it sits below the stars, or
 * above them when there is no room below, and closes on scroll, on Escape
 * and on a tap anywhere else.
 *
 * One card at a time: the next one closes the last at once. A mouse has to
 * rest on the stars for one to open, so that moving or scrolling past them
 * opens none.
 *
 * It is a floating card: the ground, the float shadow, a faint edge in dark.
 * A press on
 * the stars reaches the row they sit in too, so that a tap there chooses its
 * hour as one anywhere else in the row does.
 *
 * One explanation for the whole site: the spot page's hours (`md`) and the
 * map's dock and spot card (`sm`, fitted to a narrow cell) both open this.
 */
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { RING, tv, type VariantProps } from "./tv";

export const ratingTipStyles = tv({
  slots: {
    trigger: [
      "inline-flex items-center rounded-control border-0 bg-transparent text-ink",
      "cursor-help not-disabled:hover:bg-sunken",
      RING,
    ],
    // On the dialogs' layer: it is the one thing open, and it must clear the
    // spot page's sticky heads and the map's dock and boxes.
    card: "pointer-events-auto fixed z-dialog rounded-surface bg-ground p-4 text-left text-ink shadow-float dark:ring-1 dark:ring-line",
  },
  variants: {
    size: {
      // A row of the spot page's day.
      md: { trigger: "-mx-1 min-h-control-sm px-1" },
      // A cell of the map's dock, or its spot card.
      sm: { trigger: "-mx-0.5 min-h-5.5 px-0.5" },
    },
  },
  defaultVariants: { size: "md" },
});

/** The card's width, and how close it may come to the viewport's edges. */
const WIDTH = 320;
const MARGIN = 12;
const GAP = 6;
/** Long enough to cross from the stars into the card without it closing. */
const CLOSE_MS = 150;
/** How long a mouse rests on the stars before the card opens. */
const OPEN_MS = 200;

/** Puts away the card that is open or about to open: there is only ever one. */
let putAway: (() => void) | null = null;

interface Place {
  left: number;
  top: number;
  width: number;
}

export interface RatingTipProps {
  /** What the stars say, for a screen reader: "3 of 5 stars". */
  label: string;
  size?: VariantProps<typeof ratingTipStyles>["size"];
  /** On the stars' button: a hook for a table that fits it to its row. */
  className?: string;
  /** The stars themselves. */
  children: ReactNode;
  /** The explanation. */
  detail: ReactNode;
}

export function RatingTip({
  label,
  size,
  className,
  children,
  detail,
}: RatingTipProps) {
  const s = ratingTipStyles({ size });
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const timer = useRef(0);
  /** How the last press came: a mouse click pins the card, a tap toggles it. */
  const pointer = useRef("");
  /** Whether the keys' focus opened it, and so closes it as it leaves. */
  const keyed = useRef(false);
  const [state, setState] = useState<"shut" | "waiting" | "open">("shut");
  const open = state === "open";
  const [place, setPlace] = useState<Place | null>(null);

  const hide = useCallback(() => {
    window.clearTimeout(timer.current);
    if (putAway === hide) putAway = null;
    setState("shut");
  }, []);
  const take = () => {
    window.clearTimeout(timer.current);
    if (putAway !== hide) putAway?.();
    putAway = hide;
  };
  const show = () => {
    take();
    setState("open");
  };
  const showSoon = () => {
    take();
    if (open) return;
    setState("waiting");
    timer.current = window.setTimeout(show, OPEN_MS);
  };
  const hideSoon = () => {
    window.clearTimeout(timer.current);
    if (open) timer.current = window.setTimeout(hide, CLOSE_MS);
    else hide();
  };

  // Place the card once it has rendered and has a height to place.
  useLayoutEffect(() => {
    if (!open) {
      setPlace(null);
      return;
    }
    const box = trigger.current?.getBoundingClientRect();
    if (!box) return;
    const width = Math.min(WIDTH, window.innerWidth - MARGIN * 2);
    const left = Math.min(
      Math.max(box.left, MARGIN),
      window.innerWidth - width - MARGIN,
    );
    const height = card.current?.offsetHeight ?? 0;
    const below = box.bottom + GAP;
    const fitsBelow = below + height <= window.innerHeight - MARGIN;
    const top = fitsBelow ? below : Math.max(MARGIN, box.top - GAP - height);
    setPlace({ left, top, width });
  }, [open]);

  // While open, or about to: a scroll of what holds the stars moves them out
  // from under the card, so close it; so does Escape, and a tap outside both.
  useEffect(() => {
    if (state === "shut") return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") hide();
    };
    const onDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (trigger.current?.contains(target) || card.current?.contains(target))
        return;
      hide();
    };
    // The strip of days scrolling to the chosen one moves no stars.
    const onScroll = (event: Event) => {
      if ((event.target as Node).contains(trigger.current)) hide();
    };
    window.addEventListener("scroll", onScroll, {
      capture: true,
      passive: true,
    });
    window.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      window.removeEventListener("scroll", onScroll, { capture: true });
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [state, hide]);

  useEffect(
    () => () => {
      window.clearTimeout(timer.current);
      if (putAway === hide) putAway = null;
    },
    [hide],
  );

  return (
    <>
      <button
        ref={trigger}
        type="button"
        className={s.trigger({ className })}
        aria-label={label}
        aria-expanded={open}
        aria-describedby={open ? id : undefined}
        onPointerEnter={(event) => {
          if (event.pointerType === "mouse") showSoon();
        }}
        onPointerLeave={(event) => {
          if (event.pointerType === "mouse") hideSoon();
        }}
        onPointerDown={(event) => {
          pointer.current = event.pointerType;
        }}
        // Keyboard focus opens it; the focus a tap gives does not, or the
        // tap's own click would close it again at once.
        onFocus={(event) => {
          keyed.current = event.currentTarget.matches(":focus-visible");
          if (keyed.current) show();
        }}
        // A press gives up its focus at once (ui/useClickLeavesNoRing.ts), and
        // the card that it opened stays.
        onBlur={() => {
          if (keyed.current) hideSoon();
        }}
        onClick={() => {
          if (pointer.current === "mouse") show();
          else if (open) hide();
          else show();
          pointer.current = "";
        }}
      >
        {children}
      </button>
      {open &&
        createPortal(
          <div
            ref={card}
            id={id}
            role="tooltip"
            className={s.card()}
            data-rating-tip
            style={
              place
                ? { left: place.left, top: place.top, width: place.width }
                : { left: 0, top: 0, width: WIDTH, visibility: "hidden" }
            }
            onPointerEnter={show}
            onPointerLeave={(event) => {
              if (event.pointerType === "mouse") hideSoon();
            }}
          >
            {detail}
          </div>,
          document.body,
        )}
    </>
  );
}
