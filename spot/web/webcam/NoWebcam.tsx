/** The webcam's place at a spot that has none yet, and the way to help with it. */
import { Video } from "lucide-react";
import type { ReactNode } from "react";
import { Button, Force5 } from "../../../ui";

export function NoWebcam({
  href,
  children,
}: {
  /** The page that adds one. */
  href: string;
  /** The control over the corner. */
  children: ReactNode;
}) {
  return (
    <section
      className="relative grid min-h-72 min-w-0 place-content-center justify-items-center gap-2 rounded-surface bg-sunken px-6 pt-16 pb-8 text-center on-card wide:min-h-48"
      data-no-webcam
    >
      <h2 className="m-0 font-body text-lead text-ink">
        No <Force5 /> webcam here
      </h2>
      <p className="m-0 max-w-form text-body text-ink-2">
        Film it and add one for the community.
      </p>
      <Button className="mt-2" href={href}>
        <Video size={18} strokeWidth={1.75} aria-hidden="true" />
        Add a webcam
      </Button>
      {children}
    </section>
  );
}
