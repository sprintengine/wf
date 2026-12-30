import { expect, test, type Page } from "./fixtures";

/**
 * The webcam on a spot's page (spot/web/webcam): the picture shown first beside
 * the hour's cards, a photo with its water drawn from the forecast. One still
 * picture is drawn here (reduced motion), since WebGL runs in software.
 */
test.use({ reducedMotion: "reduce" });

const webcam = (page: Page) => page.locator("[data-webcam]");
const label = (page: Page) =>
  webcam(page).locator("[data-webcam-label]").first();

async function withPicture(page: Page) {
  await page.route("**/satellite/spots.json", (route) =>
    route.fulfill({ status: 404 }),
  );
}

test("a spot with a webcam draws its hour, and opens it large", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await withPicture(page);
  await page.goto("/spot/kilcrea");
  await expect(
    webcam(page).locator("[data-webcam-picture]").first(),
  ).toHaveAttribute("data-drawn", "true", { timeout: 60000 });
  // The sample's now is a night: the picture is of that hour, in the dark.
  await expect(label(page)).toHaveText(/^Force 5 model · \d{2}:00 forecast$/);
  await expect(webcam(page).locator("[data-webcam-wind]")).toHaveText(
    /^\d+ kn(, gusts \d+)? from [NESW]{1,3}$/,
  );
  // Paused from the start for a reader who asks for less motion. Playing is a
  // press of its own, that does not open the picture large; a machine that
  // cannot keep up may pause it again by itself.
  await page.getByRole("button", { name: "Play the webcam" }).click();
  await expect(webcam(page).locator("[data-webcam-play]")).toHaveCount(1);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  // Another day picked, another hour drawn.
  await page.locator("[data-day-card]").nth(2).click();
  await expect(label(page)).toHaveText(/· Tue \d{2}:00 forecast$/);
  await page
    .getByRole("button", { name: /^See Malahide Estuary/ })
    .click({ position: { x: 20, y: 60 } });
  const large = page.getByRole("dialog", {
    name: "Malahide Estuary, north side",
  });
  await expect(large.locator("[data-webcam-picture]")).toHaveAttribute(
    "data-drawn",
    "true",
    { timeout: 60000 },
  );
  await page.keyboard.press("Escape");
  await expect(large).toBeHidden();
  expect(errors).toEqual([]);
});

test("a browser without WebGL is not left an empty frame", async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (
      this: HTMLCanvasElement,
      kind: string,
      ...rest: unknown[]
    ) {
      return kind.startsWith("webgl")
        ? null
        : original.call(this, kind as "2d", ...(rest as []));
    } as typeof original;
  });
  await withPicture(page);
  await page.goto("/spot/kilcrea");
  await expect(page.locator("[data-card-wind]")).toBeVisible({
    timeout: 30000,
  });
  await expect(webcam(page)).toHaveCount(0, { timeout: 30000 });
});

test("a spot without a photo has no webcam", async ({ page }) => {
  await page.goto("/spot/brandon");
  await expect(page.locator("[data-card-wind]")).toBeVisible({
    timeout: 30000,
  });
  await expect(webcam(page)).toHaveCount(0);
});
