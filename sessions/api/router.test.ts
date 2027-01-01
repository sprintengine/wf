import { describe, expect, it } from "vitest";
import { createApp } from "../../market/api/src/app";
import { devVerifier } from "../../market/api/src/auth";
import { memoryRepo } from "../../market/api/src/repo-memory";
import type { Storage } from "../../market/api/src/storage";
import { memoryRepo as memoryCommunityRepo } from "../../community/api/repo-memory";
import { devIdentity } from "../../site/api/identity";
import { memoryUsersRepo } from "../../site/api/repo-memory";
import { faceOf } from "../../site/shared/face";
import {
  POINTS_MAX,
  SHARED_AT_ONCE,
  type FreshAwards,
  type Leaderboards,
  type RiderSessions,
  type SavedSession,
  type SessionInput,
  type SessionTrack,
  type SharedAward,
  type SharedSession,
  type SharedSessions,
  type SpotSessions,
  type Winners,
} from "../shared/types";
import { settleAwards } from "./awards";
import { memorySessionsRepo } from "./repo-memory";

const HOUR = 3600 * 1000;
const START = Date.parse("2026-12-30T12:00:00Z");

/** Off Dollymount. */
const SESSION: SessionInput = {
  day: "2026-12-29",
  km: 14.2,
  minutes: 83,
  topKnots: 21.4,
  jibes: 17,
  published: false,
  onMap: true,
  lines: [
    {
      band: 0,
      points: [
        [-6.12, 53.36],
        [-6.125, 53.361],
      ],
    },
    {
      band: 2,
      points: [
        [-6.125, 53.361],
        [-6.13, 53.362],
        [-6.135, 53.363],
      ],
    },
  ],
};

function harness(on = true, wet: boolean | null = true) {
  const users = memoryUsersRepo();
  let t = START;
  let made = 0;
  const now = () => new Date(t);
  const sessions = memorySessionsRepo(users, now);
  const app = createApp({
    repo: memoryRepo(users),
    community: memoryCommunityRepo(users),
    sessions: {
      repo: sessions,
      limiter: { take: () => {} },
      onWater: async () => wet,
      now,
    },
    features: { sessions: on },
    people: { users, identity: devIdentity() },
    storage: {} as Storage,
    verify: devVerifier(),
    storagePrefix: "market",
    corsOrigins: "*",
    authMode: "dev",
  });
  const call = (method: string, path = "", user?: string, body?: unknown) =>
    app.request(`/api/sessions${path}`, {
      method,
      headers: {
        ...(user ? { Authorization: `Bearer dev:${user}` } : {}),
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  return {
    call,
    /** What the quarter-hourly pass does. */
    settle: (first: string) => settleAwards(sessions, now(), first),
    later: (ms: number) => void (t += ms),
    list: async (user?: string) =>
      ((await (await call("GET", "", user)).json()) as SharedSessions).sessions,
    get: async <T>(path: string, user?: string) => {
      const res = await call("GET", path, user);
      expect(res.status).toBe(200);
      return (await res.json()) as T;
    },
    /** Each a different length, so that none is taken for another. */
    save: async (user: string, over: Partial<SessionInput> = {}) => {
      const minutes = SESSION.minutes + 5 * made++;
      const res = await call("POST", "", user, {
        ...SESSION,
        minutes,
        ...over,
      });
      expect(res.status).toBe(201);
      return (await res.json()) as SavedSession;
    },
    async staff(name: string) {
      await users.insertUser({
        id: `dev_${name}`,
        handle: name,
        displayName: name,
        avatarUrl: null,
      });
      users.peek(`dev_${name}`)!.role = "staff";
    },
  };
}

describe("saving a session", () => {
  it("needs a sign-in, and is its rider's alone", async () => {
    const t = harness();
    expect((await t.call("POST", "", undefined, SESSION)).status).toBe(401);
    const made = await t.save("aoife", { onMap: false });
    expect(made).toEqual({
      id: made.id,
      spotId: "dollymount",
      spotName: "Dollymount",
      day: "2026-12-29",
      km: 14.2,
      minutes: 83,
      topKnots: 21.4,
      jibes: 17,
      published: false,
      sketch: expect.stringMatching(/^M[\dL. ]+$/),
      until: null,
    });
    const mine = await t.get<RiderSessions>("/mine", "aoife");
    expect(mine).toEqual({
      handle: "aoife",
      name: "aoife",
      face: faceOf({ id: "dev_aoife", displayName: "aoife" }),
      mine: true,
      sessions: [made],
      trophies: [],
      awards: [],
    });
    expect(await t.list("cian")).toEqual([]);
    expect((await t.call("GET", "/mine")).status).toBe(401);
    expect((await t.call("GET", "/riders/aoife", "cian")).status).toBe(404);
    // Nobody else is told that it is there.
    for (const [method, path] of [
      ["GET", "/track"],
      ["PUT", ""],
      ["DELETE", ""],
      ["POST", "/flag"],
    ])
      expect(
        (
          await t.call(
            method,
            `/${made.id}${path}`,
            "cian",
            method === "GET" ? undefined : {},
          )
        ).status,
      ).toBe(404);
    const track = await t.get<SessionTrack>(`/${made.id}/track`, "aoife");
    expect(track.lines).toEqual(SESSION.lines);
  });

  it("does not take the same one twice", async () => {
    const t = harness();
    await t.save("aoife");
    const again = await t.call("POST", "", "aoife", SESSION);
    expect(again.status).toBe(409);
    expect(await again.json()).toMatchObject({ error: "saved" });
  });

  it("refuses what is too long, too fast, or not ridden yet", async () => {
    const t = harness();
    const refused = async (over: object) =>
      (await t.call("POST", "", "aoife", { ...SESSION, ...over })).status;
    const line = (points: number[][]) => ({ lines: [{ band: 0, points }] });
    expect(await refused(line([[-6.1, 53.3]]))).toBe(400);
    expect(await refused(line(Array(POINTS_MAX + 1).fill([-6.1, 53.3])))).toBe(
      400,
    );
    expect(await refused({ lines: [] })).toBe(400);
    expect(await refused({ day: "2026-12-31" })).toBe(400);
    expect(await refused({ km: -1 })).toBe(400);
    expect(await refused({ topKnots: 54 })).toBe(400);
    // 80 km in 83 minutes, and never over 21.4 knots.
    expect(await refused({ km: 80 })).toBe(400);
  });

  it("takes one from abroad, but not onto the map", async () => {
    const t = harness();
    const tarifa: Partial<SessionInput> = {
      lines: [
        {
          band: 0,
          points: [
            [-5.6, 36],
            [-5.61, 36.01],
          ],
        },
      ],
    };
    const res = await t.call("POST", "", "aoife", { ...SESSION, ...tarifa });
    expect(res.status).toBe(400);
    const made = await t.save("aoife", { ...tarifa, onMap: false });
    expect(made.spotName).toBeNull();
    expect(
      (await t.call("PUT", `/${made.id}`, "aoife", { onMap: true })).status,
    ).toBe(400);
  });

  it("keeps nothing it was not asked to, such as a time on a point", async () => {
    const t = harness();
    const made = await t.save("aoife", {
      start: "2026-12-29T10:00:00Z",
    } as Partial<SessionInput>);
    expect(JSON.stringify(made)).not.toContain("10:00");
  });
});

describe("the map", () => {
  it("shows one to everyone for 24 hours, and its rider still has it after", async () => {
    const t = harness();
    const { published: _, ...made } = await t.save("aoife");
    const seen = await t.list();
    expect(seen).toEqual([
      {
        ...made,
        published: false,
        name: "aoife",
        face: faceOf({ id: "dev_aoife", displayName: "aoife" }),
        rider: null,
        at: [-6.13, 53.362],
        until: "2026-12-31T12:00:00.000Z",
        mine: false,
      },
    ]);
    expect(JSON.stringify(seen)).not.toContain("dev_aoife");
    await t.get(`/${made.id}/track`);
    t.later(24 * HOUR - 1);
    expect(await t.list()).toHaveLength(1);
    t.later(1);
    expect(await t.list()).toEqual([]);
    expect((await t.call("GET", `/${made.id}/track`)).status).toBe(404);
    const mine = await t.get<RiderSessions>("/mine", "aoife");
    expect(mine.sessions[0]).toMatchObject({ id: made.id, until: null });
  });

  it("holds a rider to a few at once, which they can take off", async () => {
    const t = harness();
    const first = await t.save("aoife");
    for (let i = 1; i < SHARED_AT_ONCE; i++) await t.save("aoife");
    const next = await t.save("aoife", { onMap: false });
    const put = (id: string, onMap: boolean) =>
      t.call("PUT", `/${id}`, "aoife", { onMap });
    expect((await put(next.id, true)).status).toBe(409);
    expect((await put(first.id, false)).status).toBe(200);
    expect((await put(next.id, true)).status).toBe(200);
    expect(await t.list()).toHaveLength(SHARED_AT_ONCE);
  });

  it("does not start the day again for one that is there already", async () => {
    const t = harness();
    const { id, until } = await t.save("aoife");
    t.later(HOUR);
    const put = await t.call("PUT", `/${id}`, "aoife", { onMap: true });
    expect(await put.json()).toMatchObject({ until });
  });
});

describe("a spot's activities", () => {
  it("are the map's for everyone, and what is published for a member", async () => {
    const t = harness();
    const at = (user?: string, id = "dollymount") =>
      t.get<SpotSessions>(`/spots/${id}`, user);
    const ids = ({ sessions }: SpotSessions) => sessions.map((s) => s.id);
    await t.save("aoife", { onMap: false });
    const shown = await t.save("aoife", { onMap: false, published: true });
    const mapped = await t.save("cian", { day: "2026-12-30" });
    expect(await at()).toEqual({
      sessions: [
        {
          ...mapped,
          name: "cian",
          face: faceOf({ id: "dev_cian", displayName: "cian" }),
          mine: false,
        },
      ],
      more: 1,
    });
    const member = await at("cian");
    expect(ids(member)).toEqual([mapped.id, shown.id]);
    expect(member).toMatchObject({ more: 0, sessions: [{ mine: true }, {}] });
    expect(JSON.stringify(member)).not.toContain("dev_");
    // One that was only on the map goes from here as it goes from there.
    t.later(25 * HOUR);
    expect(ids(await at("cian"))).toEqual([shown.id]);
    expect(await at()).toEqual({ sessions: [], more: 1 });
    expect(await at("niamh", "brandon")).toEqual({ sessions: [], more: 0 });
    expect((await t.call("GET", "/spots/nowhere")).status).toBe(404);
  });
});

describe("publishing", () => {
  it("opens the rider's profile to members, with that session alone", async () => {
    const t = harness();
    await t.save("aoife");
    const second = await t.save("aoife");
    expect((await t.list())[0].rider).toBeNull();
    const put = (published: boolean) =>
      t.call("PUT", `/${second.id}`, "aoife", { published });
    expect((await put(true)).status).toBe(200);
    expect((await t.list())[0].rider).toBe("aoife");
    expect((await t.call("GET", "/riders/aoife")).status).toBe(401);
    const profile = await t.get<RiderSessions>("/riders/Aoife", "cian");
    expect(profile).toMatchObject({ name: "aoife", mine: false });
    expect(profile.sessions).toEqual([
      { ...second, published: true, until: null },
    ]);
    t.later(25 * HOUR);
    await t.get(`/${second.id}/track`, "cian");
    expect((await t.call("GET", `/${second.id}/track`)).status).toBe(404);
    expect((await t.call("PUT", `/${second.id}`, "cian", {})).status).toBe(403);
    await put(false);
    expect((await t.call("GET", "/riders/aoife", "cian")).status).toBe(404);
  });

  it("puts the rider on the leaderboards, for the month it was ridden", async () => {
    const t = harness();
    await t.save("aoife", { published: true });
    await t.save("aoife", { published: true, day: "2026-11-30", topKnots: 30 });
    await t.save("cian", { published: true, km: 20 });
    await t.save("niamh", { km: 25 });
    const boards = (period: string, user = "aoife") =>
      t.get<Leaderboards>(`/leaderboards?period=${period}`, user);
    const { distance: month } = await boards("month");
    expect(month.standings.map((s) => [s.place, s.handle, s.value])).toEqual([
      [1, "cian", 20],
      [2, "aoife", 14.2],
    ]);
    expect(month.mine).toMatchObject({ place: 2, mine: true });
    expect(JSON.stringify(month)).not.toContain("dev_");
    const { speed: year } = await boards("year");
    expect(year.standings[0]).toMatchObject({ handle: "aoife", value: 30 });
    expect((await boards("all", "niamh")).jibes.mine).toBeNull();
    expect((await t.call("GET", "/leaderboards")).status).toBe(401);
    expect(
      (await t.call("GET", "/leaderboards?period=x", "aoife")).status,
    ).toBe(400);
    const profile = await t.get<RiderSessions>("/riders/cian", "aoife");
    expect(profile.trophies).toContainEqual({
      board: "distance",
      period: "month",
      place: 1,
    });
    expect(profile.trophies).toContainEqual({
      board: "speed",
      period: "all",
      place: 2,
    });
  });
});

describe("a track that is not on the water", () => {
  it("can be saved, and not shown to anyone", async () => {
    const t = harness(true, false);
    const private_ = { published: false, onMap: false };
    const { id } = await t.save("aoife", private_);
    for (const change of [{ published: true }, { onMap: true }]) {
      const put = await t.call("PUT", `/${id}`, "aoife", change);
      expect(put.status).toBe(400);
      expect(await put.json()).toMatchObject({ error: "on_land" });
      const body = { ...SESSION, ...private_, ...change, minutes: 200 };
      expect((await t.call("POST", "", "aoife", body)).status).toBe(400);
    }
    expect(await t.list()).toEqual([]);
  });

  it("is not published while the coast cannot be read", async () => {
    const res = await harness(true, null).call("POST", "", "aoife", SESSION);
    expect(res.status).toBe(503);
  });
});

describe("deleting a session", () => {
  it("is its rider's to do, and the team's", async () => {
    const t = harness();
    await t.staff("staff");
    const first = await t.save("aoife");
    expect((await t.call("DELETE", `/${first.id}`)).status).toBe(401);
    expect((await t.call("DELETE", `/${first.id}`, "cian")).status).toBe(403);
    expect((await t.call("DELETE", `/${first.id}`, "aoife")).status).toBe(204);
    expect(await t.list()).toEqual([]);
    const second = await t.save("aoife");
    expect((await t.call("DELETE", `/${second.id}`, "staff")).status).toBe(204);
  });

  it("shows a report to the team alone", async () => {
    const t = harness();
    await t.staff("staff");
    const { id } = await t.save("aoife", { published: true });
    expect((await t.call("POST", `/${id}/flag`)).status).toBe(401);
    expect((await t.call("POST", `/${id}/flag`, "aoife")).status).toBe(400);
    expect((await t.call("POST", `/${id}/flag`, "cian")).status).toBe(204);
    expect((await t.list("staff"))[0].flags).toBe(1);
    expect((await t.list("aoife"))[0]).not.toHaveProperty("flags");
    expect((await t.list())[0]).not.toHaveProperty("flags");
    const profile = (user: string) =>
      t.get<RiderSessions>("/riders/aoife", user);
    expect((await profile("staff")).sessions[0].flags).toBe(1);
    expect((await profile("cian")).sessions[0]).not.toHaveProperty("flags");
  });
});

describe("the awards", () => {
  const won = async () => {
    const t = harness();
    await t.save("aoife", { day: "2026-11-30", published: true, km: 30 });
    await t.save("cian", { day: "2026-11-01", published: true, jibes: 40 });
    await t.settle("2026-11");
    return t;
  };

  it("are on the rider's page, and only the rider is given their links", async () => {
    const t = await won();
    const mine = (await t.get<RiderSessions>("/mine", "aoife")).awards!;
    // Level on speed, which both have.
    expect(mine.map(({ board }) => board)).toEqual([
      "speed",
      "distance",
      "longest",
    ]);
    expect(mine[1]).toEqual({
      board: "distance",
      period: "2026-11",
      value: 30,
      id: expect.stringMatching(/^[0-9a-z]+$/),
    });
    const seen = await t.get<RiderSessions>("/riders/aoife", "cian");
    expect(seen.awards).toHaveLength(3);
    for (const award of seen.awards!) expect(award).not.toHaveProperty("id");

    // Whoever has the link can open it, with no sign-in.
    const shared = await t.get<SharedAward>(`/awards/${mine[1].id}`);
    expect(shared).toEqual({
      ...mine[1],
      name: "aoife",
      face: faceOf({ id: "dev_aoife", displayName: "aoife" }),
    });
    expect((await t.call("GET", "/awards/0123456789abcdef")).status).toBe(404);
  });

  it("are on the leaderboards, for the last month and the last year", async () => {
    const t = await won();
    expect((await t.call("GET", "/awards")).status).toBe(401);
    const { periods } = await t.get<Winners>("/awards", "niamh");
    expect(periods.map(({ period }) => period)).toEqual(["2026-11"]);
    expect(
      periods[0].winners.map(({ board, handle }) => [board, handle]),
    ).toEqual([
      ["speed", "aoife"],
      ["speed", "cian"],
      ["distance", "aoife"],
      ["longest", "aoife"],
      ["jibes", "cian"],
    ]);
    t.later(4 * 24 * HOUR);
    await t.settle("2026-11");
    // Nobody rode in December.
    expect(
      (await t.get<Winners>("/awards", "niamh")).periods.map((p) => p.period),
    ).toEqual(["2026"]);
  });

  it("are news until they have been shown", async () => {
    const t = await won();
    const fresh = (user: string) => t.get<FreshAwards>("/awards/fresh", user);
    expect(await fresh("aoife")).toMatchObject({
      upTo: "2026-11",
      awards: [{}, {}, {}],
    });
    expect((await t.call("POST", "/awards/seen", "aoife")).status).toBe(204);
    expect(await fresh("aoife")).toEqual({ upTo: "2026-11", awards: [] });
    expect((await fresh("cian")).awards).toHaveLength(2);
    expect(await harness().get<FreshAwards>("/awards/fresh", "aoife")).toEqual({
      upTo: null,
      awards: [],
    });
  });

  it("go when the team deletes an activity, and not when its rider does", async () => {
    const t = await won();
    await t.staff("staff");
    const drop = async (rider: string, as: string) => {
      const { sessions } = await t.get<RiderSessions>("/mine", rider);
      await t.call("DELETE", `/${sessions[0].id}`, as);
      return (await t.get<RiderSessions>("/mine", rider)).awards;
    };
    expect(await drop("aoife", "aoife")).toHaveLength(3);
    expect(await drop("cian", "staff")).toEqual([]);
  });
});

it("answers 404 off with the feature off", async () => {
  const res = await harness(false).call("GET");
  expect(res.status).toBe(404);
  expect(await res.json()).toMatchObject({ error: "off" });
});
