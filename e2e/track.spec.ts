import { expect, test } from "./fixtures";

/**
 * A rider's session on the chart (/track): a GPX file is opened in the page
 * and drawn there. The figures are tested in sessions/shared/track.test.ts;
 * this is that a file is read, drawn, and goes nowhere.
 */

/**
 * Ten minutes of reaching off Dollymount, a point a second. The activity has a
 * name and type that a rider made up, which the page must not mind.
 */
function gpx() {
  const start = Date.parse("2026-09-13T13:00:00Z");
  const points = Array.from({ length: 601 }, (_, i) => {
    const leg = Math.floor(i / 100);
    const along = leg % 2 ? 100 - (i % 100) : i % 100;
    const lat = 53.355 + along * 0.00005 + leg * 0.0003;
    const lon = -6.13 + along * 0.0001;
    return `<trkpt lat="${lat}" lon="${lon}"><time>${new Date(start + i * 1000).toISOString()}</time></trkpt>`;
  });
  return `<?xml version="1.0"?><gpx xmlns="http://www.topografix.com/GPX/1/1" version="1.1"><trk><name>Dublin Wingfoil</name><type>wingfoil</type><trkseg>${points.join("")}</trkseg></trk></gpx>`;
}

const file = (name: string, text: string) => ({
  name,
  mimeType: "application/gpx+xml",
  buffer: Buffer.from(text),
});

test("draws the track of a file, and sends it nowhere", async ({ page }) => {
  const sent: string[] = [];
  page.on("request", (request) => {
    if (request.method() !== "GET") sent.push(request.url());
  });
  await page.goto("/track");
  await expect(page).toHaveTitle("Your activity on the chart | wingfoil.ie");
  await page
    .locator("input[type=file]")
    .setInputFiles(file("session.gpx", gpx()));
  await expect(page.getByRole("heading", { level: 1 })).toContainText("13 Sep");
  await expect(page.getByText("Top speed")).toBeVisible();
  const chart = page.getByRole("region", {
    name: "Your activity on the chart",
  });
  await expect(chart).toHaveAttribute("data-drawn", "");
  await expect(chart.locator("canvas")).toBeVisible();
  // The key says the speeds each colour of the line is drawn at.
  await expect(page.getByText(/^\d+–\d+ kn$/)).toBeVisible();
  // A picture of it to post, made here.
  await page.getByRole("button", { name: "Share your activity" }).click();
  const picture = page.locator("[data-session-picture]");
  await expect(picture).toHaveAttribute("src", /^blob:/);
  // The track is over the water, not on the plain panel (#17171b).
  const water = await picture.evaluate(async (el: HTMLImageElement) => {
    await el.decode();
    const canvas = document.createElement("canvas");
    [canvas.width, canvas.height] = [el.naturalWidth, el.naturalHeight];
    const c = canvas.getContext("2d")!;
    c.drawImage(el, 0, 0);
    return [...c.getImageData(1180, 300, 1, 1).data].slice(0, 3);
  });
  expect(water).not.toEqual([0x17, 0x17, 0x1b]);
  await expect(page.getByRole("link", { name: "Save picture" })).toBeVisible();
  expect(sent).toEqual([]);
});

test("says so when a file has no track, and takes another", async ({
  page,
}) => {
  await page.goto("/track");
  const input = page.locator("input[type=file]");
  await input.setInputFiles(file("notes.gpx", "not a track"));
  await expect(page.getByRole("alert")).toContainText(
    "This file has no track in it",
  );
  await input.setInputFiles(file("session.gpx", gpx()));
  await expect(page.getByText("Top speed")).toBeVisible();
});
