import type { Page } from "@playwright/test";
import { AOIFE, CIAN } from "./people";
import { expect, test } from "./fixtures";

/**
 * A session shared on the map, against the real API: its rider signs in and
 * shares it at /track, anyone sees it on the map, and its rider takes it down.
 * What is cut off its ends is tested in spot/web/track/share.test.ts; this is
 * that the page sends that and nothing more.
 */
const SLOW = { timeout: 30000 };
const START = { lat: 53.355, lon: -6.13 };

/** Forty minutes of reaching off Dollymount, out from the beach and back. */
function gpx() {
  const at = Date.parse("2026-09-13T13:00:00Z");
  const points = Array.from({ length: 1201 }, (_, i) => {
    const out = Math.min(i, 1200 - i) * 0.00005;
    const lat = START.lat - out * 0.6 + Math.sin(i / 25) * 0.004;
    const lon = START.lon + out;
    return `<trkpt lat="${lat}" lon="${lon}"><time>${new Date(at + i * 2000).toISOString()}</time></trkpt>`;
  });
  return `<?xml version="1.0"?><gpx xmlns="http://www.topografix.com/GPX/1/1" version="1.1"><trk><trkseg>${points.join("")}</trkseg></trk></gpx>`;
}

async function openFile(page: Page) {
  await page.goto("/track");
  await page.locator("input[type=file]").setInputFiles({
    name: "session.gpx",
    mimeType: "application/gpx+xml",
    buffer: Buffer.from(gpx()),
  });
  await expect(
    page.getByRole("region", { name: "Your session on the chart" }),
  ).toHaveAttribute("data-drawn", "", SLOW);
}

const card = (page: Page) => page.locator("[data-session-card]");

test("a rider shares a session, everyone sees it, and its rider takes it down", async ({
  page,
  as,
}) => {
  // Several pages of the map, in two browsers.
  test.slow();
  const aoife = await as(AOIFE);
  const sent: string[] = [];
  aoife.on("request", (request) => {
    if (request.method() === "POST" && request.url().endsWith("/api/sessions"))
      sent.push(request.postData() ?? "");
  });
  await openFile(aoife);
  await aoife.getByRole("button", { name: "Share on the map" }).click();
  const signIn = aoife.getByRole("button", { name: "Sign in to share" });
  const share = aoife.getByRole("button", { name: "Share", exact: true });
  await expect(signIn.or(share)).toBeVisible();
  if (await signIn.isVisible()) await signIn.click();
  await expect(share).toBeEnabled(SLOW);
  await expect(aoife.locator("[data-share]")).toContainText("Nickname aoife");
  expect(sent).toEqual([]);
  await share.click();
  await expect(aoife.getByText("Your session is on the map")).toBeVisible();
  expect(sent).toHaveLength(1);
  // The day, and never the time; and nothing within 200 m of the beach.
  expect(sent[0]).toContain('"day":"2026-09-13"');
  expect(sent[0]).not.toContain("13:0");
  const { lines } = JSON.parse(sent[0]) as {
    lines: { points: [number, number][] }[];
  };
  for (const [lon, lat] of lines.flatMap((line) => line.points))
    expect(
      Math.hypot(
        (lat - START.lat) * 111195,
        (lon - START.lon) * 111195 * Math.cos((lat * Math.PI) / 180),
      ),
    ).toBeGreaterThan(199);

  const href = await aoife
    .getByRole("link", { name: "See it on the map" })
    .getAttribute("href");

  // Signed out, from the link. What another spec lost at the same beach stays
  // off this map.
  await page.route(/\/api\/lost-found\/map/, (route) =>
    route.fulfill({ json: { reports: [] } }),
  );
  await page.goto(href!);
  await expect(card(page)).toContainText("aoife", SLOW);
  await expect(card(page)).toContainText("Near Dollymount, Sun 13 Sept");
  await expect(card(page)).toContainText("On the water40min");
  await expect(card(page)).toContainText("Top speed");
  await expect(card(page)).toContainText("Average speed");
  await expect(card(page)).toContainText("24 hours left");
  await expect(
    card(page).getByRole("button", { name: /Take|Report/ }),
  ).toHaveCount(0);
  await card(page).getByRole("button", { name: "Close" }).click();
  await expect(card(page)).toHaveCount(0);
  await expect(page).not.toHaveURL(/session=/);

  // With the whole country in view it is behind its county's label, which is
  // the first row of the list it opens to.
  await page.goto("/?map");
  const stack = page.locator('.stack[data-stack="county:Dublin"]');
  const row = page.getByRole("button", { name: /^aoife\s*40 min, top/ });
  await expect(stack.locator(".stack-press")).toBeVisible(SLOW);
  await expect(row).toBeHidden();
  await stack.locator(".stack-press").press("Enter");
  await expect(stack.locator("[data-row]")).toHaveText([
    /^Dublin/,
    /aoife40 min, top/,
  ]);
  await row.click();
  await expect(card(page)).toBeVisible();
  await expect(row).toBeHidden();
  await page.keyboard.press("Escape");
  await expect(card(page)).toHaveCount(0);
  await page.getByRole("button", { name: "On the map" }).click();
  await page.getByRole("switch", { name: "Sessions" }).click();
  await expect(stack).toHaveCount(0);

  // Its rider's own, to take down.
  await aoife.goto(href!);
  await card(aoife).getByRole("button", { name: "Take it down" }).click(SLOW);
  await aoife
    .getByRole("dialog")
    .getByRole("button", { name: "Take it down" })
    .click();
  await expect(card(aoife)).toHaveCount(0);
  await page.goto(href!);
  await page.getByRole("button", { name: "On the map" }).click(SLOW);
  await page.getByRole("switch", { name: "Sessions" }).click();
  await page.keyboard.press("Escape");
  await expect(page.getByText("That session is off the map")).toBeVisible(SLOW);
});

test("the line is drawn again as more of its ends is hidden", async ({
  as,
}) => {
  const cian = await as(CIAN);
  await openFile(cian);
  const chart = cian.getByRole("region", { name: "Your session on the chart" });
  await cian.getByRole("button", { name: "Share on the map" }).click();
  await cian.getByRole("button", { name: "1 km" }).click();
  await expect(cian.locator("[data-share]")).toContainText(
    /line above|nothing/,
  );
  await cian.getByRole("button", { name: "Cancel" }).click();
  await expect(cian.locator("[data-share]")).toHaveCount(0);
  await expect(chart).toBeVisible();
});
