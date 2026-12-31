/** Filming on the page with the phone's back camera, at its widest. */
import { NO_FACTS } from "./fileFacts";
import type { VideoFacts, VideoType } from "../../../videos/shared/types";

/** A phone, not a laptop, whose camera looks at its owner. */
export const canFilm = () =>
  typeof MediaRecorder !== "undefined" &&
  Boolean(navigator.mediaDevices?.getUserMedia) &&
  matchMedia("(pointer: coarse)").matches;

/** The film is held in the phone's memory until it is sent. */
export const FILM_SECONDS_MAX = 600;
const BITS_A_SECOND = 8_000_000;
const KINDS = ["video/mp4;codecs=avc1.640028", "video/mp4", "video/webm"];

/** Rejects when the rider says no, or there is no camera. */
export async function openCamera(): Promise<MediaStream> {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: false,
    video: {
      facingMode: { ideal: "environment" },
      width: { ideal: 1920 },
      height: { ideal: 1080 },
      frameRate: { ideal: 30 },
    },
  });
  const [track] = stream.getVideoTracks();
  const { zoom } = (track.getCapabilities?.() ?? {}) as {
    zoom?: { min: number };
  };
  if (zoom)
    await track
      .applyConstraints({
        advanced: [{ zoom: zoom.min } as MediaTrackConstraintSet],
      })
      .catch(() => {});
  return stream;
}

export interface Film {
  file: File;
  facts: VideoFacts;
}

/** Films until `stop`, or until the phone takes the camera back. */
export function film(stream: MediaStream) {
  const mimeType = KINDS.find((kind) => MediaRecorder.isTypeSupported(kind));
  const recorder = new MediaRecorder(stream, {
    mimeType,
    videoBitsPerSecond: BITS_A_SECOND,
  });
  const [track] = stream.getVideoTracks();
  const started = Date.now();
  const parts: Blob[] = [];
  recorder.ondataavailable = ({ data }) => {
    if (data.size) parts.push(data);
  };
  const done = new Promise<Film | null>((resolve) => {
    recorder.onstop = () => {
      const type = (recorder.mimeType || mimeType || "video/mp4").split(
        ";",
      )[0] as VideoType;
      const set = track.getSettings() as MediaTrackSettings & { zoom?: number };
      resolve(
        parts.length
          ? {
              file: new File(parts, `webcam.${type.slice(6)}`, { type }),
              facts: {
                ...NO_FACTS,
                takenAt: new Date(started).toISOString(),
                offsetMinutes: -new Date(started).getTimezoneOffset(),
                takenFrom: "recorder",
                seconds: (Date.now() - started) / 1000,
                width: set.width ?? null,
                height: set.height ?? null,
                fps: set.frameRate ?? null,
                camera: track.label.slice(0, 200) || null,
                zoom: set.zoom ?? null,
              },
            }
          : null,
      );
    };
  });
  recorder.start(1000);
  return {
    done,
    stop: () => {
      if (recorder.state !== "inactive") recorder.stop();
    },
  };
}
