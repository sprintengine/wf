/**
 * The webcam beside the hour's cards, in the satellite picture's place
 * (report/PhotoLoupe.tsx). At a spot with several, the arrows at its sides, or a
 * swipe, go round them. A webcam with a name says it, small and see-through.
 * `children` is the control over its corner.
 */
import { ChevronLeft, ChevronRight } from "lucide-react";
import {
  useRef,
  type ComponentProps,
  type PointerEvent,
  type ReactNode,
} from "react";
import { Pressable } from "../../../ui";
import { tv } from "../../../ui/tv";
import { WebcamPicture } from "./WebcamPicture";
import type { Webcam } from "./webcams";

/** How far a finger goes, in pixels, before it is a swipe. */
const SWIPE = 40;

const styles = tv({
  slots: {
    root: "relative m-0 h-72 min-w-0 touch-pan-y overflow-hidden rounded-surface bg-photo-shade on-card wide:h-auto wide:min-h-48",
    corner:
      "pointer-events-none absolute inset-x-2 top-2 flex flex-wrap items-start justify-between gap-2 *:pointer-events-auto",
    name: "ml-auto inline-flex h-6 items-center rounded-full bg-photo-pill/35 px-2.5 font-body text-label text-photo-line/90",
    // Only the arrow, light and see-through, in an area as large as a thumb.
    arrow: [
      "absolute top-1/2 grid h-20 w-12 -translate-y-1/2 place-items-center text-photo-line/75 transition-colors duration-fast hover:text-photo-line",
      // ui-lint-allow: a dark edge, so a white arrow shows on white water
      "drop-shadow-[0_0_3px_rgb(0_0_0/0.55)]",
    ],
  },
  variants: {
    side: {
      left: { arrow: "left-0.5" },
      right: { arrow: "right-0.5" },
    },
  },
});

export function WebcamCard({
  webcams,
  webcam,
  onWebcam,
  children,
  ...picture
}: ComponentProps<typeof WebcamPicture> & {
  /** All the spot has. */
  webcams: readonly Webcam[];
  onWebcam: (webcam: Webcam) => void;
  children?: ReactNode;
}) {
  const s = styles();
  const several = webcams.length > 1;
  const step = (by: number) => {
    const at = webcams.indexOf(webcam) + by + webcams.length;
    onWebcam(webcams[at % webcams.length]);
  };
  const from = useRef<number | null>(null);
  const lifted = (event: PointerEvent) => {
    const moved = from.current === null ? 0 : event.clientX - from.current;
    from.current = null;
    if (several && Math.abs(moved) > SWIPE) step(moved < 0 ? 1 : -1);
  };
  return (
    <figure
      className={s.root()}
      onPointerDown={(event) => {
        from.current = event.pointerType === "touch" ? event.clientX : null;
      }}
      onPointerUp={lifted}
      onPointerCancel={() => {
        from.current = null;
      }}
      data-webcam
    >
      <WebcamPicture webcam={webcam} {...picture} />
      {several && (
        <>
          <Pressable
            className={s.arrow({ side: "left" })}
            aria-label="Previous webcam"
            onClick={() => step(-1)}
          >
            <ChevronLeft size={32} strokeWidth={1.75} aria-hidden="true" />
          </Pressable>
          <Pressable
            className={s.arrow({ side: "right" })}
            aria-label="Next webcam"
            onClick={() => step(1)}
          >
            <ChevronRight size={32} strokeWidth={1.75} aria-hidden="true" />
          </Pressable>
        </>
      )}
      {(children || webcam.name) && (
        <div className={s.corner()}>
          {children}
          {webcam.name && (
            <span className={s.name()} data-webcam-name>
              {webcam.name}
            </span>
          )}
        </div>
      )}
    </figure>
  );
}
