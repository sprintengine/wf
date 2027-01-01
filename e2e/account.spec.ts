import {
  expect,
  helpPart,
  openMenu,
  openPart,
  partList,
  siteNav,
  test,
  type Page,
} from "./fixtures";

/**
 * Your account and Help, each a page with its list (ui/ListPage.tsx), and the
 * addresses their parts had while they were pages and dialogs of their own.
 *
 * And the pages with a sign-in of their own, opened by a rider who has signed in
 * on this device before. The top bar loads the sign-in there too
 * (ui/AccountFace.tsx), and the two at once take the whole page down: Clerk's
 * provider throws on a second one, and so does the dev identities' in this
 * build (shared/web/auth.tsx).
 */
async function signedIn(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem("wingfoil:signed-in", "1");
    localStorage.setItem("wingfoil:dev-user", "account-ann");
  });
}

const failed = (page: Page) =>
  page.getByRole("heading", { name: "This page didn’t load" });

test("a signed-in rider's account page opens", async ({ page }) => {
  await signedIn(page);
  await page.goto("/account#general");
  await expect(
    openPart(page).getByRole("button", { name: /^Nickname/ }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Site menu" })).toBeVisible();
  await expect(page).toHaveTitle(/^Your account/);
});

test("signed out, the account page offers the sign-in", async ({ page }) => {
  await page.goto("/account#general");
  await expect(
    page.getByRole("heading", { name: "Sign in to see your account" }),
  ).toBeVisible();
});

const ACCOUNT_ROWS = [
  "General",
  "Activities",
  "Events",
  "Friends",
  "Contributions",
  "Wind strength",
  "Wind direction",
  "Riding upwind",
  "Forecast",
  "Units",
  "Look and weight",
  "Notifications",
  "Privacy",
];

/** The names in a page's list, without what a phone says a setting stands at. */
const rows = async (page: Page, title: "Your account" | "Help") => {
  await expect(partList(page, title)).toBeVisible();
  return partList(page, title)
    .locator("a[data-row] > span:nth-child(2)")
    .allTextContents();
};

test("the account is its list, with a part beside it", async ({ page }) => {
  await page.goto("/account");
  const list = partList(page, "Your account");
  await expect(list).toBeVisible();
  expect(await rows(page, "Your account")).toEqual(ACCOUNT_ROWS);
  await expect(list.locator('[aria-current="page"]')).toHaveText("General");
  await expect(page).toHaveTitle(/^Your account/);
  await list.locator("a", { hasText: "Units" }).click();
  await expect(page).toHaveURL(/\/settings#units$/);
  await expect(
    openPart(page).getByRole("heading", { level: 1, name: "Units" }),
  ).toBeVisible();
  await expect(list.locator('[aria-current="page"]')).toHaveAttribute(
    "data-row",
    "units",
  );
  await expect(openPart(page).locator("[data-back]")).toBeHidden();
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("the list is the first screen, and a part the next", async ({
    page,
  }) => {
    await page.goto("/account");
    const list = partList(page, "Your account");
    await expect(list).toBeVisible();
    expect(await rows(page, "Your account")).toEqual(ACCOUNT_ROWS);
    await expect(openPart(page)).toHaveCount(0);
    // The list has a name in the tab, with no part open to give it one.
    await expect(page).toHaveTitle(/^Your account/);
    await list.locator("a", { hasText: "Units" }).click();
    await expect(page).toHaveTitle(/^Settings/);
    await expect(
      openPart(page).getByRole("heading", { level: 1, name: "Units" }),
    ).toBeVisible();
    await expect(list).toBeHidden();
    await openPart(page).locator("[data-back]").click();
    await expect(list).toBeVisible();
    await expect(openPart(page)).toHaveCount(0);
    // The phone's own way back does the same.
    await list.locator("a", { hasText: "Privacy" }).click();
    await expect(openPart(page)).toBeVisible();
    await page.goBack();
    await expect(list).toBeVisible();
  });
});

// Every address a part had before it was in a list: a bookmark, a link in a
// message, the installed app's own.
for (const [address, title, name] of [
  ["/dashboard", "Your account", "Every activity in one place"],
  ["/friends", "Your account", "Sign in to add friends"],
  ["/contributions", "Your account", "Sign in to see your contributions"],
  ["/account#events", "Your account", "Sign in to see your events"],
  ["/settings#wind", "Your account", "Wind strength"],
  ["/settings#notifications", "Your account", "Notifications"],
  ["/?settings", "Your account", null],
  ["/?about", "Help", null],
  ["/help#stars", "Help", "Stars"],
] as const)
  test(`${address} opens ${name ?? "the list"} in ${title}`, async ({
    page,
  }) => {
    await page.goto(address);
    if (name)
      await expect(
        openPart(page).getByRole("heading", { level: 1, name }),
      ).toBeVisible();
    await expect(partList(page, title)).toBeVisible();
  });

test("Help's parts are pages of its list, and the menu lights the list a page is in", async ({
  page,
}) => {
  await page.goto("/help");
  expect((await rows(page, "Help")).slice(0, 2)).toEqual([
    "The map’s key",
    "Stars",
  ]);
  await helpPart(page, "Water depth");
  await expect(page).toHaveURL(/\/help#foil$/);
  const lit = async (path: string, name: string) => {
    await page.goto(path);
    await openMenu(page);
    await expect(siteNav(page).locator("[aria-current]")).toHaveText(name);
  };
  await lit("/help#foil", "Help");
  await lit("/ai", "Help");
  await lit("/friends", "Your account");
  await lit("/settings#units", "Your account");
});

for (const path of ["/contributions", "/add-webcam", "/community", "/market"])
  test(`${path} opens for a signed-in rider`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    // The top bar's own sign-in has arrived, which is when a second would mount.
    const rider = page.waitForResponse(/\/assets\/AccountRider-/);
    await signedIn(page);
    await page.goto(path);
    await rider;
    await page.waitForLoadState("networkidle");
    await expect(page.getByRole("button", { name: "Site menu" })).toBeVisible();
    await expect(failed(page)).toHaveCount(0);
    expect(errors).toEqual([]);
  });

test("a page whose bundle does not arrive says so, and reloads", async ({
  page,
}) => {
  await page.route(/\/assets\/AccountPages-/, (route) => route.abort());
  await page.goto("/account#general");
  await expect(failed(page)).toBeVisible();
  await page.unroute(/\/assets\/AccountPages-/);
  await page.getByRole("button", { name: "Reload" }).click();
  await expect(
    page.getByRole("heading", { name: "Sign in to see your account" }),
  ).toBeVisible();
});
