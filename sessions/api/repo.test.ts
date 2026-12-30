/**
 * One contract, two stores: the memory repo always, and Postgres when
 * DATABASE_URL is set (npm run market:db), in a schema of its own made by the
 * real migrations and dropped afterwards.
 */
import postgres from "postgres";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  SESSIONS_LEDGER,
  SESSIONS_MIGRATIONS_DIR,
  migrate,
  type Db,
} from "../../market/api/src/db";
import { newId } from "../../market/api/src/ids";
import type { UsersRepo } from "../../site/api/repo";
import { memoryUsersRepo } from "../../site/api/repo-memory";
import { pgUsersRepo } from "../../site/api/repo-pg";
import type { NewSession, SessionsRepo } from "./repo";
import { memorySessionsRepo } from "./repo-memory";
import { pgSessionsRepo } from "./repo-pg";

type Store = { repo: SessionsRepo; users: UsersRepo };

const START = Date.parse("2026-01-01T00:00:00Z");
/** A second on at each reading. */
function makeClock() {
  let t = START;
  return () => new Date((t += 1000));
}
const LONG_AGO = new Date(START);

function contract(name: string, fresh: () => Promise<Store>) {
  describe(name, () => {
    let repo: SessionsRepo;
    const add = (over: Partial<NewSession> = {}, most = 9) =>
      repo.add(
        {
          id: newId(),
          userId: "dev_aoife",
          day: "2025-12-31",
          km: 12.5,
          minutes: 75,
          topKnots: 19.5,
          at: [-6.13, 53.35],
          lines: [
            {
              band: 1,
              points: [
                [-6.13, 53.35],
                [-6.12, 53.36],
              ],
            },
          ],
          ...over,
        },
        LONG_AGO,
        most,
      );
    beforeEach(async () => {
      const store = await fresh();
      repo = store.repo;
      for (const id of ["aoife", "cian"])
        await store.users.insertUser({
          id: `dev_${id}`,
          handle: id,
          displayName: id,
          avatarUrl: null,
        });
    });

    it("keeps a session under its rider's name, and its line apart", async () => {
      const made = (await add())!;
      expect(made).toMatchObject({
        name: "aoife",
        day: "2025-12-31",
        km: 12.5,
        minutes: 75,
        topKnots: 19.5,
        at: [-6.13, 53.35],
        flags: 0,
      });
      expect(made).not.toHaveProperty("lines");
      expect(await repo.get(made.id, LONG_AGO)).toEqual(made);
      expect(await repo.lines(made.id, LONG_AGO)).toEqual([
        {
          band: 1,
          points: [
            [-6.13, 53.35],
            [-6.12, 53.36],
          ],
        },
      ]);
      expect((await add({ topKnots: null }))!.topKnots).toBeNull();
    });

    it("answers the newest first, and none from before the time asked", async () => {
      const first = (await add())!;
      const second = (await add({ userId: "dev_cian" }))!;
      const ids = async (since: Date, limit = 9) =>
        (await repo.list(since, limit)).map((s) => s.id);
      expect(await ids(LONG_AGO)).toEqual([second.id, first.id]);
      expect(await ids(LONG_AGO, 1)).toEqual([second.id]);
      expect(await ids(first.createdAt)).toEqual([second.id]);
      expect(await repo.get(first.id, first.createdAt)).toBeNull();
      expect(await repo.lines(first.id, first.createdAt)).toBeNull();
    });

    it("deletes what is out of time, and what is taken down", async () => {
      const first = (await add())!;
      const second = (await add())!;
      await repo.flag(first.id, "dev_cian");
      await repo.expire(first.createdAt);
      expect(await repo.get(first.id, LONG_AGO)).toBeNull();
      expect(await repo.get(second.id, LONG_AGO)).not.toBeNull();
      await repo.remove(second.id);
      expect(await repo.list(LONG_AGO, 9)).toEqual([]);
    });

    it("holds a rider to so many at once, asked all together", async () => {
      const made = await Promise.all([add({}, 2), add({}, 2), add({}, 2)]);
      expect(made.filter(Boolean)).toHaveLength(2);
      expect(await add({ userId: "dev_cian" }, 2)).not.toBeNull();
    });

    it("counts a person's flag once", async () => {
      const made = (await add())!;
      await repo.flag(made.id, "dev_cian");
      await repo.flag(made.id, "dev_cian");
      expect((await repo.get(made.id, LONG_AGO))!.flags).toBe(1);
    });

    it("forgets a person: their sessions and flags, and nobody else's", async () => {
      const theirs = (await add({ userId: "dev_cian" }))!;
      const kept = (await add())!;
      await repo.flag(kept.id, "dev_cian");
      await repo.forget("dev_cian");
      expect(await repo.get(theirs.id, LONG_AGO)).toBeNull();
      expect(await repo.lines(theirs.id, LONG_AGO)).toBeNull();
      expect((await repo.get(kept.id, LONG_AGO))!.flags).toBe(0);
    });
  });
}

contract("the memory repo", async () => {
  const users = memoryUsersRepo();
  return { users, repo: memorySessionsRepo(users, makeClock()) };
});

const url = process.env.DATABASE_URL;
describe.skipIf(!url)("on Postgres", () => {
  const schema = `sessions_test_${process.pid}`;
  let admin: Db;
  let sql: Db;
  beforeAll(async () => {
    admin = postgres(url!, { max: 1, onnotice: () => {} });
    await admin`create schema ${admin(schema)}`;
    sql = postgres(url!, {
      max: 4,
      onnotice: () => {},
      connection: { search_path: schema },
    });
    await migrate(sql);
    await migrate(sql, SESSIONS_MIGRATIONS_DIR, SESSIONS_LEDGER);
  });
  afterAll(async () => {
    await sql.end();
    await admin`drop schema ${admin(schema)} cascade`;
    await admin.end();
  });
  contract("the Postgres repo", async () => {
    await sql`truncate users cascade`;
    return { users: pgUsersRepo(sql), repo: pgSessionsRepo(sql, makeClock()) };
  });
});
