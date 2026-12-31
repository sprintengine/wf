import { afterEach, describe, expect, it, vi } from "vitest";
import { PART_BYTES } from "../../../videos/shared/types";
import { NO_FACTS, momentIn, placeIn, readVideo } from "./fileFacts";
import { refusal, videoType, videoUpload } from "./send";
import { filmedFrom, standPoint, wayTo } from "./stand";
import { movie } from "./testing";
import { fieldOf, timeOf } from "./time";

const read = (...args: Parameters<typeof movie>) =>
  readVideo(new Blob([movie(...args)]));

describe("what a video says of itself", () => {
  it("is its header's time, its length and its frames, wherever its index is", async () => {
    for (const first of [true, false])
      expect(await read({ made: "2026-12-31T13:30:49Z", first })).toEqual({
        ...NO_FACTS,
        takenAt: "2026-12-31T13:30:49.000Z",
        takenFrom: "header",
        seconds: 10,
        fps: 30,
        width: 1920,
        height: 1080,
        rotation: 0,
      });
  });

  it("is the recorder's own notes over the header's", async () => {
    expect(
      await read({
        made: "2026-12-31T18:00:00Z",
        upright: true,
        notes: {
          "com.apple.quicktime.location.accuracy.horizontal": "4.7",
          "com.apple.quicktime.location.ISO6709": "+53.4695-006.1726+003.2/",
          "com.apple.quicktime.creationdate": "2026-07-01T14:30:49+0100",
        },
      }),
    ).toMatchObject({
      takenAt: "2026-07-01T13:30:49.000Z",
      offsetMinutes: 60,
      takenFrom: "recorder",
      lat: 53.4695,
      lon: -6.1726,
      accuracyM: 4.7,
      rotation: 90,
    });
  });

  it("is Android's place, and nothing a clock never set would say", async () => {
    expect(await read({ place: "+53.4695-006.1726/" })).toMatchObject({
      takenAt: null,
      lat: 53.4695,
      lon: -6.1726,
    });
  });

  it("is nothing, for a file it cannot read", async () => {
    const whole = movie({ made: "2026-12-31T13:30:49Z" });
    for (const file of [
      new Blob([]),
      new Blob(["not a video at all, only words"]),
      new Blob([whole.slice(0, 1100)]),
    ])
      expect(await readVideo(file)).toEqual(NO_FACTS);
  });

  it("reads places and moments, and refuses the impossible", () => {
    expect(placeIn("+00.0000+000.0000/")).toBeNull();
    expect(placeIn("+95.0000+000.0000/")).toBeNull();
    expect(momentIn("2026-12-31T08:30:49-0500")).toEqual({
      time: Date.parse("2026-12-31T13:30:49Z"),
      minutes: -300,
    });
    expect(momentIn("1904-01-01T00:00:00Z")).toBeNull();
  });
});

describe("the time field", () => {
  it("is on Irish clocks, summer and winter", () => {
    for (const iso of ["2026-07-01T13:30:00Z", "2026-12-31T13:30:00Z"])
      expect(timeOf(fieldOf(Date.parse(iso)))).toBe(Date.parse(iso));
    expect(fieldOf(Date.parse("2026-07-01T13:30:00Z"))).toBe(
      "2026-07-01T14:30",
    );
    expect(timeOf("")).toBeNull();
  });
});

describe("what can be sent", () => {
  it("is a video, by its type or its name, of up to 1 GB", () => {
    const of = (name: string, type = "") => new File(["x"], name, { type });
    expect(videoType(of("a.mp4", "video/mp4"))).toBe("video/mp4");
    expect(videoType(of("IMG_1.MOV"))).toBe("video/quicktime");
    expect(refusal(of("a.jpg", "image/jpeg"))).toBe("Choose a video");
    const big = of("a.mp4", "video/mp4");
    Object.defineProperty(big, "size", { value: 1024 ** 3 + 1 });
    expect(refusal(big)).toMatch(/over 1 GB/);
  });
});

describe("sending", () => {
  afterEach(() => vi.unstubAllGlobals());

  /** An API that answers each part with `put`, and keeps what it was sent. */
  function api(put: (n: number, times: number) => number) {
    const times = new Map<number, number>();
    const posts: { path: string; body: Record<string, unknown> }[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init: { body: string }) => {
        posts.push({ path: url, body: JSON.parse(init.body) });
        return url.endsWith("/uploads")
          ? Response.json({ url: "https://api.test/f?key=k", token: "key=k" })
          : new Response(null, { status: 204 });
      }),
    );
    class Put {
      status = 0;
      response: unknown = null;
      upload: { onprogress?: (e: { loaded: number }) => void } = {};
      onload = () => {};
      onloadend = () => {};
      private n = 0;
      open(_: string, url: string) {
        this.n = Number(new URL(url).searchParams.get("part"));
      }
      abort() {}
      send(body: Blob) {
        const time = (times.get(this.n) ?? 0) + 1;
        times.set(this.n, time);
        this.upload.onprogress?.({ loaded: body.size });
        this.status = put(this.n, time);
        this.response = this.status === 200 ? { tag: `t${this.n}` } : null;
        queueMicrotask(() => {
          this.onload();
          this.onloadend();
        });
      }
    }
    vi.stubGlobal("XMLHttpRequest", Put);
    return { times, posts };
  }
  const file = new File([new Uint8Array(3 * PART_BYTES + 9)], "a.mp4", {
    type: "video/mp4",
  });
  const start = () =>
    videoUpload(
      file,
      async () => null,
      async () => {},
    );
  const signal = new AbortController().signal;

  it("sends a lost part again, and the tags in order", async () => {
    const { times, posts } = api((n, time) => (n === 2 && time < 3 ? 0 : 200));
    const shares: number[] = [];
    await start().send({} as never, (share) => shares.push(share), signal);
    expect(times).toEqual(
      new Map([
        [1, 1],
        [2, 3],
        [3, 1],
        [4, 1],
      ]),
    );
    expect(posts.at(-1)!.body).toEqual({
      token: "key=k",
      tags: ["t1", "t2", "t3", "t4"],
    });
    expect(shares[0]).toBe(0);
    expect(shares.at(-1)).toBe(1);
  });

  it("carries on from the parts that are up when asked again", async () => {
    let down = true;
    const { times, posts } = api((n) => (n === 4 && down ? 0 : 200));
    const upload = start();
    await expect(upload.send({} as never, () => {}, signal)).rejects.toThrow(
      /upload stopped/,
    );
    down = false;
    await upload.send({} as never, () => {}, signal);
    expect([1, 2, 3].map((n) => times.get(n))).toEqual([1, 1, 1]);
    // One upload asked for, and the video sent once.
    expect(posts.map(({ path }) => path)).toEqual([
      "/api/videos/uploads",
      "/api/videos",
    ]);
  });
});

describe("where to stand", () => {
  const stand = { lat: 53.49378, lon: -6.10913 };
  const here = (lat: number, lon: number, accuracyM = 8) => ({
    lat,
    lon,
    accuracyM,
    time: Date.parse("2026-12-31T13:49:00Z"),
  });

  it("is the place found, else the shore's, else the spot's own", () => {
    const at = { lat: 1, lon: 2 };
    expect(standPoint({ id: "portrane", ...at })).toEqual(stand);
    expect(standPoint({ id: "kilcrea", ...at }).lat).toBeCloseTo(53.47, 1);
    expect(standPoint({ id: "nowhere", ...at })).toEqual(at);
  });

  it("is a way to go until the rider is there", () => {
    expect(wayTo(here(53.49378, -6.1061), stand)).toMatch(
      /^Stand 200 m to the west,/,
    );
    expect(wayTo(here(53.4939, -6.1092), stand)).toMatch(/^You’re here/);
    // A loose fix is as near as the phone can say, up to a point.
    expect(wayTo(here(53.4942, -6.10913, 50), stand)).toMatch(/^You’re here/);
    expect(wayTo(here(53.4951, -6.10913, 900), stand)).toMatch(/south,/);
    expect(wayTo(here(53.35, -6.26), stand)).toBe("19 km away");
  });

  it("is where the phone was, for a video filmed about then and there", () => {
    const me = here(53.4951, -6.1);
    const at = { lat: me.lat, lon: me.lon };
    expect(filmedFrom(me, me.time + 600_000, stand)).toEqual(at);
    expect(filmedFrom(me, me.time - 3_600_000, stand)).toBeNull();
    expect(filmedFrom(here(53.35, -6.26), me.time, stand)).toBeNull();
    expect(filmedFrom(null, me.time, stand)).toBeNull();
  });
});
