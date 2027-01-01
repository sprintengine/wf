import { expect, irishDay, test, type Page } from "./fixtures";
import { ride } from "./rides";

/**
 * Two riders become friends, each in a browser of their own, and what each
 * then finds of the other about the site: on their pages, an event, a spot and
 * the leaderboards. It lasts a restart, and ends when one of them says so.
 */
const SLOW = { timeout: 30000 };

/** Opens a page that waits for a sign-in, and signs in on it. */
async function open(page: Page, path: string) {
  await page.goto(path);
  const main = page.getByRole("main");
  const button = main.getByRole("button", { name: "Sign in" });
  await button.click(SLOW);
  await expect(button).toHaveCount(0);
}

test("friends find each other by email and by link, and see what the other does", async ({
  as,
  crowd,
  world,
}) => {
  const [fia, gael, hugh] = ["fia", "gael", "hugh"].map((name) =>
    crowd.member(name),
  );
  for (const one of [fia, gael, hugh]) await one.get("/me");
  for (const km of [6, 9])
    await fia.ask(201, "POST", "/sessions", ride(km, 20 + km));
  await hugh.ask(201, "POST", "/sessions", ride(7, 24));
  const event = await hugh.ask(201, "POST", "/events", {
    kind: "cleanup",
    title: "Bull Island beach clean",
    spotId: "dollymount",
    day: irishDay(2),
    from: "12:00",
    to: "14:00",
    by: null,
    details: "",
    photoKey: null,
  });
  await fia.ask(204, "PUT", `/events/${event.id}/going`);

  // On a phone, by the whole of an address.
  const his = await as("gael", true);
  await open(his, "/friends");
  const search = his.getByRole("searchbox", {
    name: "Search by nickname or email",
  });
  await search.fill("fia@example.com", SLOW);
  await his.getByRole("button", { name: "Add fia" }).tap();
  await expect(his.locator("[data-found]")).toContainText("Added");

  // Until she adds him back he is told nothing of where she will be.
  await his.goto("/riders/fia");
  await expect(his.locator("[data-ride]")).toHaveCount(2, SLOW);
  await expect(his.getByRole("heading", { name: "Going to" })).toHaveCount(0);
  await his.goto(`/event/${event.id}`);
  await expect(his.locator("[data-event-page]")).toContainText("1 going", SLOW);
  await expect(his.locator("[data-event-page]")).not.toContainText("fia");

  // She opens the link he sent her.
  const { code } = await gael.get("/friends");
  const hers = await as("fia");
  await open(hers, `/friends?add=${code}`);
  await hers.getByRole("button", { name: "Add friend" }).click(SLOW);
  await expect(hers.locator("[data-friends]")).toContainText("gael");

  const seen = async () => {
    await his.goto("/riders/fia");
    await expect(
      his.getByRole("link", { name: "Bull Island beach clean" }),
    ).toBeVisible(SLOW);
    await his.goto(`/event/${event.id}`);
    await expect(his.locator("[data-event-page]")).toContainText("fia", SLOW);
    await his.goto("/spot/dollymount#social");
    const rides = his.locator("[data-social] [data-ride]");
    await expect(rides.filter({ hasText: "fiaFriend" }).first()).toBeVisible(
      SLOW,
    );
    await expect(rides.filter({ hasText: "hughFriend" })).toHaveCount(0);
  };
  await seen();
  await world.restart();
  await seen();

  // Online while her page is open, for as long as she lets that be seen.
  await fia.ask(204, "PUT", "/friends/online");
  await his.goto("/riders/fia");
  await expect(his.getByText("Online now")).toBeVisible(SLOW);
  await his.goto("/leaderboards");
  await his.getByRole("button", { name: /^Furthest in total/ }).tap(SLOW);
  const board = his.getByRole("region", { name: "Top 10 for total distance" });
  await expect(board).toContainText("fia, online now");
  await expect(board).toContainText("hugh");
  await fia.ask(204, "PUT", "/friends/settings", { showOnline: false });
  await his.goto("/riders/fia");
  await expect(his.locator("[data-ride]")).toHaveCount(2, SLOW);
  await expect(his.getByText("Online now")).toHaveCount(0);

  // He takes her off his list, and she is a stranger to him again.
  await his.getByRole("button", { name: "Friends", exact: true }).tap();
  await his.getByRole("button", { name: "Remove friend" }).tap();
  await expect(his.getByRole("button", { name: "Add back" })).toBeVisible();
  const { friends } = await fia.get(`/events/${event.id}`);
  expect(friends ?? []).toEqual([]);
  expect((await gael.get("/friends")).friends).toEqual([]);
  expect(await gael.get(`/events/${event.id}`)).not.toMatchObject({
    friends: ["fia"],
  });
});
