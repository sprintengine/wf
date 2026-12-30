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
import type { CommentsRepo } from "./repo";
import { memoryCommentsRepo } from "./repo-memory";
import { sqliteCommentsRepo } from "./repo-sqlite";

interface Store {
  repo: CommentsRepo;
  users: UsersRepo;
  /** The words in the store, a removed comment's too. */
  stored(id: string): Promise<string | null>;
}

/** A second on at each reading. */
function makeClock() {
  let t = Date.parse("2026-01-01T00:00:00Z");
  return () => new Date((t += 1000));
}

function contract(name: string, fresh: () => Promise<Store>) {
  describe(name, () => {
    let repo: CommentsRepo;
    let stored: Store["stored"];
    const say = (spotId: string, body: string, authorId = "dev_aoife") =>
      repo.add({ id: newId(), spotId, authorId, body });

    beforeEach(async () => {
      const store = await fresh();
      repo = store.repo;
      stored = store.stored;
      for (const handle of ["aoife", "cian"])
        await store.users.insertUser({
          id: `dev_${handle}`,
          handle,
          displayName: handle,
          avatarUrl: null,
        });
    });

    it("lists a spot's own comments, newest first, a page at a time", async () => {
      const one = await say("brandon", "one");
      const two = await say("brandon", "two", "dev_cian");
      const three = await say("brandon", "three");
      await say("dollymount", "elsewhere");
      expect(two).toMatchObject({
        spotId: "brandon",
        authorId: "dev_cian",
        authorName: "cian",
        authorStaff: false,
        body: "two",
        reports: 0,
      });
      const first = await repo.list("brandon", { before: null, limit: 2 });
      expect(first).toEqual([three, two]);
      expect(await repo.list("brandon", { before: two.id, limit: 2 })).toEqual([
        one,
      ]);
      expect(await repo.count("brandon")).toBe(3);
    });

    it("drops a removed comment from everything, and still pages past it", async () => {
      const one = await say("brandon", "one");
      const two = await say("brandon", "two");
      await repo.report(two.id, "dev_cian");
      await repo.remove(two.id, "dev_aoife");
      expect(await repo.get(two.id)).toBeNull();
      expect(await repo.count("brandon")).toBe(1);
      expect(await repo.reported()).toEqual([]);
      expect(await repo.list("brandon", { before: two.id, limit: 9 })).toEqual([
        one,
      ]);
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
        { spotId: "brandon", count: 2 },
        { spotId: "dollymount", count: 1 },
      ]);
      await repo.clearReports(one.id);
      expect((await repo.get(one.id))!.reports).toBe(0);
      expect((await repo.reported())[0]).toEqual({
        spotId: "brandon",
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
      expect(await repo.list("brandon", { before: null, limit: 9 })).toEqual([
        up,
      ]);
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
        select body from spot_comments where id = ${id}`;
      return row?.body ?? null;
    },
  };
});
