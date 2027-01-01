/** Friends through the whole API, with the sections they show in beside them. */
import { describe, expect, it } from "vitest";
import { memoryCommentsRepo } from "../../comments/api/repo-memory";
import type { CommentsPage, MentionList } from "../../comments/shared/types";
import { createLimiter } from "../../community/api/limits";
import { memoryRepo as memoryCommunityRepo } from "../../community/api/repo-memory";
import { memoryEventsRepo } from "../../events/api/repo-memory";
import type { MapEvent } from "../../events/shared/types";
import { createApp } from "../../market/api/src/app";
import { devVerifier } from "../../market/api/src/auth";
import { newId } from "../../market/api/src/ids";
import { memoryRepo } from "../../market/api/src/repo-memory";
import type { PointsRepo } from "../../points/api/repo";
import { memorySessionsRepo } from "../../sessions/api/repo-memory";
import type { Leaderboards, SpotSessions } from "../../sessions/shared/types";
import { devByEmail, devIdentity } from "../../site/api/identity";
import { memoryUsersRepo } from "../../site/api/repo-memory";
import type { Found, Friends, Invite, RiderCard } from "../shared/types";
import { memoryFriendsRepo } from "./repo-memory";
import { FRIENDS_RATES } from "./router";

const NOW = new Date("2026-06-10T10:00:00Z");
const DOLLYMOUNT = { lon: -6.12, lat: 53.36 };

function harness({ on = true, limited = false } = {}) {
  const users = memoryUsersRepo();
  const events = memoryEventsRepo(users);
  const sessions = memorySessionsRepo(users, () => NOW);
  let made = 0;
  let away = 0;
  const app = createApp({
    repo: memoryRepo(users),
    community: memoryCommunityRepo(users),
    comments: { repo: memoryCommentsRepo(users) },
    events: { repo: events, now: () => NOW },
    sessions: {
      repo: sessions,
      now: () => NOW,
      onWater: async () => true,
      limiter: { take: () => {} },
    },
    points: {
      repo: {
        totals: async (ids: string[]) =>
          new Map(ids.map((id) => [id, id === "dev_cian" ? 86 : 0])),
      } as unknown as PointsRepo,
    } as never,
    friends: {
      repo: memoryFriendsRepo(users),
      now: () => new Date(NOW.getTime() + away),
      limiter: limited
        ? createLimiter(() => NOW, FRIENDS_RATES)
        : { take: () => {} },
    },
    features: { sessions: on },
    people: { users, identity: devIdentity(), byEmail: devByEmail(users) },
    storage: {} as never,
    verify: devVerifier(),
    storagePrefix: "market",
    corsOrigins: "*",
    authMode: "dev",
  });
  const send = (method: string, path: string, user?: string, body?: unknown) =>
    app.request(`/api${path}`, {
      method,
      headers: {
        ...(user ? { Authorization: `Bearer dev:${user}` } : {}),
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  const get = async <T>(path: string, user?: string) => {
    const res = await send("GET", path, user);
    expect(res.status).toBe(200);
    return (await res.json()) as T;
  };
  return {
    send,
    get,
    later: (minutes: number) => void (away += minutes * 60_000),
    status: async (...args: Parameters<typeof send>) =>
      (await send(...args)).status,
    mine: (user: string) => get<Friends>("/friends", user),
    find: async (user: string, query: string) => {
      const res = await send("POST", "/friends/find", user, { query });
      expect(res.status).toBe(200);
      return (await res.json()) as Found[];
    },
    add: async (user: string, handle: string, by: object = {}) =>
      (await send("PUT", `/friends/riders/${handle}`, user, by)).status,
    ride: async (user: string, day = "2026-06-09") => {
      const minutes = 60 + 5 * made++;
      const { lon, lat } = DOLLYMOUNT;
      const res = await send("POST", "/sessions", user, {
        day,
        km: 14.2,
        minutes,
        topKnots: 21.4,
        jibes: 17,
        published: true,
        onMap: true,
        lines: [
          {
            band: 0,
            points: [
              [lon, lat],
              [lon - 0.005, lat + 0.001],
            ],
          },
        ],
      });
      expect(res.status).toBe(201);
    },
    event: async (
      author: string,
      title = "Beach clean",
      day = "2026-06-13",
    ) => {
      const id = newId();
      await get("/friends", author);
      await events.add({
        id,
        kind: "cleanup",
        title,
        spotId: "dollymount",
        day,
        from: "10:00",
        to: "12:00",
        by: null,
        details: "",
        photoKey: null,
        authorId: `dev_${author}`,
      });
      return id;
    },
    going: (user: string, id: string) =>
      events.setGoing(id, `dev_${user}`, true),
  };
}

const names = (rows: { name: string }[]) => rows.map((r) => r.name);

describe("adding a friend", () => {
  it("takes one press, and tells the other, who can add back", async () => {
    const h = harness();
    await h.ride("cian");
    expect(await h.mine("aoife")).toMatchObject({ friends: [], addedYou: [] });
    expect(await h.add("aoife", "cian")).toBe(204);
    expect(await h.add("aoife", "cian")).toBe(204);
    expect(names((await h.mine("aoife")).friends)).toEqual(["cian"]);
    expect(names((await h.mine("cian")).addedYou)).toEqual(["aoife"]);
    // Aoife has done nothing here, and Cian is told of them all the same.
    expect(await h.add("cian", "aoife")).toBe(204);
    expect(await h.mine("cian")).toMatchObject({
      friends: [{ handle: "aoife" }],
      addedYou: [],
    });
    expect(await h.status("DELETE", "/friends/riders/cian", "aoife")).toBe(204);
    expect((await h.mine("aoife")).friends).toEqual([]);
    expect(names((await h.mine("cian")).friends)).toEqual(["aoife"]);
  });

  it("stops saying who added them once that is ignored", async () => {
    const h = harness();
    await h.ride("cian");
    await h.add("aoife", "cian");
    await h.send("POST", "/friends/riders/aoife/ignore", "cian");
    expect((await h.mine("cian")).addedYou).toEqual([]);
    expect(names((await h.mine("aoife")).friends)).toEqual(["cian"]);
  });

  it("needs a sign-in, somebody else, and somebody it may tell of", async () => {
    const h = harness();
    await h.mine("quiet");
    await h.ride("aoife");
    for (const [method, path] of [
      ["GET", "/friends"],
      ["PUT", "/friends/riders/aoife"],
      ["GET", "/friends/riders/aoife"],
      ["DELETE", "/friends/riders/aoife"],
    ])
      expect(await h.status(method, path)).toBe(401);
    expect(await h.add("aoife", "aoife")).toBe(400);
    // A member who has done nothing here is answered for like nobody at all.
    const quiet = await h.send("PUT", "/friends/riders/quiet", "aoife", {});
    const nobody = await h.send("PUT", "/friends/riders/ghost", "aoife", {});
    expect([quiet.status, nobody.status]).toEqual([404, 404]);
    expect(await quiet.json()).toEqual(await nobody.json());
    expect(await h.status("GET", "/friends/riders/quiet", "aoife")).toBe(404);
  });

  it("takes somebody by their link, and by nobody else's", async () => {
    const h = harness();
    const { code } = await h.mine("quiet");
    const other = await h.mine("cian");
    expect(await h.get<Invite>(`/friends/links/${code}`)).toMatchObject({
      handle: "quiet",
      mine: false,
      added: false,
    });
    expect((await h.get<Invite>(`/friends/links/${code}`, "quiet")).mine).toBe(
      true,
    );
    expect(await h.status("GET", "/friends/links/nothing")).toBe(404);
    expect(await h.add("aoife", "quiet", { code: other.code })).toBe(404);
    expect(await h.add("aoife", "quiet", { code })).toBe(204);
    expect((await h.get<Invite>(`/friends/links/${code}`, "aoife")).added).toBe(
      true,
    );
    expect((await h.mine("quiet")).code).toBe(code);
  });

  it("is off with the riders' activities", async () => {
    const h = harness({ on: false });
    expect(await h.status("GET", "/friends", "aoife")).toBe(404);
    expect(await h.status("GET", "/friends/riders/cian", "aoife")).toBe(404);
  });
});

describe("finding a rider", () => {
  it("finds the active by part of a nickname, and says where they rode", async () => {
    const h = harness();
    await h.ride("cian");
    await h.event("ciara");
    await h.mine("cillian");
    await h.mine("aoife");
    await h.add("aoife", "cian");
    const found = await h.find("aoife", "CÍA");
    expect(found.map((f) => [f.name, f.added, f.spot !== null])).toEqual([
      ["cian", true, true],
      ["ciara", false, false],
    ]);
    expect(await h.find("cian", "cian")).toEqual([]);
    expect(await h.find("aoife", "cill")).toEqual([]);
    expect(await h.find("aoife", " ")).toEqual([]);
  }, 10_000);

  it("finds anybody by their whole email, unless they turned it off", async () => {
    const h = harness();
    await h.mine("quiet");
    const email = "quiet@example.com";
    const [found] = await h.find("aoife", " Quiet@Example.com ");
    expect(found).toEqual({
      handle: "quiet",
      name: "quiet",
      face: found.face,
      spot: null,
      added: false,
    });
    expect(await h.find("aoife", "nobody@example.com")).toEqual([]);
    expect(await h.add("aoife", "quiet", { email: "cian@example.com" })).toBe(
      404,
    );
    expect(await h.add("aoife", "quiet", { email })).toBe(204);

    await h.send("PUT", "/friends/settings", "quiet", { byEmail: false });
    expect((await h.mine("quiet")).byEmail).toBe(false);
    expect(await h.find("cian", email)).toEqual([]);
    expect(await h.add("cian", "quiet", { email })).toBe(404);
  });

  it("stops somebody trying one address after another", async () => {
    const h = harness({ limited: true });
    for (let i = 0; i < 20; i++) await h.find("aoife", `a${i}@example.com`);
    expect(
      await h.status("POST", "/friends/find", "aoife", {
        query: "a20@example.com",
      }),
    ).toBe(429);
    expect(await h.find("aoife", "cian")).toEqual([]);
  });
});

describe("what friends see of each other", () => {
  it("names them to each other on an event, once each has added the other", async () => {
    const h = harness();
    await h.ride("cian");
    await h.ride("aoife");
    const id = await h.event("niamh");
    const past = await h.event("niamh", "Gone", "2026-06-01");
    for (const event of [id, past]) await h.going("cian", event);
    const event = (user?: string) => h.get<MapEvent>(`/events/${id}`, user);
    const card = () => h.get<RiderCard>("/friends/riders/cian", "aoife");

    await h.add("aoife", "cian");
    expect((await event("aoife")).friends).toBeUndefined();
    expect(await card()).toMatchObject({
      added: true,
      addedYou: false,
      points: 86,
      going: [],
    });

    await h.add("cian", "aoife");
    expect((await event("aoife")).friends).toEqual(["cian"]);
    expect((await card()).going.map((e) => e.id)).toEqual([id]);
    const list = await h.get<{ events: MapEvent[] }>(
      "/events?from=2026-06-01&to=2026-06-30",
      "aoife",
    );
    expect(list.events.map((e) => e.friends)).toEqual([["cian"], ["cian"]]);
    for (const reader of [undefined, "niamh", "cian"])
      expect((await event(reader)).friends).toBeUndefined();
  });

  it("puts friends' recent activities first at a spot", async () => {
    const h = harness();
    await h.ride("cian", "2026-06-01");
    await h.ride("cian", "2026-05-20");
    await h.ride("niamh", "2026-06-09");
    await h.add("aoife", "cian");
    const at = async (user?: string) =>
      (
        await h.get<SpotSessions>("/sessions/spots/dollymount", user)
      ).sessions.map((s) => [s.name, s.day, s.friend]);
    expect(await at("aoife")).toEqual([
      ["cian", "2026-06-01", true],
      ["niamh", "2026-06-09", undefined],
      ["cian", "2026-05-20", true],
    ]);
    expect((await at())[0]).toEqual(["niamh", "2026-06-09", undefined]);
  });

  it("marks whoever is online, to anybody signed in and for a few minutes", async () => {
    const h = harness();
    await h.ride("cian");
    await h.add("aoife", "cian");
    await h.send("POST", "/comments/spots/dollymount", "cian", { body: "On" });
    /** Everywhere a reader may be told of it: all of them say the same. */
    const online = async (user: string) => {
      const said = [
        (await h.get<CommentsPage>("/comments/spots/dollymount", user))
          .comments[0].author.online,
        (await h.get<SpotSessions>("/sessions/spots/dollymount", user))
          .sessions[0].online,
        (await h.get<Leaderboards>("/sessions/leaderboards?period=all", user))
          .speed.standings[0].online,
        (await h.get<RiderCard>("/friends/riders/cian", user)).online,
      ];
      expect(new Set(said).size).toBe(1);
      return said[0] === true;
    };
    expect(await online("aoife")).toBe(false);
    expect(await h.status("PUT", "/friends/online")).toBe(401);
    expect(await h.status("PUT", "/friends/online", "cian")).toBe(204);
    for (const reader of ["aoife", "niamh"])
      expect(await online(reader)).toBe(true);
    expect((await h.mine("aoife")).friends[0].online).toBe(true);
    expect((await h.find("niamh", "cian"))[0].online).toBe(true);
    const signedOut = await h.get<CommentsPage>("/comments/spots/dollymount");
    expect(signedOut.comments[0].author.online).toBeUndefined();
    const atSpot = await h.get<SpotSessions>("/sessions/spots/dollymount");
    expect(atSpot.sessions[0].online).toBeUndefined();

    await h.send("PUT", "/friends/settings", "cian", { showOnline: false });
    expect(await online("aoife")).toBe(false);
    expect(await h.mine("cian")).toMatchObject({
      byEmail: true,
      showOnline: false,
    });
    await h.send("PUT", "/friends/settings", "cian", { showOnline: true });
    h.later(4);
    expect(await online("aoife")).toBe(false);
  });

  it("puts friends first in the @ list, who may have done nothing here", async () => {
    const h = harness();
    await h.ride("cian");
    const { code } = await h.mine("quiet");
    const riders = async () =>
      (await h.get<MentionList>("/comments/mentions", "aoife")).items
        .filter((i) => i.kind === "riders")
        .map((i) => [i.name, i.friend]);
    const say = () =>
      h.status("POST", "/comments/spots/dollymount", "aoife", {
        body: "See you there <@riders:quiet>",
      });
    expect(await riders()).toEqual([["cian", undefined]]);
    await h.add("aoife", "quiet", { code });
    expect(await riders()).toEqual([
      ["quiet", true],
      ["cian", undefined],
    ]);
    expect(await say()).toBe(201);
  });
});
