/**
 * Deleting an account, through the whole API: against the memory repos, and
 * against SQLite with the site's own schema.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { createApp, type AppDeps } from "../../market/api/src/app";
import { devVerifier } from "../../market/api/src/auth";
import { freshDb } from "../../market/api/src/db-node";
import { newId } from "../../market/api/src/ids";
import { memoryRepo } from "../../market/api/src/repo-memory";
import { sqliteRepo } from "../../market/api/src/repo-sqlite";
import { memoryRepo as memoryCommunityRepo } from "../../community/api/repo-memory";
import { sqliteRepo as sqliteCommunityRepo } from "../../community/api/repo-sqlite";
import { memoryCommentsRepo } from "../../comments/api/repo-memory";
import { sqliteCommentsRepo } from "../../comments/api/repo-sqlite";
import type { EventsRepo } from "../../events/api/repo";
import { memoryEventsRepo } from "../../events/api/repo-memory";
import { sqliteEventsRepo } from "../../events/api/repo-sqlite";
import type { FriendsRepo } from "../../friends/api/repo";
import { memoryFriendsRepo } from "../../friends/api/repo-memory";
import { sqliteFriendsRepo } from "../../friends/api/repo-sqlite";
import type { LostFoundRepo } from "../../lostfound/api/repo";
import { memoryLostFoundRepo } from "../../lostfound/api/repo-memory";
import { sqliteLostFoundRepo } from "../../lostfound/api/repo-sqlite";
import type { NotificationsRepo } from "../../notifications/api/repo";
import { memoryNotificationsRepo } from "../../notifications/api/repo-memory";
import { sqliteNotificationsRepo } from "../../notifications/api/repo-sqlite";
import type { SessionsRepo } from "../../sessions/api/repo";
import { memorySessionsRepo } from "../../sessions/api/repo-memory";
import { sqliteSessionsRepo } from "../../sessions/api/repo-sqlite";
import { devIdentity } from "./identity";
import { memoryUsersRepo } from "./repo-memory";
import { sqliteUsersRepo } from "./repo-sqlite";
import type { UsersRepo } from "./repo";
import { memoryRidersRepo, type RidersRepo } from "./riders";
import { sqliteRidersRepo } from "./riders-sqlite";

interface Backend extends Pick<AppDeps, "repo" | "community" | "comments"> {
  users: UsersRepo;
  riders: RidersRepo;
  /** The words of a comment in the store, a removed one's too. */
  storedComment(id: string): Promise<string | null>;
  lostFound: LostFoundRepo;
  events: EventsRepo;
  sessions: SessionsRepo;
  friends: FriendsRepo;
  notifications: NotificationsRepo;
}

/** The comments of one spot. */
const COMMENTS = "/comments/spots/dollymount";

const LISTING = {
  title: "5m wing, one season",
  description: "Small repair at the tip.",
  category: "wing",
  condition: "good",
  priceCents: 45000,
  currency: "EUR",
  county: "Dublin",
  town: "Clontarf",
};

function contract(name: string, make: () => Promise<Backend>) {
  describe(name, () => {
    let backend: Backend;
    beforeAll(async () => {
      backend = await make();
    });

    /** The app, and what it asked the world outside to delete. */
    function open(removal: "works" | "fails once" | "none" = "works") {
      const photos: string[] = [];
      const identities: string[] = [];
      let fail = removal === "fails once";
      const app = createApp({
        ...backend,
        lostFound: { repo: backend.lostFound },
        events: { repo: backend.events },
        sessions: { repo: backend.sessions },
        friends: { repo: backend.friends },
        notifications: { repo: backend.notifications },
        people: {
          users: backend.users,
          identity: devIdentity(),
          removeIdentity:
            removal === "none"
              ? null
              : async (id) => {
                  if (fail) {
                    fail = false;
                    throw new Error("The provider is down");
                  }
                  identities.push(id);
                },
        },
        storage: {
          keyFor: (user: string, _type: string, prefix = "market") =>
            `${prefix}/${user}/${newId()}.jpg`,
          publicUrl: (key: string) => `https://cdn.test/${key}`,
          presign: async () => ({}) as never,
          delete: async (key: string) => void photos.push(key),
        } as never,
        verify: devVerifier(),
        storagePrefix: "market",
        corsOrigins: "*",
        authMode: "dev",
        limiter: { take: () => {} },
      });
      const call = async (
        method: string,
        path: string,
        user?: string,
        body?: unknown,
      ) => {
        const res = await app.request(`/api${path}`, {
          method,
          headers: {
            ...(body ? { "Content-Type": "application/json" } : {}),
            ...(user ? { Authorization: `Bearer dev:${user}` } : {}),
          },
          body: body ? JSON.stringify(body) : undefined,
        });
        const text = await res.text();
        return { status: res.status, body: text ? JSON.parse(text) : null };
      };
      return { call, photos, identities };
    }

    it("deletes the person everywhere, and leaves their words to a former member", async () => {
      const { call, photos, identities } = open();
      const me = {
        displayName: "Aoife Kelly",
        handle: "aoife-k",
        county: "Dublin",
        bio: "Dollymount most days.",
        contactEmail: "aoife@example.com",
        wings: "4 and 5 m",
      };
      expect((await call("PUT", "/me", "aoife", me)).status).toBe(200);
      const at = "2026-10-18T10:00:00.000Z";
      await call("PUT", "/me/rider", "aoife", {
        customStars: null,
        updatedAt: at,
      });
      const listingKey = `market/dev_aoife/${newId()}.jpg`;
      const listing = await call("POST", "/market/listings", "aoife", {
        ...LISTING,
        photos: [{ key: listingKey, width: 10, height: 10 }],
      });
      expect(listing.status).toBe(201);
      // A report they sent on someone else's ad, with words of their own.
      await call("PUT", "/me", "brian", {
        displayName: "Brian",
        contactEmail: "brian@example.com",
      });
      const theirs = await call("POST", "/market/listings", "brian", {
        ...LISTING,
        photos: [
          { key: `market/dev_brian/${newId()}.jpg`, width: 10, height: 10 },
        ],
      });
      expect(theirs.status).toBe(201);
      const reported = await call(
        "POST",
        `/market/listings/${theirs.body.id}/report`,
        "aoife",
        { reason: "other", note: "He lives beside Kelly" },
      );
      expect(reported.status).toBeLessThan(300);
      const messageKey = `community/dev_aoife/${newId()}.jpg`;
      const thread = await call(
        "POST",
        "/community/channels/wings/threads",
        "aoife",
        {
          title: "Is a 4m enough?",
          body: "For seventy kilos.",
          photoKeys: [messageKey],
        },
      );
      expect(thread.status).toBe(201);
      const second = await call(
        "POST",
        `/community/threads/${thread.body.id}/messages`,
        "aoife",
        { body: "My number is private" },
      );
      expect(second.status).toBe(201);
      await call("DELETE", `/community/messages/${second.body.id}`, "aoife");
      await call("PUT", "/community/channels/wings/follow", "aoife", {
        on: true,
      });
      const reply = await call(
        "POST",
        `/community/threads/${thread.body.id}/messages`,
        "brian",
        { body: "Plenty." },
      );
      expect(reply.status).toBe(201);
      const foundKey = `lost-found/dev_aoife/${newId()}.jpg`;
      await backend.lostFound.add({
        id: newId(),
        kind: "found",
        item: "wing",
        spotId: "keel",
        from: "2026-10-18",
        to: "2026-10-18",
        hidden: true,
        details: "Red, 5 m",
        photoKey: foundKey,
        authorId: "dev_aoife",
      });
      const longAgo = new Date(0);
      await backend.sessions.add(
        {
          id: newId(),
          userId: "dev_aoife",
          day: "2026-10-18",
          km: 12,
          minutes: 60,
          topKnots: 20,
          jibes: 9,
          published: true,
          sketch: "M0 0L9 9",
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
        },
        { since: longAgo, most: 3 },
      );
      expect(await backend.sessions.onMap(longAgo, 9)).toHaveLength(1);
      const linkedAt = new Date("2026-10-18T12:00:00Z");
      const code = newId();
      await backend.sessions.addWatch(
        {
          id: newId(),
          secretHash: code,
          code,
          codeUntil: new Date("2026-10-18T12:15:00Z"),
        },
        linkedAt,
      );
      expect(
        await backend.sessions.linkWatch(code, "dev_aoife", linkedAt),
      ).toBe(true);
      const eventKey = `events/dev_aoife/${newId()}.jpg`;
      await backend.events.add({
        id: newId(),
        kind: "cleanup",
        title: "Beach clean",
        spotId: "keel",
        day: "2026-10-18",
        from: "10:00",
        to: "12:00",
        by: null,
        details: "",
        photoKey: eventKey,
        authorId: "dev_aoife",
      });
      await call("GET", "/me", "brian");
      await backend.friends.add("dev_brian", "dev_aoife");
      await backend.friends.add("dev_aoife", "dev_brian");
      await backend.notifications.setFavourites("dev_aoife", ["keel"]);
      const phone = {
        endpoint: "https://fcm.googleapis.com/fcm/send/1",
        keys: { p256dh: "p", auth: "a" },
      };
      await backend.notifications.addTarget("dev_aoife", phone);
      const { code: link } = await backend.friends.settings(
        "dev_aoife",
        newId(),
      );
      const followers = async () =>
        (await call("GET", "/community/channels")).body.channels.find(
          (c: { slug: string }) => c.slug === "wings",
        ).followerCount;
      expect(await followers()).toBe(1);
      const members = async () =>
        (await call("GET", "/community/meta")).body.memberCount;
      const before = await members();

      expect((await call("DELETE", "/me")).status).toBe(401);
      expect((await call("DELETE", "/me", "aoife")).status).toBe(204);

      expect(identities).toEqual(["dev_aoife"]);
      expect(photos.sort()).toEqual(
        [messageKey, listingKey, foundKey, eventKey].sort(),
      );
      expect(await members()).toBe(before - 1);
      expect(await followers()).toBe(0);
      expect(await backend.lostFound.byAuthor("dev_aoife")).toEqual([]);
      expect(
        await backend.events.list({
          from: "2026-10-18",
          to: "2026-10-18",
          limit: 9,
        }),
      ).toEqual([]);
      expect(await backend.sessions.onMap(longAgo, 9)).toEqual([]);
      expect(await backend.sessions.watch(code)).toBeNull();
      expect(await backend.notifications.favourites("dev_aoife")).toEqual([]);
      expect(await backend.notifications.targets("dev_aoife")).toEqual([]);
      expect(await backend.friends.has("dev_brian", "dev_aoife")).toBe(false);
      expect(await backend.friends.has("dev_aoife", "dev_brian")).toBe(false);
      expect((await call("GET", `/friends/links/${link}`)).status).toBe(404);
      expect((await call("GET", "/community/members/aoife-k")).status).toBe(
        404,
      );
      expect(
        (await call("GET", `/market/listings/${listing.body.id}`)).status,
      ).toBe(404);
      expect(await backend.riders.get("dev_aoife")).toEqual({
        customStars: null,
        updatedAt: null,
      });

      // Even what staff can read holds nothing of who they were.
      const view = await call(
        "GET",
        `/community/threads/${thread.body.id}`,
        "brian",
      );
      expect(view.body.opening).toMatchObject({
        body: "For seventy kilos.",
        photos: [],
        author: { displayName: "Former member", avatarUrl: null },
      });
      const row = await backend.users.getUser("dev_aoife");
      expect(JSON.stringify([row, view.body])).not.toMatch(
        /Kelly|aoife-k|example\.com|Dollymount|4 and 5/,
      );
      const messages = await backend.community.listMessages(
        thread.body.id,
        { after: -1 },
        null,
      );
      expect(JSON.stringify(messages)).not.toContain("My number");

      // The report still counts, without the words.
      const reports = (await backend.repo.openReports()).flatMap(
        (listing) => listing.reports,
      );
      expect(reports).toMatchObject([
        { note: null, reporter: { displayName: "Former member" } },
      ]);

      // The session that is left is nobody's, and makes no new row.
      expect((await call("GET", "/me", "aoife")).status).toBe(401);
      expect(
        (
          await call(
            "POST",
            `/community/threads/${thread.body.id}/messages`,
            "aoife",
            { body: "Still here" },
          )
        ).status,
      ).toBe(401);
      // The handle is free again, and nobody else was touched.
      expect(
        (
          await call("PUT", "/me", "brian", {
            displayName: "Brian",
            handle: "aoife-k",
          })
        ).status,
      ).toBe(200);
    });

    it("keeps their spot comments as a former member's, without the removed words", async () => {
      const { call } = open();
      await call("PUT", "/me", "fionn", { displayName: "Fionn Daly" });
      const say = async (body: string) => {
        const said = await call("POST", COMMENTS, "fionn", { body });
        expect(said.status).toBe(201);
        return said.body.id as string;
      };
      const up = await say("Park at the north end");
      const down = await say("Ring me at home");
      expect((await call("DELETE", `/comments/${down}`, "fionn")).status).toBe(
        204,
      );
      expect((await call("DELETE", "/me", "fionn")).status).toBe(204);
      const { comments } = (await call("GET", COMMENTS)).body;
      expect(comments).toMatchObject([
        {
          id: up,
          body: "Park at the north end",
          author: { displayName: "Former member" },
        },
      ]);
      expect(await backend.storedComment(down)).toBe("");
    });

    it("is finished by asking again when the sign-in could not be deleted", async () => {
      const { call, identities } = open("fails once");
      await call("GET", "/me", "ciara");
      const first = await call("DELETE", "/me", "ciara");
      expect([first.status, first.body.error]).toEqual([502, "identity"]);
      expect(await backend.users.isForgotten("dev_ciara")).toBe(true);
      expect((await call("DELETE", "/me", "ciara")).status).toBe(204);
      expect(identities).toEqual(["dev_ciara"]);
    });

    it("touches nothing where the sign-in cannot be deleted at all", async () => {
      const { call } = open("none");
      await call("GET", "/me", "donal");
      expect((await call("DELETE", "/me", "donal")).status).toBe(503);
      expect((await call("GET", "/me", "donal")).body.displayName).toBe(
        "donal",
      );
    });

    it("lets a suspended member leave", async () => {
      const { call } = open();
      await call("GET", "/me", "eoin");
      await backend.users.setSuspendedUntil(
        "dev_eoin",
        new Date("2099-01-01T00:00:00Z"),
      );
      expect((await call("DELETE", "/me", "eoin")).status).toBe(204);
    });
  });
}

contract("memory repos", async () => {
  const users = memoryUsersRepo();
  const comments = memoryCommentsRepo(users);
  return {
    users,
    comments: { repo: comments, limiter: { take: () => {} } },
    storedComment: async (id) => comments.peek(id),
    riders: memoryRidersRepo(users),
    repo: memoryRepo(users),
    community: memoryCommunityRepo(users),
    lostFound: memoryLostFoundRepo(users),
    events: memoryEventsRepo(users),
    sessions: memorySessionsRepo(users),
    friends: memoryFriendsRepo(users),
    notifications: memoryNotificationsRepo(users),
  };
});

contract("SQLite", async () => {
  const sql = await freshDb();
  return {
    comments: { repo: sqliteCommentsRepo(sql), limiter: { take: () => {} } },
    storedComment: async (id) => {
      const [row] = await sql<{ body: string }[]>`
        select body from comments where id = ${id}`;
      return row?.body ?? null;
    },
    users: sqliteUsersRepo(sql),
    riders: sqliteRidersRepo(sql),
    repo: sqliteRepo(sql),
    community: sqliteCommunityRepo(sql),
    lostFound: sqliteLostFoundRepo(sql),
    events: sqliteEventsRepo(sql),
    sessions: sqliteSessionsRepo(sql),
    friends: sqliteFriendsRepo(sql),
    notifications: sqliteNotificationsRepo(sql),
  };
});
