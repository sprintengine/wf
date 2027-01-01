import { describe, expect, it, vi } from "vitest";
import { sqliteCommentsRepo } from "../../comments/api/repo-sqlite.js";
import { createApp } from "../../market/api/src/app.js";
import { devVerifier } from "../../market/api/src/auth.js";
import { freshDb } from "../../market/api/src/db-node";
import { memoryRepo } from "../../market/api/src/repo-memory.js";
import { memoryRepo as memoryCommunityRepo } from "../../community/api/repo-memory.js";
import { sqliteUsersRepo } from "../../site/api/repo-sqlite.js";
import { devIdentity } from "../../site/api/identity.js";
import { sqliteVideosRepo } from "../../videos/api/repo.js";
import {
  climbOf,
  levelOf,
  videoPoints,
  type Contributions,
} from "../shared/types.js";
import { sqlitePointsRepo } from "./repo.js";

const NOW = new Date("2026-09-16T18:00:00Z");

async function harness(over: { features?: { points: boolean } } = {}) {
  const db = await freshDb();
  const users = sqliteUsersRepo(db);
  let clock = NOW;
  const now = () => clock;
  const comments = sqliteCommentsRepo(db, now);
  const videos = sqliteVideosRepo(db, now);
  const app = createApp({
    ...over,
    repo: memoryRepo(users as never),
    community: memoryCommunityRepo(users as never),
    people: { users, identity: devIdentity(), removeIdentity: async () => {} },
    verify: devVerifier(),
    storage: { delete: async () => {} } as never,
    corsOrigins: "*",
    authMode: "dev",
    comments: { repo: comments, limiter: { take: () => {} } },
    points: { repo: sqlitePointsRepo(db, now), now },
  });
  const call = (method: string, path: string, user?: string, body?: unknown) =>
    app.request(`/api${path}`, {
      method,
      headers: {
        ...(user ? { authorization: `Bearer dev:${user}` } : {}),
        "content-type": "application/json",
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  return {
    db,
    videos,
    call,
    at: (iso: string) => (clock = new Date(iso)),
    async mine(user: string) {
      return (await (
        await call("GET", "/points/me", user)
      ).json()) as Contributions;
    },
    async comment(user: string, body = "Slipway is clear") {
      const res = await call("POST", "/comments/spots/dollymount", user, {
        body,
      });
      return (await res.json()) as { id: string; author: { level?: string } };
    },
  };
}

const RATING = {
  spotId: "dollymount",
  at: "2026-09-16T17:20:00Z",
  stars: 4,
  wind: "stronger",
  water: "choppy",
};

describe("the levels", () => {
  it("start where they say, and count what is left", () => {
    expect([0, 9, 10, 49, 50, 250, 750, 1999, 2000, 9999].map(levelOf)).toEqual(
      [
        "newcomer",
        "newcomer",
        "float",
        "float",
        "buoy",
        "beacon",
        "lightship",
        "lightship",
        "lighthouse",
        "lighthouse",
      ],
    );
    expect(climbOf(330)).toEqual({
      level: "beacon",
      next: { level: "lightship", toGo: 420 },
      share: 0.16,
    });
    expect(climbOf(2000)).toEqual({
      level: "lighthouse",
      next: null,
      share: 1,
    });
  });
});

describe("what videos earn", () => {
  it("is in full for one webcam, and a little for each after it", () => {
    expect(videoPoints(["webcam", "webcam", "webcam"])).toEqual([10, 10, 100]);
    expect(videoPoints(["webcam-grey", "webcam-grey"])).toEqual([10, 50]);
    expect(videoPoints(["webcam", "webcam-grey"])).toEqual([100, 10]);
    expect(videoPoints(["webcam-grey", "webcam"])).toEqual([10, 100]);
  });

  it("is the same as ever for the rest, and nothing until looked at", () => {
    expect(
      videoPoints([null, "conditions", "none", "conditions", "webcam"]),
    ).toEqual([0, 10, 0, 10, 100]);
    expect(videoPoints([])).toEqual([]);
  });
});

describe("points", () => {
  it("are none to begin with, and nobody else's to read", async () => {
    const t = await harness();
    expect((await t.call("GET", "/points/me")).status).toBe(401);
    expect(await t.mine("aoife")).toEqual({
      points: 0,
      comments: 0,
      activities: 0,
      ratings: 0,
      ratedDays: 0,
      videos: [],
    });
  });

  it("come for a rating once a day at each spot, the last one kept", async () => {
    const t = await harness();
    const rate = async (over: object = {}) => {
      const res = await t.call("POST", "/points/ratings", "aoife", {
        ...RATING,
        ...over,
      });
      return res.json();
    };
    expect(await rate()).toEqual({ earned: 5, points: 5 });
    expect(await rate({ stars: 2, wind: null })).toEqual({
      earned: 0,
      points: 5,
    });
    expect(await rate({ spotId: "kilcrea" })).toEqual({
      earned: 5,
      points: 10,
    });
    expect(await rate({ at: "2026-09-15T17:00:00Z" })).toEqual({
      earned: 5,
      points: 15,
    });
    expect(await t.mine("aoife")).toMatchObject({ ratings: 3, ratedDays: 2 });
    expect(
      await t.db`select stars, wind, water, hour from ratings
        where spot_id = 'dollymount' and day = '2026-09-16'`,
    ).toEqual([
      {
        stars: 2,
        wind: null,
        water: "choppy",
        hour: "2026-09-16T17:00:00.000Z",
      },
    ]);
  });

  it("don't come for a rating that can't be", async () => {
    const t = await harness();
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    for (const wrong of [
      { spotId: "atlantis" },
      { stars: 0 },
      { stars: 6 },
      { wind: "wild" },
      { at: "2026-09-16T19:00:00Z" },
      { at: "2026-09-10T17:00:00Z" },
    ])
      expect(
        (
          await t.call("POST", "/points/ratings", "aoife", {
            ...RATING,
            ...wrong,
          })
        ).status,
        JSON.stringify(wrong),
      ).toBe(400);
    quiet.mockRestore();
    expect((await t.call("POST", "/points/ratings", "", RATING)).status).toBe(
      401,
    );
    expect((await t.mine("aoife")).points).toBe(0);
  });

  it("come for five comments a day, and go with one that is deleted", async () => {
    const t = await harness();
    let id = "";
    for (let i = 0; i < 6; i++) ({ id } = await t.comment("aoife", `No ${i}`));
    expect((await t.mine("aoife")).comments).toBe(5);
    t.at("2026-09-17T09:00:00Z");
    const next = await t.comment("aoife");
    expect((await t.mine("aoife")).comments).toBe(6);
    await t.call("DELETE", `/comments/${next.id}`, "aoife");
    await t.call("DELETE", `/comments/${id}`, "aoife");
    expect((await t.mine("aoife")).comments).toBe(5);
  });

  it("come for each person's upvote, which they can take back", async () => {
    const t = await harness();
    const { id } = await t.comment("aoife");
    const vote = (user: string, method = "PUT") =>
      t.call(method, `/comments/${id}/upvote`, user);
    expect((await vote("aoife")).status).toBe(400);
    expect((await vote("")).status).toBe(401);
    for (const user of ["cian", "cian", "niamh"])
      expect((await vote(user)).status).toBe(204);
    expect((await t.mine("aoife")).comments).toBe(3);
    const read = async (user?: string) =>
      (
        (await (
          await t.call("GET", "/comments/spots/dollymount", user)
        ).json()) as { comments: object[] }
      ).comments[0];
    expect(await read("cian")).toMatchObject({ upvotes: 2, upvoted: true });
    expect(await read()).toMatchObject({ upvotes: 2, upvoted: false });
    await vote("cian", "DELETE");
    expect(await read("cian")).toMatchObject({ upvotes: 1, upvoted: false });
    expect((await t.mine("aoife")).comments).toBe(2);
  });

  it("come in full for a first webcam, and a little for the next", async () => {
    const t = await harness();
    await t.comment("aoife");
    const [{ id: authorId }] = await t.db<{ id: string }[]>`
      select id from users limit 1`;
    for (const [i, id] of ["one", "two"].entries()) {
      t.at(`2026-09-1${6 + i}T18:00:00Z`);
      await t.videos.add({
        id,
        authorId,
        spotId: "kilcrea",
        fileKey: id,
        bytes: 1,
        filmedAt: NOW,
        timeFrom: "file",
        lat: 53.47,
        lon: -6.13,
        placeFrom: "file",
        facing: null,
        facingFrom: null,
        name: null,
        felt: { windKn: null, gustKn: null, note: null },
        file: {},
        forecast: null,
      } as never);
      await t.videos.judge(id, "webcam");
    }
    // The comment's one point, and the webcams'.
    expect((await t.mine("aoife")).points).toBe(1 + 100 + 10);
  });

  it("make the level beside a rider's comments", async () => {
    const t = await harness();
    expect((await t.comment("aoife")).author.level).toBe("newcomer");
    for (const spotId of ["dollymount", "kilcrea"])
      await t.call("POST", "/points/ratings", "aoife", { ...RATING, spotId });
    expect((await t.comment("aoife")).author.level).toBe("float");
  });

  it("go with the account", async () => {
    const t = await harness();
    const { id } = await t.comment("aoife");
    await t.call("PUT", `/comments/${id}/upvote`, "cian");
    await t.call("POST", "/points/ratings", "cian", RATING);
    expect((await t.call("DELETE", "/me", "cian")).status).toBe(204);
    expect((await t.mine("aoife")).comments).toBe(1);
    expect(await t.db`select 1 from ratings`).toEqual([]);
  });

  it("are not there at all where they are switched off", async () => {
    const t = await harness({ features: { points: false } });
    const { id, author } = await t.comment("aoife");
    expect(author.level).toBeUndefined();
    expect((await t.call("GET", "/points/me", "aoife")).status).toBe(404);
    expect((await t.call("PUT", `/comments/${id}/upvote`, "cian")).status).toBe(
      404,
    );
  });
});
