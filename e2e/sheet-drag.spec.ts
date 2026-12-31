import {
  closeSettings,
  expect,
  openFromMenu,
  pullSheet,
  settingsDialog,
  test,
  type Page,
} from "./fixtures";

/**
 * A phone's sheet is put away by its handle (ui/sheetDrag.ts): every one is
 * the kit's dialog, so the spot page's "Model and rows" stands for them all.
 */
test.use({
  viewport: { width: 390, height: 520 },
  isMobile: true,
  hasTouch: true,
});

const rows = (page: Page) =>
  page.getByRole("dialog", { name: "Model and rows" });

async function openRows(page: Page) {
  await page.locator("[data-rows-button]").click();
  await expect(rows(page)).toBeVisible();
  // Risen into place.
  await rows(page).evaluate((el) =>
    Promise.all(el.getAnimations().map((a) => a.finished)),
  );
}

test("a sheet follows a finger down and closes; a short pull springs back", async ({
  page,
}) => {
  await page.goto("/spot/brandon");
  await expect(page.locator("[data-rows-button]")).toBeVisible({
    timeout: 30000,
  });
  await openRows(page);
  const sheet = rows(page);
  // The browser's pull to refresh is off while it is open.
  const overscroll = () =>
    page.evaluate(
      () => getComputedStyle(document.documentElement).overscrollBehaviorY,
    );
  expect(await overscroll()).toBe("none");
  // The handle and no X: the close button is a screen reader's, until the
  // keyboard comes to it.
  const close = sheet.getByRole("button", { name: "Close", exact: true });
  await expect(close).toHaveCount(1);
  expect((await close.boundingBox())!.width).toBeLessThanOrEqual(1);
  await page.keyboard.press("Tab");
  await expect(close).toBeFocused();
  expect((await close.boundingBox())!.width).toBeGreaterThanOrEqual(40);

  // Not far enough: back where it was.
  const top = (await sheet.boundingBox())!.y;
  await pullSheet(page, sheet, { by: 60 });
  await expect.poll(async () => (await sheet.boundingBox())!.y).toBe(top);
  await pullSheet(page, sheet);
  await expect(sheet).toBeHidden();
  expect(await overscroll()).toBe("auto");

  // Opened again it is in its place, and its body pulls it too, but only
  // once there is nothing above to scroll to.
  await openRows(page);
  const at = { x: 60, y: 260 };
  const body = sheet.locator("[data-rows-sheet]").locator("..");
  await body.evaluate((el) => el.scrollTo(0, 200));
  expect(await body.evaluate((el) => el.scrollTop)).toBeGreaterThan(50);
  await pullSheet(page, sheet, { by: 250, at });
  await expect(sheet).toBeVisible();
  await expect.poll(() => body.evaluate((el) => el.scrollTop)).toBe(0);
  await pullSheet(page, sheet, { by: 250, at });
  await expect(sheet).toBeHidden();
});

test("Settings fills a phone's screen: an X and no handle", async ({
  page,
}) => {
  await page.goto("/");
  await openFromMenu(page, "Settings");
  await expect(settingsDialog(page)).toBeVisible();
  await expect(settingsDialog(page).locator("[data-sheet-handle]")).toHaveCount(
    0,
  );
  await closeSettings(page);
});
