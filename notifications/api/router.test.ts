/** Who is told of what, through the site's own API. */
import { describe, expect, it } from "vitest";
import { memoryCommentsRepo } from "../../comments/api/repo-memory";
import type { Comment } from "../../comments/shared/types";
import { memoryRepo as memoryCommunityRepo } from "../../community/api/repo-memory";
import { memoryEventsRepo } from "../../events/api/repo-memory";
import type { MapEvent } from "../../events/shared/types";
import { createApp } from "../../market/api/src/app";
import { devVerifier } from "../../market/api/src/auth";
import { memoryRepo } from "../../market/api/src/repo-memory";
import type { Storage } from "../../market/api/src/storage";
import { devIdentity } from "../../site/api/identity";
import { memoryUsersRepo } from "../../site/api/repo-memory";
import type { NotificationsList, PushMessage } from "../shared/types";
import type { Notifier } from "./notify";
import { toBase64Url, type Pushed } from "./push";
import { memoryNotificationsRepo } from "./repo-memory";

const target = (n: number) => ({
  endpoint: `https://fcm.googleapis.com/fcm/send/${n}`,
  keys: {
    p256dh: toBase64Url(new Uint8Array(65).fill(4)),
    auth: toBase64Url(new Uint8Array(16)),
  },
});

function harness() {
  const users = memoryUsersRepo();
  const limiter = { take: () => {} };
  const clock = { now: new Date("2027-01-04T12:00:00Z") };
  const pushed: { to: string; message: PushMessage }[] = [];
  const answers = { push: "sent" as Pushed };
  let notifier: Notifier;
  const app = createApp({
    repo: memoryRepo(users),
    community: memoryCommunityRepo(users),
    comments: { repo: memoryCommentsRepo(users), limiter },
    events: { repo: memoryEventsRepo(users), limiter, now: () => clock.now },
    notifications: {
      repo: memoryNotificationsRepo(users),
      push: async (_key, { endpoint }, message) => {
        pushed.push({ to: endpoint, message });
        return answers.push;
      },
      made: (made) => (notifier = made),
    },
    people: { users, identity: devIdentity() },
    storage: { delete: async () => {} } as unknown as Storage,
    verify: devVerifier(),
    storagePrefix: "market",
    corsOrigins: "*",
    authMode: "dev",
  });
  const call = async (
    status: number,
    method: string,
    path: string,
    user?: string,
    body?: unknown,
  ) => {
    const res = await app.request(`/api${path}`, {
      method,
      headers: {
        ...(user ? { Authorization: `Bearer dev:${user}` } : {}),
        "Content-Type": "application/json",
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await res.text();
    expect(res.status, `${method} ${path} ${text}`).toBe(status);
    return text ? JSON.parse(text) : null;
  };
  return {
    clock,
    pushed,
    answers,
    call,
    pass: () => notifier.pass(),
    say: (user: string, body: string, on = "spots/inch"): Promise<Comment> =>
      call(201, "POST", `/comments/${on}`, user, { body }),
    star: (user: string, ...spots: string[]) =>
      call(200, "PUT", "/favourites", user, { spots }),
    addEvent: (user: string, spotId = "inch"): Promise<MapEvent> =>
      call(201, "POST", "/events", user, {
        kind: "session",
        title: "Evening downwinder",
        spotId,
        day: "2027-01-06",
        from: "18:00",
        to: "20:00",
        by: null,
        details: "",
        photoKey: null,
      }),
    told: (user: string): Promise<NotificationsList> =>
      call(200, "GET", "/notifications", user),
  };
}

describe("a reply and a mention", () => {
  it("tell whoever is named, and not who wrote it", async () => {
    const t = harness();
    const first = await t.say("aoife", "Is the car park open?");
    await t.say("cian", `<@authors:${first.id}> it is, since   Friday`);
    const { items, unread } = await t.told("aoife");
    expect(unread).toBe(1);
    expect(items[0]).toMatchObject({
      kind: "reply",
      title: expect.stringMatching(/ replied to you at Inch/),
      // Their own name at its start is left out.
      detail: "it is, since Friday",
      href: "/spot/inch#comments",
      unread: true,
    });
    expect(items[0].who).toBeTruthy();
    expect((await t.told("cian")).items).toEqual([]);
    // Nobody's id is sent out.
    expect(JSON.stringify(items)).not.toContain("dev_");

    await t.say("cian", "<@riders:aoife> see you there");
    expect((await t.told("aoife")).items[0].kind).toBe("mention");
    // Themself.
    await t.say("aoife", `<@authors:${first.id}> never mind`);
    expect((await t.told("aoife")).unread).toBe(2);
  });

  it("go with the comment, and stop when they are turned off", async () => {
    const t = harness();
    const first = await t.say("aoife", "Hello");
    const reply = await t.say("cian", `<@authors:${first.id}> hi`);
    await t.call(204, "DELETE", `/comments/${reply.id}`, "cian");
    expect(await t.told("aoife")).toEqual({ items: [], unread: 0 });
    await t.call(204, "PUT", "/notifications/settings", "aoife", {
      replies: false,
      events: true,
      comments: true,
    });
    await t.say("cian", `<@authors:${first.id}> hi again`);
    expect((await t.told("aoife")).items).toEqual([]);
  });

  it("are read one at a time, or all at once", async () => {
    const t = harness();
    const first = await t.say("aoife", "Hello");
    for (const word of ["one", "two", "three"])
      await t.say("cian", `<@authors:${first.id}> ${word}`);
    const { items } = await t.told("aoife");
    const read = (body: object) =>
      t.call(200, "POST", "/notifications/read", "aoife", body);
    // Somebody else's are not theirs to read.
    await t.call(200, "POST", "/notifications/read", "cian", {
      ids: [items[0].id],
    });
    expect(await read({ ids: [items[0].id] })).toEqual({ unread: 2 });
    expect(await read({})).toEqual({ unread: 0 });
    expect(await t.call(200, "GET", "/notifications/unread", "aoife")).toEqual({
      unread: 0,
    });
  });
});

describe("a favourite spot", () => {
  it("is on the account, where the catalogue has it", async () => {
    const t = harness();
    await t.call(401, "GET", "/favourites");
    expect(await t.star("aoife", "inch", "atlantis", "brandon")).toEqual({
      spots: ["inch", "brandon"],
    });
    expect(await t.call(200, "GET", "/favourites", "aoife")).toEqual({
      spots: ["inch", "brandon"],
    });
  });

  it("tells of an event there, but not who added it", async () => {
    const t = harness();
    await t.star("aoife", "inch");
    await t.star("cian", "inch");
    await t.star("niamh", "brandon");
    const event = await t.addEvent("cian");
    const { items } = await t.told("aoife");
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      kind: "event",
      title: "New event at Inch Beach",
      detail: "Evening downwinder, Wed 6 January, 18:00",
      href: `/event/${event.id}`,
      eventKind: "session",
    });
    expect(items[0].who).toBeUndefined();
    expect((await t.told("cian")).items).toEqual([]);
    expect((await t.told("niamh")).items).toEqual([]);
    await t.call(204, "DELETE", `/events/${event.id}`, "cian");
    expect(await t.told("aoife")).toEqual({ items: [], unread: 0 });
  });

  it("tells of comments there in one line, and never on a phone", async () => {
    const t = harness();
    await t.star("aoife", "inch");
    await t.call(204, "PUT", "/notifications/targets", "aoife", target(1));
    await t.say("cian", "Anyone out?");
    await t.say("niamh", "Me");
    await t.say("bree", "And me");
    await t.say("bree", "In the morning");
    const { items, unread } = await t.told("aoife");
    expect(unread).toBe(1);
    expect(items[0].title).toMatch(/ and 2 others commented at Inch/);
    expect(items[0].detail).toBe("In the morning");
    await t.pass();
    expect(t.pushed).toEqual([]);
  });

  it("says a reply there once", async () => {
    const t = harness();
    await t.star("aoife", "inch");
    const first = await t.say("aoife", "Hello");
    await t.say("cian", `<@authors:${first.id}> hi`);
    expect((await t.told("aoife")).items.map((i) => i.kind)).toEqual(["reply"]);
  });
});

describe("a phone", () => {
  const settle = () => new Promise((done) => setTimeout(done, 20));

  it("is told of a reply at once, and of an event by day", async () => {
    const t = harness();
    await t.star("aoife", "inch");
    await t.call(204, "PUT", "/notifications/targets", "aoife", target(1));
    t.clock.now = new Date("2027-01-04T23:30:00Z");
    const first = await t.say("aoife", "Hello");
    await t.say("cian", `<@authors:${first.id}> hi`);
    await t.addEvent("cian");
    await settle();
    expect(t.pushed.map((p) => p.message.title)).toEqual([
      expect.stringMatching(/replied to you/),
    ]);
    expect(t.pushed[0].message.href).toBe("/spot/inch#comments");
    t.clock.now = new Date("2027-01-05T07:15:00Z");
    await t.pass();
    await t.pass();
    expect(t.pushed.map((p) => p.message.title).slice(1)).toEqual([
      "New event at Inch Beach",
    ]);
  });

  it("marks what is pressed on it as read", async () => {
    const t = harness();
    await t.call(204, "PUT", "/notifications/targets", "aoife", target(1));
    const first = await t.say("aoife", "Hello");
    await t.say("cian", `<@authors:${first.id}> hi`);
    await settle();
    const { id } = t.pushed[0].message;
    const opened = (n: number, status: number) =>
      t.call(status, "POST", "/notifications/opened", undefined, {
        endpoint: target(n).endpoint,
        id,
      });
    await opened(2, 404);
    expect((await t.told("aoife")).unread).toBe(1);
    await opened(1, 204);
    expect((await t.told("aoife")).unread).toBe(0);
  });

  it("is let go of when it is gone, turned off or somebody else's", async () => {
    const t = harness();
    const on = (user: string, n = 1) =>
      t.call(204, "PUT", "/notifications/targets", user, target(n));
    await on("aoife");
    const first = await t.say("aoife", "Hello");
    const reply = async () => {
      await t.say("cian", `<@authors:${first.id}> hi`);
      await settle();
      return t.pushed.splice(0).length;
    };
    t.answers.push = "gone";
    expect(await reply()).toBe(1);
    t.answers.push = "sent";
    expect(await reply()).toBe(0);
    await on("aoife");
    const off = { endpoint: target(1).endpoint };
    await t.call(204, "DELETE", "/notifications/targets", "cian", off);
    expect(await reply()).toBe(1);
    await t.call(204, "DELETE", "/notifications/targets", "aoife", off);
    expect(await reply()).toBe(0);
    for (let n = 1; n <= 12; n++) await on("aoife", n);
    expect(await reply()).toBe(10);
  });

  it("is one of a browser maker's, and has a key to be told with", async () => {
    const t = harness();
    await t.call(400, "PUT", "/notifications/targets", "aoife", {
      ...target(1),
      endpoint: "https://example.com/x",
    });
    await t.call(400, "PUT", "/notifications/targets", "aoife", {
      ...target(1),
      keys: { p256dh: "short", auth: "short" },
    });
    const { pushKey } = await t.call(
      200,
      "GET",
      "/notifications/settings",
      "aoife",
    );
    expect(pushKey).toMatch(/^B[\w-]{86}$/);
  });
});
