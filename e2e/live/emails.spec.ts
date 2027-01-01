import { movie } from "../../spot/web/video/testing";
import { photo } from "../market/photos";
import { STAFF } from "../community/people";
import { expect, test, type Member } from "./fixtures";
import { userIdOf, type Email } from "./outside";
import { SITE, TEAM, type World } from "./world";

/**
 * Every email the site sends, from what sets it off to what its links open:
 * who it goes to, that the pages and pictures in it are there, and that what
 * somebody was doing is kept when no email can be sent.
 */
const SLOW = { timeout: 30000 };

const linkIn = (email: Email, words: string) => {
  const link = new RegExp(`${words}: (https://\\S+)`).exec(email.text)?.[1];
  expect(link, `"${words}" in ${email.subject}`).toBeTruthy();
  // A mail program shows the one or the other.
  expect(email.html.replaceAll("&amp;", "&")).toContain(`href="${link}"`);
  return link!;
};

/** Every page and picture of the site an email names is there. */
async function complete(world: World, { html, from }: Email) {
  expect(from.email).toBe(`hello@${new URL(SITE).hostname}`);
  const named = [
    ...html.matchAll(/(?:src|href)="(https:\/\/wingfoil\.test[^"]*)"/g),
  ].map(([, url]) => url);
  expect(named.some((url) => url.endsWith(".png"))).toBe(true);
  for (const url of new Set(named)) {
    const got = await world.fetch(url);
    await got.arrayBuffer();
    expect(got.status, url).toBe(200);
  }
}

test("whoever joins is welcomed, and a sign-in code goes out", async ({
  world,
}) => {
  const { outside } = world;
  const joined = {
    type: "user.created",
    data: {
      id: userIdOf("aoife"),
      primary_email_address_id: "idn_2",
      email_addresses: [
        { id: "idn_1", email_address: "old@example.com" },
        { id: "idn_2", email_address: "aoife@example.com" },
      ],
    },
  };
  expect(await world.clerkSays(joined)).toBe(200);
  const code = {
    type: "email.created",
    data: {
      slug: "verification_code",
      to_email_address: "aoife@example.com",
      user_id: userIdOf("aoife"),
      data: { otp_code: "314159" },
      delivered_by_clerk: false,
    },
  };
  expect(await world.clerkSays(code)).toBe(200);
  expect(outside.emails).toMatchObject([
    { to: "aoife@example.com", subject: "Welcome to wingfoil.ie" },
    { to: "aoife@example.com", subject: "314159 is your wingfoil.ie code" },
  ]);
  for (const email of outside.emails) await complete(world, email);

  // Nobody else can have the site write to people.
  const key = `whsec_${Buffer.from("somebody else").toString("base64")}`;
  expect(await world.clerkSays(joined, key)).toBe(400);
  expect(outside.emails).toHaveLength(2);

  // Clerk tries again after any answer but a good one, so a code is not lost.
  outside.emailIsDown = true;
  expect(await world.clerkSays(code)).toBe(500);
  outside.emailIsDown = false;
  expect(await world.clerkSays(code)).toBe(200);
  expect(outside.emails).toHaveLength(3);
  expect(world.complaints.splice(0).join()).toContain("email was not taken");
});

test("a first ad is published, its seller is asked, and it is reported to the team", async ({
  as,
  crowd,
  world,
}) => {
  const { outside } = world;
  // Somebody the site has never seen, with no profile yet, on a phone.
  const rory = await as("rory", true);
  await rory.goto("/market/sell");
  await expect(rory.getByText("rory@example.com")).toBeVisible(SLOW);
  await rory.getByLabel("Add photos").setInputFiles({
    name: "wing.png",
    mimeType: "image/png",
    buffer: photo(0),
  });
  await rory.getByLabel("Title").fill("New wing, half price");
  await rory.getByLabel("Category").selectOption("wing");
  await rory.getByLabel("Condition").selectOption("new");
  await rory.getByRole("textbox", { name: "Price" }).fill("200");
  await rory.getByLabel("County").selectOption("Dublin");
  await rory
    .getByRole("textbox", { name: "Description" })
    .fill("Pay by bank transfer first and I will post it to you.");
  await expect(rory.locator("form [data-busy]")).toHaveCount(0, SLOW);
  await rory.getByRole("button", { name: "Publish listing" }).tap();
  await expect(rory).toHaveURL(/\/market\/listing\/[^/]+$/, SLOW);
  const path = new URL(rory.url()).pathname;

  // Signed out, the ad is there and its seller's address is not.
  const reader = await as(null);
  await reader.goto(path);
  await expect(
    reader.getByRole("button", { name: "Sign in to contact" }),
  ).toBeVisible(SLOW);
  await expect(reader.getByText("rory@example.com")).toHaveCount(0);

  const fionn = await as("fionn", true);
  await fionn.goto(path);
  await fionn.getByRole("button", { name: "Contact seller" }).tap(SLOW);
  await expect(
    fionn.getByRole("link", { name: /email/i }).first(),
  ).toHaveAttribute("href", /^mailto:rory@example\.com\?subject=/);
  const report = async (note: string) => {
    await fionn.getByRole("button", { name: "Report this listing" }).tap(SLOW);
    const dialog = fionn.getByRole("dialog");
    await dialog.getByLabel("What is wrong with it?").selectOption("scam");
    await dialog.getByLabel("Anything to add?").fill(note);
    await dialog.getByRole("button", { name: "Send report" }).tap();
    await expect(
      fionn.getByRole("heading", { name: "Thanks, that has been sent" }),
    ).toBeVisible();
    await dialog.getByRole("button", { name: "Done" }).tap();
  };
  await report("Wants a transfer first");
  expect(outside.emails).toMatchObject([
    { to: TEAM, subject: "Reported: New wing, half price" },
  ]);
  const [email] = outside.emails;
  expect(email.text).toContain("Wants a transfer first");
  // Who reported it is for the Reports tab alone.
  expect(email.text + email.html).not.toMatch(/fionn/i);
  await complete(world, email);
  expect(linkIn(email, "See the listing")).toBe(`${SITE}${path}`);
  // Said again in other words, it is the same report.
  await report("And has no photos of the bag");
  expect(outside.emails).toHaveLength(1);

  // The email's link is where the team settles it.
  const staff = await as(STAFF);
  await staff.goto(linkIn(email, "Decide what to do"));
  const row = staff
    .getByRole("list", { name: "Reported listings" })
    .getByRole("listitem")
    .filter({ hasText: "New wing, half price" });
  await row.first().getByRole("button", { name: "Take down" }).click(SLOW);
  const dialog = staff.getByRole("dialog");
  await dialog.getByLabel("Why?").fill("It asks for money up front");
  await dialog.getByRole("button", { name: "Take down" }).click();
  await expect(row).toHaveCount(0);
  await reader.reload();
  await expect(
    reader.getByRole("heading", { name: "This listing has gone" }),
  ).toBeVisible(SLOW);
  await rory.goto("/market/me");
  await expect(
    rory.getByText("It asks for money up front").first(),
  ).toBeVisible(SLOW);

  // A report is kept when the team cannot be written to.
  const other = await crowd
    .member("rory")
    .ask(201, "POST", "/market/listings", {
      title: "Another wing",
      description: "Pay by bank transfer first and I will post it to you.",
      category: "wing",
      condition: "new",
      priceCents: 20000,
      currency: "EUR",
      county: "Dublin",
      photos: [],
    });
  outside.emailIsDown = true;
  await crowd
    .member("fionn")
    .ask(201, "POST", `/market/listings/${other.id}/report`, {
      reason: "scam",
    });
  expect(await crowd.member(STAFF).get("/market/reports")).toHaveLength(1);
  expect(world.complaints.splice(0).join()).toContain("did not go");
});

const FILM = movie({ made: "2026-12-01T12:34:56Z", first: true });
const NOTHING_KNOWN = {
  takenAt: null,
  offsetMinutes: null,
  takenFrom: null,
  lat: null,
  lon: null,
  accuracyM: null,
  facingDeg: null,
  facingFrom: null,
  seconds: null,
  width: null,
  height: null,
  rotation: null,
  fps: null,
  captureFps: null,
  focal35mm: null,
};

/** Sends a film of Kilcrea as the page does: its bytes, then what it is of. */
async function sendFilm(one: Member, world: World, name: string) {
  const slot = await one.ask(200, "POST", "/videos/uploads", {
    contentType: "video/mp4",
    bytes: FILM.length,
  });
  const put = await world.fetch(`${slot.url}&part=1`, {
    method: "PUT",
    headers: { Origin: SITE },
    body: FILM,
  });
  expect(put.status).toBe(200);
  const { tag } = (await put.json()) as { tag: string };
  await one.ask(204, "POST", "/videos", {
    spotId: "kilcrea",
    token: slot.token,
    tags: [tag],
    filmedAt: "2026-12-01T12:34:56Z",
    timeFrom: "file",
    lat: 53.45,
    lon: -6.15,
    placeFrom: "spot",
    name,
    felt: { windKn: 18, gustKn: null, note: null },
    file: NOTHING_KNOWN,
  });
}

test("the team is sent a webcam video, and what they make of it is the rider's points", async ({
  as,
  crowd,
  world,
}) => {
  const { outside } = world;
  const orla = crowd.member("orla");
  await sendFilm(orla, world, "The slip");
  await sendFilm(orla, world, "The far end");
  expect(outside.emails).toHaveLength(2);
  const [first, second] = outside.emails;
  expect(first.to).toBe(TEAM);
  for (const words of ["orla", "The slip", "18 kn"])
    expect(first.text).toContain(words);
  await complete(world, first);

  // Its links need no sign-in, and are for that one video.
  const got = await world.fetch(linkIn(first, "Download the video"));
  expect(Buffer.from(await got.arrayBuffer()).equals(FILM)).toBe(true);
  const award = linkIn(first, "Give points for it");
  const unsigned = await world.fetch(award.split("?")[0]);
  await unsigned.text();
  expect(unsigned.status).toBe(403);

  const points = async () => (await orla.get("/points/me")).points;
  const judge = async (link: string, verdict: RegExp) => {
    const team = await as(null);
    await team.goto(link);
    const button = team.getByRole("button", { name: verdict });
    await expect(button).toHaveAttribute("aria-pressed", "false");
    await button.click();
    await expect(button).toHaveAttribute("aria-pressed", "true");
  };
  // Opened by a mail program's scanner, it gives nothing.
  await (await world.fetch(award)).text();
  expect(await points()).toBe(0);
  await judge(award, /^Webcam video, grey day/);
  expect(await points()).toBe(50);
  // They may think again, and only a rider's first webcam earns in full.
  await judge(award, /^Webcam video, 100/);
  expect(await points()).toBe(100);
  await judge(linkIn(second, "Give points for it"), /^Webcam video, 100/);
  expect(await points()).toBe(110);

  const page = await as("orla", true);
  await page.goto("/contributions");
  await expect(page.locator("[data-points='110']")).toBeVisible(SLOW);

  // The video is kept when there is no telling the team of it.
  outside.emailIsDown = true;
  await sendFilm(orla, world, "The pier");
  expect((await orla.get("/points/me")).videos).toHaveLength(3);
  expect(world.complaints.splice(0).join()).toContain("did not go");
});
