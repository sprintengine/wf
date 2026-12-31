import { expect, test, type Page } from "./fixtures";

/**
 * The pages with a sign-in of their own, opened by a rider who has signed in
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
  await page.goto("/account");
  await expect(
    page.getByRole("button", { name: "Change nickname" }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Site menu" })).toBeVisible();
  await expect(page).toHaveTitle(/^Your account/);
});

test("signed out, the account page offers the sign-in", async ({ page }) => {
  await page.goto("/account");
  await expect(
    page.getByRole("heading", { name: "Sign in to see your account" }),
  ).toBeVisible();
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
  await page.route(/\/assets\/AccountPage-/, (route) => route.abort());
  await page.goto("/account");
  await expect(failed(page)).toBeVisible();
  await page.unroute(/\/assets\/AccountPage-/);
  await page.getByRole("button", { name: "Reload" }).click();
  await expect(
    page.getByRole("heading", { name: "Sign in to see your account" }),
  ).toBeVisible();
});
