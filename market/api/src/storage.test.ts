import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createStorage, createUploadsRouter, UPLOADS_PATH } from "./storage";
import { dirFiles } from "./storage-node";
import { Hono } from "hono";

describe("a picture's upload link", () => {
  let dir: string;
  beforeAll(async () => {
    dir = await mkdtemp(join(tmpdir(), "uploads-"));
  });
  afterAll(() => rm(dir, { recursive: true }));

  const open = () => {
    const storage = createStorage(dirFiles(dir), {
      publicUrl: "https://api.test",
      photoPrefix: "market",
      uploadSecret: "secret",
    });
    const app = new Hono();
    app.route(UPLOADS_PATH, createUploadsRouter(storage.uploads));
    const put = (url: string, bytes: number) =>
      app.request(url, { method: "PUT", body: new Uint8Array(bytes) });
    return { storage, app, put };
  };

  it("takes the picture it was given out for, and serves it as nothing but one", async () => {
    const { storage, app, put } = open();
    const key = storage.keyFor("dev_aoife", "image/png");
    const slot = await storage.presign(key, "image/png", 4);
    expect((await put(slot.uploadUrl, 4)).status).toBe(204);
    const got = await app.request(slot.publicUrl);
    expect(got.headers.get("content-type")).toBe("image/png");
    expect(got.headers.get("x-content-type-options")).toBe("nosniff");
    expect((await got.arrayBuffer()).byteLength).toBe(4);
    await storage.delete(key);
    expect((await app.request(slot.publicUrl)).status).toBe(404);
  });

  it("takes no other size, no other name, and nothing once it is old", async () => {
    const { storage, app, put } = open();
    const key = storage.keyFor("dev_aoife", "image/png");
    const { uploadUrl } = await storage.presign(key, "image/png", 4);
    expect((await put(uploadUrl, 5)).status).toBe(403);
    expect((await put(uploadUrl.replace("bytes=4", "bytes=5"), 5)).status).toBe(
      403,
    );
    expect((await put(uploadUrl.replace("aoife", "brian"), 4)).status).toBe(
      403,
    );
    expect((await put(uploadUrl.replace(".png", ".jpg"), 4)).status).toBe(403);
    vi.useFakeTimers({ now: Date.now() + 10 * 60_000 });
    try {
      expect((await put(uploadUrl, 4)).status).toBe(403);
    } finally {
      vi.useRealTimers();
    }
    expect(
      (await app.request(`${UPLOADS_PATH}/market/..%2F..%2Fpackage.json`))
        .status,
    ).toBe(404);
  });
});
