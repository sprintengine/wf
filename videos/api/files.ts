/**
 * The videos themselves. One is far more than a request may carry, so it goes
 * up in parts and the bucket puts them together. In production the Worker
 * answers for the parts and the downloads itself, without the database
 * (market/api/cloudflare/worker.ts).
 *
 * A link is its own permission. The one to upload takes the parts of one video
 * of one size, for its owner's folder; the one to download is only ever in the
 * email to the site's team. Neither can be guessed, and both run out.
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { fail } from "../../market/api/src/errors.js";
import { newId } from "../../market/api/src/ids.js";
import {
  PART_BYTES,
  partCount,
  partSize,
  VIDEO_TYPES,
  type UploadSlot,
  type VideoType,
} from "../shared/types.js";

/** Where the bytes go: the bucket, or a directory in development. */
export interface PartStore {
  begin(key: string, contentType: string): Promise<string>;
  /** Part `n`, from 1. Answers the tag that `finish` wants for it. */
  part(
    key: string,
    uploadId: string,
    n: number,
    body: Uint8Array<ArrayBuffer>,
  ): Promise<string>;
  /** Throws when a part is missing, or the upload is over. */
  finish(key: string, uploadId: string, tags: string[]): Promise<void>;
  open(key: string): Promise<{
    body: Uint8Array<ArrayBuffer> | ReadableStream<Uint8Array>;
    size: number;
  } | null>;
}

export const VIDEOS_PATH = "/api/videos";
export const FILES_PATH = `${VIDEOS_PATH}/files`;
const PREFIX = "videos";
const UPLOAD_MS = 6 * 3600_000;
/** The team may not open the email for a while. */
export const LINK_MS = 30 * 24 * 3600_000;

const TYPES: Record<string, string> = Object.fromEntries(
  Object.entries(VIDEO_TYPES).map(([type, ext]) => [ext, type]),
);
const KEY = new RegExp(
  `^${PREFIX}/([A-Za-z0-9_-]+)/([0-9a-z]{16})\\.(${Object.keys(TYPES).join("|")})$`,
);

export interface Upload {
  key: string;
  uploadId: string;
  bytes: number;
}

export interface VideoFiles {
  begin(userId: string, type: VideoType, bytes: number): Promise<UploadSlot>;
  /** What a token of this API's own names, or null for any other, and an old one. */
  uploadOf(token: string): Upload | null;
  /** Whether the upload is one given to this person. */
  isFor(upload: Upload, userId: string): boolean;
  part(
    upload: Upload,
    n: number,
    body: Uint8Array<ArrayBuffer>,
  ): Promise<string>;
  /** Puts the parts together. True as well when that has been done already. */
  finish(upload: Upload, tags: string[]): Promise<boolean>;
  open(key: string): ReturnType<PartStore["open"]>;
  /** A link to `path`, under VIDEOS_PATH, that works for LINK_MS. */
  link(path: string): string;
  /** Whether a link's query is one given out for `path`. */
  allows(path: string, query: URLSearchParams): boolean;
}

export function createVideoFiles(
  store: PartStore,
  options: { publicUrl: string; uploadSecret: string },
): VideoFiles {
  const sign = (...parts: (string | number)[]) =>
    createHmac("sha256", options.uploadSecret)
      .update(["video", ...parts].join("\n"))
      .digest("hex");
  const same = (a: string, b: string) => {
    const [x, y] = [Buffer.from(a), Buffer.from(b)];
    return x.length === y.length && timingSafeEqual(x, y);
  };
  const current = (expires: string) =>
    /^\d+$/.test(expires) && Number(expires) > Date.now();
  const base = `${options.publicUrl}${VIDEOS_PATH}`;

  return {
    async begin(userId, type, bytes) {
      const key = `${PREFIX}/${userId}/${newId()}.${VIDEO_TYPES[type]}`;
      const uploadId = await store.begin(key, type);
      const expires = String(Date.now() + UPLOAD_MS);
      const token = new URLSearchParams({
        key,
        upload: uploadId,
        bytes: String(bytes),
        expires,
        signature: sign("up", key, uploadId, bytes, expires),
      }).toString();
      return { url: `${base}/files?${token}`, token };
    },
    uploadOf(token) {
      const query = new URLSearchParams(token);
      const of = (name: string) => query.get(name) ?? "";
      const [key, uploadId, bytes, expires] = [
        of("key"),
        of("upload"),
        of("bytes"),
        of("expires"),
      ];
      return current(expires) &&
        same(of("signature"), sign("up", key, uploadId, bytes, expires))
        ? { key, uploadId, bytes: Number(bytes) }
        : null;
    },
    isFor: ({ key }, userId) => KEY.exec(key)?.[1] === userId,
    part: ({ key, uploadId }, n, body) => store.part(key, uploadId, n, body),
    async finish({ key, uploadId, bytes }, tags) {
      if (tags.length !== partCount(bytes)) return false;
      try {
        await store.finish(key, uploadId, tags);
        return true;
      } catch (err) {
        // Sent twice, because the first answer was lost on the way back.
        const there = await store.open(key);
        if (there) {
          if (there.body instanceof ReadableStream) await there.body.cancel();
          return true;
        }
        console.error(`videos: ${key} was not put together`, err);
        return false;
      }
    },
    open: async (key) => (KEY.test(key) ? store.open(key) : null),
    link(path) {
      const expires = String(Date.now() + LINK_MS);
      return `${base}${path}?${new URLSearchParams({
        expires,
        signature: sign("down", path, expires),
      })}`;
    },
    allows(path, query) {
      const expires = query.get("expires") ?? "";
      return (
        current(expires) &&
        same(query.get("signature") ?? "", sign("down", path, expires))
      );
    },
  };
}

const old = () =>
  fail(403, "forbidden", "This link is invalid or has expired.");

/** The parts coming in and the videos going out, under FILES_PATH. */
export function createVideoFilesRouter(files: VideoFiles) {
  const r = new Hono();

  r.put("/", bodyLimit({ maxSize: PART_BYTES }), async (c) => {
    const query = new URL(c.req.url).searchParams;
    const upload = files.uploadOf(query.toString());
    const n = Number(query.get("part"));
    if (!upload || !Number.isInteger(n) || n < 1) return old();
    const body = new Uint8Array(await c.req.arrayBuffer());
    if (!body.byteLength || body.byteLength !== partSize(upload.bytes, n))
      fail(400, "invalid", "That is not the part it says it is.");
    return c.json({ tag: await files.part(upload, n, body) });
  });

  r.get("/*", async (c) => {
    const { pathname, searchParams } = new URL(c.req.url);
    const key = pathname.slice(FILES_PATH.length + 1);
    if (!files.allows(`/files/${key}`, searchParams)) old();
    const file = await files.open(key);
    if (!file) return c.notFound();
    const name = key.slice(key.lastIndexOf("/") + 1);
    return new Response(file.body, {
      headers: {
        "Content-Type": TYPES[name.slice(name.lastIndexOf(".") + 1)],
        "Content-Length": String(file.size),
        // Kept, never shown: whatever was sent, a browser does not run it.
        "Content-Disposition": `attachment; filename="${name}"`,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
      },
    });
  });
  return r;
}
