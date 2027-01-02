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
  // The sample's now is a night: the picture is of that hour, in the dark, and says so.
  const night = webcam(page).locator("[data-webcam-night]");
  await expect(night).toHaveText("Night");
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
  await expect(night).toHaveCount(0);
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
  const beach = /^The beach at Portrane/;
  const rocks = /^The bay over the rocks/;
  const towerBay = /^Tower Bay from the cliff/;
  const picture = webcam(page).locator("[data-webcam-picture]").first();
  const drawn = () =>
    expect(picture).toHaveAttribute("data-drawn", "true", { timeout: 60000 });
  // The open beaches take a while to start where there is no graphics card.
  test.slow();
  await expect(canvas).toHaveAttribute("aria-label", beach, { timeout: 30000 });
  const next = page.getByRole("button", { name: "Next webcam" });
  await next.click();
  await expect(canvas).toHaveAttribute("aria-label", rocks);
  await drawn();
  await next.click();
  await expect(canvas).toHaveAttribute("aria-label", towerBay);
  await next.click();
  await expect(canvas).toHaveAttribute("aria-label", beach);
  await page.getByRole("button", { name: "Previous webcam" }).click();
  await expect(canvas).toHaveAttribute("aria-label", towerBay);
  await drawn();
  expect(errors).toEqual([]);
  await expect(webcam(page).locator("[data-webcam-name]")).toHaveText(
    "Tower Bay",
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

/** Changes a shader on its way to the graphics card, or refuses smoothed edges in the scene's format. */
async function spoil(page: Page, how: "shader" | "edges" | "scene") {
  await page.addInitScript((how) => {
    const gl = WebGL2RenderingContext.prototype;
    const { shaderSource, renderbufferStorageMultisample } = gl;
    gl.shaderSource = function (shader, source) {
      let text = source;
      const water = source.includes("float ruffled");
      if (how === "shader" && water) text += "\nbroken";
      if (how === "scene" && source.includes("uRaw;"))
        text = text.replace("o = vec4(ok(c.r)", "c *= 0.0; o = vec4(ok(c.r)");
      shaderSource.call(this, shader, text);
    };
    gl.renderbufferStorageMultisample = function (target, n, format, w, h) {
      if (how === "edges" && format === gl.RGBA16F) return;
      renderbufferStorageMultisample.call(this, target, n, format, w, h);
    };
  }, how);
}
/** How bright the middle of the webcam is on the screen, 0 to 255. */
async function brightness(page: Page) {
  const png = (await webcam(page).screenshot()).toString("base64");
  return page.evaluate(async (data) => {
    const img = new Image();
    img.src = `data:image/png;base64,${data}`;
    await img.decode();
    const c = document.createElement("canvas");
    c.width = c.height = 1;
    const g = c.getContext("2d")!;
    const { width: w, height: h } = img;
    g.imageSmoothingQuality = "high";
    g.drawImage(img, w * 0.1, h * 0.3, w * 0.25, h * 0.4, 0, 0, 1, 1);
    const [r, green, b] = g.getImageData(0, 0, 1, 1).data;
    return (r + green + b) / 3;
  }, png);
}
const drawn = (page: Page) =>
  expect(webcam(page).locator("[data-webcam-picture]").first()).toHaveAttribute(
    "data-drawn",
    "true",
    { timeout: 40000 },
  );

test("a card that cannot smooth edges still draws the webcam", async ({
  page,
}) => {
  await spoil(page, "edges");
  await withPicture(page);
  await page.goto("/spot/kilcrea?at=best");
  await drawn(page);
  await expect.poll(() => brightness(page)).toBeGreaterThan(50);
});

for (const [how, why, what] of [
  ["shader", "shader", "a shader that the card will not take"],
  ["scene", "blank", "a picture that comes out black"],
] as const)
  test(`${what} takes the webcam away`, async ({ page }) => {
    await spoil(page, how);
    await withPicture(page);
    const said = page.waitForEvent("console", {
      predicate: (m) => m.text().startsWith(`Webcam not drawn: ${why}.`),
      timeout: 40000,
    });
    await page.goto("/spot/kilcrea?at=best");
    await said;
    await expect(webcam(page)).toHaveCount(0);
    await expect(page.locator("[data-card-wind]")).toBeVisible();
  });

test("a lost graphics card is tried once more", async ({ page }) => {
  await withPicture(page);
  await page.goto("/spot/kilcrea?at=best");
  const lose = () =>
    webcam(page)
      .locator("canvas")
      .evaluate((canvas: HTMLCanvasElement) =>
        canvas
          .getContext("webgl2")!
          .getExtension("WEBGL_lose_context")!
          .loseContext(),
      );
  await drawn(page);
  const first = await webcam(page).locator("canvas").elementHandle();
  await lose();
  await expect
    .poll(() => first!.evaluate((canvas) => canvas.isConnected))
    .toBe(false);
  await drawn(page);
  await lose();
  await expect(webcam(page)).toHaveCount(0);
});

for (const [why, said] of [
  ["graphics", "3D graphics are off"],
  ["shader", "drawing failed"],
  ["download", "it didn’t download"],
] as const)
  test(`no webcam for want of ${why} says so, and is tried again`, async ({
    page,
  }) => {
    if (why === "shader") await spoil(page, "shader");
    if (why === "graphics")
      await page.addInitScript(() => {
        const original = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function (
          this: HTMLCanvasElement,
          kind: string,
          ...rest: unknown[]
        ) {
          return kind === "webgl2"
            ? null
            : original.call(this, kind as "2d", ...(rest as []));
        } as typeof original;
      });
    await page.route("**/satellite/spots.json", (route) =>
      route.fulfill({
        json: {
          schemaVersion: 1,
          kind: "satellite-spots",
          base: "satellite/v0123456789ab/",
          zoom: 14.5,
          width: 1200,
          height: 600,
          attribution: "Sample",
          spots: [
            {
              id: "kilcrea",
              lonLat: [-6.1755, 53.4691],
              high: "kilcrea-high.webp",
              low: "kilcrea-low.webp",
            },
          ],
        },
      }),
    );
    let cut = why === "download";
    await page.route(/\/assets\/malahide-north/, (route) =>
      cut ? route.fulfill({ status: 404 }) : route.fallback(),
    );
    await page.goto("/spot/kilcrea?at=best");
    const problem = page.locator("[data-webcam-problem]");
    await expect(problem).toContainText(`No webcam: ${said}`, {
      timeout: 40000,
    });
    await expect(page.locator("[data-photo-loupe]")).toBeVisible();
    if (why !== "download") return;
    cut = false;
    await problem.click();
    await drawn(page);
    await expect(problem).toHaveCount(0);
  });

test("a spot without a photo has no webcam", async ({ page }) => {
  await page.goto("/spot/brandon");
  await expect(page.locator("[data-card-wind]")).toBeVisible({
    timeout: 30000,
  });
  await expect(webcam(page)).toHaveCount(0);
});
