import { expect, setField, test, type Page } from "./fixtures";

/**
 * The coloured wind and the waves are map tiles MapLibre keeps
 * (force5/src/fieldTiles.ts), each painted once for its hour with its own
 * square's coast, not one picture of the view repainted as the camera
 * settles. So a pan or a zoom back to somewhere already seen is drawn at
 * once, from tiles already painted, with no seam where an older picture of
 * another zoom used to show through, and nothing read again.
 *
 * On a phone's screen, where the seam was seen, with motion reduced so the
 * wind's lines stand still.
 */
test.use({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" });

const mapBox = (page: Page) => page.locator(".maplibregl-map");
/** The map's part of the screen, under the header and over the dock. */
const CLIP = { x: 0, y: 90, width: 390, height: 420 };

/** How many tiles of a field the map has painted (fieldTiles.ts). */
const painted = async (page: Page) =>
  Number((await mapBox(page).getAttribute("data-tiles-painted")) ?? 0);

/** Wait until the map has painted tiles and painted none for a second. */
async function settled(page: Page) {
  let last = -1;
  await expect
    .poll(
      async () => {
        const now = await painted(page);
        const same = now > 0 && now === last;
        last = now;
        return same;
      },
      { intervals: [1000], timeout: 30000 },
    )
    .toBe(true);
}

/** Everything the forecast's data host is asked for. */
function watchData(page: Page) {
  const asked: string[] = [];
  page.on("request", (request) => {
    const { pathname } = new URL(request.url());
    if (pathname.startsWith("/weather/")) asked.push(pathname);
  });
  return asked;
}

/**
 * Leave the map's canvas alone on the screen for its photographs: every
 * spot, pill, button and panel over it hidden, and its focus ring too.
 */
async function canvasOnly(page: Page) {
  await page.addStyleTag({
    content: `
      body * { visibility: hidden !important; }
      .maplibregl-canvas { visibility: visible !important; outline: none !important; }
    `,
  });
}

/**
 * How far apart two photographs of the map are, as the field would be: the
 * largest mean difference (0–255, the largest of the three channels) down
 * any one column or along any one row, a few pixels in from the edges. A
 * blank strip or a seam between two pictures moves whole columns or rows by
 * tens; a name still fading in, or the antialiasing of the coast's ink, a
 * few pixels of a column, by a few.
 */
async function apart(page: Page, a: Buffer, b: Buffer) {
  return page.evaluate(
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
      const { width, height } = x;
      const EDGE = 8;
      const columns = new Float64Array(width);
      const rows = new Float64Array(height);
      for (let row = EDGE; row < height - EDGE; row++)
        for (let col = EDGE; col < width - EDGE; col++) {
          const i = (row * width + col) * 4;
          const d = Math.max(
            Math.abs(x.data[i] - y.data[i]),
            Math.abs(x.data[i + 1] - y.data[i + 1]),
            Math.abs(x.data[i + 2] - y.data[i + 2]),
          );
          columns[col] += d / (height - 2 * EDGE);
          rows[row] += d / (width - 2 * EDGE);
        }
      return Math.max(...columns, ...rows);
    },
    [a.toString("base64"), b.toString("base64")] as const,
  );
}
/** Apart by less than this: the same field, give or take a name or two. */
const SAME = 12;

/**
 * Pan the map with its own arrow keys, a hundred pixels each: the way back is
 * exactly the way out, as a drag (which may start on a spot) is not.
 */
async function pan(page: Page, keys: string[]) {
  await page.locator(".maplibregl-canvas").focus();
  for (const key of keys) {
    await page.keyboard.press(key);
    // Each key eases the map over 300 ms.
    await page.waitForTimeout(350);
  }
}

/** The finder's map with the coloured wind on, its tiles painted. */
async function openWind(page: Page) {
  await page.goto("/");
  await expect(page.locator(".spot-marker")).toHaveCount(149, {
    timeout: 30000,
  });
  await setField(page, "Wind", true);
  await settled(page);
  await canvasOnly(page);
}

test("panning away and back draws the wind where it was at once, reading and painting nothing", async ({
  page,
}) => {
  test.setTimeout(90000);
  const asked = watchData(page);
  await openWind(page);
  const before = await page.screenshot({ clip: CLIP });

  await pan(page, ["ArrowRight", "ArrowRight", "ArrowDown"]);
  await settled(page);
  const away = await painted(page);
  const read = asked.length;

  await pan(page, ["ArrowLeft", "ArrowLeft", "ArrowUp"]);
  // At once, before the camera has settled.
  const back = await page.screenshot({ clip: CLIP });
  await page.waitForTimeout(1500);
  // Drawn from the tiles already painted, and nothing read again.
  expect(await painted(page)).toBe(away);
  expect(asked.slice(read)).toEqual([]);
  // And it is the field it was: no blank strip, no seam.
  expect(await apart(page, before, back)).toBeLessThan(SAME);
});

test("zooming in and back out shows the wash as it was, with no seam and nothing painted again", async ({
  page,
}) => {
  test.setTimeout(90000);
  const asked = watchData(page);
  await openWind(page);
  // The map's own keys zoom a whole step, to a whole zoom: the first lands on
  // one, so two in and two out come back to the very same view.
  await page.locator(".maplibregl-canvas").focus();
  await page.keyboard.press("Equal");
  await page.waitForTimeout(600);
  await settled(page);
  const before = await page.screenshot({ clip: CLIP });

  for (let step = 0; step < 2; step++) {
    await page.keyboard.press("Equal");
    await page.waitForTimeout(600);
    await settled(page);
  }
  const zoomedIn = await painted(page);
  const read = asked.length;

  for (let step = 0; step < 2; step++) {
    await page.keyboard.press("Minus");
    await page.waitForTimeout(600);
  }
  const back = await page.screenshot({ clip: CLIP });
  // Every tile on the way out was painted on the way in, and nothing is read.
  expect(await painted(page)).toBe(zoomedIn);
  expect(asked.slice(read)).toEqual([]);
  expect(await apart(page, before, back)).toBeLessThan(SAME);
});
