/**
 * The webcam beside the hour's cards, in the satellite picture's place
 * (report/PhotoLoupe.tsx). `children` is the control over its corner.
 */
import type { ComponentProps, ReactNode } from "react";
import { WebcamPicture } from "./WebcamPicture";

export function WebcamCard({
  children,
  ...picture
}: ComponentProps<typeof WebcamPicture> & { children?: ReactNode }) {
  return (
    <figure
      className="relative m-0 h-72 min-w-0 overflow-hidden rounded-surface bg-photo-shade on-card wide:h-auto wide:min-h-48"
      data-webcam
    >
      <WebcamPicture {...picture} />
      {children}
    </figure>
  );
}
