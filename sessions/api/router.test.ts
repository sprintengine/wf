import { describe, expect, it } from "vitest";
import { createApp } from "../../market/api/src/app";
import { devVerifier } from "../../market/api/src/auth";
import { memoryRepo } from "../../market/api/src/repo-memory";
import type { Storage } from "../../market/api/src/storage";
import { memoryRepo as memoryCommunityRepo } from "../../community/api/repo-memory";
import { devIdentity } from "../../site/api/identity";
import { memoryUsersRepo } from "../../site/api/repo-memory";
import {
  POINTS_MAX,
  SHARED_AT_ONCE,
  type SessionInput,
  type SessionTrack,
  type SharedSession,
  type SharedSessions,
} from "../shared/types";
import { memorySessionsRepo } from "./repo-memory";

const HOUR = 3600 * 1000;
const START = Date.parse("2026-12-30T12:00:00Z");

/** Off Dollymount. */
const SESSION: SessionInput = {
  day: "2026-12-29",
  km: 14.2,
  minutes: 83,
  topKnots: 21.4,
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

function harness(on = true) {
  const users = memoryUsersRepo();
  let t = START;
  const now = () => new Date(t);
  const app = createApp({
    repo: memoryRepo(users),
    community: memoryCommunityRepo(users),
    sessions: {
      repo: memorySessionsRepo(users, now),
      limiter: { take: () => {} },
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
    later: (ms: number) => void (t += ms),
    list: async (user?: string) =>
      ((await (await call("GET", "", user)).json()) as SharedSessions).sessions,
    share: async (user: string, over: Partial<SessionInput> = {}) => {
      const res = await call("POST", "", user, { ...SESSION, ...over });
      expect(res.status).toBe(201);
      return (await res.json()) as SharedSession;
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

describe("sharing a session", () => {
  it("needs a sign-in, and is then there for everyone to see", async () => {
    const t = harness();
    expect((await t.call("POST", "", undefined, SESSION)).status).toBe(401);
    const made = await t.share("aoife");
    expect(made).toMatchObject({
      name: "aoife",
      spotName: "Dollymount",
      day: "2026-12-29",
      km: 14.2,
      minutes: 83,
      topKnots: 21.4,
      at: [-6.13, 53.362],
      until: "2026-12-31T12:00:00.000Z",
      mine: true,
    });
    const seen = await t.list();
    expect(seen).toEqual([{ ...made, mine: false }]);
    expect(JSON.stringify(seen)).not.toContain("dev_aoife");
    const track = await t.call("GET", `/${made.id}/track`);
    expect(((await track.json()) as SessionTrack).lines).toEqual(SESSION.lines);
  });

  it("takes it off the map after 24 hours", async () => {
    const t = harness();
    const { id } = await t.share("aoife");
    t.later(24 * HOUR - 1);
    expect(await t.list()).toHaveLength(1);
    t.later(1);
    expect(await t.list()).toEqual([]);
    expect((await t.call("GET", `/${id}/track`)).status).toBe(404);
    expect((await t.call("DELETE", `/${id}`, "aoife")).status).toBe(404);
  });

  it("holds a rider to a few at once", async () => {
    const t = harness();
    for (let i = 0; i < SHARED_AT_ONCE; i++) await t.share("aoife");
    expect((await t.call("POST", "", "aoife", SESSION)).status).toBe(409);
    await t.share("cian");
    t.later(24 * HOUR);
    await t.share("aoife");
  });

  it("refuses what is off the map, too long, or not ridden yet", async () => {
    const t = harness();
    const refused = async (over: object) =>
      (await t.call("POST", "", "aoife", { ...SESSION, ...over })).status;
    const line = (points: number[][]) => ({ lines: [{ band: 0, points }] });
    expect(
      await refused(
        line([
          [-5.6, 36],
          [-5.61, 36.01],
        ]),
      ),
    ).toBe(400);
    expect(await refused(line([[-6.1, 53.3]]))).toBe(400);
    expect(await refused(line(Array(POINTS_MAX + 1).fill([-6.1, 53.3])))).toBe(
      400,
    );
    expect(await refused({ lines: [] })).toBe(400);
    expect(await refused({ day: "2026-12-31" })).toBe(400);
    expect(await refused({ km: -1 })).toBe(400);
  });

  it("keeps nothing it was not asked to, such as a time on a point", async () => {
    const t = harness();
    const made = await t.share("aoife", {
      start: "2026-12-29T10:00:00Z",
    } as Partial<SessionInput>);
    expect(JSON.stringify(made)).not.toContain("10:00");
  });
});

describe("taking a session down", () => {
  it("is its rider's to do, and the team's", async () => {
    const t = harness();
    await t.staff("staff");
    const first = await t.share("aoife");
    expect((await t.call("DELETE", `/${first.id}`)).status).toBe(401);
    expect((await t.call("DELETE", `/${first.id}`, "cian")).status).toBe(403);
    expect((await t.call("DELETE", `/${first.id}`, "aoife")).status).toBe(204);
    expect(await t.list()).toEqual([]);
    const second = await t.share("aoife");
    expect((await t.call("DELETE", `/${second.id}`, "staff")).status).toBe(204);
  });

  it("shows a report to the team alone", async () => {
    const t = harness();
    await t.staff("staff");
    const { id } = await t.share("aoife");
    expect((await t.call("POST", `/${id}/flag`)).status).toBe(401);
    expect((await t.call("POST", `/${id}/flag`, "aoife")).status).toBe(400);
    expect((await t.call("POST", `/${id}/flag`, "cian")).status).toBe(204);
    expect((await t.list("staff"))[0].flags).toBe(1);
    expect((await t.list("aoife"))[0]).not.toHaveProperty("flags");
    expect((await t.list())[0]).not.toHaveProperty("flags");
  });
});

it("answers 404 off with the feature off", async () => {
  const res = await harness(false).call("GET");
  expect(res.status).toBe(404);
  expect(await res.json()).toMatchObject({ error: "off" });
});
