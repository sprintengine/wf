/**
 * One contract, two stores: the memory repo, and SQLite with the site's own
 * schema, a fresh database for every test.
 */
import { beforeEach, describe, expect, it } from "vitest";
import { freshDb } from "../../market/api/src/db-node";
import type { MemberRow, UsersRepo } from "../../site/api/repo";
import { memoryUsersRepo } from "../../site/api/repo-memory";
import { sqliteUsersRepo } from "../../site/api/repo-sqlite";
import type { FriendsRepo } from "./repo";
import { memoryFriendsRepo } from "./repo-memory";
import { sqliteFriendsRepo } from "./repo-sqlite";

type Store = { repo: FriendsRepo; users: UsersRepo };
const [AOIFE, CIAN, NIAMH] = ["dev_aoife", "dev_cian", "dev_niamh"];
const handles = (rows: MemberRow[]) => rows.map((row) => row.handle);

function contract(name: string, fresh: () => Promise<Store>) {
  describe(name, () => {
    let repo: FriendsRepo;
    let users: UsersRepo;

    beforeEach(async () => {
      ({ repo, users } = await fresh());
      for (const [handle, displayName] of [
        ["aoife", "Aoife"],
        ["cian", "cian"],
        ["niamh", "Niamh"],
        ["bree", "Bree"],
      ])
        await users.insertUser({
          id: `dev_${handle}`,
          handle,
          displayName,
          avatarUrl: null,
        });
    });

    it("lists those somebody has added by name, each once", async () => {
      await repo.add(AOIFE, NIAMH);
      await repo.add(AOIFE, CIAN);
      await repo.add(AOIFE, "dev_bree");
      await repo.add(AOIFE, CIAN);
      expect(handles(await repo.of(AOIFE))).toEqual(["bree", "cian", "niamh"]);
      expect(await repo.of(CIAN)).toEqual([]);
      expect(await repo.has(AOIFE, CIAN)).toBe(true);
      expect(await repo.has(CIAN, AOIFE)).toBe(false);
      await repo.remove(AOIFE, CIAN);
      expect(handles(await repo.of(AOIFE))).toEqual(["bree", "niamh"]);
    });

    it("takes nobody it does not know, nor somebody as their own friend", async () => {
      await expect(repo.add(AOIFE, "dev_ghost")).rejects.toThrow();
      await expect(repo.add(AOIFE, AOIFE)).rejects.toThrow();
    });

    it("is mutual once each has added the other", async () => {
      await repo.add(AOIFE, CIAN);
      await repo.add(AOIFE, NIAMH);
      expect(await repo.mutual(AOIFE)).toEqual([]);
      await repo.add(CIAN, AOIFE);
      expect(handles(await repo.mutual(AOIFE))).toEqual(["cian"]);
      expect(handles(await repo.mutual(CIAN))).toEqual(["aoife"]);
    });

    it("says who added somebody until they are added back or ignored", async () => {
      await repo.add(CIAN, AOIFE);
      await repo.add(NIAMH, AOIFE);
      expect(handles(await repo.addedYou(AOIFE))).toEqual(["niamh", "cian"]);
      await repo.ignore(AOIFE, NIAMH);
      await repo.ignore(AOIFE, NIAMH);
      await repo.add(AOIFE, CIAN);
      expect(await repo.addedYou(AOIFE)).toEqual([]);
      // Added and taken off again, they are asked about as before.
      await repo.add(AOIFE, NIAMH);
      await repo.remove(AOIFE, NIAMH);
      expect(handles(await repo.addedYou(AOIFE))).toEqual(["niamh"]);
    });

    it("keeps the first code and whether an email finds them", async () => {
      expect(await repo.byEmail(AOIFE)).toBe(true);
      expect(await repo.settings(AOIFE, "one")).toEqual({
        code: "one",
        byEmail: true,
        showOnline: true,
      });
      await repo.change(AOIFE, { byEmail: false });
      expect(await repo.settings(AOIFE, "two")).toEqual({
        code: "one",
        byEmail: false,
        showOnline: true,
      });
      expect(await repo.byEmail(AOIFE)).toBe(false);
      expect(await repo.owner("one")).toBe(AOIFE);
      expect(await repo.owner("two")).toBeNull();
    });

    it("says who is online, until they are gone or hide it", async () => {
      const at = (minute: number) => new Date(Date.UTC(2027, 0, 1, 9, minute));
      const online = async (since: number) =>
        [...(await repo.online(at(since)))].sort();
      await expect(repo.seen("dev_ghost", at(1), at(0))).rejects.toThrow();
      await repo.seen(CIAN, at(1), at(0));
      await repo.seen(NIAMH, at(2), at(0));
      expect(await online(1)).toEqual([CIAN, NIAMH]);
      expect(await online(2)).toEqual([NIAMH]);
      await repo.seen(CIAN, at(3), at(0));
      await repo.settings(CIAN, "one");
      await repo.change(CIAN, { showOnline: false });
      expect(await online(2)).toEqual([NIAMH]);
      await repo.seen(AOIFE, at(4), at(0));
      await repo.forget(AOIFE);
      expect(await online(2)).toEqual([NIAMH]);
      // Niamh was last here before what is still kept.
      await repo.seen(CIAN, at(9), at(6));
      expect(await online(0)).toEqual([]);
    });

    it("forgets somebody on both sides", async () => {
      await repo.add(AOIFE, CIAN);
      await repo.add(CIAN, AOIFE);
      await repo.add(NIAMH, CIAN);
      await repo.ignore(CIAN, AOIFE);
      await repo.settings(CIAN, "one");
      await repo.forget(CIAN);
      expect(await repo.of(AOIFE)).toEqual([]);
      expect(await repo.of(NIAMH)).toEqual([]);
      expect(await repo.addedYou(AOIFE)).toEqual([]);
      expect(await repo.owner("one")).toBeNull();
    });
  });
}

contract("memory repo", async () => {
  const users = memoryUsersRepo();
  return { users, repo: memoryFriendsRepo(users) };
});

contract("SQLite", async () => {
  const sql = await freshDb();
  return { users: sqliteUsersRepo(sql), repo: sqliteFriendsRepo(sql) };
});
