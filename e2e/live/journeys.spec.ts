import { movie } from "../../spot/web/video/testing";
import { photo } from "../market/photos";
import { bell, message, sendReply } from "../community/fixtures";
import { DEV_USER_KEY, expect, irishDay, test, type Page } from "./fixtures";
import { track } from "./rides";
import { SITE } from "./world";

/**
 * The main journeys in real browsers, each member in one of their own: what
 * one of them does on a page is what the next one finds on theirs. The pages
 * are the production build's, talking to the API at its own address, as the
 * site's do.
 */
const SLOW = { timeout: 30000 };
const picture = (frame: number) => ({
  name: `photo-${frame}.png`,
  mimeType: "image/png",
  buffer: photo(frame),
});
const comments = (page: Page) => page.getByRole("region", { name: "Comments" });
const comment = (page: Page, text: string) =>
  comments(page).getByRole("listitem").filter({ hasText: text });

/** Presses the page's own sign-in, where it waits to be asked for it. */
async function signedIn(page: Page, ask: string, then: string) {
  const button = page.getByRole("button", { name: ask });
  const ready = page.getByRole("textbox", { name: then });
  await expect(button.or(ready).first()).toBeVisible(SLOW);
  if (await button.isVisible()) await button.click();
  await expect(ready).toBeVisible();
}
async function say(page: Page, text: string) {
  await signedIn(page, "Sign in to comment", "Your comment");
  await comments(page).getByLabel("Your comment").fill(text);
  await comments(page).getByRole("button", { name: "Post comment" }).click();
  await expect(comment(page, text)).toBeVisible();
}
/** Every picture on show in `within` has arrived. */
async function drawn(page: Page, within: string, count: number) {
  await expect
    .poll(() =>
      page
        .locator(`${within} img`)
        .evaluateAll(
          (all) =>
            all.filter(
              (img) =>
                img instanceof HTMLImageElement &&
                img.src.includes("api.wingfoil.test") &&
                img.complete &&
                img.naturalWidth > 0,
            ).length,
        ),
    )
    .toBeGreaterThanOrEqual(count);
}

test("one adds an event, one joins it with photos, one comments, a reader sees it all", async ({
  as,
  world,
}) => {
  const event = (page: Page) => page.locator("[data-event-page]");
  const title = "Sunday beach clean";

  const aoife = await as("aoife");
  await aoife.goto("/");
  await aoife
    .locator("[data-events-menu]")
    .getByRole("button", { name: "Events" })
    .click(SLOW);
  await aoife.getByRole("button", { name: "Add an event" }).click();
  const form = aoife.getByRole("dialog", { name: "Add an event" });
  await form.getByLabel("Name").fill(title);
  await form.getByLabel("Kind").selectOption("cleanup");
  await form.getByLabel("Spot").selectOption("dollymount");
  await form.getByLabel("Day").fill(irishDay(1));
  await form.getByLabel("From").fill("12:00");
  await form.getByLabel("To", { exact: true }).fill("14:00");
  await form.getByLabel("What to know").fill("Gloves and bags are there.");
  await form.locator("input[type=file]").setInputFiles(picture(0));
  const send = form.getByRole("button", { name: "Add to the map" });
  await expect(send).toBeEnabled();
  await send.click();
  await expect(aoife).toHaveURL(/\/event\/[0-9a-z]+$/);
  const path = new URL(aoife.url()).pathname;

  // On a phone, from the link: going, with two photos.
  const cian = await as("cian", true);
  await cian.goto(path);
  const going = event(cian).getByRole("button", { name: "I’m going" });
  await going.tap(SLOW);
  await expect(event(cian)).toContainText("1 going");
  await event(cian)
    .getByLabel("Add photos")
    .setInputFiles([picture(1), picture(2)]);
  await expect(
    event(cian).getByRole("button", { name: "Photo 2 of 2" }),
  ).toBeVisible();

  const niamh = await as("niamh");
  await niamh.goto(path);
  await say(niamh, "I will bring a flask");
  await aoife.reload();
  await expect(comment(aoife, "I will bring a flask")).toContainText(
    "niamh",
    SLOW,
  );
  await say(aoife, "And I will bring cake");

  // Everything outlives a restart, and is there for somebody signed out.
  await world.restart();
  const reader = await as(null);
  await reader.goto(path);
  await expect(event(reader)).toContainText(title, SLOW);
  await expect(event(reader)).toContainText("1 going");
  await expect(comment(reader, "I will bring a flask")).toBeVisible();
  await expect(comment(reader, "And I will bring cake")).toBeVisible();
  await expect(reader.getByLabel("Add photos")).toHaveCount(0);
  await drawn(reader, "[data-event-page]", 3);

  // What a chat is sent of the link: its name, and a picture that exists.
  const head = await (await world.fetch(`${SITE}${path}`)).text();
  expect(head).toContain(`<title>${title}</title>`);
  const share = await world.fetch(`${SITE}/share${path}.png`);
  expect([share.status, share.headers.get("content-type")]).toEqual([
    200,
    "image/png",
  ]);

  // Taken down, it takes the photos with it (the fixtures look in the bucket).
  await event(aoife).getByRole("button", { name: "Take it down" }).click();
  await aoife
    .getByRole("dialog")
    .getByRole("button", { name: "Take it down" })
    .click();
  await expect(aoife.getByText("This event has been taken down")).toBeVisible();
  await reader.reload();
  await expect(reader.getByText("This event has been taken down")).toBeVisible(
    SLOW,
  );
  expect(await world.pictures()).toEqual([]);
});

test("a thread, a reply to it, and the bell that says so", async ({ as }) => {
  const aoife = await as("aoife");
  await aoife.goto("/community/c/spots-and-conditions");
  await aoife
    .getByRole("navigation", { name: "Community" })
    .getByRole("link", { name: "New thread" })
    .click(SLOW);
  const dialog = aoife.getByRole("dialog", { name: "Start a thread" });
  await dialog.getByLabel("Title").fill("Causeway at low water");
  await dialog.getByLabel("What’s on your mind?").fill("Is it rideable?");
  await dialog.getByRole("button", { name: "Post thread" }).click();
  await expect(aoife).toHaveURL(/\/community\/t\/[^/]+\/causeway-/);
  const path = new URL(aoife.url()).pathname;

  const cian = await as("cian", true);
  await cian.goto(path);
  await sendReply(cian, "Mind the mussel beds.");
  await expect(message(cian, "Mind the mussel beds")).toBeVisible();

  await aoife.reload();
  await expect(bell(aoife)).toHaveAccessibleName(
    "Notifications, 1 unread",
    SLOW,
  );
  const reply = message(aoife, "Mind the mussel beds");
  await reply.hover();
  await reply.getByRole("button", { name: "Add a reaction" }).click();
  await aoife.getByRole("button", { name: "👍" }).first().click();
  await cian.reload();
  await expect(cian.getByRole("button", { name: /^👍 1/ })).toBeVisible(SLOW);
});

test("a wing is listed with its photo, found, asked about and sold", async ({
  as,
  crowd,
}) => {
  await crowd.member("maeve").ask(200, "PUT", "/market/me", {
    displayName: "Maeve",
    contactEmail: "maeve@example.com",
  });
  const maeve = await as("maeve");
  await maeve.goto("/market/sell");
  await maeve
    .getByLabel("Add photos")
    .setInputFiles([picture(0), picture(1)], SLOW);
  await maeve.getByLabel("Title").fill("Wing, 5 metres");
  await maeve.getByLabel("Category").selectOption("wing");
  await maeve.getByLabel("Condition").selectOption("good");
  await maeve.getByRole("textbox", { name: "Price" }).fill("450");
  await maeve.getByLabel("County").selectOption("Dublin");
  await maeve
    .getByRole("textbox", { name: "Description" })
    .fill("Two summers old, with one small repair.");
  // Publishing waits for the photos: before they are up, it only says so.
  await expect(maeve.locator("form [data-busy]")).toHaveCount(0, SLOW);
  await maeve.getByRole("button", { name: "Publish listing" }).click();
  await expect(maeve).toHaveURL(/\/market\/listing\/[^/]+$/, SLOW);
  const path = new URL(maeve.url()).pathname;

  const fionn = await as("fionn", true);
  await fionn.goto("/market");
  await fionn.getByRole("link", { name: /Wing, 5 metres/ }).tap(SLOW);
  await expect(fionn).toHaveURL(new RegExp(`${path}$`));
  await expect(fionn.getByRole("heading", { level: 1 })).toHaveText(
    "Wing, 5 metres",
  );
  await drawn(fionn, "main", 1);
  await expect(fionn.getByText("maeve@example.com")).toHaveCount(0);
  await fionn.getByRole("button", { name: "Contact seller" }).tap();
  await expect(fionn.getByText("maeve@example.com")).toBeVisible();

  // Having asked, the buyer may rate the seller, once they are a member by name.
  await crowd.member("fionn").ask(200, "PUT", "/market/me", {
    displayName: "Fionn",
    contactEmail: "fionn@example.com",
  });
  await fionn.reload();
  await fionn.getByRole("radio", { name: /^5 stars/ }).tap(SLOW);
  await fionn.getByLabel("What was it like?").fill("As described");
  await fionn
    .getByRole("region", { name: "Rate Maeve" })
    .getByRole("button")
    .last()
    .tap();
  await expect(fionn.getByText("Thanks, your review is live")).toBeVisible();

  await maeve.reload();
  await maeve.getByRole("button", { name: "Mark as sold" }).click(SLOW);
  const reader = await as(null);
  await reader.goto(path);
  await expect(reader.getByText("This item has been sold")).toBeVisible(SLOW);
});

test("a ride from a file is published, and is on the rider's page for others", async ({
  as,
}) => {
  const start = Date.parse(`${irishDay(-1)}T12:00:00Z`);
  const points = track(12).flatMap((line) => line.points);
  const gpx = `<?xml version="1.0"?><gpx xmlns="http://www.topografix.com/GPX/1/1" version="1.1"><trk><trkseg>${points
    .flatMap(([lon, lat], i) => {
      const [toLon, toLat] = points[i + 1] ?? [lon, lat];
      return Array.from({ length: 20 }, (_, step) => {
        const at = new Date(start + (i * 20 + step) * 2000).toISOString();
        const along = step / 20;
        return `<trkpt lat="${lat + (toLat - lat) * along}" lon="${lon + (toLon - lon) * along}"><time>${at}</time></trkpt>`;
      });
    })
    .join("")}</trkseg></trk></gpx>`;
  const orla = await as("orla");
  await orla.goto("/track");
  await orla.locator("input[type=file]").setInputFiles({
    name: "ride.gpx",
    mimeType: "application/gpx+xml",
    buffer: Buffer.from(gpx),
  });
  await orla.getByRole("button", { name: "Save this activity" }).click(SLOW);
  await orla.getByLabel(/Publish it/).check();
  const signIn = orla.getByRole("button", { name: "Sign in to save" });
  const save = orla.getByRole("button", { name: "Save", exact: true });
  await expect(signIn.or(save)).toBeVisible();
  if (await signIn.isVisible()) await signIn.click();
  await expect(save).toBeEnabled(SLOW);
  await save.click();
  await expect(orla.locator("[data-saved]")).toContainText("Activity saved");

  const cian = await as("cian");
  await cian.goto("/riders/orla");
  const ask = cian.getByRole("main").getByRole("button", { name: "Sign in" });
  const ride = cian.locator("[data-ride]");
  await expect(ask.or(ride).first()).toBeVisible(SLOW);
  if (await ask.isVisible()) await ask.click();
  await ride.click(SLOW);
  await expect(cian.getByRole("dialog")).toContainText("Top speed");
});

test("something found is reported, and its photo is on the page for a reader", async ({
  as,
}) => {
  const aoife = await as("aoife", true);
  await aoife.goto("/lost-and-found");
  await aoife.getByRole("button", { name: "I found something" }).tap(SLOW);
  const dialog = aoife.getByRole("dialog");
  await dialog.getByLabel("What it is").selectOption("leash");
  await dialog.getByLabel("Spot").selectOption("dollymount");
  await dialog.getByLabel("Describe it").fill("Blue, left on the wall");
  await dialog.locator("input[type=file]").setInputFiles(picture(3));
  const post = dialog.getByRole("button", { name: "Post", exact: true });
  await expect(post).toBeEnabled();
  await post.tap();
  const card = (page: Page) =>
    page.locator("[data-report]").filter({ hasText: "left on the wall" });
  await expect(card(aoife).first()).toBeVisible();

  const reader = await as(null);
  await reader.goto("/lost-and-found");
  await expect(card(reader).first()).toBeVisible(SLOW);
  await drawn(reader, "[data-report]", 1);
});

test("a member deletes their account from their own page", async ({
  as,
  crowd,
}) => {
  const [rory, cian] = [crowd.member("rory"), crowd.member("cian")];
  const thread = await rory.thread("off-topic", "Going away", "So long");
  await cian.reply(thread.id, "Fair winds");
  const page = await as("rory");
  await page.goto("/market/me");
  await page.getByRole("tab", { name: "Profile" }).click(SLOW);
  await page.getByRole("button", { name: "Delete account…" }).click();
  // Clerk's sign-out ends the session before the next page opens; its stand-in
  // has none to end, so the next page is opened without one.
  await page.addInitScript((key) => localStorage.removeItem(key), DEV_USER_KEY);
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Delete account" })
    .click();
  await expect(page).toHaveURL(`${SITE}/`, SLOW);

  const reader = await as(null);
  await reader.goto(`/community/t/${thread.id}/${thread.slug}`);
  await expect(reader.getByRole("heading", { level: 1 })).toHaveText(
    "Going away",
    SLOW,
  );
  await expect(message(reader, "So long")).toContainText("Former member");
  await expect(reader.getByText("rory", { exact: true })).toHaveCount(0);
});

test("a video of a spot goes up from a phone in parts, and leaves with its sender", async ({
  as,
  crowd,
  world,
}) => {
  const page = await as("aoife", true);
  await page.goto("/add-webcam?spot=kilcrea");
  const signIn = page.getByRole("button", { name: "Sign in to upload" });
  const choose = page.getByRole("button", { name: "Choose a video" });
  await expect(signIn.or(choose)).toBeVisible({ timeout: 30000 });
  if (await signIn.isVisible()) await signIn.click();
  // Its index is first, and enough pictures follow it for a second part.
  const film = Buffer.concat([
    movie({ made: "2026-12-01T12:34:56Z", first: true }),
    Buffer.alloc(6 * 1024 ** 2, 7),
  ]);
  const asked = page.waitForEvent("filechooser");
  await choose.click();
  await (
    await asked
  ).setFiles({
    name: "beach.mp4",
    mimeType: "video/mp4",
    buffer: film,
  });
  await expect(page.locator("[data-clip]")).toContainText("12:34");
  await page.getByLabel("Name, optional").fill("The slip");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(
    page.getByRole("heading", { name: "Thanks, we have it" }),
  ).toBeVisible();

  const [key] = await world.pictures();
  expect(key).toMatch(/^videos\/.+\.mp4$/);
  // Nobody is shown it, the one who sent it included, without the team's link.
  await crowd.member("aoife").ask(403, "GET", `/videos/files/${key}`);
  await crowd.member("aoife").ask(204, "DELETE", "/me");
  expect(await world.pictures()).toEqual([]);
});

test("a rating and an upvote earn a rider their points and their level", async ({
  as,
  crowd,
}) => {
  const aoife = await as("aoife", true);
  await aoife.goto("/spot/kilcrea?rate");
  const dialog = aoife.getByRole("dialog");
  const signIn = dialog.getByRole("button", { name: "Sign in to rate it" });
  const four = dialog.getByRole("button", { name: "4 stars" });
  await expect(signIn.or(four)).toBeVisible(SLOW);
  if (await signIn.isVisible()) await signIn.click();
  await four.click();
  await dialog.getByRole("button", { name: "Stronger" }).click();
  await dialog.getByRole("button", { name: "Choppy" }).click();
  await dialog.getByRole("button", { name: "Send" }).click();
  await expect(dialog.locator("[data-award='5']")).toContainText("+5");
  await expect(dialog).toContainText("5 points to go");
  await dialog.getByRole("button", { name: "Done" }).click();

  // Another rider upvotes what she says, and takes it to the next level.
  await crowd.member("aoife").ask(200, "POST", "/points/ratings", {
    spotId: "dollymount",
    at: new Date().toISOString(),
    stars: 3,
    wind: null,
    water: null,
  });
  const text = "Plenty of room to rig above the tide line";
  await crowd.member("aoife").comment("spots/kilcrea", text);
  const cian = await as("cian");
  await cian.goto("/spot/kilcrea#comments");
  await signedIn(cian, "Sign in to comment", "Your comment");
  const upvote = comment(cian, text).getByRole("button", { name: /^Upvote/ });
  await upvote.click();
  await expect(upvote).toHaveAttribute("aria-pressed", "true");
  await expect(upvote).toContainText("1");
  await expect(comment(cian, text).getByRole("img")).toHaveAccessibleName(
    "Float",
  );

  await aoife.goto("/contributions");
  await expect(aoife.locator("[data-points='12']")).toHaveText(
    "Float, 12 points",
    SLOW,
  );
  await expect(aoife.getByRole("region", { name: "Badges" })).toContainText(
    "Rate 24 more days",
  );
  const list = aoife.getByRole("region", { name: "Contributions" });
  await expect(list).toContainText("2 ratings of the conditions10");
  await expect(list).toContainText("Comments and upvotes2");
  await aoife.getByRole("link", { name: "How points work" }).click();
  await expect(
    aoife.getByRole("list", { name: "The levels" }).getByRole("listitem"),
  ).toHaveCount(6);
});
