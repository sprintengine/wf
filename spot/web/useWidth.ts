import { useLayoutEffect, useRef, useState } from "react";

/** The width of an element, kept current, for the curves drawn at real size:
 * never under `least`, where a curve would be squeezed past reading. */
export function useWidth<T extends HTMLElement>(fallback = 360, least = 280) {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(fallback);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    setWidth(element.clientWidth || fallback);
    if (typeof ResizeObserver === "undefined") return;
    const watch = new ResizeObserver(([entry]) =>
      setWidth(Math.max(least, Math.round(entry.contentRect.width))),
    );
    watch.observe(element);
    return () => watch.disconnect();
  }, [fallback, least]);
  return [ref, width] as const;
}
