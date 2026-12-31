/**
 * Videos riders send of a spot: what the page and the API (videos/api) say to
 * each other. Plain data, imported by both sides.
 */

/** The kinds a phone makes, by what a browser calls them. */
export const VIDEO_TYPES = {
  "video/mp4": "mp4",
  "video/quicktime": "mov",
  "video/x-m4v": "m4v",
  "video/3gpp": "3gp",
  "video/webm": "webm",
} as const;
export type VideoType = keyof typeof VIDEO_TYPES;

/** The most one video may weigh. */
export const VIDEO_BYTES_MAX = 1024 ** 3;
/**
 * A video goes up in parts of this size, the last one smaller: the smallest
 * the bucket takes, so a part lost to a poor signal is not much to send again.
 */
export const PART_BYTES = 5 * 1024 ** 2;

export const partCount = (bytes: number) => Math.ceil(bytes / PART_BYTES);
/** How much part `n`, from 1, of a video holds; 0 for one it does not have. */
export const partSize = (bytes: number, n: number) =>
  Math.max(0, Math.min(PART_BYTES, bytes - (n - 1) * PART_BYTES));

/** What the file itself says (spot/web/video/fileFacts.ts), each null where it doesn't. */
export interface VideoFacts {
  /** ISO, in UTC. */
  takenAt: string | null;
  /** The file's own zone, minutes ahead of UTC. */
  offsetMinutes: number | null;
  /**
   * Which of its times `takenAt` is: the recorder's own note of when it
   * started, or the header's, which some phones write as the clip ends and
   * others as it is copied.
   */
  takenFrom: "recorder" | "header" | null;
  lat: number | null;
  lon: number | null;
  /** How far out the position may be. */
  accuracyM: number | null;
  /** The way the camera faced, and whether that is from true or magnetic north. */
  facingDeg: number | null;
  facingFrom: "true" | "magnetic" | null;
  seconds: number | null;
  width: number | null;
  height: number | null;
  /** How far to turn it clockwise to see it upright: 0, 90, 180 or 270. */
  rotation: number | null;
  fps: number | null;
  /** The rate it was filmed at, where slow motion plays it back at another. */
  captureFps: number | null;
  /** The lens, as a 35 mm camera's, in millimetres. */
  focal35mm: number | null;
  /** Filmed on our page: the camera the browser gave us, and how far it was zoomed. */
  camera: string | null;
  zoom: number | null;
}

/** Where a time or a position came from: the file, or the rider. */
export type TimeSource = "file" | "rider";
/**
 * "spot" is where the pin was put for the rider, who left it: the spot's own
 * point, or where the phone was as a video already on it was chosen.
 */
export type PlaceSource = "file" | "rider" | "spot";

/** What says which way the camera looked. "sea" is our guess: out to the water. */
export type FacingSource = "file" | "compass" | "rider" | "sea";

export const NOTE_MAX = 500;
/** The most a webcam's name may hold. */
export const NAME_MAX = 30;
export const FELT_MAX_KN = 100;

export interface Felt {
  /** The wind between the gusts, and in them, in knots. */
  windKn: number | null;
  gustKn: number | null;
  note: string | null;
}

export interface UploadRequest {
  contentType: VideoType;
  bytes: number;
}

/** Room for one video. PUT part n to `url` + "&part=" + n; each answers its tag. */
export interface UploadSlot {
  url: string;
  /** Names the upload when the video is sent. */
  token: string;
}

export interface VideoInput {
  /** The spot it is of, or the nearest one, however far. */
  spotId: string;
  token: string;
  /** What each part answered, in order. */
  tags: string[];
  /** ISO, in UTC. */
  filmedAt: string;
  timeFrom: TimeSource;
  lat: number;
  lon: number;
  placeFrom: PlaceSource;
  /** Degrees from true north, null when nobody could say. */
  facing: number | null;
  facingFrom: FacingSource | null;
  /** What the rider calls the view. */
  name: string | null;
  /** What the rider says it was like, any of it left out as null. */
  felt: Felt;
  file: VideoFacts;
}
