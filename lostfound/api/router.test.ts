import { describe, expect, it } from "vitest";
import { createLimiter } from "../../community/api/limits";
import { memoryRepo as memoryCommunityRepo } from "../../community/api/repo-memory";
import { createApp } from "../../market/api/src/app";
import { devVerifier } from "../../market/api/src/auth";
import { memoryRepo } from "../../market/api/src/repo-memory";
import type { Storage } from "../../market/api/src/storage";
import { devIdentity } from "../../site/api/identity";
import { memoryUsersRepo } from "../../site/api/repo-memory";
import type { Mine, Report, ReportInput, ReportsPage } from "../shared/types";
import { memoryLostFoundRepo } from "./repo-memory";
import { LOST_FOUND_RATES, type LostFoundDeps } from "./router";

const NOW = new Date("2026-06-10T12:00:00Z");
const PHOTO = "lost-found/dev_aoife/0123456789abcdef.jpg";

const FOUND: ReportInput = {
  kind: "found",
  item: "wing",
  spotId: "dollymount",
  from: "2026-06-07",
  to: "2026-06-07",
  hidden: true,
  details: "Red, 5 m, a patch by the strut",
  photoKey: PHOTO,
};
const LOST: ReportInput = {
  ...FOUND,
  kind: "lost",
  from: "2026-06-06",
  hidden: false,
  details: "My red wing",
  photoKey: null,
};

function harness(limiter: LostFoundDeps["limiter"] = { take: () => {} }) {
  const users = memoryUsersRepo();
  const deleted: string[] = [];
  let at = NOW;
  const app = createApp({
    repo: memoryRepo(users),
    community: memoryCommunityRepo(users),
    lostFound: {
      repo: memoryLostFoundRepo(users, () => at),
      limiter,
      now: () => at,
    },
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
    // The list is the mount point itself, which has no slash after it.
    app.request(`/api/lost-found${path.replace(/^\/(?=$|\?)/, "")}`, {
      method,
      headers: {
        ...(user ? { Authorization: `Bearer dev:${user}` } : {}),
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  const read = async <T>(path: string, user?: string) => {
    const res = await call("GET", path, user);
    expect(res.status, path).toBe(200);
    return (await res.json()) as T;
  };
  return {
    users,
    deleted,
    call,
    wait: (days: number) => {
      at = new Date(at.getTime() + days * 86400000);
    },
    list: (user?: string, query = "") =>
      read<ReportsPage>(`/${query}`, user).then((page) => page.reports),
    mine: (user: string) => read<Mine>("/mine", user),
    one: (id: string, user?: string) => read<Report>(`/${id}`, user),
    async report(user: string, input: ReportInput) {
      const res = await call("POST", "/", user, input);
      expect(res.status).toBe(201);
      return (await res.json()) as Report;
    },
    async answer(user: string, id: string, message = "It has a patch") {
      const res = await call("POST", `/${id}/answers`, user, {
        message,
        email: `${user}@example.com`,
      });
      expect(res.status).toBe(201);
      return ((await res.json()) as { id: string }).id;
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

describe("what is kept back", () => {
  it("is in nothing the public is sent: the list, the map or the report", async () => {
    const t = harness();
    const made = await t.report("aoife", FOUND);
    expect(made).toMatchObject({ mine: true, details: FOUND.details });
    for (const path of ["/", "/map", `/${made.id}`])
      for (const user of [undefined, "cian"]) {
        const text = await (await t.call("GET", path, user)).text();
        expect(text).toContain(made.id);
        expect(text).not.toMatch(/patch|photos\.example|aoife/);
      }
  });

  it("is there for all to read when its author doesn't mind, still unnamed", async () => {
    const t = harness();
    await t.report("aoife", { ...FOUND, hidden: false });
    const [seen] = await t.list();
    expect(seen).toMatchObject({
      details: FOUND.details,
      photoUrl: `https://photos.example/${PHOTO}`,
      spotName: "Dollymount",
    });
    expect(JSON.stringify({ ...seen, photoUrl: null })).not.toContain("aoife");
  });
});

describe("reporting", () => {
  it("takes a sign-in, a real spot, a day that has been and some words", async () => {
    const t = harness();
    expect((await t.call("POST", "/", undefined, LOST)).status).toBe(401);
    for (const wrong of [
      { spotId: "atlantis" },
      { details: "  " },
      { item: "yacht" },
      { to: "2026-06-11" },
      { from: "2026-06-08" },
      { from: "2025-01-01" },
      { from: "2026-02-31" },
      // Somebody else's photo, and one of the marketplace's.
      { photoKey: "lost-found/dev_cian/0123456789abcdef.jpg" },
      { photoKey: "market/dev_aoife/0123456789abcdef.jpg" },
    ])
      expect(
        (await t.call("POST", "/", "aoife", { ...LOST, ...wrong })).status,
        JSON.stringify(wrong),
      ).toBe(400);
    expect(await t.list()).toEqual([]);
  });

  it("takes a British spot", async () => {
    const t = harness();
    const sent = await t.report("niamh", { ...LOST, spotId: "gb-bantham" });
    expect(sent.spotId).toBe("gb-bantham");
  });

  it("is limited in pace, and refused to a suspended member", async () => {
    const strict = harness(createLimiter(undefined, LOST_FOUND_RATES));
    for (let i = 0; i < 10; i++) await strict.report("aoife", LOST);
    expect((await strict.call("POST", "/", "aoife", LOST)).status).toBe(429);
    await strict.users.setSuspendedUntil(
      "dev_aoife",
      new Date(Date.now() + 86400000),
    );
    expect((await strict.call("POST", "/", "aoife", LOST)).status).toBe(403);
  });

  it("lasts six months, and its photo goes with it", async () => {
    const t = harness();
    await t.report("aoife", FOUND);
    t.wait(181);
    await t.report("cian", { ...LOST, from: "2026-12-01", to: "2026-12-01" });
    expect(await t.list()).toHaveLength(1);
    expect(t.deleted).toEqual([PHOTO]);
  });

  it("gives the map every open one, or those since a day", async () => {
    const t = harness();
    await t.report("aoife", FOUND);
    const map = async (query = "") =>
      ((await (await t.call("GET", `/map${query}`)).json()) as ReportsPage)
        .reports;
    expect(await map()).toHaveLength(1);
    expect(await map("?since=2026-06-07")).toHaveLength(1);
    expect(await map("?since=2026-06-08")).toEqual([]);
    expect((await t.call("GET", "/map?since=soon")).status).toBe(400);
  });
});

describe("matching", () => {
  it("shows each side the other's, without what was kept back", async () => {
    const t = harness();
    const found = await t.report("aoife", FOUND);
    const lost = await t.report("cian", LOST);
    await t.report("niamh", { ...LOST, spotId: "brandon" });
    const [cians] = (await t.mine("cian")).reports;
    expect(cians.matches).toMatchObject([
      { id: found.id, details: null, photoUrl: null },
    ]);
    const [aoifes] = (await t.mine("aoife")).reports;
    expect(aoifes.matches.map((m) => m.id)).toEqual([lost.id]);
  });

  it("is never with a thing of your own", async () => {
    const t = harness();
    await t.report("aoife", FOUND);
    await t.report("aoife", LOST);
    for (const { matches } of (await t.mine("aoife")).reports)
      expect(matches).toEqual([]);
  });
});

describe("answering", () => {
  it("shares the addresses on a yes, and with nobody else", async () => {
    const t = harness();
    const found = await t.report("aoife", FOUND);
    const cian = await t.answer("cian", found.id);
    const niamh = await t.answer("niamh", found.id, "Is it blue?");

    // Before the yes the finder reads what was written, and no address.
    const before = (await t.mine("aoife")).reports[0].answers;
    expect(before.map((a) => a.message)).toEqual([
      "It has a patch",
      "Is it blue?",
    ]);
    expect(before.every((a) => a.email === null)).toBe(true);

    const yes = (user: string | undefined, id: string) =>
      t.call("POST", `/answers/${id}/yes`, user, {
        email: "finder@example.com",
      });
    expect((await yes(undefined, cian)).status).toBe(401);
    expect((await yes("cian", cian)).status).toBe(404);
    expect(
      (await t.call("POST", `/answers/${cian}/yes`, "aoife", { email: "x" }))
        .status,
    ).toBe(400);
    expect((await yes("aoife", cian)).status).toBe(204);
    expect((await yes("aoife", niamh)).status).toBe(409);

    expect((await t.mine("cian")).answers[0]).toMatchObject({
      report: { details: FOUND.details },
      answer: { state: "yes", email: "finder@example.com" },
    });
    expect((await t.mine("niamh")).answers[0]).toMatchObject({
      report: { details: null },
      answer: { state: "no", email: null },
    });
    expect((await t.mine("aoife")).reports[0].answers).toMatchObject([
      { state: "yes", email: "cian@example.com" },
      { state: "no", email: null },
    ]);

    // Off the list, and gone to anyone who had no part in it.
    expect(await t.list()).toEqual([]);
    expect((await t.call("GET", `/${found.id}`)).status).toBe(404);
    expect((await t.one(found.id, "cian")).details).toBe(FOUND.details);
  });

  it("is once a person, and not to yourself", async () => {
    const t = harness();
    const found = await t.report("aoife", FOUND);
    const post = (user: string) =>
      t.call("POST", `/${found.id}/answers`, user, {
        message: "Mine",
        email: "a@example.com",
      });
    expect((await post("aoife")).status).toBe(400);
    expect((await post("cian")).status).toBe(201);
    expect((await post("cian")).status).toBe(409);
    expect((await t.list("cian"))[0].answered).toBe(true);
    expect((await t.list("niamh"))[0].answered).toBe(false);
  });

  it("can be turned down, once", async () => {
    const t = harness();
    const found = await t.report("aoife", FOUND);
    const id = await t.answer("cian", found.id);
    const no = (user: string) => t.call("POST", `/answers/${id}/no`, user);
    expect((await no("niamh")).status).toBe(404);
    expect((await no("aoife")).status).toBe(204);
    expect((await no("aoife")).status).toBe(409);
    expect(await t.list()).toHaveLength(1);
  });
});

describe("taking down and flagging", () => {
  it("lets the author and the team take one down, photo and answers too", async () => {
    const t = harness();
    await t.staff("sorcha");
    const one = await t.report("aoife", FOUND);
    await t.answer("cian", one.id);
    expect((await t.call("DELETE", `/${one.id}`, "cian")).status).toBe(403);
    expect((await t.call("DELETE", `/${one.id}`, "aoife")).status).toBe(204);
    expect(t.deleted).toEqual([PHOTO]);
    expect((await t.mine("cian")).answers).toEqual([]);
    const two = await t.report("aoife", LOST);
    expect((await t.call("DELETE", `/${two.id}`, "sorcha")).status).toBe(204);
  });

  it("tells the team alone what was flagged, and shows them what was kept back", async () => {
    const t = harness();
    await t.staff("sorcha");
    const made = await t.report("aoife", FOUND);
    const flag = (user: string) => t.call("POST", `/${made.id}/flag`, user);
    expect((await flag("aoife")).status).toBe(400);
    expect((await flag("cian")).status).toBe(204);
    expect((await t.list("cian"))[0].flags).toBeUndefined();
    expect((await t.list("sorcha"))[0]).toMatchObject({
      flags: 1,
      details: FOUND.details,
    });
    const clear = (user: string) => t.call("DELETE", `/${made.id}/flags`, user);
    expect((await clear("cian")).status).toBe(403);
    expect((await clear("sorcha")).status).toBe(204);
    expect((await t.list("sorcha"))[0].flags).toBe(0);
  });
});
