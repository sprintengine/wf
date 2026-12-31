import type { Page } from "@playwright/test";
import { movie } from "../../spot/web/video/testing";
import { SAMPLE_CLOCK } from "../columns";
import { AOIFE } from "./people";
import { expect, test } from "./fixtures";

/**
 * A video of a spot, sent from its page (spot/web/video) to the real API: from
 * the webcam's empty place where there is none, and beside one that is there.
 */
const dialog = (page: Page) => page.getByRole("dialog");
const file = {
  name: "beach.mp4",
  mimeType: "video/mp4",
  buffer: Buffer.from(movie({ made: "2026-09-12T12:34:56Z" })),
};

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

/** Signs in where the dialog asks, chooses the video and waits for its form. */
async function choose(page: Page) {
  const signIn = dialog(page).getByRole("button", {
    name: "Sign in to upload",
  });
  const input = dialog(page).getByLabel("Choose a video");
  await expect(signIn.or(input)).toBeVisible();
  if (await signIn.isVisible()) await signIn.click();
  await input.setInputFiles(file);
  await expect(dialog(page).getByLabel("Filmed", { exact: true })).toHaveValue(
    "2026-09-12T13:34",
  );
}

test("a spot with no webcam asks for a video, and takes one", async ({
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
  await expect(page.locator("[data-no-webcam]")).toContainText("webcam here");
  await page.getByRole("button", { name: "Help us out" }).click();
  await expect(dialog(page)).toContainText("Film Brandon");
  await expect(
    dialog(page).getByRole("link", { name: "Directions" }),
  ).toHaveAttribute("href", /destination=52\.\d+,-10\.\d+/);
  // Two hundred metres off, then there.
  await page.context().grantPermissions(["geolocation"]);
  await page
    .context()
    .setGeolocation({ latitude: 52.27379, longitude: -10.0376, accuracy: 8 });
  await dialog(page).getByRole("button", { name: "Show where I am" }).click();
  await expect(dialog(page)).toContainText("Stand 200 m to the west");
  await page
    .context()
    .setGeolocation({ latitude: 52.27379, longitude: -10.04052, accuracy: 8 });
  await expect(dialog(page)).toContainText("You’re here");
  await dialog(page).getByRole("button", { name: "Upload" }).click();

  await choose(page);
  await dialog(page).getByLabel("Wind, knots").fill("20");
  await dialog(page).getByLabel("Gusts, knots").fill("30");
  const map = dialog(page).getByRole("button", { name: /Where you filmed it/ });
  await map.click({ position: { x: 60, y: 60 } });
  const sent = page.waitForRequest(
    (r) => r.method() === "POST" && r.url().endsWith("/api/videos"),
  );
  await dialog(page).getByRole("button", { name: "Send" }).click();
  expect((await sent).postDataJSON()).toMatchObject({
    spotId: "brandon",
    filmedAt: "2026-09-12T12:34:56.000Z",
    timeFrom: "file",
    placeFrom: "rider",
    felt: { windKn: 20, gustKn: 30, note: null },
  });
  await expect(dialog(page)).toContainText("Thanks, we have it");
  await dialog(page).getByRole("button", { name: "Done" }).click();
  await expect(dialog(page)).toHaveCount(0);
});

test("a spot with a webcam takes another, and a link opens it", async ({
  as,
}) => {
  const page = await as(AOIFE);
  await page.goto("/spot/kilcrea");
  await page.getByRole("button", { name: /^Add a video/ }).click();
  await expect(dialog(page)).toContainText("Film Kilcrea");
  await dialog(page).getByRole("button", { name: "Upload" }).click();
  await expect(dialog(page)).toContainText("Upload your video");
  await page.goto("/spot/kilcrea?video");
  await choose(page);
  // Typed over, it is the rider's time.
  await dialog(page)
    .getByLabel("Filmed", { exact: true })
    .fill("2026-09-12T10:00");
  const sent = page.waitForRequest(
    (r) => r.method() === "POST" && r.url().endsWith("/api/videos"),
  );
  await dialog(page).getByRole("button", { name: "Send" }).click();
  expect((await sent).postDataJSON()).toMatchObject({
    filmedAt: "2026-09-12T09:00:00.000Z",
    timeFrom: "rider",
    placeFrom: "spot",
  });
  await expect(dialog(page)).toContainText("Hang tight");
});
