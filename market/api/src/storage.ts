/**
 * Where people's pictures live: an R2 bucket in production (../cloudflare),
 * a directory in development (storage-node.ts). The browser asks for a link,
 * PUTs the picture to it and names the key in what it posts next. Both the
 * link and the picture are on the API's own address, so the bucket stays
 * private and needs no keys and no rules of its own.
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { LIMITS, type PresignResponse } from "../../shared/types.js";
import { fail } from "./errors.js";
import { newId } from "./ids.js";

/** A picture's bytes, all at once or as they come. */
export type FileBody = Uint8Array<ArrayBuffer> | ReadableStream<Uint8Array>;

export interface Storage {
  /**
   * Only keys under this prefix belong to `userId`; the API refuses anything
   * else. `prefix` is the configured one unless a section names its own.
   */
  keyFor(userId: string, contentType: string, prefix?: string): string;
  publicUrl(key: string): string;
  /** A link that takes this many bytes of this type, and nothing else. */
  presign(
    key: string,
    contentType: string,
    byteLength: number,
  ): Promise<PresignResponse>;
  delete(key: string): Promise<void>;
  /** The pictures themselves, coming and going under UPLOADS_PATH. A test's stand-in has none. */
  uploads?: Uploads;
}

export interface Uploads {
  /** Whether these are the query and the size of a link this API gave out. */
  allows(key: string, query: URLSearchParams, byteLength: number): boolean;
  write(key: string, body: Uint8Array<ArrayBuffer>): Promise<void>;
  read(key: string): Promise<{ body: FileBody; contentType: string } | null>;
}

/** Where the bytes go. */
export interface FileStore {
  write(
    key: string,
    body: Uint8Array<ArrayBuffer>,
    contentType: string,
  ): Promise<void>;
  read(key: string): Promise<FileBody | null>;
  delete(key: string): Promise<void>;
}

const EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};
const TYPE_BY_EXT: Record<string, string> = Object.fromEntries(
  Object.entries(EXT).map(([type, ext]) => [ext, type]),
);
const typeOf = (key: string) =>
  TYPE_BY_EXT[key.slice(key.lastIndexOf(".") + 1)];

const KEY_PATTERN =
  /^[a-z0-9-]+\/[A-Za-z0-9_-]+\/[0-9a-z]{16}\.(jpg|png|webp)$/;

/** True when `key` is one this API would have issued to `userId`. */
export function keyBelongsTo(
  key: string,
  prefix: string,
  userId: string,
): boolean {
  return KEY_PATTERN.test(key) && key.startsWith(`${prefix}/${userId}/`);
}

export const UPLOADS_PATH = "/api/market/uploads";
const LINK_MS = 5 * 60 * 1000;

export function createStorage(
  files: FileStore,
  options: { publicUrl: string; photoPrefix: string; uploadSecret: string },
): Storage & { uploads: Uploads } {
  const sign = (key: string, bytes: string, expires: string) =>
    createHmac("sha256", options.uploadSecret)
      .update(`${key}\n${bytes}\n${expires}`)
      .digest("hex");
  const publicUrl = (key: string) =>
    `${options.publicUrl}${UPLOADS_PATH}/${key}`;
  return {
    keyFor(userId, contentType, prefix = options.photoPrefix) {
      const ext = EXT[contentType];
      if (!ext) throw new Error(`Unsupported content type ${contentType}`);
      return `${prefix}/${userId}/${newId()}.${ext}`;
    },
    publicUrl,
    async presign(key, contentType, byteLength) {
      const bytes = String(byteLength);
      const expires = String(Date.now() + LINK_MS);
      const query = new URLSearchParams({
        bytes,
        expires,
        signature: sign(key, bytes, expires),
      });
      return {
        key,
        uploadUrl: `${publicUrl(key)}?${query}`,
        method: "PUT",
        headers: { "Content-Type": contentType },
        publicUrl: publicUrl(key),
      };
    },
    delete: (key) => files.delete(key),
    uploads: {
      allows(key, query, byteLength) {
        const bytes = query.get("bytes") ?? "";
        const expires = query.get("expires") ?? "";
        if (!KEY_PATTERN.test(key) || !/^\d+$/.test(expires)) return false;
        if (Number(expires) < Date.now() || bytes !== String(byteLength))
          return false;
        const expected = Buffer.from(sign(key, bytes, expires));
        const given = Buffer.from(query.get("signature") ?? "");
        return (
          expected.length === given.length && timingSafeEqual(expected, given)
        );
      },
      write: (key, body) => files.write(key, body, typeOf(key)),
      async read(key) {
        if (!KEY_PATTERN.test(key)) return null;
        const body = await files.read(key);
        return body === null ? null : { body, contentType: typeOf(key) };
      },
    },
  };
}

/** The pictures themselves, under UPLOADS_PATH. A link is its own permission. */
export function createUploadsRouter(uploads: Uploads) {
  const r = new Hono();
  const keyOf = (path: string) => {
    try {
      return decodeURIComponent(path.slice(UPLOADS_PATH.length + 1));
    } catch {
      return "";
    }
  };

  r.put("/*", bodyLimit({ maxSize: LIMITS.photoBytesMax }), async (c) => {
    const key = keyOf(c.req.path);
    const body = new Uint8Array(await c.req.arrayBuffer());
    if (!uploads.allows(key, new URL(c.req.url).searchParams, body.byteLength))
      fail(403, "forbidden", "This upload link is invalid or has expired.");
    await uploads.write(key, body);
    return c.body(null, 204);
  });

  r.get("/*", async (c) => {
    const file = await uploads.read(keyOf(c.req.path));
    if (!file) return c.notFound();
    return new Response(file.body, {
      headers: {
        "Content-Type": file.contentType,
        // Whatever was sent under this name, it is a picture and nothing else.
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    });
  });
  return r;
}
