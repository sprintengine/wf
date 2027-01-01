import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createLimiter } from "../../community/api/limits";
import { memoryRepo as memoryCommunityRepo } from "../../community/api/repo-memory";
import { createApp } from "../../market/api/src/app";
import { devVerifier } from "../../market/api/src/auth";
import { freshDb } from "../../market/api/src/db-node";
import { memoryRepo } from "../../market/api/src/repo-memory";
import { createStorage } from "../../market/api/src/storage";
import { dirFiles, dirParts } from "../../market/api/src/storage-node";
import { FIXTURE_NOW, fixtureSource } from "../../mcp/api/testing";
import { devIdentity } from "../../site/api/identity";
import type { Letter } from "../../site/api/mail";
import { sqliteUsersRepo } from "../../site/api/repo-sqlite";
import {
  PART_BYTES,
  partCount,
  partSize,
  type UploadSlot,
  type VideoFacts,
  type VideoInput,
} from "../shared/types";
import { createVideoFiles } from "./files";
import { sqliteVideosRepo } from "./repo";
import { VIDEO_RATES, type VideosDeps } from "./router";

const NOW = new Date(FIXTURE_NOW);
const CONFIG = {
  publicUrl: "https://api.test",
  photoPrefix: "market",
  uploadSecret: "secret",
};
const NOTHING: VideoFacts = {
  takenAt: null,
  offsetMinutes: null,
  takenFrom: null,
  lat: null,
  lon: null,
  accuracyM: null,
  facingDeg: null,
  facingFrom: null,
  seconds: null,
  width: null,
  height: null,
  rotation: null,
  fps: null,
  captureFps: null,
  focal35mm: null,
};
const INPUT: Omit<VideoInput, "token" | "tags"> = {
  spotId: "dollymount",
  filmedAt: "2026-09-16T17:20:00Z",
  timeFrom: "file",
  lat: 53.37,
  lon: -6.16,
  placeFrom: "spot",
  felt: { windKn: 20, gustKn: 30, note: " Whitecaps in the gusts " },
  file: { ...NOTHING, seconds: 9.5 },
};

const dirs: string[] = [];
afterEach(async () => {
  for (const dir of dirs.splice(0)) await rm(dir, { recursive: true });
});

async function harness(over: Partial<VideosDeps> = {}) {
  const dir = await mkdtemp(join(tmpdir(), "videos-"));
  dirs.push(dir);
  const db = await freshDb();
  const users = sqliteUsersRepo(db);
  const letters: { to: string; letter: Letter }[] = [];
  const app = createApp({
    repo: memoryRepo(users as never),
    community: memoryCommunityRepo(users as never),
    videos: {
      repo: sqliteVideosRepo(db),
      files: createVideoFiles(dirParts(dir), CONFIG),
      forecast: fixtureSource(),
      mail: {
        siteUrl: "https://site.test",
        to: "team@example.com",
        send: async (to, letter) => void letters.push({ to, letter }),
      },
      limiter: { take: () => {} },
      now: () => NOW,
      ...over,
    },
    people: {
      users,
      identity: devIdentity(),
      removeIdentity: async () => {},
    },
    storage: createStorage(dirFiles(dir), CONFIG),
    verify: devVerifier(),
    storagePrefix: "market",
    corsOrigins: "*",
    authMode: "dev",
  });
  const call = (method: string, path: string, user?: string, body?: unknown) =>
    app.request(`/api${path}`, {
      method,
      headers: {
        ...(user ? { Authorization: `Bearer dev:${user}` } : {}),
        "Content-Type": "application/json",
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  const slot = async (user: string, bytes: number) => {
    const res = await call("POST", "/videos/uploads", user, {
      contentType: "video/mp4",
      bytes,
    });
    expect(res.status).toBe(200);
    return (await res.json()) as UploadSlot;
  };
  const put = (url: string, n: number, body: Uint8Array<ArrayBuffer>) =>
    app.request(`${url}&part=${n}`, { method: "PUT", body });
  return {
    app,
    call,
    letters,
    put,
    slot,
    /** Every part of a video, up. */
    async upload(user: string, video: Uint8Array<ArrayBuffer>) {
      const { url, token } = await slot(user, video.length);
      const tags: string[] = [];
      for (let n = 1; n <= partCount(video.length); n++) {
        const from = (n - 1) * PART_BYTES;
        const res = await put(url, n, video.slice(from, from + PART_BYTES));
        expect(res.status).toBe(200);
        tags.push(((await res.json()) as { tag: string }).tag);
      }
      return { token, tags };
    },
    /** The links in the last email. */
    links: () =>
      [...letters.at(-1)!.letter.text.matchAll(/https:\/\/api\.test\S+/g)].map(
        ([link]) => link,
      ),
  };
}

const VIDEO = new Uint8Array(PART_BYTES + 1000).map((_, i) => i % 251);

describe("the parts of a video", () => {
  it("are all full but the last", () => {
    const bytes = 2 * PART_BYTES + 7;
    expect(partCount(bytes)).toBe(3);
    expect([1, 2, 3, 4].map((n) => partSize(bytes, n))).toEqual([
      PART_BYTES,
      PART_BYTES,
      7,
      0,
    ]);
  });
});

describe("sending a video", () => {
  it("emails the team links to it and to everything kept with it", async () => {
    const t = await harness();
    const upload = await t.upload("aoife", VIDEO);
    const sent = await t.call("POST", "/videos", "aoife", {
      ...INPUT,
      ...upload,
    });
    expect(sent.status).toBe(204);

    const [{ to, letter }] = t.letters;
    expect(to).toBe("team@example.com");
    expect(letter.subject).toBe("Webcam video for Dollymount");
    expect(letter.text).toMatch(
      /Filmed: Wed,? 16 Sept? 2026,? 18:20 IST \(from the video\)/,
    );
    expect(letter.text).toContain("It felt: 20 kn, gusts 30 kn");
    expect(letter.text).toContain("Note: Whitecaps in the gusts\n");

    const [download, details] = t.links();
    const got = await t.app.request(download);
    expect(got.headers.get("content-type")).toBe("video/mp4");
    expect(got.headers.get("content-disposition")).toMatch(/^attachment/);
    expect(Buffer.from(await got.arrayBuffer()).equals(VIDEO)).toBe(true);

    const kept = await (await t.app.request(details)).json();
    expect(kept).toMatchObject({
      spotId: "dollymount",
      filmedAt: "2026-09-16T17:20:00.000Z",
      timeFrom: "file",
      placeFrom: "spot",
      felt: { windKn: 20, gustKn: 30, note: "Whitecaps in the gusts" },
      file: { seconds: 9.5 },
      // The hour nearest, as the models had it.
      forecast: {
        hour: {
          time: "2026-09-16T17:00:00.000Z",
          wind: { wind_kn: expect.any(Number) },
        },
      },
    });
    expect(JSON.stringify(kept)).not.toContain('dev_aoife"');
  });

  it("is worth what the team says, by its own link and no other", async () => {
    const t = await harness();
    const body = { ...INPUT, ...(await t.upload("aoife", VIDEO)) };
    await t.call("POST", "/videos", "aoife", body);
    const [, details, award] = t.links();
    const say = (link: string, verdict: string) =>
      t.app.request(link, {
        method: "POST",
        body: new URLSearchParams({ verdict }),
      });
    const opened = await t.app.request(award);
    expect(opened.status).toBe(200);
    expect(await opened.text()).toContain(
      "Webcam video, 100 points if it’s their first, or 10",
    );
    const verdict = async () =>
      ((await (await t.app.request(details)).json()) as { verdict: unknown })
        .verdict;
    // Opened, and nothing pressed.
    expect(await verdict()).toBeNull();
    expect((await say(award, "webcam")).status).toBe(200);
    expect(await verdict()).toBe("webcam");
    expect((await say(award, "gold")).status).toBe(400);
    // Never the digit that is there already.
    const forged = award.replace(
      /signature=(.)/,
      (_, digit) => `signature=${digit === "0" ? "1" : "0"}`,
    );
    expect((await say(forged, "none")).status).toBe(403);
    expect(await verdict()).toBe("webcam");
  });

  it("comes from anywhere, with the way it looks and its name", async () => {
    const t = await harness();
    await t.call("POST", "/videos", "aoife", {
      ...INPUT,
      ...(await t.upload("aoife", VIDEO)),
      lat: 53.8,
      lon: -6.2,
      facing: 124.4,
      facingFrom: "compass",
      name: " The cliff ",
    });
    const { text } = t.letters[0].letter;
    expect(text).toMatch(/Spot: Dollymount, \d\d km away\n/);
    expect(text).toContain("Looking: 124° (the phone’s compass)");
    expect(text).toContain("Name: The cliff\n");
    const kept = await (await t.app.request(t.links()[1])).json();
    expect(kept).toMatchObject({
      facing: 124.4,
      facingFrom: "compass",
      name: "The cliff",
      // Under another sky than the spot's.
      forecast: null,
    });
  });

  it("is once, however often it is asked", async () => {
    const t = await harness();
    const body = { ...INPUT, ...(await t.upload("aoife", VIDEO)) };
    for (let i = 0; i < 2; i++)
      expect((await t.call("POST", "/videos", "aoife", body)).status).toBe(204);
    expect(t.letters).toHaveLength(1);
  });

  it("keeps it when the email does not go, and without a forecast", async () => {
    const said = vi.spyOn(console, "error").mockImplementation(() => {});
    const t = await harness({
      forecast: {
        json: async () => {
          throw new Error("down");
        },
      } as never,
      mail: {
        siteUrl: "https://site.test",
        to: "team@example.com",
        send: async () => {
          throw new Error("post office shut");
        },
      },
    });
    const body = { ...INPUT, ...(await t.upload("aoife", VIDEO)) };
    expect((await t.call("POST", "/videos", "aoife", body)).status).toBe(204);
    expect(said).toHaveBeenCalledTimes(2);
    said.mockRestore();
  });

  it("takes a sign-in, a real spot, a time that has been, and your own upload whole", async () => {
    const t = await harness();
    const upload = await t.upload("aoife", VIDEO);
    const send = (over: object, user?: string) =>
      t.call("POST", "/videos", user, { ...INPUT, ...upload, ...over });
    expect((await send({})).status).toBe(401);
    expect((await send({}, "cian")).status).toBe(400);
    for (const wrong of [
      { spotId: "atlantis" },
      { filmedAt: "2026-09-16T19:00:00Z" },
      { lat: 91 },
      { tags: upload.tags.slice(1) },
      { tags: [...upload.tags].reverse() },
      { token: upload.token.replace("dev_aoife", "dev_cian") },
      { felt: { windKn: -1, gustKn: null, note: null } },
    ]) {
      const said = vi.spyOn(console, "error").mockImplementation(() => {});
      expect((await send(wrong, "aoife")).status, JSON.stringify(wrong)).toBe(
        400,
      );
      said.mockRestore();
    }
    expect(t.letters).toEqual([]);
  });

  it("is limited in pace", async () => {
    const t = await harness({ limiter: createLimiter(undefined, VIDEO_RATES) });
    for (let i = 0; i < 60; i++) await t.slot("aoife", 10);
    const more = await t.call("POST", "/videos/uploads", "aoife", {
      contentType: "video/mp4",
      bytes: 10,
    });
    expect(more.status).toBe(429);
  });
});

describe("a link", () => {
  it("takes the parts of the video it was given out for, and no other", async () => {
    const t = await harness();
    const { url } = await t.slot("aoife", 4);
    expect((await t.put(url, 1, new Uint8Array(5))).status).toBe(400);
    expect((await t.put(url, 2, new Uint8Array(4))).status).toBe(400);
    expect((await t.put(url, 0, new Uint8Array(4))).status).toBe(403);
    expect(
      (await t.put(url.replace("bytes=4", "bytes=5"), 1, new Uint8Array(5)))
        .status,
    ).toBe(403);
    expect((await t.put(url, 1, new Uint8Array(4))).status).toBe(200);
  });

  it("opens one video, for a month", async () => {
    const t = await harness();
    await t.call("POST", "/videos", "aoife", {
      ...INPUT,
      ...(await t.upload("aoife", VIDEO)),
    });
    const [download, details] = t.links();
    for (const link of [download, details]) {
      expect((await t.app.request(link.split("?")[0])).status).toBe(403);
      expect((await t.app.request(link.replace(/\?/, "x?"))).status).toBe(403);
    }
    vi.useFakeTimers({ now: Date.now() + 31 * 86400_000 });
    try {
      expect((await t.app.request(download)).status).toBe(403);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("deleting the account", () => {
  it("deletes the videos and the links to them", async () => {
    const t = await harness();
    await t.call("POST", "/videos", "aoife", {
      ...INPUT,
      ...(await t.upload("aoife", VIDEO)),
    });
    expect((await t.call("DELETE", "/me", "aoife")).status).toBe(204);
    for (const link of t.links())
      expect((await t.app.request(link)).status).toBe(404);
  });
});
