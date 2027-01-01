import { expect, irishDay, test, type Crowd, type Member } from "./fixtures";
import { ride, track } from "./rides";
import { STAFF } from "../community/people";
import type { Notification, Thread } from "../../community/shared/types";
import type { MapEvent } from "../../events/shared/types";

/**
 * A weekend on the site, with thirty members using all of it at the same time.
 * Everybody's part is counted here as it is done, and what the site then says
 * is held to that count: at once, after a restart, and a day later.
 */
const NAMES = (
  "aoife cian niamh oisin saoirse fionn roisin conor maeve declan orla ronan " +
  "ciara eoin grainne padraig sinead tadhg una brendan clodagh dara emer " +
  "fergal gobnait iarla kathleen lorcan muireann nollaig"
).split(" ");
const SPOTS = ["dollymount", "brandon", "keel"];
const together = <T, R>(all: readonly T[], work: (one: T, i: number) => R) =>
  Promise.all(all.map(work));
const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** Everything a reader, two members and the team can see of it all. */
async function everything(crowd: Crowd, ids: Record<string, string[]>) {
  const seen: Record<string, unknown> = {};
  const from = irishDay(-10);
  const to = irishDay(30);
  const open = [
    `/events?from=${from}&to=${to}`,
    "/community/feed",
    "/community/meta",
    "/community/search?q=causeway",
    "/market/listings",
    "/market/listings?q=wing&sort=price-asc",
    "/lost-found",
    "/lost-found/map",
    "/sessions",
    ...SPOTS.map((spot) => `/comments/spots/${spot}`),
    ...ids.events.flatMap((id) => [`/events/${id}`, `/comments/events/${id}`]),
    ...ids.threads.map((id) => `/community/threads/${id}`),
    ...ids.listings.map((id) => `/market/listings/${id}`),
    ...NAMES.slice(0, 5).flatMap((name) => [
      `/community/members/${name}`,
      `/market/sellers/dev_${name}`,
    ]),
  ];
  const own = [
    "/me",
    "/market/me",
    "/community/notifications",
    "/community/feed?tab=following",
    "/lost-found/mine",
    "/sessions/mine",
    "/friends",
    "/sessions/leaderboards?period=all",
    `/events?from=${from}&to=${to}`,
  ];
  for (const path of open) seen[path] = await crowd.read(path);
  for (const name of [...NAMES.slice(0, 3), STAFF])
    for (const path of own)
      seen[`${name} ${path}`] = await crowd.member(name).get(path);
  return seen;
}

test("thirty members spend a weekend on the site", async ({ crowd, world }) => {
  test.setTimeout(180_000);
  const people = NAMES.map((name) => crowd.member(name));
  const staff = crowd.member(STAFF);
  await staff.get("/me");

  await test.step("they all arrive at once, some of them on two devices", async () => {
    const twice = [...people, ...people];
    const rows = await together(twice, (one) => one.get("/me"));
    expect(new Set(rows.map((row) => row.handle)).size).toBe(NAMES.length);
    // Three more have the same nickname, near enough, and arrive together.
    const same = await together(["Aoife", "AOIFE", "aoifE"], (name) =>
      crowd.member(name).get("/me"),
    );
    expect(same.map((row) => row.handle).sort()).toEqual([
      "aoife-2",
      "aoife-3",
      "aoife-4",
    ]);
    const { memberCount } = await crowd.read("/community/meta");
    expect(memberCount).toBe(NAMES.length + 4);
  });

  const events = await test.step("three put events on the map", () =>
    together(people.slice(0, 3), async (one, i) =>
      one.ask<MapEvent>(201, "POST", "/events", {
        kind: "session",
        title: `Session ${i}`,
        spotId: SPOTS[i],
        day: irishDay(1),
        from: "10:00",
        to: "12:00",
        by: null,
        details: "Bring a spare leash.",
        photoKey: await one.upload("events", i),
      }),
    ));
  const goers = people.slice(3);
  const eventOf = (i: number) => events[i % events.length];

  await test.step("the rest say they are going, some twice, and one changes their mind", async () => {
    await together([...goers.keys(), ...goers.keys()], (i) =>
      goers[i].ask(204, "PUT", `/events/${eventOf(i).id}/going`),
    );
    await goers[0].ask(204, "DELETE", `/events/${events[0].id}/going`);
    await together(events, async ({ id }, i) => {
      const now = await crowd.read<MapEvent>(`/events/${id}`);
      expect(now.going).toBe(9 - (i === 0 ? 1 : 0));
      expect(now.iAmGoing).toBe(false);
    });
  });

  await test.step("they add their photos, all at once", async () => {
    const adding = goers.slice(3, 15);
    await together(adding, async (one, i) => {
      const photoKeys = [
        await one.upload("events", i),
        await one.upload("events", i + 1),
      ];
      const now = await one.ask<MapEvent>(
        201,
        "POST",
        `/events/${eventOf(i).id}/photos`,
        { photoKeys },
      );
      expect(now.photos.filter((p) => p.mine)).toHaveLength(2);
    });
    // Whoever changed their mind may not, nor may anyone use another's.
    const theirs = await goers[0].upload("events");
    for (const [status, by] of [
      [403, goers[0]],
      [400, goers[3]],
    ] as const)
      await by.ask(status, "POST", `/events/${events[0].id}/photos`, {
        photoKeys: [theirs],
      });
    // They go after all, and it is theirs to add.
    await goers[0].ask(204, "PUT", `/events/${events[0].id}/going`);
    await goers[0].ask(201, "POST", `/events/${events[0].id}/photos`, {
      photoKeys: [theirs],
    });
    const first = await crowd.read<MapEvent>(`/events/${events[0].id}`);
    expect(first.photos).toHaveLength(9);
    for (const { url } of first.photos) {
      const got = await world.fetch(url);
      expect(got.status).toBe(200);
      expect(got.headers.get("content-type")).toBe("image/png");
      expect((await got.arrayBuffer()).byteLength).toBeGreaterThan(1000);
    }
    // The organiser takes one down, and it is gone from the bucket too.
    const [gone] = first.photos;
    await goers[4].ask(
      403,
      "DELETE",
      `/events/${events[0].id}/photos/${gone.id}`,
    );
    await people[0].ask(
      204,
      "DELETE",
      `/events/${events[0].id}/photos/${gone.id}`,
    );
    expect((await world.fetch(gone.url)).status).toBe(404);
  });

  await test.step("everybody comments, on the events and at the spots", async () => {
    await together(people, (one, i) =>
      one.comment(`events/${eventOf(0).id}`, `See you there, says ${i}`),
    );
    const on = `/comments/events/${events[0].id}`;
    const newest = await crowd.read(on);
    expect(newest).toMatchObject({ count: 30, more: true });
    const older = await crowd.read(`${on}?before=${newest.comments.at(-1).id}`);
    expect(older.more).toBe(false);
    const all = [...newest.comments, ...older.comments];
    expect(new Set(all.map((c) => c.body)).size).toBe(30);
    // Too fast for one person, and said so.
    await people[0].ask(429, "POST", on, { body: "And another thing" });
    await pause(3100);
    await together(people, (one, i) =>
      one.comment(`spots/${SPOTS[i % 3]}`, `Shallow at low water, says ${i}`),
    );
    for (const spot of SPOTS)
      expect((await crowd.read(`/comments/spots/${spot}`)).count).toBe(10);
  });

  const threads = await test.step("six start a thread, with a photo", () =>
    together(people.slice(0, 6), async (one, i) =>
      one.thread(
        ["general", "technique"][i % 2],
        `Thread ${i} about the causeway`,
        "Is it **rideable** at low water?",
        { photoKeys: [await one.upload("community", i)] },
      ),
    ));
  const talkers = people.slice(6);

  await test.step("the others reply, at once, and are replied to", async () => {
    const replies = await together(talkers, (one, i) =>
      one.reply(threads[i % 6].id, `Yes, on the flood, says ${i}`),
    );
    for (const thread of threads) {
      const seqs = replies
        .filter((r) => r.threadId === thread.id)
        .map((r) => r.seq);
      expect(seqs.sort()).toEqual([1, 2, 3, 4]);
    }
    await pause(3100);
    await together(threads, (thread, i) =>
      people[i].reply(thread.id, "Thanks, that is a help.", {
        replyToId: replies[i].id,
      }),
    );
    // A reply to a message of another thread is nobody's.
    await people[7].ask(
      400,
      "POST",
      `/community/threads/${threads[0].id}/messages`,
      { body: "Here", replyToId: replies[1].id },
    );
    const view = await crowd.read(`/community/threads/${threads[0].id}`);
    expect(view.messages.items).toHaveLength(6);
    expect(view.messages.items.at(-1).replyTo.id).toBe(replies[0].id);
    expect(view.thread).toMatchObject({ replyCount: 5, participantCount: 5 });

    // Everybody likes the first answer, and four of them then do not.
    await together(people, (one) =>
      one.ask(
        200,
        "PUT",
        `/community/messages/${replies[0].id}/reactions/${encodeURIComponent("🤙")}`,
        { on: true },
      ),
    );
    await together(people.slice(0, 4), (one) =>
      one.ask(
        200,
        "PUT",
        `/community/messages/${replies[0].id}/reactions/${encodeURIComponent("🤙")}`,
        { on: false },
      ),
    );
    const again = await crowd.read(`/community/threads/${threads[0].id}`);
    expect(
      again.messages.items.find((m: { id: string }) => m.id === replies[0].id)
        .reactions,
    ).toEqual({ "🤙": 26 });

    // The bells: one row a thread, with as much in it as was said since.
    const bell = async (one: Member) =>
      (await one.get<{ items: Notification[] }>("/community/notifications"))
        .items;
    for (const one of people.slice(0, 6)) {
      const rows = await bell(one);
      expect(rows.filter((n) => n.kind === "reply")).toMatchObject([
        { count: 4, actorCount: 4 },
      ]);
      expect((await one.get("/community/notifications/count")).count).toBe(1);
    }
    for (const [i, one] of talkers.entries()) {
      const since = 5 - replies[i].seq;
      const [row] = (await bell(one)).filter((n) => n.kind === "reply");
      expect(row.count, `${one.name}'s bell`).toBe(since);
    }
    await people[0].ask(200, "PUT", "/community/notifications/read", {
      all: true,
    });
    expect((await people[0].get("/community/notifications/count")).count).toBe(
      0,
    );
    const { items } = await crowd.read<{ items: Thread[] }>(
      "/community/search?q=flooding",
    );
    expect(items).toHaveLength(6);
  });

  const listings =
    await test.step("three sell, and others buy and rate them", async () => {
      const sellers = people.slice(0, 3);
      await sellers[0].ask(409, "POST", "/market/listings", {});
      const made = await together(sellers, async (one, i) => {
        await one.ask(200, "PUT", "/me", {
          displayName: `Seller ${one.name}`,
          contactEmail: `${one.name}@example.com`,
          county: "Dublin",
        });
        return one.ask(201, "POST", "/market/listings", {
          title: `Wing, ${i + 3} metres`,
          description: "One summer old, no repairs, with its bag and pump.",
          category: "wing",
          condition: "good",
          priceCents: 10000 * (i + 1),
          currency: "EUR",
          county: "Dublin",
          photos: await together([0, 1], async (n) => ({
            key: await one.upload("market", n),
            width: 1200,
            height: 900,
          })),
        });
      });
      const [ad] = made;
      expect(
        JSON.stringify(await crowd.read(`/market/listings/${ad.id}`)),
      ).not.toContain("@example.com");
      const buyers = people.slice(10, 16);
      await buyers[0].ask(403, "PUT", `/market/listings/${ad.id}/review`, {
        rating: 5,
      });
      await together(buyers, async (one, i) => {
        await one.ask(200, "PUT", `/market/listings/${ad.id}/saved`, {
          saved: true,
        });
        const contact = await one.get(`/market/listings/${ad.id}/contact`);
        expect(contact.email).toBe("aoife@example.com");
        await one.ask(201, "PUT", `/market/listings/${ad.id}/review`, {
          rating: i < 3 ? 5 : 4,
          comment: "Met me at the slip.",
        });
      });
      await buyers[5].ask(200, "PUT", `/market/listings/${ad.id}/review`, {
        rating: 1,
      });
      await sellers[0].ask(200, "POST", `/market/listings/${ad.id}/status`, {
        status: "sold",
      });
      const page = await crowd.read("/market/sellers/dev_aoife");
      expect(page.stats).toMatchObject({
        soldCount: 1,
        activeCount: 0,
        ratingCount: 6,
        ratingAvg: 4,
      });
      expect((await sellers[0].get("/market/me")).enquiries[ad.id]).toBe(6);
      expect((await crowd.read("/market/listings?q=wings")).total).toBe(2);
      return made;
    });

  await test.step("one changes the photos of an ad", async () => {
    const { id, photos } = listings[1];
    const { priceCents, currency, county, category, condition, title } =
      listings[1];
    await people[1].ask(200, "PUT", `/market/listings/${id}`, {
      ...{ priceCents, currency, county, category, condition, title },
      description: "Now with its harness line, and the price is firm.",
      photos: [
        { key: await people[1].upload("market", 3) },
        { id: photos[1].id },
      ],
    });
    expect((await world.fetch(photos[0].url)).status).toBe(404);
    expect((await world.fetch(photos[1].url)).status).toBe(200);
  });

  await test.step("a wing is lost at one spot and found at the next, and goes home", async () => {
    const [loser, finder, chancer] = people.slice(20);
    const report = {
      item: "wing",
      from: irishDay(-1),
      to: irishDay(),
      hidden: false,
      photoKey: null,
    };
    await loser.ask(201, "POST", "/lost-found", {
      ...report,
      kind: "lost",
      spotId: "dollymount",
      details: "Blue, five metres.",
    });
    const found = await finder.ask(201, "POST", "/lost-found", {
      ...report,
      kind: "found",
      spotId: "sandymount",
      hidden: true,
      details: "Initials by the strut",
      photoKey: await finder.upload("lost-found"),
    });
    const seen = await crowd.read(`/lost-found/${found.id}`);
    expect(seen).toMatchObject({ details: null, photoUrl: null });
    const mine = await loser.get("/lost-found/mine");
    expect(mine.reports[0].matches.map((m: { id: string }) => m.id)).toEqual([
      found.id,
    ]);
    const answers = await together([chancer, loser], (one) =>
      one.ask(201, "POST", `/lost-found/${found.id}/answers`, {
        message: "That is mine",
        email: `${one.name}@example.com`,
      }),
    );
    const before = await finder.get("/lost-found/mine");
    expect(JSON.stringify(before)).not.toContain("@example.com");
    // Nobody but the finder says whose it is.
    await chancer.ask(404, "POST", `/lost-found/answers/${answers[0].id}/yes`, {
      email: "me@example.com",
    });
    await finder.ask(204, "POST", `/lost-found/answers/${answers[1].id}/yes`, {
      email: "finder@example.com",
    });
    const told = (await loser.get("/lost-found/mine")).answers[0];
    expect(told.answer.email).toBe("finder@example.com");
    expect(told.report.details).toBe("Initials by the strut");
    expect(JSON.stringify(await chancer.get("/lost-found/mine"))).not.toContain(
      "finder@example.com",
    );
    await crowd.read(`/lost-found/${found.id}`, 404);
  });

  await test.step("ten ride, and the leaderboards add up", async () => {
    const riders = people.slice(0, 10);
    await together(riders, (one, i) =>
      one.ask(201, "POST", "/sessions", ride(5 + i, 15 + i)),
    );
    await riders[0].ask(
      201,
      "POST",
      "/sessions",
      ride(12, 16, { onMap: true }),
    );
    // Saved for themselves alone: it counts for nothing.
    await riders[1].ask(201, "POST", "/sessions", {
      ...ride(30, 40),
      published: false,
    });
    await riders[0].ask(409, "POST", "/sessions", ride(5, 15));
    // Home by road: past the west of the bay is land.
    expect(
      (
        await riders[2].ask(400, "POST", "/sessions", {
          ...ride(8, 20),
          lines: track(8, -6.3),
        })
      ).error,
    ).toBe("on_land");
    const boards = await riders[1].get("/sessions/leaderboards?period=all");
    expect(boards.speed.standings[0]).toMatchObject({
      place: 1,
      handle: "declan",
      value: 24,
    });
    expect(boards.distance.standings[0]).toMatchObject({
      handle: "aoife",
      value: 17,
    });
    expect(boards.longest.standings).toHaveLength(10);
    expect(boards.speed.mine).toMatchObject({ value: 16, mine: true });
    const map = (await crowd.read("/sessions")).sessions;
    expect(map).toHaveLength(1);
    const { lines } = await crowd.read(`/sessions/${map[0].id}/track`);
    expect(lines[0].points.length).toBeGreaterThan(20);
  });

  await test.step("ten add each other as friends", async () => {
    const riders = people.slice(0, 10);
    const ten = NAMES.slice(0, 10);
    await together(riders, (one, i) =>
      together(
        ten.filter((_, n) => n !== i),
        (name) => one.ask(204, "PUT", `/friends/riders/${name}`),
      ),
    );
    const mine = await riders[0].get("/friends");
    expect(mine.friends).toHaveLength(9);
    expect(mine.addedYou).toEqual([]);
  });

  const ids = {
    events: events.map((e) => e.id),
    threads: threads.map((t) => t.id),
    listings: listings.map((l) => l.id),
  };
  await test.step("the site restarts, and has forgotten nothing", async () => {
    const before = await everything(crowd, ids);
    await world.restart();
    expect(await everything(crowd, ids)).toEqual(before);
  });

  await test.step("two days later", async () => {
    await world.daysPass(2);
    const [first] = events;
    // It is over, and is still there to be read and to have its photos added.
    expect((await crowd.read(`/events/${first.id}`)).day).toBe(irishDay(-1));
    await goers[3].ask(201, "POST", `/events/${first.id}/photos`, {
      photoKeys: [await goers[3].upload("events", 2)],
    });
    // Off the map by itself, and still its rider's.
    expect((await crowd.read("/sessions")).sessions).toEqual([]);
    expect((await people[0].get("/sessions/mine")).sessions).toHaveLength(2);
    // Too late to edit; and with three messages up a member may now mention.
    const view = await crowd.read(`/community/threads/${threads[0].id}`);
    const own = view.messages.items.at(-1);
    await people[0].ask(409, "PUT", `/community/messages/${own.id}`, {
      body: "Changed",
    });
    const mention = `<@dev_cian> see https://example.com/tides`;
    await people[9].ask(
      400,
      "POST",
      `/community/threads/${threads[0].id}/messages`,
      { body: mention },
    );
    await people[0].reply(threads[0].id, "Third message.");
    await pause(3100);
    await people[0].reply(threads[0].id, mention);
    const rows = await people[1].get("/community/notifications");
    expect(rows.items[0]).toMatchObject({ kind: "mention", count: 1 });
  });
});
