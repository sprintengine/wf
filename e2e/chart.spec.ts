import { readFileSync } from "node:fs";
import {
  chartHour,
  chartModelStored,
  chartTime,
  chartWhen,
  closeLayers,
  expect,
  layerChoice,
  layersButton,
  layersSheet,
  openChart,
  openLayers,
  openSetting,
  closeSettings,
  settingChoice,
  stepDays,
  test,
  type Page,
} from "./fixtures";
import { readSample } from "./sample";
import { SAMPLE_CLOCK, sampleStrip } from "./columns";
import { clock, dayShort } from "../src/strip";
import { buildPyramid } from "../scripts/f5tile.mjs";
import { spotSquare } from "../force5/src/squares";

const harmonie = readSample("harmonie");

/**
 * The full chart (the owner's ruling of 2026-12-31): the whole map, for seeing
 * a long forecast over a wide sea. No spot stands on it and no box: two round
 * buttons, the Layers and the menu, and the a line of days at its foot,
 * the rest of the forecast a scroll on (src/WeekScrub.tsx).
 */

const tools = (page: Page) => page.locator("[data-chart-tools]");
/** What the wind model's row in Layers says of the run drawn. */
const modelNote = (page: Page) =>
  layersSheet(page).locator('[data-layer-note="model"]');
const said = (page: Page) => chartHour(page).getAttribute("aria-valuetext");

for (const [name, width, height] of [
  ["a wide screen", 1440, 900],
  ["a phone", 390, 844],
] as const)
  test(`the chart is the map, two buttons and the time, on ${name}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await openChart(page);
    expect(await page.locator(".map-panel").boundingBox()).toEqual({
      x: 0,
      y: 0,
      width,
      height,
    });
    const boxes = [];
    for (const button of [
      layersButton(page),
      tools(page).getByRole("button", { name: "Site menu" }),
    ]) {
      const box = (await button.boundingBox())!;
      expect(box.width).toBeGreaterThanOrEqual(40);
      expect(box.y).toBeLessThan(30);
      boxes.push(box);
    }
    expect(boxes[0].x + boxes[0].width).toBeLessThan(boxes[1].x);
    expect(boxes[1].x + boxes[1].width).toBeGreaterThan(width - 30);
    await expect(tools(page).locator("button:visible, a:visible")).toHaveCount(
      2,
    );
    // No spots, at any zoom, and none of what stood over the chart before.
    await expect(page.locator(".spot-marker")).toHaveCount(0);
    await expect(page.locator("[data-top-bar]")).toBeHidden();
    await expect(
      tools(page).getByRole("img", { name: "wingfoil.ie" }),
    ).toHaveCount(0);
    for (const gone of ["Search spots", "Zoom in", "Zoom out"])
      await expect(
        page.getByRole("button", { name: gone, exact: true }),
      ).toHaveCount(0);
    // The time stands inside the screen, and nothing is wider than it.
    const time = (await chartTime(page).boundingBox())!;
    expect(time.x).toBeGreaterThanOrEqual(0);
    expect(time.x + time.width).toBeLessThanOrEqual(width);
    expect(time.y + time.height).toBeLessThanOrEqual(height);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width);
  });

test("the day's arrows keep the hour and run to the forecast's last day", async ({
  page,
}) => {
  await openChart(page);
  const back = chartTime(page).locator("[data-day-step=back]");
  const on = chartTime(page).locator("[data-day-step=on]");
  await expect(back).toBeDisabled();
  await expect(chartWhen(page)).toHaveText("22:00");
  await stepDays(page, 1);
  await expect(chartWhen(page)).toHaveText("Mon 22:00");
  const days = [...new Set(sampleStrip.map((c) => c.date))];
  await stepDays(page, days.length - 2);
  await expect(on).toBeDisabled();
  await expect(chartTime(page).locator("[data-finder-day]")).toHaveAttribute(
    "data-finder-day",
    days.at(-1)!,
  );
  await stepDays(page, 1 - days.length);
  await expect(back).toBeDisabled();
});

const week = (page: Page) => chartTime(page).locator("[data-week-window]");
const names = (page: Page) => chartTime(page).locator("[data-week-day]");
const scrolled = (page: Page) => week(page).evaluate((el) => el.scrollLeft);
/** The days whose names are wholly in sight. */
const inSight = (page: Page) =>
  week(page).evaluate((el) => {
    const box = el.getBoundingClientRect();
    return [...el.querySelectorAll<HTMLElement>("[data-week-day]")]
      .filter((day) => {
        const at = day.getBoundingClientRect();
        return at.left >= box.left - 1 && at.right <= box.right + 1;
      })
      .map((day) => day.dataset.weekDay);
  });

for (const [name, width, height, sight] of [
  ["a laptop", 1440, 900, 13],
  ["a tablet", 900, 1100, 7],
] as const)
  test(`${sight} days are in sight, and a scroll runs on to the last, on ${name}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await openChart(page);
    const days = [...new Set(sampleStrip.map((c) => c.date))];
    expect(days.length).toBeGreaterThan(8);
    expect(await inSight(page)).toEqual(days.slice(0, sight));
    await expect(names(page)).toHaveCount(days.length);
    // No day's name runs into the next one's.
    expect(
      await names(page).evaluateAll((all) =>
        all.every((day) => day.scrollWidth <= day.clientWidth),
      ),
    ).toBe(true);
    const before = await chartWhen(page).textContent();
    await week(page).hover();
    await page.mouse.wheel(0, 5000);
    await expect
      .poll(async () => (await inSight(page)).at(-1))
      .toBe(days.at(-1));
    // Looking ahead leaves the map's hour alone.
    await expect(chartWhen(page)).toHaveText(before!);
  });

for (const [width, height] of [
  [390, 844],
  [320, 568],
] as const)
  test.describe(`on a phone ${width} wide`, () => {
    test.use({
      viewport: { width, height },
      isMobile: true,
      hasTouch: true,
    });

    /** A finger drawn across the days, and lifted. */
    async function swipe(page: Page, by: number) {
      const box = (await week(page).boundingBox())!;
      const y = box.y + 30;
      const from = box.x + box.width / 2 - by / 2;
      const cdp = await page.context().newCDPSession(page);
      const touch = (type: "touchStart" | "touchMove" | "touchEnd", x = 0) =>
        cdp.send("Input.dispatchTouchEvent", {
          type,
          touchPoints: type === "touchEnd" ? [] : [{ x, y }],
        });
      await touch("touchStart", from);
      for (let i = 1; i <= 10; i++) {
        await touch("touchMove", from + (by * i) / 10);
        await page.waitForTimeout(16);
      }
      await touch("touchEnd");
    }
    /** How far the hour the slider says is from the middle of the screen. */
    const offMiddle = (page: Page) =>
      chartHour(page).evaluate((input: HTMLInputElement) => {
        const days = [
          ...document.querySelectorAll<HTMLElement>("[data-week-day]"),
        ];
        const on = days.find((day) => day.classList.contains("is-on"))!;
        const box = on.getBoundingClientRect();
        const hour = Number(
          new Date(Number(input.value)).toLocaleString("en-GB", {
            timeZone: "Europe/Dublin",
            hour: "2-digit",
          }),
        );
        return Math.abs(box.left + (box.width * hour) / 24 - innerWidth / 2);
      });

    test("the time stays in the middle and the days slide under it", async ({
      page,
    }) => {
      await openChart(page);
      const thumb = async () => {
        const box = (await chartWhen(page).boundingBox())!;
        return box.x + box.width / 2;
      };
      expect(await thumb()).toBeCloseTo(width / 2, 0);
      expect(await offMiddle(page)).toBeLessThan(2);
      const opened = Number(await chartHour(page).inputValue());
      await swipe(page, -width * 0.7);
      // Two days or so on, and the map's hour with it, settled on one the
      // forecast has.
      await expect
        .poll(async () => Number(await chartHour(page).inputValue()))
        .toBeGreaterThan(opened + 30 * 3600000);
      await expect.poll(() => offMiddle(page)).toBeLessThan(2);
      await expect
        .poll(async () => {
          const at = Number(await chartHour(page).inputValue());
          return sampleStrip.some((c) => c.time === at);
        })
        .toBe(true);
      expect(await thumb()).toBeCloseTo(width / 2, 0);
      // Back as far as it goes is the forecast's first hour.
      for (let i = 0; i < 4; i++) await swipe(page, width * 0.8);
      await expect(chartHour(page)).toHaveValue(String(sampleStrip[0].time));
    });

    test("a press on a day brings it to the middle, at the same hour", async ({
      page,
    }) => {
      await openChart(page);
      await expect(chartWhen(page)).toHaveText("22:00");
      await names(page)
        .nth(1)
        .tap({ position: { x: 20, y: 10 } });
      await expect(chartWhen(page)).toHaveText("Mon 22:00");
      await expect.poll(() => offMiddle(page)).toBeLessThan(2);
      // No day's name runs into the next one's.
      expect(
        await names(page).evaluateAll((all) =>
          all.every((day) => day.scrollWidth <= day.clientWidth),
        ),
      ).toBe(true);
    });
  });

test("a screen wide enough has every day in sight, edge to edge", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1720, height: 900 });
  await openChart(page);
  expect(await inSight(page)).toEqual([
    ...new Set(sampleStrip.map((c) => c.date)),
  ]);
  const bar = (await chartTime(page).boundingBox())!;
  expect([bar.x, bar.width, bar.y + bar.height]).toEqual([0, 1720, 900]);
});

test("the days drag along, and a press picks the day or the hour", async ({
  page,
}) => {
  await page.setViewportSize({ width: 900, height: 900 });
  await openChart(page);
  const box = (await week(page).boundingBox())!;
  const before = await chartWhen(page).textContent();
  await page.mouse.move(box.x + 700, box.y + 12);
  await page.mouse.down();
  await page.mouse.move(box.x + 400, box.y + 12, { steps: 5 });
  await page.mouse.up();
  expect(await scrolled(page)).toBeCloseTo(300, -1);
  await expect(chartWhen(page)).toHaveText(before!);
  // A name keeps the hour; the line below it is the hour pressed.
  const day = names(page).nth(4);
  await day.click({ position: { x: 60, y: 10 } });
  await expect(chartTime(page).locator("[data-finder-day]")).toHaveAttribute(
    "data-finder-day",
    (await day.getAttribute("data-week-day"))!,
  );
  const next = names(page).nth(5);
  const at = (await next.boundingBox())!;
  await page.mouse.click(at.x + at.width / 2, at.y + 34);
  await expect(chartWhen(page)).toHaveText(/ 1[1-5]:00$/);
});

test("the thumb held at the end pulls the days along to the last", async ({
  page,
}) => {
  await page.setViewportSize({ width: 900, height: 900 });
  await openChart(page);
  const box = (await week(page).boundingBox())!;
  const thumb = (await chartWhen(page).boundingBox())!;
  const y = thumb.y + thumb.height / 2;
  await page.mouse.move(thumb.x + thumb.width / 2, y);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width - 2, y, { steps: 5 });
  await expect
    .poll(
      () =>
        week(page).evaluate(
          (el) => el.scrollWidth - el.clientWidth - el.scrollLeft,
        ),
      { timeout: 20000 },
    )
    .toBeLessThan(2);
  await page.mouse.up();
  await expect(chartHour(page)).toHaveValue(String(sampleStrip.at(-1)!.time));
  // The thumb comes to rest in sight.
  const rest = (await chartWhen(page).boundingBox())!;
  expect(rest.x + rest.width).toBeLessThanOrEqual(box.x + box.width);
});

test("the arrow keys step the hour with nothing clicked, and a day with Shift", async ({
  page,
}) => {
  await openChart(page);
  expect(await said(page)).toBe("Today 22:00");
  await page.keyboard.press("ArrowRight");
  await expect(chartWhen(page)).toHaveText("23:00");
  // Past midnight is the next day.
  await page.keyboard.press("ArrowRight");
  await expect(chartWhen(page)).toHaveText("Mon 00:00");
  await page.keyboard.press("ArrowLeft");
  await expect(chartWhen(page)).toHaveText("23:00");
  // The next day has an hour every three by then: the nearest to this one.
  await page.keyboard.press("Shift+ArrowRight");
  await expect(chartWhen(page)).toHaveText("Mon 22:00");
});

test("the hours after dark can be left out, and the chart then stands on one of light", async ({
  page,
}) => {
  await openChart(page);
  // Today's hours always run on to now, so the next day's, after dark too.
  await stepDays(page, 1);
  expect(await said(page)).toMatch(/ 22:00$/);
  await openSetting(page, "Forecast");
  await settingChoice(page, "Hours").selectOption({ label: "Daylight only" });
  await closeSettings(page);
  await expect
    .poll(async () => Number((await said(page))!.slice(-5, -3)))
    .toBeLessThan(22);
});

test("a tap on the map says the wind there, and a second lets it go", async ({
  page,
}) => {
  await openChart(page);
  await page.waitForTimeout(500);
  await page.mouse.click(850, 500);
  const mark = page.locator(".pick-mark");
  await expect(mark).toContainText(/\d+ knots/, { timeout: 20000 });
  await page.mouse.click(700, 300);
  await expect(mark).toHaveCount(0);
});

test("a link to a spot on the chart opens the spot's own page, at its hour", async ({
  page,
}) => {
  await page.goto("/?spot=keel");
  await expect(page).toHaveURL(/\/spot\/keel$/);
  await page.goto("/?spot=keel&t=2026-09-14T12:00:00.000Z");
  await expect(page).toHaveURL(/\/spot\/keel\?at=/);
});

/** The particle canvas's pixels with anything drawn in them. */
const inked = (page: Page) =>
  page.locator(".particle-canvas").evaluate((canvas: HTMLCanvasElement) => {
    const data = canvas
      .getContext("2d")!
      .getImageData(0, 0, canvas.width, canvas.height).data;
    let count = 0;
    for (let i = 3; i < data.length; i += 4) if (data[i] > 0) count++;
    return count;
  });

/** The chart on HARMONIE, whose run ends before ECMWF's. */
async function openHarmonie(page: Page) {
  await chartModelStored(page, "harmonie");
  await openChart(page);
}

test("an hour past the chart's model is drawn from the run that reaches it, and Layers says so", async ({
  page,
}) => {
  await openHarmonie(page);
  const canvas = page.locator(".particle-canvas");
  await expect.poll(() => inked(page), { timeout: 20000 }).toBeGreaterThan(0);
  // From ECMWF's first hour past HARMONIE's last.
  const seam =
    sampleStrip[sampleStrip.findLastIndex((c) => c.model === "harmonie") + 1];
  await stepDays(page, 5);
  await expect(canvas).not.toHaveClass(/is-blank/);
  await expect.poll(() => inked(page), { timeout: 20000 }).toBeGreaterThan(0);
  await openLayers(page);
  await expect(modelNote(page)).toHaveText(
    `ECMWF from ${dayShort(seam.time)} ${clock(seam.time)}`,
    { timeout: 20000 },
  );
  // The chart's choice is still HARMONIE.
  await expect(layerChoice(page, "Wind model")).toHaveValue("harmonie");
  await closeLayers(page);
  // And back within its own hours, HARMONIE's again.
  await stepDays(page, -5);
  await expect(canvas).not.toHaveClass(/is-blank/);
  await openLayers(page);
  await expect(modelNote(page).filter({ hasText: "ECMWF from" })).toHaveCount(
    0,
  );
});

test("an hour no run reaches draws no wind, and says why", async ({ page }) => {
  // ECMWF cannot be read: the hours still run on, from the published blend,
  // but there is nothing to hand the chart over to.
  await page.route("**/weather/ecmwf.json", (route) =>
    route.fulfill({ status: 503, body: "Unavailable" }),
  );
  await openHarmonie(page);
  await expect.poll(() => inked(page), { timeout: 20000 }).toBeGreaterThan(0);
  await stepDays(page, 5);
  // Never HARMONIE's last frame standing in for the hour.
  await expect(page.locator(".particle-canvas")).toHaveClass(/is-blank/, {
    timeout: 20000,
  });
  await expect(page.locator(".frame-status")).toContainText("HARMONIE ends");
  await expect.poll(() => inked(page), { timeout: 5000 }).toBe(0);
});

/**
 * A newer HARMONIE run, 16 UTC to the bundled 13 UTC, in a run directory of its
 * own with tiles and spot squares of its own: a tile carries its run, hour and
 * place and is checked against the manifest that named it, and a square names
 * its run, which is what makes an atomic swap safe.
 */
const NEWER_RUN = "2026091316";
const NEWER_RUN_TIME = "2026-09-13T16:00:00Z";
const NEWER_BASE = `harmonie-${NEWER_RUN}-24h-v1-0a1b2c3d/`;
const NEWER_RUN_DIR = `weather/${NEWER_BASE}`.slice(0, -1);
const newerValidTime = (hour: number) =>
  new Date(Date.parse(NEWER_RUN_TIME) + hour * 3600000).toISOString();
const newerFrames = Array.from({ length: 25 }, (_, hour) => ({
  hour,
  validTime: newerValidTime(hour),
  gustIntervalHours: null,
}));
const newerHarmonie = {
  ...harmonie,
  run: NEWER_RUN,
  runTime: NEWER_RUN_TIME,
  generatedAt: NEWER_RUN_TIME,
  base: NEWER_BASE,
  frames: newerFrames,
};
/** One square of the newer run: every riding location in it, a steady wind. */
const places: { id: string; lat: number; lon: number }[] = JSON.parse(
  readFileSync("public/riding-locations.json", "utf8"),
);
const newerSquare = (square: string) => ({
  schemaVersion: 2,
  model: "harmonie",
  run: NEWER_RUN,
  square,
  spotForecasts: Object.fromEntries(
    places
      .filter((place) => spotSquare(place.lat, place.lon) === square)
      .map((place) => [
        place.id,
        newerFrames.map((frame, column) => ({
          hour: frame.hour,
          validTime: frame.validTime,
          u: 6 + column * 0.2,
          v: -4,
          gust: null,
        })),
      ]),
  ),
});
const CELLS = harmonie.grid.width * harmonie.grid.height;
/** Every tile of one hour of the newer run: a steady wind, written as the site's are. */
const newerTiles = new Map<number, Map<string, Buffer>>();
function newerTile(level: number, x: number, y: number, hour: number) {
  if (!newerTiles.has(hour)) {
    const { tiles } = buildPyramid(
      harmonie.grid,
      {
        u: Array.from({ length: CELLS }, () => 6),
        v: Array.from({ length: CELLS }, () => -4),
      },
      hour,
      NEWER_RUN,
      { size: harmonie.tiles.size },
    );
    newerTiles.set(
      hour,
      new Map(
        tiles.map((tile) => [`${tile.level}/${tile.x}/${tile.y}`, tile.bytes]),
      ),
    );
  }
  return newerTiles.get(hour)!.get(`${level}/${x}/${y}`);
}
async function withNewerRunFrames(page: Page) {
  await page.route(`**/${NEWER_RUN_DIR}/t/**`, (route) => {
    const [level, x, y, hour] = (
      /\/t\/(\d+)\/(\d+)\/(\d+)\/(\d+)\.bin$/.exec(
        new URL(route.request().url()).pathname,
      ) ?? []
    )
      .slice(1)
      .map(Number);
    const body = newerTile(level, x, y, hour);
    return body
      ? route.fulfill({ body, contentType: "application/octet-stream" })
      : route.fulfill({ status: 404, body: "Not found" });
  });
  await page.route(`**/${NEWER_RUN_DIR}/spots/*`, (route) => {
    const square = /([ns]\d{2}[ew]\d{3})\.json$/.exec(
      new URL(route.request().url()).pathname,
    )?.[1];
    return route.fulfill({ json: newerSquare(square ?? "") });
  });
}

const publish = (page: Page, run: () => unknown) =>
  page.route("**/weather/harmonie.json", (route) => {
    const json = run();
    return json
      ? route.fulfill({ json })
      : route.fulfill({ status: 503, body: "Gone" });
  });

test("an open tab moves to a newer run and keeps the time it was showing", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  let published: unknown = harmonie;
  await withNewerRunFrames(page);
  await publish(page, () => published);
  await page.clock.install({ time: SAMPLE_CLOCK });
  await openHarmonie(page);
  await stepDays(page, 1);
  await expect(chartWhen(page)).toHaveText("Mon 22:00");
  published = newerHarmonie;
  await page.getByRole("button", { name: "Site menu" }).focus();
  await page.clock.fastForward("06:01");
  await expect(page.locator(".frame-status")).toContainText(
    "The forecast has been updated",
    { timeout: 20000 },
  );
  await expect(chartWhen(page)).toHaveText("Mon 22:00");
  expect(errors).toEqual([]);
});

test("a tab coming back lands on now, unless the reader chose a later hour", async ({
  page,
}) => {
  const morning = Date.parse("2026-09-14T09:00:00Z");
  const comeBack = async (hours: number) => {
    await page.clock.setSystemTime(new Date(morning + hours * 3600000));
    await page.evaluate(() =>
      document.dispatchEvent(new Event("visibilitychange")),
    );
  };
  await page.clock.install({ time: new Date(morning) });
  await openHarmonie(page);
  await expect(chartWhen(page)).toHaveText("10:00");
  await comeBack(6);
  await expect(chartWhen(page)).toHaveText(/^1[5-7]:00$/);
  // A time chosen ahead is the reader's own, and is kept.
  await stepDays(page, 2);
  await expect(chartWhen(page)).toHaveText("Wed 16:00");
  await comeBack(8);
  await expect(chartWhen(page)).toHaveText("Wed 16:00");
});

test("a failed background check leaves the forecast alone and says nothing", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  let broken = false;
  await publish(page, () => (broken ? null : harmonie));
  await page.clock.install({ time: SAMPLE_CLOCK });
  await openHarmonie(page);
  const showing = (await chartWhen(page).textContent())!;
  broken = true;
  await page.clock.fastForward("05:01");
  await page.clock.fastForward("05:01");
  await expect(page.locator(".frame-status")).toHaveCount(0);
  await expect(chartWhen(page)).toHaveText(showing);
  expect(errors).toEqual([]);
});
