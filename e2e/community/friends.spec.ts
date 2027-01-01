import type { APIRequestContext, Page } from "@playwright/test";
import { expect, test } from "./fixtures";

/**
 * Friends, against the real API: found and added, seen on each other's pages
 * and beside each other's names, and sent a link. Who may see what is tested
 * in friends/api/router.test.ts. The API outlives a test, so each has people
 * of its own.
 */
const SLOW = { timeout: 30000 };

const call = async (
  request: APIRequestContext,
  who: string,
  method: "get" | "post" | "put",
  path: string,
  data?: unknown,
) => {
  const reply = await request[method](`/api${path}`, {
    headers: { Authorization: `Bearer dev:${who}` },
    data,
  });
  expect(reply.ok(), `${who} ${method} ${path}`).toBe(true);
  return reply.status() === 204 ? null : reply.json();
};

/** An activity off Dollymount, published. */
const ride = (request: APIRequestContext, who: string, minutes = 83) =>
  call(request, who, "post", "/sessions", {
    day: new Date(Date.now() - 86400000).toISOString().slice(0, 10),
    km: 14.2,
    minutes,
    topKnots: 21.4,
    jibes: 17,
    published: true,
    onMap: false,
    lines: [
      {
        band: 0,
        points: [
          [-6.12, 53.36],
          [-6.13, 53.362],
          [-6.12, 53.364],
        ],
      },
    ],
  });

/** Opens a page that needs a sign-in, and signs in on it. */
async function open(page: Page, path: string) {
  await page.goto(path);
  await page
    .getByRole("main")
    .getByRole("button", { name: "Sign in" })
    .click(SLOW);
}
const search = (page: Page) =>
  page.getByRole("searchbox", { name: "Search by nickname or email" });
const friends = (page: Page) => page.locator("[data-friends]");

test("two riders add each other, and see what the other is up to", async ({
  request,
  as,
}) => {
  test.slow();
  for (const minutes of [83, 95, 107]) await ride(request, "fia", minutes);
  await call(request, "gael", "get", "/me");
  const event = await call(request, "fia", "post", "/events", {
    kind: "cleanup",
    title: "Friends' beach clean",
    spotId: "dollymount",
    day: "2026-09-13",
    from: "12:00",
    to: "14:00",
    by: null,
    details: "",
    photoKey: null,
  });
  await call(request, "fia", "put", `/events/${event.id}/going`);

  const gael = await as("gael");
  await open(gael, "/friends");
  await expect(
    gael.getByRole("heading", { name: "No friends yet" }),
  ).toBeVisible(SLOW);
  await search(gael).fill("fia");
  await gael.getByRole("button", { name: "Add fia" }).click();
  await expect(gael.locator("[data-found]")).toContainText("Added");
  await search(gael).fill("");
  await friends(gael).getByRole("link", { name: "fia" }).click();
  await expect(gael.locator("[data-ride]")).toHaveCount(3, SLOW);
  // Not until they are added back.
  await expect(gael.getByRole("heading", { name: "Going to" })).toHaveCount(0);

  const fia = await as("fia");
  await open(fia, "/friends");
  await fia.getByRole("button", { name: "Add gael back" }).click(SLOW);
  await expect(friends(fia).getByRole("link", { name: "gael" })).toBeVisible();
  await expect(fia.locator("[data-added-you]")).toHaveCount(0);
  // Somebody who has published nothing has a page for their friends.
  await fia.goto("/riders/gael");
  await expect(fia.getByText("No activities yet")).toBeVisible(SLOW);

  await gael.reload();
  await gael.getByRole("link", { name: "Friends' beach clean" }).click(SLOW);
  // The event is on the sample forecast's day, which the wall clock has passed.
  await expect(gael.getByText("fia there")).toBeVisible(SLOW);
  await gael.goto("/spot/dollymount#social");
  await expect(gael.locator("[data-ride]").first()).toContainText(
    "fiaFriend",
    SLOW,
  );

  // On a phone the cards are a row to swipe, and the page is no wider for them.
  await expect(gael.getByText("online now").first()).toBeAttached();
  await gael.setViewportSize({ width: 390, height: 844 });
  // Polled: the spot's tabs keep their wide place until the page hears of the
  // resize.
  await expect
    .poll(() => gael.evaluate(() => document.documentElement.scrollWidth))
    .toBe(390);

  // Fia's page is open in the other browser.
  await gael.goto("/riders/fia");
  await expect(gael.getByText("Online now")).toBeVisible(SLOW);
  await gael.getByRole("button", { name: "Friends", exact: true }).click(SLOW);
  await gael.getByRole("button", { name: "Remove friend" }).click();
  await expect(gael.getByRole("button", { name: "Add back" })).toBeVisible();
});

test("a link asks whoever opens it to add its rider", async ({
  request,
  as,
  page,
}) => {
  const { code } = await call(request, "hanna", "get", "/friends");
  const link = `/friends?add=${code}`;
  await page.goto(link);
  await expect(
    page.getByRole("heading", { name: "Sign in to add hanna" }),
  ).toBeVisible(SLOW);

  const ivo = await as("ivo");
  await open(ivo, link);
  await ivo.getByRole("button", { name: "Add friend" }).click(SLOW);
  await expect(friends(ivo).getByRole("link", { name: "hanna" })).toBeVisible();
  await expect(ivo.locator("[data-invite]")).toContainText("Added");

  await ivo.goto("/friends?add=nobody");
  await expect(ivo.getByText("This link does not work any more.")).toBeVisible(
    SLOW,
  );
});

test("a rider is found by their whole email, until they turn it off", async ({
  request,
  as,
}) => {
  await call(request, "juno", "get", "/friends");
  const kit = await as("kit");
  await open(kit, "/friends");
  await search(kit).fill("juno@example.com", SLOW);
  await expect(kit.getByRole("button", { name: "Add juno" })).toBeVisible();

  const juno = await as("juno");
  await open(juno, "/settings#privacy");
  const byEmail = juno.getByRole("switch", {
    name: "Riders with your email can find you",
  });
  const saved = juno.waitForResponse("**/api/friends/settings");
  await byEmail.click(SLOW);
  await saved;
  await juno.reload();
  await expect(byEmail).toHaveAttribute("aria-checked", "false", SLOW);
  await kit.reload();
  await search(kit).fill("juno@example.com", SLOW);
  await expect(kit.getByText("Nobody found by that email")).toBeVisible();
});

test("a long nickname keeps the Add button on the page", async ({
  request,
  as,
}) => {
  const long = "tadhg_with_a_long_nickname_1";
  // Only a rider with an activity is found by nickname.
  await ride(request, long);
  const orla = await as("orla");
  await open(orla, "/friends");
  await search(orla).fill("tadhg_with", SLOW);
  const add = orla.getByRole("button", { name: `Add ${long}` });
  for (const width of [320, 390, 1120]) {
    await orla.setViewportSize({ width, height: 800 });
    await expect(add).toBeInViewport({ ratio: 1, ...SLOW });
    // Nothing else may run off the side of the page either.
    await expect
      .poll(() => orla.evaluate(() => document.documentElement.scrollWidth))
      .toBeLessThanOrEqual(width);
  }
});
