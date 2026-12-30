import { afterEach, describe, expect, it, vi } from "vitest";
import { loadConfig } from "./env";
import { s3Storage } from "./storage";

afterEach(() => vi.unstubAllEnvs());

describe("the bucket's upload link", () => {
  it("signs the type and the size, so neither can be changed", async () => {
    vi.stubEnv("AWS_ACCESS_KEY_ID", "test");
    vi.stubEnv("AWS_SECRET_ACCESS_KEY", "test");
    const { storage } = loadConfig({
      MARKET_DB: "memory",
      MARKET_AUTH_MODE: "dev",
      MARKET_S3_BUCKET: "photos",
      MARKET_S3_ENDPOINT: "https://bucket.test",
    });
    const slot = await s3Storage(storage).presign(
      "market/dev_aoife/aaaaaaaaaaaaaaaa.jpg",
      "image/jpeg",
      1234,
    );
    const signed = new URL(slot.uploadUrl).searchParams.get(
      "X-Amz-SignedHeaders",
    );
    expect(signed?.split(";").sort()).toEqual([
      "content-length",
      "content-type",
      "host",
    ]);
  });
});
