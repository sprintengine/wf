import { browser } from "./browser";
import { expect, irishDay, mentionsOf, test } from "./fixtures";
import { ride } from "./rides";
import { STAFF } from "../community/people";
import { tokenFor } from "./outside";
import { API, ANNOUNCER, SITE } from "./world";
import {
  CHARACTERS,
  type RideAnswer,
  type RidePart,
  type WatchCode,
} from "../../sessions/shared/watch";

/**
 * What people take back, and what the team takes down: it is gone from every
 * page, and its pictures from the bucket, which the fixtures look over when
 * each test ends.
 */
const event = (more = {}) => ({
  kind: "meetup",
  title: "Swap and chat",
  spotId: "dollymount",
  day: irishDay(1),
  from: "10:00",
  to: "12:00",
  by: null,
  details: "",
  photoKey: null,
  ...more,
});
const ad = (more = {}) => ({
  title: "Board, 90 litres",
  description: "Two summers old, one small repair on the rail.",
  category: "board",
  condition: "good",
  priceCents: 40000,
  currency: "EUR",
  county: "Dublin",
  photos: [],
  ...more,
});
const report = (more = {}) => ({
  kind: "found",
  item: "leash",
  spotId: "dollymount",
  from: irishDay(),
  to: irishDay(),
  hidden: false,
  details: "On the wall",
  photoKey: null,
  ...more,
});

test("a member takes back all they put up, a thing at a time", async ({
  crowd,
  world,
}) => {
  const [aoife, cian] = [crowd.member("aoife"), crowd.member("cian")];
  await cian.get("/me");

  const made = await aoife.ask(
    201,
    "POST",
    "/events",
    event({ photoKey: await aoife.upload("events") }),
  );
  await cian.ask(204, "PUT", `/events/${made.id}/going`);
  await cian.ask(201, "POST", `/events/${made.id}/photos`, {
    photoKeys: [await cian.upload("events", 1)],
  });
  await cian.comment(`events/${made.id}`, "I will bring the van");
  await aoife.ask(204, "DELETE", `/events/${made.id}`);
  await crowd.read(`/events/${made.id}`, 404);
  await crowd.read(`/comments/events/${made.id}`, 404);

  const found = await aoife.ask(
    201,
    "POST",
    "/lost-found",
    report({ photoKey: await aoife.upload("lost-found") }),
  );
  await aoife.ask(204, "DELETE", `/lost-found/${found.id}`);
  await crowd.read(`/lost-found/${found.id}`, 404);

  await aoife.ask(200, "PUT", "/me", {
    displayName: "Aoife",
    contactEmail: "aoife@example.com",
  });
  const listing = await aoife.ask(
    201,
    "POST",
    "/market/listings",
    ad({ photos: [{ key: await aoife.upload("market") }] }),
  );
  await aoife.ask(200, "POST", `/market/listings/${listing.id}/status`, {
    status: "removed",
  });
  await crowd.read(`/market/listings/${listing.id}`, 404);

  const saved = await aoife.ask(201, "POST", "/sessions", ride(6, 18));
  await aoife.ask(204, "DELETE", `/sessions/${saved.id}`);

  const thread = await cian.thread("general", "Who has a spare mast?", "Any.");
  const said = await aoife.reply(thread.id, "This one", {
    photoKeys: [await aoife.upload("community")],
  });
  await aoife.ask(200, "DELETE", `/community/messages/${said.id}`);
  const view = await crowd.read(`/community/threads/${thread.id}`);
  expect(JSON.stringify(view)).not.toContain("This one");
  expect((await world.fetch(said.photos[0].url)).status).toBe(404);
});

test("what somebody said and deleted is read nowhere again", async ({
  crowd,
  world,
  as,
}) => {
  const [aoife, cian] = [crowd.member("aoife"), crowd.member("cian")];
  const made = await cian.ask(201, "POST", "/events", event());
  const thread = await cian.thread("general", "Who has a pump?", "Any.");
  const words = "Zanzibar pump in my shed";
  const said = await aoife.reply(thread.id, words);
  await cian.reply(thread.id, "Brilliant, thanks", { replyToId: said.id });
  await aoife.comment(`events/${made.id}`, words);
  await cian.comment(`events/${made.id}`, "See you there");
  const page = await as("aoife");
  await page.goto(`/event/${made.id}`);
  const theirs = page
    .getByRole("region", { name: "Comments" })
    .getByRole("listitem");
  const button = page.getByRole("button", { name: "Sign in to comment" });
  const box = page.getByRole("textbox", { name: "Your comment" });
  await expect(button.or(box).first()).toBeVisible({ timeout: 30000 });
  if (await button.isVisible()) await button.click();
  await theirs
    .filter({ hasText: words })
    .getByRole("button", { name: "Delete your comment" })
    .click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Delete", exact: true })
    .click();
  await expect(theirs.filter({ hasText: words })).toHaveCount(0);
  await expect(theirs.filter({ hasText: "See you there" })).toHaveCount(1);
  // Nobody else can take away what is not theirs.
  await cian.ask(403, "DELETE", `/community/messages/${said.id}`);
  await aoife.ask(200, "DELETE", `/community/messages/${said.id}`);

  const everywhere = [
    `/comments/events/${made.id}`,
    `/community/threads/${thread.id}`,
    `/community/threads/${thread.id}/messages`,
    "/community/feed",
    "/community/search?q=zanzibar",
    "/community/members/aoife",
  ];
  const look = async () => {
    for (const path of everywhere) {
      expect(JSON.stringify(await crowd.read(path)), path).not.toMatch(
        /zanzibar/i,
      );
      expect(JSON.stringify(await cian.get(path)), path).not.toMatch(
        /zanzibar/i,
      );
    }
    expect(
      JSON.stringify(await cian.get("/community/notifications")),
    ).not.toMatch(/zanzibar/i);
    expect(await crowd.read(everywhere[0])).toMatchObject({
      count: 1,
      comments: [{ body: "See you there" }],
    });
  };
  await look();
  await world.restart();
  await look();
  const reader = await as(null);
  await reader.goto(`/event/${made.id}`);
  await expect(reader.getByText("See you there")).toBeVisible({
    timeout: 30000,
  });
  await expect(reader.getByText(words)).toHaveCount(0);
});

test("somebody deletes their account, and nothing of them is left", async ({
  crowd,
  world,
}) => {
  const [leaver, friend] = [crowd.member("gobnait"), crowd.member("cian")];
  await friend.get("/me");
  await leaver.ask(200, "PUT", "/me", {
    displayName: "Gobnait of the Waves",
    contactEmail: "secret@example.com",
    county: "Kerry",
    bio: "Blue van at the slip",
    wings: "Purple four metre",
  });
  const mine = await leaver.ask(
    201,
    "POST",
    "/events",
    event({ photoKey: await leaver.upload("events") }),
  );
  await friend.ask(204, "PUT", `/events/${mine.id}/going`);
  await friend.ask(201, "POST", `/events/${mine.id}/photos`, {
    photoKeys: [await friend.upload("events", 1)],
  });
  const theirs = await friend.ask(201, "POST", "/events", event());
  await leaver.ask(204, "PUT", `/events/${theirs.id}/going`);
  await leaver.ask(201, "POST", `/events/${theirs.id}/photos`, {
    photoKeys: [await leaver.upload("events", 2)],
  });
  const thread = await friend.thread("general", "Tides this week", "When?");
  const said = await leaver.reply(thread.id, "Half four on Friday", {
    photoKeys: [await leaver.upload("community")],
  });
  await leaver.comment("spots/keel", "Watch the rocks at the pier");
  await leaver.ask(
    201,
    "POST",
    "/market/listings",
    ad({ photos: [{ key: await leaver.upload("market") }] }),
  );
  await leaver.ask(
    201,
    "POST",
    "/lost-found",
    report({ photoKey: await leaver.upload("lost-found") }),
  );
  const lost = await friend.ask(201, "POST", "/lost-found", report());
  await leaver.ask(201, "POST", `/lost-found/${lost.id}/answers`, {
    message: "Mine, with the purple cuff",
    email: "secret@example.com",
  });
  await leaver.ask(201, "POST", "/sessions", ride(9, 21));
  const email = "gobnait@example.com";
  const find = () => friend.ask(200, "POST", "/friends/find", { query: email });
  const [{ handle }] = await find();
  await friend.ask(204, "PUT", `/friends/riders/${handle}`, { email });
  await leaver.ask(204, "PUT", "/friends/riders/cian");
  const { code } = await leaver.get("/friends");
  // What they follow, what they were told of, and the phone it went to.
  await leaver.ask(200, "PUT", "/favourites", { spots: ["keel"] });
  await leaver.ask(204, "PUT", "/notifications/targets", {
    endpoint: "https://fcm.googleapis.com/fcm/send/purple",
    keys: (await browser()).keys,
  });
  await friend.comment("spots/keel", "<@riders:gobnait> mind the rocks");
  expect((await leaver.get("/notifications")).unread).toBe(1);
  expect(await friend.get(`/events/${theirs.id}`)).toMatchObject({
    friends: ["Gobnait of the Waves"],
  });

  // Clerk may fail at the last step: they are told, and ask again.
  world.outside.clerkIsDown = true;
  await leaver.ask(502, "DELETE", "/me");
  world.outside.clerkIsDown = false;
  await leaver.ask(204, "DELETE", "/me");
  expect(world.outside.deleted).toEqual(["dev_gobnait"]);
  // Their session outlives them by a minute, and is nobody's.
  await leaver.ask(401, "GET", "/me");
  await leaver.ask(401, "POST", "/comments/spots/keel", { body: "Still here" });

  await crowd.read(`/events/${mine.id}`, 404);
  await crowd.read("/community/members/gobnait", 404);
  expect(await crowd.read(`/events/${theirs.id}`)).toMatchObject({
    going: 0,
    photos: [],
  });
  expect((await crowd.read("/market/listings")).total).toBe(0);
  expect(
    await world.inspect((db) =>
      [
        "favourite_spots",
        "notifications",
        "notification_settings",
        "push_targets",
      ].map(
        (table) =>
          db
            .prepare(
              `select count(*) as n from ${table} where user_id = 'dev_gobnait'`,
            )
            .get()!.n,
      ),
    ),
  ).toEqual([0, 0, 0, 0]);
  const boards = await friend.get("/sessions/leaderboards?period=all");
  expect(boards.speed.standings).toEqual([]);
  expect(await friend.get("/friends")).toMatchObject({
    friends: [],
    addedYou: [],
  });
  expect(await find()).toEqual([]);
  await crowd.read(`/friends/links/${code}`, 404);
  // What they said stays, as a former member's.
  const view = await crowd.read(`/community/threads/${thread.id}`);
  const kept = view.messages.items.find(
    (m: { id: string }) => m.id === said.id,
  );
  expect(kept).toMatchObject({
    body: "Half four on Friday",
    author: { displayName: "Former member" },
    photos: [],
  });

  expect(
    await world.inspect((db) =>
      mentionsOf(db, [
        "Gobnait of",
        "secret@",
        "blue van",
        "purple",
        "Realname",
      ]),
    ),
  ).toEqual([]);
  expect(
    (await world.pictures()).filter((key) => key.includes("gobnait")),
  ).toEqual([]);
  expect(world.complaints.splice(0).join()).toContain("was not deleted");
});

test("the team takes things down, and suspends whoever put them up", async ({
  crowd,
}) => {
  const [rory, cian, staff] = ["rory", "cian", STAFF].map((name) =>
    crowd.member(name),
  );
  // Whoever is staff when a report is made hears of it.
  await staff.get("/me");
  await rory.ask(200, "PUT", "/me", {
    displayName: "Rory",
    contactEmail: "rory@example.com",
  });
  const put = {
    event: await rory.ask(
      201,
      "POST",
      "/events",
      event({ photoKey: await rory.upload("events") }),
    ),
    ad: await rory.ask(
      201,
      "POST",
      "/market/listings",
      ad({ photos: [{ key: await rory.upload("market") }] }),
    ),
    found: await rory.ask(
      201,
      "POST",
      "/lost-found",
      report({ photoKey: await rory.upload("lost-found") }),
    ),
    ride: await rory.ask(
      201,
      "POST",
      "/sessions",
      ride(7, 30, { onMap: true }),
    ),
    comment: await rory.comment("spots/keel", "Buy cheap wings"),
    thread: await rory.thread("general", "Cheap wings", "Message me", {
      photoKeys: [await rory.upload("community")],
    }),
  };
  const { opening } = await crowd.read(`/community/threads/${put.thread.id}`);

  // Another member reports all of it, twice where it can be: it counts once.
  for (const path of [
    `/events/${put.event.id}/flag`,
    `/lost-found/${put.found.id}/flag`,
    `/sessions/${put.ride.id}/flag`,
    `/comments/${put.comment.id}/report`,
  ]) {
    await cian.ask(204, "POST", path);
    await cian.ask(204, "POST", path);
  }
  await cian.ask(201, "POST", `/market/listings/${put.ad.id}/report`, {
    reason: "scam",
  });
  await cian.ask(201, "POST", `/community/messages/${opening.id}/report`, {
    reason: "spam",
  });
  for (const [path, flags] of [
    [`/events/${put.event.id}`, "flags"],
    [`/lost-found/${put.found.id}`, "flags"],
  ]) {
    expect((await staff.get(path))[flags]).toBe(1);
    expect(await cian.get(path)).not.toHaveProperty(flags);
  }
  expect((await staff.get("/sessions")).sessions[0].flags).toBe(1);
  expect((await staff.get("/comments/spots/dollymount")).reported).toEqual([
    {
      name: expect.stringContaining("Keel"),
      href: "/spot/keel#comments",
      count: 1,
    },
  ]);
  expect(await staff.get("/market/reports")).toHaveLength(1);
  expect((await staff.get("/community/notifications")).items[0]).toMatchObject({
    kind: "report",
    messageId: opening.id,
  });

  // A member may do none of it.
  await cian.ask(403, "DELETE", `/events/${put.event.id}`);
  await cian.ask(403, "DELETE", `/comments/${put.comment.id}`);
  await cian.ask(403, "GET", "/market/reports");
  await cian.ask(403, "POST", `/community/threads/${put.thread.id}/remove`, {});
  await cian.ask(403, "PUT", "/community/users/dev_rory/suspend", {
    until: null,
  });

  await staff.ask(204, "DELETE", `/events/${put.event.id}`);
  await staff.ask(204, "DELETE", `/lost-found/${put.found.id}`);
  await staff.ask(204, "DELETE", `/sessions/${put.ride.id}`);
  await staff.ask(204, "DELETE", `/comments/${put.comment.id}`);
  await staff.ask(
    200,
    "POST",
    `/community/threads/${put.thread.id}/remove`,
    {},
  );
  await staff.ask(200, "POST", `/market/listings/${put.ad.id}/takedown`, {
    reason: "It is a scam",
  });
  await rory.ask(403, "POST", `/market/listings/${put.ad.id}/status`, {
    status: "active",
  });
  for (const path of [
    `/events/${put.event.id}`,
    `/lost-found/${put.found.id}`,
    `/market/listings/${put.ad.id}`,
    `/community/threads/${put.thread.id}`,
  ])
    await crowd.read(path, 404);
  expect((await crowd.read("/comments/spots/keel")).count).toBe(0);
  expect((await crowd.read("/community/search?q=cheap")).items).toEqual([]);

  // Suspended, they can write nowhere, and can still read and leave.
  await staff.ask(200, "PUT", "/community/users/dev_rory/suspend", {
    until: new Date(Date.now() + 86400_000).toISOString(),
  });
  const writes: [string, string, unknown?][] = [
    ["POST", "/events", event()],
    ["POST", "/events/uploads", { contentType: "image/png", byteLength: 10 }],
    ["POST", "/lost-found", report()],
    ["POST", "/market/listings", ad()],
    ["POST", "/sessions", ride(8, 20)],
    ["POST", "/comments/spots/keel", { body: "Back" }],
    [
      "POST",
      "/community/channels/general/threads",
      { title: "Back", body: "Again" },
    ],
    ["PUT", "/me", { displayName: "Not Rory" }],
  ];
  for (const [method, path, body] of writes)
    expect((await rory.ask(403, method, path, body)).error).toBe("suspended");
  await rory.get("/community/feed");
  await rory.ask(204, "DELETE", "/me");
});

test("nobody gets in with a token that is not theirs", async ({
  crowd,
  world,
}) => {
  await crowd.member("aoife").get("/me");
  const forged = `${tokenFor("aoife", SITE).split(".").slice(0, 2).join(".")}.AAAA`;
  for (const token of [
    "dev:aoife",
    forged,
    tokenFor("aoife", SITE, { lasts: -60 }),
    tokenFor("aoife", "https://elsewhere.test"),
  ]) {
    const { status } = await world.call(null, "GET", "/me", undefined, {
      Authorization: `Bearer ${token}`,
    });
    expect(status).toBe(401);
  }
  // Another site's page may not read the answers either.
  for (const [origin, allowed] of [
    [SITE, SITE],
    ["https://elsewhere.test", null],
  ] as const) {
    const res = await world.fetch(`${API}/api/events`, {
      method: "OPTIONS",
      headers: {
        Origin: origin,
        "Access-Control-Request-Method": "POST",
        "Access-Control-Request-Headers": "authorization,content-type",
      },
    });
    expect(res.headers.get("access-control-allow-origin")).toBe(allowed);
  }
  world.complaints.length = 0;
});

/** Half an hour out from the beach and back, in the watch's own letters. */
function watchRide(of = 3): RidePart[] {
  const start = Math.floor(Date.now() / 1000) - 7200;
  const at = (i: number) => {
    const out = Math.min(i, 1800 - i);
    return [
      Math.round((53.355 - out * 0.00003) * 1e6),
      Math.round((-6.13 + out * 0.00008) * 1e6),
    ];
  };
  const two = (n: number) =>
    CHARACTERS[(n + 2048) >> 6] + CHARACTERS[(n + 2048) & 63];
  return Array.from({ length: of }, (_, part) => {
    const from = (part * 1800) / of;
    let rest = "";
    for (let i = from + 1; i < from + 1800 / of; i++) {
      const [a, b] = [at(i - 1), at(i)];
      rest += CHARACTERS[1] + two(b[0] - a[0]) + two(b[1] - a[1]);
    }
    const [lat, lon] = at(from);
    return { ride: start, part, of, stretches: [[from, lat, lon, rest]] };
  });
}

test("a watch is linked and sends a ride, which its rider publishes", async ({
  crowd,
  world,
}) => {
  const rider = crowd.member("orla");
  const watch = async <T>(
    method: string,
    path: string,
    secret = "",
    body?: unknown,
  ) =>
    world.call<T>(null, method, `/sessions/watches${path}`, body, {
      "Watch-Secret": secret,
    });
  const { code, secret } = (await watch<WatchCode>("POST", "")).body;
  expect((await watch("POST", "/rides", secret, watchRide()[0])).status).toBe(
    401,
  );
  await rider.ask(204, "POST", "/sessions/watches/link", { code });
  await rider.ask(404, "POST", "/sessions/watches/link", { code });

  const parts = watchRide();
  const send = async (part: RidePart) =>
    (await watch<RideAnswer>("POST", "/rides", secret, part)).body;
  expect(await send(parts[0])).toEqual({ next: 1, saved: false });
  // The site restarts between two parts: the watch is asked for the first again.
  await world.restart();
  expect(await send(parts[1])).toEqual({ next: 0, saved: false });
  expect(await send(parts[0])).toEqual({ next: 2, saved: false });
  expect(await send(parts[2])).toEqual({ next: null, saved: true });
  // Sent twice, it is there once.
  for (const part of parts) await send(part);
  const { sessions } = await rider.get("/sessions/mine");
  expect(sessions).toHaveLength(1);
  expect(sessions[0]).toMatchObject({ published: false, until: null });
  await rider.ask(200, "PUT", `/sessions/${sessions[0].id}`, {
    published: true,
    onMap: true,
  });
  expect((await crowd.read("/sessions")).sessions).toHaveLength(1);
  const [linked] = await rider.get("/sessions/watches");
  await rider.ask(204, "DELETE", `/sessions/watches/${linked.id}`);
  expect((await watch("GET", "/linked", secret)).status).toBe(401);
});

test("a phone is told of a good day, once, and of a new version", async ({
  world,
}) => {
  const { body: made } = await world.call(null, "POST", "/alerts/devices", {
    installationId: "live-phone-1",
    expoPushToken: "ExponentPushToken[livephone0001]",
    platform: "ios",
    appVariant: "production",
    appVersion: "1.0.0",
    timezone: "Europe/Dublin",
    rider: { weightKg: 80, wings: [] },
    quietHours: false,
    appUpdates: true,
  });
  const phone = { Authorization: `Device ${made.device.id}.${made.secret}` };
  const rules = await world.call(
    null,
    "PUT",
    "/alerts/devices/me/rules",
    {
      rules: [
        {
          id: "any",
          name: "Any wind",
          spots: ["brandon", "dollymount", "keel"],
          minStars: 1,
          days: ["mon", "tue", "wed", "thu", "fri", "sat", "sun"],
          fromHour: 0,
          toHour: 24,
          minHours: 1,
          leadDays: 7,
          calledOff: false,
          enabled: true,
        },
      ],
    },
    phone,
  );
  expect(rules.status).toBe(200);
  const preview = await world.call(
    null,
    "GET",
    "/alerts/devices/me/preview",
    undefined,
    phone,
  );
  expect(preview.body.rules[0].matches.length).toBeGreaterThan(0);

  await world.quarterHour();
  await expect.poll(() => world.outside.pushed.length).toBeGreaterThan(0);
  const told = world.outside.pushed.length;
  expect(world.outside.pushed[0].to).toBe("ExponentPushToken[livephone0001]");
  // Nothing has changed, even over a restart: nothing more is said.
  await world.quarterHour();
  await world.restart();
  await world.quarterHour();
  expect(world.outside.pushed).toHaveLength(told);

  const announce = () =>
    world.call(
      null,
      "POST",
      "/alerts/announce",
      { kind: "app-update", version: "1.1.0" },
      { Authorization: `Bearer ${ANNOUNCER}` },
    );
  expect((await announce()).status).toBe(202);
  await expect.poll(() => world.outside.pushed.length).toBe(told + 1);
  expect((await announce()).status).toBe(200);
  expect(
    (await world.call(null, "DELETE", "/alerts/devices/me", undefined, phone))
      .status,
  ).toBe(204);
});
