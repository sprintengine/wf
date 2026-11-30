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
 * wind's lines stand still and a photograph of the map is the same twice.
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

/** The share of pixels two photographs disagree on by more than 40 in a channel. */
async function differs(page: Page, a: Buffer, b: Buffer) {
  return page.evaluate(
    async ([a, b]) => {
      const pixels = async (png: string) => {
        const blob = await (await fetch(`data:image/png;base64,${png}`)).blob();
        const bitmap = await createImageBitmap(blob);
        const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
        const context = canvas.getContext("2d")!;
        context.drawImage(bitmap, 0, 0);
        return context.getImageData(0, 0, bitmap.width, bitmap.height).data;
      };
      const [x, y] = await Promise.all([pixels(a), pixels(b)]);
      let changed = 0;
      for (let i = 0; i < x.length; i += 4) {
        const d = Math.max(
          Math.abs(x[i] - y[i]),
          Math.abs(x[i + 1] - y[i + 1]),
          Math.abs(x[i + 2] - y[i + 2]),
        );
        if (d > 40) changed++;
      }
      return changed / (x.length / 4);
    },
    [a.toString("base64"), b.toString("base64")] as const,
  );
}

/**
 * Pan the map with its own arrow keys, a hundred pixels each: the way back is
 * exactly the way out, as a drag (which may start on a spot) is not. The map
 * is let go of after, so its focus ring, drawn once a key is pressed, is not
 * in the photographs.
 */
async function pan(page: Page, keys: string[]) {
  const canvas = page.locator(".maplibregl-canvas");
  await canvas.focus();
  for (const key of keys) {
    await page.keyboard.press(key);
    // Each key eases the map over 300 ms.
    await page.waitForTimeout(350);
  }
  await canvas.blur();
}

/** The finder's map with the coloured wind on, its tiles painted. */
async function openWind(page: Page) {
  await page.goto("/");
  await expect(page.locator(".spot-marker")).toHaveCount(149, {
    timeout: 30000,
  });
  await setField(page, "Wind", true);
  await settled(page);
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
  // At once: no settling, no repaint when the camera stops. The chart's names
  // may still be fading back in as they are placed again, a few per cent of
  // the screen; a wash drawn only once the camera settled left a strip of it
  // bare.
  const back = await page.screenshot({ clip: CLIP });
  expect(await differs(page, before, back)).toBeLessThan(0.05);
  await page.waitForTimeout(1500);
  expect(
    await differs(page, before, await page.screenshot({ clip: CLIP })),
  ).toBeLessThan(0.01);
  expect(await painted(page)).toBe(away);
  expect(asked.slice(read)).toEqual([]);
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
  // Every tile on the way out was painted on the way in.
  const back = await page.screenshot({ clip: CLIP });
  expect(await differs(page, before, back)).toBeLessThan(0.01);
  expect(await painted(page)).toBe(zoomedIn);
  expect(asked.slice(read)).toEqual([]);
});
