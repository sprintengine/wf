import { browser } from "./browser";
import { expect, irishDay, test } from "./fixtures";
import type { World } from "./world";

/**
 * Notifications as production sends them: the Worker, its database and its
 * timer, to phones that read what they get. Who is told of what, one rule at a
 * time, is notifications/api/router.test.ts's.
 */

const downwinder = (more = {}) => ({
  kind: "session",
  title: "Evening downwinder",
  spotId: "keel",
  day: irishDay(5),
  from: "18:00",
  to: "20:00",
  by: null,
  details: "",
  photoKey: null,
  ...more,
});

/** A phone or a computer, with what it was sent and could read. */
async function device(world: World, name: string) {
  const { keys, open } = await browser();
  const endpoint = `https://fcm.googleapis.com/fcm/send/${name}`;
  return {
    target: { endpoint, keys },
    endpoint,
    told: () =>
      Promise.all(
        world.outside.webPushed
          .filter((sent) => sent.endpoint === endpoint)
          .map(async ({ body }) => JSON.parse(await open(body))),
      ),
  };
}

test("a rider is told of a reply and an event, on every device they turned it on for", async ({
  crowd,
  world,
}) => {
  const [aoife, cian, niamh] = ["aoife", "cian", "niamh"].map((name) =>
    crowd.member(name),
  );
  const phone = await device(world, "phone");
  const laptop = await device(world, "laptop");
  await aoife.ask(200, "PUT", "/favourites", { spots: ["keel"] });
  for (const { target } of [phone, laptop])
    await aoife.ask(204, "PUT", "/notifications/targets", target);

  const first = await aoife.comment("spots/keel", "Is the slip clear?");
  await cian.comment("spots/keel", `<@authors:${first.id}> since Friday`);
  // Comments there are under the bell, in one row, and never sent.
  await niamh.comment("spots/keel", "Lovely out");
  await crowd.member("oisin").comment("spots/keel", "Still is");
  for (const { told } of [phone, laptop])
    await expect
      .poll(async () => (await told()).map((m) => [m.title, m.body]))
      .toEqual([
        [expect.stringMatching(/ replied to you at Keel/), "since Friday"],
      ]);

  // An event waits for the morning where it is night, and is sent once.
  const event = await cian.ask(201, "POST", "/events", downwinder());
  await world.daysPass(1);
  await world.quarterHour();
  await world.quarterHour();
  await expect.poll(async () => (await phone.told()).length).toBe(2);
  expect((await phone.told())[1]).toMatchObject({
    title: expect.stringMatching(/^New event at Keel/),
    body: expect.stringMatching(/^Evening downwinder, /),
    href: `/event/${event.id}`,
  });
  expect(JSON.stringify(await phone.told())).not.toContain("dev_");

  const { items, unread } = await aoife.get("/notifications");
  expect(items.map((item: { kind: string }) => item.kind).sort()).toEqual([
    "comments",
    "event",
    "reply",
  ]);
  expect(unread).toBe(3);
  // Pressed on the phone, which has no sign-in to show, it is read.
  const [{ id }] = await phone.told();
  const opened = await world.call(null, "POST", "/notifications/opened", {
    endpoint: phone.endpoint,
    id,
  });
  expect(opened.status).toBe(204);
  expect(await aoife.get("/notifications/unread")).toEqual({ unread: 2 });

  // A browser that is gone is let go of; the other is still told.
  world.outside.goneBrowsers.add(laptop.endpoint);
  await niamh.comment("spots/keel", `<@authors:${first.id}> and dry`);
  await expect.poll(async () => (await phone.told()).length).toBe(3);
  await expect
    .poll(() =>
      world.inspect((db) =>
        db
          .prepare("select endpoint from push_targets")
          .all()
          .map((row) => row.endpoint),
      ),
    )
    .toEqual([phone.endpoint]);

  // Nothing is kept past its days; the favourite is.
  await world.daysPass(61);
  await world.quarterHour();
  await expect
    .poll(async () => (await aoife.get("/notifications")).items)
    .toEqual([]);
  expect(await aoife.get("/favourites")).toEqual({ spots: ["keel"] });
});

test("a favourite is the same on a phone and a laptop, and its event is under the bell", async ({
  crowd,
  as,
}) => {
  const SLOW = { timeout: 30000 };
  await crowd.member("cian").get("/me");
  const laptop = await as("aoife");
  await laptop.goto("/notifications");
  await laptop
    .getByRole("main")
    .getByRole("button", { name: "Sign in" })
    .click(SLOW);
  await expect(laptop.getByText("Nothing yet")).toBeVisible(SLOW);
  await laptop.goto("/spot/keel");
  const kept = laptop.waitForResponse(
    (reply) =>
      reply.url().endsWith("/api/favourites") &&
      reply.request().method() === "PUT",
    SLOW,
  );
  await laptop.getByRole("button", { name: /^Save Keel/ }).click(SLOW);
  await kept;
  await crowd.member("cian").ask(201, "POST", "/events", downwinder());

  const phone = await as("aoife", true);
  await phone.goto("/notifications");
  await phone
    .getByRole("main")
    .getByRole("button", { name: "Sign in" })
    .click(SLOW);
  const row = phone.getByRole("main").locator("[data-notification]");
  await expect(row).toContainText("New event at Keel", SLOW);
  await expect
    .poll(() => phone.evaluate(() => localStorage.getItem("wingfoil.spots.v1")))
    .toContain("keel");
  await row.click();
  await expect(phone).toHaveURL(/\/event\//);
  await expect(
    phone.getByRole("heading", { name: "Evening downwinder" }),
  ).toBeVisible(SLOW);
  await expect(phone.locator("[data-bell]:visible")).toHaveAccessibleName(
    "Notifications",
    SLOW,
  );
});
