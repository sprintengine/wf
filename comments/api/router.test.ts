import { describe, expect, it } from "vitest";
import { createApp } from "../../market/api/src/app";
import { devVerifier } from "../../market/api/src/auth";
import { memoryRepo } from "../../market/api/src/repo-memory";
import type { Storage } from "../../market/api/src/storage";
import { memoryRepo as memoryCommunityRepo } from "../../community/api/repo-memory";
import { createLimiter, type Limiter } from "../../community/api/limits";
import { devIdentity } from "../../site/api/identity";
import { memoryUsersRepo } from "../../site/api/repo-memory";
import {
  COMMENT_MAX,
  COMMENTS_PAGE,
  type CommentsPage,
  type Comment,
} from "../shared/types";
import { memoryCommentsRepo } from "./repo-memory";
import { COMMENT_RATES } from "./router";

const PATIENT: Limiter = { take: () => {} };

function harness(limiter = PATIENT) {
  const users = memoryUsersRepo();
  const app = createApp({
    repo: memoryRepo(users),
    community: memoryCommunityRepo(users),
    comments: { repo: memoryCommentsRepo(users), limiter },
    people: { users, identity: devIdentity() },
    storage: {} as Storage,
    verify: devVerifier(),
    storagePrefix: "market",
    corsOrigins: "*",
    authMode: "dev",
  });
  const call = (method: string, path: string, user?: string, body?: unknown) =>
    app.request(`/api/comments${path}`, {
      method,
      headers: {
        ...(user ? { Authorization: `Bearer dev:${user}` } : {}),
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  return {
    users,
    call,
    read: async (path: string, user?: string) =>
      (await (await call("GET", path, user)).json()) as CommentsPage,
    say: async (user: string, body: string, spot = "brandon") => {
      const res = await call("POST", `/spots/${spot}`, user, { body });
      expect(res.status).toBe(201);
      return (await res.json()) as Comment;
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

describe("reading a spot's comments", () => {
  it("is open to everyone, and names nobody's id or reports", async () => {
    const t = harness();
    const made = await t.say("aoife", "  Park at the far end.  ");
    expect(made).toMatchObject({ body: "Park at the far end.", mine: true });
    const page = await t.read("/spots/brandon");
    expect(page).toEqual({
      comments: [{ ...made, mine: false }],
      count: 1,
      more: false,
    });
    expect(JSON.stringify(page)).not.toContain("dev_aoife");
    expect((await t.read("/spots/brandon", "aoife")).comments[0].mine).toBe(
      true,
    );
    expect((await t.read("/spots/dollymount")).comments).toEqual([]);
  });

  it("comes a page at a time", async () => {
    const t = harness();
    for (let i = 0; i <= COMMENTS_PAGE; i++) await t.say("aoife", `no. ${i}`);
    const first = await t.read("/spots/brandon");
    expect(first.comments).toHaveLength(COMMENTS_PAGE);
    expect(first).toMatchObject({ count: COMMENTS_PAGE + 1, more: true });
    const rest = await t.read(
      `/spots/brandon?before=${first.comments.at(-1)!.id}`,
    );
    expect(rest.comments.map((c) => c.body)).toEqual(["no. 0"]);
    expect(rest.more).toBe(false);
    expect((await t.call("GET", "/spots/brandon?before=x")).status).toBe(400);
  });

  it("knows only the catalogue's spots", async () => {
    const t = harness();
    expect((await t.call("GET", "/spots/atlantis")).status).toBe(404);
    expect(
      (await t.call("POST", "/spots/atlantis", "aoife", { body: "Hi" })).status,
    ).toBe(404);
  });
});

describe("leaving a comment", () => {
  it("takes a sign-in and some words", async () => {
    const t = harness();
    const post = (user: string | undefined, body: unknown) =>
      t.call("POST", "/spots/brandon", user, body);
    expect((await post(undefined, { body: "Hi" })).status).toBe(401);
    expect((await post("aoife", { body: "   " })).status).toBe(400);
    expect((await post("aoife", {})).status).toBe(400);
    expect(
      (await post("aoife", { body: "a".repeat(COMMENT_MAX + 1) })).status,
    ).toBe(400);
    expect((await t.read("/spots/brandon")).count).toBe(0);
  });

  it("is limited in pace, and refused to a suspended member", async () => {
    const t = harness();
    // The real pace: two at once is one too many.
    const strict = harness(createLimiter(undefined, COMMENT_RATES));
    await strict.say("aoife", "one");
    const second = await strict.call("POST", "/spots/brandon", "aoife", {
      body: "two",
    });
    expect(second.status).toBe(429);
    expect(second.headers.get("Retry-After")).toBeTruthy();

    await t.say("cian", "one");
    await t.users.setSuspendedUntil(
      "dev_cian",
      new Date(Date.now() + 86400000),
    );
    const refused = await t.call("POST", "/spots/brandon", "cian", {
      body: "two",
    });
    expect(refused.status).toBe(403);
    expect((await t.read("/spots/brandon")).count).toBe(1);
  });
});

describe("deleting and reporting", () => {
  it("lets the author and the team delete, and nobody else", async () => {
    const t = harness();
    await t.staff("sorcha");
    const one = await t.say("aoife", "one");
    const two = await t.say("aoife", "two");
    expect((await t.call("DELETE", `/${one.id}`)).status).toBe(401);
    expect((await t.call("DELETE", `/${one.id}`, "cian")).status).toBe(403);
    expect((await t.call("DELETE", `/${one.id}`, "aoife")).status).toBe(204);
    expect((await t.call("DELETE", `/${one.id}`, "aoife")).status).toBe(404);
    expect((await t.call("DELETE", `/${two.id}`, "sorcha")).status).toBe(204);
    expect((await t.read("/spots/brandon")).count).toBe(0);
  });

  it("tells the team what was reported and where, and nobody else", async () => {
    const t = harness();
    await t.staff("sorcha");
    const made = await t.say("aoife", "one");
    expect((await t.call("POST", `/${made.id}/report`)).status).toBe(401);
    expect((await t.call("POST", `/${made.id}/report`, "aoife")).status).toBe(
      400,
    );
    expect((await t.call("POST", `/${made.id}/report`, "cian")).status).toBe(
      204,
    );
    for (const reader of [undefined, "aoife", "cian"]) {
      const page = await t.read("/spots/brandon", reader);
      expect(page.reported).toBeUndefined();
      expect(page.comments[0].reports).toBeUndefined();
    }
    const team = await t.read("/spots/dollymount", "sorcha");
    expect(team.reported).toEqual([
      { name: "Brandon Bay", href: "/spot/brandon#comments", count: 1 },
    ]);
    expect((await t.read("/spots/brandon", "sorcha")).comments[0].reports).toBe(
      1,
    );
    expect((await t.call("DELETE", `/${made.id}/reports`, "cian")).status).toBe(
      403,
    );
    expect(
      (await t.call("DELETE", `/${made.id}/reports`, "sorcha")).status,
    ).toBe(204);
    expect((await t.read("/spots/brandon", "sorcha")).reported).toEqual([]);
  });
});
