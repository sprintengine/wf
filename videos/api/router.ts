/**
 * Videos riders send of a spot, mounted at /api/videos by market/api's
 * createApp, which gives the subtree its CORS, optionalAuth and errors.
 *
 *   POST /uploads      room for a video, to be sent in parts
 *   PUT  /files        one part (./files.ts)
 *   POST /             the parts are up: this is where and when it was filmed
 *   GET  /files/:key   the video, by the link in the team's email
 *   GET  /:id          everything kept with it, by the second link there
 *   GET  /:id/award    what it is worth in points, by the third; POST says so
 *
 * Nobody else is shown one, the rider who sent it included.
 */
import { Hono, type Context } from "hono";
import { bodyLimit } from "hono/body-limit";
import { z } from "zod";
import { PLACES, placeName } from "../../alerts/api/forecast.js";
import {
  createLimiter,
  type LimiterOf,
  type Rate,
} from "../../community/api/limits.js";
import { requireAuth, type AuthVariables } from "../../market/api/src/auth.js";
import { fail } from "../../market/api/src/errors.js";
import { newId } from "../../market/api/src/ids.js";
import type { ForecastSource } from "../../mcp/api/source.js";
import type { Mailer } from "../../site/api/mail.js";
import { blockSuspended } from "../../site/api/router.js";
import { ensureUser, type People } from "../../site/api/users.js";
import {
  FELT_MAX_KN,
  NAME_MAX,
  NOTE_MAX,
  VIDEO_BYTES_MAX,
  VIDEO_TYPES,
  type VideoType,
} from "../shared/types.js";
import { createVideoFilesRouter, type VideoFiles } from "./files.js";
import { filmedHour, type FilmedHour } from "./forecast.js";
import { VIDEO_VERDICTS } from "../../points/shared/types.js";
import { awardPage, kmFromSpot, videoLetter } from "./letter.js";
import type { NewVideo, VideoRow, VideosRepo } from "./repo.js";

export type VideoAction = "upload" | "video";

export interface VideosDeps {
  repo: VideosRepo;
  people: People;
  files: VideoFiles;
  forecast?: ForecastSource;
  /** Who is told of each one. Left out, it is only kept. */
  mail?: { siteUrl: string; to: string; send: Mailer };
  limiter?: LimiterOf<VideoAction>;
  now?: () => Date;
}

const DAY = 24 * 3600_000;
export const VIDEO_RATES: Record<VideoAction, readonly Rate[]> = {
  upload: [{ max: 60, perMs: DAY }],
  video: [{ max: 40, perMs: DAY }],
};

/** Further than this from its spot, a video is under another sky. */
const FORECAST_KM = 25;

/** How far ahead of ours a phone's clock may run. */
const CLOCK_MS = 10 * 60_000;

const uploadSchema = z.object({
  contentType: z.enum(
    Object.keys(VIDEO_TYPES) as [VideoType, ...VideoType[]],
    "Choose a video",
  ),
  bytes: z
    .number()
    .int()
    .positive()
    .max(VIDEO_BYTES_MAX, "That video is over 1 GB. Trim it and try again."),
});

const number = z.number().finite().nullable();
const lat = z.number().min(-90).max(90);
const lon = z.number().min(-180).max(180);
const factsSchema = z.object({
  takenAt: z.iso.datetime().nullable(),
  offsetMinutes: number,
  takenFrom: z.enum(["recorder", "header"]).nullable(),
  lat: lat.nullable(),
  lon: lon.nullable(),
  accuracyM: number,
  facingDeg: number,
  facingFrom: z.enum(["true", "magnetic"]).nullable(),
  seconds: number,
  width: number,
  height: number,
  rotation: number,
  fps: number,
  captureFps: number,
  focal35mm: number,
  // Left out by a page from before it filmed.
  camera: z.string().max(200).nullable().default(null),
  zoom: number.default(null),
});
const knots = z
  .number()
  .min(0)
  .max(FELT_MAX_KN, `Keep it to ${FELT_MAX_KN} knots or less`)
  .nullable();
const feltSchema = z.object({
  windKn: knots,
  gustKn: knots,
  note: z
    .string()
    .trim()
    .max(NOTE_MAX, `Keep it to ${NOTE_MAX} characters or fewer`)
    .transform((note) => note || null)
    .nullable(),
});
const videoSchema = z.object({
  spotId: z.string().refine((id) => PLACES.has(id), "Choose a spot"),
  token: z.string().max(4000),
  tags: z.array(z.string().max(200)).max(1000),
  filmedAt: z.iso.datetime("Say when it was filmed"),
  timeFrom: z.enum(["file", "rider"]),
  lat,
  lon,
  placeFrom: z.enum(["file", "rider", "spot"]),
  facing: z.number().min(0).max(360).nullable().default(null),
  facingFrom: z
    .enum(["file", "compass", "rider", "sea"])
    .nullable()
    .default(null),
  name: z
    .string()
    .trim()
    .max(NAME_MAX, `Keep the name to ${NAME_MAX} characters or fewer`)
    .transform((name) => name || null)
    .nullable()
    .default(null),
  felt: feltSchema,
  file: factsSchema,
});

const verdictSchema = z.object({ verdict: z.enum(VIDEO_VERDICTS) });

type Env = { Variables: AuthVariables };

const jsonBody = bodyLimit({
  maxSize: 64 * 1024,
  onError: (c) =>
    c.json(
      { error: "too_large", message: "That is too much to send at once." },
      413,
    ),
});

export function createVideosRouter({
  repo,
  people,
  files,
  forecast,
  mail,
  limiter = createLimiter(undefined, VIDEO_RATES),
  now = () => new Date(),
}: VideosDeps) {
  const r = new Hono<Env>();
  r.use("*", blockSuspended(people.users));
  r.route("/files", createVideoFilesRouter(files));

  const readBody = (c: Context<Env>) => c.req.json().catch(() => null);

  /** The hour's forecast, or null: a video is worth having without it. */
  const forecastOf = async (
    { spotId, lat, lon }: { spotId: string; lat: number; lon: number },
    filmedAt: Date,
  ): Promise<FilmedHour | null> => {
    if (!forecast || kmFromSpot(spotId, { lat, lon }) > FORECAST_KM)
      return null;
    try {
      return await filmedHour(forecast, spotId, filmedAt, now());
    } catch (err) {
      console.error(`videos: no forecast for ${spotId}`, err);
      return null;
    }
  };

  /** Tells the team. The video is kept already, so a letter lost is only said. */
  const tell = async (video: NewVideo, from: string) => {
    if (!mail) {
      console.log(`videos: ${video.id} came in, and there is no email to say`);
      return;
    }
    try {
      await mail.send(
        mail.to,
        videoLetter(mail.siteUrl, {
          video,
          spot: placeName(video.spotId),
          from,
          download: files.link(`/files/${video.fileKey}`),
          details: files.link(`/${video.id}`),
          award: files.link(`/${video.id}/award`),
        }),
      );
    } catch (err) {
      console.error(`videos: the email about ${video.id} did not go`, err);
    }
  };

  r.post("/uploads", requireAuth, jsonBody, async (c) => {
    const { contentType, bytes } = uploadSchema.parse(await readBody(c));
    const userId = c.var.userId!;
    limiter.take(userId, "upload");
    return c.json(await files.begin(userId, contentType, bytes));
  });

  r.post("/", requireAuth, jsonBody, async (c) => {
    const userId = c.var.userId!;
    const { token, tags, ...input } = videoSchema.parse(await readBody(c));
    const upload = files.uploadOf(token);
    if (!upload || !files.isFor(upload, userId))
      fail(400, "invalid", "That video did not upload. Send it again.");
    const filmedAt = new Date(input.filmedAt);
    if (filmedAt.getTime() > now().getTime() + CLOCK_MS)
      fail(400, "invalid", "That time has not come yet.");
    limiter.take(userId, "video");
    if (!(await files.finish(upload, tags)))
      fail(400, "invalid", "That video did not upload. Send it again.");
    const { displayName } = await ensureUser(people, userId);
    const video: NewVideo = {
      ...input,
      id: newId(),
      authorId: userId,
      fileKey: upload.key,
      bytes: upload.bytes,
      filmedAt,
      forecast: await forecastOf(input, filmedAt),
    };
    if (await repo.add(video)) await tell(video, displayName);
    return c.body(null, 204);
  });

  /** The video that a link in the email names. */
  const linked = async (c: Context<Env>, under = "") => {
    const id = c.req.param("id")!;
    if (!files.allows(`/${id}${under}`, new URL(c.req.url).searchParams))
      fail(403, "forbidden", "This link is invalid or has expired.");
    const video = await repo.get(id);
    if (!video) fail(404, "not_found", "That video has been deleted.");
    c.header("Cache-Control", "private, no-store");
    return video;
  };

  const awarding = (c: Context<Env>, { spotId, verdict }: VideoRow) =>
    c.html(
      awardPage(mail?.siteUrl ?? "", { spot: placeName(spotId), verdict }),
    );
  r.get("/:id/award", async (c) => awarding(c, await linked(c, "/award")));
  // Opening the link changes nothing: a mail scanner opens every one.
  r.post("/:id/award", jsonBody, async (c) => {
    const video = await linked(c, "/award");
    const { verdict } = verdictSchema.parse(await c.req.parseBody());
    await repo.judge(video.id, verdict);
    return awarding(c, { ...video, verdict });
  });

  r.get("/:id", async (c) => {
    const video = await linked(c);
    // Who sent it is in the email, and whose folder it is in is nobody's.
    const { authorId: _, fileKey, ...rest } = video;
    return c.json({ ...rest, video: files.link(`/files/${fileKey}`) }, 200);
  });

  return r;
}
