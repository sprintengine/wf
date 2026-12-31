/**
 * How a finger, or a mouse, puts a phone's sheet away (ui/Dialog.tsx): it
 * follows the pull down, and let go far enough or flicked it slides off the
 * foot of the screen and closes; otherwise it springs back.
 *
 * The handle and the head pull it from anywhere. The rest of the sheet pulls
 * it only where a finger pulling down has nothing left to scroll.
 */

/**
 * Let go past CLOSE_AT pixels, or past FLICK_FROM and faster than FLICK pixels
 * a millisecond, the sheet closes. A short sheet closes at a third of itself.
 */
export const PULL = { CLOSE_AT: 110, FLICK_FROM: 16, FLICK: 0.5 } as const;

/** How long a sheet takes to go, or to spring back: the fast duration. */
const SLIDE_MS = 150;

export interface Pull {
  /** How far down it is, in pixels. */
  dy: number;
  /** How fast it last moved, in pixels a millisecond, and when. */
  speed: number;
  at: number;
}

/** Whether a sheet of this height, let go now, closes. */
export function pullCloses(pull: Pull, height: number, now: number): boolean {
  if (pull.dy > Math.min(PULL.CLOSE_AT, height / 3)) return true;
  // Held still before it is let go is not a flick.
  return (
    now - pull.at < 100 && pull.speed > PULL.FLICK && pull.dy > PULL.FLICK_FROM
  );
}

/** What of the sheet was taken hold of, or null where it is not to be pulled. */
function holdOn(host: HTMLElement, target: Element): "handle" | "body" | null {
  // The strip round the handle is the dialog itself.
  if (target === host || target.closest("[data-sheet-handle]")) return "handle";
  for (
    let el: Element | null = target;
    el && el !== host;
    el = el.parentElement
  ) {
    // Something above it is still to be scrolled into sight.
    if (el.scrollTop > 0) return null;
    // A control with a drag of its own.
    if (el.matches("input[type=range], [role=slider]")) return null;
    if (getComputedStyle(el).touchAction === "none") return null;
  }
  // What has been written is not thrown away by a scroll that overran: only
  // the handle closes a form with words in it.
  const written = [
    ...host.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(
      "textarea, input:not([type=checkbox], [type=radio], [type=range])",
    ),
  ].some((field) => !field.readOnly && field.value !== "");
  return written ? null : "body";
}

export interface SheetDragOptions {
  /** Whether it may be pulled now: not on a wide screen, nor while busy. */
  enabled: () => boolean;
  /** Whether a press here is on the backdrop, outside the box. */
  outside: (at: {
    target: unknown;
    clientX: number;
    clientY: number;
  }) => boolean;
  onClose: () => void;
}

/** Listen for the pull on a dialog; returns the way to stop. */
export function sheetDrag(
  host: HTMLDialogElement,
  { enabled, outside, onClose }: SheetDragOptions,
): () => void {
  let from: { x: number; y: number } | null = null;
  let pull: Pull | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  /** On its way off the screen: nothing more is heard until it has gone. */
  let going = false;

  const settle = () => {
    host.style.transition = "";
    host.style.transform = "";
    going = false;
  };
  const slide = (to: string, then: () => void) => {
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    host.style.transition = still ? "none" : `transform ${SLIDE_MS}ms ease-out`;
    host.style.transform = to;
    clearTimeout(timer);
    timer = setTimeout(then, still ? 0 : SLIDE_MS);
  };

  const begin = (x: number, y: number) => {
    from = { x, y };
    pull = null;
  };
  /** Follow the pointer; true while the sheet has it. */
  const move = (x: number, y: number, now: number): boolean => {
    if (!from) return false;
    if (!pull) {
      const dx = x - from.x;
      const dy = y - from.y;
      if (dx === 0 && dy === 0) return false;
      // Up or sideways: a scroll or a slip. The rest of it is the browser's.
      if (dy <= Math.abs(dx)) {
        from = null;
        return false;
      }
      // From here, so the sheet does not jump by what it took to tell.
      from = { x, y };
      pull = { dy: 0, speed: 0, at: now };
      clearTimeout(timer);
      host.style.transition = "none";
    }
    const dy = Math.max(0, y - from.y);
    pull = {
      dy,
      speed: (dy - pull.dy) / Math.max(now - pull.at, 1),
      at: now,
    };
    host.style.transform = `translateY(${dy}px)`;
    return true;
  };
  const end = (now: number, cancelled: boolean) => {
    const was = pull;
    from = null;
    pull = null;
    if (!was) return;
    if (cancelled || !pullCloses(was, host.offsetHeight, now)) {
      slide("", settle);
      return;
    }
    going = true;
    slide("translateY(100%)", () => {
      // Its own transition again, which keeps the backdrop while it fades.
      host.style.transition = "";
      onClose();
      // Closed, it stays out of sight while the backdrop fades; an owner
      // that kept it open gets it back.
      timer = setTimeout(() => {
        if (host.open) settle();
      }, SLIDE_MS);
    });
  };

  const usable = (target: EventTarget | null): target is Element =>
    !going &&
    target instanceof Element &&
    target.closest("dialog") === host &&
    enabled();

  // Touch events and not pointer events: once a browser has begun its own
  // scroll, or its pull to refresh, the pointer is taken away, and only a
  // touchmove that is refused stops that.
  const onTouchStart = (event: TouchEvent) => {
    const touch = event.touches[0];
    if (event.touches.length > 1) {
      end(event.timeStamp, true);
      return;
    }
    from = null;
    if (!usable(event.target)) return;
    const at = {
      target: event.target,
      clientX: touch.clientX,
      clientY: touch.clientY,
    };
    if (outside(at) || !holdOn(host, event.target)) return;
    begin(touch.clientX, touch.clientY);
  };
  const onTouchMove = (event: TouchEvent) => {
    const touch = event.touches[0];
    if (move(touch.clientX, touch.clientY, event.timeStamp) && event.cancelable)
      event.preventDefault();
  };
  const onTouchEnd = (event: TouchEvent) => end(event.timeStamp, false);
  const onTouchCancel = (event: TouchEvent) => end(event.timeStamp, true);

  // A mouse has the handle and the head alone: elsewhere it selects words.
  const onPointerDown = (event: PointerEvent) => {
    if (event.pointerType === "touch" || event.button !== 0) return;
    if (!usable(event.target) || outside(event)) return;
    if (event.target.closest("button, a, input, select")) return;
    if (holdOn(host, event.target) !== "handle") return;
    begin(event.clientX, event.clientY);
    host.setPointerCapture(event.pointerId);
  };
  const onPointerMove = (event: PointerEvent) => {
    if (event.pointerType !== "touch")
      move(event.clientX, event.clientY, event.timeStamp);
  };
  const onPointerEnd = (event: PointerEvent) => {
    if (event.pointerType !== "touch")
      end(event.timeStamp, event.type === "pointercancel");
  };

  // Opened again after it was pulled away: back in its place.
  settle();
  const stop = new AbortController();
  const { signal } = stop;
  host.addEventListener("touchstart", onTouchStart, { signal, passive: true });
  host.addEventListener("touchmove", onTouchMove, { signal, passive: false });
  host.addEventListener("touchend", onTouchEnd, { signal });
  host.addEventListener("touchcancel", onTouchCancel, { signal });
  host.addEventListener("pointerdown", onPointerDown, { signal });
  host.addEventListener("pointermove", onPointerMove, { signal });
  host.addEventListener("pointerup", onPointerEnd, { signal });
  host.addEventListener("pointercancel", onPointerEnd, { signal });
  return () => {
    stop.abort();
    clearTimeout(timer);
    if (!going) settle();
  };
}
