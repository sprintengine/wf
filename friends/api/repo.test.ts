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
      });
      await repo.setByEmail(AOIFE, false);
      expect(await repo.settings(AOIFE, "two")).toEqual({
        code: "one",
        byEmail: false,
      });
      expect(await repo.byEmail(AOIFE)).toBe(false);
      expect(await repo.owner("one")).toBe(AOIFE);
      expect(await repo.owner("two")).toBeNull();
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
