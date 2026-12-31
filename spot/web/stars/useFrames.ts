import { useEffect, useRef, type RefObject } from "react";

/** The moment a picture stands at for a reader who asks for less motion. */
const STILL = 1.4;

/**
 * Draws a moving picture: `draw` is given the seconds since it started, a
 * frame at a time, while the picture is in sight. For a reader who asks for
 * less motion it is one still, drawn again when what it shows changes.
 */
export function useFrames(
  picture: RefObject<Element | null>,
  draw: (seconds: number) => void,
) {
  const latest = useRef(draw);
  const clock = useRef(STILL);
  useEffect(() => {
    latest.current = draw;
    draw(clock.current);
  });
  useEffect(() => {
    const element = picture.current;
    if (!element) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;
    let before = 0;
    let seen = false;
    const tick = (now: number) => {
      // A tab that was away picks up where it was, not where it would be.
      if (before) clock.current += Math.min(0.1, (now - before) / 1000);
      before = now;
      latest.current(clock.current);
      frame = requestAnimationFrame(tick);
    };
    const settle = () => {
      cancelAnimationFrame(frame);
      before = 0;
      if (seen && !still.matches) frame = requestAnimationFrame(tick);
    };
    const watch = new IntersectionObserver(([entry]) => {
      seen = entry.isIntersecting;
      settle();
    });
    watch.observe(element);
    still.addEventListener("change", settle);
    return () => {
      cancelAnimationFrame(frame);
      watch.disconnect();
      still.removeEventListener("change", settle);
    };
  }, [picture]);
}
