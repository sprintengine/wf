import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { dayRow } from "./finder/finder";
import { SpotCard, type SpotCardProps } from "./finder/SpotCard";
import { irishDate } from "./strip";

/** The room between the card and what is over it. */
const GAP = 8;

/**
 * One spot at the hour the map shows, where no list stands beside the map:
 * its card, as the list draws it, over the strip of hours at the map's foot,
 * opened by a tap on its pill. The card opens its page, as a second tap on the
 * pill does. A tap away from the spots closes it (src/App.tsx `tapChart`), as
 * does Escape. (The full chart shows a chosen spot's forecast in its scrub
 * bar, src/ScrubBar.tsx.)
 *
 * It tells the page the room it takes (`onRoom`), so the map keeps its pills
 * and the spot itself clear of it.
 */
export default function SpotPeek({
  onRoom,
  onClose,
  ...card
}: Omit<SpotCardProps, "day" | "isToday" | "km" | "best"> & {
  onRoom: (px: number) => void;
  onClose: () => void;
}) {
  const { spot, strip, shown, now } = card;
  const date = irishDate(shown);
  const day = useMemo(
    () => dayRow(strip, spot, date, now),
    [strip, spot.id, date, now],
  );
  const box = useRef<HTMLDivElement>(null);
  const latest = useRef({ onRoom, onClose });
  latest.current = { onRoom, onClose };
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => latest.current.onRoom(el.offsetHeight + GAP);
    measure();
    const sized = new ResizeObserver(measure);
    sized.observe(el);
    return () => {
      sized.disconnect();
      latest.current.onRoom(0);
    };
  }, []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") latest.current.onClose();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  return (
    <div
      ref={box}
      className="spot-peek"
      role="group"
      aria-label={spot.name}
      data-spot-peek={spot.id}
    >
      <SpotCard
        {...card}
        km={null}
        day={day}
        isToday={date === irishDate(now)}
      />
    </div>
  );
}
