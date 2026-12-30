/**
 * One contract, two stores: the memory repo always, and Postgres when
 * DATABASE_URL is set (npm run market:db), in a schema of its own made by the
 * real migrations and dropped afterwards.
 */
import postgres from "postgres";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  EVENTS_LEDGER,
  EVENTS_MIGRATIONS_DIR,
  migrate,
  type Db,
} from "../../market/api/src/db";
import { newId } from "../../market/api/src/ids";
import type { UsersRepo } from "../../site/api/repo";
import { memoryUsersRepo } from "../../site/api/repo-memory";
import { pgUsersRepo } from "../../site/api/repo-pg";
import type { EventsRepo, NewEvent, PhotoRow } from "./repo";
import { memoryEventsRepo } from "./repo-memory";
import { pgEventsRepo } from "./repo-pg";

type Store = { repo: EventsRepo; users: UsersRepo };

function contract(name: string, fresh: () => Promise<Store>) {
  describe(name, () => {
    let repo: EventsRepo;
    const add = (over: Partial<NewEvent> = {}) =>
      repo.add({
        id: newId(),
        kind: "cleanup",
        title: "Beach clean",
        spotId: "brandon",
        day: "2026-06-13",
        from: "10:00",
        to: "12:00",
        by: null,
        details: "Bags and gloves are there",
        photoKey: null,
        authorId: "dev_aoife",
        ...over,
      });
    const photo = (eventId: string, over: Partial<PhotoRow> = {}): PhotoRow => {
      const id = newId();
      return {
        id,
        eventId,
        userId: "dev_cian",
        photoKey: `events/dev_cian/${id}`,
        addedAt: new Date("2026-06-13T12:00:00.250Z"),
        ...over,
      };
    };
    const titles = async (from: string, to: string, limit = 9) =>
      (await repo.list({ from, to, limit })).map((e) => e.title);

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

    it("keeps an event as it was made", async () => {
      const made = await add({ by: "A club", photoKey: "events/dev_aoife/a" });
      expect(made).toMatchObject({
        day: "2026-06-13",
        from: "10:00",
        to: "12:00",
        by: "A club",
        going: 0,
        flags: 0,
      });
      expect(await repo.get(made.id)).toEqual(made);
      await expect(add({ authorId: "dev_ghost" })).rejects.toThrow();
      expect(await repo.remove(made.id)).toEqual(["events/dev_aoife/a"]);
      expect(await repo.remove(made.id)).toEqual([]);
      expect(await repo.get(made.id)).toBeNull();
    });

    it("lists the days asked for, both ends of them, soonest first", async () => {
      await add({ title: "late", day: "2026-06-14", from: "11:30" });
      await add({ title: "early", day: "2026-06-14", from: "07:00" });
      await add({ title: "before", day: "2026-06-13" });
      await add({ title: "after", day: "2026-06-15" });
      expect(await titles("2026-06-14", "2026-06-14")).toEqual([
        "early",
        "late",
      ]);
      expect(await titles("2026-06-13", "2026-06-15", 3)).toEqual([
        "before",
        "early",
        "late",
      ]);
    });

    it("counts each person who is going once, until they are not", async () => {
      const { id } = await add();
      const other = await add();
      await repo.setGoing(id, "dev_cian", true);
      await repo.setGoing(id, "dev_cian", true);
      await repo.setGoing(id, "dev_niamh", true);
      expect((await repo.get(id))!.going).toBe(2);
      expect((await repo.get(other.id))!.going).toBe(0);
      expect(await repo.goingTo("dev_cian")).toEqual(new Set([id]));
      await repo.setGoing(id, "dev_cian", false);
      await repo.setGoing(other.id, "dev_cian", false);
      expect((await repo.get(id))!.going).toBe(1);
      expect(await repo.goingTo("dev_cian")).toEqual(new Set());
    });

    it("keeps photos in the order they were added, and deletes one", async () => {
      const { id } = await add();
      const other = await add();
      const second = photo(id, { addedAt: new Date("2026-06-13T13:00:00Z") });
      const first = photo(id);
      const elsewhere = photo(other.id, { userId: "dev_niamh" });
      await repo.addPhotos([second, first]);
      await repo.addPhotos([elsewhere]);
      expect(await repo.photosOf([])).toEqual([]);
      expect(await repo.photosOf([id])).toEqual([first, second]);
      expect(await repo.photosOf([id, other.id])).toHaveLength(3);
      await repo.removePhoto(first.id);
      expect(await repo.photosOf([id])).toEqual([second]);
    });

    it("takes a picture once, and all the photos sent or none", async () => {
      const { id } = await add();
      const one = photo(id);
      await repo.addPhotos([one]);
      await expect(
        repo.addPhotos([photo(id), photo(id, { photoKey: one.photoKey })]),
      ).rejects.toThrow();
      await expect(repo.addPhotos([photo(newId())])).rejects.toThrow();
      expect(await repo.photosOf([id])).toEqual([one]);
    });

    it("counts a flag a person, until the team clears them", async () => {
      const { id } = await add();
      await repo.flag(id, "dev_cian");
      await repo.flag(id, "dev_cian");
      await repo.flag(id, "dev_niamh");
      expect((await repo.get(id))!.flags).toBe(2);
      await repo.clearFlags(id);
      expect((await repo.get(id))!.flags).toBe(0);
    });

    it("deletes what is over, and says which pictures went", async () => {
      const old = await add({
        title: "old",
        day: "2026-05-01",
        photoKey: "events/a",
      });
      await repo.addPhotos([photo(old.id, { photoKey: "events/a1" })]);
      await add({ title: "new", photoKey: "events/b" });
      expect((await repo.expire("2026-06-13")).sort()).toEqual([
        "events/a",
        "events/a1",
      ]);
      expect(await repo.photosOf([old.id])).toEqual([]);
      expect(await titles("2026-01-01", "2026-12-31")).toEqual(["new"]);
    });

    it("forgets a person: their events, their places and their flags", async () => {
      const theirs = await add({ authorId: "dev_cian", photoKey: "events/c" });
      await repo.setGoing(theirs.id, "dev_niamh", true);
      const kept = await add({ photoKey: "events/k" });
      await repo.setGoing(kept.id, "dev_cian", true);
      await repo.setGoing(kept.id, "dev_niamh", true);
      await repo.flag(kept.id, "dev_cian");
      const niamhs = photo(kept.id, { userId: "dev_niamh" });
      await repo.addPhotos([
        photo(theirs.id, { userId: "dev_niamh", photoKey: "events/n" }),
        photo(kept.id, { photoKey: "events/c1" }),
        niamhs,
      ]);
      expect((await repo.forget("dev_cian")).sort()).toEqual([
        "events/c",
        "events/c1",
        "events/n",
      ]);
      expect(await repo.photosOf([kept.id])).toEqual([niamhs]);
      expect(await repo.get(theirs.id)).toBeNull();
      expect(await repo.get(kept.id)).toEqual({ ...kept, going: 1, flags: 0 });
      expect(await repo.goingTo("dev_niamh")).toEqual(new Set([kept.id]));
      expect(await repo.forget("dev_cian")).toEqual([]);
    });
  });
}

contract("memory repo", async () => {
  const users = memoryUsersRepo();
  return { users, repo: memoryEventsRepo(users) };
});

const url = process.env.DATABASE_URL;

describe.skipIf(!url)("Postgres", () => {
  const schema = `events_test_${Date.now().toString(36)}`;
  let sql: Db;

  beforeAll(async () => {
    sql = postgres(url!, {
      max: 5,
      onnotice: () => {},
      connection: { search_path: schema },
    });
    await sql`create schema ${sql(schema)}`;
    await migrate(sql);
    const run = () => migrate(sql, EVENTS_MIGRATIONS_DIR, EVENTS_LEDGER);
    expect(await run()).toEqual(["0001_init.sql", "0002_photos.sql"]);
    expect(await run()).toEqual([]);
  }, 60_000);

  afterAll(async () => {
    await sql`drop schema ${sql(schema)} cascade`;
    await sql.end({ timeout: 5 });
  });

  contract("Postgres repo", async () => {
    await sql`truncate users cascade`;
    return { users: pgUsersRepo(sql), repo: pgEventsRepo(sql) };
  });
});
