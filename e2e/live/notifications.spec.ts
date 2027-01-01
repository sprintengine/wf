import { expect, irishDay, test, type Page } from "./fixtures";
import { Phone, shownOn } from "./phone";

/**
 * What riders are told of: turned on in Settings on a phone, set off by what
 * another rider does, sealed by the API for that phone alone, and shown by the
 * site's own worker there. Who is told of what is tested in
 * notifications/api/router.test.ts.
 */
// The browser whole: its small headless build refuses every notification.
test.use({ channel: "chromium" });

const SLOW = { timeout: 30000 };
const OFF = { replies: false, events: false, comments: false };

/** Opens a page that waits for a sign-in, and signs in on it. */
async function open(page: Page, path: string) {
  await page.goto(path);
  const button = page
    .getByRole("main")
    .getByRole("button", { name: "Sign in" });
  await button.click(SLOW);
  await expect(button).toHaveCount(0);
}
const event = (title: string) => ({
  kind: "session",
  title,
  spotId: "dollymount",
  day: irishDay(5),
  from: "12:00",
  to: "14:00",
  by: null,
  details: "",
  photoKey: null,
});

test("a phone is told of a reply and of an event at a favourite spot, and shows it", async ({
  as,
  crowd,
  world,
}) => {
  const { outside } = world;
  const [pia, rory] = [crowd.member("pia"), crowd.member("rory")];
  await rory.get("/me");
  const asked = await pia.comment("spots/keel", "Is the slipway clear?");
  const answer = (words: string) =>
    rory.comment("spots/keel", `<@authors:${asked.id}> ${words}`);

  const phone = new Phone("pia-phone");
  const page = await as("pia", true);
  await phone.subscribe(page);
  await open(page, "/settings#notifications");
  const on = page.getByRole("switch", { name: /^Notify this/ });
  await expect(on).toHaveAttribute("aria-checked", "false", SLOW);
  await on.tap();
  await expect(on).toHaveAttribute("aria-checked", "true", SLOW);

  /** What the phone has been sent, oldest first. Nobody else could read it. */
  const told = () =>
    outside.sealed
      .filter(({ endpoint }) => endpoint === phone.endpoint)
      .map(({ body }) => phone.open(body));

  await answer("since this morning");
  await expect.poll(() => told().length).toBe(1);
  const [reply] = told();
  expect(reply).toMatchObject({
    title: expect.stringMatching(/^rory replied to you at Keel/),
    body: "since this morning",
    href: "/spot/keel#comments",
  });
  await phone.deliver(page, reply);
  await expect
    .poll(() => shownOn(page))
    .toEqual([{ title: reply.title, body: reply.body, href: reply.href }]);
  await page.goto(reply.href);
  await expect(page.getByText("since this morning")).toBeVisible(SLOW);

  // Pressed on the phone, it is read everywhere.
  const unread = async () => (await pia.get("/notifications/unread")).unread;
  expect(await unread()).toBe(1);
  const opened = await world.call(null, "POST", "/notifications/opened", {
    endpoint: phone.endpoint,
    id: reply.id,
  });
  expect(opened.status).toBe(204);
  expect(await unread()).toBe(0);

  // An event waits for the morning, if it is night, and is sent once.
  await pia.ask(200, "PUT", "/favourites", { spots: ["dollymount"] });
  await rory.ask(201, "POST", "/events", event("Downwinder to Howth"));
  await world.daysPass(1);
  await world.quarterHour();
  await expect.poll(() => told().length).toBe(2);
  await world.quarterHour();
  await world.restart();
  await world.quarterHour();
  expect(told()).toHaveLength(2);
  expect(told()[1]).toMatchObject({
    title: expect.stringMatching(/^New event at Dollymount/),
    body: expect.stringContaining("Downwinder to Howth"),
    href: expect.stringMatching(/^\/event\//),
  });
  await page.goto(told()[1].href);
  await expect(page.locator("[data-event-page]")).toContainText(
    "Downwinder to Howth",
    SLOW,
  );

  // With the topics off, nothing more is kept or sent.
  await pia.ask(204, "PUT", "/notifications/settings", OFF);
  await answer("are you there?");
  await world.quarterHour();
  expect(told()).toHaveLength(2);
  expect(await unread()).toBe(1);
});

test("a phone that has said no is let go of, and one left behind is told nothing", async ({
  crowd,
  world,
}) => {
  const { outside } = world;
  const [pia, rory] = [crowd.member("pia"), crowd.member("rory")];
  const [old, kept] = [new Phone("old"), new Phone("kept")];
  for (const { endpoint, keys } of [old, kept])
    await pia.ask(204, "PUT", "/notifications/targets", { endpoint, keys });
  const sent = ({ endpoint }: Phone) =>
    outside.sealed.filter((one) => one.endpoint === endpoint).length;
  const asked = await pia.comment("spots/keel", "Is the slipway clear?");
  const answer = (words: string) =>
    rory.comment("spots/keel", `<@authors:${asked.id}> ${words}`);

  outside.gone.push(old.endpoint);
  await answer("one");
  await expect.poll(() => sent(kept)).toBe(1);
  // It is not asked again, even were it to answer.
  outside.gone.length = 0;
  await new Promise((done) => setTimeout(done, 3100));
  await answer("two");
  await expect.poll(() => sent(kept)).toBe(2);
  expect(sent(old)).toBe(0);
  // One phone cannot read what was sealed for another.
  expect(() => old.open(outside.sealed[0].body)).toThrow();

  // Nobody can have the site write to an address of their choosing.
  await rory.ask(400, "PUT", "/notifications/targets", {
    endpoint: "https://elsewhere.test/hook",
    keys: kept.keys,
  });
  // Pia leaves, and her phone is hers no more.
  await pia.ask(204, "DELETE", "/me");
  const late = await world.call(null, "POST", "/notifications/opened", {
    endpoint: kept.endpoint,
    id: "anything",
  });
  expect(late.status).toBe(404);
  expect(
    await world.inspect((db) =>
      db.prepare("select count(*) as n from push_targets").get(),
    ),
  ).toMatchObject({ n: 0 });
});

test("comments at a favourite spot are one row under the bell, never sent, and gone in time", async ({
  crowd,
  world,
}) => {
  const pia = crowd.member("pia");
  const phone = new Phone("pia-phone");
  await pia.ask(200, "PUT", "/favourites", { spots: ["keel"] });
  await pia.ask(204, "PUT", "/notifications/targets", {
    endpoint: phone.endpoint,
    keys: phone.keys,
  });
  for (const name of ["rory", "sol", "tess"])
    await crowd.member(name).comment("spots/keel", `${name} is out`);
  const { items, unread } = await pia.get("/notifications");
  expect(unread).toBe(1);
  expect(items).toMatchObject([
    {
      kind: "comments",
      title: expect.stringMatching(/ and 2 others commented at Keel/),
    },
  ]);
  await world.daysPass(1);
  await world.quarterHour();
  expect(world.outside.sealed).toEqual([]);

  // Kept for 60 days; what they follow is kept until they stop.
  await world.daysPass(61);
  await world.quarterHour();
  expect((await pia.get("/notifications")).items).toEqual([]);
  expect(await pia.get("/favourites")).toEqual({ spots: ["keel"] });
});

test("a favourite is the same on a phone and a laptop, and its event is under the bell", async ({
  crowd,
  as,
}) => {
  await crowd.member("cian").get("/me");
  const laptop = await as("aoife");
  await laptop.goto("/notifications");
  await laptop
    .getByRole("main")
    .getByRole("button", { name: "Sign in" })
    .click(SLOW);
  await expect(laptop.getByText("Nothing yet")).toBeVisible(SLOW);
  await laptop.goto("/spot/dollymount");
  const kept = laptop.waitForResponse(
    (reply) =>
      reply.url().endsWith("/api/favourites") &&
      reply.request().method() === "PUT",
    SLOW,
  );
  await laptop.getByRole("button", { name: /^Save Dollymount/ }).click(SLOW);
  await kept;
  await crowd
    .member("cian")
    .ask(201, "POST", "/events", event("Evening downwinder"));

  const phone = await as("aoife", true);
  await phone.goto("/notifications");
  await phone
    .getByRole("main")
    .getByRole("button", { name: "Sign in" })
    .click(SLOW);
  const row = phone.getByRole("main").locator("[data-notification]");
  await expect(row).toContainText("New event at Dollymount", SLOW);
  await expect
    .poll(() => phone.evaluate(() => localStorage.getItem("wingfoil.spots.v1")))
    .toContain("dollymount");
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
