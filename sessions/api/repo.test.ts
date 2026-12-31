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
import type { Board } from "../shared/types";
import type { MapLimit, NewSession, SessionsRepo } from "./repo";
import { memorySessionsRepo } from "./repo-memory";
import { sqliteSessionsRepo } from "./repo-sqlite";

type Store = { repo: SessionsRepo; users: UsersRepo };

const START = Date.parse("2026-01-01T00:00:00Z");
/** A second on at each reading. */
function makeClock() {
  let t = START;
  return () => new Date((t += 1000));
}
const LONG_AGO = new Date(START);
const map = (most = 9): MapLimit => ({ since: LONG_AGO, most });

function contract(name: string, fresh: () => Promise<Store>) {
  describe(name, () => {
    let repo: SessionsRepo;
    let made = 0;
    /** Each a different length, so that none is taken for another. */
    const add = async (
      over: Partial<NewSession> = {},
      on: MapLimit | null = null,
    ) => {
      const row = await repo.add(
        {
          id: newId(),
          userId: "dev_aoife",
          day: "2025-12-31",
          km: 12.5,
          minutes: 60 + 5 * made++,
          topKnots: 19.5,
          jibes: 12,
          published: false,
          at: [-6.13, 53.35],
          sketch: "M0 0L9 9",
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
        on,
      );
      if (typeof row === "string") throw new Error(row);
      return row;
    };
    const ids = (rows: { id: string }[]) => rows.map((s) => s.id);
    beforeEach(async () => {
      const store = await fresh();
      repo = store.repo;
      made = 0;
      for (const id of ["aoife", "cian", "niamh"])
        await store.users.insertUser({
          id: `dev_${id}`,
          handle: id,
          displayName: id.toUpperCase(),
          avatarUrl: null,
        });
    });

    it("knows who has published any, the latest to ride first", async () => {
      expect(await repo.riders(9)).toEqual([]);
      await add({ published: true, day: "2025-12-01" });
      await add({ published: true, day: "2025-12-03" });
      await add({ published: true, day: "2025-12-02", userId: "dev_cian" });
      await add({ userId: "dev_niamh" });
      expect((await repo.riders(9)).map((r) => r.handle)).toEqual([
        "aoife",
        "cian",
      ]);
      expect(await repo.riders(1)).toHaveLength(1);
      expect(await repo.known("dev_cian")).toBe(true);
      expect(await repo.known("dev_niamh")).toBe(false);
    });

    it("keeps a session under its rider's name, and its line apart", async () => {
      const row = await add();
      expect(row).toMatchObject({
        name: "AOIFE",
        handle: "aoife",
        known: false,
        published: false,
        day: "2025-12-31",
        km: 12.5,
        minutes: 60,
        topKnots: 19.5,
        jibes: 12,
        at: [-6.13, 53.35],
        mapFrom: null,
        flags: 0,
      });
      expect(row).not.toHaveProperty("lines");
      expect(await repo.get(row.id)).toEqual(row);
      expect(await repo.lines(row.id)).toEqual([
        {
          band: 1,
          points: [
            [-6.13, 53.35],
            [-6.12, 53.36],
          ],
        },
      ]);
      expect((await add({ topKnots: null })).topKnots).toBeNull();
    });

    it("does not keep the same ride twice", async () => {
      const row = await add({ km: 20, minutes: 90 });
      const again = (over: Partial<NewSession>) =>
        repo.add({ ...row, lines: [], id: newId(), ...over }, null);
      expect(await again({ km: 20.4, minutes: 91 })).toBe("saved");
      expect(await again({ km: 22 })).not.toBe("saved");
      expect(await again({ minutes: 95 })).not.toBe("saved");
      expect(await again({ day: "2025-12-30" })).not.toBe("saved");
      expect(await again({ userId: "dev_cian" })).not.toBe("saved");
    });

    it("answers a rider's by day, and the map's by when they were put there", async () => {
      const old = await add({ day: "2025-06-01" }, map());
      const latest = await add({ day: "2025-12-30" }, map());
      const quiet = await add({ day: "2025-09-01" });
      const theirs = await add({ userId: "dev_cian" }, map());
      expect(ids(await repo.of("dev_aoife"))).toEqual(
        ids([latest, quiet, old]),
      );
      expect(ids(await repo.onMap(LONG_AGO, 9))).toEqual(
        ids([theirs, latest, old]),
      );
      expect(ids(await repo.onMap(LONG_AGO, 1))).toEqual([theirs.id]);
      expect(ids(await repo.onMap(old.mapFrom!, 9))).toEqual(
        ids([theirs, latest]),
      );
    });

    it("finds what is published or on the map near a place, the latest first", async () => {
      const since = new Date(0);
      const near = (km: number) => repo.near([-6.13, 53.35], km, since);
      await add();
      const old = await add({ published: true, day: "2025-12-01" });
      const late = await add({ published: true, day: "2025-12-20" });
      // 4.4 km to the west, and 4.9 km each way: in the box, past the ring.
      const beside = await add({ published: true, at: [-6.196, 53.35] });
      await add({ published: true, at: [-6.204, 53.394] });
      expect(ids(await near(5))).toEqual(ids([beside, late, old]));
      expect(ids(await near(1))).toEqual(ids([late, old]));
      const shown = await add({ day: "2025-11-01" }, { since, most: 9 });
      expect(ids(await near(1))).toEqual(ids([late, old, shown]));
    });

    it("goes on the map and off it, and stays saved", async () => {
      const row = await add();
      expect(await repo.setOnMap(row.id, "dev_aoife", map())).toBe(true);
      expect(ids(await repo.onMap(LONG_AGO, 9))).toEqual([row.id]);
      await repo.setOnMap(row.id, "dev_aoife", null);
      expect(await repo.onMap(LONG_AGO, 9)).toEqual([]);
      expect(await repo.get(row.id)).toEqual(row);
    });

    it("holds a rider to so many on the map, asked all together", async () => {
      const asked = await Promise.allSettled(
        [1, 2, 3].map(() => add({}, map(2))),
      );
      expect(asked.filter((a) => a.status === "fulfilled")).toHaveLength(2);
      const quiet = await add();
      expect(await repo.setOnMap(quiet.id, "dev_aoife", map(2))).toBe(false);
      await add({ userId: "dev_cian" }, map(2));
    });

    it("counts a person's flag once, and deletes it with the session", async () => {
      const row = await add();
      await repo.flag(row.id, "dev_cian");
      await repo.flag(row.id, "dev_cian");
      expect((await repo.get(row.id))!.flags).toBe(1);
      await repo.remove(row.id);
      expect(await repo.get(row.id)).toBeNull();
      expect(await repo.lines(row.id)).toBeNull();
    });

    it("ranks riders by what they have published, and nothing else", async () => {
      const best = { published: true };
      await add({ ...best, km: 10, topKnots: 18, jibes: 4 });
      const second = await add({ ...best, km: 15, topKnots: 25, jibes: 0 });
      await add({ km: 200, topKnots: 40, jibes: 99 });
      const cian = { ...best, userId: "dev_cian" };
      await add({ ...cian, km: 30, topKnots: null, jibes: 4 });
      await add({ ...cian, day: "2024-01-01", km: 9, topKnots: 30, jibes: 1 });
      const board = async (
        by: Board,
        from: string | null,
        limit = 9,
        reader = "",
      ) =>
        (await repo.board(by, from, limit, reader)).map(
          (r) => `${r.place} ${r.handle} ${r.value}`,
        );
      expect(await board("distance", null)).toEqual([
        "1 cian 39",
        "2 aoife 25",
      ]);
      expect(await board("speed", null)).toEqual(["1 cian 30", "2 aoife 25"]);
      expect(await board("speed", "2025-01-01")).toEqual(["1 aoife 25"]);
      // Level: they share the place.
      expect(await board("jibes", "2025-01-01")).toEqual([
        "1 aoife 4",
        "1 cian 4",
      ]);
      expect(await board("longest", null)).toEqual(["1 cian 30", "2 aoife 15"]);
      expect(await board("distance", null, 1)).toEqual(["1 cian 39"]);
      expect(await board("distance", null, 1, "dev_aoife")).toEqual([
        "1 cian 39",
        "2 aoife 25",
      ]);
      expect((await repo.get(second.id))!.known).toBe(true);
      await repo.setPublished(second.id, false);
      expect(await board("distance", null, 9, "dev_niamh")).toEqual([
        "1 cian 39",
        "2 aoife 10",
      ]);
    });

    it("links a watch once, by its code and in time, and lets it go", async () => {
      const at = (minutes: number) => new Date(START + minutes * 60_000);
      const ask = (code: string, from: number) =>
        repo.addWatch(
          {
            id: newId(),
            secretHash: `secret of ${code}`,
            code,
            codeUntil: at(from + 15),
          },
          at(from),
        );
      await ask("AAA222", 0);
      await ask("BBB333", 0);
      expect(await repo.watch("secret of AAA222")).toMatchObject({
        userId: null,
      });
      expect(await repo.linkWatch("AAA222", "dev_aoife", at(1))).toBe(true);
      expect(await repo.linkWatch("AAA222", "dev_cian", at(2))).toBe(false);
      expect(await repo.linkWatch("BBB333", "dev_aoife", at(15))).toBe(false);
      const [watch] = await repo.watchesOf("dev_aoife");
      expect(watch).toEqual({
        id: watch.id,
        userId: "dev_aoife",
        linkedAt: at(1),
      });
      expect(await repo.watch("secret of AAA222")).toEqual(watch);
      // The next to ask clears away the one that nobody linked.
      await ask("CCC444", 20);
      expect(await repo.watch("secret of BBB333")).toBeNull();
      await repo.unlinkWatch(watch.id, "dev_cian");
      expect(await repo.watchesOf("dev_aoife")).toHaveLength(1);
      await repo.unlinkWatch(watch.id, "dev_aoife");
      expect(await repo.watchesOf("dev_aoife")).toEqual([]);
    });

    it("forgets a person: their sessions and flags, and nobody else's", async () => {
      const theirs = await add({ userId: "dev_cian", published: true });
      const kept = await add();
      await repo.flag(kept.id, "dev_cian");
      await repo.forget("dev_cian");
      expect(await repo.get(theirs.id)).toBeNull();
      expect(await repo.board("distance", null, 9, "dev_cian")).toEqual([]);
      expect((await repo.get(kept.id))!.flags).toBe(0);
    });
  });
}

contract("the memory repo", async () => {
  const users = memoryUsersRepo();
  return { users, repo: memorySessionsRepo(users, makeClock()) };
});

contract("SQLite", async () => {
  const sql = await freshDb();
  return {
    users: sqliteUsersRepo(sql),
    repo: sqliteSessionsRepo(sql, makeClock()),
  };
});
