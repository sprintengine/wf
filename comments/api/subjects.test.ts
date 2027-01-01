/** Whoever can see a thing can read and write its comments, and nobody else. */
import { describe, expect, it } from "vitest";
import { memoryRepo as memoryCommunityRepo } from "../../community/api/repo-memory";
import { memoryEventsRepo } from "../../events/api/repo-memory";
import { memoryLostFoundRepo } from "../../lostfound/api/repo-memory";
import { createApp } from "../../market/api/src/app";
import { devVerifier } from "../../market/api/src/auth";
import type { Features } from "../../market/api/src/env";
import { newId } from "../../market/api/src/ids";
import { memoryRepo } from "../../market/api/src/repo-memory";
import type { Storage } from "../../market/api/src/storage";
import { memorySessionsRepo } from "../../sessions/api/repo-memory";
import { devIdentity } from "../../site/api/identity";
import { memoryUsersRepo } from "../../site/api/repo-memory";
import type {
  Comment,
  CommentsOn,
  CommentsPage,
  MentionList,
} from "../shared/types";
import { memoryCommentsRepo } from "./repo-memory";

async function harness(features: Partial<Features> = {}) {
  const users = memoryUsersRepo();
  for (const handle of ["aoife", "cian", "niamh", "sorcha"])
    await users.insertUser({
      id: `dev_${handle}`,
      handle,
      displayName: handle,
      avatarUrl: null,
    });
  users.peek("dev_sorcha")!.role = "staff";
  const limiter = { take: () => {} };
  const events = memoryEventsRepo(users);
  const sessions = memorySessionsRepo(users);
  const lostFound = memoryLostFoundRepo(users);
  const market = memoryRepo(users);
  const app = createApp({
    repo: market,
    community: memoryCommunityRepo(users),
    comments: { repo: memoryCommentsRepo(users), limiter },
    events: { repo: events },
    sessions: { repo: sessions },
    lostFound: { repo: lostFound },
    people: { users, identity: devIdentity() },
    storage: {} as Storage,
    verify: devVerifier(),
    storagePrefix: "market",
    corsOrigins: "*",
    authMode: "dev",
    features,
  });
  const call = (method: string, path: string, user?: string, body?: object) =>
    app.request(`/api/comments${path}`, {
      method,
      headers: {
        ...(user ? { Authorization: `Bearer dev:${user}` } : {}),
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      body: body && JSON.stringify(body),
    });
  const path = ({ kind, id }: CommentsOn) => `/${kind}/${id}`;
  return {
    events,
    sessions,
    lostFound,
    market,
    users,
    call,
    /** Who of a visitor, the author, another member and the team can read them. */
    async readers(on: CommentsOn) {
      const names = ["visitor", "aoife", "cian", "sorcha"];
      const answers = await Promise.all(
        names.map((name) =>
          call("GET", path(on), name === "visitor" ? undefined : name),
        ),
      );
      return names.filter((_, i) => answers[i].status === 200);
    },
    say: async (on: CommentsOn, user = "cian") =>
      (await call("POST", path(on), user, { body: "Hello" })).status,
  };
}
type Harness = Awaited<ReturnType<typeof harness>>;

const event = async (t: Harness): Promise<CommentsOn> => {
  const { id } = await t.events.add({
    id: newId(),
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
  return { kind: "events", id };
};
let minutes = 0;
const activity = async (
  t: Harness,
  published: boolean,
  onMap: boolean,
): Promise<CommentsOn> => {
  const row = await t.sessions.add(
    {
      id: newId(),
      userId: "dev_aoife",
      day: "2025-12-31",
      km: 12.5,
      // Far enough apart that none is taken for another.
      minutes: 60 + 10 * minutes++,
      topKnots: 19.5,
      jibes: null,
      published,
      at: [-6.13, 53.35],
      sketch: "M0 0L9 9",
      lines: [],
    },
    onMap ? { since: new Date(0), most: 9 } : null,
  );
  if (typeof row === "string") throw new Error(row);
  return { kind: "activities", id: row.id };
};
const lost = async (t: Harness): Promise<CommentsOn> => {
  const { id } = await t.lostFound.add({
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
  });
  return { kind: "lost-found", id };
};
const listing = async (t: Harness): Promise<CommentsOn> => {
  const id = newId();
  await t.market.createListing(
    id,
    "dev_aoife",
    {
      title: "Five metre wing",
      description: "Two seasons of use.",
      category: "wing",
      condition: "good",
      priceCents: 50000,
      currency: "EUR",
      county: "Kerry",
    },
    [],
  );
  return { kind: "listings", id };
};
const EVERYONE = ["visitor", "aoife", "cian", "sorcha"];

describe("comments on", () => {
  it("an event are everyone's, and gone with it", async () => {
    const t = await harness();
    const on = await event(t);
    expect(await t.say(on)).toBe(201);
    expect(await t.readers(on)).toEqual(EVERYONE);
    await t.events.remove(on.id);
    expect(await t.readers(on)).toEqual([]);
    expect(await t.say(on)).toBe(404);
  });

  it("an activity are for whoever the activity is for", async () => {
    const t = await harness();
    expect(await t.readers(await activity(t, false, true))).toEqual(EVERYONE);
    const published = await activity(t, true, false);
    expect(await t.readers(published)).toEqual(["aoife", "cian", "sorcha"]);
    const own = await activity(t, false, false);
    expect(await t.readers(own)).toEqual(["aoife", "sorcha"]);
    expect(await t.say(own)).toBe(404);
    expect(await t.say(own, "aoife")).toBe(201);
  });

  it("a lost or found thing are everyone's until it is settled", async () => {
    const t = await harness();
    const on = await lost(t);
    expect(await t.readers(on)).toEqual(EVERYONE);
    const answer = await t.lostFound.answer({
      id: newId(),
      reportId: on.id,
      authorId: "dev_cian",
      message: "Mine",
      email: "cian@example.com",
    });
    await t.lostFound.accept(answer!.id, "aoife@example.com");
    expect(await t.readers(on)).toEqual(["aoife", "cian", "sorcha"]);
    expect(await t.say(on, "niamh")).toBe(404);
  });

  it("a listing go when the listing does", async () => {
    const t = await harness();
    const on = await listing(t);
    expect(await t.readers(on)).toEqual(EVERYONE);
    await t.market.setListingStatus(on.id, "removed");
    expect(await t.readers(on)).toEqual(["aoife", "sorcha"]);
  });

  it("nothing in a section that is switched off, or that is not a kind", async () => {
    const t = await harness({ events: false });
    expect(await t.readers(await event(t))).toEqual([]);
    expect((await t.call("GET", "/riders/aoife")).status).toBe(404);
  });

  it("each thing are its own, and the team is told where a reported one is", async () => {
    const t = await harness();
    const [a, b] = [await event(t), await listing(t)];
    await t.say(a);
    const read = async (on: CommentsOn) =>
      (await (
        await t.call("GET", `/${on.kind}/${on.id}`, "sorcha")
      ).json()) as CommentsPage;
    expect((await read(b)).count).toBe(0);
    const { comments } = await read(a);
    await t.call("POST", `/${comments[0].id}/report`, "niamh");
    expect((await read(b)).reported).toEqual([
      { name: "Beach clean", href: `/event/${a.id}`, count: 1 },
    ]);
  });
});

describe("naming things in a comment", () => {
  const post = async (t: Harness, user: string, body: string) => {
    const res = await t.call("POST", "/spots/brandon", user, { body });
    return { status: res.status, comment: (await res.json()) as Comment };
  };
  const seenBy = async (t: Harness, user?: string) => {
    const res = await t.call("GET", "/spots/brandon", user);
    return ((await res.json()) as CommentsPage).comments[0];
  };
  const named = ({ body, mentions = [] }: Comment) =>
    mentions.map(({ at, length, href }) => [body.slice(at, at + length), href]);
  const DAY = "Dollymount, Wed 31 Dec";

  it("links an event and a spot, by their names as they are", async () => {
    const t = await harness();
    const { id } = await event(t);
    const { status, comment } = await post(
      t,
      "cian",
      `  Going to <@events:${id}> at <@spots:brandon>!`,
    );
    expect(status).toBe(201);
    expect(comment.body).toBe("Going to Beach clean at Brandon Bay!");
    expect(named(comment)).toEqual([
      ["Beach clean", `/event/${id}`],
      ["Brandon Bay", "/spot/brandon"],
    ]);
    await t.events.remove(id);
    expect(named(await seenBy(t))[0]).toEqual(["an event that’s gone", null]);
  });

  it("shows an activity only to whoever could open it", async () => {
    const t = await harness();
    const { id } = await activity(t, false, false);
    expect((await post(t, "aoife", `Mine: <@activities:${id}>`)).status).toBe(
      201,
    );
    const hidden = ["an activity you can’t open", null];
    expect(named(await seenBy(t, "aoife"))).toEqual([
      [DAY, `/dashboard?activity=${id}`],
    ]);
    for (const other of ["cian", undefined])
      expect(named(await seenBy(t, other))).toEqual([hidden]);

    await t.sessions.setPublished(id, true);
    const page = `/riders/aoife?activity=${id}`;
    expect(named(await seenBy(t, "cian"))).toEqual([[DAY, page]]);
    expect(named(await seenBy(t))).toEqual([["an activity for members", page]]);

    await t.sessions.remove(id);
    expect(named(await seenBy(t, "aoife"))).toEqual([hidden]);
  });

  it("refuses what its writer can't see or what is not there", async () => {
    const t = await harness();
    const { id } = await activity(t, false, false);
    for (const mark of [
      `activities:${id}`,
      `events:${newId()}`,
      // An account's id, a member who has shown nothing of theirs, and nobody.
      "riders:dev_aoife",
      "riders:aoife",
      "riders:nobody",
      `authors:${newId()}`,
    ])
      expect((await post(t, "cian", `<@${mark}>`)).status, mark).toBe(400);
    expect((await post(t, "cian", "<@nobody:here>")).comment.body).toBe(
      "<@nobody:here>",
    );
    const many = "<@spots:brandon> ".repeat(11);
    expect((await post(t, "cian", many)).status).toBe(400);
  });

  it("names active members and whoever wrote here, and never their ids", async () => {
    const t = await harness();
    await activity(t, true, false);
    const { comment: first } = await post(t, "niamh", "Hello");
    const { comment } = await post(
      t,
      "cian",
      `<@riders:aoife> and <@authors:${first.id}>`,
    );
    expect(named(comment)).toEqual([
      ["aoife", "/riders/aoife"],
      ["niamh", "/riders/niamh"],
    ]);
    expect(JSON.stringify(comment)).not.toContain("dev_");
    // One who has only commented can be named.
    const wrote = await post(t, "cian", "Hi <@riders:niamh>");
    expect(named(wrote.comment)).toEqual([["niamh", "/riders/niamh"]]);
    // A comment somewhere else names nobody here.
    const elsewhere = await t.call("POST", "/spots/tramore", "cian", {
      body: `<@authors:${first.id}>`,
    });
    expect(elsewhere.status).toBe(400);
  });

  it("links a name to its page while there is one to open, the reader's own among them", async () => {
    const t = await harness();
    const { comment: first } = await post(t, "niamh", "Hello");
    expect(first.author.href).toBe("/riders/niamh");
    await post(t, "cian", "Hi <@riders:niamh>");
    await t.call("DELETE", `/${first.id}`, "niamh");
    // She has nothing here now, so only she is told of her page.
    const hers = ["niamh", "/riders/niamh"];
    expect(named(await seenBy(t, "niamh"))).toEqual([hers]);
    for (const other of ["cian", undefined]) {
      const seen = await seenBy(t, other);
      expect(named(seen)).toEqual([["niamh", null]]);
      expect(seen.author.href).toBe("/riders/cian");
    }
    await t.users.forgetUser("dev_cian");
    expect((await seenBy(t, "niamh")).author.href).toBeNull();

    const off = await harness({ sessions: false });
    const { comment } = await post(off, "niamh", "Hello");
    expect(comment.author.href).toBeNull();
  });

  it("offers the reader's own, what is coming up, spots and riders", async () => {
    const t = await harness();
    const mine = await activity(t, false, false);
    const { id } = await t.events.add({
      ...(await t.events.get((await event(t)).id))!,
      id: newId(),
      day: new Date(Date.now() + 5 * 86400e3).toISOString().slice(0, 10),
    });
    expect((await t.call("GET", "/mentions")).status).toBe(401);
    const list = async (user: string) =>
      ((await (await t.call("GET", "/mentions", user)).json()) as MentionList)
        .items;
    const own = await list("aoife");
    expect(own[0]).toEqual({
      kind: "activities",
      id: mine.id,
      name: DAY,
      detail: "12.5 km",
      hidden: true,
    });
    expect(own.find((i) => i.kind === "events")?.id).toBe(id);
    const others = await list("cian");
    expect(others.map((i) => i.kind)).not.toContain("activities");
    expect(JSON.stringify(await list("cian"))).not.toContain("dev_");
  });

  it("offers riders who have published, commented or added an event, and no other", async () => {
    const t = await harness();
    const riders = async (user = "sorcha") =>
      (
        (await (await t.call("GET", "/mentions", user)).json()) as MentionList
      ).items.flatMap((i) => (i.kind === "riders" ? [i.id] : []));
    const { id } = await activity(t, false, false);
    expect(await riders()).toEqual([]);
    const { id: added } = await event(t);
    expect(await riders()).toEqual(["aoife"]);
    expect(await riders("aoife")).toEqual([]);
    await t.events.remove(added);
    expect(await riders()).toEqual([]);

    const { comment } = await post(t, "niamh", "Hello");
    await t.sessions.setPublished(id, true);
    expect(await riders()).toEqual(["aoife", "niamh"]);
    await t.call("DELETE", `/${comment.id}`, "niamh");
    expect(await riders()).toEqual(["aoife"]);
  });
});
