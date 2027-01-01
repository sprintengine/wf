/**
 * What riders earn for helping, and the levels it takes them through: what
 * the page and the API (points/api) say to each other. Plain data, imported
 * by both sides.
 */

/** Lowest first, with the points each starts at. */
export const LEVELS = [
  { level: "newcomer", from: 0 },
  { level: "float", from: 10 },
  { level: "buoy", from: 50 },
  { level: "beacon", from: 250 },
  { level: "lightship", from: 750 },
  { level: "lighthouse", from: 2000 },
] as const;
export type LevelId = (typeof LEVELS)[number]["level"];

/** The place in LEVELS of whoever has this many points. */
const at = (points: number) =>
  Math.max(0, LEVELS.filter(({ from }) => points >= from).length - 1);
export const levelOf = (points: number): LevelId => LEVELS[at(points)].level;

export interface Climb {
  level: LevelId;
  /** Null at the top. */
  next: { level: LevelId; toGo: number } | null;
  /** How far from this level to the next, 0 to 1. */
  share: number;
}
export function climbOf(points: number): Climb {
  const i = at(points);
  const [here, next] = [LEVELS[i], LEVELS[i + 1]];
  return next
    ? {
        level: here.level,
        next: { level: next.level, toGo: next.from - points },
        share: (points - here.from) / (next.from - here.from),
      }
    : { level: here.level, next: null, share: 1 };
}

/** What the site's team makes of a video a rider sent. */
export const VIDEO_VERDICTS = [
  "webcam",
  "webcam-grey",
  "conditions",
  "none",
] as const;
export type VideoVerdict = (typeof VIDEO_VERDICTS)[number];

export const WORTH = {
  comment: 1,
  upvote: 1,
  activity: 5,
  rating: 5,
  video: { webcam: 100, "webcam-grey": 50, conditions: 10, none: 0 } as Record<
    VideoVerdict,
    number
  >,
  /** A webcam after a rider's first, on a clear day or a grey one. */
  anotherWebcam: 10,
} as const;

export const isWebcam = (verdict: VideoVerdict | null) =>
  verdict === "webcam" || verdict === "webcam-grey";

/**
 * What each of a rider's videos earns, in the order given, newest first. One
 * webcam earns in full, the best of them and the earliest of those as good, so
 * that a clear day after a grey one still counts for more; the rest earn a
 * little each.
 */
export function videoPoints(
  verdicts: readonly (VideoVerdict | null)[],
): number[] {
  const best = verdicts.includes("webcam") ? "webcam" : "webcam-grey";
  const first = verdicts.lastIndexOf(best);
  return verdicts.map((verdict, i) =>
    verdict === null
      ? 0
      : isWebcam(verdict) && i !== first
        ? WORTH.anotherWebcam
        : WORTH.video[verdict],
  );
}
/** How many comments in a day earn points. */
export const COMMENTS_A_DAY = 5;

/** What the badges take. */
export const REGULAR_DAYS = 25;
export const LOOKOUT_VIDEOS = 10;

/** A rider's own points, and what they are for. */
export interface Contributions {
  points: number;
  /** Points for comments and for the upvotes on them. */
  comments: number;
  /** Days with an activity saved. */
  activities: number;
  /** Ratings of the conditions, and the days they are of. */
  ratings: number;
  ratedDays: number;
  /** Newest first. The verdict is null until somebody has looked at it. */
  videos: { spot: string; verdict: VideoVerdict | null }[];
}

export const WINDS = ["lighter", "as-forecast", "stronger"] as const;
export const WATERS = ["flat", "choppy", "waves"] as const;
export type Wind = (typeof WINDS)[number];
export type Water = (typeof WATERS)[number];

/** How far back an hour can be rated. */
export const RATE_BACK_HOURS = 36;

/** How the conditions were. A second for the same spot and day replaces the first. */
export interface RatingInput {
  spotId: string;
  /** The hour, ISO in UTC. */
  at: string;
  stars: number;
  wind: Wind | null;
  water: Water | null;
}
export interface Rated {
  /** What it earned: nothing where it replaces one. */
  earned: number;
  points: number;
}
