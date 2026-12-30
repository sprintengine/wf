/**
 * The webcam beside the hour's cards, in the satellite picture's place
 * (report/PhotoLoupe.tsx). Pressing it opens it large. `children` is the control over its corner.
 */
import { Maximize2 } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Dialog, Pressable } from "../../../ui";
import { tv } from "../../../ui/tv";
import type { Conditions } from "./conditions";
import { WebcamPicture, type WebcamWind } from "./WebcamPicture";
import type { Webcam } from "./webcams";

const styles = tv({
  slots: {
    root: "relative m-0 h-72 min-w-0 overflow-hidden rounded-surface bg-photo-shade on-card wide:h-auto wide:min-h-48",
    open: "absolute inset-0 rounded-surface",
    mark: "absolute top-2 right-2 grid size-control-sm place-items-center rounded-full bg-glass text-ink backdrop-blur-glass reduced-transparency:bg-solid reduced-transparency:backdrop-filter-none",
    large:
      "relative aspect-video w-full shrink-0 overflow-hidden rounded-surface",
  },
});

export function WebcamCard({
  webcam,
  conditions,
  wind,
  when,
  day,
  onFail,
  children,
}: {
  webcam: Webcam;
  conditions: Conditions;
  wind: WebcamWind;
  when: string;
  /** The hour with its day, for the large picture: "Thu 31 Dec, 14:00". */
  day: string;
  onFail: () => void;
  children?: ReactNode;
}) {
  const [large, setLarge] = useState(false);
  const s = styles();
  const picture = { webcam, conditions, wind, when, onFail };
  return (
    <figure className={s.root()} data-webcam>
      <WebcamPicture {...picture} held={large} beside />
      <Pressable
        className={s.open()}
        aria-label={`See ${webcam.title} larger`}
        onClick={() => setLarge(true)}
      >
        <span className={s.mark()} aria-hidden="true">
          <Maximize2 size={16} />
        </span>
      </Pressable>
      {children}
      <Dialog
        open={large}
        onClose={() => setLarge(false)}
        size="picture"
        title={webcam.title}
        aside={day}
      >
        {large && (
          <div className={s.large()}>
            <WebcamPicture {...picture} />
          </div>
        )}
      </Dialog>
    </figure>
  );
}
