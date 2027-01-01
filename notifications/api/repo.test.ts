/** One contract, two stores: the memory repo, and SQLite with the site's own schema. */
import { beforeEach, describe, expect, it } from "vitest";
import { freshDb } from "../../market/api/src/db-node";
import type { UsersRepo } from "../../site/api/repo";
import { memoryUsersRepo } from "../../site/api/repo-memory";
import { sqliteUsersRepo } from "../../site/api/repo-sqlite";
import type { NewNotification, NotificationsRepo } from "./repo";
import { memoryNotificationsRepo } from "./repo-memory";
import { sqliteNotificationsRepo } from "./repo-sqlite";

type Store = { repo: NotificationsRepo; users: UsersRepo };
const [AOIFE, CIAN, NIAMH] = ["dev_aoife", "dev_cian", "dev_niamh"];
const at = (minute: number) => new Date(Date.UTC(2027, 0, 1, 12, minute));
const INCH = { kind: "spots", id: "inch" } as const;
const target = (n: number) => ({
  endpoint: `https://fcm.googleapis.com/fcm/send/${n}`,
  keys: { p256dh: `p${n}`, auth: `a${n}` },
});

function contract(name: string, fresh: () => Promise<Store>) {
  describe(name, () => {
    let repo: NotificationsRepo;
    let n = 0;
    const add = (given: Partial<NewNotification>) =>
      repo.add({
        id: `n${++n}`,
        userId: AOIFE,
        kind: "reply",
        on: INCH,
        at: at(n),
        ...given,
      });
    const said = (id: string, authorId = CIAN) => ({
      comment: { id, authorId },
    });

    beforeEach(async () => {
      const store = await fresh();
      repo = store.repo;
      n = 0;
      for (const id of [AOIFE, CIAN, NIAMH])
        await store.users.insertUser({
          id,
          handle: id.slice(4),
          displayName: id.slice(4),
          avatarUrl: null,
        });
    });

    it("keeps favourites in their order, and nobody's it does not know", async () => {
      expect(await repo.favourites(AOIFE)).toEqual([]);
      await repo.setFavourites(AOIFE, ["inch", "brandon", "keel"]);
      await repo.setFavourites(AOIFE, ["keel", "inch"]);
      expect(await repo.favourites(AOIFE)).toEqual(["keel", "inch"]);
      await expect(repo.setFavourites("dev_ghost", ["inch"])).rejects.toThrow();
    });

    it("finds who follows a spot and has not turned the topic off", async () => {
      await repo.setFavourites(AOIFE, ["inch"]);
      await repo.setFavourites(CIAN, ["inch", "keel"]);
      const all = { replies: true, events: true, comments: true };
      expect(await repo.topics(CIAN)).toEqual(all);
      await repo.setTopics(CIAN, { ...all, events: false });
      expect(await repo.followers("inch", "events")).toEqual([AOIFE]);
      expect(await repo.followers("inch", "comments")).toEqual([AOIFE, CIAN]);
      await repo.setTopics(CIAN, all);
      expect(await repo.followers("keel", "events")).toEqual([CIAN]);
    });

    it("folds comments at a spot into one row until it is read", async () => {
      await add({ kind: "comments", ...said("c1") });
      await add({ ...said("c0") });
      await add({ kind: "comments", ...said("c2", NIAMH) });
      await add({ userId: CIAN, kind: "comments", ...said("c2", NIAMH) });
      const [spot, reply] = await repo.list(AOIFE, 10);
      expect(spot).toMatchObject({ id: "n1", createdAt: at(3), unread: true });
      expect(spot.comments.map((c) => c.id)).toEqual(["c2", "c1"]);
      expect(reply.id).toBe("n2");
      expect(await repo.unread(AOIFE)).toBe(2);

      await repo.markRead(AOIFE, at(5), ["n1"]);
      expect(await repo.unread(AOIFE)).toBe(1);
      await add({ kind: "comments", ...said("c3") });
      expect((await repo.list(AOIFE, 10)).map((r) => r.id)).toEqual([
        "n5",
        "n1",
        "n2",
      ]);
      await repo.markRead(AOIFE, at(6));
      expect(await repo.unread(AOIFE)).toBe(0);
      expect(await repo.unread(CIAN)).toBe(1);
    });

    it("drops what was only of a comment that is gone, or of an event", async () => {
      await add({ kind: "comments", ...said("c1") });
      await add({ kind: "comments", ...said("c2") });
      await add({ ...said("c2") });
      await add({ kind: "event", on: { kind: "events", id: "e1" } });
      await repo.forgetComment("c2");
      const left = await repo.list(AOIFE, 10);
      expect(left.map((r) => r.id)).toEqual(["n4", "n1"]);
      expect(left[1].comments.map((c) => c.id)).toEqual(["c1"]);
      await repo.forgetSubject({ kind: "events", id: "e1" });
      await repo.remove(["n1"]);
      expect(await repo.list(AOIFE, 10)).toEqual([]);
      await add({ ...said("c5") });
      await repo.expire(at(30));
      expect(await repo.unread(AOIFE)).toBe(0);
    });

    it("gives what is due once, and nothing that has been read", async () => {
      await add({ ...said("c1"), pushAfter: at(10) });
      await add({ ...said("c2"), pushAfter: at(40) });
      await add({ ...said("c3"), pushAfter: at(10) });
      await add({ kind: "comments", ...said("c4") });
      await repo.markRead(AOIFE, at(5), ["n3"]);
      expect((await repo.takeDue(at(20))).map((r) => r.id)).toEqual(["n1"]);
      expect(await repo.takeDue(at(20))).toEqual([]);
      expect((await repo.takeDue(at(50))).map((r) => r.id)).toEqual(["n2"]);
    });

    it("sends to a browser for whoever signed in to it last", async () => {
      await repo.addTarget(AOIFE, target(1));
      await repo.addTarget(AOIFE, target(2));
      await repo.addTarget(CIAN, target(1));
      expect(await repo.targets(AOIFE)).toEqual([target(2)]);
      expect(await repo.targetOwner(target(1).endpoint)).toBe(CIAN);
      await repo.removeTarget(target(1).endpoint);
      expect(await repo.targetOwner(target(1).endpoint)).toBeNull();
    });

    it("keeps the first key it is given", async () => {
      expect(await repo.pushKey("one")).toBe("one");
      expect(await repo.pushKey("two")).toBe("one");
    });

    it("keeps nothing of somebody who leaves", async () => {
      await repo.setFavourites(AOIFE, ["inch"]);
      await repo.setTopics(AOIFE, {
        replies: false,
        events: true,
        comments: true,
      });
      await repo.addTarget(AOIFE, target(1));
      await add({ ...said("c1") });
      await repo.forget(AOIFE);
      expect(await repo.favourites(AOIFE)).toEqual([]);
      expect((await repo.topics(AOIFE)).replies).toBe(true);
      expect(await repo.targets(AOIFE)).toEqual([]);
      expect(await repo.list(AOIFE, 10)).toEqual([]);
    });
  });
}

contract("memory", async () => {
  const users = memoryUsersRepo();
  return { users, repo: memoryNotificationsRepo(users) };
});
contract("sqlite", async () => {
  const db = await freshDb();
  return { users: sqliteUsersRepo(db), repo: sqliteNotificationsRepo(db) };
});
