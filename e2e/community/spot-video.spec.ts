import type { Page } from "@playwright/test";
import { movie } from "../../spot/web/video/testing";
import { SAMPLE_CLOCK } from "../columns";
import { AOIFE } from "./people";
import { expect, test } from "./fixtures";

/**
 * A view for a webcam (spot/web/video), sent to the real API: a video chosen
 * for a spot, and one filmed on the page by a phone with no spot named.
 */
test.use({
  launchOptions: {
    args: [
      "--use-fake-device-for-media-stream",
      "--use-fake-ui-for-media-stream",
    ],
  },
});

/** The spot from above, as a published set has it: the sea, in one colour. */
async function withPicture(page: Page) {
  await page.route("**/satellite/spots.json", (route) =>
    route.fulfill({
      json: {
        schemaVersion: 1,
        kind: "satellite-spots",
        base: "satellite/v0123456789ab/",
        zoom: 14.5,
        width: 1200,
        height: 600,
        attribution: "Contains modified Copernicus Sentinel data",
        spots: [
          {
            id: "brandon",
            lonLat: [-10.024, 52.276],
            high: "brandon-high.webp",
            low: "brandon-low.webp",
          },
        ],
      },
    }),
  );
  await page.route("**/satellite/v0123456789ab/*.webp", (route) =>
    route.fulfill({
      body: Buffer.from(
        "UklGRh4AAABXRUJQVlA4TBEAAAAvC0ABAAdQt6IUr/+BiOh/AAA=",
        "base64",
      ),
      contentType: "image/webp",
    }),
  );
}

const heading = (page: Page, name: string | RegExp) =>
  page.getByRole("heading", { name });
const sending = (page: Page) =>
  page.waitForRequest(
    (r) => r.method() === "POST" && r.url().endsWith("/api/videos"),
  );
/** Portrane's rocks: 5 km or less from the spot, and nobody's listed point. */
const ROCKS = { latitude: 53.492925, longitude: -6.100237, accuracy: 8 };

test("a spot with no webcam asks for one, and a video of it says where and which way", async ({
  as,
}) => {
  const page = await as(AOIFE);
  await page.clock.setFixedTime(SAMPLE_CLOCK);
  await withPicture(page);
  await page.goto("/spot/brandon");
  await expect(page.locator("[data-photo-loupe]")).toBeVisible({
    timeout: 30000,
  });
  await page.getByRole("button", { name: "Webcam", exact: true }).click();
  const empty = page.locator("[data-no-webcam]");
  await expect(empty).toContainText("webcam here");
  await empty.getByRole("link", { name: "Add a webcam" }).click();
  await expect(page).toHaveURL(/\/add-webcam\?spot=brandon$/);
  await expect(heading(page, "Add a Force 5 webcam")).toBeVisible();
  await expect(page.locator("[data-reward]")).toContainText("100 points");
  await expect(page.getByRole("link", { name: "Back" })).toHaveCount(0);

  // A laptop's camera looks at its owner.
  const choose = page.getByRole("button", { name: "Choose a video" });
  await expect(choose).toBeVisible();
  await expect(page.getByRole("button", { name: "Take video" })).toHaveCount(0);
  const asked = page.waitForEvent("filechooser");
  await choose.click();
  await (
    await asked
  ).setFiles({
    name: "beach.mp4",
    mimeType: "video/mp4",
    buffer: Buffer.from(movie({ made: "2026-09-12T12:34:56Z" })),
  });
  await expect(page.locator("[data-clip]")).toContainText("13:34");
  await expect(heading(page, "Did you film it here?")).toBeVisible();

  const way = page.getByRole("slider", { name: "Which way it looks" });
  await way.focus();
  await way.press("ArrowRight");
  await page.getByRole("button", { name: "Zoom out" }).click();
  const map = page.getByRole("region", { name: /Where you filmed it/ });
  await expect(map).toHaveAttribute("data-drawn", "", { timeout: 30000 });
  const box = (await map.boundingBox())!;
  await page.mouse.move(box.x + 60, box.y + 60);
  await page.mouse.down();
  await page.mouse.move(box.x + 90, box.y + 80, { steps: 4 });
  await page.mouse.up();
  await expect(heading(page, /^Looking /)).toBeVisible();
  await page.getByLabel("Name, optional").fill("The pier");

  const sent = sending(page);
  await page.getByRole("button", { name: "Send" }).click();
  expect((await sent).postDataJSON()).toMatchObject({
    spotId: "brandon",
    filmedAt: "2026-09-12T12:34:56.000Z",
    timeFrom: "file",
    placeFrom: "rider",
    facingFrom: "rider",
    name: "The pier",
  });
  await expect(heading(page, "Thanks, we have it")).toBeVisible();
  await page.getByRole("link", { name: "Done" }).click();
  await expect(page).toHaveURL(/\/spot\/brandon$/);
});

test("a phone films it on the page, and the place, the time and the way it looks come with it", async ({
  browser,
  baseURL,
}) => {
  const context = await browser.newContext({
    baseURL,
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    geolocation: ROCKS,
    permissions: ["geolocation", "camera"],
  });
  await context.addInitScript(
    (name) => localStorage.setItem("wingfoil:dev-user", name),
    AOIFE,
  );
  const page = await context.newPage();
  await page.goto("/add-webcam");
  await page.getByRole("button", { name: "Take video" }).tap();
  const shoot = page.getByRole("button", { name: "Start filming" });
  await expect(shoot).toBeEnabled();
  const before = Date.now();
  await shoot.tap();
  // Held upright, its back to the east.
  await page.evaluate(() => {
    for (let i = 0; i < 3; i++)
      window.dispatchEvent(
        new DeviceOrientationEvent("deviceorientationabsolute", {
          alpha: 270,
          beta: 90,
          gamma: 0,
          absolute: true,
        }),
      );
  });
  await expect(page.getByRole("timer")).toHaveText("0:02");
  await expect(page.getByRole("button", { name: "Close" })).toHaveCount(0);
  await page.getByRole("button", { name: "Stop filming" }).tap();

  await expect(heading(page, "Looking east")).toBeVisible();
  const send = page.getByRole("button", { name: "Send" });
  const sent = sending(page);
  await send.tap();
  const body = (await sent).postDataJSON();
  expect(body).toMatchObject({
    timeFrom: "file",
    placeFrom: "file",
    lat: ROCKS.latitude,
    lon: ROCKS.longitude,
    facingFrom: "compass",
    name: null,
    file: { accuracyM: 8, takenFrom: "recorder", camera: expect.any(String) },
  });
  expect(body.facing).toBeCloseTo(90, 0);
  expect(Date.parse(body.filmedAt)).toBeGreaterThanOrEqual(before);
  await expect(heading(page, "Thanks, we have it")).toBeVisible();
  await context.close();
});

test("a film outlives the signal: no map, no spots and a failed send, then sent", async ({
  browser,
  baseURL,
}) => {
  const context = await browser.newContext({
    baseURL,
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    geolocation: ROCKS,
    permissions: ["geolocation", "camera"],
  });
  await context.addInitScript(
    (name) => localStorage.setItem("wingfoil:dev-user", name),
    AOIFE,
  );
  const page = await context.newPage();
  const lost = [/\/assets\/PlaceMap-.*\.js/, /riding-locations[^/]*\.json/];
  for (const url of lost) await page.route(url, (route) => route.abort());
  await page.goto("/add-webcam");
  await page.getByRole("button", { name: "Take video" }).tap();
  const shoot = page.getByRole("button", { name: "Start filming" });
  await expect(shoot).toBeEnabled();
  await shoot.tap();
  await expect(page.getByRole("timer")).toHaveText("0:01");
  await context.setOffline(true);
  await page.getByRole("button", { name: "Stop filming" }).tap();

  await expect(
    page.getByRole("button", { name: "Load the map" }),
  ).toBeVisible();
  const send = page.getByRole("button", { name: "Send" });
  await send.tap();
  await expect(page.getByRole("alert")).toBeVisible();

  await context.setOffline(false);
  for (const url of lost) await page.unroute(url);
  await send.tap();
  await expect(heading(page, "Thanks, we have it")).toBeVisible();
  await context.close();
});
