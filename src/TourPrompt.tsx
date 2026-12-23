/**
 * The first visit's one quiet offer: a 30-second tour, or no thanks. A chunk
 * of its own and only fetched on a first visit (src/tourOffer.ts); the tour
 * itself (src/Tour.tsx) only when it is taken. It stands on the chart rather
 * than over it, so nothing waits on an answer.
 */
import "./tour.css";
import { useEffect } from "react";
import { Button } from "../ui/Button";
import * as tourCopy from "../copy/tour";

export default function TourPrompt({
  onTour,
  onNo,
}: {
  onTour: () => void;
  onNo: () => void;
}) {
  useEffect(() => {
    const key = (event: KeyboardEvent) => event.key === "Escape" && onNo();
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onNo]);
  return (
    <div className="tour-prompt" role="dialog" aria-labelledby="tour-prompt-t">
      <h3 id="tour-prompt-t">{tourCopy.newHere}</h3>
      <p>{tourCopy.takeA30SecondTourOf}</p>
      <div className="tour-acts">
        <Button variant="primary" onClick={onTour}>
          {tourCopy.takeTheTour}
        </Button>
        <Button variant="quiet" onClick={onNo}>
          {tourCopy.noThanks}
        </Button>
      </div>
    </div>
  );
}
