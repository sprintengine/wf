/**
 * One contract, two stores: the memory repo, and SQLite with the site's own
 * schema, a fresh database for every test.
 */
import { beforeEach, describe, expect, it } from "vitest";
import { freshDb } from "../../market/api/src/db-node";
import { newId } from "../../market/api/src/ids";
import type { UsersRepo } from "../../site/api/repo";
import { memoryUsersRepo } from "../../site/api/repo-memory";
import { sqliteUsersRepo } from "../../site/api/repo-sqlite";
import type { CommentsOn } from "../shared/types";
import type { CommentsRepo } from "./repo";
import { memoryCommentsRepo } from "./repo-memory";
import { sqliteEventsRepo } from "../../events/api/repo-sqlite";
import { sqliteCommentsRepo } from "./repo-sqlite";

interface Store {
  repo: CommentsRepo;
  users: UsersRepo;
  /** The words in the store, a removed comment's too. */
  stored(id: string): Promise<string | null>;
}

const at = (id: string): CommentsOn => ({ kind: "spots", id });

/** A second on at each reading. */
function makeClock() {
  let t = Date.parse("2026-01-01T00:00:00Z");
  return () => new Date((t += 1000));
}

function contract(name: string, fresh: () => Promise<Store>) {
  describe(name, () => {
    let repo: CommentsRepo;
    let users: UsersRepo;
    let stored: Store["stored"];
    const say = (spot: string, body: string, authorId = "dev_aoife") =>
      repo.add({ id: newId(), on: at(spot), authorId, body });

    beforeEach(async () => {
      const store = await fresh();
      repo = store.repo;
      users = store.users;
      stored = store.stored;
      for (const handle of ["aoife", "cian"])
        await store.users.insertUser({
          id: `dev_${handle}`,
          handle,
          displayName: handle,
          avatarUrl: null,
        });
    });

    it("knows who has a comment up, the latest to write first", async () => {
      expect(await repo.writers(9)).toEqual([]);
      await say("brandon", "one");
      const two = await say("brandon", "two", "dev_cian");
      await say("dollymount", "three", "dev_cian");
      const handles = async (limit = 9) =>
        (await repo.writers(limit)).map((r) => r.handle);
      expect(await handles()).toEqual(["cian", "aoife"]);
      expect(await handles(1)).toEqual(["cian"]);
      await users.forgetUser("dev_cian");
      expect(await handles()).toEqual(["aoife"]);
      expect(await repo.get(two.id)).not.toBeNull();
      for (const c of await repo.list(at("brandon"), {
        before: null,
        limit: 9,
      }))
        await repo.remove(c.id, "dev_aoife");
      expect(await handles()).toEqual([]);
    });

    it("lists a spot's own comments, newest first, a page at a time", async () => {
      const one = await say("brandon", "one");
      const two = await say("brandon", "two", "dev_cian");
      const three = await say("brandon", "three");
      await say("dollymount", "elsewhere");
      expect(two).toMatchObject({
        on: at("brandon"),
        authorId: "dev_cian",
        authorName: "cian",
        authorStaff: false,
        body: "two",
        reports: 0,
      });
      const first = await repo.list(at("brandon"), { before: null, limit: 2 });
      expect(first).toEqual([three, two]);
      expect(
        await repo.list(at("brandon"), { before: two.id, limit: 2 }),
      ).toEqual([one]);
      expect(await repo.count(at("brandon"))).toBe(3);
    });

    it("drops a removed comment from everything, and still pages past it", async () => {
      const one = await say("brandon", "one");
      const two = await say("brandon", "two");
      await repo.report(two.id, "dev_cian");
      await repo.remove(two.id, "dev_aoife");
      expect(await repo.get(two.id)).toBeNull();
      expect(await repo.count(at("brandon"))).toBe(1);
      expect(await repo.reported()).toEqual([]);
      expect(
        await repo.list(at("brandon"), { before: two.id, limit: 9 }),
      ).toEqual([one]);
    });

    it("counts a person's report once, and forgets them when it is kept", async () => {
      const one = await say("brandon", "one");
      const two = await say("brandon", "two");
      const far = await say("dollymount", "three");
      await repo.report(one.id, "dev_cian");
      await repo.report(one.id, "dev_cian");
      await repo.report(one.id, "dev_aoife");
      await repo.report(two.id, "dev_cian");
      await repo.report(far.id, "dev_cian");
      expect((await repo.get(one.id))!.reports).toBe(2);
      expect(await repo.reported()).toEqual([
        { on: at("brandon"), count: 2 },
        { on: at("dollymount"), count: 1 },
      ]);
      await repo.clearReports(one.id);
      expect((await repo.get(one.id))!.reports).toBe(0);
      expect((await repo.reported())[0]).toEqual({
        on: at("brandon"),
        count: 1,
      });
    });

    it("empties a leaver's removed comments, and nothing else", async () => {
      const up = await say("brandon", "still up");
      const gone = await say("brandon", "taken down");
      const theirs = await say("brandon", "someone else's", "dev_cian");
      await repo.remove(gone.id, "dev_aoife");
      await repo.remove(theirs.id, "dev_cian");
      expect(await stored(gone.id)).toBe("taken down");
      await repo.forgetMember("dev_aoife");
      expect(await stored(gone.id)).toBe("");
      expect(await stored(theirs.id)).toBe("someone else's");
      expect(
        await repo.list(at("brandon"), { before: null, limit: 9 }),
      ).toEqual([up]);
    });

    it("takes no comment from nobody", async () => {
      await expect(say("brandon", "one", "dev_ghost")).rejects.toThrow();
    });
  });
}

contract("memory repo", async () => {
  const users = memoryUsersRepo();
  const repo = memoryCommentsRepo(users, makeClock());
  return { users, repo, stored: async (id) => repo.peek(id) };
});

contract("SQLite", async () => {
  const sql = await freshDb();
  return {
    users: sqliteUsersRepo(sql),
    repo: sqliteCommentsRepo(sql, makeClock()),
    stored: async (id) => {
      const [row] = await sql<{ body: string }[]>`
        select body from comments where id = ${id}`;
      return row?.body ?? null;
    },
  };
});

it("deletes an event's comments with the event, and nothing else's", async () => {
  const sql = await freshDb();
  const repo = sqliteCommentsRepo(sql);
  await sqliteUsersRepo(sql).insertUser({
    id: "dev_aoife",
    handle: "aoife",
    displayName: "aoife",
    avatarUrl: null,
  });
  const events = sqliteEventsRepo(sql);
  await events.add({
    id: "gone",
    kind: "cleanup",
    title: "Beach clean",
    spotId: "brandon",
    day: "2026-06-13",
    from: "10:00",
    to: "12:00",
    by: null,
    details: "",
    photoKey: null,
    authorId: "dev_aoife",
  });
  const say = (on: CommentsOn) =>
    repo.add({ id: newId(), on, authorId: "dev_aoife", body: "Hi" });
  const on: CommentsOn = { kind: "events", id: "gone" };
  const { id } = await say(on);
  await repo.report(id, "dev_aoife");
  await say({ kind: "spots", id: "gone" });
  await events.remove("gone");
  expect(await repo.count(on)).toBe(0);
  expect(await repo.reported()).toEqual([]);
  expect(await repo.count({ kind: "spots", id: "gone" })).toBe(1);
});
