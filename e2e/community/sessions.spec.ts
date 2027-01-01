import type { Page } from "@playwright/test";
import { CHART_CENTRE_KEY } from "../../src/lastView";
import { AOIFE, CIAN } from "./people";
import { expect, test } from "./fixtures";

/**
 * A rider's sessions, against the real API: they are saved at /track, for the
 * rider alone, or for the map, or for their page and the leaderboards.
 * What is cut off its ends is tested in sessions/shared/cut.test.ts; this is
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
    page.getByRole("region", { name: "Your activity on the chart" }),
  ).toHaveAttribute("data-drawn", "", SLOW);
}

const shared = (page: Page) => page.locator("[data-session-page]");

/** Saves the file's session, with the two choices as they are asked for. */
async function save(page: Page, choose: RegExp[]) {
  await page.getByRole("button", { name: "Save this activity" }).click();
  const signIn = page.getByRole("button", { name: "Sign in to save" });
  const press = page.getByRole("button", { name: "Save", exact: true });
  await expect(signIn.or(press)).toBeVisible();
  for (const name of choose) await page.getByLabel(name).check();
  if (await signIn.isVisible()) await signIn.click();
  await expect(press).toBeEnabled(SLOW);
  await press.click();
  await expect(page.locator("[data-saved]")).toContainText("Activity saved");
}

test("a rider puts a session on the map, everyone sees it, and its rider takes it off", async ({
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
  expect(sent).toEqual([]);
  await save(aoife, [/Show it on the map/]);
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
    .getByRole("link", { name: "See its page" })
    .getAttribute("href");

  // Signed out, from the link. What another spec lost at the same beach stays
  // off this map.
  await page.route(/\/api\/lost-found\/map/, (route) =>
    route.fulfill({ json: { reports: [] } }),
  );
  await page.goto(href!);
  await expect(shared(page)).toContainText("aoife", SLOW);
  await expect(shared(page)).toContainText("Near Dollymount, Sun 13 Sept");
  await expect(shared(page)).toContainText("On the water40min");
  await expect(shared(page)).toContainText("Top speed");
  await expect(shared(page)).toContainText("Average speed");
  await expect(shared(page)).toContainText("24 hours left");
  await expect(
    shared(page).getByRole("button", { name: "Take it off the map" }),
  ).toHaveCount(0);
  // With nothing of the site's behind it, the way back is its spot.
  await expect(
    shared(page).getByRole("link", { name: "Back to Dollymount" }),
  ).toHaveAttribute("href", "/spot/dollymount");
  // The link is theirs to send on, and a chat shows the ride.
  await shared(page)
    .getByRole("button", { name: "Share aoife’s activity" })
    .click();
  const preview = page.locator("[data-share-picture]");
  await expect
    .poll(() => preview.evaluate((el: HTMLImageElement) => el.naturalWidth))
    .toBe(1200);
  await page.keyboard.press("Escape");
  await expect(preview).toHaveCount(0);
  const told = await (await page.request.get(href!)).text();
  expect(told).toContain("<title>aoife’s activity at Dollymount</title>");
  expect(told).toContain(`/share${href}.png`);

  // Its rider's circle is at the spot, one press from its page, on a map that
  // opens round where the full chart was last looked at.
  await page.evaluate(
    (key) => localStorage.setItem(key, '{"lat":53.365,"lon":-6.135}'),
    CHART_CENTRE_KEY,
  );
  await page.goto("/");
  const stack = page.locator('.stack[data-stack="spot:dollymount"]');
  const row = page.getByRole("button", { name: /^aoife\s*40 min, top/ });
  await expect(stack.locator(".stack-press")).toBeVisible(SLOW);
  await expect(row).toBeHidden();
  await stack.locator(".stack-press").press("Enter");
  await expect(stack.locator("[data-row]")).toHaveText([/aoife40 min, top/]);
  await row.click();
  await expect(shared(page)).toBeVisible();
  await expect(page).toHaveURL(/\/activity\/[0-9a-z]+$/);
  // The arrow before its name is the way back to the map.
  await shared(page).getByRole("link", { name: "Back", exact: true }).click();
  await expect(shared(page)).toHaveCount(0);
  await page.getByRole("button", { name: "Events" }).click();
  await page.getByRole("switch", { name: "Activities" }).click();
  await expect(stack).toHaveCount(0);

  // Its rider's own, to take off again. It stays saved.
  await aoife.goto(href!);
  await shared(aoife)
    .getByRole("button", { name: "Take it off the map" })
    .click(SLOW);
  await aoife
    .getByRole("dialog")
    .getByRole("button", { name: "Take it off" })
    .click();
  await expect(shared(aoife)).toHaveCount(0);
  await page.goto(href!);
  await expect(page.getByText("That activity is off the map")).toBeVisible(
    SLOW,
  );
  await aoife.goto("/dashboard");
  await expect(aoife.locator("[data-ride]")).toContainText(
    "Only you can see it",
    SLOW,
  );
});

test("a published session is on the leaderboards and the rider's page, until it is not", async ({
  page,
  as,
}) => {
  test.slow();
  const rider = await as("orla");
  await rider.goto("/dashboard");
  await rider
    .getByRole("main")
    .getByRole("button", { name: "Sign in" })
    .click(SLOW);
  await expect(rider.getByText("No activities yet")).toBeVisible(SLOW);
  await openFile(rider);
  await save(rider, []);
  await rider.getByRole("link", { name: "See your activities" }).click();
  const ride = rider.locator("[data-ride]");
  await expect(ride).toContainText("Dollymount", SLOW);
  await expect(ride).toContainText("Only you can see it");

  // Nobody else finds it: not the rider's page, nor the leaderboards.
  const cian = await as(CIAN);
  await cian.goto("/riders/orla");
  await cian
    .getByRole("main")
    .getByRole("button", { name: "Sign in" })
    .click(SLOW);
  await expect(cian.getByText("No published activities here")).toBeVisible(
    SLOW,
  );

  // Its picture to post, over the session it is of: with no link, which
  // nobody else could open.
  const picture = rider.locator("[data-session-picture]");
  const copy = rider.getByRole("button", { name: "Copy link" });
  const sharing = async () => {
    await rider.getByRole("button", { name: "Share your activity" }).click();
    await expect(picture).toHaveAttribute("src", /^blob:/, SLOW);
  };
  await ride.click();
  await sharing();
  await expect(copy).toHaveCount(0);
  await rider.keyboard.press("Escape");
  await expect(picture).toHaveCount(0);

  // On the map it has one, and off it again the link shows nothing of it.
  const onMap = rider.getByRole("switch", { name: /^Show on the map/ });
  await onMap.click();
  const its = rider.getByRole("link", { name: "Its page" });
  const href = (await its.getAttribute("href"))!;
  // On a phone too, where the sheet it is in stands on another's buttons.
  const wide = rider.viewportSize()!;
  await rider.setViewportSize({ width: 390, height: 844 });
  await sharing();
  await expect(copy).toBeInViewport({ ratio: 1 });
  await expect(picture).toBeInViewport({ ratio: 1 });
  await rider.keyboard.press("Escape");
  await expect(picture).toHaveCount(0);
  await rider.setViewportSize(wide);
  const told = async () => (await page.request.get(href)).text();
  const drawn = async () =>
    (await page.request.get(`/share${href}.png`)).status();
  expect(await told()).toContain("orla");
  expect(await drawn()).toBe(200);
  await onMap.click();
  await expect(its).toHaveCount(0);
  expect(await told()).not.toContain("orla");
  expect(await drawn()).toBe(404);
  const publish = rider.getByRole("switch", { name: /^Publish/ });
  await publish.click();
  await expect(publish).toBeChecked();
  await rider.keyboard.press("Escape");
  await expect(ride).toContainText("Published");
  await expect(
    rider.getByRole("list", { name: "Trophies" }).getByRole("listitem"),
  ).not.toHaveCount(0);

  // The page opens on all time, and each cup opens its own top ten.
  await cian.goto("/leaderboards");
  await cian.getByRole("button", { name: /^Furthest in total/ }).click(SLOW);
  await expect(
    cian.getByRole("region", { name: "Top 10 for total distance" }),
  ).toContainText("orla");
  const ways = cian.getByRole("main");
  await expect(
    ways.getByRole("link", { name: "Publish an activity" }),
  ).toHaveAttribute("href", "/track");
  await expect(
    ways.getByRole("link", { name: "Your activities" }),
  ).toHaveAttribute("href", "/dashboard");
  await cian.getByRole("link", { name: "orla" }).click();
  await expect(cian).toHaveURL(/\/riders\/orla$/);
  await cian.locator("[data-ride]").click(SLOW);
  const open = cian.getByRole("dialog");
  await expect(open).toContainText("Top speed");
  await expect(open.getByRole("switch")).toHaveCount(0);
  await expect(
    open.getByRole("button", { name: "Share your activity" }),
  ).toHaveCount(0);
  await open.getByRole("button", { name: "Report" }).click();
  await expect(open.getByRole("button", { name: "Reported" })).toBeVisible();

  // It is at its spot for a member, and signed out there is only that it is.
  await cian.goto("/spot/dollymount");
  await cian.getByRole("tab", { name: "Social" }).click(SLOW);
  const there = cian.locator("[data-social] [data-ride]");
  await there.filter({ hasText: "orla" }).click(SLOW);
  await expect(cian.getByRole("dialog")).toContainText("Dollymount");
  await page.goto("/spot/dollymount#social");
  await expect(
    page.getByRole("button", { name: /^Sign in to see \d+/ }),
  ).toBeVisible(SLOW);
  await expect(page.locator("[data-social]")).not.toContainText("orla");

  // Signed out, neither is there to read.
  await page.goto("/leaderboards");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Sign in to see the leaderboards",
  );

  await ride.click();
  await rider.getByRole("button", { name: "Delete" }).click();
  await rider
    .getByRole("dialog", { name: "Delete this activity?" })
    .getByRole("button", { name: "Delete" })
    .click();
  await expect(rider.getByText("No activities yet")).toBeVisible();
  await cian.goto("/riders/orla");
  await expect(cian.getByText("No published activities here")).toBeVisible(
    SLOW,
  );
});

test("the line is drawn again as more of its ends is hidden", async ({
  as,
}) => {
  const cian = await as(CIAN);
  await openFile(cian);
  const chart = cian.getByRole("region", {
    name: "Your activity on the chart",
  });
  await cian.getByRole("button", { name: "Save this activity" }).click();
  await cian.getByRole("button", { name: "1 km" }).click();
  await cian.getByLabel(/Publish it/).check();
  await expect(cian.locator("[data-save]")).toContainText(
    /see this line|nothing/,
  );
  await cian.getByRole("button", { name: "Cancel" }).click();
  await expect(cian.locator("[data-save]")).toHaveCount(0);
  await expect(chart).toBeVisible();
});

test("a rider links a watch by its code, and unlinks it", async ({
  as,
  request,
}) => {
  const rider = await as("sorcha");
  await rider.goto("/dashboard");
  await rider
    .getByRole("main")
    .getByRole("button", { name: "Sign in" })
    .click(SLOW);
  await rider.getByRole("button", { name: "Link your watch" }).click(SLOW);
  const open = rider.getByRole("dialog");
  const code = open.getByLabel("Code");
  await code.fill("222222");
  await code.press("Enter");
  await expect(open).toContainText("No watch is showing that code");

  // The watch asks for its code, and learns when it has been typed.
  const asked = await request.post("/api/sessions/watches");
  const watch = (await asked.json()) as { code: string; secret: string };
  await code.fill(watch.code);
  await open.getByRole("button", { name: "Link", exact: true }).click();
  await expect(open).toContainText("Your watch is linked");
  const linked = async () =>
    (
      await request.get("/api/sessions/watches/linked", {
        headers: { "Watch-Secret": watch.secret },
      })
    ).status();
  expect(await linked()).toBe(200);
  await open.getByRole("button", { name: "Unlink" }).click();
  await expect(open.getByRole("button", { name: "Unlink" })).toHaveCount(0);
  expect(await linked()).toBe(401);
});
