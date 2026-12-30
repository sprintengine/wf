import { expect, test } from "./fixtures";

/**
 * Sharing a spot and a day at it: the dialog, the link it copies, the page
 * that link opens, and what a chat reads of it. The words and the pictures
 * are tested in share/.
 */
test("a spot and a day at it are shared by a link", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  // A browser with no share sheet of its own, on either project.
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "share", { value: undefined });
  });
  const copied = () => page.evaluate(() => navigator.clipboard.readText());
  await page.goto("/spot/brandon");
  const open = page.getByRole("button", { name: "Share Brandon Bay" });
  const dialog = page.getByRole("dialog", { name: "Share Brandon Bay" });
  const choice = dialog.getByRole("group", { name: "What to share" });

  // It opens on the day the page is on, today's; the spot is beside it.
  await open.click();
  const day = choice.getByRole("button").first();
  await expect(day).toHaveAttribute("aria-pressed", "true");
  const today = await day.textContent();
  await choice.getByRole("button", { name: "The spot" }).click();
  await expect(
    choice.getByRole("button", { name: "The spot" }),
  ).toHaveAttribute("aria-pressed", "true");
  const picture = dialog.locator("[data-share-picture]");
  await expect
    .poll(() => picture.evaluate((el: HTMLImageElement) => el.naturalWidth))
    .toBe(1200);
  await dialog.getByRole("button", { name: "Copy link" }).click();
  await expect(dialog.getByText("Link copied")).toBeVisible();
  expect(new URL(await copied()).pathname).toBe("/spot/brandon");
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();

  // On another day, it is that day.
  await page.locator("[data-day-card]").nth(1).click();
  await open.click();
  await expect(day).toHaveAttribute("aria-pressed", "true");
  await expect(day).not.toHaveText(today!);
  const said = (await day.textContent())!;
  await dialog.getByRole("button", { name: "Copy link" }).click();
  await expect(dialog.getByText("Link copied")).toBeVisible();
  const link = new URL(await copied());
  expect(link.search).toMatch(/^\?day=\d{4}-\d\d-\d\d$/);

  // The link opens the page on that day.
  await page.goto(link.pathname + link.search);
  await open.click();
  await expect(day).toHaveText(said);
  await expect(day).toHaveAttribute("aria-pressed", "true");
});

test("the device's own share sheet is given the link", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "share", {
      value: async (data: ShareData) => {
        document.documentElement.dataset.shared = data.url;
      },
    });
  });
  await page.goto("/spot/brandon");
  await page.getByRole("button", { name: "Share Brandon Bay" }).click();
  const dialog = page.getByRole("dialog", { name: "Share Brandon Bay" });
  await dialog.getByRole("button", { name: "Share", exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(page.locator("html")).toHaveAttribute(
    "data-shared",
    /\/spot\/brandon\?day=\d{4}-\d\d-\d\d$/,
  );
});

test("a chat is sent the spot's own picture", async ({ page }) => {
  const html = await (await page.request.get("/spot/brandon")).text();
  const image = /property="og:image"\s+content="([^"]+)"/.exec(html)![1];
  const answer = await page.request.get(image);
  expect(answer.status()).toBe(200);
  expect(answer.headers()["content-type"]).toBe("image/png");
  expect((await page.request.get("/share/spot/nowhere.png")).status()).toBe(
    404,
  );
});
