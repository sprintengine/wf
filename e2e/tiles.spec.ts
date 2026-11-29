import { chartModelStored, expect, test, type Page } from "./fixtures";
import { readSample } from "./sample";
import { SAMPLE_CLOCK } from "./columns";

/**
 * The map reads its wind as tiles (force5/src/tiledField.ts): the level the
 * screen needs, and only the tiles in view. The e2e site's HARMONIE is the real
 * grid (scripts/sample-weather.mjs --site), so it has all three levels the
 * production run has: nine native tiles, four at level 1, one at level 2.
 * The full chart draws ECMWF unless another model is picked in its Layers, so
 * these open it on HARMONIE, as a rider who picked it there does.
 */
const harmonie = readSample("harmonie");

/** Every HARMONIE tile the page asks for, as [level, x, y, hour]. */
function tilesAsked(page: Page) {
  const asked: [number, number, number, number][] = [];
  page.on("request", (request) => {
    const found =
      /\/weather\/harmonie-[^/]+\/t\/(\d+)\/(\d+)\/(\d+)\/(\d+)\.bin$/.exec(
        new URL(request.url()).pathname,
      );
    if (found)
      asked.push(
        found.slice(1).map(Number) as [number, number, number, number],
      );
  });
  return asked;
}

const places = (asked: [number, number, number, number][], level: number) => [
  ...new Set(
    asked.filter((tile) => tile[0] === level).map(([, x, y]) => `${x}/${y}`),
  ),
];

test("a desktop showing all of Ireland asks for the native tiles and never an absent one", async ({
  page,
}) => {
  const asked = tilesAsked(page);
  await chartModelStored(page, "harmonie");
  await page.goto("/?map");
  await expect(page.locator(".spot-marker")).toHaveCount(149, {
    timeout: 30000,
  });
  await expect
    .poll(() => places(asked, 0).length, { timeout: 20000 })
    .toBeGreaterThan(0);
  const absent = new Set(
    harmonie.tiles.levels.flatMap(
      (level: { level: number; absent: number[][] }) =>
        level.absent.map(([x, y]) => `${level.level}/${x}/${y}`),
    ),
  );
  expect(
    asked.filter(([level, x, y]) => absent.has(`${level}/${x}/${y}`)),
  ).toEqual([]);
});

test("the first frame the page asks for is the one it opens on", async ({
  page,
}) => {
  // The page used to ask for the run's first hour, and prefetch the second,
  // before it knew its opening time, then for the hour it opens on: the first
  // pair was thrown away on every load.
  await page.setViewportSize({ width: 390, height: 844 });
  const asked = tilesAsked(page);
  await chartModelStored(page, "harmonie");
  await page.clock.install({ time: SAMPLE_CLOCK });
  await page.goto("/?map");
  await expect(page.locator(".spot-marker")).toHaveCount(149, {
    timeout: 30000,
  });
  await expect.poll(() => asked.length, { timeout: 20000 }).toBeGreaterThan(0);
  await page.waitForTimeout(1500);
  const hours = [...new Set(asked.map(([, , , hour]) => hour))];
  // The opening hour first, then the hours either side of it, read ahead
  // for a scrub either way; nothing else.
  expect(hours).toHaveLength(3);
  expect(hours[0]).toBeGreaterThan(0);
  const at = harmonie.frames.findIndex(
    (frame: { hour: number }) => frame.hour === hours[0],
  );
  expect(hours.slice(1).sort((a, b) => a - b)).toEqual([
    harmonie.frames[at - 1].hour,
    harmonie.frames[at + 1].hour,
  ]);
});

test.describe("on a phone", () => {
  test.use({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
  });

  /** Two fingers spread (`scale` over 1) or closed on the middle of the map. */
  async function pinch(page: Page, scale: number) {
    const cdp = await page.context().newCDPSession(page);
    const box = (await page.locator(".maplibregl-canvas").boundingBox())!;
    await cdp.send("Input.synthesizePinchGesture", {
      x: box.x + box.width / 2,
      y: box.y + box.height / 2,
      scaleFactor: scale,
      relativeSpeed: 600,
      gestureSourceType: "touch",
    });
    await cdp.detach();
  }

  const washed = (page: Page) => page.locator(".maplibregl-map");

  for (const [where, route] of [
    ["the finder's map", "/"],
    ["the full chart", "/?map"],
  ] as const)
    test(`on ${where}, zooming in and back out reads nothing twice, and the wash zoomed in from stays under the view`, async ({
      page,
    }) => {
      test.setTimeout(90000);
      // Everything the forecast's data host is asked for: tiles, pointers,
      // spot squares. The basemap's tiles are MapLibre's to keep, not ours.
      const asked: string[] = [];
      page.on("request", (request) => {
        const { pathname } = new URL(request.url());
        if (pathname.startsWith("/weather/")) asked.push(pathname);
      });
      await page.goto(route);
      await expect(page.locator(".spot-marker")).toHaveCount(149, {
        timeout: 30000,
      });
      const wind = page.locator('[data-map-field="wind"]').first();
      if ((await wind.getAttribute("aria-pressed")) !== "true")
        await wind.click();
      await expect(wind).toHaveAttribute("aria-pressed", "true");
      // Settled on the opening view: its tiles in, the wash painted, nothing
      // kept under it yet.
      await page.waitForTimeout(3000);
      await expect(washed(page)).not.toHaveAttribute("data-wash-under");
      const before = asked.length;
      expect(before).toBeGreaterThan(0);

      // In three steps, to a bay: the wash of the opening view stays under the
      // new one, ready for the way back out.
      for (let step = 0; step < 3; step++) {
        await pinch(page, 2.5);
        await page.waitForTimeout(800);
      }
      await expect(washed(page)).toHaveAttribute(
        "data-wash-under",
        /^\d+\.\d\d$/,
      );
      const opening = Number(
        await washed(page).getAttribute("data-wash-under"),
      );
      await page.waitForTimeout(2000);

      // And back out the same way.
      for (let step = 0; step < 3; step++) {
        await pinch(page, 0.4);
        await page.waitForTimeout(800);
      }
      await page.waitForTimeout(2000);
      // Nothing the opening view read, or the zoom in did, is read again.
      const zooming = asked.slice(before);
      expect(
        zooming.filter((path, at) => asked.indexOf(path) < before + at),
      ).toEqual([]);
      // Back where it began, the wash painted is the opening one again: what
      // was kept under it is let go, or (a pinch rarely lands to the
      // hundredth) is the opening view's still.
      const under = await washed(page).getAttribute("data-wash-under");
      if (under !== null) expect(Number(under)).toBeCloseTo(opening, 1);
    });
});
