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

test("a spot with a webcam draws its hour, and plays", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await withPicture(page);
  await page.goto("/spot/kilcrea");
  await expect(
    webcam(page).locator("[data-webcam-picture]").first(),
  ).toHaveAttribute("data-drawn", "true", { timeout: 60000 });
  // The sample's now is a night: the picture is of that hour, in the dark.
  await expect(label(page)).toHaveText("Force 5");
  const wind = webcam(page).locator("[data-webcam-wind]");
  await expect(wind).toHaveText(/^\d+ kn(, gusts \d+)? from [NESW]{1,3}$/);
  // Paused from the start for a reader who asks for less motion. Playing is one
  // press; a machine that cannot keep up may pause it again by itself.
  await page.getByRole("button", { name: "Play the webcam" }).click();
  await expect(webcam(page).locator("[data-webcam-play]")).toHaveCount(1);
  // Another day picked, another hour drawn.
  const before = await wind.innerText();
  await page.locator("[data-day-card]").nth(2).click();
  await expect(wind).not.toHaveText(before, { useInnerText: true });
  expect(errors).toEqual([]);
});

test("a spot with several webcams goes round them by its arrows", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await withPicture(page);
  await page.goto("/spot/portrane");
  const canvas = webcam(page).locator("canvas");
  const rocks = /over the rocks/;
  const cliff = /from the cliff/;
  const picture = webcam(page).locator("[data-webcam-picture]").first();
  const drawn = () =>
    expect(picture).toHaveAttribute("data-drawn", "true", { timeout: 60000 });
  await expect(canvas).toHaveAttribute("aria-label", rocks, { timeout: 30000 });
  await drawn();
  await page.getByRole("button", { name: "Next webcam" }).click();
  await expect(canvas).toHaveAttribute("aria-label", cliff);
  await drawn();
  await page.getByRole("button", { name: "Next webcam" }).click();
  await expect(canvas).toHaveAttribute("aria-label", rocks);
  await page.getByRole("button", { name: "Previous webcam" }).click();
  await expect(canvas).toHaveAttribute("aria-label", cliff);
  await drawn();
  expect(errors).toEqual([]);
  await expect(webcam(page).locator("[data-webcam-name]")).toHaveText(
    "The cliff",
  );
  // One webcam has nothing to go to.
  await page.goto("/spot/kilcrea");
  await expect(webcam(page)).toBeVisible({ timeout: 30000 });
  await expect(page.getByRole("button", { name: "Next webcam" })).toHaveCount(
    0,
  );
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
