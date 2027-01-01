/**
 * The ids of the spots with a webcam. Apart from the webcams themselves
 * (spot/web/webcam/webcams.ts), so the spot finder can mark its cards without
 * the spot page's code. That list is typed by this one: a spot in one and not
 * in the other does not build.
 */
export const WEBCAM_SPOTS = [
  "malahide-estuary",
  "kilcrea",
  "donabate",
  "donabate-north-beach",
  "portrane",
] as const;

export type WebcamSpot = (typeof WEBCAM_SPOTS)[number];

export const hasWebcam = (spotId: string): spotId is WebcamSpot =>
  (WEBCAM_SPOTS as readonly string[]).includes(spotId);
