/**
 * Over the satellite picture where a spot's webcam should be: that it did not
 * load and why, in words a rider can send us in a screenshot. Pressed, it is
 * tried again.
 */
import { RotateCw } from "lucide-react";
import { Button } from "../../../ui";
import type { Failure } from "./engine";

/**
 * As the engine has it, or: the page's own part of it did not arrive, or the
 * browser has no 3D graphics to draw it with.
 */
export type Problem = Failure | "download" | "graphics";

const SAID: Readonly<Record<Problem, string>> = {
  download: "it didn’t download",
  graphics: "3D graphics are off",
  lost: "graphics stopped",
  shader: "drawing failed",
  blank: "it came out black",
};

/** What was thrown before there was anything to draw with. */
export const problemOf = (error: unknown): Problem =>
  error instanceof Error && /webgl/i.test(error.message)
    ? "graphics"
    : "download";

export function WebcamProblem({
  why,
  onAgain,
}: {
  why: Problem;
  onAgain: () => void;
}) {
  return (
    <Button
      size="sm"
      variant="soft"
      className="shadow-float"
      title="Try again"
      // A release since this page was opened may have taken its files away: only a fresh page finds the new ones.
      onClick={why === "download" ? () => window.location.reload() : onAgain}
      data-webcam-problem={why}
    >
      <span>
        No webcam: {SAID[why]}
        <span className="sr-only">. Try again</span>
      </span>
      <RotateCw size={14} strokeWidth={1.75} aria-hidden="true" />
    </Button>
  );
}
