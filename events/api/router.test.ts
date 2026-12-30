import { describe, expect, it } from "vitest";
import { createLimiter } from "../../community/api/limits";
import { memoryRepo as memoryCommunityRepo } from "../../community/api/repo-memory";
import { createApp } from "../../market/api/src/app";
import { devVerifier } from "../../market/api/src/auth";
import { memoryRepo } from "../../market/api/src/repo-memory";
import type { Storage } from "../../market/api/src/storage";
import { devIdentity } from "../../site/api/identity";
import { memoryUsersRepo } from "../../site/api/repo-memory";
import type { EventInput, EventsList, MapEvent } from "../shared/types";
import { memoryEventsRepo } from "./repo-memory";
import { EVENTS_RATES, type EventsDeps } from "./router";

/** Eleven in the morning in Ireland. */
const NOW = new Date("2026-06-10T10:00:00Z");
const PHOTO = "events/dev_aoife/0123456789abcdef.jpg";

const CLEAN: EventInput = {
  kind: "cleanup",
  title: "Beach clean",
  spotId: "dollymount",
  day: "2026-06-13",
  from: "10:00",
  to: "12:00",
  by: "A club",
  details: "Bags and gloves are there",
  photoKey: PHOTO,
};

function harness(
  limiter: EventsDeps["limiter"] = { take: () => {} },
  features: { events?: boolean } = {},
) {
  const users = memoryUsersRepo();
  const deleted: string[] = [];
  let at = NOW;
  const app = createApp({
    repo: memoryRepo(users),
    community: memoryCommunityRepo(users),
    events: { repo: memoryEventsRepo(users), limiter, now: () => at },
    features,
    people: { users, identity: devIdentity() },
    storage: {
      publicUrl: (key: string) => `https://photos.example/${key}`,
      delete: async (key: string) => void deleted.push(key),
    } as unknown as Storage,
    verify: devVerifier(),
    storagePrefix: "market",
    corsOrigins: "*",
    authMode: "dev",
  });
  const call = (method: string, path: string, user?: string, body?: unknown) =>
    app.request(`/api/events${path}`, {
      method,
      headers: {
        ...(user ? { Authorization: `Bearer dev:${user}` } : {}),
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  const list = async (
    user?: string,
    from = "2026-06-01",
    to = "2026-06-30",
  ) => {
    const res = await call("GET", `?from=${from}&to=${to}`, user);
    expect(res.status).toBe(200);
    return ((await res.json()) as EventsList).events;
  };
  return {
    deleted,
    call,
    list,
    status: async (...args: Parameters<typeof call>) =>
      (await call(...args)).status,
    wait: (days: number) => {
      at = new Date(at.getTime() + days * 86400000);
    },
    async add(input: Partial<EventInput> = {}, user = "aoife") {
      const res = await call("POST", "", user, { ...CLEAN, ...input });
      expect(res.status).toBe(201);
      return (await res.json()) as MapEvent;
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

describe("the list", () => {
  it("is anyone's to read, and names nobody", async () => {
    const h = harness();
    await h.add();
    const [event] = await h.list();
    expect(event).toMatchObject({
      title: "Beach clean",
      spotName: "Dollymount",
      by: "A club",
      photoUrl: `https://photos.example/${PHOTO}`,
      going: 0,
      iAmGoing: false,
      mine: false,
    });
    for (const kept of ["authorId", "photoKey", "flags"])
      expect(event).not.toHaveProperty(kept);
    expect((await h.list("aoife"))[0].mine).toBe(true);
  });

  it("is of the days asked for, and asks for days", async () => {
    const h = harness();
    await h.add();
    expect(await h.list(undefined, "2026-06-14", "2026-06-20")).toEqual([]);
    expect(await h.status("GET", "")).toBe(400);
    expect(await h.status("GET", "?from=2026-06-31&to=soon")).toBe(400);
  });

  it("answers one by itself, as its own link asks, past its day and named no more", async () => {
    const h = harness();
    const { id } = await h.add();
    h.wait(10);
    const res = await h.call("GET", `/${id}`);
    expect(res.status).toBe(200);
    const event = (await res.json()) as MapEvent;
    expect(event).toMatchObject({ id, title: "Beach clean", mine: false });
    for (const kept of ["authorId", "photoKey", "flags"])
      expect(event).not.toHaveProperty(kept);
    expect(await h.status("GET", "/0123456789abcdef")).toBe(404);
    expect(await h.status("GET", "/nothing")).toBe(404);
  });

  it("is not there while events are switched off", async () => {
    const h = harness(undefined, { events: false });
    expect(await h.status("GET", "?from=2026-06-01&to=2026-06-02")).toBe(404);
  });
});

describe("adding one", () => {
  it("takes a sign-in, a name, a spot, a kind and times that make sense", async () => {
    const h = harness();
    expect(await h.status("POST", "", undefined, CLEAN)).toBe(401);
    for (const wrong of [
      { title: "  " },
      { title: "x".repeat(61) },
      { spotId: "atlantis" },
      { kind: "party" },
      { day: "2026-02-30" },
      { from: "25:00" },
      { from: "12:00" },
      { from: "13:00" },
      { photoKey: "events/dev_cian/0123456789abcdef.jpg" },
      { photoKey: "lost-found/dev_aoife/0123456789abcdef.jpg" },
    ])
      expect(
        await h.status("POST", "", "aoife", { ...CLEAN, ...wrong }),
        JSON.stringify(wrong),
      ).toBe(400);
    expect(await h.list()).toEqual([]);
    expect(await h.add({ by: "  ", details: "" })).toMatchObject({
      by: null,
      details: "",
      mine: true,
    });
  });

  it("takes one that is on now, by the Irish clock, and none that is over", async () => {
    const h = harness();
    const today = { day: "2026-06-10", from: "09:00" };
    expect(
      await h.status("POST", "", "aoife", { ...CLEAN, ...today, to: "11:00" }),
    ).toBe(400);
    await h.add({ ...today, to: "11:01" });
    expect(
      await h.status("POST", "", "aoife", { ...CLEAN, day: "2027-06-10" }),
    ).toBe(400);
  });

  it("deletes the ones a month past, and their pictures", async () => {
    const h = harness();
    await h.add();
    h.wait(34);
    await h.add({ day: "2026-07-20", photoKey: null });
    expect(await h.list(undefined, "2026-01-01", "2026-12-31")).toHaveLength(1);
    expect(h.deleted).toEqual([PHOTO]);
  });

  it("is ten a day", async () => {
    const h = harness(createLimiter(() => NOW, EVENTS_RATES));
    for (let i = 0; i < 10; i++) await h.add();
    expect(await h.status("POST", "", "aoife", CLEAN)).toBe(429);
  });
});

describe("going", () => {
  it("is one place a person, and can be given up", async () => {
    const h = harness();
    const { id } = await h.add();
    expect(await h.status("PUT", `/${id}/going`)).toBe(401);
    for (const name of ["cian", "cian", "niamh"])
      expect(await h.status("PUT", `/${id}/going`, name)).toBe(204);
    expect((await h.list("cian"))[0]).toMatchObject({
      going: 2,
      iAmGoing: true,
    });
    expect(await h.status("DELETE", `/${id}/going`, "cian")).toBe(204);
    expect((await h.list("cian"))[0]).toMatchObject({
      going: 1,
      iAmGoing: false,
    });
    expect(await h.status("PUT", "/0000000000000000/going", "cian")).toBe(404);
  });
});

describe("photos", () => {
  const key = (user: string, n: number) =>
    `events/dev_${user}/${String(n).padStart(16, "0")}.jpg`;
  const keys = (user: string, count: number, from = 0) =>
    Array.from({ length: count }, (_, i) => key(user, from + i));

  it("are its author's and those going's to add, in order, naming nobody", async () => {
    const h = harness();
    const { id } = await h.add();
    const add = (user: string | undefined, photoKeys: unknown) =>
      h.call("POST", `/${id}/photos`, user, { photoKeys });
    expect((await add(undefined, keys("cian", 1))).status).toBe(401);
    expect((await add("cian", keys("cian", 1))).status).toBe(403);
    await h.call("PUT", `/${id}/going`, "cian");
    const res = await add("cian", keys("cian", 2));
    expect(res.status).toBe(201);
    expect(((await res.json()) as MapEvent).photos).toMatchObject([
      { url: `https://photos.example/${key("cian", 0)}`, mine: true },
      { url: `https://photos.example/${key("cian", 1)}`, mine: true },
    ]);
    h.wait(1);
    expect((await add("aoife", keys("aoife", 1))).status).toBe(201);
    const [event] = await h.list("aoife");
    expect(event.photos.map((p) => p.mine)).toEqual([false, false, true]);
    expect(Object.keys(event.photos[0]).sort()).toEqual(["id", "mine", "url"]);
  });

  it("are the person's own uploads, once each, ten a person", async () => {
    const h = harness();
    const { id } = await h.add();
    await h.call("PUT", `/${id}/going`, "cian");
    const add = (photoKeys: unknown) =>
      h.status("POST", `/${id}/photos`, "cian", { photoKeys });
    for (const wrong of [
      [],
      "one",
      keys("aoife", 1),
      [key("cian", 1), key("cian", 1)],
      ["market/dev_cian/0123456789abcdef.jpg"],
      keys("cian", 11),
    ])
      expect(await add(wrong), JSON.stringify(wrong)).toBe(400);
    expect(await add(keys("cian", 9))).toBe(201);
    expect(await add(keys("cian", 1))).toBe(400);
    expect(await add(keys("cian", 2, 20))).toBe(400);
    expect(await add(keys("cian", 1, 20))).toBe(201);
    expect((await h.list())[0].photos).toHaveLength(10);
  });

  it("are removed by whoever added one, its organiser or the team", async () => {
    const h = harness();
    await h.staff("saoirse");
    const { id } = await h.add();
    await h.call("PUT", `/${id}/going`, "cian");
    await h.call("POST", `/${id}/photos`, "cian", {
      photoKeys: keys("cian", 3),
    });
    // No longer going: what they added stays, and stays theirs.
    await h.call("DELETE", `/${id}/going`, "cian");
    const [{ photos }] = await h.list();
    const remove = (n: number, user?: string) =>
      h.status("DELETE", `/${id}/photos/${photos[n].id}`, user);
    expect(await remove(0)).toBe(401);
    expect(await remove(0, "niamh")).toBe(403);
    expect(await remove(0, "cian")).toBe(204);
    expect(await remove(0, "cian")).toBe(404);
    expect(await remove(1, "aoife")).toBe(204);
    expect(await remove(2, "saoirse")).toBe(204);
    expect(h.deleted).toEqual(keys("cian", 3));
    expect((await h.list())[0].photos).toEqual([]);
  });

  it("go when the event does", async () => {
    const h = harness();
    const { id } = await h.add();
    await h.call("POST", `/${id}/photos`, "aoife", {
      photoKeys: keys("aoife", 2),
    });
    expect(await h.status("DELETE", `/${id}`, "aoife")).toBe(204);
    expect(h.deleted).toEqual([PHOTO, ...keys("aoife", 2)]);
  });
});

describe("taking one down", () => {
  it("is for its author and the site's team, and takes the picture", async () => {
    const h = harness();
    await h.staff("saoirse");
    const { id } = await h.add();
    expect(await h.status("DELETE", `/${id}`, "cian")).toBe(403);
    expect(await h.status("DELETE", `/${id}`, "aoife")).toBe(204);
    expect(h.deleted).toEqual([PHOTO]);
    expect(await h.status("DELETE", `/${id}`, "aoife")).toBe(404);
    const other = await h.add();
    expect(await h.status("DELETE", `/${other.id}`, "saoirse")).toBe(204);
  });

  it("starts with a flag, which only the team sees and clears", async () => {
    const h = harness();
    await h.staff("saoirse");
    const { id } = await h.add();
    expect(await h.status("POST", `/${id}/flag`, "aoife")).toBe(400);
    expect(await h.status("POST", `/${id}/flag`, "cian")).toBe(204);
    expect((await h.list("saoirse"))[0].flags).toBe(1);
    expect((await h.list("cian"))[0]).not.toHaveProperty("flags");
    expect(await h.status("DELETE", `/${id}/flags`, "cian")).toBe(403);
    expect(await h.status("DELETE", `/${id}/flags`, "saoirse")).toBe(204);
    expect((await h.list("saoirse"))[0].flags).toBe(0);
  });
});
