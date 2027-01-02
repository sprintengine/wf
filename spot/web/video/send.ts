/**
 * Sending a video (videos/api/router.ts). It can be hundreds of megabytes from
 * a phone on a beach, so it goes up in parts: one that is lost on the way is
 * sent again by itself, and after a failure `send` carries on from the parts
 * that are there.
 */
import {
  PART_BYTES,
  partCount,
  VIDEO_BYTES_MAX,
  VIDEO_TYPES,
  type UploadSlot,
  type VideoInput,
  type VideoType,
} from "../../../videos/shared/types";
import {
  ApiRequestError,
  putBytes,
  request,
  type ApiSettings,
} from "../../../shared/web/http";

const TRIES = 6;
const AT_ONCE = 3;
const PROBLEM = "The upload stopped. Check your connection and try again.";

/** What a video is, by its own type or, where the browser gives none, its name. */
export function videoType(file: File): VideoType | null {
  if (file.type in VIDEO_TYPES) return file.type as VideoType;
  const ext = file.name.slice(file.name.lastIndexOf(".") + 1).toLowerCase();
  const known = Object.entries(VIDEO_TYPES).find(([, e]) => e === ext);
  return known ? (known[0] as VideoType) : null;
}

/** Why a file cannot be sent, or null when it can. */
export const refusal = (file: File) =>
  !videoType(file)
    ? "Choose a video"
    : file.size > VIDEO_BYTES_MAX
      ? "That video is over 1 GB. Trim it and try again."
      : null;

const pause = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener("abort", () => {
      clearTimeout(timer);
      resolve();
    });
  });

export function videoUpload(
  file: File,
  getToken: () => Promise<string | null>,
  wait = pause,
) {
  const api: ApiSettings = {
    prefix: "/api/videos",
    subject: "The upload",
    getToken,
  };
  let slot: UploadSlot | null = null;
  let tags: (string | undefined)[] = [];

  return {
    async send(
      input: Omit<VideoInput, "token" | "tags">,
      /** Called with how much is up, 0 to 1. */
      onProgress: (share: number) => void,
      signal: AbortSignal,
    ): Promise<void> {
      if (!slot) {
        slot = await request<UploadSlot>(api, "POST", "/uploads", {
          contentType: videoType(file),
          bytes: file.size,
        });
        tags = Array<undefined>(partCount(file.size)).fill(undefined);
      }
      const { url, token } = slot;
      const sizeOf = (i: number) =>
        Math.min(PART_BYTES, file.size - i * PART_BYTES);
      const sent = tags.map((tag, i) => (tag === undefined ? 0 : sizeOf(i)));
      const report = () =>
        onProgress(sent.reduce((sum, n) => sum + n, 0) / file.size);
      report();

      const part = async (i: number) => {
        const from = i * PART_BYTES;
        const body = file.slice(from, from + PART_BYTES);
        for (let tried = 1; ; tried++) {
          signal.throwIfAborted();
          try {
            const { tag } = await putBytes<{ tag: string }>(
              `${url}&part=${i + 1}`,
              body,
              {
                failure: PROBLEM,
                signal,
                onProgress: (bytes) => {
                  sent[i] = Math.min(bytes, sizeOf(i));
                  report();
                },
              },
            );
            tags[i] = tag;
            sent[i] = sizeOf(i);
            report();
            return;
          } catch (err) {
            sent[i] = 0;
            // The link has run out: the next try starts the upload again.
            if (err instanceof ApiRequestError && err.status === 403) {
              slot = null;
              throw err;
            }
            if (signal.aborted || tried === TRIES) throw err;
            await wait(Math.min(500 * 2 ** tried, 10_000), signal);
          }
        }
      };
      const left = tags.flatMap((tag, i) => (tag === undefined ? [i] : []));
      let stopped = false;
      await Promise.all(
        Array.from({ length: AT_ONCE }, async () => {
          try {
            for (let i = left.shift(); i !== undefined; i = left.shift()) {
              if (stopped) return;
              await part(i);
            }
          } catch (err) {
            stopped = true;
            throw err;
          }
        }),
      );
      try {
        await request<void>(api, "POST", "", { ...input, token, tags });
      } catch (err) {
        // The API no longer takes these parts: the next try sends the video anew.
        if (err instanceof ApiRequestError && err.status === 400) slot = null;
        throw err;
      }
    },
  };
}
