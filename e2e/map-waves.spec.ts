import {
  CHART_FIELD_KEY,
  type Page,
  expect,
  openChart,
  openFromMenu,
  setField,
  test,
  helpPart,
} from "./fixtures";
import { CHART_BOUNDS } from "../force5/src/chartStyle";
import { readSample } from "./sample";

/**
 * The Waves field over the chart, from ECMWF Wave's frames: its 0.25° grid
 * over the ECMWF wind's own box, 80°W to 20°E and 20 to 70°N, so the waves
 * cover all the sea the chart can show, not the sea round Ireland alone as Irish Shelf
 * SWAN's crop (11°W to 5°W) does. The e2e site's ECMWF Wave run is ECMWF's
 * sample cycle, three-hourly for two days, so the sample clock has frames
 * (scripts/sample-weather.mjs).
 */

const ECMWF_FRAMES = /\/weather\/ecmwf-wave-[^/]+\/frames\/\d{3}\.json$/;
const SWAN_FRAMES = /\/weather\/mi-swan-[^/]+\/frames\/\d{3}\.json$/;
const map = (page: Page) => page.locator(".map-canvas");

function watch(page: Page) {
  const asked: string[] = [];
  page.on("request", (request) => {
    const path = new URL(request.url()).pathname;
    if (ECMWF_FRAMES.test(path) || SWAN_FRAMES.test(path)) asked.push(path);
  });
  return asked;
}

/** The chart zoomed right out, to all of CHART_BOUNDS. */
async function openWideChart(page: Page) {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/?map");
  await expect(page.locator("[data-chart-tools]")).toBeVisible({
    timeout: 30000,
  });
  await expect(page.locator(".map-loading")).toHaveCount(0, { timeout: 30000 });
  const box = (await map(page).boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  for (let i = 0; i < 12; i++) await page.mouse.wheel(0, 400);
  await page.waitForTimeout(1500);
  return box;
}

test("the sample's ECMWF Wave run publishes frames far past SWAN's crop", () => {
  const ecmwf = readSample("ecmwf-wave");
  const swan = readSample("mi-swan");
  expect(ecmwf.frameVariables).toEqual(["swh"]);
  expect(ecmwf.frames.length).toBeGreaterThan(1);
  expect(ecmwf.grid.west).toBeLessThan(swan.grid.west - 15);
  expect(ecmwf.grid.north).toBeGreaterThan(swan.grid.north + 5);
  // All the chart can be panned to, so the colour never ends in a box's edge.
  const [[west, south], [east, north]] = CHART_BOUNDS;
  expect(ecmwf.grid.west).toBeLessThan(west);
  expect(ecmwf.grid.south).toBeLessThan(south);
  expect(ecmwf.grid.east).toBeGreaterThan(east);
  expect(ecmwf.grid.north).toBeGreaterThan(north);
});

test("Waves draws ECMWF's wave height out in the Atlantic, past SWAN's crop", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const asked = watch(page);
  // Plain to begin with: the chart opens on Wind.
  await page.addInitScript(
    (key) => localStorage.setItem(key, "none"),
    CHART_FIELD_KEY,
  );
  const box = await openWideChart(page);
  // From 48 to 40°W, the chart's whole width being CHART_BOUNDS (78°W to 18°E)
  // zoomed right out: the middle of the ocean, far past SWAN's crop.
  const [[chartWest], [chartEast]] = CHART_BOUNDS;
  const across = box.width / (chartEast - chartWest);
  const west = {
    x: box.x + (-48 - chartWest) * across,
    y: box.y + box.height * 0.4,
    width: 8 * across,
    height: box.height * 0.2,
  };
  const plain = await page.screenshot({ clip: west });
  await setField(page, "Waves", true);
  await expect(map(page)).toHaveAttribute("data-waves", /^2026-09-1/, {
    timeout: 20000,
  });
  await page.waitForTimeout(1500);
  const waves = await page.screenshot({ clip: west });
  expect(waves.equals(plain)).toBe(false);
  // ECMWF's frames are read, and none of SWAN's.
  expect(asked.some((path) => ECMWF_FRAMES.test(path))).toBe(true);
  expect(asked.filter((path) => SWAN_FRAMES.test(path))).toEqual([]);
  // Off again, the west is the plain chart once more.
  await setField(page, "Waves", false);
  await expect(map(page)).not.toHaveAttribute("data-waves", /./);
  await page.waitForTimeout(1000);
  expect((await page.screenshot({ clip: west })).equals(plain)).toBe(true);
  expect(errors).toEqual([]);
});

test("Help names ECMWF as the wave model drawn", async ({ page }) => {
  await page.goto("/?map");
  await expect(page.locator("[data-chart-tools]")).toBeVisible({
    timeout: 30000,
  });
  await openFromMenu(page, "Help");
  await helpPart(page, "Waves");
  const part = page.locator("[data-part]");
  await expect(part).toContainText("ECMWF");
  await expect(part).not.toContainText("Irish Shelf SWAN");
});

test("the waves stop at the coast: no wave colour on the land", async ({
  page,
}) => {
  test.setTimeout(90000);
  // The wind's lines stand still, so the land is the same in both photographs.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(
    (key) => localStorage.setItem(key, "none"),
    CHART_FIELD_KEY,
  );
  await page.setViewportSize({ width: 1280, height: 800 });
  await openChart(page);
  const box = (await map(page).boundingBox())!;
  const clip = {
    x: box.x + box.width * 0.2,
    y: box.y + box.height * 0.15,
    width: box.width * 0.6,
    height: box.height * 0.7,
  };
  await page.waitForTimeout(2000);
  const plain = await page.screenshot({ clip });
  await setField(page, "Waves", true);
  await expect(map(page)).toHaveAttribute("data-waves", /^2026-09-1/, {
    timeout: 20000,
  });
  // Every tile on screen painted (fieldTiles.ts counts them), and none since.
  let last = -1;
  await expect
    .poll(
      async () => {
        const now = Number(
          (await page
            .locator(".maplibregl-map")
            .getAttribute("data-tiles-painted")) ?? 0,
        );
        const same = now > 0 && now === last;
        last = now;
        return same;
      },
      { intervals: [1000], timeout: 30000 },
    )
    .toBe(true);
  const waves = await page.screenshot({ clip });
  // The land is the chart's paper where it is plain (not a name, a contour or
  // a spot), three pixels from anything else, so the coast's own antialiasing
  // is left out. None of it may change; much of the rest (the sea) must.
  const { land, landChanged, otherChanged } = await page.evaluate(
    async ([a, b]) => {
      const pixels = async (png: string) => {
        const blob = await (await fetch(`data:image/png;base64,${png}`)).blob();
        const bitmap = await createImageBitmap(blob);
        const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
        const context = canvas.getContext("2d")!;
        context.drawImage(bitmap, 0, 0);
        return {
          width: bitmap.width,
          height: bitmap.height,
          data: context.getImageData(0, 0, bitmap.width, bitmap.height).data,
        };
      };
      const [x, y] = await Promise.all([pixels(a), pixels(b)]);
      const swatch = new OffscreenCanvas(1, 1).getContext("2d")!;
      swatch.fillStyle = getComputedStyle(document.documentElement)
        .getPropertyValue("--color-basemap-land")
        .trim();
      swatch.fillRect(0, 0, 1, 1);
      const paper = swatch.getImageData(0, 0, 1, 1).data;
      const { width, height, data } = x;
      const isPaper = new Uint8Array(width * height);
      for (let i = 0; i < isPaper.length; i++)
        isPaper[i] = Number(
          Math.abs(data[i * 4] - paper[0]) <= 6 &&
            Math.abs(data[i * 4 + 1] - paper[1]) <= 6 &&
            Math.abs(data[i * 4 + 2] - paper[2]) <= 6,
        );
      const R = 3;
      let land = 0,
        landChanged = 0,
        otherChanged = 0;
      for (let row = R; row < height - R; row++)
        for (let col = R; col < width - R; col++) {
          const i = row * width + col;
          const changed =
            Math.max(
              Math.abs(data[i * 4] - y.data[i * 4]),
              Math.abs(data[i * 4 + 1] - y.data[i * 4 + 1]),
              Math.abs(data[i * 4 + 2] - y.data[i * 4 + 2]),
            ) > 24;
          let inland = true;
          for (let dy = -R; dy <= R && inland; dy++)
            for (let dx = -R; dx <= R && inland; dx++)
              if (!isPaper[i + dy * width + dx]) inland = false;
          if (inland) {
            land++;
            if (changed) landChanged++;
          } else if (changed) otherChanged++;
        }
      return { land, landChanged, otherChanged };
    },
    [plain.toString("base64"), waves.toString("base64")] as const,
  );
  expect(land).toBeGreaterThan(10000);
  expect(otherChanged).toBeGreaterThan(10000);
  expect(landChanged).toBe(0);
});
