/**
 * One contract, two stores: the memory repo always, and Postgres when
 * DATABASE_URL is set (npm run market:db), in a schema of its own made by the
 * real migrations and dropped afterwards.
 */
import postgres from "postgres";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  LOST_FOUND_LEDGER,
  LOST_FOUND_MIGRATIONS_DIR,
  migrate,
  type Db,
} from "../../market/api/src/db";
import { newId } from "../../market/api/src/ids";
import type { UsersRepo } from "../../site/api/repo";
import { memoryUsersRepo } from "../../site/api/repo-memory";
import { pgUsersRepo } from "../../site/api/repo-pg";
import type { LostFoundRepo, NewReport } from "./repo";
import { memoryLostFoundRepo } from "./repo-memory";
import { pgLostFoundRepo } from "./repo-pg";

type Store = { repo: LostFoundRepo; users: UsersRepo };

const START = Date.parse("2026-01-01T00:00:00Z");
/** A second on at each reading. */
function makeClock() {
  let t = START;
  return () => new Date((t += 1000));
}

const ALL = {
  kind: null,
  spotId: null,
  since: null,
  before: null,
  limit: 9,
} as const;

function contract(name: string, fresh: () => Promise<Store>) {
  describe(name, () => {
    let repo: LostFoundRepo;
    const add = (over: Partial<NewReport> = {}) =>
      repo.add({
        id: newId(),
        kind: "found",
        item: "wing",
        spotId: "brandon",
        from: "2025-12-30",
        to: "2025-12-30",
        hidden: false,
        details: "Red, 5 m",
        photoKey: null,
        authorId: "dev_aoife",
        ...over,
      });
    const answer = (reportId: string, authorId: string) =>
      repo.answer({
        id: newId(),
        reportId,
        authorId,
        message: "Mine",
        email: `${authorId}@example.com`,
      });

    beforeEach(async () => {
      const store = await fresh();
      repo = store.repo;
      for (const handle of ["aoife", "cian", "niamh"])
        await store.users.insertUser({
          id: `dev_${handle}`,
          handle,
          displayName: handle,
          avatarUrl: null,
        });
    });

    it("keeps a report as it was made, its days included", async () => {
      const made = await add({ from: "2025-06-01", to: "2025-06-03" });
      expect(made).toMatchObject({
        from: "2025-06-01",
        to: "2025-06-03",
        settled: false,
        flags: 0,
      });
      expect(await repo.get(made.id)).toEqual(made);
      await expect(add({ authorId: "dev_ghost" })).rejects.toThrow();
    });

    it("lists newest first, a page at a time, by kind, spot and last day", async () => {
      const one = await add();
      const two = await add({ kind: "lost", from: "2025-12-01" });
      const three = await add({ spotId: "keel", to: "2025-12-31" });
      expect(await repo.list(ALL)).toEqual([three, two, one]);
      expect(await repo.list({ ...ALL, limit: 1 })).toEqual([three]);
      expect(await repo.list({ ...ALL, before: three.id })).toEqual([two, one]);
      expect(await repo.list({ ...ALL, kind: "lost" })).toEqual([two]);
      expect(await repo.list({ ...ALL, spotId: "keel" })).toEqual([three]);
      expect(await repo.list({ ...ALL, since: "2025-12-31" })).toEqual([three]);
    });

    it("takes one answer a person, and a yes settles it for everyone", async () => {
      const made = await add();
      const cian = (await answer(made.id, "dev_cian"))!;
      const niamh = (await answer(made.id, "dev_niamh"))!;
      expect(await answer(made.id, "dev_cian")).toBeNull();
      expect(await repo.answersTo([made.id])).toEqual([cian, niamh]);
      expect(await repo.answersTo([])).toEqual([]);

      expect(await repo.accept(cian.id, "a@example.com")).toBe(true);
      expect(await repo.getAnswer(cian.id)).toMatchObject({
        state: "yes",
        replyEmail: "a@example.com",
      });
      expect(await repo.getAnswer(niamh.id)).toMatchObject({
        state: "no",
        replyEmail: null,
      });
      expect(await repo.accept(niamh.id, "a@example.com")).toBe(false);
      expect(await repo.list(ALL)).toEqual([]);
      expect(await repo.byAuthor("dev_aoife")).toMatchObject([
        { id: made.id, settled: true },
      ]);
    });

    it("leaves a no as a no", async () => {
      const made = await add();
      const cian = (await answer(made.id, "dev_cian"))!;
      expect(await repo.decline(cian.id)).toBe(true);
      expect(await repo.decline(cian.id)).toBe(false);
      expect(await repo.accept(cian.id, "a@example.com")).toBe(false);
      expect(await repo.list(ALL)).toHaveLength(1);
      expect((await repo.answersBy("dev_cian"))[0].state).toBe("no");
    });

    it("deletes the answers with the report", async () => {
      const made = await add();
      const cian = (await answer(made.id, "dev_cian"))!;
      await repo.flag(made.id, "dev_cian");
      await repo.remove(made.id);
      expect(await repo.get(made.id)).toBeNull();
      expect(await repo.getAnswer(cian.id)).toBeNull();
    });

    it("expires the old ones and names their photos", async () => {
      await add({ photoKey: "lost-found/dev_aoife/a.jpg" });
      await add();
      const kept = await add({ photoKey: "lost-found/dev_aoife/b.jpg" });
      expect(await repo.expire(kept.createdAt)).toEqual([
        "lost-found/dev_aoife/a.jpg",
      ]);
      expect(await repo.list(ALL)).toEqual([kept]);
    });

    it("counts a person's flag once, and forgets them when it is kept", async () => {
      const made = await add();
      await repo.flag(made.id, "dev_cian");
      await repo.flag(made.id, "dev_cian");
      await repo.flag(made.id, "dev_niamh");
      expect((await repo.get(made.id))!.flags).toBe(2);
      await repo.clearFlags(made.id);
      expect((await repo.get(made.id))!.flags).toBe(0);
    });

    it("forgets a person: their reports, answers and flags, and nobody else's", async () => {
      const theirs = await add({
        authorId: "dev_cian",
        photoKey: "lost-found/dev_cian/a.jpg",
      });
      const toTheirs = (await answer(theirs.id, "dev_niamh"))!;
      const kept = await add({ photoKey: "lost-found/dev_aoife/b.jpg" });
      const byThem = (await answer(kept.id, "dev_cian"))!;
      const other = (await answer(kept.id, "dev_niamh"))!;
      await repo.flag(kept.id, "dev_cian");
      await repo.flag(kept.id, "dev_niamh");

      expect(await repo.forget("dev_cian")).toEqual([
        "lost-found/dev_cian/a.jpg",
      ]);
      expect(await repo.get(theirs.id)).toBeNull();
      expect(await repo.getAnswer(toTheirs.id)).toBeNull();
      expect(await repo.getAnswer(byThem.id)).toBeNull();
      expect(await repo.getAnswer(other.id)).toEqual(other);
      expect(await repo.get(kept.id)).toEqual({ ...kept, flags: 1 });
      expect(await repo.forget("dev_cian")).toEqual([]);
    });
  });
}

contract("memory repo", async () => {
  const users = memoryUsersRepo();
  return { users, repo: memoryLostFoundRepo(users, makeClock()) };
});

const url = process.env.DATABASE_URL;

describe.skipIf(!url)("Postgres", () => {
  const schema = `lostfound_test_${Date.now().toString(36)}`;
  let sql: Db;

  beforeAll(async () => {
    sql = postgres(url!, {
      max: 5,
      onnotice: () => {},
      connection: { search_path: schema },
    });
    await sql`create schema ${sql(schema)}`;
    await migrate(sql);
    const run = () =>
      migrate(sql, LOST_FOUND_MIGRATIONS_DIR, LOST_FOUND_LEDGER);
    expect(await run()).toEqual(["0001_init.sql"]);
    expect(await run()).toEqual([]);
  }, 60_000);

  afterAll(async () => {
    await sql`drop schema ${sql(schema)} cascade`;
    await sql.end({ timeout: 5 });
  });

  contract("Postgres repo", async () => {
    await sql`truncate users cascade`;
    return { users: pgUsersRepo(sql), repo: pgLostFoundRepo(sql, makeClock()) };
  });
});
